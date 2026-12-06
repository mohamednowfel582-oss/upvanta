/**
 * VYLO Module 5: Multi-Language Controller
 * Manages supported locales, user & browser language preferences,
 * French email OTP verification security, and auditable language-switch history.
 */

const User = require('../models/User');
const LanguageOTP = require('../models/LanguageOTP');
const LanguageHistory = require('../models/LanguageHistory');
const {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
  SUPPORTED_LANGUAGE_CODES,
  isSupportedLanguage,
  getLanguageByCode,
  resolveBrowserPreferredLanguage
} = require('../config/languages');
const { generateSecureOTP, hashOTP } = require('../utils/cryptoUtils');
const { sendLanguageOTP } = require('../services/deliveryService');
const { extractClientInfo } = require('../utils/deviceDetector');

const OTP_EXPIRY_MINUTES = parseInt(process.env.OTP_EXPIRY_MINUTES || '10', 10);
const OTP_RESEND_COOLDOWN_SECONDS = parseInt(process.env.OTP_RESEND_COOLDOWN_SECONDS || '60', 10);
const MAX_OTP_ATTEMPTS = parseInt(process.env.MAX_OTP_ATTEMPTS || '3', 10);
const FRENCH_LANGUAGE_ACTION = 'LANGUAGE_SWITCH_FR';

async function persistUserLanguage(user, newLang) {
  user.preferredLanguage = newLang;
  if (typeof user.save === 'function') {
    await user.save();
  } else if (User.findByIdAndUpdate) {
    await User.findByIdAndUpdate(user._id, { preferredLanguage: newLang });
  }
}

function extractClientMeta(req) {
  const clientInfo = extractClientInfo(req);
  return {
    ipAddress: clientInfo.ipAddress,
    browser: clientInfo.browser || clientInfo.browserName || 'Unknown Browser',
    device: clientInfo.deviceType || 'Desktop',
    userAgent: clientInfo.userAgent
  };
}

/**
 * 1. Get all supported languages
 * @route GET /api/languages/supported
 */
exports.getSupportedLanguages = async (req, res) => {
  return res.status(200).json({
    success: true,
    count: SUPPORTED_LANGUAGES.length,
    defaultLanguage: DEFAULT_LANGUAGE,
    languages: SUPPORTED_LANGUAGES
  });
};

/**
 * 2. Get current language preference (authenticated profile OR unauthenticated browser preference)
 * @route GET /api/languages/preference
 */
exports.getLanguagePreference = async (req, res) => {
  try {
    if (req.user) {
      const code = isSupportedLanguage(req.user.preferredLanguage)
        ? req.user.preferredLanguage
        : DEFAULT_LANGUAGE;

      return res.status(200).json({
        success: true,
        authenticated: true,
        persisted: true,
        source: 'USER_PROFILE',
        language: code,
        languageInfo: getLanguageByCode(code),
        defaultLanguage: DEFAULT_LANGUAGE
      });
    }

    // Unauthenticated visitor: check explicit browser language param/header, then Accept-Language
    const explicitBrowserLang = req.query.browserLang || req.headers['x-vylo-language'];
    if (explicitBrowserLang && isSupportedLanguage(explicitBrowserLang)) {
      const normalized = explicitBrowserLang.trim().toLowerCase();
      return res.status(200).json({
        success: true,
        authenticated: false,
        persisted: false,
        source: 'BROWSER_PREFERENCE',
        language: normalized,
        languageInfo: getLanguageByCode(normalized),
        defaultLanguage: DEFAULT_LANGUAGE
      });
    }

    const negotiated = resolveBrowserPreferredLanguage(req.headers['accept-language']);
    return res.status(200).json({
      success: true,
      authenticated: false,
      persisted: false,
      source: negotiated.matched ? 'BROWSER_PREFERENCE' : 'DEFAULT',
      language: negotiated.code,
      languageInfo: getLanguageByCode(negotiated.code),
      defaultLanguage: DEFAULT_LANGUAGE
    });
  } catch (error) {
    console.error('Error retrieving language preference:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve language preference.'
    });
  }
};

/**
 * 3. Update authenticated user's language preference
 * French ('fr') is blocked here and requires verified email OTP via /french/otp/*
 * @route PUT /api/languages/preference
 */
exports.updateLanguagePreference = async (req, res) => {
  try {
    const rawLang = req.body?.language || req.body?.languageCode;

    if (!isSupportedLanguage(rawLang)) {
      return res.status(400).json({
        success: false,
        code: 'UNSUPPORTED_LANGUAGE',
        message: `Unsupported language code. Supported languages: ${SUPPORTED_LANGUAGE_CODES.join(', ')}.`,
        supportedLanguages: SUPPORTED_LANGUAGE_CODES
      });
    }

    const targetLanguage = rawLang.trim().toLowerCase();
    const previousLanguage = isSupportedLanguage(req.user.preferredLanguage)
      ? req.user.preferredLanguage
      : DEFAULT_LANGUAGE;

    // Security Guard: Switching to French MUST go through verified email OTP flow
    if (targetLanguage === 'fr') {
      return res.status(403).json({
        success: false,
        code: 'OTP_VERIFICATION_REQUIRED',
        message: 'Selecting French requires email OTP verification. Please request and verify a French OTP first.',
        currentLanguage: previousLanguage
      });
    }

    await persistUserLanguage(req.user, targetLanguage);

    const { ipAddress, browser, device, userAgent } = extractClientMeta(req);
    await LanguageHistory.create({
      userId: req.user._id,
      previousLanguage,
      newLanguage: targetLanguage,
      verificationStatus: 'NOT_REQUIRED',
      requiresOTP: false,
      ipAddress,
      browser,
      device,
      userAgent,
      timestamp: new Date()
    });

    const langInfo = getLanguageByCode(targetLanguage);
    return res.status(200).json({
      success: true,
      message: `Language preference updated to ${langInfo.name} (${targetLanguage}).`,
      language: targetLanguage,
      previousLanguage,
      languageInfo: langInfo
    });
  } catch (error) {
    console.error('Error updating language preference:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update language preference.'
    });
  }
};

/**
 * 4. Request 6-digit email OTP to activate French ('fr')
 * Enforces 60-second cooldown and stores SHA-256 hash only
 * @route POST /api/languages/french/otp/request
 */
exports.requestFrenchOTP = async (req, res) => {
  try {
    const targetEmail = req.user.email;
    if (!targetEmail) {
      return res.status(400).json({
        success: false,
        message: 'A registered email address is required to send the French verification OTP.'
      });
    }

    const now = new Date();

    // Enforce 60-second resend cooldown for active unlocked OTP
    if (LanguageOTP.findOne) {
      const activeOTP = await LanguageOTP.findOne({
        userId: req.user._id,
        targetLanguage: 'fr',
        action: FRENCH_LANGUAGE_ACTION,
        isUsed: false,
        isLocked: false,
        resendCooldownUntil: { $gt: now }
      });

      if (activeOTP) {
        const remainingSeconds = Math.max(
          1,
          Math.ceil((new Date(activeOTP.resendCooldownUntil).getTime() - now.getTime()) / 1000)
        );
        return res.status(429).json({
          success: false,
          code: 'OTP_COOLDOWN_ACTIVE',
          message: `Please wait ${remainingSeconds} seconds before requesting a new verification code.`,
          remainingSeconds
        });
      }
    }

    // Invalidate previous unused OTPs for this user and action
    if (LanguageOTP.updateMany) {
      await LanguageOTP.updateMany(
        {
          userId: req.user._id,
          targetLanguage: 'fr',
          action: FRENCH_LANGUAGE_ACTION,
          isUsed: false
        },
        { isUsed: true }
      );
    }

    // Generate cryptographically secure 6-digit OTP & SHA-256 hash
    const rawOTP = generateSecureOTP(6);
    const otpHash = hashOTP(rawOTP);

    const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000);
    const resendCooldownUntil = new Date(now.getTime() + OTP_RESEND_COOLDOWN_SECONDS * 1000);

    await LanguageOTP.create({
      userId: req.user._id,
      targetLanguage: 'fr',
      action: FRENCH_LANGUAGE_ACTION,
      email: targetEmail.toLowerCase(),
      otpHash,
      expiresAt,
      resendCooldownUntil,
      attemptCount: 0,
      maxAttempts: MAX_OTP_ATTEMPTS,
      isUsed: false,
      isLocked: false,
      isVerified: false
    });

    // Dispatch via delivery service (never returned in API response)
    const delivery = await sendLanguageOTP({
      destination: targetEmail,
      otp: rawOTP,
      languageName: 'French'
    });

    if (delivery?.attemptedRealDelivery && !delivery.delivered) {
      return res.status(502).json({
        success: false,
        code: 'EMAIL_DELIVERY_FAILED',
        message: 'Failed to send French verification OTP email. Please try again later.'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Verification OTP sent to your registered email address for French language selection.',
      destination: targetEmail,
      targetLanguage: 'fr',
      expiresAt,
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS
    });
  } catch (error) {
    console.error('Error requesting French OTP:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to dispatch French verification OTP.'
    });
  }
};

/**
 * 5. Verify 6-digit email OTP & switch user's language to French ('fr')
 * Enforces 10m expiry, 3-attempt lock, single-use consumption, and history audit logging
 * @route POST /api/languages/french/otp/verify
 */
exports.verifyFrenchOTP = async (req, res) => {
  try {
    const rawOtp = req.body?.otp;
    if (!rawOtp || !/^\d{6}$/.test(String(rawOtp).trim())) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_OTP_FORMAT',
        message: 'A valid 6-digit numeric verification code is required.'
      });
    }

    const otpInput = String(rawOtp).trim();
    const now = new Date();
    const previousLanguage = isSupportedLanguage(req.user.preferredLanguage)
      ? req.user.preferredLanguage
      : DEFAULT_LANGUAGE;
    const { ipAddress, browser, device, userAgent } = extractClientMeta(req);

    // Find latest unused OTP strictly bound to user and French switch action
    let otpRecord = null;
    if (LanguageOTP.findOne) {
      const q = LanguageOTP.findOne({
        userId: req.user._id,
        targetLanguage: 'fr',
        action: FRENCH_LANGUAGE_ACTION,
        isUsed: false
      });
      if (q.sort) q.sort({ createdAt: -1 });
      otpRecord = await q;
    }

    if (!otpRecord) {
      return res.status(400).json({
        success: false,
        code: 'NO_ACTIVE_OTP',
        message: 'No active French verification OTP found. Please request a new code.'
      });
    }

    // Check if locked due to max failed attempts
    if (otpRecord.isLocked || otpRecord.attemptCount >= otpRecord.maxAttempts) {
      return res.status(403).json({
        success: false,
        code: 'OTP_LOCKED',
        message: 'Verification code is locked due to too many failed attempts. Please request a new OTP.'
      });
    }

    // Check expiration (10 minutes)
    if (now > new Date(otpRecord.expiresAt)) {
      otpRecord.isUsed = true;
      if (typeof otpRecord.save === 'function') {
        await otpRecord.save();
      } else if (LanguageOTP.findByIdAndUpdate) {
        await LanguageOTP.findByIdAndUpdate(otpRecord._id, { isUsed: true });
      }

      await LanguageHistory.create({
        userId: req.user._id,
        previousLanguage,
        newLanguage: 'fr',
        verificationStatus: 'EXPIRED',
        requiresOTP: true,
        ipAddress,
        browser,
        device,
        userAgent,
        timestamp: now
      });

      return res.status(400).json({
        success: false,
        code: 'OTP_EXPIRED',
        message: 'Verification code has expired. Please request a new OTP.'
      });
    }

    // Compare SHA-256 hash
    const candidateHash = hashOTP(otpInput);
    if (candidateHash !== otpRecord.otpHash) {
      otpRecord.attemptCount = (otpRecord.attemptCount || 0) + 1;
      if (otpRecord.attemptCount >= otpRecord.maxAttempts) {
        otpRecord.isLocked = true;
      }

      if (typeof otpRecord.save === 'function') {
        await otpRecord.save();
      } else if (LanguageOTP.findByIdAndUpdate) {
        await LanguageOTP.findByIdAndUpdate(otpRecord._id, {
          attemptCount: otpRecord.attemptCount,
          isLocked: otpRecord.isLocked
        });
      }

      const remainingAttempts = Math.max(0, otpRecord.maxAttempts - otpRecord.attemptCount);
      const failureStatus = otpRecord.isLocked ? 'LOCKED' : 'FAILED';

      await LanguageHistory.create({
        userId: req.user._id,
        previousLanguage,
        newLanguage: 'fr',
        verificationStatus: failureStatus,
        requiresOTP: true,
        ipAddress,
        browser,
        device,
        userAgent,
        timestamp: now
      });

      if (otpRecord.isLocked) {
        return res.status(403).json({
          success: false,
          code: 'OTP_LOCKED',
          message: 'Maximum verification attempts exceeded. Code has been locked.'
        });
      }

      return res.status(400).json({
        success: false,
        code: 'INVALID_OTP',
        message: `Invalid verification code. ${remainingAttempts} attempt(s) remaining.`,
        remainingAttempts
      });
    }

    // Valid OTP! Mark single-use consumed so replay is impossible
    otpRecord.isUsed = true;
    otpRecord.isVerified = true;
    otpRecord.verifiedAt = now;

    if (typeof otpRecord.save === 'function') {
      await otpRecord.save();
    } else if (LanguageOTP.findByIdAndUpdate) {
      await LanguageOTP.findByIdAndUpdate(otpRecord._id, {
        isUsed: true,
        isVerified: true,
        verifiedAt: now
      });
    }

    // Persist French preference on user profile ONLY after verified OTP
    await persistUserLanguage(req.user, 'fr');

    await LanguageHistory.create({
      userId: req.user._id,
      previousLanguage,
      newLanguage: 'fr',
      verificationStatus: 'VERIFIED',
      requiresOTP: true,
      ipAddress,
      browser,
      device,
      userAgent,
      timestamp: now
    });

    const langInfo = getLanguageByCode('fr');
    return res.status(200).json({
      success: true,
      message: 'Email OTP verified successfully. Language preference updated to French (fr).',
      language: 'fr',
      previousLanguage,
      languageInfo: langInfo
    });
  } catch (error) {
    console.error('Error verifying French OTP:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to verify French OTP.'
    });
  }
};

/**
 * 6. Retrieve authenticated user's language-switch history
 * @route GET /api/languages/history
 */
exports.getLanguageHistory = async (req, res) => {
  try {
    let records = [];
    if (LanguageHistory.find) {
      const q = LanguageHistory.find({ userId: req.user._id });
      if (q.sort) q.sort({ timestamp: -1 });
      records = await q;
    }

    const history = (records || []).map((item) => ({
      id: item._id,
      userId: item.userId,
      previousLanguage: item.previousLanguage,
      newLanguage: item.newLanguage,
      verificationStatus: item.verificationStatus,
      requiresOTP: Boolean(item.requiresOTP),
      ipAddress: item.ipAddress || '',
      browser: item.browser || '',
      device: item.device || '',
      userAgent: item.userAgent || '',
      timestamp: item.timestamp || item.createdAt
    }));

    return res.status(200).json({
      success: true,
      count: history.length,
      history
    });
  } catch (error) {
    console.error('Error fetching language history:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve language switch history.'
    });
  }
};
