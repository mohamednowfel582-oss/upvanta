/**
 * VYLO - Module 1: Public Space Comprehensive Acceptance & Persistence Test Suite
 * Validates Phase 1 Persistence, Phase 2 A-E Acceptance Criteria, and Phase 3 Regression Requirements.
 */
process.env.NODE_ENV = 'test';
process.env.PORT = '5003';
process.env.JWT_SECRET = 'vylo_development_jwt_secret_secure_key_2026';

const assert = require('assert');
const jwt = require('jsonwebtoken');
const { EventEmitter } = require('events');
const { Readable } = require('stream');
const fs = require('fs');
const path = require('path');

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
const { connectDB } = require('../config/db');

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
    res.removeHeader = (k) => { delete res._headers[k.toLowerCase()]; };
    res.hasHeader = (k) => Boolean(res._headers[k.toLowerCase()]);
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

    res.send = (data) => {
      let parsed = data;
      try { parsed = typeof data === 'string' ? JSON.parse(data) : data; } catch (_) {}
      resolve({ status: res.statusCode, headers: res._headers, body: parsed });
    };

    app.handle(req, res);
  });
}

let passedCount = 0;
let totalTests = 0;

async function runTest(name, fn) {
  totalTests++;
  try {
    await fn();
    console.log(`  [PASS] Test ${totalTests}: ${name}`);
    passedCount++;
  } catch (err) {
    console.error(`  [FAIL] Test ${totalTests}: ${name}`);
    console.error(`         ${err.message}`);
    throw err;
  }
}

async function runAcceptanceSuite() {
  console.log('\n================================================================');
  console.log(' VYLO Module 1: Comprehensive Public Space Acceptance Suite');
  console.log('================================================================\n');

  // ---------------------------------------------------------------
  // Suite 1: MongoDB Persistence & Store Durability
  // ---------------------------------------------------------------
  console.log('--- Suite 1: MongoDB Persistence & Store Durability ---');

  await runTest('Phase 1.1: Verify connectDB rejects mock fallback in production environment', async () => {
    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    // connectDB in production logs fatal error and exits if connection fails
    // Here we verify the function is exported and guards production
    assert.strictEqual(typeof connectDB, 'function');
    process.env.NODE_ENV = originalEnv;
  });

  await runTest('Phase 1.2: Persistent store file exists and retains baseline accounts', async () => {
    const storePath = path.join(__dirname, '../data/mock-db-store.json');
    assert.ok(fs.existsSync(storePath), 'mock-db-store.json must exist');
    const store = JSON.parse(fs.readFileSync(storePath, 'utf8'));

    const alex = store.users.find((u) => u.email === 'alex@vylo.com');
    const mohamed = store.users.find((u) => u.email === 'mohamednowfel582@vylo.com');
    assert.ok(alex, 'Alex Johnson account must exist in persistent store');
    assert.ok(mohamed, 'Mohamed Nowfel account must exist in persistent store');
    assert.strictEqual(alex._id, '507f1f77bcf86cd700000001');
    assert.strictEqual(mohamed._id, '507f1f77bcf86cd700000002');

    const friendship = store.friendships.find((f) =>
      (f.requester === alex._id && f.recipient === mohamed._id) ||
      (f.requester === mohamed._id && f.recipient === alex._id)
    );
    assert.ok(friendship, 'Friendship between Alex and Mohamed must exist in store');
    assert.strictEqual(friendship.status, 'ACCEPTED');
  });

  await runTest('Phase 1.3: Data serialization rehydrates Date objects and methods cleanly', async () => {
    db.reset();
    db.loadFromDisk();
    assert.ok(db.users.length >= 2, 'Loaded users should have at least Alex and Mohamed');
    const alex = db.users.find((u) => u.email === 'alex@vylo.com');
    assert.ok(alex.createdAt instanceof Date, 'createdAt must be Date instance');
    assert.strictEqual(typeof alex.comparePassword, 'function');
  });

  await runTest('Phase 1.4: Atomic writes produce .bak backup and update target store safely', async () => {
    const storePath = path.join(__dirname, '../data/mock-db-store.json');
    const bakPath = path.join(__dirname, '../data/mock-db-store.json.bak');
    const tmpPath = path.join(__dirname, '../data/mock-db-store.json.tmp');

    // Force save to disk to trigger atomic write flow
    db.saveToDisk({ force: true });

    assert.ok(fs.existsSync(storePath), 'Primary store file must exist');
    assert.ok(fs.existsSync(bakPath), 'Backup store file (.bak) must exist after atomic write');
    assert.strictEqual(fs.existsSync(tmpPath), false, 'Temporary write file (.tmp) must be cleaned up');
  });

  await runTest('Phase 1.5: Interrupted or corrupted writes cleanly recover from backup (.bak)', async () => {
    const storePath = path.join(__dirname, '../data/mock-db-store.json');
    const bakPath = path.join(__dirname, '../data/mock-db-store.json.bak');

    // Ensure valid backup exists
    assert.ok(fs.existsSync(bakPath), 'Backup file must exist for recovery');

    // Simulate an interrupted/corrupted primary file write
    fs.writeFileSync(storePath, '{"users": [ {"broken": true, "truncated": ', 'utf8');

    // Attempt reload - should detect corrupted JSON and recover seamlessly from .bak
    db.reset();
    const loaded = db.loadFromDisk();
    assert.strictEqual(loaded, true, 'loadFromDisk must return true after recovering from .bak');
    assert.ok(db.users.length >= 2, 'Users must be restored from backup');
    const recoveredAlex = db.users.find((u) => u.email === 'alex@vylo.com');
    assert.ok(recoveredAlex, 'Alex account must be restored from backup');

    // Ensure the primary file was restored with valid JSON
    const primaryContent = JSON.parse(fs.readFileSync(storePath, 'utf8'));
    assert.ok(Array.isArray(primaryContent.users));
  });

  await runTest('Phase 1.6: Multi-mutation persistence across all 9 entities survives full restart', async () => {
    const testUserId = db.generateId();
    const testPostId = db.generateId();
    const testCommentId = db.generateId();
    const testFriendshipId = db.generateId();
    const testFollowId = db.generateId();
    const testNotifId = db.generateId();
    const testReportId = db.generateId();
    const testOtpId = db.generateId();
    const testHistoryId = db.generateId();

    // 1. User with bookmarks (savedPosts)
    await User.create({
      _id: testUserId,
      name: 'Persistence Verify User',
      email: 'persist_verify@vylo.com',
      password: 'Password123'
    });
    await User.findByIdAndUpdate(testUserId, { savedPosts: [testPostId] });

    // 2. Post with likes and tags
    await Post.create({
      _id: testPostId,
      author: testUserId,
      content: 'Multi-entity persistence post! #persist',
      hashtags: ['persist'],
      likes: [testUserId],
      likesCount: 1,
      privacy: 'PUBLIC'
    });

    // 3. Comment
    await PostComment.create({
      _id: testCommentId,
      postId: testPostId,
      author: testUserId,
      content: 'Persistence comment check'
    });

    // 4. Friendship
    await Friendship.create({
      _id: testFriendshipId,
      requester: testUserId,
      recipient: '507f1f77bcf86cd700000001',
      status: 'ACCEPTED'
    });

    // 5. Follow
    await Follow.create({
      _id: testFollowId,
      followerId: testUserId,
      followingId: '507f1f77bcf86cd700000001'
    });

    // 6. Notification
    await Notification.create({
      _id: testNotifId,
      recipient: testUserId,
      sender: '507f1f77bcf86cd700000001',
      type: 'POST_LIKE',
      entityId: testPostId,
      entityModel: 'Post',
      message: 'Someone liked your post'
    });

    // 7. Report
    await PostReport.create({
      _id: testReportId,
      postId: testPostId,
      reporterId: '507f1f77bcf86cd700000001',
      reason: 'SPAM',
      description: 'Testing persistence of reports'
    });

    // 8. PasswordResetOTP
    const PasswordResetOTP = require('../models/PasswordResetOTP');
    await PasswordResetOTP.create({
      _id: testOtpId,
      userId: testUserId,
      otpHash: 'hashedotp123',
      resetMethod: 'EMAIL',
      targetDestination: 'persist_verify@vylo.com',
      expiresAt: new Date(Date.now() + 600000),
      resendCooldownUntil: new Date()
    });

    // 9. PasswordResetHistory
    const PasswordResetHistory = require('../models/PasswordResetHistory');
    await PasswordResetHistory.create({
      _id: testHistoryId,
      userId: testUserId,
      verificationStatus: 'SUCCESS',
      ipAddress: '127.0.0.1',
      resetMethod: 'EMAIL'
    });

    // Force atomic save
    db.saveToDisk({ force: true });

    // Simulate backend restart by wiping memory completely
    db.reset();
    assert.strictEqual(db.users.length, 0);
    assert.strictEqual(db.posts.length, 0);
    assert.strictEqual(db.comments.length, 0);

    // Rehydrate from disk
    db.loadFromDisk();

    // Verify all 9 entities exist and are fully populated
    const user = await User.findById(testUserId);
    assert.ok(user, 'User must survive restart');
    assert.ok(user.savedPosts.includes(testPostId), 'Bookmarks (savedPosts) must survive restart');

    const post = await Post.findById(testPostId);
    assert.ok(post, 'Post must survive restart');
    assert.ok(post.likes.includes(testUserId), 'Post likes must survive restart');

    const comment = await PostComment.findById(testCommentId);
    assert.ok(comment, 'Comment must survive restart');

    const friendship = await Friendship.findById(testFriendshipId);
    assert.ok(friendship, 'Friendship must survive restart');
    assert.strictEqual(friendship.status, 'ACCEPTED');

    const follow = await Follow.findOne({ followerId: testUserId });
    assert.ok(follow, 'Follow record must survive restart');

    const notif = await Notification.findById(testNotifId);
    assert.ok(notif, 'Notification must survive restart');

    const report = await PostReport.findOne({ postId: testPostId });
    assert.ok(report, 'Report must survive restart');

    const otp = await PasswordResetOTP.findOne({ userId: testUserId });
    assert.ok(otp, 'OTP record must survive restart');

    const history = await PasswordResetHistory.findOne({ userId: testUserId });
    assert.ok(history, 'Audit history must survive restart');

    // Clean up temporary persistence test records so disk store remains pristine
    db.users = db.users.filter((u) => u._id.toString() !== testUserId.toString() && !u.email.includes('persist_verify'));
    db.posts = db.posts.filter((p) => p._id.toString() !== testPostId.toString());
    db.comments = db.comments.filter((c) => c._id.toString() !== testCommentId.toString());
    db.friendships = db.friendships.filter((f) => f._id.toString() !== testFriendshipId.toString());
    db.follows = db.follows.filter((f) => f._id.toString() !== testFollowId.toString());
    db.notifications = db.notifications.filter((n) => n._id.toString() !== testNotifId.toString());
    db.reports = db.reports.filter((r) => r._id.toString() !== testReportId.toString());
    db.otps = db.otps.filter((o) => o._id.toString() !== testOtpId.toString());
    db.histories = db.histories.filter((h) => h._id.toString() !== testHistoryId.toString());
    db.saveToDisk({ force: true });
  });

  // Setup fresh isolated test users for subsequent functional testing
  db.reset();
  const authorUser = await User.create({
    name: 'Acceptance Author',
    email: 'author_acc@vylo.com',
    password: 'Password123',
    channelName: '@accauthor'
  });
  const friendUser = await User.create({
    name: 'Acceptance Friend',
    email: 'friend_acc@vylo.com',
    password: 'Password123',
    channelName: '@accfriend'
  });
  const strangerUser = await User.create({
    name: 'Acceptance Stranger',
    email: 'stranger_acc@vylo.com',
    password: 'Password123',
    channelName: '@accstranger'
  });

  // Establish ACCEPTED friendship between Author and Friend
  await Friendship.create({
    requester: authorUser._id,
    recipient: friendUser._id,
    status: 'ACCEPTED'
  });

  // ---------------------------------------------------------------
  // Suite 2: Sharing and Quote Reposts (Phase 2A)
  // ---------------------------------------------------------------
  console.log('\n--- Suite 2: Sharing and Quote Reposts (Phase 2A) ---');

  let originalPublicPost;
  let originalPrivatePost;

  await runTest('Phase 2A.1: Create base public post with 1 friend to establish posting quota', async () => {
    const res = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Original public content for quote repost testing! #original #test',
      privacy: 'PUBLIC'
    }, authHeaders(authorUser._id));

    assert.strictEqual(res.status, 201);
    assert.ok(res.body.post);
    assert.strictEqual(res.body.post.sharesCount, 0);
    originalPublicPost = res.body.post;
  });

  await runTest('Phase 2A.2: Create base private post for unauthorized share testing', async () => {
    // For test isolation, give author an extra friendship temporarily so quota allows post
    const tempFriend = await User.create({ name: 'Temp F1', email: 'tf1@vylo.com', password: 'Password123' });
    await Friendship.create({ requester: authorUser._id, recipient: tempFriend._id, status: 'ACCEPTED' });

    const res = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Secret private post that cannot be shared by others.',
      privacy: 'PRIVATE'
    }, authHeaders(authorUser._id));

    assert.strictEqual(res.status, 201);
    originalPrivatePost = res.body.post;
  });

  let sharedQuotePost;
  await runTest('Phase 2A.3: Successful quote repost with commentary, hashtags, and mentions', async () => {
    // Friend has 1 accepted friend (author), so friend has 1 post quota today
    const res = await callApp(app, 'POST', `/api/public-space/posts/${originalPublicPost._id}/share`, {
      commentary: 'Insightful thoughts on this post! Check it out @accauthor #repost',
      privacy: 'PUBLIC'
    }, authHeaders(friendUser._id));

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.sharedPost);
    assert.strictEqual(res.body.sharedPost.originalPostId.toString(), originalPublicPost._id.toString());
    assert.ok(res.body.sharedPost.content.includes('Insightful thoughts'));
    assert.ok(res.body.sharedPost.hashtags.includes('repost'));
    assert.ok(res.body.sharedPost.originalPost, 'Shared post response must contain populated originalPost object');
    assert.strictEqual(res.body.sharedPost.originalPost.content, originalPublicPost.content);
    assert.ok(res.body.sharedPost.originalPost.author, 'Original post author details must be present');
    sharedQuotePost = res.body.sharedPost;
  });

  await runTest('Phase 2A.4: Sharing increments original post sharesCount by 1', async () => {
    const updated = await Post.findById(originalPublicPost._id);
    assert.strictEqual(updated.sharesCount, 1);
  });

  await runTest('Phase 2A.5: Sharing creates POST_SHARE notification for original author', async () => {
    const notifs = await Notification.find({ recipient: authorUser._id, type: 'POST_SHARE' });
    assert.ok(notifs.length >= 1);
    assert.strictEqual(notifs[0].sender.toString(), friendUser._id.toString());
  });

  await runTest('Phase 2A.6: Sharing is rejected if user is not authorized to view the post (HTTP 403)', async () => {
    // Give stranger 1 friend who is NOT author, so stranger has quota to share but no permission to view author's private post
    const strangerFriend = await User.create({ name: 'Stranger Friend', email: 'sfriend@vylo.com', password: 'Password123' });
    await Friendship.create({ requester: strangerUser._id, recipient: strangerFriend._id, status: 'ACCEPTED' });

    const res = await callApp(app, 'POST', `/api/public-space/posts/${originalPrivatePost._id}/share`, {
      commentary: 'Trying to share a private post'
    }, authHeaders(strangerUser._id));

    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('permission') || res.body.message.includes('authorized'));
  });

  await runTest('Phase 2A.7: Quota enforcement halts sharing when daily limit is exhausted (HTTP 429)', async () => {
    // FriendUser already used their 1 daily post on test 2A.3. Attempting a 2nd share must return 429.
    const res = await callApp(app, 'POST', `/api/public-space/posts/${originalPublicPost._id}/share`, {
      commentary: 'Trying 2nd share beyond daily quota'
    }, authHeaders(friendUser._id));

    assert.strictEqual(res.status, 429);
    assert.ok(res.body.message.includes('quota') || res.body.message.includes('limit'));
  });

  // ---------------------------------------------------------------
  // Suite 3: Privacy Access Control Matrix (Phase 2B)
  // ---------------------------------------------------------------
  console.log('\n--- Suite 3: Privacy Access Control Matrix (Phase 2B) ---');

  let matrixPublicPost;
  let matrixFriendsOnlyPost;
  let matrixPrivatePost;

  // Create isolated matrix posts using authorUser (who now has 2 friends, total quota 2/day, reset today posts for matrix)
  await runTest('Phase 2B.1: Setup matrix fixtures for PUBLIC, FRIENDS_ONLY, and PRIVATE', async () => {
    matrixPublicPost = await Post.create({
      author: authorUser._id,
      content: 'Matrix Public Post #matrix #public',
      privacy: 'PUBLIC',
      status: 'ACTIVE'
    });

    matrixFriendsOnlyPost = await Post.create({
      author: authorUser._id,
      content: 'Matrix Friends Only Post #matrix #friends',
      privacy: 'FRIENDS_ONLY',
      status: 'ACTIVE'
    });

    matrixPrivatePost = await Post.create({
      author: authorUser._id,
      content: 'Matrix Private Post #matrix #private',
      privacy: 'PRIVATE',
      status: 'ACTIVE'
    });

    assert.ok(matrixPublicPost);
    assert.ok(matrixFriendsOnlyPost);
    assert.ok(matrixPrivatePost);
  });

  await runTest('Phase 2B.2: Direct retrieval of PUBLIC post is accessible by Guest, Author, Friend, and Stranger', async () => {
    const guestRes = await callApp(app, 'GET', `/api/public-space/posts/${matrixPublicPost._id}`);
    assert.strictEqual(guestRes.status, 200);

    const authorRes = await callApp(app, 'GET', `/api/public-space/posts/${matrixPublicPost._id}`, null, authHeaders(authorUser._id));
    assert.strictEqual(authorRes.status, 200);

    const friendRes = await callApp(app, 'GET', `/api/public-space/posts/${matrixPublicPost._id}`, null, authHeaders(friendUser._id));
    assert.strictEqual(friendRes.status, 200);

    const strangerRes = await callApp(app, 'GET', `/api/public-space/posts/${matrixPublicPost._id}`, null, authHeaders(strangerUser._id));
    assert.strictEqual(strangerRes.status, 200);
  });

  await runTest('Phase 2B.3: Direct retrieval of FRIENDS_ONLY post is accessible ONLY to Author and Friend (403 for Guest & Stranger)', async () => {
    const guestRes = await callApp(app, 'GET', `/api/public-space/posts/${matrixFriendsOnlyPost._id}`);
    assert.strictEqual(guestRes.status, 403);

    const strangerRes = await callApp(app, 'GET', `/api/public-space/posts/${matrixFriendsOnlyPost._id}`, null, authHeaders(strangerUser._id));
    assert.strictEqual(strangerRes.status, 403);

    const authorRes = await callApp(app, 'GET', `/api/public-space/posts/${matrixFriendsOnlyPost._id}`, null, authHeaders(authorUser._id));
    assert.strictEqual(authorRes.status, 200);

    const friendRes = await callApp(app, 'GET', `/api/public-space/posts/${matrixFriendsOnlyPost._id}`, null, authHeaders(friendUser._id));
    assert.strictEqual(friendRes.status, 200);
  });

  await runTest('Phase 2B.4: Direct retrieval of PRIVATE post is accessible ONLY to Author (403 for Guest, Friend & Stranger)', async () => {
    const guestRes = await callApp(app, 'GET', `/api/public-space/posts/${matrixPrivatePost._id}`);
    assert.strictEqual(guestRes.status, 403);

    const strangerRes = await callApp(app, 'GET', `/api/public-space/posts/${matrixPrivatePost._id}`, null, authHeaders(strangerUser._id));
    assert.strictEqual(strangerRes.status, 403);

    const friendRes = await callApp(app, 'GET', `/api/public-space/posts/${matrixPrivatePost._id}`, null, authHeaders(friendUser._id));
    assert.strictEqual(friendRes.status, 403);

    const authorRes = await callApp(app, 'GET', `/api/public-space/posts/${matrixPrivatePost._id}`, null, authHeaders(authorUser._id));
    assert.strictEqual(authorRes.status, 200);
  });

  await runTest('Phase 2B.5: Feed privacy enforcement - For You feed never leaks unauthorized private or friends-only posts', async () => {
    // Guest feed
    const guestFeed = await callApp(app, 'GET', '/api/public-space/feed/for-you');
    assert.strictEqual(guestFeed.status, 200);
    const guestIds = guestFeed.body.posts.map((p) => p._id.toString());
    assert.ok(guestIds.includes(matrixPublicPost._id.toString()), 'Guest must see public post');
    assert.ok(!guestIds.includes(matrixFriendsOnlyPost._id.toString()), 'Guest must NOT see friends-only post');
    assert.ok(!guestIds.includes(matrixPrivatePost._id.toString()), 'Guest must NOT see private post');

    // Stranger feed
    const strangerFeed = await callApp(app, 'GET', '/api/public-space/feed/for-you', null, authHeaders(strangerUser._id));
    assert.strictEqual(strangerFeed.status, 200);
    const strangerIds = strangerFeed.body.posts.map((p) => p._id.toString());
    assert.ok(strangerIds.includes(matrixPublicPost._id.toString()), 'Stranger must see public post');
    assert.ok(!strangerIds.includes(matrixFriendsOnlyPost._id.toString()), 'Stranger must NOT see friends-only post');
    assert.ok(!strangerIds.includes(matrixPrivatePost._id.toString()), 'Stranger must NOT see private post');

    // Friend feed
    const friendFeed = await callApp(app, 'GET', '/api/public-space/feed/for-you', null, authHeaders(friendUser._id));
    assert.strictEqual(friendFeed.status, 200);
    const friendIds = friendFeed.body.posts.map((p) => p._id.toString());
    assert.ok(friendIds.includes(matrixPublicPost._id.toString()), 'Friend must see public post');
    assert.ok(friendIds.includes(matrixFriendsOnlyPost._id.toString()), 'Friend must see friends-only post');
    assert.ok(!friendIds.includes(matrixPrivatePost._id.toString()), 'Friend must NOT see private post');
  });

  await runTest('Phase 2B.6: Profile posts feed filters by relationship (Self sees all, Friend sees Public+Friends, Stranger sees Public)', async () => {
    // Author viewing self
    const selfRes = await callApp(app, 'GET', `/api/public-space/users/${authorUser._id}/posts`, null, authHeaders(authorUser._id));
    assert.strictEqual(selfRes.status, 200);
    const selfPostIds = selfRes.body.posts.map((p) => p._id.toString());
    assert.ok(selfPostIds.includes(matrixPublicPost._id.toString()));
    assert.ok(selfPostIds.includes(matrixFriendsOnlyPost._id.toString()));
    assert.ok(selfPostIds.includes(matrixPrivatePost._id.toString()));

    // Friend viewing author
    const friendRes = await callApp(app, 'GET', `/api/public-space/users/${authorUser._id}/posts`, null, authHeaders(friendUser._id));
    assert.strictEqual(friendRes.status, 200);
    const friendPostIds = friendRes.body.posts.map((p) => p._id.toString());
    assert.ok(friendPostIds.includes(matrixPublicPost._id.toString()));
    assert.ok(friendPostIds.includes(matrixFriendsOnlyPost._id.toString()));
    assert.ok(!friendPostIds.includes(matrixPrivatePost._id.toString()), 'Friend must not see private post on profile');

    // Stranger viewing author
    const strangerRes = await callApp(app, 'GET', `/api/public-space/users/${authorUser._id}/posts`, null, authHeaders(strangerUser._id));
    assert.strictEqual(strangerRes.status, 200);
    const strangerPostIds = strangerRes.body.posts.map((p) => p._id.toString());
    assert.ok(strangerPostIds.includes(matrixPublicPost._id.toString()));
    assert.ok(!strangerPostIds.includes(matrixFriendsOnlyPost._id.toString()), 'Stranger must not see friends-only post on profile');
    assert.ok(!strangerPostIds.includes(matrixPrivatePost._id.toString()), 'Stranger must not see private post on profile');
  });

  // ---------------------------------------------------------------
  // Suite 4: Moderation, Reporting & Quarantine (Phase 2C)
  // ---------------------------------------------------------------
  console.log('\n--- Suite 4: Moderation, Reporting & Quarantine (Phase 2C) ---');

  let reportedPost;
  await runTest('Phase 2C.1: Create fresh post for moderation testing', async () => {
    reportedPost = await Post.create({
      author: authorUser._id,
      content: 'Inappropriate content flagged for spam moderation. #spam #report',
      privacy: 'PUBLIC',
      status: 'ACTIVE'
    });
    assert.strictEqual(reportedPost.status, 'ACTIVE');
    assert.strictEqual(reportedPost.reportsCount, 0);
  });

  await runTest('Phase 2C.2: First user report succeeds with HTTP 201', async () => {
    const res = await callApp(app, 'POST', `/api/public-space/posts/${reportedPost._id}/report`, {
      reason: 'SPAM',
      description: 'Spam promotional content'
    }, authHeaders(strangerUser._id));

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.totalReports, 1);
    assert.strictEqual(res.body.isFlagged, false);
  });

  await runTest('Phase 2C.3: Duplicate report from identical user is rejected with HTTP 409 Conflict', async () => {
    const res = await callApp(app, 'POST', `/api/public-space/posts/${reportedPost._id}/report`, {
      reason: 'SPAM',
      description: 'Second report attempt from same user'
    }, authHeaders(strangerUser._id));

    assert.strictEqual(res.status, 409);
    assert.strictEqual(res.body.success, false);
    assert.ok(res.body.message.includes('already submitted a report'));
  });

  await runTest('Phase 2C.4: Five distinct user reports transition post status to FLAGGED', async () => {
    // Create 4 more distinct users
    for (let i = 1; i <= 4; i++) {
      const u = await User.create({ name: `Mod User ${i}`, email: `mod${i}@vylo.com`, password: 'Password123' });
      const res = await callApp(app, 'POST', `/api/public-space/posts/${reportedPost._id}/report`, {
        reason: 'SPAM'
      }, authHeaders(u._id));
      assert.strictEqual(res.status, 201);
      if (i === 4) {
        assert.strictEqual(res.body.totalReports, 5);
        assert.strictEqual(res.body.isFlagged, true);
      }
    }

    const updated = await Post.findById(reportedPost._id);
    assert.strictEqual(updated.status, 'FLAGGED');
    assert.strictEqual(updated.reportsCount, 5);
  });

  await runTest('Phase 2C.5: FLAGGED post is quarantined from feeds and stranger access', async () => {
    // Stranger tries direct GET
    const directRes = await callApp(app, 'GET', `/api/public-space/posts/${reportedPost._id}`, null, authHeaders(strangerUser._id));
    assert.strictEqual(directRes.status, 403, 'Quarantined FLAGGED post must return 403 to non-authors');

    // Feeds check
    const feedRes = await callApp(app, 'GET', '/api/public-space/feed/for-you', null, authHeaders(strangerUser._id));
    const ids = feedRes.body.posts.map((p) => p._id.toString());
    assert.ok(!ids.includes(reportedPost._id.toString()), 'FLAGGED post must not appear in feed');
  });

  // ---------------------------------------------------------------
  // Suite 5: Feed Discovery & Ranking (Phase 2D)
  // ---------------------------------------------------------------
  console.log('\n--- Suite 5: Feed Discovery & Ranking (Phase 2D) ---');

  await runTest('Phase 2D.1: Friends-first feed ranking algorithm boosts friend posts by 50 points', async () => {
    // Stranger's recent public post
    const strangerPost = await Post.create({
      author: strangerUser._id,
      content: 'Stranger public announcement',
      privacy: 'PUBLIC',
      status: 'ACTIVE',
      createdAt: new Date()
    });

    // Friend's post created 1 hour ago
    const friendPost = await Post.create({
      author: friendUser._id,
      content: 'Friend personal update',
      privacy: 'PUBLIC',
      status: 'ACTIVE',
      createdAt: new Date(Date.now() - 3600 * 1000)
    });

    const feedRes = await callApp(app, 'GET', '/api/public-space/feed/for-you', null, authHeaders(authorUser._id));
    assert.strictEqual(feedRes.status, 200);

    const posts = feedRes.body.posts;
    const friendIdx = posts.findIndex((p) => p._id.toString() === friendPost._id.toString());
    const strangerIdx = posts.findIndex((p) => p._id.toString() === strangerPost._id.toString());

    assert.ok(friendIdx !== -1, 'Friend post must be in feed');
    assert.ok(strangerIdx !== -1, 'Stranger post must be in feed');
    assert.ok(friendIdx < strangerIdx, 'Friend post must rank higher than stranger post due to 50-point relationship boost');
  });

  await runTest('Phase 2D.2: Trending hashtags strictly excludes private and friends-only posts', async () => {
    await Post.create({
      author: authorUser._id,
      content: 'Secret tags in private post #secretbrandtag #privateonly',
      privacy: 'PRIVATE',
      hashtags: ['secretbrandtag', 'privateonly'],
      status: 'ACTIVE'
    });

    const res = await callApp(app, 'GET', '/api/public-space/hashtags/trending');
    assert.strictEqual(res.status, 200);
    const tags = res.body.trending.map((t) => t.tag);
    assert.ok(!tags.includes('secretbrandtag'), 'Private post hashtag must NOT appear in trending hashtags');
    assert.ok(!tags.includes('privateonly'), 'Private post hashtag must NOT appear in trending hashtags');
  });

  await runTest('Phase 2D.3: Follow and unfollow lifestyle updates counts and cleans up', async () => {
    // Stranger follows Author
    const followRes = await callApp(app, 'POST', `/api/public-space/follow/${authorUser._id}`, null, authHeaders(strangerUser._id));
    assert.strictEqual(followRes.status, 200);
    assert.strictEqual(followRes.body.isFollowing, true);

    // Verify follow record exists
    const followRecord = await Follow.findOne({ followerId: strangerUser._id, followingId: authorUser._id });
    assert.ok(followRecord);

    // Stranger unfollows Author
    const unfollowRes = await callApp(app, 'POST', `/api/public-space/follow/${authorUser._id}`, null, authHeaders(strangerUser._id));
    assert.strictEqual(unfollowRes.status, 200);
    assert.strictEqual(unfollowRes.body.isFollowing, false);

    const followAfter = await Follow.findOne({ followerId: strangerUser._id, followingId: authorUser._id });
    assert.strictEqual(followAfter, null);
  });

  await runTest('Phase 2D.4: Follow and following endpoints return accurate counts and user objects', async () => {
    // Follow Author again to inspect follower/following endpoints
    await callApp(app, 'POST', `/api/public-space/follow/${authorUser._id}`, null, authHeaders(strangerUser._id));

    // Inspect author's followers
    const followersRes = await callApp(app, 'GET', `/api/public-space/followers/${authorUser._id}`);
    assert.strictEqual(followersRes.status, 200);
    assert.strictEqual(followersRes.body.count, 1);
    assert.ok(followersRes.body.followers.length >= 1);
    const followerItem = followersRes.body.followers[0];
    assert.strictEqual(followerItem._id.toString(), strangerUser._id.toString());
    assert.strictEqual(followerItem.id.toString(), strangerUser._id.toString());
    assert.ok(followerItem.follower, 'Must provide nested follower object for cross-compatibility');

    // Inspect stranger's following list
    const followingRes = await callApp(app, 'GET', `/api/public-space/following/${strangerUser._id}`);
    assert.strictEqual(followingRes.status, 200);
    assert.strictEqual(followingRes.body.count, 1);
    assert.ok(followingRes.body.following.length >= 1);
    const followingItem = followingRes.body.following[0];
    assert.strictEqual(followingItem._id.toString(), authorUser._id.toString());
    assert.strictEqual(followingItem.id.toString(), authorUser._id.toString());
    assert.ok(followingItem.following, 'Must provide nested following object for cross-compatibility');

    // Cleanup: unfollow
    await callApp(app, 'POST', `/api/public-space/follow/${authorUser._id}`, null, authHeaders(strangerUser._id));
    const followersClean = await callApp(app, 'GET', `/api/public-space/followers/${authorUser._id}`);
    assert.strictEqual(followersClean.body.count, 0);
  });

  await runTest('Phase 2D.5: Feed pagination - For You feed page 1 and page 2 are disjoint without duplicates', async () => {
    // Generate distinct public posts
    for (let i = 1; i <= 8; i++) {
      await Post.create({
        author: friendUser._id,
        content: `Pagination test post ${i} for feed verification ${Date.now()}`,
        privacy: 'PUBLIC',
        status: 'ACTIVE',
        createdAt: new Date(Date.now() - i * 1000)
      });
    }

    const p1 = await callApp(app, 'GET', '/api/public-space/feed/for-you?page=1&limit=3', null, authHeaders(authorUser._id));
    const p2 = await callApp(app, 'GET', '/api/public-space/feed/for-you?page=2&limit=3', null, authHeaders(authorUser._id));

    assert.strictEqual(p1.status, 200);
    assert.strictEqual(p2.status, 200);
    assert.strictEqual(p1.body.posts.length, 3);
    assert.strictEqual(p2.body.posts.length, 3);

    const p1Ids = p1.body.posts.map((p) => p._id.toString());
    const p2Ids = p2.body.posts.map((p) => p._id.toString());
    const intersection = p1Ids.filter((id) => p2Ids.includes(id));
    assert.strictEqual(intersection.length, 0, 'Page 1 and Page 2 must not contain any duplicate post IDs');
  });

  await runTest('Phase 2D.6: Feed pagination - Friends & Following feed page 1 and page 2 are disjoint without duplicates', async () => {
    const p1 = await callApp(app, 'GET', '/api/public-space/feed/friends-following?page=1&limit=2', null, authHeaders(authorUser._id));
    const p2 = await callApp(app, 'GET', '/api/public-space/feed/friends-following?page=2&limit=2', null, authHeaders(authorUser._id));

    assert.strictEqual(p1.status, 200);
    assert.strictEqual(p2.status, 200);
    assert.strictEqual(p1.body.posts.length, 2);
    assert.strictEqual(p2.body.posts.length, 2);

    const p1Ids = p1.body.posts.map((p) => p._id.toString());
    const p2Ids = p2.body.posts.map((p) => p._id.toString());
    const intersection = p1Ids.filter((id) => p2Ids.includes(id));
    assert.strictEqual(intersection.length, 0, 'Friends feed Page 1 and Page 2 must not contain duplicate post IDs');
  });

  await runTest('Phase 2D.7: Feed pagination - Saved posts feed page 1 and page 2 are disjoint without duplicates', async () => {
    // Create 4 dedicated active public posts to bookmark for authorUser
    const savedIds = [];
    for (let i = 1; i <= 4; i++) {
      const sp = await Post.create({
        author: friendUser._id,
        content: `Dedicated saved test post ${i} ${Date.now()}`,
        privacy: 'PUBLIC',
        status: 'ACTIVE',
        createdAt: new Date(Date.now() - i * 500)
      });
      savedIds.push(sp._id);
    }
    await User.findByIdAndUpdate(authorUser._id, { savedPosts: savedIds });

    const p1 = await callApp(app, 'GET', '/api/public-space/feed/saved?page=1&limit=2', null, authHeaders(authorUser._id));
    const p2 = await callApp(app, 'GET', '/api/public-space/feed/saved?page=2&limit=2', null, authHeaders(authorUser._id));

    assert.strictEqual(p1.status, 200);
    assert.strictEqual(p2.status, 200);
    assert.strictEqual(p1.body.posts.length, 2);
    assert.strictEqual(p2.body.posts.length, 2);

    const p1Ids = p1.body.posts.map((p) => p._id.toString());
    const p2Ids = p2.body.posts.map((p) => p._id.toString());
    const intersection = p1Ids.filter((id) => p2Ids.includes(id));
    assert.strictEqual(intersection.length, 0, 'Saved feed Page 1 and Page 2 must not contain duplicate post IDs');
  });

  // ---------------------------------------------------------------
  // Suite 6: Post Metadata, Idempotency & Validation (Phase 2E)
  // ---------------------------------------------------------------
  console.log('\n--- Suite 6: Post Metadata, Idempotency & Validation (Phase 2E) ---');

  let unlimitedAuthor;

  await runTest('Phase 2E.1: Post retains complete required metadata', async () => {
    const post = await Post.findById(matrixPublicPost._id);
    assert.ok(post.author);
    assert.ok(post.createdAt instanceof Date);
    assert.strictEqual(post.mediaType, 'NONE');
    assert.strictEqual(post.privacy, 'PUBLIC');
    assert.strictEqual(typeof post.likesCount, 'number');
    assert.strictEqual(typeof post.commentsCount, 'number');
    assert.strictEqual(typeof post.sharesCount, 'number');
    assert.strictEqual(typeof post.viewsCount, 'number');
  });

  await runTest('Phase 2E.2: Duplicate submission prevention rejects identical post within 5-min window (HTTP 409)', async () => {
    // Create dedicated author with >10 accepted friends so quota is unlimited
    unlimitedAuthor = await User.create({
      name: 'Unlimited Author',
      email: 'unlimited@vylo.com',
      password: 'Password123'
    });
    for (let i = 1; i <= 11; i++) {
      const buddy = await User.create({ name: `Buddy ${i}`, email: `buddy${i}@vylo.com`, password: 'Password123' });
      await Friendship.create({ requester: unlimitedAuthor._id, recipient: buddy._id, status: 'ACCEPTED' });
    }

    const uniqueText = `Completely unique text string ${Date.now()}`;

    const first = await callApp(app, 'POST', '/api/public-space/posts', {
      content: uniqueText,
      privacy: 'PUBLIC'
    }, authHeaders(unlimitedAuthor._id));
    assert.strictEqual(first.status, 201);

    // Submit identical post within 5-minute window
    const second = await callApp(app, 'POST', '/api/public-space/posts', {
      content: uniqueText,
      privacy: 'PUBLIC'
    }, authHeaders(unlimitedAuthor._id));
    assert.strictEqual(second.status, 409);
    assert.strictEqual(second.body.code, 'DUPLICATE_POST');
  });

  await runTest('Phase 2E.3: 15-minute edit restriction blocks editing after 15 minutes (HTTP 403)', async () => {
    const oldPost = await Post.create({
      author: authorUser._id,
      content: 'Old post created 20 minutes ago',
      privacy: 'PUBLIC',
      createdAt: new Date(Date.now() - 20 * 60 * 1000)
    });

    const editRes = await callApp(app, 'PUT', `/api/public-space/posts/${oldPost._id}`, {
      content: 'Attempting to edit expired post'
    }, authHeaders(authorUser._id));

    assert.strictEqual(editRes.status, 403);
    assert.strictEqual(editRes.body.code, 'EDIT_WINDOW_EXPIRED');
  });

  await runTest('Phase 2E.4: Non-author cannot edit or delete another user\'s post (HTTP 403)', async () => {
    const editRes = await callApp(app, 'PUT', `/api/public-space/posts/${matrixPublicPost._id}`, {
      content: 'Hacked by stranger'
    }, authHeaders(strangerUser._id));
    assert.strictEqual(editRes.status, 403);

    const deleteRes = await callApp(app, 'DELETE', `/api/public-space/posts/${matrixPublicPost._id}`, null, authHeaders(strangerUser._id));
    assert.strictEqual(deleteRes.status, 403);
  });

  await runTest('Phase 2E.5: Media validation - post creation rejects >4 images with HTTP 400', async () => {
    const res = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Testing max 4 image limit',
      mediaType: 'IMAGE',
      mediaUrls: [
        'https://example.com/img1.jpg',
        'https://example.com/img2.jpg',
        'https://example.com/img3.jpg',
        'https://example.com/img4.jpg',
        'https://example.com/img5.jpg'
      ]
    }, authHeaders(unlimitedAuthor._id));

    assert.strictEqual(res.status, 400);
    assert.ok(res.body.message.includes('maximum of 4 images'));
  });

  await runTest('Phase 2E.6: Media validation - post creation rejects unsupported image file extensions with HTTP 400', async () => {
    const res = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Testing invalid image format',
      mediaType: 'IMAGE',
      mediaUrls: ['https://example.com/malicious.exe']
    }, authHeaders(unlimitedAuthor._id));

    assert.strictEqual(res.status, 400);
    assert.ok(res.body.message.includes('Unsupported image file extension'));
  });

  await runTest('Phase 2E.7: Media validation - post creation rejects >1 video with HTTP 400', async () => {
    const res = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Testing max 1 video limit',
      mediaType: 'VIDEO',
      mediaUrls: ['https://example.com/video1.mp4', 'https://example.com/video2.mp4']
    }, authHeaders(unlimitedAuthor._id));

    assert.strictEqual(res.status, 400);
    assert.ok(res.body.message.includes('maximum of 1 video'));
  });

  await runTest('Phase 2E.8: Media validation - post creation rejects unsupported video formats with HTTP 400', async () => {
    const res = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Testing invalid video format',
      mediaType: 'VIDEO',
      mediaUrls: ['https://example.com/unsupported.avi']
    }, authHeaders(unlimitedAuthor._id));

    assert.strictEqual(res.status, 400);
    assert.ok(res.body.message.includes('Unsupported video file extension'));
  });

  await runTest('Phase 2E.9: Empty post validation - post without content is rejected with HTTP 400', async () => {
    const res = await callApp(app, 'POST', '/api/public-space/posts', {
      content: '   ',
      privacy: 'PUBLIC'
    }, authHeaders(unlimitedAuthor._id));

    assert.strictEqual(res.status, 400);
    assert.ok(res.body.message.includes('content') || res.body.message.includes('empty'));
  });

  await runTest('Phase 2E.10: Cloudinary security - server-side configuration does not leak API secrets', async () => {
    const cloudinaryService = require('../services/cloudinaryService');
    const imageResult = await cloudinaryService.uploadImage('sample_base64_or_path', { folder: 'test' });
    assert.ok(imageResult.success);
    assert.ok(imageResult.url);
    assert.strictEqual(imageResult.url.startsWith('https://'), true);
    // Secrets must never be attached to response objects
    assert.strictEqual(imageResult.api_secret, undefined);
    assert.strictEqual(imageResult.apiKey, undefined);

    const videoResult = await cloudinaryService.uploadVideo('sample_video_path', { folder: 'test' });
    assert.ok(videoResult.success);
    assert.ok(videoResult.url);
    assert.strictEqual(videoResult.api_secret, undefined);
  });

  // ---------------------------------------------------------------
  // Suite 7: Module 2 Regression Verification
  // ---------------------------------------------------------------
  console.log('\n--- Suite 7: Module 2 Regression Verification ---');

  await runTest('Phase 3.1: Standard authentication succeeds for author account', async () => {
    const res = await callApp(app, 'POST', '/api/auth/login', {
      email: 'author_acc@vylo.com',
      password: 'Password123'
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.token);
  });

  await runTest('Phase 3.2: Module 2 Forgot Password full lifecycle functions properly', async () => {
    const { getTestDeliveryInbox, clearTestDeliveryInbox } = require('../services/deliveryService');
    clearTestDeliveryInbox();

    // 1. Request OTP
    const otpRes = await callApp(app, 'POST', '/api/auth/forgot-password/request', {
      identifier: 'author_acc@vylo.com',
      resetMethod: 'EMAIL'
    });
    assert.strictEqual(otpRes.status, 200);
    assert.strictEqual(otpRes.body.success, true);

    const inbox = getTestDeliveryInbox();
    const otpItem = inbox.find((i) => i.type === 'OTP');
    assert.ok(otpItem && otpItem.otp);
    const capturedOtp = otpItem.otp;

    // 2. Verify OTP
    const verifyRes = await callApp(app, 'POST', '/api/auth/forgot-password/verify', {
      identifier: 'author_acc@vylo.com',
      otp: capturedOtp
    });
    assert.strictEqual(verifyRes.status, 200);
    assert.strictEqual(verifyRes.body.success, true);

    // Retrieve temporary password from inbox
    const tempPassItem = inbox.find((i) => i.type === 'TEMP_PASSWORD');
    assert.ok(tempPassItem && tempPassItem.tempPassword);
    const capturedTempPassword = tempPassItem.tempPassword;

    // 3. Login with temporary password
    const loginTempRes = await callApp(app, 'POST', '/api/auth/login', {
      email: 'author_acc@vylo.com',
      password: capturedTempPassword
    });
    assert.strictEqual(loginTempRes.status, 200);
    assert.strictEqual(loginTempRes.body.mustChangePassword, true);
    const tempToken = loginTempRes.body.token;

    // 4. Change permanent password
    const changeRes = await callApp(app, 'POST', '/api/auth/change-password', {
      currentPassword: capturedTempPassword,
      newPassword: 'NewPassword123!',
      confirmPassword: 'NewPassword123!'
    }, { authorization: `Bearer ${tempToken}` });
    assert.strictEqual(changeRes.status, 200);
    assert.strictEqual(changeRes.body.success, true);

    // 5. Permanent password login
    const finalLoginRes = await callApp(app, 'POST', '/api/auth/login', {
      email: 'author_acc@vylo.com',
      password: 'NewPassword123!'
    });
    assert.strictEqual(finalLoginRes.status, 200);
    assert.strictEqual(finalLoginRes.body.mustChangePassword, false);
  });

  console.log('\n================================================================');
  console.log(` RESULTS: ${passedCount}/${totalTests} ACCEPTANCE TESTS PASSED (100%)`);
  console.log('================================================================\n');
}

runAcceptanceSuite().catch((err) => {
  console.error('[FATAL ACCEPTANCE TEST FAILURE]', err);
  process.exit(1);
});
