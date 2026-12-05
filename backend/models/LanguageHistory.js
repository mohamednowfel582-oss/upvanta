/**
 * VYLO Module 5: Language History Model
 * Records auditable history of user language changes and French OTP verification outcomes.
 */

const mongoose = require('mongoose');
const { SUPPORTED_LANGUAGE_CODES } = require('../config/languages');

const languageHistorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true
    },
    previousLanguage: {
      type: String,
      enum: SUPPORTED_LANGUAGE_CODES,
      required: true
    },
    newLanguage: {
      type: String,
      enum: SUPPORTED_LANGUAGE_CODES,
      required: true
    },
    verificationStatus: {
      type: String,
      enum: ['NOT_REQUIRED', 'VERIFIED', 'FAILED', 'LOCKED', 'EXPIRED'],
      required: true
    },
    requiresOTP: {
      type: Boolean,
      default: false
    },
    ipAddress: {
      type: String,
      default: ''
    },
    browser: {
      type: String,
      default: ''
    },
    device: {
      type: String,
      default: ''
    },
    userAgent: {
      type: String,
      default: ''
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true
    }
  },
  { timestamps: true }
);

languageHistorySchema.index({ userId: 1, timestamp: -1 });

module.exports = mongoose.model('LanguageHistory', languageHistorySchema);
