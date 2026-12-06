const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const LoginOTP = require('../models/LoginOTP');
const UserSession = require('../models/UserSession');
const PasswordResetHistory = require('../models/PasswordResetHistory');
const { extractClientInfo, computeDeviceFingerprint } = require('../utils/deviceDetector');
const { checkMobileLoginWindow, resolveRequestCheckDate } = require('../utils/timeWindow');
const { generateSecureOTP, hashOTP } = require('../utils/cryptoUtils');
const { sendLoginOTP, maskDestination } = require('../services/deliveryService');
const {
  recordLoginActivity,
  completeAuthenticatedLogin,
  sanitizeClientDeviceSummary,
  maskIdentifier,
  saveOrUpdateDoc
} = require('../services/securityService');

const OTP_EXPIRY_MINUTES = parseInt(process.env.OTP_EXPIRY_MINUTES || '10', 10);
const OTP_RESEND_COOLDOWN_SECONDS = parseInt(process.env.OTP_RESEND_COOLDOWN_SECONDS || '60', 10);
const MAX_OTP_ATTEMPTS = parseInt(process.env.MAX_OTP_ATTEMPTS || '3', 10);

function newAttemptId() {
  return crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex');
}

// @desc    Register a new user
// @route   POST /api/auth/register
exports.register = async (req, res) => {
  try {
    const { name, email, mobile, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Name, email and password are required.'
      });
    }

    const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,})+$/;
    if (!emailRegex.test(String(email).trim())) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.'
      });
    }

    if (String(password).length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters.'
      });
    }

    if (mobile && !/^\+?[1-9]\d{7,14}$/.test(String(mobile).trim())) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid E.164 mobile number.'
      });
    }

    const existingEmail = await User.findOne({ email: email.toLowerCase() });
    if (existingEmail) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists.'
      });
    }

    if (mobile) {
      const existingMobile = await User.findOne({ mobile });
      if (existingMobile) {
        return res.status(409).json({
          success: false,
          message: 'An account with this mobile number already exists.'
        });
      }
    }

    const user = await User.create({
      name,
      email: email.toLowerCase(),
      mobile,
      password
    });

    const clientInfo = extractClientInfo(req);
    const { token, session } = await completeAuthenticatedLogin({
      user,
      clientInfo,
      loginMethod: 'REGISTRATION',
      verificationMethod: 'STANDARD_AUTH',
      attemptId: newAttemptId()
    });

    return res.status(201).json({
      success: true,
      token,
      sessionId: session._id,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        mobile: user.mobile,
        avatar: user.avatar,
        preferredLanguage: user.preferredLanguage || 'en',
        mustChangePassword: user.mustChangePassword
      }
    });
  } catch (error) {
    console.error('Register error:', error);
    return res.status(error.name === 'ValidationError' ? 400 : 500).json({
      success: false,
      message: error.name === 'ValidationError' ? 'Invalid registration input provided.' : 'Registration failed.'
    });
  }
};

// @desc    Login user (email or mobile)
// @route   POST /api/auth/login
exports.login = async (req, res) => {
  try {
    const identifier = req.body && (req.body.identifier || req.body.email || req.body.mobile);
    const password = req.body && req.body.password;

    if (!identifier || !password) {
      return res.status(400).json({
        success: false,
        message: 'Identifier (email/mobile) and password are required.'
      });
    }

    const cleanIdentifier = identifier.trim();
    let query;

    if (cleanIdentifier.includes('@') && cleanIdentifier.includes('.')) {
      const lower = cleanIdentifier.toLowerCase();
      query = { email: lower };
    } else if (/^\+?[0-9\s-]{7,15}$/.test(cleanIdentifier)) {
      query = { mobile: cleanIdentifier };
    } else {
      const lower = cleanIdentifier.toLowerCase();
      const withAt = lower.startsWith('@') ? lower : `@${lower}`;
      const withoutAt = lower.startsWith('@') ? lower.slice(1) : lower;
      query = {
        $or: [
          { email: lower },
          { channelName: withAt },
          { channelName: withoutAt },
          { mobile: cleanIdentifier }
        ]
      };
    }

    const clientInfo = extractClientInfo(req);
    const checkDate = resolveRequestCheckDate(req);
    const attemptId = newAttemptId();

    const user = await User.findOne(query).select('+password');
    if (!user) {
      await recordLoginActivity({
        userId: null,
        attemptId,
        identifierMasked: maskIdentifier(cleanIdentifier),
        clientInfo,
        deviceFingerprint: '',
        loginStatus: 'FAILED',
        verificationStatus: 'INVALID_CREDENTIALS',
        failureReason: 'Account not found'
      });
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials.'
      });
    }

    const deviceFingerprint = computeDeviceFingerprint(user._id, clientInfo);

    if (!user.password && user.authProvider === 'google') {
      await recordLoginActivity({
        userId: user._id,
        attemptId,
        identifierMasked: maskIdentifier(user.email),
        clientInfo,
        deviceFingerprint,
        loginStatus: 'FAILED',
        verificationStatus: 'INVALID_CREDENTIALS',
        failureReason: 'Password login attempted on Google-only account'
      });
      return res.status(401).json({
        success: false,
        code: 'GOOGLE_ACCOUNT_PASSWORD_NOT_SET',
        message: 'This account uses Google Sign-In. Please click Continue with Google or reset your password.'
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      await recordLoginActivity({
        userId: user._id,
        attemptId,
        identifierMasked: maskIdentifier(user.email),
        clientInfo,
        deviceFingerprint,
        loginStatus: 'FAILED',
        verificationStatus: 'INVALID_CREDENTIALS',
        failureReason: 'Incorrect password'
      });
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials.'
      });
    }

    // Module 6 Security Rule 3: Mobile logins strictly restricted to 10:00 AM - 1:00 PM IST (Asia/Kolkata)
    if (clientInfo.deviceType === 'Mobile') {
      const mobileWindow = checkMobileLoginWindow(checkDate);
      if (!mobileWindow.isAllowed) {
        await recordLoginActivity({
          userId: user._id,
          attemptId,
          identifierMasked: maskIdentifier(user.email),
          clientInfo,
          deviceFingerprint,
          loginStatus: 'BLOCKED',
          verificationStatus: 'BLOCKED_TIME_WINDOW',
          failureReason: mobileWindow.message
        });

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

    // Module 6 Security Rule 2: Chrome browser logins require email OTP verification before session issuance
    if (clientInfo.isChrome) {
      if (!user.email) {
        return res.status(400).json({
          success: false,
          message: 'A registered email address is required for Chrome verification.'
        });
      }

      const now = new Date();
      const activity = await recordLoginActivity({
        userId: user._id,
        attemptId,
        identifierMasked: maskIdentifier(user.email),
        clientInfo,
        deviceFingerprint,
        loginStatus: 'BLOCKED',
        verificationStatus: 'OTP_PENDING',
        loginAt: now
      });

      const rawOTP = generateSecureOTP(6);
      const otpHash = hashOTP(rawOTP);
      const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000);
      const resendCooldownUntil = new Date(now.getTime() + OTP_RESEND_COOLDOWN_SECONDS * 1000);

      await LoginOTP.create({
        userId: user._id,
        attemptId,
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
          message: 'We could not send your Chrome verification OTP email right now. Please try again shortly.'
        });
      }

      return res.status(200).json({
        success: true,
        requiresOTP: true,
        otpRequired: true,
        code: 'CHROME_OTP_REQUIRED',
        attemptId,
        destination: maskDestination(user.email),
        emailDelivered: Boolean(delivery?.delivered),
        deliveryMode: delivery?.provider || 'dev_inbox_only',
        expiresAt,
        cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
        deviceInfo: sanitizeClientDeviceSummary(clientInfo),
        message: delivery?.delivered
          ? 'Google Chrome login detected. Please verify the 6-digit OTP emailed to your registered address.'
          : 'Google Chrome login detected. Please verify the 6-digit OTP sent to your registered email.'
      });
    }

    // Standard authenticated login (Non-Chrome Desktop, Tablet, or Mobile within IST window)
    const { token, session, trustedDevice } = await completeAuthenticatedLogin({
      user,
      clientInfo,
      loginMethod: 'STANDARD',
      verificationMethod: 'STANDARD_AUTH',
      attemptId
    });

    return res.status(200).json({
      success: true,
      token,
      mustChangePassword: user.mustChangePassword,
      message: user.mustChangePassword
        ? 'Login successful. Password change required before proceeding.'
        : 'Login successful.',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        mobile: user.mobile,
        avatar: user.avatar,
        preferredLanguage: user.preferredLanguage || 'en',
        mustChangePassword: user.mustChangePassword
      },
      session: {
        id: session._id,
        deviceName: session.deviceName,
        deviceType: session.deviceType,
        expiresAt: session.expiresAt
      },
      trustedDevice: {
        id: trustedDevice._id,
        deviceName: trustedDevice.deviceName,
        isTrusted: trustedDevice.isTrusted
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Login failed.',
      error: error.message
    });
  }
};

// @desc    Logout current session server-side
// @route   POST /api/auth/logout
exports.logout = async (req, res) => {
  try {
    const now = new Date();
    if (req.session) {
      await saveOrUpdateDoc(UserSession, req.session, {
        isActive: false,
        revokedAt: now,
        revokedReason: 'USER_LOGOUT'
      });
    }
    return res.status(200).json({
      success: true,
      message: 'Logged out successfully.'
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Logout failed.'
    });
  }
};

// @desc    Get current user profile
// @route   GET /api/auth/me
exports.getMe = async (req, res) => {
  return res.status(200).json({
    success: true,
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      mobile: req.user.mobile,
      avatar: req.user.avatar,
      channelName: req.user.channelName,
      preferredLanguage: req.user.preferredLanguage || 'en',
      mustChangePassword: req.user.mustChangePassword
    }
  });
};

// @desc    Change password (used for voluntary change or post-reset forced change)
// @route   POST /api/auth/change-password
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Current password and new password are required.'
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters.'
      });
    }

    if (newPassword === currentPassword) {
      return res.status(400).json({
        success: false,
        message: 'New password must be different from your current/temporary password.'
      });
    }

    const user = await User.findById(req.user._id).select('+password');
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect.'
      });
    }

    user.password = newPassword;
    user.mustChangePassword = false;
    await user.save();

    if (PasswordResetHistory.updateMany) {
      await PasswordResetHistory.updateMany(
        { userId: user._id, completionStatus: 'TEMP_PASSWORD_ISSUED' },
        { $set: { completionStatus: 'COMPLETED' } }
      );
    }

    return res.status(200).json({
      success: true,
      message: 'Password changed successfully. Your account is fully secured.'
    });
  } catch (error) {
    console.error('Change password error:', error);
    return res.status(500).json({
      success: false,
      message: 'Password change failed.'
    });
  }
};

// @desc    Secure Dev-Only helper to reset test account passwords
// @route   POST /api/auth/dev-reset-password
exports.devResetPassword = async (req, res) => {
  try {
    if (process.env.NODE_ENV === 'production') {
      return res.status(403).json({ success: false, message: 'Forbidden in production.' });
    }

    const identifier = req.body && (req.body.identifier || req.body.email || req.body.userId);
    const newPassword = (req.body && req.body.newPassword) || 'Password123';

    if (!identifier) {
      return res.status(400).json({
        success: false,
        message: 'Identifier (email, mobile, or userId) is required.'
      });
    }

    const cleanIdentifier = String(identifier).trim();
    let query;
    if (cleanIdentifier.includes('@')) {
      const lower = cleanIdentifier.toLowerCase();
      query = { $or: [{ email: lower }, { email: lower.replace(/@gmail\.com$/, '@vylo.com') }] };
    } else if (cleanIdentifier.startsWith('507f1f77bcf86cd7')) {
      query = { _id: cleanIdentifier };
    } else {
      query = { $or: [{ mobile: cleanIdentifier }, { channelName: cleanIdentifier }, { channelName: `@${cleanIdentifier}` }] };
    }

    const user = await User.findOne(query);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User account not found.'
      });
    }

    // Hash development password securely with bcrypt
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);

    if (User.findByIdAndUpdate) {
      await User.findByIdAndUpdate(user._id, {
        password: hashedPassword,
        mustChangePassword: false
      });
    } else {
      user.password = hashedPassword;
      user.mustChangePassword = false;
      await user.save?.();
    }

    return res.status(200).json({
      success: true,
      message: 'Development password reset successfully. You can now log in with the development password.',
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to reset development password.'
    });
  }
};
