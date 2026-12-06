/**
 * VYLO Module 6: Login Activity, Chrome OTP, Trusted Devices & Session Controller
 */

const crypto = require('crypto');
const mongoose = require('mongoose');
const User = require('../models/User');
const LoginActivity = require('../models/LoginActivity');
const LoginOTP = require('../models/LoginOTP');
const TrustedDevice = require('../models/TrustedDevice');
const UserSession = require('../models/UserSession');
const { extractClientInfo, computeDeviceFingerprint } = require('../utils/deviceDetector');
const { checkMobileLoginWindow, resolveRequestCheckDate } = require('../utils/timeWindow');
const { generateSecureOTP, hashOTP } = require('../utils/cryptoUtils');
const { sendLoginOTP, maskDestination } = require('../services/deliveryService');
const {
  saveOrUpdateDoc,
  recordLoginActivity,
  completeAuthenticatedLogin,
  sanitizeClientDeviceSummary,
  maskIdentifier
} = require('../services/securityService');

const OTP_EXPIRY_MINUTES = parseInt(process.env.OTP_EXPIRY_MINUTES || '10', 10);
const OTP_RESEND_COOLDOWN_SECONDS = parseInt(process.env.OTP_RESEND_COOLDOWN_SECONDS || '60', 10);
const MAX_OTP_ATTEMPTS = parseInt(process.env.MAX_OTP_ATTEMPTS || '3', 10);

function formatPublicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    mobile: user.mobile,
    avatar: user.avatar,
    preferredLanguage: user.preferredLanguage || 'en',
    mustChangePassword: user.mustChangePassword
  };
}

/**
 * 1. Request / Resend Chrome Login Verification OTP
 * Bound strictly to a pending Chrome login attempt (attemptId) and server-parsed device profile,
 * or authenticated credentials passed from a Chrome browser.
 * @route POST /api/security/chrome-otp/request (and /api/auth/chrome-otp/request)
 */
exports.requestChromeLoginOTP = async (req, res) => {
  try {
    const clientInfo = extractClientInfo(req);
    const attemptId = req.body?.attemptId ? String(req.body.attemptId).trim() : '';
    const checkDate = resolveRequestCheckDate(req);

    // Enforce Mobile Time Restriction on server before OTP dispatch
    if (clientInfo.deviceType === 'Mobile') {
      const mobileWindow = checkMobileLoginWindow(checkDate);
      if (!mobileWindow.isAllowed) {
        if (attemptId && LoginActivity.findOne) {
          const existingActivity = await LoginActivity.findOne({ attemptId });
          if (existingActivity && existingActivity.userId) {
            await recordLoginActivity({
              userId: existingActivity.userId,
              attemptId: `${attemptId}_mobile_otp_req`,
              identifierMasked: existingActivity.identifierMasked || '',
              clientInfo,
              loginStatus: 'BLOCKED',
              verificationStatus: 'BLOCKED_TIME_WINDOW',
              failureReason: mobileWindow.message
            });
          }
        }
        return res.status(403).json({
          success: false,
          code: 'MOBILE_TIME_RESTRICTED',
          message: mobileWindow.message,
          timezone: mobileWindow.timezone,
          currentISTTime: mobileWindow.currentISTTime,
          permittedWindow: mobileWindow.permittedWindow
        });
      }
    }

    if (!clientInfo.isChrome) {
      return res.status(400).json({
        success: false,
        code: 'CHROME_BROWSER_REQUIRED',
        message: 'Chrome login OTP verification applies only to Google Chrome browser requests.'
      });
    }

    let user = null;
    let resolvedAttemptId = attemptId;
    let activity = null;

    if (attemptId) {
      if (LoginActivity.findOne) {
        activity = await LoginActivity.findOne({ attemptId });
      }
      if (!activity) {
        return res.status(404).json({
          success: false,
          code: 'LOGIN_ATTEMPT_NOT_FOUND',
          message: 'Pending Chrome login attempt not found. Please sign in again.'
        });
      }
      if (activity.loginStatus === 'SUCCESS') {
        return res.status(400).json({
          success: false,
          code: 'ATTEMPT_ALREADY_VERIFIED',
          message: 'This login attempt has already been verified.'
        });
      }
      if (!activity.userId) {
        return res.status(400).json({
          success: false,
          code: 'INVALID_LOGIN_ATTEMPT',
          message: 'Invalid login attempt.'
        });
      }

      const expectedFingerprint = computeDeviceFingerprint(activity.userId, clientInfo);
      if (activity.deviceFingerprint && activity.deviceFingerprint !== expectedFingerprint) {
        return res.status(403).json({
          success: false,
          code: 'OTP_DEVICE_MISMATCH',
          message: 'Browser or device mismatch for this login attempt.'
        });
      }

      user = await User.findById(activity.userId);
      if (!user) {
        return res.status(404).json({ success: false, message: 'User account not found.' });
      }
    } else {
      // Direct credentialed Chrome OTP initiation fallback
      const identifier = req.body?.identifier || req.body?.email || req.body?.mobile;
      const password = req.body?.password;
      if (!identifier || !password) {
        return res.status(400).json({
          success: false,
          code: 'ATTEMPT_ID_REQUIRED',
          message: 'Login attempt ID (or credentials) is required to request a Chrome OTP.'
        });
      }

      const clean = String(identifier).trim().toLowerCase();
      user = await User.findOne({
        $or: [{ email: clean }, { mobile: String(identifier).trim() }]
      }).select('+password');

      if (!user || !(await user.comparePassword(password))) {
        return res.status(401).json({
          success: false,
          message: 'Invalid credentials.'
        });
      }

      resolvedAttemptId = crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex');
      const fp = computeDeviceFingerprint(user._id, clientInfo);
      activity = await recordLoginActivity({
        userId: user._id,
        attemptId: resolvedAttemptId,
        identifierMasked: maskIdentifier(user.email),
        clientInfo,
        deviceFingerprint: fp,
        loginStatus: 'BLOCKED',
        verificationStatus: 'OTP_PENDING',
        loginAt: new Date()
      });
    }

    if (!user.email) {
      return res.status(400).json({
        success: false,
        message: 'A registered email address is required for Chrome login verification.'
      });
    }

    const now = new Date();
    const deviceFingerprint = computeDeviceFingerprint(user._id, clientInfo);

    // Enforce 60-second resend cooldown for this attempt (checks even locked OTPs to prevent cooldown bypass)
    if (LoginOTP.findOne) {
      const q = LoginOTP.findOne({
        userId: user._id,
        attemptId: resolvedAttemptId,
        resendCooldownUntil: { $gt: now }
      });
      if (q && q.sort) q.sort({ createdAt: -1 });
      const recentOTP = await q;

      if (recentOTP && new Date(recentOTP.resendCooldownUntil) > now) {
        const remainingSeconds = Math.max(
          1,
          Math.ceil((new Date(recentOTP.resendCooldownUntil).getTime() - now.getTime()) / 1000)
        );
        return res.status(429).json({
          success: false,
          code: 'OTP_COOLDOWN_ACTIVE',
          message: `Please wait ${remainingSeconds} second(s) before requesting a new Chrome verification OTP.`,
          remainingSeconds
        });
      }
    }

    // Invalidate prior unused OTPs for this attempt
    if (LoginOTP.updateMany) {
      await LoginOTP.updateMany(
        {
          userId: user._id,
          attemptId: resolvedAttemptId,
          isUsed: false
        },
        { isUsed: true }
      );
    }

    const rawOTP = generateSecureOTP(6);
    const otpHash = hashOTP(rawOTP);
    const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000);
    const resendCooldownUntil = new Date(now.getTime() + OTP_RESEND_COOLDOWN_SECONDS * 1000);

    await LoginOTP.create({
      userId: user._id,
      attemptId: resolvedAttemptId,
      loginActivityId: activity ? activity._id : null,
      action: 'CHROME_LOGIN_OTP',
      email: user.email.toLowerCase(),
      deviceFingerprint,
      ipAddress: clientInfo.ipAddress,
      otpHash,
      expiresAt,
      resendCooldownUntil,
      attemptCount: 0,
      maxAttempts: MAX_OTP_ATTEMPTS,
      isUsed: false,
      isLocked: false,
      isVerified: false
    });

    if (activity) {
      await saveOrUpdateDoc(LoginActivity, activity, {
        loginStatus: 'BLOCKED',
        verificationStatus: 'OTP_PENDING',
        failureReason: ''
      });
    }

    const delivery = await sendLoginOTP({
      destination: user.email,
      otp: rawOTP,
      deviceName: clientInfo.deviceName,
      ipAddress: clientInfo.ipAddress,
      location: clientInfo.location?.label
    });

    if (delivery?.attemptedRealDelivery && !delivery.delivered) {
      return res.status(502).json({
        success: false,
        code: 'EMAIL_DELIVERY_FAILED',
        message: 'Failed to deliver Chrome verification OTP email. Please check email provider configuration and try again.'
      });
    }

    return res.status(200).json({
      success: true,
      requiresOTP: true,
      otpRequired: true,
      code: 'CHROME_OTP_SENT',
      attemptId: resolvedAttemptId,
      destination: maskDestination(user.email),
      emailDelivered: Boolean(delivery?.delivered),
      deliveryMode: delivery?.provider || 'dev_inbox_only',
      expiresAt,
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      deviceInfo: sanitizeClientDeviceSummary(clientInfo),
      message: 'Verification OTP sent to your registered email address.'
    });
  } catch (error) {
    console.error('Error requesting Chrome login OTP:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to dispatch Chrome login OTP.'
    });
  }
};

/**
 * 2. Verify Chrome Login 6-digit OTP and Issue Authenticated Session
 * @route POST /api/security/chrome-otp/verify (and /api/auth/chrome-otp/verify)
 */
exports.verifyChromeLoginOTP = async (req, res) => {
  try {
    const attemptId = req.body?.attemptId ? String(req.body.attemptId).trim() : '';
    const rawOtp = req.body?.otp !== undefined ? String(req.body.otp).trim() : '';

    if (!attemptId) {
      return res.status(400).json({
        success: false,
        code: 'ATTEMPT_ID_REQUIRED',
        message: 'Login attempt ID is required.'
      });
    }

    if (!rawOtp || !/^\d{6}$/.test(rawOtp)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_OTP_FORMAT',
        message: 'A valid 6-digit numeric verification code is required.'
      });
    }

    const clientInfo = extractClientInfo(req);
    const checkDate = resolveRequestCheckDate(req);

    // Check if this attempt was already verified (prevent replay)
    if (LoginOTP.findOne) {
      const alreadyVerified = await LoginOTP.findOne({
        attemptId,
        isVerified: true
      });
      if (alreadyVerified) {
        return res.status(400).json({
          success: false,
          code: 'OTP_ALREADY_USED',
          message: 'This verification OTP has already been used. Please start a new login attempt.'
        });
      }
    }

    let otpRecord = null;
    if (LoginOTP.findOne) {
      const q = LoginOTP.findOne({
        attemptId,
        action: 'CHROME_LOGIN_OTP',
        isUsed: false
      });
      if (q && q.sort) q.sort({ createdAt: -1 });
      otpRecord = await q;
    }

    if (!otpRecord) {
      return res.status(400).json({
        success: false,
        code: 'NO_ACTIVE_OTP',
        message: 'No active Chrome verification OTP found for this login attempt.'
      });
    }

    // Optional identifier mismatch guard
    if (req.body?.identifier) {
      const targetUser = await User.findById(otpRecord.userId);
      const iden = String(req.body.identifier).trim().toLowerCase();
      if (targetUser && targetUser.email !== iden && targetUser.mobile !== String(req.body.identifier).trim()) {
        return res.status(403).json({
          success: false,
          code: 'USER_ATTEMPT_MISMATCH',
          message: 'Verification attempt does not match the specified account.'
        });
      }
    }

    // Strict binding to User + Chrome Device Fingerprint
    const expectedFingerprint = computeDeviceFingerprint(otpRecord.userId, clientInfo);
    if (otpRecord.deviceFingerprint !== expectedFingerprint) {
      return res.status(403).json({
        success: false,
        code: 'OTP_DEVICE_MISMATCH',
        message: 'Device or browser mismatch detected. Verification denied.'
      });
    }

    // Re-check Mobile 10 AM - 1 PM IST window at OTP completion time
    if (clientInfo.deviceType === 'Mobile') {
      const mobileWindow = checkMobileLoginWindow(checkDate);
      if (!mobileWindow.isAllowed) {
        const activity = otpRecord.loginActivityId
          ? await LoginActivity.findById(otpRecord.loginActivityId)
          : await LoginActivity.findOne({ attemptId });
        if (activity) {
          await saveOrUpdateDoc(LoginActivity, activity, {
            loginStatus: 'BLOCKED',
            verificationStatus: 'BLOCKED_TIME_WINDOW',
            failureReason: mobileWindow.message
          });
        }
        return res.status(403).json({
          success: false,
          code: 'MOBILE_TIME_RESTRICTED',
          message: mobileWindow.message,
          timezone: mobileWindow.timezone,
          currentISTTime: mobileWindow.currentISTTime,
          permittedWindow: mobileWindow.permittedWindow
        });
      }
    }

    const activity = otpRecord.loginActivityId
      ? await LoginActivity.findById(otpRecord.loginActivityId)
      : await LoginActivity.findOne({ attemptId });

    if (otpRecord.isLocked || otpRecord.attemptCount >= otpRecord.maxAttempts) {
      return res.status(403).json({
        success: false,
        code: 'OTP_LOCKED',
        message: 'Verification code is locked due to too many failed attempts. Please request a new OTP.'
      });
    }

    const now = new Date();
    if (now > new Date(otpRecord.expiresAt)) {
      await saveOrUpdateDoc(LoginOTP, otpRecord, { isUsed: true });
      if (activity) {
        await saveOrUpdateDoc(LoginActivity, activity, {
          loginStatus: 'FAILED',
          verificationStatus: 'EXPIRED',
          failureReason: 'Chrome login OTP expired after 10 minutes'
        });
      }
      return res.status(400).json({
        success: false,
        code: 'OTP_EXPIRED',
        message: 'Verification code has expired. Please request a new OTP.'
      });
    }

    const candidateHash = hashOTP(rawOtp);
    if (candidateHash !== otpRecord.otpHash) {
      const nextAttempts = (otpRecord.attemptCount || 0) + 1;
      const shouldLock = nextAttempts >= otpRecord.maxAttempts;

      await saveOrUpdateDoc(LoginOTP, otpRecord, {
        attemptCount: nextAttempts,
        isLocked: shouldLock
      });

      const remainingAttempts = Math.max(0, otpRecord.maxAttempts - nextAttempts);

      if (activity) {
        await saveOrUpdateDoc(LoginActivity, activity, {
          loginStatus: shouldLock ? 'BLOCKED' : 'FAILED',
          verificationStatus: shouldLock ? 'LOCKED' : 'OTP_FAILED',
          failureReason: shouldLock ? 'Max OTP verification attempts exceeded' : 'Invalid OTP entered'
        });
      }

      if (shouldLock) {
        return res.status(403).json({
          success: false,
          code: 'OTP_LOCKED',
          message: 'Maximum OTP verification attempts (3) exceeded. This verification code is now locked.',
          remainingAttempts: 0
        });
      }

      return res.status(400).json({
        success: false,
        code: 'INVALID_OTP',
        message: `Invalid verification code. ${remainingAttempts} attempt(s) remaining.`,
        remainingAttempts
      });
    }

    // Valid OTP! Enforce strict single-use consumption BEFORE issuing session
    await saveOrUpdateDoc(LoginOTP, otpRecord, {
      isUsed: true,
      isVerified: true,
      verifiedAt: now
    });

    const user = await User.findById(otpRecord.userId);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User account not found.'
      });
    }

    const { token, session, trustedDevice } = await completeAuthenticatedLogin({
      user,
      clientInfo,
      loginMethod: 'CHROME_OTP',
      verificationMethod: 'CHROME_EMAIL_OTP',
      attemptId,
      existingActivity: activity,
      loginAt: now
    });

    return res.status(200).json({
      success: true,
      token,
      mustChangePassword: user.mustChangePassword,
      message: 'Chrome login verified successfully.',
      user: formatPublicUser(user),
      session: {
        id: session._id,
        deviceName: session.deviceName,
        deviceType: session.deviceType,
        browserName: session.browserName,
        browserVersion: session.browserVersion,
        os: session.os,
        loginMethod: session.loginMethod,
        expiresAt: session.expiresAt
      },
      trustedDevice: {
        id: trustedDevice._id,
        deviceName: trustedDevice.deviceName,
        deviceType: trustedDevice.deviceType,
        isTrusted: trustedDevice.isTrusted,
        lastUsedAt: trustedDevice.lastUsedAt
      }
    });
  } catch (error) {
    console.error('Error verifying Chrome login OTP:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to verify Chrome login OTP.'
    });
  }
};

/**
 * 3. Get Authenticated User's Login Activity History
 * Strictly scoped to req.user._id. Never exposes other users' records or OTPs/passwords.
 * @route GET /api/security/login-activity
 */
exports.getLoginActivity = async (req, res) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit || '50', 10), 1), 100);
    const statusFilter = req.query.status ? String(req.query.status).toUpperCase() : null;

    const query = { userId: req.user._id };
    if (statusFilter && ['SUCCESS', 'FAILED', 'BLOCKED'].includes(statusFilter)) {
      query.loginStatus = statusFilter;
    }

    let records = [];
    if (LoginActivity.find) {
      const q = LoginActivity.find(query);
      if (q.sort) q.sort({ loginAt: -1, createdAt: -1 });
      if (q.limit) q.limit(limit);
      records = await q;
    }

    const sanitized = records.map((item) => ({
      id: item._id,
      attemptId: item.attemptId,
      ipAddress: item.ipAddress,
      browserName: item.browserName,
      browserVersion: item.browserVersion,
      browser: item.browser,
      osName: item.osName,
      osVersion: item.osVersion,
      os: item.os,
      deviceType: item.deviceType,
      deviceModel: item.deviceModel || '',
      location: item.location,
      loginStatus: item.loginStatus,
      verificationStatus: item.verificationStatus,
      failureReason: item.failureReason || '',
      loginAt: item.loginAt || item.createdAt
    }));

    return res.status(200).json({
      success: true,
      count: sanitized.length,
      activities: sanitized
    });
  } catch (error) {
    console.error('Error fetching login activity:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to load login activity history.'
    });
  }
};

/**
 * 4. Get Current Request Device, Browser, OS, Location & Trust Metadata
 * @route GET /api/security/devices/current
 */
exports.getCurrentDeviceInfo = async (req, res) => {
  try {
    const clientInfo = extractClientInfo(req);
    const deviceFingerprint = computeDeviceFingerprint(req.user._id, clientInfo);
    const mobileWindow = checkMobileLoginWindow(resolveRequestCheckDate(req));

    let trustedDevice = null;
    if (TrustedDevice.findOne) {
      trustedDevice = await TrustedDevice.findOne({
        userId: req.user._id,
        deviceFingerprint,
        isTrusted: true
      });
    }

    return res.status(200).json({
      success: true,
      device: {
        ...sanitizeClientDeviceSummary(clientInfo),
        fingerprintId: deviceFingerprint.slice(0, 12),
        isTrusted: Boolean(trustedDevice),
        trustedDeviceId: trustedDevice ? trustedDevice._id : null,
        trustedAt: trustedDevice ? trustedDevice.trustedAt : null,
        lastUsedAt: trustedDevice ? trustedDevice.lastUsedAt : null
      },
      currentSessionId: req.session ? req.session._id : null,
      mobileLoginPolicy: {
        restrictedToWindow: true,
        permittedWindow: mobileWindow.permittedWindow,
        timezone: mobileWindow.timezone,
        isWithinWindowNow: mobileWindow.isAllowed
      }
    });
  } catch (error) {
    console.error('Error inspecting current device info:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to inspect current device information.'
    });
  }
};

/**
 * 5. List Trusted Devices for Authenticated User
 * @route GET /api/security/devices/trusted
 */
exports.getTrustedDevices = async (req, res) => {
  try {
    const includeRevoked = req.query.includeRevoked === 'true';
    const clientInfo = extractClientInfo(req);
    const currentFingerprint = computeDeviceFingerprint(req.user._id, clientInfo);

    const query = { userId: req.user._id };
    if (!includeRevoked) {
      query.isTrusted = true;
    }

    let devices = [];
    if (TrustedDevice.find) {
      const q = TrustedDevice.find(query);
      if (q.sort) q.sort({ lastUsedAt: -1, createdAt: -1 });
      devices = await q;
    }

    const sanitized = devices.map((d) => ({
      id: d._id,
      fingerprintId: d.deviceFingerprint ? d.deviceFingerprint.slice(0, 12) : '',
      deviceName: d.deviceName,
      deviceType: d.deviceType,
      browserName: d.browserName,
      browserVersion: d.browserVersion,
      osName: d.osName,
      osVersion: d.osVersion,
      os: d.os,
      lastIpAddress: d.lastIpAddress,
      lastLocation: d.lastLocation,
      verificationMethod: d.verificationMethod,
      isTrusted: d.isTrusted,
      isCurrentDevice: d.deviceFingerprint === currentFingerprint,
      trustedAt: d.trustedAt,
      lastUsedAt: d.lastUsedAt,
      revokedAt: d.revokedAt
    }));

    return res.status(200).json({
      success: true,
      count: sanitized.length,
      devices: sanitized
    });
  } catch (error) {
    console.error('Error listing trusted devices:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to load trusted devices.'
    });
  }
};

/**
 * 6. Revoke Trusted Device (User-Owned Only) & Invalidate Associated Sessions
 * @route DELETE /api/security/devices/trusted/:deviceId
 * @route POST /api/security/devices/trusted/:deviceId/revoke
 */
exports.revokeTrustedDevice = async (req, res) => {
  try {
    const { deviceId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(deviceId)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_DEVICE_ID',
        message: 'Invalid trusted device identifier.'
      });
    }
    const device = await TrustedDevice.findById(deviceId);

    if (!device) {
      return res.status(404).json({
        success: false,
        code: 'DEVICE_NOT_FOUND',
        message: 'Trusted device not found.'
      });
    }

    // Strict IDOR protection
    if (device.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        code: 'UNAUTHORIZED_DEVICE_ACCESS',
        message: 'You are not authorized to revoke another user\'s trusted device.'
      });
    }

    const now = new Date();
    if (!device.isTrusted) {
      return res.status(200).json({
        success: true,
        alreadyRevoked: true,
        message: 'Trusted device was already revoked.',
        deviceId: device._id
      });
    }

    await saveOrUpdateDoc(TrustedDevice, device, {
      isTrusted: false,
      revokedAt: now
    });

    // Server-side invalidate any active sessions tied to this trusted device or fingerprint
    if (UserSession.updateMany) {
      await UserSession.updateMany(
        {
          userId: req.user._id,
          isActive: true,
          $or: [{ trustedDeviceId: device._id }, { deviceFingerprint: device.deviceFingerprint }]
        },
        {
          isActive: false,
          revokedAt: now,
          revokedReason: 'TRUSTED_DEVICE_REVOKED'
        }
      );
    }

    return res.status(200).json({
      success: true,
      message: 'Trusted device revoked and associated active sessions invalidated.',
      deviceId: device._id,
      revokedAt: now
    });
  } catch (error) {
    console.error('Error revoking trusted device:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to revoke trusted device.'
    });
  }
};

/**
 * 7. List Active Sessions for Authenticated User
 * @route GET /api/security/sessions
 */
exports.getActiveSessions = async (req, res) => {
  try {
    const now = new Date();
    let sessions = [];
    if (UserSession.find) {
      const q = UserSession.find({
        userId: req.user._id,
        isActive: true
      });
      if (q.sort) q.sort({ lastActiveAt: -1, createdAt: -1 });
      sessions = await q;
    }

    const active = sessions.filter((s) => !s.revokedAt && new Date(s.expiresAt) > now);
    const currentSid = req.session ? req.session._id.toString() : null;

    const sanitized = active.map((s) => ({
      id: s._id,
      deviceName: s.deviceName,
      deviceType: s.deviceType,
      browserName: s.browserName,
      browserVersion: s.browserVersion,
      os: s.os,
      ipAddress: s.ipAddress,
      location: s.location,
      loginMethod: s.loginMethod,
      isCurrent: currentSid ? s._id.toString() === currentSid : false,
      lastActiveAt: s.lastActiveAt,
      createdAt: s.createdAt,
      expiresAt: s.expiresAt
    }));

    return res.status(200).json({
      success: true,
      count: sanitized.length,
      sessions: sanitized
    });
  } catch (error) {
    console.error('Error listing active sessions:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to load active sessions.'
    });
  }
};

/**
 * 8. Revoke Individual Session Server-Side (User-Owned Only)
 * @route DELETE /api/security/sessions/:sessionId
 * @route POST /api/security/sessions/:sessionId/revoke
 */
exports.revokeSession = async (req, res) => {
  try {
    const { sessionId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(sessionId)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_SESSION_ID',
        message: 'Invalid session identifier.'
      });
    }
    const session = await UserSession.findById(sessionId);

    if (!session) {
      return res.status(404).json({
        success: false,
        code: 'SESSION_NOT_FOUND',
        message: 'Session not found.'
      });
    }

    // Strict IDOR protection
    if (session.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        code: 'UNAUTHORIZED_SESSION_ACCESS',
        message: 'You are not authorized to revoke another user\'s session.'
      });
    }

    const now = new Date();
    if (!session.isActive) {
      return res.status(200).json({
        success: true,
        alreadyRevoked: true,
        message: 'Session was already revoked.',
        sessionId: session._id
      });
    }

    await saveOrUpdateDoc(UserSession, session, {
      isActive: false,
      revokedAt: now,
      revokedReason: 'USER_REVOKED'
    });

    return res.status(200).json({
      success: true,
      message: 'Session revoked successfully.',
      sessionId: session._id,
      revokedAt: now
    });
  } catch (error) {
    console.error('Error revoking session:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to revoke session.'
    });
  }
};

/**
 * 9. Logout From All Devices (Invalidate All Active Sessions Server-Side)
 * @route POST /api/security/sessions/logout-all
 */
exports.logoutAllDevices = async (req, res) => {
  try {
    const now = new Date();
    let revokedCount = 0;

    if (UserSession.updateMany) {
      const result = await UserSession.updateMany(
        {
          userId: req.user._id,
          isActive: true
        },
        {
          isActive: false,
          revokedAt: now,
          revokedReason: 'LOGOUT_ALL_DEVICES'
        }
      );
      revokedCount = result?.modifiedCount ?? 0;
    }

    // Also advance tokensValidAfter so any stateless/legacy tokens issued before now are rejected
    if (typeof req.user.save === 'function') {
      req.user.tokensValidAfter = now;
      await req.user.save();
    } else if (User.findByIdAndUpdate) {
      await User.findByIdAndUpdate(req.user._id, { tokensValidAfter: now });
    }

    return res.status(200).json({
      success: true,
      message: 'Logged out from all devices successfully. All active sessions have been revoked.',
      revokedSessions: revokedCount,
      revokedAt: now
    });
  } catch (error) {
    console.error('Error logging out all devices:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to logout from all devices.'
    });
  }
};
