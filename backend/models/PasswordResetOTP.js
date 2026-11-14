const mongoose = require('mongoose');

const passwordResetOTPSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    // SHA-256 hashed OTP (never store in plaintext!)
    otpHash: {
      type: String,
      required: true
    },
    resetMethod: {
      type: String,
      enum: ['EMAIL', 'MOBILE'],
      required: true
    },
    targetDestination: {
      type: String,
      required: true
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true
    },
    resendCooldownUntil: {
      type: Date,
      required: true
    },
    attemptCount: {
      type: Number,
      default: 0
    },
    maxAttempts: {
      type: Number,
      default: 3
    },
    isUsed: {
      type: Boolean,
      default: false
    },
    isLocked: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true }
);

// Compound index for active query optimization
passwordResetOTPSchema.index({ userId: 1, isUsed: 1, isLocked: 1 });

module.exports = mongoose.model('PasswordResetOTP', passwordResetOTPSchema);
