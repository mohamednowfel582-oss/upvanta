/**
 * VYLO Module 6: User Session Model
 * Tracks authenticated sessions server-side so individual sessions or all sessions
 * can be listed, inspected, and immediately invalidated on revocation or logout-all.
 */

const mongoose = require('mongoose');

const userSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true
    },
    trustedDeviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TrustedDevice',
      default: null
    },
    deviceFingerprint: {
      type: String,
      default: ''
    },
    deviceName: {
      type: String,
      default: 'Unknown Device'
    },
    deviceType: {
      type: String,
      enum: ['Desktop', 'Mobile', 'Tablet'],
      default: 'Desktop'
    },
    browserName: {
      type: String,
      default: 'Unknown Browser'
    },
    browserVersion: {
      type: String,
      default: ''
    },
    os: {
      type: String,
      default: 'Unknown OS'
    },
    ipAddress: {
      type: String,
      default: ''
    },
    location: {
      type: String,
      default: 'Unavailable'
    },
    loginMethod: {
      type: String,
      enum: ['STANDARD', 'CHROME_OTP', 'REGISTRATION', 'GOOGLE', 'GOOGLE_CHROME_OTP'],
      default: 'STANDARD'
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true
    },
    revokedAt: {
      type: Date,
      default: null
    },
    revokedReason: {
      type: String,
      default: ''
    },
    lastActiveAt: {
      type: Date,
      default: Date.now
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true
    }
  },
  { timestamps: true }
);

userSessionSchema.index({ userId: 1, isActive: 1, expiresAt: 1 });

module.exports = mongoose.model('UserSession', userSessionSchema);
