const mongoose = require('mongoose');

const passwordResetHistorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    requestTimestamp: {
      type: Date,
      default: Date.now,
      required: true,
      index: true
    },
    verificationStatus: {
      type: String,
      enum: ['PENDING', 'VERIFIED', 'FAILED', 'EXPIRED', 'LOCKED'],
      default: 'PENDING',
      required: true
    },
    ipAddress: {
      type: String,
      required: true
    },
    browser: {
      type: String,
      required: true
    },
    os: {
      type: String,
      default: 'Unknown OS'
    },
    device: {
      type: String,
      required: true
    },
    resetMethod: {
      type: String,
      enum: ['EMAIL', 'MOBILE'],
      required: true
    },
    completionStatus: {
      type: String,
      enum: ['PENDING', 'TEMP_PASSWORD_ISSUED', 'COMPLETED', 'FAILED', 'EXPIRED', 'LOCKED'],
      default: 'PENDING'
    },
    details: {
      type: String,
      default: ''
    }
  },
  { timestamps: true }
);

// Index to quickly query requests in the last 24 hours for a user
passwordResetHistorySchema.index({ userId: 1, requestTimestamp: -1 });

module.exports = mongoose.model('PasswordResetHistory', passwordResetHistorySchema);
