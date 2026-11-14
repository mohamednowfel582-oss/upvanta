const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Notification recipient is required'],
      index: true
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Notification sender is required']
    },
    type: {
      type: String,
      enum: [
        'FRIEND_REQUEST',
        'FRIEND_ACCEPTED',
        'POST_LIKE',
        'POST_COMMENT',
        'POST_MENTION',
        'POST_SHARE',
        'FOLLOW'
      ],
      required: [true, 'Notification type is required'],
      index: true
    },
    entityId: {
      type: mongoose.Schema.Types.ObjectId,
      index: true
    },
    entityModel: {
      type: String,
      enum: ['Post', 'PostComment', 'Friendship', 'User']
    },
    message: {
      type: String,
      trim: true
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true
    }
  },
  {
    timestamps: true
  }
);

notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
