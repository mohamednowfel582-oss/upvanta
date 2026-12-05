/**
 * VYLO Module 6: Security, Login Activity, Trusted Device & Session Service
 * Shared across authController and securityController to avoid circular dependencies.
 */

const jwt = require('jsonwebtoken');
const LoginActivity = require('../models/LoginActivity');
const TrustedDevice = require('../models/TrustedDevice');
const UserSession = require('../models/UserSession');
const { computeDeviceFingerprint } = require('../utils/deviceDetector');

const DEFAULT_JWT_SECRET = 'vylo_development_jwt_secret_secure_key_2026';
const DEFAULT_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days matching JWT_EXPIRES_IN

function getJwtSecret() {
  if (process.env.JWT_SECRET) {
    return process.env.JWT_SECRET;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('FATAL: JWT_SECRET environment variable must be configured in production.');
  }
  return DEFAULT_JWT_SECRET;
}

function computeSessionExpiresAt(fromDate = new Date()) {
  const raw = process.env.JWT_EXPIRES_IN || '7d';
  let ttlMs = DEFAULT_SESSION_TTL_MS;
  const dayMatch = String(raw).match(/^(\d+)d$/i);
  const hourMatch = String(raw).match(/^(\d+)h$/i);
  if (dayMatch) {
    ttlMs = parseInt(dayMatch[1], 10) * 24 * 60 * 60 * 1000;
  } else if (hourMatch) {
    ttlMs = parseInt(hourMatch[1], 10) * 60 * 60 * 1000;
  }
  return new Date(fromDate.getTime() + ttlMs);
}

function generateSessionToken(userId, sessionId) {
  return jwt.sign(
    {
      id: userId.toString(),
      sid: sessionId ? sessionId.toString() : undefined
    },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

function maskIdentifier(str) {
  if (!str) return '';
  const s = String(str).trim();
  if (s.includes('@')) {
    const [name, domain] = s.split('@');
    return `${name.slice(0, 2)}***@${domain}`;
  }
  if (s.length <= 4) return '****';
  return `${s.slice(0, 2)}***${s.slice(-2)}`;
}

async function saveOrUpdateDoc(Model, doc, updateObj) {
  if (!doc) return null;
  Object.assign(doc, updateObj);
  if (typeof doc.save === 'function') {
    await doc.save();
  } else if (Model.findByIdAndUpdate) {
    await Model.findByIdAndUpdate(doc._id, updateObj);
  }
  return doc;
}

async function recordLoginActivity({
  userId = null,
  attemptId,
  identifierMasked = '',
  clientInfo,
  deviceFingerprint = '',
  loginStatus,
  verificationStatus,
  failureReason = '',
  loginAt = new Date()
}) {
  return await LoginActivity.create({
    userId,
    attemptId,
    identifierMasked,
    ipAddress: clientInfo?.ipAddress || '127.0.0.1',
    browserName: clientInfo?.browserName || 'Unknown Browser',
    browserVersion: clientInfo?.browserVersion || '',
    browser: clientInfo?.browser || 'Unknown Browser',
    osName: clientInfo?.osName || 'Unknown OS',
    osVersion: clientInfo?.osVersion || '',
    os: clientInfo?.os || 'Unknown OS',
    deviceType: clientInfo?.deviceType || 'Desktop',
    deviceModel: clientInfo?.deviceModel || '',
    deviceFingerprint,
    userAgent: clientInfo?.userAgent || '',
    location: clientInfo?.location || { city: '', region: '', country: '', label: 'Unavailable' },
    loginStatus,
    verificationStatus,
    failureReason,
    loginAt
  });
}

async function upsertTrustedDevice({ userId, clientInfo, deviceFingerprint, verificationMethod = 'STANDARD_AUTH' }) {
  const now = new Date();
  let existing = null;

  if (TrustedDevice.findOne) {
    existing = await TrustedDevice.findOne({
      userId,
      deviceFingerprint,
      isTrusted: true
    });
  }

  if (existing) {
    return await saveOrUpdateDoc(TrustedDevice, existing, {
      deviceName: clientInfo.deviceName || existing.deviceName,
      deviceType: clientInfo.deviceType || existing.deviceType,
      browserName: clientInfo.browserName,
      browserVersion: clientInfo.browserVersion,
      osName: clientInfo.osName,
      osVersion: clientInfo.osVersion,
      os: clientInfo.os,
      lastIpAddress: clientInfo.ipAddress,
      lastLocation: clientInfo.location?.label || 'Unavailable',
      verificationMethod: verificationMethod === 'CHROME_EMAIL_OTP' ? 'CHROME_EMAIL_OTP' : existing.verificationMethod,
      lastUsedAt: now
    });
  }

  return await TrustedDevice.create({
    userId,
    deviceFingerprint,
    deviceName: clientInfo.deviceName,
    deviceType: clientInfo.deviceType,
    browserName: clientInfo.browserName,
    browserVersion: clientInfo.browserVersion,
    osName: clientInfo.osName,
    osVersion: clientInfo.osVersion,
    os: clientInfo.os,
    lastIpAddress: clientInfo.ipAddress,
    lastLocation: clientInfo.location?.label || 'Unavailable',
    verificationMethod,
    isTrusted: true,
    trustedAt: now,
    lastUsedAt: now,
    revokedAt: null
  });
}

async function createUserSession({
  userId,
  trustedDevice,
  clientInfo,
  deviceFingerprint,
  loginMethod = 'STANDARD'
}) {
  const now = new Date();
  return await UserSession.create({
    userId,
    trustedDeviceId: trustedDevice ? trustedDevice._id : null,
    deviceFingerprint,
    deviceName: clientInfo.deviceName,
    deviceType: clientInfo.deviceType,
    browserName: clientInfo.browserName,
    browserVersion: clientInfo.browserVersion,
    os: clientInfo.os,
    ipAddress: clientInfo.ipAddress,
    location: clientInfo.location?.label || 'Unavailable',
    loginMethod,
    isActive: true,
    revokedAt: null,
    revokedReason: '',
    lastActiveAt: now,
    expiresAt: computeSessionExpiresAt(now)
  });
}

async function completeAuthenticatedLogin({
  user,
  clientInfo,
  loginMethod = 'STANDARD',
  verificationMethod = 'STANDARD_AUTH',
  attemptId,
  existingActivity = null,
  loginAt = new Date()
}) {
  const deviceFingerprint = computeDeviceFingerprint(user._id, clientInfo);

  const trustedDevice = await upsertTrustedDevice({
    userId: user._id,
    clientInfo,
    deviceFingerprint,
    verificationMethod
  });

  const session = await createUserSession({
    userId: user._id,
    trustedDevice,
    clientInfo,
    deviceFingerprint,
    loginMethod
  });

  const token = generateSessionToken(user._id, session._id);

  let activity = existingActivity;
  const finalVerificationStatus = verificationMethod === 'CHROME_EMAIL_OTP' ? 'VERIFIED' : 'NOT_REQUIRED';

  if (activity) {
    await saveOrUpdateDoc(LoginActivity, activity, {
      loginStatus: 'SUCCESS',
      verificationStatus: finalVerificationStatus,
      failureReason: '',
      loginAt
    });
  } else {
    activity = await recordLoginActivity({
      userId: user._id,
      attemptId,
      identifierMasked: maskIdentifier(user.email),
      clientInfo,
      deviceFingerprint,
      loginStatus: 'SUCCESS',
      verificationStatus: finalVerificationStatus,
      loginAt
    });
  }

  return {
    token,
    session,
    trustedDevice,
    activity,
    deviceFingerprint
  };
}

function sanitizeClientDeviceSummary(clientInfo, deviceFingerprint) {
  return {
    ipAddress: clientInfo.ipAddress,
    browserName: clientInfo.browserName,
    browserVersion: clientInfo.browserVersion,
    browser: clientInfo.browser,
    osName: clientInfo.osName,
    osVersion: clientInfo.osVersion,
    os: clientInfo.os,
    deviceType: clientInfo.deviceType,
    deviceName: clientInfo.deviceName,
    location: clientInfo.location,
    isChrome: clientInfo.isChrome,
    deviceFingerprint: deviceFingerprint || undefined
  };
}

module.exports = {
  getJwtSecret,
  computeSessionExpiresAt,
  generateSessionToken,
  maskIdentifier,
  saveOrUpdateDoc,
  recordLoginActivity,
  upsertTrustedDevice,
  createUserSession,
  completeAuthenticatedLogin,
  sanitizeClientDeviceSummary
};
