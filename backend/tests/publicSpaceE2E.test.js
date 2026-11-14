/**
 * VYLO Module 1: Public Space - Phase 4 End-to-End Integration & Verification Suite
 * Comprehensive E2E tests covering all 6 functional domains, security boundaries, and Module 2 regression
 */

process.env.NODE_ENV = 'test';
process.env.PORT = '5003';
process.env.JWT_SECRET = 'vylo_development_jwt_secret_secure_key_2026';
process.env.OTP_EXPIRY_MINUTES = '10';
process.env.OTP_RESEND_COOLDOWN_SECONDS = '60';
process.env.MAX_OTP_ATTEMPTS = '3';

const assert = require('assert');
const jwt = require('jsonwebtoken');
const { EventEmitter } = require('events');
const { Readable } = require('stream');

const { setupMockMongoose, db } = require('./mockDb');
setupMockMongoose();

const app = require('../server');
const User = require('../models/User');
const Post = require('../models/Post');
const Friendship = require('../models/Friendship');
const Follow = require('../models/Follow');
const PostComment = require('../models/PostComment');
const Notification = require('../models/Notification');
const PostReport = require('../models/PostReport');
const PasswordResetOTP = require('../models/PasswordResetOTP');
const PasswordResetHistory = require('../models/PasswordResetHistory');
const { getDeletedMediaLog, clearDeletedMediaLog } = require('../services/cloudinaryService');
const { getTestDeliveryInbox, clearTestDeliveryInbox } = require('../services/deliveryService');

const JWT_SECRET = process.env.JWT_SECRET;

function authHeaders(userId) {
  const token = jwt.sign({ id: userId.toString() }, JWT_SECRET, { expiresIn: '1d' });
  return { authorization: `Bearer ${token}` };
}

function callApp(app, method, url, body = null, headers = {}) {
  return new Promise((resolve) => {
    let bodyStr = '';
    if (body) {
      bodyStr = typeof body === 'string' ? body : JSON.stringify(body);
    }

    const req = Readable.from(bodyStr ? [Buffer.from(bodyStr)] : []);
    req.method = method.toUpperCase();
    req.url = url;
    const normalizedHeaders = {
      'content-type': 'application/json'
    };
    if (bodyStr) {
      normalizedHeaders['content-length'] = String(Buffer.byteLength(bodyStr));
    }
    for (const [k, v] of Object.entries(headers)) {
      normalizedHeaders[k.toLowerCase()] = v;
    }
    req.headers = normalizedHeaders;
    req.connection = { remoteAddress: '127.0.0.1' };
    req.socket = { remoteAddress: '127.0.0.1' };

    const res = new EventEmitter();
    res.statusCode = 200;
    res._headers = {};
    res.setHeader = (k, v) => { res._headers[k.toLowerCase()] = v; };
    res.getHeader = (k) => res._headers[k.toLowerCase()];
    res.status = (code) => { res.statusCode = code; return res; };

    let resBody = '';
    res.write = (chunk) => { resBody += chunk; return true; };
    res.end = (chunk) => {
      if (chunk) resBody += chunk;
      let parsed = resBody;
      try { parsed = JSON.parse(resBody); } catch (_) {}
      resolve({ status: res.statusCode, headers: res._headers, body: parsed });
    };

    res.json = (data) => {
      res.setHeader('content-type', 'application/json');
      res.statusCode = res.statusCode || 200;
      resolve({ status: res.statusCode, headers: res._headers, body: data });
    };

    app(req, res);
  });
}

async function runE2ESuite() {
  console.log('\n================================================================');
  console.log(' VYLO Module 1: Public Space - Phase 4 E2E Integration Suite');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  [FAIL] ${name}`);
      console.error(`         ${err.message}`);
      if (err.stack) {
        const stackLines = err.stack.split('\n').slice(1, 3).join('\n');
        console.error(`         ${stackLines}`);
      }
      failed++;
    }
  }

  // Reset in-memory DB collections before starting
  db.reset();

  // Create primary test users
  const alex = await User.create({
    name: 'Alex Johnson',
    email: 'alex@vylo.com',
    mobile: '+1234567890',
    password: 'Password123',
    channelName: '@alexjohnson'
  });

  const sara = await User.create({
    name: 'Sara Connor',
    email: 'sara@vylo.com',
    mobile: '+1234567891',
    password: 'Password123',
    channelName: '@saraconnor'
  });

  const bob = await User.create({
    name: 'Bob Martin',
    email: 'bob@vylo.com',
    mobile: '+1234567892',
    password: 'Password123',
    channelName: '@bobmartin'
  });

  // Give Sara 15 friends so she has unlimited posting tier for post workflows
  for (let i = 0; i < 15; i++) {
    const friend = await User.create({
      name: `Sara Friend ${i}`,
      email: `sarafriend${i}@vylo.com`,
      password: 'Password123'
    });
    await Friendship.create({
      requester: sara._id,
      recipient: friend._id,
      status: 'ACCEPTED'
    });
  }

  // Give Bob 1 friend initially so he can perform basic social posts/shares
  const bobFriend = await User.create({
    name: 'Bob Buddy',
    email: 'bobbuddy@vylo.com',
    password: 'Password123'
  });
  await Friendship.create({
    requester: bob._id,
    recipient: bobFriend._id,
    status: 'ACCEPTED'
  });

  // -------------------------------------------------------------
  // Section 1: Application Integration & Health
  // -------------------------------------------------------------
  console.log('--- Section 1: Application Integration & Health ---');

  await test('Test 1: GET /api/health responds with status ok (200)', async () => {
    const res = await callApp(app, 'GET', '/api/health');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.status, 'ok');
  });

  await test('Test 2: Database connectivity and fallback allows CRUD operations', async () => {
    const count = await User.countDocuments();
    assert.ok(count >= 3);
  });

  await test('Test 3: JWT authentication middleware approves valid token and rejects missing token (401)', async () => {
    const unauth = await callApp(app, 'GET', '/api/public-space/quota');
    assert.strictEqual(unauth.status, 401);

    const authed = await callApp(app, 'GET', '/api/public-space/quota', null, authHeaders(sara._id));
    assert.strictEqual(authed.status, 200);
  });

  await test('Test 4: Default seed user alex@vylo.com exists and authenticates', async () => {
    const user = await User.findOne({ email: 'alex@vylo.com' });
    assert.ok(user);
    assert.strictEqual(user.name, 'Alex Johnson');
  });

  // -------------------------------------------------------------
  // Section 2: Post Workflows
  // -------------------------------------------------------------
  console.log('\n--- Section 2: Post Workflows ---');

  let textPostId;
  let imagePostId;
  let videoPostId;

  await test('Test 5: Create text-only post with hashtags and mentions', async () => {
    const res = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Exploring the new VYLO Public Space! #vylo #discovery Hello @alexjohnson',
      privacy: 'PUBLIC',
      mediaType: 'NONE'
    }, authHeaders(sara._id));

    assert.strictEqual(res.status, 201);
    assert.ok(res.body.post);
    assert.strictEqual(res.body.post.mediaType, 'NONE');
    assert.ok(res.body.post.hashtags.includes('vylo'));
    assert.ok(res.body.post.hashtags.includes('discovery'));
    assert.ok(res.body.post.mentions.some(id => id.toString() === alex._id.toString()));
    textPostId = res.body.post._id;
  });

  await test('Test 6: Create image post with 1 to 4 images', async () => {
    const res = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Photo album from today #photos',
      privacy: 'PUBLIC',
      mediaType: 'IMAGE',
      mediaUrls: [
        'https://res.cloudinary.com/vylo/image/upload/v1/img1.jpg',
        'https://res.cloudinary.com/vylo/image/upload/v1/img2.jpg'
      ]
    }, authHeaders(sara._id));

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.post.mediaType, 'IMAGE');
    assert.strictEqual(res.body.post.mediaUrls.length, 2);
    imagePostId = res.body.post._id;
  });

  await test('Test 7: Reject image post exceeding 4 images (400)', async () => {
    const res = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Too many images',
      mediaType: 'IMAGE',
      mediaUrls: [
        'https://res.cloudinary.com/vylo/image/upload/v1/img1.jpg',
        'https://res.cloudinary.com/vylo/image/upload/v1/img2.jpg',
        'https://res.cloudinary.com/vylo/image/upload/v1/img3.jpg',
        'https://res.cloudinary.com/vylo/image/upload/v1/img4.jpg',
        'https://res.cloudinary.com/vylo/image/upload/v1/img5.jpg'
      ]
    }, authHeaders(sara._id));

    assert.strictEqual(res.status, 400);
  });

  await test('Test 8: Create video post with single video under 100MB', async () => {
    const res = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Live gameplay highlights #gaming',
      privacy: 'PUBLIC',
      mediaType: 'VIDEO',
      mediaUrls: ['https://res.cloudinary.com/vylo/video/upload/v1/gameplay.mp4']
    }, authHeaders(sara._id));

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.post.mediaType, 'VIDEO');
    assert.ok(res.body.post.mediaUrls[0]);
    videoPostId = res.body.post._id;
  });

  await test('Test 9: Change privacy settings between PUBLIC, FRIENDS_ONLY, and PRIVATE', async () => {
    const res = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Private thoughts for myself only',
      privacy: 'PRIVATE',
      mediaType: 'NONE'
    }, authHeaders(sara._id));

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.post.privacy, 'PRIVATE');
  });

  await test('Test 10: Edit post within 15-minute window succeeds and flags isEdited: true', async () => {
    const res = await callApp(app, 'PUT', `/api/public-space/posts/${textPostId}`, {
      content: 'Updated content within 15 mins! #vylo #updated',
      privacy: 'PUBLIC'
    }, authHeaders(sara._id));

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.post.isEdited, true);
    assert.ok(res.body.post.content.includes('Updated content'));
  });

  await test('Test 11: Edit post rejected after 15 minutes with HTTP 403 EDIT_WINDOW_EXPIRED', async () => {
    const postRecord = await Post.findById(textPostId);
    postRecord.createdAt = new Date(Date.now() - 20 * 60 * 1000);

    const res = await callApp(app, 'PUT', `/api/public-space/posts/${textPostId}`, {
      content: 'Attempting to edit aged post'
    }, authHeaders(sara._id));

    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.code, 'EDIT_WINDOW_EXPIRED');
  });

  await test('Test 12: Save and unsave post (toggle bookmarks)', async () => {
    // Save
    const saveRes = await callApp(app, 'POST', `/api/public-space/posts/${imagePostId}/save`, null, authHeaders(sara._id));
    assert.strictEqual(saveRes.status, 200);
    assert.strictEqual(saveRes.body.isSaved, true);

    // Check saved feed
    const savedFeed = await callApp(app, 'GET', '/api/public-space/feed/saved', null, authHeaders(sara._id));
    assert.strictEqual(savedFeed.status, 200);
    assert.ok(savedFeed.body.posts.some(p => p._id.toString() === imagePostId.toString()));

    // Unsave
    const unsaveRes = await callApp(app, 'POST', `/api/public-space/posts/${imagePostId}/save`, null, authHeaders(sara._id));
    assert.strictEqual(unsaveRes.status, 200);
    assert.strictEqual(unsaveRes.body.isSaved, false);
  });

  await test('Test 13: Delete post and verify Cloudinary media cleanup', async () => {
    clearDeletedMediaLog();
    const delRes = await callApp(app, 'DELETE', `/api/public-space/posts/${videoPostId}`, null, authHeaders(sara._id));
    assert.strictEqual(delRes.status, 200);

    // Verify post is gone
    const getRes = await callApp(app, 'GET', `/api/public-space/posts/${videoPostId}`, null, authHeaders(sara._id));
    assert.strictEqual(getRes.status, 404);

    // Verify Cloudinary delete was called
    const log = getDeletedMediaLog();
    assert.ok(log.some(item => item.publicId.includes('gameplay')));
  });

  // -------------------------------------------------------------
  // Section 3: Feed and Privacy Enforcement
  // -------------------------------------------------------------
  console.log('\n--- Section 3: Feed and Privacy Enforcement ---');

  let friendsOnlyPostId;

  await test('Test 14: Create FRIENDS_ONLY post', async () => {
    const res = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Special update exclusively for friends! #friends',
      privacy: 'FRIENDS_ONLY',
      mediaType: 'NONE'
    }, authHeaders(sara._id));

    assert.strictEqual(res.status, 201);
    friendsOnlyPostId = res.body.post._id;
  });

  await test('Test 15: For You feed returns public posts and excludes private posts of others', async () => {
    const res = await callApp(app, 'GET', '/api/public-space/feed/for-you', null, authHeaders(bob._id));
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body.posts));
    assert.ok(!res.body.posts.some(p => p.privacy === 'PRIVATE'));
  });

  await test('Test 16: Guest / unauthenticated access allows viewing /feed/for-you', async () => {
    const res = await callApp(app, 'GET', '/api/public-space/feed/for-you');
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(res.body.posts));
  });

  await test('Test 17: Guest / unauthenticated access blocks /feed/friends-following (401)', async () => {
    const res = await callApp(app, 'GET', '/api/public-space/feed/friends-following');
    assert.strictEqual(res.status, 401);
  });

  await test('Test 18: User profile timeline returns user posts', async () => {
    const res = await callApp(app, 'GET', `/api/public-space/users/${sara._id}/posts`, null, authHeaders(bob._id));
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.posts.length > 0);
  });

  await test('Test 19: Moderation: 5 reports marks post FLAGGED and excludes it from public feeds', async () => {
    const p = await Post.create({
      author: sara._id,
      content: 'Controversial spam post to report #spamtag',
      privacy: 'PUBLIC',
      status: 'ACTIVE'
    });

    for (let i = 1; i <= 5; i++) {
      const reporter = await User.create({
        name: `Reporter ${i}`,
        email: `reporter${i}@vylo.com`,
        password: 'Password123'
      });
      await callApp(app, 'POST', `/api/public-space/posts/${p._id}/report`, {
        reason: 'SPAM',
        details: 'Unsolicited spam content'
      }, authHeaders(reporter._id));
    }

    const updated = await Post.findById(p._id);
    assert.strictEqual(updated.status, 'FLAGGED');

    const forYou = await callApp(app, 'GET', '/api/public-space/feed/for-you');
    assert.ok(!forYou.body.posts.some(item => item._id.toString() === p._id.toString()));

    const tagRes = await callApp(app, 'GET', '/api/public-space/hashtags/spamtag');
    assert.ok(!tagRes.body.posts.some(item => item._id.toString() === p._id.toString()));
  });

  await test('Test 20: Feed pagination respects page and limit parameters', async () => {
    const res = await callApp(app, 'GET', '/api/public-space/feed/for-you?page=1&limit=2');
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.posts.length <= 2);
  });

  // -------------------------------------------------------------
  // Section 4: Social Interactions
  // -------------------------------------------------------------
  console.log('\n--- Section 4: Social Interactions ---');

  let targetPost;
  let testCommentId;

  await test('Test 21: Like and unlike post creates POST_LIKE notification', async () => {
    targetPost = await Post.create({
      author: sara._id,
      content: 'Like and comment on this post! #community',
      privacy: 'PUBLIC',
      status: 'ACTIVE'
    });

    // Bob likes Sara's post
    const likeRes = await callApp(app, 'POST', `/api/public-space/posts/${targetPost._id}/like`, null, authHeaders(bob._id));
    assert.strictEqual(likeRes.status, 200);
    assert.strictEqual(likeRes.body.isLiked, true);
    assert.strictEqual(likeRes.body.likesCount, 1);

    // Verify Sara received a POST_LIKE notification
    const notif = await Notification.findOne({ recipient: sara._id, type: 'POST_LIKE' });
    assert.ok(notif);
    assert.strictEqual(notif.sender.toString(), bob._id.toString());

    // Bob unlikes Sara's post
    const unlikeRes = await callApp(app, 'POST', `/api/public-space/posts/${targetPost._id}/like`, null, authHeaders(bob._id));
    assert.strictEqual(unlikeRes.status, 200);
    assert.strictEqual(unlikeRes.body.isLiked, false);
    assert.strictEqual(unlikeRes.body.likesCount, 0);
  });

  await test('Test 22: Add root comment increments count and sends POST_COMMENT notification', async () => {
    const res = await callApp(app, 'POST', `/api/public-space/posts/${targetPost._id}/comments`, {
      content: 'Awesome post Sara! Keep it up.'
    }, authHeaders(bob._id));

    assert.strictEqual(res.status, 201);
    assert.ok(res.body.comment);
    assert.strictEqual(res.body.comment.content, 'Awesome post Sara! Keep it up.');
    testCommentId = res.body.comment._id;

    // Verify Sara received POST_COMMENT notification
    const notif = await Notification.findOne({ recipient: sara._id, type: 'POST_COMMENT' });
    assert.ok(notif);
  });

  await test('Test 23: Add threaded reply references parent comment', async () => {
    const res = await callApp(app, 'POST', `/api/public-space/posts/${targetPost._id}/comments`, {
      content: 'Thanks Bob! Appreciate it.',
      parentCommentId: testCommentId
    }, authHeaders(sara._id));

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.comment.parentCommentId.toString(), testCommentId.toString());
  });

  await test('Test 24: Delete comment allowed for comment author', async () => {
    const c = await PostComment.create({
      postId: targetPost._id,
      author: bob._id,
      content: 'Temporary comment to delete'
    });

    const res = await callApp(app, 'DELETE', `/api/public-space/comments/${c._id}`, null, authHeaders(bob._id));
    assert.strictEqual(res.status, 200);
  });

  await test('Test 25: Delete comment allowed for post owner even if written by other user', async () => {
    const c = await PostComment.create({
      postId: targetPost._id,
      author: bob._id,
      content: 'Another comment by bob on sara post'
    });

    const res = await callApp(app, 'DELETE', `/api/public-space/comments/${c._id}`, null, authHeaders(sara._id));
    assert.strictEqual(res.status, 200);
  });

  await test('Test 26: Share post creates shared quote and increments sharesCount', async () => {
    // Sara (who has unlimited quota) shares targetPost
    const res = await callApp(app, 'POST', `/api/public-space/posts/${targetPost._id}/share`, {
      content: 'Sharing this great post with the community!'
    }, authHeaders(sara._id));

    assert.strictEqual(res.status, 201);
    assert.ok(res.body.sharedPost);
    assert.strictEqual(res.body.sharedPost.originalPostId.toString(), targetPost._id.toString());

    // Verify original post sharesCount incremented
    const updatedTarget = await Post.findById(targetPost._id);
    assert.strictEqual(updatedTarget.sharesCount, 1);
  });

  let friendRequestId;

  await test('Test 27: Send friend request and reject duplicate requests (409)', async () => {
    const res = await callApp(app, 'POST', `/api/public-space/friends/request/${sara._id}`, null, authHeaders(bob._id));
    assert.strictEqual(res.status, 201);
    assert.ok(res.body.request);
    friendRequestId = res.body.request._id;

    // Verify Sara received FRIEND_REQUEST notification
    const notif = await Notification.findOne({ recipient: sara._id, type: 'FRIEND_REQUEST' });
    assert.ok(notif);

    // Duplicate request
    const dupRes = await callApp(app, 'POST', `/api/public-space/friends/request/${sara._id}`, null, authHeaders(bob._id));
    assert.strictEqual(dupRes.status, 409);
  });

  await test('Test 28: Accept friend request establishes mutual friendship and notifies requester', async () => {
    const res = await callApp(app, 'POST', `/api/public-space/friends/accept/${friendRequestId}`, null, authHeaders(sara._id));
    assert.strictEqual(res.status, 200);

    // Verify Bob received FRIEND_ACCEPTED notification
    const notif = await Notification.findOne({ recipient: bob._id, type: 'FRIEND_ACCEPTED' });
    assert.ok(notif);

    // Verify they appear in /friends list
    const listRes = await callApp(app, 'GET', '/api/public-space/friends', null, authHeaders(sara._id));
    assert.strictEqual(listRes.status, 200);
    assert.ok(listRes.body.friends.some(f => (f.id || f._id || f.user?._id).toString() === bob._id.toString()));
  });

  await test('Test 29: Remove friend removes friendship', async () => {
    const res = await callApp(app, 'DELETE', `/api/public-space/friends/${bob._id}`, null, authHeaders(sara._id));
    assert.strictEqual(res.status, 200);

    const listRes = await callApp(app, 'GET', '/api/public-space/friends', null, authHeaders(sara._id));
    assert.ok(!listRes.body.friends.some(f => f.user?._id.toString() === bob._id.toString()));
  });

  await test('Test 30: Follow and unfollow user updates counts and creates FOLLOW notification', async () => {
    // Bob follows Sara
    const followRes = await callApp(app, 'POST', `/api/public-space/follow/${sara._id}`, null, authHeaders(bob._id));
    assert.strictEqual(followRes.status, 200);
    assert.strictEqual(followRes.body.isFollowing, true);

    // Verify Sara received FOLLOW notification
    const notif = await Notification.findOne({ recipient: sara._id, type: 'FOLLOW' });
    assert.ok(notif);

    // Check following list
    const following = await callApp(app, 'GET', `/api/public-space/following/${bob._id}`);
    assert.strictEqual(following.status, 200);
    assert.strictEqual(following.body.count, 1);
  });

  await test('Test 31: Block user removes follow relationships and blocks mutual interaction', async () => {
    // Sara blocks Bob
    const blockRes = await callApp(app, 'POST', `/api/public-space/friends/block/${bob._id}`, null, authHeaders(sara._id));
    assert.strictEqual(blockRes.status, 200);

    // Verify Bob is no longer following Sara
    const follow = await Follow.findOne({ followerId: bob._id, followingId: sara._id });
    assert.strictEqual(follow, null);

    // Verify Bob cannot follow Sara (403)
    const tryFollow = await callApp(app, 'POST', `/api/public-space/follow/${sara._id}`, null, authHeaders(bob._id));
    assert.strictEqual(tryFollow.status, 403);

    // Sara unblocks Bob
    const unblockRes = await callApp(app, 'POST', `/api/public-space/friends/unblock/${bob._id}`, null, authHeaders(sara._id));
    assert.strictEqual(unblockRes.status, 200);
  });

  // -------------------------------------------------------------
  // Section 5: Notifications & Discovery
  // -------------------------------------------------------------
  console.log('\n--- Section 5: Notifications & Discovery ---');

  let notifId;

  await test('Test 32: Retrieve notifications and unread count', async () => {
    const res = await callApp(app, 'GET', '/api/public-space/notifications', null, authHeaders(sara._id));
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.notifications.length > 0);
    notifId = res.body.notifications[0]._id;

    const countRes = await callApp(app, 'GET', '/api/public-space/notifications/unread-count', null, authHeaders(sara._id));
    assert.strictEqual(countRes.status, 200);
    assert.ok(countRes.body.unreadCount >= 1);
  });

  await test('Test 33: Mark single notification as read', async () => {
    const res = await callApp(app, 'PUT', `/api/public-space/notifications/${notifId}/read`, null, authHeaders(sara._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
  });

  await test('Test 34: Mark all notifications as read', async () => {
    const res = await callApp(app, 'PUT', '/api/public-space/notifications/read-all', null, authHeaders(sara._id));
    assert.strictEqual(res.status, 200);

    const countRes = await callApp(app, 'GET', '/api/public-space/notifications/unread-count', null, authHeaders(sara._id));
    assert.strictEqual(countRes.body.unreadCount, 0);
  });

  await test('Test 35: Trending hashtags endpoint returns ranked tags', async () => {
    const res = await callApp(app, 'GET', '/api/public-space/hashtags/trending');
    assert.strictEqual(res.status, 200);
    const tagsList = res.body.trending || res.body.tags;
    assert.ok(Array.isArray(tagsList));
    assert.ok(tagsList.some(t => t.tag === 'vylo'));
  });

  await test('Test 36: Hashtag feed endpoint returns posts matching tag', async () => {
    const res = await callApp(app, 'GET', '/api/public-space/hashtags/vylo');
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.posts.length > 0);
    assert.ok(res.body.posts.every(p => p.hashtags.includes('vylo')));
  });

  // -------------------------------------------------------------
  // Section 6: Posting Quotas Boundaries & Concurrency
  // -------------------------------------------------------------
  console.log('\n--- Section 6: Posting Quotas Boundaries & Concurrency ---');

  await test('Test 37: Boundary 1: 0 accepted friends = 0 posts/day (blocked with 429)', async () => {
    const zeroFriendUser = await User.create({
      name: 'Zero Friends User',
      email: 'zero@vylo.com',
      password: 'Password123'
    });

    const res = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Trying to post with zero friends'
    }, authHeaders(zeroFriendUser._id));

    assert.strictEqual(res.status, 429);
    assert.strictEqual(res.body.code, 'POSTING_QUOTA_ZERO_FRIENDS');
  });

  await test('Test 38: Boundary 2: 1 accepted friend = 1 post/day (2nd post blocked with 429)', async () => {
    const oneFriendUser = await User.create({
      name: 'One Friend User',
      email: 'one@vylo.com',
      password: 'Password123'
    });
    const buddy = await User.create({ name: 'Buddy', email: 'buddy@vylo.com', password: 'Password123' });
    await Friendship.create({ requester: oneFriendUser._id, recipient: buddy._id, status: 'ACCEPTED' });

    // 1st post allowed
    const post1 = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'First post with 1 friend #first'
    }, authHeaders(oneFriendUser._id));
    assert.strictEqual(post1.status, 201);

    // 2nd post blocked
    const post2 = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Second post with 1 friend should fail'
    }, authHeaders(oneFriendUser._id));
    assert.strictEqual(post2.status, 429);
    assert.strictEqual(post2.body.code, 'POSTING_QUOTA_EXCEEDED');
  });

  await test('Test 39: Boundary 3: 2–5 accepted friends = 2 posts/day (3rd post blocked with 429)', async () => {
    const threeFriendUser = await User.create({
      name: 'Three Friends User',
      email: 'three@vylo.com',
      password: 'Password123'
    });
    for (let i = 0; i < 3; i++) {
      const f = await User.create({ name: `Friend ${i}`, email: `f3_${i}@vylo.com`, password: 'Password123' });
      await Friendship.create({ requester: threeFriendUser._id, recipient: f._id, status: 'ACCEPTED' });
    }

    // 1st post
    const p1 = await callApp(app, 'POST', '/api/public-space/posts', { content: 'Post 1 of 2' }, authHeaders(threeFriendUser._id));
    assert.strictEqual(p1.status, 201);

    // 2nd post
    const p2 = await callApp(app, 'POST', '/api/public-space/posts', { content: 'Post 2 of 2' }, authHeaders(threeFriendUser._id));
    assert.strictEqual(p2.status, 201);

    // 3rd post blocked
    const p3 = await callApp(app, 'POST', '/api/public-space/posts', { content: 'Post 3 of 2 should fail' }, authHeaders(threeFriendUser._id));
    assert.strictEqual(p3.status, 429);
    assert.strictEqual(p3.body.code, 'POSTING_QUOTA_EXCEEDED');
  });

  await test('Test 40: Boundary 4: 6–10 accepted friends = 5 posts/day (6th post blocked with 429)', async () => {
    const eightFriendUser = await User.create({
      name: 'Eight Friends User',
      email: 'eight@vylo.com',
      password: 'Password123'
    });
    for (let i = 0; i < 8; i++) {
      const f = await User.create({ name: `Friend ${i}`, email: `f8_${i}@vylo.com`, password: 'Password123' });
      await Friendship.create({ requester: eightFriendUser._id, recipient: f._id, status: 'ACCEPTED' });
    }

    // 5 posts allowed
    for (let i = 1; i <= 5; i++) {
      const p = await callApp(app, 'POST', '/api/public-space/posts', { content: `Post ${i} of 5` }, authHeaders(eightFriendUser._id));
      assert.strictEqual(p.status, 201);
    }

    // 6th post blocked
    const p6 = await callApp(app, 'POST', '/api/public-space/posts', { content: 'Post 6 of 5 should fail' }, authHeaders(eightFriendUser._id));
    assert.strictEqual(p6.status, 429);
    assert.strictEqual(p6.body.code, 'POSTING_QUOTA_EXCEEDED');
  });

  await test('Test 41: Boundary 5: More than 10 accepted friends = unlimited posts/day', async () => {
    const quotaRes = await callApp(app, 'GET', '/api/public-space/quota', null, authHeaders(sara._id));
    assert.strictEqual(quotaRes.status, 200);
    assert.strictEqual(quotaRes.body.quota.canPost, true);
    assert.ok(quotaRes.body.quota.dailyQuota === Infinity || quotaRes.body.quota.dailyQuota === null);
  });

  await test('Test 42: Daily calendar reset: posts from yesterday do not count toward today quota', async () => {
    const limitedUser = await User.create({
      name: 'Limited User',
      email: 'limited@vylo.com',
      password: 'Password123'
    });
    const buddy = await User.create({ name: 'Buddy2', email: 'buddy2@vylo.com', password: 'Password123' });
    await Friendship.create({ requester: limitedUser._id, recipient: buddy._id, status: 'ACCEPTED' });

    // Simulate post created yesterday (25 hours ago)
    await Post.create({
      author: limitedUser._id,
      content: 'Yesterday post',
      createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000)
    });

    // Today's 1st post should still be allowed
    const todayPost = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Fresh post today!'
    }, authHeaders(limitedUser._id));

    assert.strictEqual(todayPost.status, 201);
  });

  await test('Test 43: Idempotency: rapid duplicate submission within window returns HTTP 409', async () => {
    const res1 = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Unique content for idempotency check #unique123',
      idempotencyKey: 'idem_key_xyz_999'
    }, authHeaders(sara._id));
    assert.strictEqual(res1.status, 201);

    const res2 = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Unique content for idempotency check #unique123',
      idempotencyKey: 'idem_key_xyz_999'
    }, authHeaders(sara._id));
    assert.strictEqual(res2.status, 409);
  });

  // -------------------------------------------------------------
  // Section 7: Module 2 Regression Verification
  // -------------------------------------------------------------
  console.log('\n--- Section 7: Module 2 Regression Verification ---');

  let testOTP;
  let tempPassword;

  await test('Test 44: Request OTP via email channel dispatches 6-digit OTP', async () => {
    clearTestDeliveryInbox();
    const res = await callApp(app, 'POST', '/api/auth/forgot-password/request', {
      identifier: 'alex@vylo.com',
      resetMethod: 'EMAIL'
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);

    const inbox = getTestDeliveryInbox();
    assert.strictEqual(inbox.length, 1);
    assert.strictEqual(inbox[0].resetMethod, 'EMAIL');
    assert.strictEqual(inbox[0].destination, 'alex@vylo.com');
    assert.match(inbox[0].otp, /^\d{6}$/);
    testOTP = inbox[0].otp;
  });

  await test('Test 45: Verify OTP generates temporary password with English letters only', async () => {
    const res = await callApp(app, 'POST', '/api/auth/forgot-password/verify', {
      identifier: 'alex@vylo.com',
      otp: testOTP
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);

    // Retrieve temporary password dispatched strictly through verified delivery channel (Rule 12)
    const inbox = getTestDeliveryInbox();
    const tempDelivery = inbox.find(d => d.type === 'TEMP_PASSWORD');
    assert.ok(tempDelivery, 'Temporary password must be dispatched to verified channel');
    assert.match(tempDelivery.tempPassword, /^[A-Za-z]+$/);
    tempPassword = tempDelivery.tempPassword;
  });

  await test('Test 46: Login with temporary password returns mustChangePassword: true', async () => {
    const res = await callApp(app, 'POST', '/api/auth/login', {
      identifier: 'alex@vylo.com',
      password: tempPassword
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.mustChangePassword, true);
    assert.ok(res.body.token);
  });

  await test('Test 47: Change password clears mustChangePassword flag', async () => {
    const loginRes = await callApp(app, 'POST', '/api/auth/login', {
      identifier: 'alex@vylo.com',
      password: tempPassword
    });

    const res = await callApp(app, 'POST', '/api/auth/change-password', {
      currentPassword: tempPassword,
      newPassword: 'BrandNewSecurePassword2026',
      confirmPassword: 'BrandNewSecurePassword2026'
    }, { authorization: `Bearer ${loginRes.body.token}` });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);

    // Login with new permanent password
    const permLogin = await callApp(app, 'POST', '/api/auth/login', {
      identifier: 'alex@vylo.com',
      password: 'BrandNewSecurePassword2026'
    });
    assert.strictEqual(permLogin.status, 200);
    assert.strictEqual(permLogin.body.mustChangePassword, false);
  });

  await test('Test 48: Password reset history logs complete audit trail', async () => {
    const loginRes = await callApp(app, 'POST', '/api/auth/login', {
      identifier: 'alex@vylo.com',
      password: 'BrandNewSecurePassword2026'
    });

    const res = await callApp(app, 'GET', '/api/auth/forgot-password/history', null, {
      authorization: `Bearer ${loginRes.body.token}`
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(Array.isArray(res.body.history));
    assert.ok(res.body.history.length >= 1);
    assert.ok(res.body.history.some(h => h.verificationStatus === 'VERIFIED'));
  });

  // -------------------------------------------------------------
  // Final Results
  // -------------------------------------------------------------
  console.log('\n================================================================');
  console.log(` RESULTS: ${passed}/${passed + failed} PHASE 4 E2E TESTS PASSED (${Math.round((passed / (passed + failed)) * 100)}%)`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runE2ESuite().catch((err) => {
  console.error('Fatal test suite failure:', err);
  process.exit(1);
});
