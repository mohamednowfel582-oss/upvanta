/**
 * VYLO Module 4: Resume OTP Model
 * Handles email OTP verification before creating paid orders or downloading resumes.
 * Enforces secure SHA-256 hashing, expiration, cooldowns, and anti-replay protection.
 */

const mongoose = require('mongoose');

const resumeOTPSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true
    },
    resumeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resume',
      required: [true, 'Resume ID is required'],
      index: true
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      trim: true,
      lowercase: true
    },
    otpHash: {
      type: String,
      required: [true, 'OTP Hash is required']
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
    },
    isVerified: {
      type: Boolean,
      default: false
    },
    resumeVersion: {
      type: Number,
      default: 1
    },
    verificationToken: {
      type: String,
      default: null,
      index: true
    },
    verificationTokenExpiresAt: {
      type: Date,
      default: null
    },
    isConsumed: {
      type: Boolean,
      default: false,
      index: true
    },
    consumedAt: {
      type: Date,
      default: null
    },
    consumedForOrderId: {
      type: String,
      default: null
    },
    action: {
      type: String,
      default: 'RESUME_PAID_DOWNLOAD'
    }
  },
  {
    timestamps: true
  }
);

resumeOTPSchema.index({ userId: 1, resumeId: 1, isUsed: 1, isLocked: 1 });

module.exports = mongoose.model('ResumeOTP', resumeOTPSchema);
