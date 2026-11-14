const mongoose = require('mongoose');

const followSchema = new mongoose.Schema(
  {
    followerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Follower user ID is required'],
      index: true
    },
    followingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Following target user ID is required'],
      index: true
    }
  },
  {
    timestamps: { createdAt: true, updatedAt: false }
  }
);

followSchema.index({ followerId: 1, followingId: 1 }, { unique: true });
followSchema.index({ followingId: 1, createdAt: -1 });

followSchema.pre('validate', function (next) {
  if (this.followerId && this.followingId && this.followerId.toString() === this.followingId.toString()) {
    return next(new Error('Users cannot follow themselves.'));
  }
  next();
});

module.exports = mongoose.model('Follow', followSchema);
