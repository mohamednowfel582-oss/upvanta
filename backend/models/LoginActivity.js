/**
 * VYLO Module 6: Login Activity Model
 * Records every login attempt with server-parsed browser, OS, device type,
 * IP address, approximate location, login status, and verification status.
 * Strictly never stores plaintext passwords or OTP values.
 */

const mongoose = require('mongoose');

const loginActivitySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true
    },
    attemptId: {
      type: String,
      required: true,
      index: true
    },
    identifierMasked: {
      type: String,
      default: ''
    },
    ipAddress: {
      type: String,
      default: ''
    },
    browserName: {
      type: String,
      default: 'Unknown Browser'
    },
    browserVersion: {
      type: String,
      default: ''
    },
    browser: {
      type: String,
      default: 'Unknown Browser'
    },
    osName: {
      type: String,
      default: 'Unknown OS'
    },
    osVersion: {
      type: String,
      default: ''
    },
    os: {
      type: String,
      default: 'Unknown OS'
    },
    deviceType: {
      type: String,
      enum: ['Desktop', 'Mobile', 'Tablet'],
      default: 'Desktop'
    },
    deviceModel: {
      type: String,
      default: ''
    },
    deviceFingerprint: {
      type: String,
      default: ''
    },
    userAgent: {
      type: String,
      default: ''
    },
    location: {
      city: { type: String, default: '' },
      region: { type: String, default: '' },
      country: { type: String, default: '' },
      label: { type: String, default: 'Unavailable' }
    },
    loginStatus: {
      type: String,
      enum: ['SUCCESS', 'FAILED', 'BLOCKED'],
      required: true
    },
    verificationStatus: {
      type: String,
      enum: [
        'NOT_REQUIRED',
        'OTP_PENDING',
        'VERIFIED',
        'OTP_FAILED',
        'LOCKED',
        'EXPIRED',
        'BLOCKED_TIME_WINDOW',
        'INVALID_CREDENTIALS'
      ],
      required: true
    },
    failureReason: {
      type: String,
      default: ''
    },
    loginAt: {
      type: Date,
      default: Date.now,
      index: true
    }
  },
  { timestamps: true }
);

loginActivitySchema.index({ userId: 1, loginAt: -1 });

module.exports = mongoose.model('LoginActivity', loginActivitySchema);
