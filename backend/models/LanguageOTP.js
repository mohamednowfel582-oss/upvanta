/**
 * VYLO Module 5: Language OTP Model
 * Handles email OTP verification strictly bound to the user and French language switching.
 * Enforces SHA-256 OTP hashing, 10-minute expiration, 60-second cooldown, 3-attempt lock, and single-use replay prevention.
 */

const mongoose = require('mongoose');

const languageOTPSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true
    },
    targetLanguage: {
      type: String,
      enum: ['fr'],
      default: 'fr',
      required: true
    },
    action: {
      type: String,
      default: 'LANGUAGE_SWITCH_FR',
      required: true
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      trim: true,
      lowercase: true
    },
    // SHA-256 hashed 6-digit OTP (never stored in plaintext)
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

languageOTPSchema.index({ userId: 1, targetLanguage: 1, action: 1, isUsed: 1, isLocked: 1 });

module.exports = mongoose.model('LanguageOTP', languageOTPSchema);
