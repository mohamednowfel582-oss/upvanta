process.env.NODE_ENV = 'test';
process.env.PORT = '5002';
process.env.JWT_SECRET = 'vylo_development_jwt_secret_secure_key_2026';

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
const { getDeletedMediaLog, clearDeletedMediaLog, setSimulateFailure } = require('../services/cloudinaryService');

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

    res.send = (data) => {
      let parsed = data;
      try { parsed = typeof data === 'string' ? JSON.parse(data) : data; } catch (_) {}
      resolve({ status: res.statusCode, headers: res._headers, body: parsed });
    };

    app.handle(req, res);
  });
}

async function runAllTests() {
  console.log('================================================================');
  console.log(' VYLO Module 1: Public Space - Phase 2 API Verification Suite');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  async function testCase(name, fn) {
    try {
      await fn();
      console.log(`  [PASS] Test ${passed + failed + 1}: ${name}`);
      passed++;
    } catch (err) {
      console.error(`  [FAIL] Test ${passed + failed + 1}: ${name}`);
      console.error('         Error:', err.message);
      if (err.stack) {
        console.error('         ' + err.stack.split('\n')[1].trim());
      }
      failed++;
    }
  }

  // Clear mock database state
  db.reset();

  // Create test users
  const userAlice = await User.create({
    name: 'Alice Cooper',
    email: 'alice@vylo.com',
    channelName: '@alice',
    bio: 'Rock & Code'
  });

  const userBob = await User.create({
    name: 'Bob Marley',
    email: 'bob@vylo.com',
    channelName: '@bob',
    bio: 'Music & Peace'
  });

  const userCharlie = await User.create({
    name: 'Charlie Chaplin',
    email: 'charlie@vylo.com',
    channelName: '@charlie',
    bio: 'Comedy & Film'
  });

  const userDavid = await User.create({
    name: 'David Bowie',
    email: 'david@vylo.com',
    channelName: '@david',
    bio: 'Space & Sound'
  });

  // ==========================================
  // SECTION 1: Post APIs & Posting Quota
  // ==========================================
  console.log('--- Section 1: Post APIs & Quota Enforcement ---');

  await testCase('User with 0 friends is rejected from creating post (429 Zero Friends Quota)', async () => {
    const res = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'My first post without friends'
    }, authHeaders(userAlice._id));

    assert.strictEqual(res.status, 429);
    assert.strictEqual(res.body.success, false);
    assert.strictEqual(res.body.code, 'POSTING_QUOTA_ZERO_FRIENDS');
    assert.match(res.body.message, /need at least 1 accepted friend/i);
  });

  await testCase('GET /api/public-space/quota accurately returns quota details', async () => {
    const res = await callApp(app, 'GET', '/api/public-space/quota', null, authHeaders(userAlice._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.quota.friendCount, 0);
    assert.strictEqual(res.body.quota.dailyQuota, 0);
    assert.strictEqual(res.body.quota.canPost, false);
  });

  // Establish friendship between Alice & Bob, Alice & Charlie
  await Friendship.create({
    requester: userAlice._id,
    recipient: userBob._id,
    status: 'ACCEPTED'
  });

  await testCase('User with 1 friend can publish 1 post per day', async () => {
    const res = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Hello VYLO community! Welcome to #music and #rock vibes. Shoutout to @bob!'
    }, authHeaders(userAlice._id));

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.post._id);
    assert.strictEqual(res.body.post.friendCountAtCreation, 1);
    assert.ok(res.body.post.hashtags.includes('music'));
    assert.ok(res.body.post.hashtags.includes('rock'));
    assert.strictEqual(res.body.post.mentions.length, 1);
  });

  await testCase('Exceeding daily quota blocks second post with HTTP 429', async () => {
    const res = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Another post trying to exceed quota'
    }, authHeaders(userAlice._id));

    assert.strictEqual(res.status, 429);
    assert.strictEqual(res.body.code, 'POSTING_QUOTA_EXCEEDED');
  });

  await testCase('Mention in post creates notification for mentioned user', async () => {
    const notifs = await Notification.find({ recipient: userBob._id, type: 'POST_MENTION' });
    assert.strictEqual(notifs.length, 1);
    assert.strictEqual(notifs[0].type, 'POST_MENTION');
  });

  // Give Alice > 10 friends to unlock unlimited daily quota for subsequent tests
  for (let i = 1; i <= 10; i++) {
    const friendUser = await User.create({ name: `Friend ${i}`, email: `friend${i}@vylo.com` });
    await Friendship.create({
      requester: userAlice._id,
      recipient: friendUser._id,
      status: 'ACCEPTED'
    });
  }

  await testCase('Database-backed idempotency prevents duplicate post submission (HTTP 409)', async () => {
    // 1st post with new quota
    const res1 = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Unique broadcast test message 999'
    }, authHeaders(userAlice._id));
    assert.strictEqual(res1.status, 201);

    // Duplicate submission within 5-min window
    const res2 = await callApp(app, 'POST', '/api/public-space/posts', {
      content: 'Unique broadcast test message 999'
    }, authHeaders(userAlice._id));
    assert.strictEqual(res2.status, 409);
    assert.strictEqual(res2.body.code, 'DUPLICATE_POST');
  });

  let alicePostId = null;
  await testCase('GET /api/public-space/posts/:id retrieves post and increments view count', async () => {
    const posts = await Post.find({ author: userAlice._id });
    alicePostId = posts[0]._id;

    const res = await callApp(app, 'GET', `/api/public-space/posts/${alicePostId}`, null, authHeaders(userBob._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.post._id.toString(), alicePostId.toString());
    assert.strictEqual(res.body.post.viewsCount, 1);
  });

  await testCase('PUT /api/public-space/posts/:id within 15 mins updates post successfully', async () => {
    const res = await callApp(app, 'PUT', `/api/public-space/posts/${alicePostId}`, {
      content: 'Updated content with #rockstar and #classic!'
    }, authHeaders(userAlice._id));

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.post.isEdited, true);
    assert.ok(res.body.post.hashtags.includes('rockstar'));
  });

  await testCase('PUT /api/public-space/posts/:id rejected when non-author attempts edit (403)', async () => {
    const res = await callApp(app, 'PUT', `/api/public-space/posts/${alicePostId}`, {
      content: 'Unauthorized malicious overwrite attempt'
    }, authHeaders(userBob._id));

    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.code, 'UNAUTHORIZED_POST_EDIT');
  });

  await testCase('POST /api/public-space/posts/:id/save toggles save bookmark', async () => {
    // Save
    const res1 = await callApp(app, 'POST', `/api/public-space/posts/${alicePostId}/save`, null, authHeaders(userBob._id));
    assert.strictEqual(res1.status, 200);
    assert.strictEqual(res1.body.isSaved, true);
    assert.strictEqual(res1.body.savesCount, 1);

    // Unsave
    const res2 = await callApp(app, 'POST', `/api/public-space/posts/${alicePostId}/save`, null, authHeaders(userBob._id));
    assert.strictEqual(res2.status, 200);
    assert.strictEqual(res2.body.isSaved, false);
    assert.strictEqual(res2.body.savesCount, 0);

    // Save again for feed test
    await callApp(app, 'POST', `/api/public-space/posts/${alicePostId}/save`, null, authHeaders(userBob._id));
  });

  await testCase('GET /api/public-space/users/:userId/posts returns target user posts', async () => {
    const res = await callApp(app, 'GET', `/api/public-space/users/${userAlice._id}/posts`, null, authHeaders(userBob._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.posts.length >= 2);
  });

  // ==========================================
  // SECTION 2: Feed APIs
  // ==========================================
  console.log('\n--- Section 2: Feed APIs (For You, Friends & Following, Saved) ---');

  await testCase('GET /api/public-space/feed/for-you prioritizes friend posts and excludes private posts', async () => {
    // Create a private post by Charlie
    await Post.create({
      author: userCharlie._id,
      content: 'Secret Charlie diary post',
      privacy: 'PRIVATE'
    });

    const res = await callApp(app, 'GET', '/api/public-space/feed/for-you', null, authHeaders(userBob._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.posts.length > 0);

    // Ensure Charlie's private post is NOT present for Bob
    const hasSecret = res.body.posts.some((p) => p.content.includes('Secret Charlie diary'));
    assert.strictEqual(hasSecret, false, 'Private posts must never leak into public/friend feeds');
  });

  await testCase('GET /api/public-space/feed/friends-following returns posts only from connections', async () => {
    const res = await callApp(app, 'GET', '/api/public-space/feed/friends-following', null, authHeaders(userBob._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    // Bob is friends with Alice, should see Alice's posts
    assert.ok(res.body.posts.some((p) => p.author.toString() === userAlice._id.toString()));
  });

  await testCase('GET /api/public-space/feed/saved returns bookmarked posts for user', async () => {
    const res = await callApp(app, 'GET', '/api/public-space/feed/saved', null, authHeaders(userBob._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.posts.length, 1);
    assert.strictEqual(res.body.posts[0]._id.toString(), alicePostId.toString());
  });

  // ==========================================
  // SECTION 3: Interactions (Likes, Comments, Shares)
  // ==========================================
  console.log('\n--- Section 3: Interactions (Likes, Comments, Shares) ---');

  await testCase('POST /api/public-space/posts/:id/like toggles like and notifies author', async () => {
    // Like
    const res1 = await callApp(app, 'POST', `/api/public-space/posts/${alicePostId}/like`, null, authHeaders(userBob._id));
    assert.strictEqual(res1.status, 200);
    assert.strictEqual(res1.body.isLiked, true);
    assert.strictEqual(res1.body.likesCount, 1);

    // Verify notification to Alice
    const notifs = await Notification.find({ recipient: userAlice._id, type: 'POST_LIKE' });
    assert.strictEqual(notifs.length, 1);

    // Unlike
    const res2 = await callApp(app, 'POST', `/api/public-space/posts/${alicePostId}/like`, null, authHeaders(userBob._id));
    assert.strictEqual(res2.status, 200);
    assert.strictEqual(res2.body.isLiked, false);
    assert.strictEqual(res2.body.likesCount, 0);
  });

  let commentId = null;
  await testCase('POST /api/public-space/posts/:id/comments adds comment and notifies author', async () => {
    const res = await callApp(app, 'POST', `/api/public-space/posts/${alicePostId}/comments`, {
      content: 'Awesome post Alice! Loved the message.'
    }, authHeaders(userBob._id));

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.comment._id);
    commentId = res.body.comment._id;

    // Check notification
    const notifs = await Notification.find({ recipient: userAlice._id, type: 'POST_COMMENT' });
    assert.strictEqual(notifs.length, 1);
  });

  await testCase('POST /api/public-space/posts/:id/comments supports threaded replies', async () => {
    const res = await callApp(app, 'POST', `/api/public-space/posts/${alicePostId}/comments`, {
      content: 'Thanks Bob! Glad you liked it.',
      parentCommentId: commentId
    }, authHeaders(userAlice._id));

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.comment.parentCommentId.toString(), commentId.toString());

    // Check notification to Bob (parent comment author)
    const bobNotifs = await Notification.find({ recipient: userBob._id, type: 'POST_COMMENT' });
    assert.strictEqual(bobNotifs.length, 1);
  });

  await testCase('GET /api/public-space/posts/:id/comments returns all comments for post', async () => {
    const res = await callApp(app, 'GET', `/api/public-space/posts/${alicePostId}/comments`, null, authHeaders(userBob._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.count, 2);
  });

  await testCase('DELETE /api/public-space/comments/:commentId allows comment deletion by author', async () => {
    const res = await callApp(app, 'DELETE', `/api/public-space/comments/${commentId}`, null, authHeaders(userBob._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
  });

  await testCase('POST /api/public-space/posts/:id/share shares post and increments original sharesCount', async () => {
    const res = await callApp(app, 'POST', `/api/public-space/posts/${alicePostId}/share`, {
      commentary: 'Check out this awesome update from Alice!'
    }, authHeaders(userAlice._id));

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.sharedPost.originalPostId.toString(), alicePostId.toString());

    const origPost = await Post.findById(alicePostId);
    assert.strictEqual(origPost.sharesCount, 1);
  });

  // ==========================================
  // SECTION 4: Friendship & Follow APIs
  // ==========================================
  console.log('\n--- Section 4: Friendship & Follow APIs ---');

  let requestId = null;
  await testCase('POST /api/public-space/friends/request/:recipientId sends friend request', async () => {
    const res = await callApp(app, 'POST', `/api/public-space/friends/request/${userDavid._id}`, null, authHeaders(userCharlie._id));
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.request.status, 'PENDING');
    requestId = res.body.request._id;

    // Check notification to David
    const notifs = await Notification.find({ recipient: userDavid._id, type: 'FRIEND_REQUEST' });
    assert.strictEqual(notifs.length, 1);
  });

  await testCase('Sending duplicate friend request returns HTTP 409', async () => {
    const res = await callApp(app, 'POST', `/api/public-space/friends/request/${userDavid._id}`, null, authHeaders(userCharlie._id));
    assert.strictEqual(res.status, 409);
    assert.match(res.body.message, /already exists/i);
  });

  await testCase('GET /api/public-space/friends/requests returns pending requests', async () => {
    const res = await callApp(app, 'GET', '/api/public-space/friends/requests', null, authHeaders(userDavid._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.incomingCount, 1);
    assert.strictEqual(res.body.incoming[0].requestId.toString(), requestId.toString());
  });

  await testCase('POST /api/public-space/friends/accept/:requestId accepts friend request', async () => {
    const res = await callApp(app, 'POST', `/api/public-space/friends/accept/${requestId}`, null, authHeaders(userDavid._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.friendship.status, 'ACCEPTED');

    // Check notification to Charlie
    const notifs = await Notification.find({ recipient: userCharlie._id, type: 'FRIEND_ACCEPTED' });
    assert.strictEqual(notifs.length, 1);
  });

  await testCase('GET /api/public-space/friends returns accepted friends list', async () => {
    const res = await callApp(app, 'GET', '/api/public-space/friends', null, authHeaders(userDavid._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.count, 1);
    assert.strictEqual(res.body.friends[0].name, 'Charlie Chaplin');
  });

  await testCase('DELETE /api/public-space/friends/:friendId removes friend', async () => {
    const res = await callApp(app, 'DELETE', `/api/public-space/friends/${userCharlie._id}`, null, authHeaders(userDavid._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
  });

  await testCase('POST /api/public-space/friends/block/:targetUserId blocks user', async () => {
    const res = await callApp(app, 'POST', `/api/public-space/friends/block/${userCharlie._id}`, null, authHeaders(userDavid._id));
    assert.strictEqual(res.status, 200);

    const blocked = await Friendship.findOne({ requester: userDavid._id, recipient: userCharlie._id, status: 'BLOCKED' });
    assert.ok(blocked);
  });

  await testCase('POST /api/public-space/friends/unblock/:targetUserId unblocks user', async () => {
    const res = await callApp(app, 'POST', `/api/public-space/friends/unblock/${userCharlie._id}`, null, authHeaders(userDavid._id));
    assert.strictEqual(res.status, 200);

    const blocked = await Friendship.findOne({ requester: userDavid._id, recipient: userCharlie._id, status: 'BLOCKED' });
    assert.strictEqual(blocked, null);
  });

  await testCase('POST /api/public-space/follow/:userId toggles follow / unfollow', async () => {
    // Follow
    const res1 = await callApp(app, 'POST', `/api/public-space/follow/${userCharlie._id}`, null, authHeaders(userDavid._id));
    assert.strictEqual(res1.status, 200);
    assert.strictEqual(res1.body.isFollowing, true);

    // Follow notification
    const notifs = await Notification.find({ recipient: userCharlie._id, type: 'FOLLOW' });
    assert.strictEqual(notifs.length, 1);

    // Followers list check
    const resFollowers = await callApp(app, 'GET', `/api/public-space/followers/${userCharlie._id}`);
    assert.strictEqual(resFollowers.status, 200);
    assert.strictEqual(resFollowers.body.count, 1);

    // Following list check
    const resFollowing = await callApp(app, 'GET', `/api/public-space/following/${userDavid._id}`);
    assert.strictEqual(resFollowing.status, 200);
    assert.strictEqual(resFollowing.body.count, 1);

    // Unfollow
    const res2 = await callApp(app, 'POST', `/api/public-space/follow/${userCharlie._id}`, null, authHeaders(userDavid._id));
    assert.strictEqual(res2.status, 200);
    assert.strictEqual(res2.body.isFollowing, false);
  });

  // ==========================================
  // SECTION 5: Notification APIs
  // ==========================================
  console.log('\n--- Section 5: Notification Management APIs ---');

  let notifId = null;
  await testCase('GET /api/public-space/notifications retrieves user notifications', async () => {
    const res = await callApp(app, 'GET', '/api/public-space/notifications', null, authHeaders(userAlice._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.notifications.length > 0);
    notifId = res.body.notifications[0]._id;
  });

  await testCase('GET /api/public-space/notifications/unread-count returns unread count', async () => {
    const res = await callApp(app, 'GET', '/api/public-space/notifications/unread-count', null, authHeaders(userAlice._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.unreadCount > 0);
  });

  await testCase('PUT /api/public-space/notifications/:id/read marks single notification as read', async () => {
    const res = await callApp(app, 'PUT', `/api/public-space/notifications/${notifId}/read`, null, authHeaders(userAlice._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
  });

  await testCase('PUT /api/public-space/notifications/read-all marks all notifications as read', async () => {
    const res = await callApp(app, 'PUT', '/api/public-space/notifications/read-all', null, authHeaders(userAlice._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);

    const countRes = await callApp(app, 'GET', '/api/public-space/notifications/unread-count', null, authHeaders(userAlice._id));
    assert.strictEqual(countRes.body.unreadCount, 0);
  });

  // ==========================================
  // SECTION 6: Discovery & Moderation APIs
  // ==========================================
  console.log('\n--- Section 6: Discovery & Moderation APIs ---');

  await testCase('GET /api/public-space/hashtags/trending returns aggregated trending tags', async () => {
    const res = await callApp(app, 'GET', '/api/public-space/hashtags/trending');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.trending.length > 0);
    assert.ok(res.body.trending.some((t) => t.tag === 'rockstar'));
  });

  await testCase('GET /api/public-space/hashtags/:tag returns posts matching tag', async () => {
    const res = await callApp(app, 'GET', '/api/public-space/hashtags/rockstar');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.posts.length > 0);
  });

  await testCase('POST /api/public-space/posts/:id/report submits report and flags at threshold (5)', async () => {
    // Charlie reports Alice's post
    const res1 = await callApp(app, 'POST', `/api/public-space/posts/${alicePostId}/report`, {
      reason: 'SPAM',
      description: 'Repeated promotional links'
    }, authHeaders(userCharlie._id));

    assert.strictEqual(res1.status, 201);
    assert.strictEqual(res1.body.success, true);
    assert.strictEqual(res1.body.totalReports, 1);
    assert.strictEqual(res1.body.isFlagged, false);

    // Duplicate report by Charlie should fail with 409
    const dupRes = await callApp(app, 'POST', `/api/public-space/posts/${alicePostId}/report`, {
      reason: 'SPAM'
    }, authHeaders(userCharlie._id));
    assert.strictEqual(dupRes.status, 409);

    // Create 4 more mock users to report
    const u1 = await User.create({ name: 'User 1', email: 'u1@vylo.com' });
    const u2 = await User.create({ name: 'User 2', email: 'u2@vylo.com' });
    const u3 = await User.create({ name: 'User 3', email: 'u3@vylo.com' });
    const u4 = await User.create({ name: 'User 4', email: 'u4@vylo.com' });

    await callApp(app, 'POST', `/api/public-space/posts/${alicePostId}/report`, { reason: 'HARASSMENT' }, authHeaders(u1._id));
    await callApp(app, 'POST', `/api/public-space/posts/${alicePostId}/report`, { reason: 'MISINFORMATION' }, authHeaders(u2._id));
    await callApp(app, 'POST', `/api/public-space/posts/${alicePostId}/report`, { reason: 'SPAM' }, authHeaders(u3._id));
    const finalReport = await callApp(app, 'POST', `/api/public-space/posts/${alicePostId}/report`, { reason: 'OTHER' }, authHeaders(u4._id));

    assert.strictEqual(finalReport.status, 201);
    assert.strictEqual(finalReport.body.totalReports, 5);
    assert.strictEqual(finalReport.body.isFlagged, true);

    const post = await Post.findById(alicePostId);
    assert.strictEqual(post.status, 'FLAGGED');
  });

  await testCase('DELETE /api/public-space/posts/:id author can delete post and cascade cleanup', async () => {
    const res = await callApp(app, 'DELETE', `/api/public-space/posts/${alicePostId}`, null, authHeaders(userAlice._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);

    const post = await Post.findById(alicePostId);
    assert.strictEqual(post, null);
  });

  // ==========================================
  // SECTION 7: Backend Security Hardening Tests
  // ==========================================
  console.log('\n--- Section 7: Backend Security Hardening Tests ---');

  const userBlocker = await User.create({ name: 'User Blocker', email: 'blocker@vylo.com' });
  const userTarget = await User.create({ name: 'User Target', email: 'target@vylo.com' });
  const userInnocent = await User.create({ name: 'User Innocent', email: 'innocent@vylo.com' });

  await testCase('Hardening 1: Blocked users cannot follow each other (403 Forbidden)', async () => {
    // Blocker blocks Target
    await callApp(app, 'POST', `/api/public-space/friends/block/${userTarget._id}`, null, authHeaders(userBlocker._id));

    // Target attempts to follow Blocker
    const res1 = await callApp(app, 'POST', `/api/public-space/follow/${userBlocker._id}`, null, authHeaders(userTarget._id));
    assert.strictEqual(res1.status, 403);
    assert.match(res1.body.message, /block restrictions/i);

    // Blocker attempts to follow Target
    const res2 = await callApp(app, 'POST', `/api/public-space/follow/${userTarget._id}`, null, authHeaders(userBlocker._id));
    assert.strictEqual(res2.status, 403);
    assert.match(res2.body.message, /block restrictions/i);
  });

  await testCase('Hardening 2: Blocking removes existing follow relationships in both directions', async () => {
    const userA = await User.create({ name: 'Follower A', email: 'fa@vylo.com' });
    const userB = await User.create({ name: 'Follower B', email: 'fb@vylo.com' });

    // Establish bidirectional follows
    await Follow.create({ followerId: userA._id, followingId: userB._id });
    await Follow.create({ followerId: userB._id, followingId: userA._id });

    // Verify follows exist
    let followsBefore = await Follow.find({
      $or: [
        { followerId: userA._id, followingId: userB._id },
        { followerId: userB._id, followingId: userA._id }
      ]
    });
    assert.strictEqual(followsBefore.length, 2);

    // User A blocks User B
    const blockRes = await callApp(app, 'POST', `/api/public-space/friends/block/${userB._id}`, null, authHeaders(userA._id));
    assert.strictEqual(blockRes.status, 200);

    // Verify both follow relationships were purged
    const followsAfter = await Follow.find({
      $or: [
        { followerId: userA._id, followingId: userB._id },
        { followerId: userB._id, followingId: userA._id }
      ]
    });
    assert.strictEqual(followsAfter.length, 0, 'Both follow directions must be deleted on block');
  });

  await testCase('Hardening 3: Unrelated follow relationships remain unchanged when blocking', async () => {
    const userA = await User.create({ name: 'Actor A', email: 'actor_a@vylo.com' });
    const userB = await User.create({ name: 'Actor B', email: 'actor_b@vylo.com' });
    const userC = await User.create({ name: 'Unrelated C', email: 'unrelated_c@vylo.com' });

    // A follows B and A follows C
    await Follow.create({ followerId: userA._id, followingId: userB._id });
    await Follow.create({ followerId: userA._id, followingId: userC._id });

    // A blocks B
    await callApp(app, 'POST', `/api/public-space/friends/block/${userB._id}`, null, authHeaders(userA._id));

    // A -> C follow must still be intact
    const followC = await Follow.findOne({ followerId: userA._id, followingId: userC._id });
    assert.ok(followC, 'Unrelated follow to User C must remain intact');
  });

  let privatePostId = null;
  let friendsOnlyPostId = null;

  await testCase('Hardening 4: Unauthorized users cannot bookmark private posts (HTTP 403)', async () => {
    // Blocker creates a PRIVATE post
    const privatePost = await Post.create({
      author: userBlocker._id,
      content: 'Blocker confidential notes',
      privacy: 'PRIVATE'
    });
    privatePostId = privatePost._id;

    // Target attempts to bookmark Blocker's private post
    const res = await callApp(app, 'POST', `/api/public-space/posts/${privatePostId}/save`, null, authHeaders(userTarget._id));
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.success, false);
    assert.match(res.body.message, /not authorized to bookmark/i);

    const targetUser = await User.findById(userTarget._id);
    const hasBookmark = (targetUser.savedPosts || []).some((id) => id.toString() === privatePostId.toString());
    assert.strictEqual(hasBookmark, false, 'Private post must not be added to savedPosts');
  });

  await testCase('Hardening 5: Accepted friends can bookmark friends-only posts, strangers cannot', async () => {
    // Blocker and Innocent are accepted friends
    await Friendship.create({
      requester: userBlocker._id,
      recipient: userInnocent._id,
      status: 'ACCEPTED'
    });

    // Blocker creates a FRIENDS_ONLY post
    const friendsPost = await Post.create({
      author: userBlocker._id,
      content: 'Friends only hangout plan!',
      privacy: 'FRIENDS_ONLY'
    });
    friendsOnlyPostId = friendsPost._id;

    // Innocent (accepted friend) bookmarks it -> Succeeds (200)
    const friendSaveRes = await callApp(app, 'POST', `/api/public-space/posts/${friendsOnlyPostId}/save`, null, authHeaders(userInnocent._id));
    assert.strictEqual(friendSaveRes.status, 200);
    assert.strictEqual(friendSaveRes.body.isSaved, true);

    // Target (not a friend) attempts to bookmark it -> Rejected (403)
    const strangerSaveRes = await callApp(app, 'POST', `/api/public-space/posts/${friendsOnlyPostId}/save`, null, authHeaders(userTarget._id));
    assert.strictEqual(strangerSaveRes.status, 403);
    assert.match(strangerSaveRes.body.message, /not authorized to bookmark/i);
  });

  await testCase('Hardening 6: Authors can bookmark their own private posts', async () => {
    // Blocker bookmarks their own private post
    const res = await callApp(app, 'POST', `/api/public-space/posts/${privatePostId}/save`, null, authHeaders(userBlocker._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.isSaved, true);

    const blockerUser = await User.findById(userBlocker._id);
    const hasBookmark = (blockerUser.savedPosts || []).some((id) => id.toString() === privatePostId.toString());
    assert.strictEqual(hasBookmark, true, 'Author must be able to bookmark own private post');
  });

  await testCase('Hardening 7: Deleting image posts cleans up Cloudinary assets', async () => {
    clearDeletedMediaLog();

    const imgPost = await Post.create({
      author: userAlice._id,
      content: 'Post with image attachment',
      mediaType: 'IMAGE',
      mediaUrls: ['https://res.cloudinary.com/vylo-demo/image/upload/v1/vylo/public_space/images/test_photo_999.webp']
    });

    const res = await callApp(app, 'DELETE', `/api/public-space/posts/${imgPost._id}`, null, authHeaders(userAlice._id));
    assert.strictEqual(res.status, 200);

    const deletedLog = getDeletedMediaLog();
    assert.strictEqual(deletedLog.length, 1);
    assert.strictEqual(deletedLog[0].publicId, 'vylo/public_space/images/test_photo_999');
    assert.strictEqual(deletedLog[0].resourceType, 'image');
  });

  await testCase('Hardening 8: Deleting video posts cleans up Cloudinary assets', async () => {
    clearDeletedMediaLog();

    const vidPost = await Post.create({
      author: userAlice._id,
      content: 'Post with video attachment',
      mediaType: 'VIDEO',
      mediaUrls: ['https://res.cloudinary.com/vylo-demo/video/upload/v1/vylo/public_space/videos/test_clip_888.mp4']
    });

    const res = await callApp(app, 'DELETE', `/api/public-space/posts/${vidPost._id}`, null, authHeaders(userAlice._id));
    assert.strictEqual(res.status, 200);

    const deletedLog = getDeletedMediaLog();
    assert.strictEqual(deletedLog.length, 1);
    assert.strictEqual(deletedLog[0].publicId, 'vylo/public_space/videos/test_clip_888');
    assert.strictEqual(deletedLog[0].resourceType, 'video');
  });

  await testCase('Hardening 9: Cloudinary cleanup failures do not cause inconsistent database state', async () => {
    clearDeletedMediaLog();
    setSimulateFailure(true);

    const resilientPost = await Post.create({
      author: userAlice._id,
      content: 'Post testing Cloudinary API outage resilience',
      mediaType: 'IMAGE',
      mediaUrls: ['https://res.cloudinary.com/vylo-demo/image/upload/v1/vylo/public_space/images/outage_photo_555.webp']
    });

    // Also attach a comment to verify cascade cleanup
    await PostComment.create({
      postId: resilientPost._id,
      author: userBob._id,
      content: 'Testing resilience'
    });

    // Attempt deletion while Cloudinary is simulating API failure
    const res = await callApp(app, 'DELETE', `/api/public-space/posts/${resilientPost._id}`, null, authHeaders(userAlice._id));
    assert.strictEqual(res.status, 200, 'Post deletion must succeed with 200 even if Cloudinary has an outage');

    // Verify DB consistency: Post and comments are removed
    const postInDb = await Post.findById(resilientPost._id);
    assert.strictEqual(postInDb, null, 'Post must be completely deleted from DB');

    const commentInDb = await PostComment.findOne({ postId: resilientPost._id });
    assert.strictEqual(commentInDb, null, 'Associated comments must be cascade cleaned');

    setSimulateFailure(false);
  });

  console.log('\n================================================================');
  console.log(` RESULTS: ${passed}/${passed + failed} PHASE 2 API TESTS PASSED (${Math.round((passed / (passed + failed)) * 100)}%)`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runAllTests().catch((err) => {
  console.error('Fatal error running Phase 2 test suite:', err);
  process.exit(1);
});
