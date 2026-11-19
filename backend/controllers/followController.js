const Follow = require('../models/Follow');
const User = require('../models/User');
const Notification = require('../models/Notification');
const Friendship = require('../models/Friendship');

/**
 * 1. Follow / Unfollow User Toggle
 * @route POST /api/public-space/follow/:userId
 */
exports.toggleFollow = async (req, res) => {
  try {
    const { userId } = req.params;
    const currentUserId = req.user._id;

    if (currentUserId.toString() === userId.toString()) {
      return res.status(400).json({
        success: false,
        message: 'You cannot follow yourself.'
      });
    }

    const targetUser = await User.findById(userId);
    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: 'Target user not found.'
      });
    }

    // Fix 1: Blocked User Follow Protection
    // Prevent following someone who has blocked the requester or whom the requester has blocked
    const isBlocked = await Friendship.findOne({
      status: 'BLOCKED',
      $or: [
        { requester: currentUserId, recipient: userId },
        { requester: userId, recipient: currentUserId }
      ]
    });

    if (isBlocked) {
      return res.status(403).json({
        success: false,
        message: 'Unable to follow this user due to block restrictions.'
      });
    }

    const existingFollow = await Follow.findOne({
      followerId: currentUserId,
      followingId: userId
    });

    let isFollowing = false;

    if (existingFollow) {
      // Unfollow
      if (Follow.findByIdAndDelete) {
        await Follow.findByIdAndDelete(existingFollow._id);
      } else {
        await Follow.deleteMany({ followerId: currentUserId, followingId: userId });
      }
      isFollowing = false;
    } else {
      // Follow
      await Follow.create({
        followerId: currentUserId,
        followingId: userId
      });
      isFollowing = true;

      // Dispatch notification
      await Notification.create({
        recipient: userId,
        sender: currentUserId,
        type: 'FOLLOW',
        entityId: currentUserId,
        entityModel: 'User',
        message: `${req.user.name || 'Someone'} started following you.`
      });
    }

    return res.status(200).json({
      success: true,
      isFollowing,
      message: isFollowing ? `You are now following ${targetUser.name}.` : `You unfollowed ${targetUser.name}.`
    });
  } catch (error) {
    console.error('Error toggling follow:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update follow status.'
    });
  }
};

/**
 * 2. Get Followers of a User
 * @route GET /api/public-space/followers/:userId
 */
exports.getFollowers = async (req, res) => {
  try {
    const { userId } = req.params;

    let followRecords = [];
    if (Follow.find) {
      followRecords = await Follow.find({ followingId: userId });
    }

    const followers = [];
    for (const rec of followRecords) {
      const u = await User.findById(rec.followerId);
      if (u) {
        followers.push({
          _id: u._id,
          id: u._id,
          name: u.name,
          email: u.email,
          avatar: u.avatar,
          channelName: u.channelName,
          follower: {
            _id: u._id,
            id: u._id,
            name: u.name,
            channelName: u.channelName,
            avatar: u.avatar
          }
        });
      }
    }

    return res.status(200).json({
      success: true,
      count: followers.length,
      followers
    });
  } catch (error) {
    console.error('Error fetching followers:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve followers.'
    });
  }
};

/**
 * 3. Get Following List of a User
 * @route GET /api/public-space/following/:userId
 */
exports.getFollowing = async (req, res) => {
  try {
    const { userId } = req.params;

    let followRecords = [];
    if (Follow.find) {
      followRecords = await Follow.find({ followerId: userId });
    }

    const following = [];
    for (const rec of followRecords) {
      const u = await User.findById(rec.followingId);
      if (u) {
        following.push({
          _id: u._id,
          id: u._id,
          name: u.name,
          email: u.email,
          avatar: u.avatar,
          channelName: u.channelName,
          following: {
            _id: u._id,
            id: u._id,
            name: u.name,
            channelName: u.channelName,
            avatar: u.avatar
          }
        });
      }
    }

    return res.status(200).json({
      success: true,
      count: following.length,
      following
    });
  } catch (error) {
    console.error('Error fetching following list:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve following list.'
    });
  }
};
