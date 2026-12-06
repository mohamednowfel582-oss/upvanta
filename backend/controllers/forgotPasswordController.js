const bcrypt = require('bcryptjs');
const User = require('../models/User');
const PasswordResetOTP = require('../models/PasswordResetOTP');
const PasswordResetHistory = require('../models/PasswordResetHistory');
const {
  generateSecureOTP,
  hashOTP,
  generateTemporaryPassword
} = require('../utils/cryptoUtils');
const { extractClientInfo } = require('../utils/deviceDetector');
const { sendOTP, sendTemporaryPassword } = require('../services/deliveryService');

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
const OTP_EXPIRY_MINUTES = parseInt(process.env.OTP_EXPIRY_MINUTES, 10) || 10;
const OTP_RESEND_COOLDOWN_SECONDS = parseInt(process.env.OTP_RESEND_COOLDOWN_SECONDS, 10) || 60;
const MAX_OTP_ATTEMPTS = parseInt(process.env.MAX_OTP_ATTEMPTS, 10) || 3;

/**
 * 1. Forgot password API - Request Secure OTP
 * @route POST /api/auth/forgot-password/request
 */
exports.requestPasswordResetOTP = async (req, res) => {
  try {
    const { identifier, resetMethod } = req.body;
    const clientInfo = extractClientInfo(req);

    if (!identifier || typeof identifier !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'A valid email or mobile number is required.'
      });
    }

    const cleanIdentifier = identifier.trim();
    const isEmail = cleanIdentifier.includes('@');
    const method = resetMethod
      ? resetMethod.toUpperCase()
      : isEmail
      ? 'EMAIL'
      : 'MOBILE';

    // Format validation
    if (method === 'EMAIL') {
      const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,})+$/;
      if (!emailRegex.test(cleanIdentifier)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid email address format.'
        });
      }
    } else if (method === 'MOBILE') {
      const mobileRegex = /^\+?[1-9]\d{7,14}$/;
      if (!mobileRegex.test(cleanIdentifier)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid mobile number format. Please use international format (e.g. +1234567890).'
        });
      }
    }

    // Lookup user by email or mobile
    const userQuery = method === 'EMAIL'
      ? { email: cleanIdentifier.toLowerCase() }
      : { mobile: cleanIdentifier };

    const user = await User.findOne(userQuery);

    // SECURITY: Anti-enumeration defense
    // Do not reveal whether an email or mobile exists
    if (!user) {
      return res.status(200).json({
        success: true,
        message: 'If the provided account exists, a secure OTP has been sent.'
      });
    }

    // REQUIREMENT 7 & 8: Enforce one password reset request per 24 hours BEFORE resend cooldown
    // "8. Block additional requests with this message: 'You can use this option only once per day.'"
    const twentyFourHoursAgo = new Date(Date.now() - TWENTY_FOUR_HOURS_MS);

    // Check PasswordResetHistory within the last 24 hours
    const recentRequest = await PasswordResetHistory.findOne({
      userId: user._id,
      requestTimestamp: { $gte: twentyFourHoursAgo }
    }).sort({ requestTimestamp: -1 });

    if (recentRequest) {
      return res.status(429).json({
        success: false,
        message: 'You can use this option only once per day.'
      });
    }

    // Defense-in-depth cooldown check (primary resend flow is POST /api/auth/forgot-password/resend)
    const activeCooldown = await PasswordResetOTP.findOne({
      userId: user._id,
      isUsed: false,
      resendCooldownUntil: { $gt: new Date() }
    });

    if (activeCooldown) {
      const secondsLeft = Math.ceil((activeCooldown.resendCooldownUntil - Date.now()) / 1000);
      return res.status(429).json({
        success: false,
        message: `Please wait ${secondsLeft} second(s) before requesting a new OTP.`
      });
    }

    // Atomic invalidation of previous unused OTPs to prevent duplicate/simultaneous requests
    await PasswordResetOTP.updateMany(
      { userId: user._id, isUsed: false },
      { isUsed: true }
    );

    // REQUIREMENT 3: Generate cryptographically secure random 6-digit OTP
    const rawOTP = generateSecureOTP(6);

    // SECURITY: Never store OTP in plaintext - hash with SHA-256
    const otpHash = hashOTP(rawOTP);

    const now = Date.now();
    const expiresAt = new Date(now + OTP_EXPIRY_MINUTES * 60 * 1000);
    const resendCooldownUntil = new Date(now + OTP_RESEND_COOLDOWN_SECONDS * 1000);

    const targetDestination = method === 'EMAIL' ? user.email : user.mobile || cleanIdentifier;

    // Create OTP record
    const otpRecord = await PasswordResetOTP.create({
      userId: user._id,
      otpHash,
      resetMethod: method,
      targetDestination,
      expiresAt,
      resendCooldownUntil,
      attemptCount: 0,
      maxAttempts: MAX_OTP_ATTEMPTS,
      isUsed: false,
      isLocked: false
    });

    // Deliver OTP through verified email or mobile channel before locking 24h request window
    const delivery = await sendOTP({
      destination: targetDestination,
      resetMethod: method,
      otp: rawOTP
    });

    if (delivery?.attemptedRealDelivery && !delivery.delivered) {
      await PasswordResetOTP.findByIdAndUpdate(otpRecord._id, { isUsed: true });
      return res.status(502).json({
        success: false,
        code: 'EMAIL_DELIVERY_FAILED',
        message: 'Failed to deliver verification OTP through the email provider. Please try again later.'
      });
    }

    // REQUIREMENT 14: Maintain password reset history
    await PasswordResetHistory.create({
      userId: user._id,
      requestTimestamp: new Date(),
      verificationStatus: 'PENDING',
      ipAddress: clientInfo.ipAddress,
      browser: clientInfo.browser,
      os: clientInfo.os || clientInfo.osName || 'Unknown OS',
      device: clientInfo.device,
      resetMethod: method,
      completionStatus: 'PENDING',
      details: 'Password reset OTP requested.'
    });

    // Update user timestamp for 24-hour tracking
    await User.findByIdAndUpdate(user._id, { lastPasswordResetRequestAt: new Date() });

    return res.status(200).json({
      success: true,
      message: 'If the provided account exists, a secure OTP has been sent.'
    });
  } catch (error) {
    console.error('Error in requestPasswordResetOTP:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error while processing password reset request.'
    });
  }
};

/**
 * 9. Verify OTP before allowing password reset
 * 10. Generate a random temporary password containing only uppercase and lowercase English letters
 * 11. Hash temporary password securely using existing bcrypt
 * 12. Deliver it only through verified email or mobile channel
 * 13. Force password change after next successful login
 * @route POST /api/auth/forgot-password/verify
 */
exports.verifyOTPAndResetPassword = async (req, res) => {
  try {
    const { identifier, otp } = req.body;
    const clientInfo = extractClientInfo(req);

    if (!identifier || !otp) {
      return res.status(400).json({
        success: false,
        message: 'Identifier and OTP are required.'
      });
    }

    const cleanIdentifier = identifier.trim();
    const cleanOTP = String(otp).trim();

    const userQuery = cleanIdentifier.includes('@')
      ? { email: cleanIdentifier.toLowerCase() }
      : { mobile: cleanIdentifier };

    const user = await User.findOne(userQuery);
    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Invalid OTP or account not found.'
      });
    }

    // Atomic fetch of active OTP record
    const otpRecord = await PasswordResetOTP.findOne({
      userId: user._id,
      isUsed: false
    }).sort({ createdAt: -1 });

    if (!otpRecord) {
      return res.status(400).json({
        success: false,
        message: 'No active OTP request found or OTP has already been used.'
      });
    }

    // REQUIREMENT 6: Maximum OTP verification attempts check
    if (otpRecord.isLocked || otpRecord.attemptCount >= otpRecord.maxAttempts) {
      return res.status(403).json({
        success: false,
        message: 'Maximum verification attempts exceeded. This OTP is now locked.'
      });
    }

    // REQUIREMENT 4: OTP expiration check
    if (otpRecord.expiresAt < new Date()) {
      await PasswordResetHistory.create({
        userId: user._id,
        requestTimestamp: new Date(),
        verificationStatus: 'EXPIRED',
        ipAddress: clientInfo.ipAddress,
        browser: clientInfo.browser,
        os: clientInfo.os || clientInfo.osName || 'Unknown OS',
        device: clientInfo.device,
        resetMethod: otpRecord.resetMethod,
        completionStatus: 'EXPIRED',
        details: 'Attempted verification with expired OTP.'
      });

      return res.status(400).json({
        success: false,
        message: 'OTP has expired. Please request a new one.'
      });
    }

    // Compare SHA-256 hash
    const submittedHash = hashOTP(cleanOTP);

    if (submittedHash !== otpRecord.otpHash) {
      // Atomic increment of attempt count
      const updatedOTP = await PasswordResetOTP.findByIdAndUpdate(
        otpRecord._id,
        { $inc: { attemptCount: 1 } },
        { new: true }
      );

      const attemptsRemaining = Math.max(0, updatedOTP.maxAttempts - updatedOTP.attemptCount);

      if (updatedOTP.attemptCount >= updatedOTP.maxAttempts) {
        // Lock OTP
        await PasswordResetOTP.findByIdAndUpdate(otpRecord._id, { isLocked: true });

        await PasswordResetHistory.create({
          userId: user._id,
          requestTimestamp: new Date(),
          verificationStatus: 'LOCKED',
          ipAddress: clientInfo.ipAddress,
          browser: clientInfo.browser,
          os: clientInfo.os || clientInfo.osName || 'Unknown OS',
          device: clientInfo.device,
          resetMethod: otpRecord.resetMethod,
          completionStatus: 'LOCKED',
          details: 'Maximum verification attempts exceeded. OTP locked.'
        });

        return res.status(403).json({
          success: false,
          message: 'Maximum verification attempts exceeded. This OTP is now locked.'
        });
      }

      await PasswordResetHistory.create({
        userId: user._id,
        requestTimestamp: new Date(),
        verificationStatus: 'FAILED',
        ipAddress: clientInfo.ipAddress,
        browser: clientInfo.browser,
        os: clientInfo.os || clientInfo.osName || 'Unknown OS',
        device: clientInfo.device,
        resetMethod: otpRecord.resetMethod,
        completionStatus: 'FAILED',
        details: `Failed OTP attempt. ${attemptsRemaining} attempt(s) remaining.`
      });

      return res.status(400).json({
        success: false,
        message: `Invalid OTP. ${attemptsRemaining} attempt(s) remaining.`
      });
    }

    // OTP IS VALID!
    // Atomically mark OTP as used before mutating password to block simultaneous replay races
    const consumedOTP = await PasswordResetOTP.findOneAndUpdate(
      { _id: otpRecord._id, isUsed: false, isLocked: false },
      { $set: { isUsed: true } },
      { new: true }
    );

    if (!consumedOTP) {
      return res.status(400).json({
        success: false,
        message: 'No active OTP request found or OTP has already been used.'
      });
    }

    // REQUIREMENT 10: Generate random temporary password containing ONLY uppercase and lowercase English letters
    const tempPassword = generateTemporaryPassword(12);

    // Verify format strictly matches /^[A-Za-z]+$/
    if (!/^[A-Za-z]+$/.test(tempPassword)) {
      throw new Error('Generated temporary password contains invalid characters.');
    }

    // REQUIREMENT 11: Hash temporary password using bcrypt (matching existing conventions)
    const salt = await bcrypt.genSalt(10);
    const hashedTempPassword = await bcrypt.hash(tempPassword, salt);

    // REQUIREMENT 12: Deliver temporary password ONLY through the verified email or mobile channel
    const delivery = await sendTemporaryPassword({
      destination: otpRecord.targetDestination,
      resetMethod: otpRecord.resetMethod,
      tempPassword
    });

    if (delivery?.attemptedRealDelivery && !delivery.delivered) {
      await PasswordResetOTP.findByIdAndUpdate(otpRecord._id, { isUsed: false });
      return res.status(502).json({
        success: false,
        code: 'EMAIL_DELIVERY_FAILED',
        message: 'Failed to deliver temporary password through the email provider. Your existing password remains unchanged.'
      });
    }

    // REQUIREMENT 13: Force password change after next successful login
    await User.findByIdAndUpdate(user._id, {
      password: hashedTempPassword,
      mustChangePassword: true
    });

    // REQUIREMENT 14: Log verified status in password reset history
    await PasswordResetHistory.create({
      userId: user._id,
      requestTimestamp: new Date(),
      verificationStatus: 'VERIFIED',
      ipAddress: clientInfo.ipAddress,
      browser: clientInfo.browser,
      os: clientInfo.os || clientInfo.osName || 'Unknown OS',
      device: clientInfo.device,
      resetMethod: otpRecord.resetMethod,
      completionStatus: 'TEMP_PASSWORD_ISSUED',
      details: 'OTP verified successfully. Temporary password delivered to verified channel.'
    });

    // Return success without leaking temporary password in the HTTP response
    return res.status(200).json({
      success: true,
      message: 'OTP verified successfully. A temporary password containing only English letters has been sent to your verified channel. You must change your password upon your next login.'
    });
  } catch (error) {
    console.error('Error in verifyOTPAndResetPassword:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error during OTP verification.'
    });
  }
};

/**
 * 14. Get Password Reset History for user (Protected / Audit)
 * @route GET /api/auth/forgot-password/history
 */
exports.getPasswordResetHistory = async (req, res) => {
  try {
    const history = await PasswordResetHistory.find({ userId: req.user._id })
      .sort({ requestTimestamp: -1 })
      .limit(20);

    return res.status(200).json({
      success: true,
      count: history.length,
      history
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve password reset history.'
    });
  }
};

/**
 * Resend OTP for an already-initiated, uncompleted password reset (enforces 60s cooldown)
 * @route POST /api/auth/forgot-password/resend
 */
exports.resendPasswordResetOTP = async (req, res) => {
  try {
    const { identifier, resetMethod } = req.body;
    const clientInfo = extractClientInfo(req);

    if (!identifier || typeof identifier !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'A valid email or mobile number is required.'
      });
    }

    const cleanIdentifier = identifier.trim();
    const isEmail = cleanIdentifier.includes('@');
    const method = resetMethod
      ? resetMethod.toUpperCase()
      : isEmail
      ? 'EMAIL'
      : 'MOBILE';

    const userQuery = method === 'EMAIL'
      ? { email: cleanIdentifier.toLowerCase() }
      : { mobile: cleanIdentifier };

    const user = await User.findOne(userQuery);
    if (!user) {
      return res.status(200).json({
        success: true,
        message: 'If an active reset exists, a fresh verification OTP has been dispatched.'
      });
    }

    const activeCooldown = await PasswordResetOTP.findOne({
      userId: user._id,
      isUsed: false,
      resendCooldownUntil: { $gt: new Date() }
    });

    if (activeCooldown) {
      const secondsLeft = Math.ceil((activeCooldown.resendCooldownUntil - Date.now()) / 1000);
      return res.status(429).json({
        success: false,
        message: `Please wait ${secondsLeft} second(s) before requesting a new OTP.`
      });
    }

    const twentyFourHoursAgo = new Date(Date.now() - TWENTY_FOUR_HOURS_MS);
    const verifiedToday = await PasswordResetHistory.findOne({
      userId: user._id,
      verificationStatus: 'VERIFIED',
      requestTimestamp: { $gte: twentyFourHoursAgo }
    });

    if (verifiedToday) {
      return res.status(429).json({
        success: false,
        message: 'You can use this option only once per day.'
      });
    }

    const pendingToday = await PasswordResetHistory.findOne({
      userId: user._id,
      requestTimestamp: { $gte: twentyFourHoursAgo }
    });

    if (!pendingToday) {
      return res.status(400).json({
        success: false,
        message: 'No active password reset request found. Please start a new request.'
      });
    }

    await PasswordResetOTP.updateMany(
      { userId: user._id, isUsed: false },
      { isUsed: true }
    );

    const rawOTP = generateSecureOTP(6);
    const otpHash = hashOTP(rawOTP);
    const now = Date.now();
    const targetDestination = method === 'EMAIL' ? user.email : user.mobile || cleanIdentifier;

    const resendOtpRecord = await PasswordResetOTP.create({
      userId: user._id,
      otpHash,
      resetMethod: method,
      targetDestination,
      expiresAt: new Date(now + OTP_EXPIRY_MINUTES * 60 * 1000),
      resendCooldownUntil: new Date(now + OTP_RESEND_COOLDOWN_SECONDS * 1000),
      attemptCount: 0,
      maxAttempts: MAX_OTP_ATTEMPTS,
      isUsed: false,
      isLocked: false
    });

    const delivery = await sendOTP({ destination: targetDestination, resetMethod: method, otp: rawOTP });

    if (delivery?.attemptedRealDelivery && !delivery.delivered) {
      await PasswordResetOTP.findByIdAndUpdate(resendOtpRecord._id, { isUsed: true });
      return res.status(502).json({
        success: false,
        code: 'EMAIL_DELIVERY_FAILED',
        message: 'Failed to resend verification OTP through the email provider. Please try again later.'
      });
    }

    await PasswordResetHistory.create({
      userId: user._id,
      requestTimestamp: new Date(),
      verificationStatus: 'PENDING',
      ipAddress: clientInfo.ipAddress,
      browser: clientInfo.browser,
      os: clientInfo.os || clientInfo.osName || 'Unknown OS',
      device: clientInfo.device,
      resetMethod: method,
      completionStatus: 'PENDING',
      details: 'Password reset OTP resent after cooldown.'
    });

    return res.status(200).json({
      success: true,
      message: 'A new verification OTP has been dispatched to your verified channel.'
    });
  } catch (error) {
    console.error('Error in resendPasswordResetOTP:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error while resending verification OTP.'
    });
  }
};
