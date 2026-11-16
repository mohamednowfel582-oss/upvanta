const mongoose = require('mongoose');

const friendshipSchema = new mongoose.Schema(
  {
    requester: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Requester user ID is required'],
      alias: 'requesterId',
      index: true
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Recipient user ID is required'],
      alias: 'recipientId',
      index: true
    },
    status: {
      type: String,
      enum: ['PENDING', 'ACCEPTED', 'REJECTED', 'BLOCKED'],
      default: 'PENDING',
      index: true
    },
    acceptedAt: {
      type: Date
    }
  },
  {
    timestamps: true
  }
);

// Prevent duplicate relationship records between the same pair
friendshipSchema.index({ requester: 1, recipient: 1 }, { unique: true });
friendshipSchema.index({ recipient: 1, status: 1 });
friendshipSchema.index({ requester: 1, status: 1 });

// Validation: prevent self-friendship
friendshipSchema.pre('validate', function (next) {
  if (!this.requester && this.requesterId) this.requester = this.requesterId;
  if (!this.recipient && this.recipientId) this.recipient = this.recipientId;
  if (this.requester && this.recipient && this.requester.toString() === this.recipient.toString()) {
    return next(new Error('Users cannot send friend requests to themselves.'));
  }
  next();
});

// Helper: Calculate total accepted friends count for a user
friendshipSchema.statics.getAcceptedFriendsCount = async function (userId) {
  const count = await this.countDocuments({
    status: 'ACCEPTED',
    $or: [{ requester: userId }, { recipient: userId }]
  });
  return count;
};

// Helper: Check if two users are accepted friends
friendshipSchema.statics.areFriends = async function (userIdA, userIdB) {
  if (!userIdA || !userIdB) return false;
  if (userIdA.toString() === userIdB.toString()) return true;

  const relationship = await this.findOne({
    status: 'ACCEPTED',
    $or: [
      { requester: userIdA, recipient: userIdB },
      { requester: userIdB, recipient: userIdA }
    ]
  });

  return Boolean(relationship);
};

module.exports = mongoose.model('Friendship', friendshipSchema);
