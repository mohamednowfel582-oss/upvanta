process.env.NODE_ENV = 'test';

const assert = require('assert');
const { setupMockMongoose, db } = require('./mockDb');
setupMockMongoose();

const User = require('../models/User');
const Post = require('../models/Post');
const PostComment = require('../models/PostComment');
const Friendship = require('../models/Friendship');
const Follow = require('../models/Follow');
const Notification = require('../models/Notification');
const PostReport = require('../models/PostReport');

const {
  checkPostingLimit,
  getUserPostingQuota,
  calculateDailyPostingQuota,
  getCalendarDayBounds
} = require('../middleware/postingLimitMiddleware');

const {
  checkEditWindow,
  checkPostDeletionAuth,
  POST_EDIT_WINDOW_MINUTES
} = require('../middleware/editWindowMiddleware');

const {
  validateImage,
  validateVideo,
  MAX_IMAGES_PER_POST,
  MAX_IMAGE_SIZE_BYTES,
  MAX_VIDEOS_PER_POST,
  MAX_VIDEO_SIZE_BYTES
} = require('../middleware/mediaValidationMiddleware');

const {
  uploadImage,
  uploadVideo,
  deleteMedia
} = require('../services/cloudinaryService');

const {
  generatePostIdempotencyKey,
  checkPostDuplicate,
  canUserViewPost,
  parseContentTags
} = require('../utils/postSecurity');

async function runFoundationTests() {
  console.log('================================================================');
  console.log(' VYLO Module 1: Public Space - Phase 1 Foundation Test Suite');
  console.log('================================================================\n');

  let passed = 0;
  let total = 0;

  async function testCase(name, fn) {
    total++;
    try {
      await fn();
      console.log(`  [PASS] Test ${total}: ${name}`);
      passed++;
    } catch (err) {
      console.error(`  [FAIL] Test ${total}: ${name}`);
      console.error(`         Error: ${err.message}`);
      if (err.stack) console.error(`         ${err.stack.split('\n')[1]}`);
    }
  }

  // Reset database before test run
  db.reset();

  // Seed baseline test users
  const userA = await User.create({
    name: 'Alice Creator',
    email: 'alice@vylo.com',
    password: 'Password123'
  });

  const userB = await User.create({
    name: 'Bob Streamer',
    email: 'bob@vylo.com',
    password: 'Password123'
  });

  const userC = await User.create({
    name: 'Charlie Gamer',
    email: 'charlie@vylo.com',
    password: 'Password123'
  });

  // --- SUITE 1: MongoDB Models & Validations ---
  console.log('\n--- Suite 1: MongoDB Schemas & Model Validation ---');

  await testCase('Post model creates and supports all required fields and statuses', async () => {
    const post = await Post.create({
      author: userA._id,
      content: 'Hello VYLO Public Space! #tech #stream @bob',
      mediaType: 'IMAGE',
      mediaUrls: ['https://example.com/image1.jpg'],
      hashtags: ['tech', 'stream'],
      privacy: 'PUBLIC',
      friendCountAtCreation: 3,
      idempotencyKey: 'test-key-1'
    });

    assert.ok(post._id);
    assert.strictEqual(post.author.toString(), userA._id.toString());
    assert.strictEqual(post.mediaType, 'IMAGE');
    assert.strictEqual(post.privacy, 'PUBLIC');
    assert.strictEqual(post.friendCountAtCreation, 3);
    assert.strictEqual(post.status, 'ACTIVE');
    assert.strictEqual(post.isEdited, false);
    assert.ok(post.createdAt);
  });

  await testCase('Friendship model prevents self-friendship', async () => {
    let failed = false;
    try {
      await Friendship.create({
        requester: userA._id,
        recipient: userA._id,
        status: 'PENDING'
      });
    } catch (err) {
      failed = true;
      assert.match(err.message, /cannot send friend requests to themselves/i);
    }
    assert.strictEqual(failed, true, 'Self-friendship must be rejected');
  });

  await testCase('Follow model prevents self-following', async () => {
    let failed = false;
    try {
      await Follow.create({
        followerId: userB._id,
        followingId: userB._id
      });
    } catch (err) {
      failed = true;
      assert.match(err.message, /cannot follow themselves/i);
    }
    assert.strictEqual(failed, true, 'Self-following must be rejected');
  });

  await testCase('PostComment and Notification models create valid records', async () => {
    const post = db.posts[0];
    const comment = await PostComment.create({
      postId: post._id,
      author: userB._id,
      content: 'Awesome post Alice!'
    });
    assert.ok(comment._id);
    assert.strictEqual(comment.content, 'Awesome post Alice!');

    const notif = await Notification.create({
      recipient: userA._id,
      sender: userB._id,
      type: 'POST_COMMENT',
      entityId: post._id,
      entityModel: 'Post',
      message: 'Bob Streamer commented on your post'
    });
    assert.ok(notif._id);
    assert.strictEqual(notif.isRead, false);
  });

  // --- SUITE 2: Posting Limit Quota Matrix & Calendar Day Boundary ---
  console.log('\n--- Suite 2: Posting Limit Quota Matrix & Calendar Day Boundary ---');

  await testCase('calculateDailyPostingQuota accurately reflects the agreed matrix', () => {
    // 0 friends -> 0 posts
    assert.strictEqual(calculateDailyPostingQuota(0), 0);
    // 1 friend -> 1 post
    assert.strictEqual(calculateDailyPostingQuota(1), 1);
    // 2-5 friends -> 2 posts
    assert.strictEqual(calculateDailyPostingQuota(2), 2);
    assert.strictEqual(calculateDailyPostingQuota(3), 2);
    assert.strictEqual(calculateDailyPostingQuota(5), 2);
    // 6-10 friends -> 5 posts
    assert.strictEqual(calculateDailyPostingQuota(6), 5);
    assert.strictEqual(calculateDailyPostingQuota(8), 5);
    assert.strictEqual(calculateDailyPostingQuota(10), 5);
    // > 10 friends -> Unlimited (Infinity)
    assert.strictEqual(calculateDailyPostingQuota(11), Infinity);
    assert.strictEqual(calculateDailyPostingQuota(50), Infinity);
  });

  await testCase('Calendar day boundary sets 00:00:00.000 to 23:59:59.999', () => {
    const testDate = new Date('2026-11-14T15:30:00.000Z');
    const { startOfDay, endOfDay } = getCalendarDayBounds('UTC', testDate);

    assert.strictEqual(startOfDay.toISOString(), '2026-11-14T00:00:00.000Z');
    assert.strictEqual(endOfDay.toISOString(), '2026-11-14T23:59:59.999Z');
  });

  await testCase('User with 0 accepted friends has quota = 0 and canPost = false', async () => {
    // userC has 0 friends
    const quota = await getUserPostingQuota(userC._id);
    assert.strictEqual(quota.friendCount, 0);
    assert.strictEqual(quota.dailyQuota, 0);
    assert.strictEqual(quota.canPost, false);
  });

  await testCase('User with 1 accepted friend gets quota = 1 and blocks after 1 post', async () => {
    // Create 1 accepted friendship for userB
    await Friendship.create({
      requester: userA._id,
      recipient: userB._id,
      status: 'ACCEPTED'
    });

    let quota = await getUserPostingQuota(userB._id);
    assert.strictEqual(quota.friendCount, 1);
    assert.strictEqual(quota.dailyQuota, 1);
    assert.strictEqual(quota.canPost, true);
    assert.strictEqual(quota.remaining, 1);

    // Create 1 post for userB today
    await Post.create({
      author: userB._id,
      content: 'First post of the day!'
    });

    quota = await getUserPostingQuota(userB._id);
    assert.strictEqual(quota.postsToday, 1);
    assert.strictEqual(quota.remaining, 0);
    assert.strictEqual(quota.canPost, false, 'Should be blocked after 1 post');
  });

  await testCase('Posting limit middleware halts requests exceeding daily quota with HTTP 429', async () => {
    // Test userC (0 friends) through checkPostingLimit
    let statusCode = null;
    let jsonBody = null;

    const mockReq = { user: { _id: userC._id } };
    const mockRes = {
      status: (code) => { statusCode = code; return mockRes; },
      json: (data) => { jsonBody = data; return mockRes; }
    };
    const mockNext = () => { statusCode = 200; };

    await checkPostingLimit(mockReq, mockRes, mockNext);
    assert.strictEqual(statusCode, 429);
    assert.strictEqual(jsonBody.code, 'POSTING_QUOTA_ZERO_FRIENDS');
    assert.match(jsonBody.message, /need at least 1 accepted friend/i);
  });

  // --- SUITE 3: Edit Window Middleware & Deletion Authorization ---
  console.log('\n--- Suite 3: 15-Minute Edit Window & Deletion Authorization ---');

  await testCase('Editing post within 15 minutes is approved', async () => {
    // Create post authored by userA 5 minutes ago
    const recentPost = await Post.create({
      author: userA._id,
      content: 'Fresh content',
      createdAt: new Date(Date.now() - 5 * 60 * 1000)
    });

    let nextCalled = false;
    const req = {
      params: { id: recentPost._id.toString() },
      user: { _id: userA._id }
    };
    const res = {
      status: () => res,
      json: () => res
    };

    await checkEditWindow(req, res, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, true, 'Edit within 15 minutes must pass');
    assert.ok(req.post);
  });

  await testCase('Editing post after 15 minutes is rejected with HTTP 403 EDIT_WINDOW_EXPIRED', async () => {
    // Create post authored by userA 16 minutes ago
    const oldPost = await Post.create({
      author: userA._id,
      content: 'Old content',
      createdAt: new Date(Date.now() - 16 * 60 * 1000)
    });

    let statusCode = null;
    let jsonBody = null;
    const req = {
      params: { id: oldPost._id.toString() },
      user: { _id: userA._id }
    };
    const res = {
      status: (code) => { statusCode = code; return res; },
      json: (data) => { jsonBody = data; return res; }
    };

    await checkEditWindow(req, res, () => {});
    assert.strictEqual(statusCode, 403);
    assert.strictEqual(jsonBody.code, 'EDIT_WINDOW_EXPIRED');
    assert.match(jsonBody.message, /only permitted within 15 minutes/i);
  });

  await testCase('Non-author edit attempt is rejected with HTTP 403', async () => {
    const post = await Post.create({
      author: userA._id,
      content: "Alice's post",
      createdAt: new Date()
    });

    let statusCode = null;
    const req = {
      params: { id: post._id.toString() },
      user: { _id: userB._id } // Bob trying to edit Alice's post
    };
    const res = {
      status: (code) => { statusCode = code; return res; },
      json: () => res
    };

    await checkEditWindow(req, res, () => {});
    assert.strictEqual(statusCode, 403);
  });

  await testCase('Post author can delete their post even after 15 minutes', async () => {
    const oldPost = await Post.create({
      author: userA._id,
      content: 'Post from yesterday',
      createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000) // 1 day ago
    });

    let nextCalled = false;
    const req = {
      params: { id: oldPost._id.toString() },
      user: { _id: userA._id }
    };
    const res = {
      status: () => res,
      json: () => res
    };

    await checkPostDeletionAuth(req, res, () => { nextCalled = true; });
    assert.strictEqual(nextCalled, true, 'Author deletion must not be blocked by time');
  });

  // --- SUITE 4: Media Validation ---
  console.log('\n--- Suite 4: Media Validation (Images & Videos) ---');

  await testCase('Validates image format and size constraints', () => {
    // Valid image (JPG, 2MB)
    assert.strictEqual(validateImage({ name: 'photo.jpg', size: 2 * 1024 * 1024, mimetype: 'image/jpeg' }).isValid, true);
    // Valid image (PNG, WEBP, GIF)
    assert.strictEqual(validateImage({ name: 'banner.png', size: 5 * 1024 * 1024, mimetype: 'image/png' }).isValid, true);
    assert.strictEqual(validateImage({ name: 'art.webp', size: 1 * 1024 * 1024, mimetype: 'image/webp' }).isValid, true);
    assert.strictEqual(validateImage({ name: 'anim.gif', size: 4 * 1024 * 1024, mimetype: 'image/gif' }).isValid, true);

    // Invalid format (BMP, EXE)
    assert.strictEqual(validateImage({ name: 'vector.bmp', size: 1024, mimetype: 'image/bmp' }).isValid, false);
    assert.strictEqual(validateImage({ name: 'malware.exe', size: 1024, mimetype: 'application/octet-stream' }).isValid, false);

    // Invalid size (> 10 MB)
    const oversized = validateImage({ name: 'huge.png', size: 11 * 1024 * 1024, mimetype: 'image/png' });
    assert.strictEqual(oversized.isValid, false);
    assert.match(oversized.message, /exceeds maximum allowed size of 10 MB/);
  });

  await testCase('Validates video format and size constraints', () => {
    // Valid video (MP4, 45MB)
    assert.strictEqual(validateVideo({ name: 'clip.mp4', size: 45 * 1024 * 1024, mimetype: 'video/mp4' }).isValid, true);
    // Valid video (WEBM, 20MB)
    assert.strictEqual(validateVideo({ name: 'stream.webm', size: 20 * 1024 * 1024, mimetype: 'video/webm' }).isValid, true);

    // Invalid format (AVI, MKV)
    assert.strictEqual(validateVideo({ name: 'movie.avi', size: 50 * 1024 * 1024, mimetype: 'video/x-msvideo' }).isValid, false);

    // Invalid size (> 100 MB)
    const oversized = validateVideo({ name: 'raw.mp4', size: 105 * 1024 * 1024, mimetype: 'video/mp4' });
    assert.strictEqual(oversized.isValid, false);
    assert.match(oversized.message, /exceeds maximum allowed size of 100 MB/);
  });

  // --- SUITE 5: Cloudinary Integration ---
  console.log('\n--- Suite 5: Cloudinary Integration & Security ---');

  await testCase('Cloudinary service securely uploads image and returns secure CDN URL without leaking secrets', async () => {
    const uploadRes = await uploadImage('sample-file-path.jpg');
    assert.strictEqual(uploadRes.success, true);
    assert.ok(uploadRes.url.startsWith('https://res.cloudinary.com/'));
    assert.ok(uploadRes.publicId);
    assert.strictEqual(uploadRes.format, 'webp');
    // Ensure no secrets leaked in response
    assert.strictEqual(uploadRes.api_secret, undefined);
    assert.strictEqual(uploadRes.apiKey, undefined);
  });

  await testCase('Cloudinary service securely uploads video', async () => {
    const uploadRes = await uploadVideo('sample-video.mp4');
    assert.strictEqual(uploadRes.success, true);
    assert.ok(uploadRes.url.includes('/video/upload/'));
    assert.strictEqual(uploadRes.format, 'mp4');
    assert.ok(uploadRes.duration > 0);
  });

  // --- SUITE 6: Security, Duplicate Prevention & Moderation ---
  console.log('\n--- Suite 6: Security, Duplicate Prevention & Moderation ---');

  await testCase('Database-backed duplicate prevention catches identical content within window', async () => {
    const key = await checkPostDuplicate(Post, userA._id, 'Unique post content 123', []);
    assert.ok(key);

    // Save post with that idempotency key
    await Post.create({
      author: userA._id,
      content: 'Unique post content 123',
      idempotencyKey: key,
      createdAt: new Date()
    });

    // Immediate duplicate attempt should throw 409
    let threw = false;
    try {
      await checkPostDuplicate(Post, userA._id, 'Unique post content 123', []);
    } catch (dupErr) {
      threw = true;
      assert.strictEqual(dupErr.statusCode, 409);
      assert.strictEqual(dupErr.code, 'DUPLICATE_POST');
    }
    assert.strictEqual(threw, true, 'Duplicate post must be rejected with 409');
  });

  await testCase('Privacy rules enforce access controls accurately', async () => {
    // Public post -> Anyone can view
    const publicPost = { author: userA._id, privacy: 'PUBLIC', status: 'ACTIVE' };
    assert.strictEqual(await canUserViewPost(publicPost, userC._id), true);

    // Private post -> Only author can view
    const privatePost = { author: userA._id, privacy: 'PRIVATE', status: 'ACTIVE' };
    assert.strictEqual(await canUserViewPost(privatePost, userA._id), true);
    assert.strictEqual(await canUserViewPost(privatePost, userB._id), false);

    // Friends-only post -> Only accepted friends and author can view
    const friendsPost = { author: userA._id, privacy: 'FRIENDS_ONLY', status: 'ACTIVE' };
    // userA and userB are accepted friends
    assert.strictEqual(await canUserViewPost(friendsPost, userB._id), true);
    // userA and userC are NOT friends
    assert.strictEqual(await canUserViewPost(friendsPost, userC._id), false);
  });

  await testCase('Moderation: 5 distinct user reports trigger FLAGGED status on post', async () => {
    const targetPost = await Post.create({
      author: userB._id,
      content: 'Controversial post subject to reports',
      status: 'ACTIVE'
    });

    // Create 4 distinct reporters
    const reporters = [];
    for (let i = 1; i <= 5; i++) {
      reporters.push(await User.create({
        name: `Reporter ${i}`,
        email: `reporter${i}@vylo.com`,
        password: 'Pass123'
      }));
    }

    // Reports 1-4: status remains ACTIVE
    for (let i = 0; i < 4; i++) {
      const res = await PostReport.processReport({
        postId: targetPost._id,
        reporterId: reporters[i]._id,
        reason: 'SPAM',
        description: 'Repeated advertisement'
      });
      assert.strictEqual(res.isFlagged, false);
      assert.strictEqual(res.totalReports, i + 1);
    }

    // Check post still ACTIVE
    let currentPost = await Post.findById(targetPost._id);
    assert.strictEqual(currentPost.status, 'ACTIVE');

    // Report 5: Threshold reached -> post becomes FLAGGED!
    const res5 = await PostReport.processReport({
      postId: targetPost._id,
      reporterId: reporters[4]._id,
      reason: 'SPAM',
      description: 'Fifth report'
    });
    assert.strictEqual(res5.isFlagged, true);
    assert.strictEqual(res5.totalReports, 5);

    currentPost = await Post.findById(targetPost._id);
    assert.strictEqual(currentPost.status, 'FLAGGED');
    assert.strictEqual(currentPost.reportsCount, 5);
  });

  await testCase('Tag and mention parser extracts hashtags and usernames properly', () => {
    const { hashtags, mentions } = parseContentTags(
      'Check out the new stream on #vylo and #coding! CC @alice and @bob.'
    );
    assert.deepStrictEqual(hashtags, ['vylo', 'coding']);
    assert.deepStrictEqual(mentions, ['alice', 'bob']);
  });

  console.log('\n================================================================');
  console.log(` RESULTS: ${passed}/${total} FOUNDATION TESTS PASSED (${((passed / total) * 100).toFixed(0)}%)`);
  console.log('================================================================\n');

  if (passed === total) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runFoundationTests().catch((e) => {
  console.error('Fatal error in foundation test suite:', e);
  process.exit(1);
});
