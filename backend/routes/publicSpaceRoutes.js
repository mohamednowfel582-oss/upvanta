const express = require('express');
const router = express.Router();

const { protect, optionalProtect } = require('../middleware/authMiddleware');
const { checkPostingLimit } = require('../middleware/postingLimitMiddleware');
const { checkEditWindow, checkPostDeletionAuth } = require('../middleware/editWindowMiddleware');
const { validatePostMedia } = require('../middleware/mediaValidationMiddleware');
const { sensitiveActionLimiter } = require('../middleware/rateLimiter');

// Controllers
const postController = require('../controllers/postController');
const feedController = require('../controllers/feedController');
const interactionController = require('../controllers/interactionController');
const friendController = require('../controllers/friendController');
const followController = require('../controllers/followController');
const notificationController = require('../controllers/notificationController');
const discoveryController = require('../controllers/discoveryController');

// ==========================================
// 1. Post & Media Routes
// ==========================================
router.post('/media/upload', protect, sensitiveActionLimiter, postController.uploadPostMedia);
router.post(
  '/posts',
  protect,
  sensitiveActionLimiter,
  checkPostingLimit,
  validatePostMedia,
  postController.createPost
);
router.get('/posts/:id', optionalProtect, postController.getPostById);
router.put('/posts/:id', protect, checkEditWindow, validatePostMedia, postController.editPost);
router.delete('/posts/:id', protect, checkPostDeletionAuth, postController.deletePost);
router.post('/posts/:id/save', protect, postController.toggleSavePost);
router.get('/users/:userId/posts', optionalProtect, postController.getUserPosts);
router.get('/quota', protect, postController.getPostingQuotaStatus);

// ==========================================
// 2. Feed Routes
// ==========================================
router.get('/feed/for-you', optionalProtect, feedController.getForYouFeed);
router.get('/feed/friends-following', protect, feedController.getFriendsAndFollowingFeed);
router.get('/feed/saved', protect, feedController.getSavedPostsFeed);
router.get('/feed/trending', optionalProtect, feedController.getTrendingFeed);

// ==========================================
// 3. Interaction Routes
// ==========================================
router.post('/posts/:id/like', protect, interactionController.toggleLikePost);
router.post('/posts/:id/comments', protect, sensitiveActionLimiter, interactionController.addComment);
router.get('/posts/:id/comments', optionalProtect, interactionController.getPostComments);
router.delete('/comments/:commentId', protect, interactionController.deleteComment);
router.post('/posts/:id/share', protect, sensitiveActionLimiter, checkPostingLimit, interactionController.sharePost);

// ==========================================
// 4. Friendship Routes
// ==========================================
router.post('/friends/request/:recipientId', protect, friendController.sendFriendRequest);
router.post('/friends/accept/:requestId', protect, friendController.acceptFriendRequest);
router.post('/friends/reject/:requestId', protect, friendController.rejectFriendRequest);
router.post('/friends/cancel/:requestId', protect, friendController.cancelFriendRequest);
router.delete('/friends/:friendId', protect, friendController.removeFriend);
router.post('/friends/block/:targetUserId', protect, friendController.blockUser);
router.post('/friends/unblock/:targetUserId', protect, friendController.unblockUser);
router.get('/friends/blocked', protect, friendController.getBlockedUsers);
router.get('/friends', protect, friendController.getFriendsList);
router.get('/friends/requests', protect, friendController.getFriendRequests);

// ==========================================
// 5. Follow Routes
// ==========================================
router.post('/follow/:userId', protect, followController.toggleFollow);
router.get('/followers/:userId', followController.getFollowers);
router.get('/following/:userId', followController.getFollowing);

// ==========================================
// 6. Notification Routes
// ==========================================
router.get('/notifications', protect, notificationController.getNotifications);
router.put('/notifications/:id/read', protect, notificationController.markAsRead);
router.put('/notifications/read-all', protect, notificationController.markAllAsRead);
router.get('/notifications/unread-count', protect, notificationController.getUnreadCount);

// ==========================================
// 7. Hashtags and Reporting Routes
// ==========================================
router.get('/hashtags/trending', discoveryController.getTrendingHashtags);
router.get('/hashtags/:tag', optionalProtect, discoveryController.getPostsByHashtag);
router.post('/posts/:id/report', protect, sensitiveActionLimiter, discoveryController.reportPost);
router.get('/moderation/reports', protect, discoveryController.getModerationReports);

module.exports = router;
