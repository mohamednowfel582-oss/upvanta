/**
 * VYLO Module 6: Chrome Login OTP Model
 * Handles email OTP verification bound strictly to userId, login attemptId, and device fingerprint.
 * Enforces SHA-256 OTP hashing, 10-minute expiry, 60-second resend cooldown,
 * 3-attempt lockout, and single-use consumption.
 */

const mongoose = require('mongoose');

const loginOTPSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true
    },
    attemptId: {
      type: String,
      required: [true, 'Login attempt ID is required'],
      index: true
    },
    loginActivityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LoginActivity',
      default: null
    },
    action: {
      type: String,
      default: 'CHROME_LOGIN_OTP',
      required: true
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      trim: true,
      lowercase: true
    },
    deviceFingerprint: {
      type: String,
      required: [true, 'Device fingerprint is required']
    },
    ipAddress: {
      type: String,
      default: ''
    },
    // SHA-256 hash of 6-digit OTP (never stored in plaintext)
    otpHash: {
      type: String,
      required: [true, 'OTP hash is required']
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
    verifiedAt: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
);

loginOTPSchema.index({ userId: 1, attemptId: 1, isUsed: 1, isLocked: 1 });

module.exports = mongoose.model('LoginOTP', loginOTPSchema);
