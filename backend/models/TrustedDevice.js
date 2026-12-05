/**
 * VYLO Module 6: Trusted Device Model
 * Stores server-verified device fingerprint metadata, last-used timestamp,
 * and revocation state for a user's trusted devices.
 */

const mongoose = require('mongoose');

const trustedDeviceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true
    },
    deviceFingerprint: {
      type: String,
      required: [true, 'Device fingerprint is required'],
      index: true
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
    lastIpAddress: {
      type: String,
      default: ''
    },
    lastLocation: {
      type: String,
      default: 'Unavailable'
    },
    verificationMethod: {
      type: String,
      enum: ['CHROME_EMAIL_OTP', 'STANDARD_AUTH'],
      default: 'STANDARD_AUTH'
    },
    isTrusted: {
      type: Boolean,
      default: true,
      index: true
    },
    trustedAt: {
      type: Date,
      default: Date.now
    },
    lastUsedAt: {
      type: Date,
      default: Date.now
    },
    revokedAt: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
);

trustedDeviceSchema.index({ userId: 1, deviceFingerprint: 1 });

module.exports = mongoose.model('TrustedDevice', trustedDeviceSchema);
