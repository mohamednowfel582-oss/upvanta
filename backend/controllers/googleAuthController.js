/**
 * UPVANTA Google OAuth 2.0 Controller
 * Handles OAuth redirect initiation, Google callback verification, single-use code exchange,
 * verified Google ID token sign-in, safe existing-account linking, and Module 6 security enforcement.
 */

const crypto = require('crypto');
const User = require('../models/User');
const LoginOTP = require('../models/LoginOTP');
const { extractClientInfo, computeDeviceFingerprint } = require('../utils/deviceDetector');
const { checkMobileLoginWindow, resolveRequestCheckDate } = require('../utils/timeWindow');
const { generateSecureOTP, hashOTP } = require('../utils/cryptoUtils');
const { sendLoginOTP, maskDestination } = require('../services/deliveryService');
const {
  recordLoginActivity,
  completeAuthenticatedLogin,
  sanitizeClientDeviceSummary,
  maskIdentifier
} = require('../services/securityService');
const {
  isGoogleOAuthConfigured,
  signOAuthState,
  verifyOAuthState,
  buildAuthorizationUrl,
  verifyGoogleIdToken,
  exchangeCodeForGoogleProfile,
  issueOneTimeExchangeCode,
  consumeOneTimeExchangeCode
} = require('../services/googleAuthService');

const OTP_EXPIRY_MINUTES = parseInt(process.env.OTP_EXPIRY_MINUTES || '10', 10);
const OTP_RESEND_COOLDOWN_SECONDS = parseInt(process.env.OTP_RESEND_COOLDOWN_SECONDS || '60', 10);

function newAttemptId() {
  return crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex');
}

function resolveSafeFrontendOrigin(req) {
  const configuredList = String(process.env.CORS_ORIGIN || process.env.FRONTEND_URL || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const referer = req?.headers?.referer || req?.headers?.origin;
  if (referer) {
    try {
      const origin = new URL(referer).origin.replace(/\/+$/, '');
      if (configuredList.includes(origin) || origin.includes('localhost') || origin.includes('127.0.0.1')) {
        return origin;
      }
    } catch (_) {}
  }

  return configuredList[0] || 'http://localhost:5173';
}

function buildErrorRedirect(frontendOrigin, mode, message) {
  const targetPage = mode === 'register' ? 'register' : 'login';
  return `${frontendOrigin}/${targetPage}?oauthError=${encodeURIComponent(message)}`;
}

async function generateUniqueChannelName(displayName, email) {
  const baseRaw = (displayName || email.split('@')[0] || 'upvantauser')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  const base = `@${baseRaw.slice(0, 18) || 'upvantauser'}`;

  const existing = await User.findOne({ channelName: base });
  if (!existing) return base;

  return `${base}${crypto.randomInt(100, 999)}`;
}

/**
 * Shared verified Google payload handler enforcing:
 * - Required `sub` & `email`
 * - Strict `email_verified === true` check
 * - Safe existing-account lookup & non-destructive linking (never overwrites passwords)
 * - Duplicate account prevention
 * - Module 6 security checks (Mobile 10 AM–1 PM IST gate + Chrome Email OTP gate + UserSession + LoginActivity)
 */
async function authenticateVerifiedGoogleProfile(profile, req, res) {
  const clientInfo = extractClientInfo(req);
  const checkDate = resolveRequestCheckDate(req);
  const attemptId = newAttemptId();

  if (!profile || !profile.sub || !profile.email) {
    return res.status(400).json({
      success: false,
      code: 'MISSING_GOOGLE_PROFILE',
      message: 'Google account did not return required identity and email fields.'
    });
  }

  if (profile.email_verified !== true) {
    await recordLoginActivity({
      userId: null,
      attemptId,
      identifierMasked: maskIdentifier(profile.email),
      clientInfo,
      deviceFingerprint: '',
      loginStatus: 'FAILED',
      verificationStatus: 'INVALID_CREDENTIALS',
      failureReason: 'Unverified Google email rejected'
    });

    return res.status(403).json({
      success: false,
      code: 'GOOGLE_EMAIL_UNVERIFIED',
      message: 'Your Google email address must be verified before signing in.'
    });
  }

  const normalizedEmail = String(profile.email).trim().toLowerCase();
  const googleSub = String(profile.sub).trim();
  const googleName = profile.name ? String(profile.name).trim().slice(0, 50) : normalizedEmail.split('@')[0];
  const googlePicture = profile.picture ? String(profile.picture).trim() : '';

  // Look up existing user by Google ID or verified email to prevent duplicates
  const userByGoogleId = await User.findOne({ googleId: googleSub }).select('+password');
  const userByEmail = await User.findOne({ email: normalizedEmail }).select('+password');

  if (userByGoogleId && userByEmail && userByGoogleId._id.toString() !== userByEmail._id.toString()) {
    return res.status(409).json({
      success: false,
      code: 'DUPLICATE_ACCOUNT_CONFLICT',
      message: 'Account conflict detected between verified email and Google ID.'
    });
  }

  let user = userByGoogleId || userByEmail;
  let isNewUser = false;

  if (user) {
    // Reject if existing email account is already bound to a different Google ID
    if (user.googleId && user.googleId !== googleSub) {
      return res.status(409).json({
        success: false,
        code: 'GOOGLE_ACCOUNT_CONFLICT',
        message: 'This email is already linked to a different Google account.'
      });
    }

    // Link Google identity cleanly without overwriting existing password or user-customized profile data
    const updates = {};
    if (!user.googleId) updates.googleId = googleSub;
    if (!user.emailVerified) updates.emailVerified = true;

    const nextAuthProvider = user.password ? 'both' : 'google';
    if (user.authProvider !== nextAuthProvider) {
      updates.authProvider = nextAuthProvider;
    }

    if (!user.name && googleName) {
      updates.name = googleName;
    }
    if (
      googlePicture &&
      (!user.avatar || user.avatar === 'default.png' || user.avatar.includes('flaticon.com'))
    ) {
      updates.avatar = googlePicture;
    }

    if (Object.keys(updates).length > 0) {
      Object.assign(user, updates);
      if (User.findByIdAndUpdate && typeof user.save !== 'function') {
        await User.findByIdAndUpdate(user._id, updates);
      } else if (typeof user.save === 'function') {
        await user.save();
      }
    }
  } else {
    isNewUser = true;
    const channelName = await generateUniqueChannelName(googleName, normalizedEmail);
    user = await User.create({
      name: googleName || 'UPVANTA Member',
      email: normalizedEmail,
      googleId: googleSub,
      authProvider: 'google',
      emailVerified: true,
      avatar: googlePicture || undefined,
      channelName
    });
  }

  const deviceFingerprint = computeDeviceFingerprint(user._id, clientInfo);

  // Module 6 Security Rule 3: Preserve Mobile IST window restriction (10:00 AM - 1:00 PM IST)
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

  // Module 6 Security Rule 2: Chrome browser logins still require email OTP before session issuance
  if (clientInfo.isChrome) {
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
      ipAddress: clientInfo.ipAddress,
      deviceFingerprint,
      otpHash,
      attemptCount: 0,
      maxAttempts: 3,
      isUsed: false,
      isLocked: false,
      isVerified: false,
      expiresAt,
      resendCooldownUntil
    });

    const delivery = await sendLoginOTP({
      destination: user.email,
      otp: rawOTP,
      deviceName: clientInfo.deviceName,
      ipAddress: clientInfo.ipAddress,
      location: clientInfo.location?.label || 'Unavailable'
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
      isNewUser,
      authProvider: 'google',
      code: 'CHROME_OTP_REQUIRED',
      attemptId,
      activityId: activity._id,
      channel: 'EMAIL',
      destination: maskDestination(user.email),
      emailDelivered: Boolean(delivery?.delivered),
      deliveryMode: delivery?.provider || 'dev_inbox_only',
      expiresInMinutes: OTP_EXPIRY_MINUTES,
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      deviceInfo: sanitizeClientDeviceSummary(clientInfo, deviceFingerprint),
      message: delivery?.delivered
        ? 'Google identity verified. A 6-digit Chrome verification code has been emailed to you.'
        : 'Google identity verified. Chrome browser security requires email OTP verification before signing in.'
    });
  }

  // Non-Chrome Desktop or authorized Mobile window: Issue JWT + UserSession + LoginActivity directly
  const { token, session, trustedDevice } = await completeAuthenticatedLogin({
    user,
    clientInfo,
    loginMethod: 'GOOGLE',
    verificationMethod: 'STANDARD_AUTH',
    attemptId
  });

  return res.status(200).json({
    success: true,
    isNewUser,
    authProvider: 'google',
    token,
    mustChangePassword: Boolean(user.mustChangePassword),
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      mobile: user.mobile,
      avatar: user.avatar,
      authProvider: user.authProvider,
      emailVerified: Boolean(user.emailVerified),
      preferredLanguage: user.preferredLanguage || 'en',
      mustChangePassword: Boolean(user.mustChangePassword)
    },
    session: {
      id: session._id,
      deviceName: session.deviceName,
      deviceType: session.deviceType,
      browserName: session.browserName,
      os: session.os,
      ipAddress: session.ipAddress,
      location: session.location,
      loginMethod: session.loginMethod,
      expiresAt: session.expiresAt
    },
    trustedDevice: trustedDevice
      ? {
          id: trustedDevice._id,
          deviceName: trustedDevice.deviceName,
          isTrusted: trustedDevice.isTrusted
        }
      : null,
    message: isNewUser ? 'UPVANTA account created with Google.' : 'Signed in with Google successfully.'
  });
}

/**
 * 1. Check whether Google OAuth is configured on the server
 * @route GET /api/auth/google/status
 */
exports.getGoogleAuthStatus = (req, res) => {
  return res.status(200).json({
    success: true,
    configured: isGoogleOAuthConfigured()
  });
};

/**
 * 2. Initiate Google OAuth 2.0 Redirect
 * @route GET /api/auth/google
 */
exports.initiateGoogleAuth = (req, res) => {
  const frontendOrigin = resolveSafeFrontendOrigin(req);
  const mode = req.query.mode === 'register' ? 'register' : 'login';

  if (!isGoogleOAuthConfigured()) {
    const errMsg = 'Google Sign-In is not configured on the server yet. Please configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.';
    if (req.headers.accept && req.headers.accept.includes('application/json') && !req.headers.accept.includes('text/html')) {
      return res.status(503).json({ success: false, code: 'GOOGLE_OAUTH_NOT_CONFIGURED', message: errMsg });
    }
    return res.redirect(buildErrorRedirect(frontendOrigin, mode, errMsg));
  }

  const state = signOAuthState({ frontendOrigin, mode });
  const authUrl = buildAuthorizationUrl({ req, state });
  return res.redirect(authUrl);
};

/**
 * 3. Receive Google OAuth Callback, verify code + ID token, issue short-lived exchange code
 * @route GET /api/auth/google/callback
 */
exports.handleGoogleCallback = async (req, res) => {
  const { code, state, error: oauthError } = req.query || {};
  const parsedState = verifyOAuthState(state);
  const frontendOrigin = parsedState?.frontendOrigin || resolveSafeFrontendOrigin(req);
  const mode = parsedState?.mode || 'login';

  if (oauthError) {
    return res.redirect(buildErrorRedirect(frontendOrigin, mode, `Google sign-in was cancelled or denied (${oauthError}).`));
  }

  if (!parsedState) {
    return res.redirect(buildErrorRedirect(frontendOrigin, mode, 'Invalid or expired Google OAuth state. Please try again.'));
  }

  try {
    const profile = await exchangeCodeForGoogleProfile({ code, req });

    if (!profile || profile.email_verified !== true || !profile.sub || !profile.email) {
      return res.redirect(
        buildErrorRedirect(frontendOrigin, mode, 'Your Google email must be verified to continue with UPVANTA.')
      );
    }

    const exchangeCode = issueOneTimeExchangeCode(profile, mode);
    return res.redirect(`${frontendOrigin}/auth/google/callback?code=${encodeURIComponent(exchangeCode)}`);
  } catch (err) {
    console.error('Error in Google OAuth callback:', err.message);
    return res.redirect(buildErrorRedirect(frontendOrigin, mode, 'Google authentication verification failed. Please try again.'));
  }
};

/**
 * 4. Exchange single-use callback code from browser for authenticated UPVANTA session (or Chrome OTP)
 * @route POST /api/auth/google/exchange
 */
exports.exchangeGoogleCallbackCode = async (req, res) => {
  try {
    const { code } = req.body || {};
    const entry = consumeOneTimeExchangeCode(code);
    if (!entry || !entry.profile) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_OR_EXPIRED_OAUTH_CODE',
        message: 'Google sign-in session expired or already used. Please try signing in again.'
      });
    }

    return await authenticateVerifiedGoogleProfile(entry.profile, req, res);
  } catch (error) {
    console.error('Error in exchangeGoogleCallbackCode:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to complete Google authentication.'
    });
  }
};

/**
 * 5. Direct verified Google ID Token sign-in / linking endpoint
 * @route POST /api/auth/google/token
 */
exports.loginWithGoogleToken = async (req, res) => {
  try {
    const { idToken } = req.body || {};
    let profile;
    try {
      profile = await verifyGoogleIdToken(idToken);
    } catch (tokenErr) {
      return res.status(tokenErr.statusCode || 401).json({
        success: false,
        code: tokenErr.code || 'INVALID_GOOGLE_TOKEN',
        message: tokenErr.message || 'Invalid or expired Google identity token.'
      });
    }

    return await authenticateVerifiedGoogleProfile(profile, req, res);
  } catch (error) {
    console.error('Error in loginWithGoogleToken:', error);
    return res.status(500).json({
      success: false,
      message: 'Google authentication failed.'
    });
  }
};

exports.authenticateVerifiedGoogleProfile = authenticateVerifiedGoogleProfile;
