const Friendship = require('../models/Friendship');
const User = require('../models/User');
const Notification = require('../models/Notification');
const Follow = require('../models/Follow');

/**
 * 1. Send Friend Request
 * @route POST /api/public-space/friends/request/:recipientId
 */
exports.sendFriendRequest = async (req, res) => {
  try {
    const { recipientId } = req.params;
    const requesterId = req.user._id;

    if (requesterId.toString() === recipientId.toString()) {
      return res.status(400).json({
        success: false,
        message: 'You cannot send a friend request to yourself.'
      });
    }

    const recipient = await User.findById(recipientId);
    if (!recipient) {
      return res.status(404).json({
        success: false,
        message: 'Recipient user not found.'
      });
    }

    // Check existing relationship between the pair (bidirectional check)
    const existing = await Friendship.findOne({
      $or: [
        { requester: requesterId, recipient: recipientId },
        { requester: recipientId, recipient: requesterId }
      ]
    });

    if (existing) {
      if (existing.status === 'ACCEPTED') {
        return res.status(409).json({
          success: false,
          message: 'You are already friends with this user.'
        });
      }
      if (existing.status === 'PENDING') {
        return res.status(409).json({
          success: false,
          message: 'A pending friend request already exists between you and this user.'
        });
      }
      if (existing.status === 'BLOCKED') {
        return res.status(403).json({
          success: false,
          message: 'Unable to send friend request to this user.'
        });
      }
      // If REJECTED, reset to PENDING with current requester
      existing.requester = requesterId;
      existing.recipient = recipientId;
      existing.status = 'PENDING';
      existing.updatedAt = new Date();
      await existing.save?.();

      await Notification.create({
        recipient: recipientId,
        sender: requesterId,
        type: 'FRIEND_REQUEST',
        entityId: existing._id,
        entityModel: 'Friendship',
        message: `${req.user.name || 'Someone'} sent you a friend request.`
      });

      return res.status(200).json({
        success: true,
        message: 'Friend request sent.',
        request: existing
      });
    }

    const friendship = await Friendship.create({
      requester: requesterId,
      recipient: recipientId,
      status: 'PENDING'
    });

    // Dispatch notification
    await Notification.create({
      recipient: recipientId,
      sender: requesterId,
      type: 'FRIEND_REQUEST',
      entityId: friendship._id,
      entityModel: 'Friendship',
      message: `${req.user.name || 'Someone'} sent you a friend request.`
    });

    return res.status(201).json({
      success: true,
      message: 'Friend request sent.',
      request: friendship
    });
  } catch (error) {
    console.error('Error sending friend request:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to send friend request.'
    });
  }
};

/**
 * 2. Accept Friend Request
 * @route POST /api/public-space/friends/accept/:requestId
 */
exports.acceptFriendRequest = async (req, res) => {
  try {
    const { requestId } = req.params;
    const friendship = await Friendship.findById(requestId);

    if (!friendship) {
      return res.status(404).json({
        success: false,
        message: 'Friend request not found.'
      });
    }

    // Only the recipient can accept
    const recipientId = friendship.recipient || friendship.recipientId;
    if (recipientId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Only the recipient of a friend request can accept it.'
      });
    }

    if (friendship.status === 'ACCEPTED') {
      return res.status(400).json({
        success: false,
        message: 'This friend request has already been accepted.'
      });
    }

    friendship.status = 'ACCEPTED';
    friendship.acceptedAt = new Date();
    await friendship.save?.();

    if (Friendship.findByIdAndUpdate) {
      await Friendship.findByIdAndUpdate(friendship._id, {
        status: 'ACCEPTED',
        acceptedAt: new Date()
      });
    }

    // Dispatch notification to requester
    await Notification.create({
      recipient: friendship.requester,
      sender: req.user._id,
      type: 'FRIEND_ACCEPTED',
      entityId: friendship._id,
      entityModel: 'Friendship',
      message: `${req.user.name || 'Someone'} accepted your friend request.`
    });

    return res.status(200).json({
      success: true,
      message: 'Friend request accepted. You are now friends!',
      friendship
    });
  } catch (error) {
    console.error('Error accepting friend request:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to accept friend request.'
    });
  }
};

/**
 * 3. Reject Friend Request
 * @route POST /api/public-space/friends/reject/:requestId
 */
exports.rejectFriendRequest = async (req, res) => {
  try {
    const { requestId } = req.params;
    const friendship = await Friendship.findById(requestId);

    if (!friendship) {
      return res.status(404).json({
        success: false,
        message: 'Friend request not found.'
      });
    }

    const recipientId = friendship.recipient || friendship.recipientId;
    if (recipientId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Only the recipient can reject this request.'
      });
    }

    friendship.status = 'REJECTED';
    await friendship.save?.();

    if (Friendship.findByIdAndUpdate) {
      await Friendship.findByIdAndUpdate(friendship._id, { status: 'REJECTED' });
    }

    return res.status(200).json({
      success: true,
      message: 'Friend request declined.'
    });
  } catch (error) {
    console.error('Error rejecting friend request:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to reject friend request.'
    });
  }
};

/**
 * 4. Cancel Outgoing Friend Request
 * @route POST /api/public-space/friends/cancel/:requestId
 */
exports.cancelFriendRequest = async (req, res) => {
  try {
    const { requestId } = req.params;
    const friendship = await Friendship.findById(requestId);

    if (!friendship) {
      return res.status(404).json({
        success: false,
        message: 'Friend request not found.'
      });
    }

    const requesterId = friendship.requester || friendship.requesterId;
    if (requesterId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Only the sender can cancel this request.'
      });
    }

    if (Friendship.findByIdAndDelete) {
      await Friendship.findByIdAndDelete(requestId);
    } else {
      await Friendship.deleteMany({ _id: requestId });
    }

    return res.status(200).json({
      success: true,
      message: 'Friend request cancelled.'
    });
  } catch (error) {
    console.error('Error cancelling friend request:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to cancel friend request.'
    });
  }
};

/**
 * 5. Remove Friend
 * @route DELETE /api/public-space/friends/:friendId
 */
exports.removeFriend = async (req, res) => {
  try {
    const { friendId } = req.params;
    const currentUserId = req.user._id;

    const friendship = await Friendship.findOne({
      status: 'ACCEPTED',
      $or: [
        { requester: currentUserId, recipient: friendId },
        { requester: friendId, recipient: currentUserId }
      ]
    });

    if (!friendship) {
      return res.status(404).json({
        success: false,
        message: 'No active friendship found with this user.'
      });
    }

    if (Friendship.findByIdAndDelete) {
      await Friendship.findByIdAndDelete(friendship._id);
    } else {
      await Friendship.deleteMany({ _id: friendship._id });
    }

    return res.status(200).json({
      success: true,
      message: 'Friend removed successfully.'
    });
  } catch (error) {
    console.error('Error removing friend:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to remove friend.'
    });
  }
};

/**
 * 6. Block User
 * @route POST /api/public-space/friends/block/:targetUserId
 */
exports.blockUser = async (req, res) => {
  try {
    const { targetUserId } = req.params;
    const currentUserId = req.user._id;

    if (currentUserId.toString() === targetUserId.toString()) {
      return res.status(400).json({
        success: false,
        message: 'You cannot block yourself.'
      });
    }

    // Delete any existing friendship or pending request
    await Friendship.deleteMany({
      $or: [
        { requester: currentUserId, recipient: targetUserId },
        { requester: targetUserId, recipient: currentUserId }
      ]
    });

    // Fix 1: Delete existing follow relationships in both directions
    await Follow.deleteMany({
      $or: [
        { followerId: currentUserId, followingId: targetUserId },
        { followerId: targetUserId, followingId: currentUserId }
      ]
    });

    // Create BLOCKED relationship
    await Friendship.create({
      requester: currentUserId,
      recipient: targetUserId,
      status: 'BLOCKED'
    });

    return res.status(200).json({
      success: true,
      message: 'User blocked successfully.'
    });
  } catch (error) {
    console.error('Error blocking user:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to block user.'
    });
  }
};

/**
 * 7. Unblock User
 * @route POST /api/public-space/friends/unblock/:targetUserId
 */
exports.unblockUser = async (req, res) => {
  try {
    const { targetUserId } = req.params;
    const currentUserId = req.user._id;

    await Friendship.deleteMany({
      requester: currentUserId,
      recipient: targetUserId,
      status: 'BLOCKED'
    });

    return res.status(200).json({
      success: true,
      message: 'User unblocked successfully.'
    });
  } catch (error) {
    console.error('Error unblocking user:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to unblock user.'
    });
  }
};

/**
 * 8. List Accepted Friends
 * @route GET /api/public-space/friends
 */
exports.getFriendsList = async (req, res) => {
  try {
    const currentUserId = req.user._id.toString();

    let friendships = [];
    if (Friendship.find) {
      friendships = await Friendship.find({
        status: 'ACCEPTED',
        $or: [{ requester: req.user._id }, { recipient: req.user._id }]
      });
    }

    // Resolve friend user profiles
    const friendIds = friendships.map((f) => {
      const reqId = (f.requester || f.requesterId).toString();
      const recId = (f.recipient || f.recipientId).toString();
      return reqId === currentUserId ? recId : reqId;
    });

    const friends = [];
    for (const fId of friendIds) {
      const u = await User.findById(fId);
      if (u) {
        friends.push({
          _id: u._id,
          id: u._id,
          name: u.name,
          email: u.email,
          avatar: u.avatar,
          channelName: u.channelName,
          bio: u.bio || ''
        });
      }
    }

    return res.status(200).json({
      success: true,
      count: friends.length,
      friends
    });
  } catch (error) {
    console.error('Error fetching friends list:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve friends list.'
    });
  }
};

/**
 * 9. Retrieve Pending Friend Requests (Incoming and Outgoing)
 * @route GET /api/public-space/friends/requests
 */
exports.getFriendRequests = async (req, res) => {
  try {
    const currentUserId = req.user._id;

    let incoming = [];
    let outgoing = [];

    if (Friendship.find) {
      const incRecords = await Friendship.find({
        recipient: currentUserId,
        status: 'PENDING'
      });

      const outRecords = await Friendship.find({
        requester: currentUserId,
        status: 'PENDING'
      });

      for (const rec of incRecords) {
        const senderId = rec.requester || rec.requesterId;
        const u = await User.findById(senderId);
        const userObj = u
          ? {
              _id: u._id,
              id: u._id,
              name: u.name,
              email: u.email,
              avatar: u.avatar,
              channelName: u.channelName
            }
          : null;

        incoming.push({
          _id: rec._id,
          requestId: rec._id,
          createdAt: rec.createdAt,
          user: userObj,
          requester: userObj,
          status: rec.status || 'PENDING'
        });
      }

      for (const rec of outRecords) {
        const targetId = rec.recipient || rec.recipientId;
        const u = await User.findById(targetId);
        const userObj = u
          ? {
              _id: u._id,
              id: u._id,
              name: u.name,
              email: u.email,
              avatar: u.avatar,
              channelName: u.channelName
            }
          : null;

        outgoing.push({
          _id: rec._id,
          requestId: rec._id,
          createdAt: rec.createdAt,
          user: userObj,
          recipient: userObj,
          status: rec.status || 'PENDING'
        });
      }
    }

    return res.status(200).json({
      success: true,
      incomingCount: incoming.length,
      outgoingCount: outgoing.length,
      count: incoming.length,
      requests: incoming, // for frontend compatibility (res.requests)
      incoming,
      outgoing
    });
  } catch (error) {
    console.error('Error fetching friend requests:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve friend requests.'
    });
  }
};

/**
 * 10. Get Blocked Users List
 * @route GET /api/public-space/friends/blocked
 */
exports.getBlockedUsers = async (req, res) => {
  try {
    const blockedRecords = await Friendship.find({
      requester: req.user._id,
      status: 'BLOCKED'
    });

    const blockedUsers = [];
    for (const rec of blockedRecords) {
      const target = await User.findById(rec.recipient);
      if (target) {
        blockedUsers.push({
          _id: target._id,
          id: target._id,
          name: target.name,
          channelName: target.channelName,
          avatar: target.avatar,
          blockedAt: rec.updatedAt || rec.createdAt
        });
      }
    }

    return res.status(200).json({
      success: true,
      count: blockedUsers.length,
      blockedUsers
    });
  } catch (error) {
    console.error('Error fetching blocked users:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve blocked users.'
    });
  }
};
