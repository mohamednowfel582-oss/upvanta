const Notification = require('../models/Notification');
const User = require('../models/User');

/**
 * 1. Get User Notifications
 * @route GET /api/public-space/notifications
 */
exports.getNotifications = async (req, res) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 20;
    const skip = (page - 1) * limit;

    let records = [];
    if (Notification.find) {
      const q = Notification.find({ recipient: req.user._id });
      if (q.sort) q.sort({ createdAt: -1 });
      if (q.skip) q.skip(skip);
      if (q.limit) q.limit(limit);
      records = await q;
    }

    // Attach populated sender details
    const notifications = [];
    for (const n of records) {
      const sender = await User.findById(n.sender);
      notifications.push({
        _id: n._id,
        type: n.type,
        entityId: n.entityId,
        entityModel: n.entityModel,
        message: n.message,
        isRead: n.isRead,
        createdAt: n.createdAt,
        sender: sender
          ? { id: sender._id, name: sender.name, avatar: sender.avatar, channelName: sender.channelName }
          : null
      });
    }

    const unreadCount = await Notification.countDocuments({
      recipient: req.user._id,
      isRead: false
    });

    return res.status(200).json({
      success: true,
      count: notifications.length,
      unreadCount,
      page,
      notifications
    });
  } catch (error) {
    console.error('Error fetching notifications:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve notifications.'
    });
  }
};

/**
 * 2. Mark Single Notification as Read
 * @route PUT /api/public-space/notifications/:id/read
 */
exports.markAsRead = async (req, res) => {
  try {
    const { id } = req.params;

    const notif = await Notification.findOne({
      _id: id,
      recipient: req.user._id
    });

    if (!notif) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found or access denied.'
      });
    }

    notif.isRead = true;
    await notif.save?.();

    if (Notification.findByIdAndUpdate) {
      await Notification.findByIdAndUpdate(id, { isRead: true });
    }

    return res.status(200).json({
      success: true,
      message: 'Notification marked as read.'
    });
  } catch (error) {
    console.error('Error marking notification as read:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update notification.'
    });
  }
};

/**
 * 3. Mark All Notifications as Read
 * @route PUT /api/public-space/notifications/read-all
 */
exports.markAllAsRead = async (req, res) => {
  try {
    if (Notification.updateMany) {
      await Notification.updateMany(
        { recipient: req.user._id, isRead: false },
        { isRead: true }
      );
    } else {
      const records = await Notification.find({ recipient: req.user._id, isRead: false });
      for (const r of records) {
        r.isRead = true;
        await r.save?.();
      }
    }

    return res.status(200).json({
      success: true,
      message: 'All notifications marked as read.'
    });
  } catch (error) {
    console.error('Error marking all notifications as read:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to mark all notifications as read.'
    });
  }
};

/**
 * 4. Get Unread Notification Count
 * @route GET /api/public-space/notifications/unread-count
 */
exports.getUnreadCount = async (req, res) => {
  try {
    const unreadCount = await Notification.countDocuments({
      recipient: req.user._id,
      isRead: false
    });

    return res.status(200).json({
      success: true,
      unreadCount
    });
  } catch (error) {
    console.error('Error fetching unread count:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch unread notification count.'
    });
  }
};
