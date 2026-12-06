/**
 * VYLO Module 4: Resume Payment & OTP Verification Controller
 * Handles email OTP verification, ₹50 Razorpay test payment orders, HMAC-SHA256 signature verification,
 * ATS PDF generation authorization, and payment transaction history.
 */

const crypto = require('crypto');
const Resume = require('../models/Resume');
const ResumeOTP = require('../models/ResumeOTP');
const ResumePayment = require('../models/ResumePayment');
const { generateSecureOTP, hashOTP } = require('../utils/cryptoUtils');
const { sendResumeOTP } = require('../services/deliveryService');
const {
  createOrder,
  fetchPayment,
  verifyPaymentSignature,
  generateTestSignature,
  getPublicKeyId,
  isLiveGatewayConfigured,
  shouldEmitSimulatedTestPayment
} = require('../services/razorpayService');
const { generateATSResumePDF } = require('../services/resumePdfService');

const OTP_EXPIRY_MINUTES = 10;
const OTP_RESEND_COOLDOWN_SECONDS = 60;
const MAX_OTP_ATTEMPTS = 3;
const RESUME_DOWNLOAD_PRICE_INR = 50;
const RESUME_DOWNLOAD_PRICE_PAISE = 5000;

let invoiceCounter = 1;

/**
 * 1. Request Email OTP before initiating paid resume generation / payment
 * @route POST /api/resumes/:id/otp/request
 */
exports.requestResumeOTP = async (req, res) => {
  try {
    const resume = await Resume.findById(req.params.id);

    if (!resume) {
      return res.status(404).json({
        success: false,
        message: 'Resume not found.'
      });
    }

    // Ownership check (IDOR guard)
    if (resume.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        code: 'RESUME_ACCESS_DENIED',
        message: 'Access denied: You do not own this resume.'
      });
    }

    const targetEmail = req.user.email || resume.personalInfo?.email;
    if (!targetEmail) {
      return res.status(400).json({
        success: false,
        message: 'A valid email address is required to dispatch the verification OTP.'
      });
    }

    const targetVersion = req.body?.version !== undefined ? parseInt(req.body.version, 10) : (resume.version || 1);
    if (isNaN(targetVersion) || targetVersion < 1) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_VERSION',
        message: 'A valid numeric resume version is required.'
      });
    }

    if (targetVersion > (resume.version || 1)) {
      return res.status(404).json({
        success: false,
        code: 'VERSION_NOT_FOUND',
        message: `Resume version ${targetVersion} does not exist.`
      });
    }

    const now = new Date();

    // Check for existing active unexpired OTP for this version to enforce resend cooldown
    if (ResumeOTP.findOne) {
      const activeOTP = await ResumeOTP.findOne({
        userId: req.user._id,
        resumeId: resume._id,
        resumeVersion: targetVersion,
        isUsed: false,
        isLocked: false,
        resendCooldownUntil: { $gt: now }
      });

      if (activeOTP) {
        const remainingSeconds = Math.ceil((activeOTP.resendCooldownUntil.getTime() - now.getTime()) / 1000);
        return res.status(429).json({
          success: false,
          code: 'OTP_COOLDOWN_ACTIVE',
          message: `Please wait ${remainingSeconds} seconds before requesting a new verification code.`,
          destination: targetEmail,
          remainingSeconds
        });
      }
    }

    // Invalidate prior unused OTPs for this resume
    if (ResumeOTP.updateMany) {
      await ResumeOTP.updateMany(
        { userId: req.user._id, resumeId: resume._id, isUsed: false },
        { isUsed: true }
      );
    }

    // Generate secure 6-digit numeric OTP and SHA-256 hash
    const rawOTP = generateSecureOTP(6);
    const otpHash = hashOTP(rawOTP);

    const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000);
    const resendCooldownUntil = new Date(now.getTime() + OTP_RESEND_COOLDOWN_SECONDS * 1000);

    await ResumeOTP.create({
      userId: req.user._id,
      resumeId: resume._id,
      resumeVersion: targetVersion,
      email: targetEmail.toLowerCase(),
      otpHash,
      expiresAt,
      resendCooldownUntil,
      attemptCount: 0,
      maxAttempts: MAX_OTP_ATTEMPTS,
      isUsed: false,
      isLocked: false,
      isVerified: false,
      isConsumed: false,
      action: 'RESUME_PAID_DOWNLOAD'
    });

    // Dispatch OTP through delivery service (captured in testDeliveryInbox)
    const delivery = await sendResumeOTP({
      destination: targetEmail,
      otp: rawOTP,
      resumeTitle: resume.title
    });

    if (delivery?.attemptedRealDelivery && !delivery.delivered) {
      return res.status(502).json({
        success: false,
        code: 'EMAIL_DELIVERY_FAILED',
        message: 'Failed to send resume verification OTP email. Please try again later.'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Verification OTP sent to your registered email address.',
      destination: targetEmail,
      version: targetVersion,
      expiresAt,
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS
    });
  } catch (error) {
    console.error('Error requesting resume OTP:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to request resume verification OTP.',
      error: error.message
    });
  }
};

/**
 * 2. Verify Email OTP & Issue Verification Token
 * @route POST /api/resumes/:id/otp/verify
 */
exports.verifyResumeOTP = async (req, res) => {
  try {
    const resume = await Resume.findById(req.params.id);

    if (!resume) {
      return res.status(404).json({
        success: false,
        message: 'Resume not found.'
      });
    }

    // Ownership check
    if (resume.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        code: 'RESUME_ACCESS_DENIED',
        message: 'Access denied: You do not own this resume.'
      });
    }

    const { otp } = req.body || {};
    if (!otp || String(otp).trim().length !== 6) {
      return res.status(400).json({
        success: false,
        message: 'A valid 6-digit verification code is required.'
      });
    }

    const now = new Date();

    // Find latest active OTP record for this user and resume
    let otpRecord = null;
    if (ResumeOTP.findOne) {
      const q = ResumeOTP.findOne({
        userId: req.user._id,
        resumeId: resume._id,
        isUsed: false
      });
      if (q.sort) q.sort({ createdAt: -1 });
      otpRecord = await q;
    }

    if (!otpRecord) {
      return res.status(400).json({
        success: false,
        code: 'NO_ACTIVE_OTP',
        message: 'No active verification code found. Please request a new OTP.'
      });
    }

    // Check if locked
    if (otpRecord.isLocked || otpRecord.attemptCount >= otpRecord.maxAttempts) {
      return res.status(403).json({
        success: false,
        code: 'OTP_LOCKED',
        message: 'This verification code is locked due to too many failed attempts. Please request a new OTP.'
      });
    }

    // Check if expired
    if (now > new Date(otpRecord.expiresAt)) {
      return res.status(400).json({
        success: false,
        code: 'OTP_EXPIRED',
        message: 'Verification code has expired. Please request a new OTP.'
      });
    }

    // Check hash match
    const candidateHash = hashOTP(String(otp).trim());
    if (candidateHash !== otpRecord.otpHash) {
      otpRecord.attemptCount += 1;
      if (otpRecord.attemptCount >= otpRecord.maxAttempts) {
        otpRecord.isLocked = true;
      }

      if (typeof otpRecord.save === 'function') {
        await otpRecord.save();
      } else if (ResumeOTP.findByIdAndUpdate) {
        await ResumeOTP.findByIdAndUpdate(otpRecord._id, {
          attemptCount: otpRecord.attemptCount,
          isLocked: otpRecord.isLocked
        });
      }

      const remainingAttempts = Math.max(0, otpRecord.maxAttempts - otpRecord.attemptCount);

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

    // OTP Verified! Mark used and generate bound verification token valid for 30 minutes
    const verificationToken = `tok_res_${crypto.randomBytes(20).toString('hex')}`;
    const tokenExpiry = new Date(now.getTime() + 30 * 60 * 1000);

    otpRecord.isUsed = true;
    otpRecord.isVerified = true;
    otpRecord.isConsumed = false;
    otpRecord.verificationToken = verificationToken;
    otpRecord.verificationTokenExpiresAt = tokenExpiry;

    if (typeof otpRecord.save === 'function') {
      await otpRecord.save();
    } else if (ResumeOTP.findByIdAndUpdate) {
      await ResumeOTP.findByIdAndUpdate(otpRecord._id, {
        isUsed: true,
        isVerified: true,
        isConsumed: false,
        verificationToken,
        verificationTokenExpiresAt: tokenExpiry
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Email identity verified successfully. You may now proceed to payment.',
      verificationToken,
      version: otpRecord.resumeVersion || resume.version,
      expiresAt: tokenExpiry
    });
  } catch (error) {
    console.error('Error verifying resume OTP:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to verify OTP.',
      error: error.message
    });
  }
};

/**
 * 3. Create ₹50 Razorpay payment order for resume generation
 * Requires verified email OTP token (anti-bypass rule)
 * @route POST /api/resumes/:id/payment/create-order
 */
exports.createResumePaymentOrder = async (req, res) => {
  try {
    const resume = await Resume.findById(req.params.id);

    if (!resume) {
      return res.status(404).json({
        success: false,
        message: 'Resume not found.'
      });
    }

    // Ownership check (IDOR guard)
    if (resume.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        code: 'RESUME_ACCESS_DENIED',
        message: 'Access denied: You do not own this resume.'
      });
    }

    const { verificationToken, version, amount: reqAmount, amountInPaise: reqPaise, currency: reqCurrency } = req.body || {};
    if (reqAmount !== undefined && Number(reqAmount) !== RESUME_DOWNLOAD_PRICE_INR) {
      return res.status(400).json({
        success: false,
        code: 'AMOUNT_MISMATCH',
        message: `Resume payment amount must be ₹${RESUME_DOWNLOAD_PRICE_INR}.`
      });
    }
    if (reqPaise !== undefined && Number(reqPaise) !== RESUME_DOWNLOAD_PRICE_PAISE) {
      return res.status(400).json({
        success: false,
        code: 'AMOUNT_MISMATCH',
        message: 'Submitted amountInPaise does not match ₹50 resume fee.'
      });
    }
    if (reqCurrency !== undefined && String(reqCurrency).toUpperCase() !== 'INR') {
      return res.status(400).json({
        success: false,
        code: 'CURRENCY_MISMATCH',
        message: 'Only INR currency is supported for resume payments.'
      });
    }
    const targetVersion = version !== undefined && version !== null ? parseInt(version, 10) : (resume.version || 1);

    if (isNaN(targetVersion) || targetVersion < 1) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_VERSION',
        message: 'A valid numeric resume version is required.'
      });
    }

    // Verify target version exists either as current version or in historical snapshots
    if (targetVersion > resume.version) {
      return res.status(404).json({
        success: false,
        code: 'VERSION_NOT_FOUND',
        message: `Resume version ${targetVersion} does not exist.`
      });
    }

    // Check if target version is already successfully paid (prevent duplicate charges)
    if (ResumePayment.findOne) {
      const existingPayment = await ResumePayment.findOne({
        userId: req.user._id,
        resumeId: resume._id,
        resumeVersion: targetVersion,
        status: 'SUCCESS'
      });

      if (existingPayment) {
        return res.status(200).json({
          success: true,
          alreadyPaid: true,
          message: `Resume version ${targetVersion} is already paid and unlocked.`,
          payment: {
            id: existingPayment._id,
            orderId: existingPayment.orderId,
            status: existingPayment.status,
            amount: existingPayment.amount,
            version: existingPayment.resumeVersion,
            invoiceNumber: existingPayment.invoiceNumber
          },
          downloadUrl: `/api/resumes/${resume._id}/download-pdf?version=${targetVersion}`
        });
      }
    }

    if (!verificationToken) {
      return res.status(403).json({
        success: false,
        code: 'OTP_VERIFICATION_REQUIRED',
        message: 'Email OTP verification is required before initiating resume payment.'
      });
    }

    // Validate verification token strictly bound to userId, resumeId, and action
    const now = new Date();
    let verifiedOTP = null;
    if (ResumeOTP.findOne) {
      verifiedOTP = await ResumeOTP.findOne({
        userId: req.user._id,
        resumeId: resume._id,
        verificationToken,
        action: 'RESUME_PAID_DOWNLOAD'
      });
    }

    if (!verifiedOTP || !verifiedOTP.isVerified) {
      return res.status(403).json({
        success: false,
        code: 'INVALID_VERIFICATION_TOKEN',
        message: 'Invalid OTP verification token or token not bound to this resume.'
      });
    }

    // Check if consumed (single-use anti-replay)
    if (verifiedOTP.isConsumed) {
      return res.status(403).json({
        success: false,
        code: 'TOKEN_ALREADY_CONSUMED',
        message: 'This verification token has already been consumed for another payment order. Please request a new OTP.'
      });
    }

    // Check expiration
    if (now > new Date(verifiedOTP.verificationTokenExpiresAt)) {
      return res.status(403).json({
        success: false,
        code: 'EXPIRED_VERIFICATION_TOKEN',
        message: 'Verification token has expired. Please verify your email again.'
      });
    }

    // Check version binding (if bound to a specific version)
    if (verifiedOTP.resumeVersion && verifiedOTP.resumeVersion !== targetVersion) {
      return res.status(403).json({
        success: false,
        code: 'TOKEN_VERSION_MISMATCH',
        message: `Verification token was issued for resume version ${verifiedOTP.resumeVersion}, but payment order was requested for version ${targetVersion}.`
      });
    }

    // Create Razorpay payment order for exactly ₹50
    const receipt = `rcpt_res_${resume._id.toString().slice(-6)}_v${targetVersion}_${Date.now()}`;
    const orderResult = await createOrder({
      amountInPaise: RESUME_DOWNLOAD_PRICE_PAISE,
      currency: 'INR',
      receipt,
      notes: {
        userId: req.user._id.toString(),
        resumeId: resume._id.toString(),
        resumeVersion: targetVersion,
        action: 'RESUME_PDF_DOWNLOAD'
      }
    });

    // Atomically consume token upon order creation
    verifiedOTP.isConsumed = true;
    verifiedOTP.consumedAt = now;
    verifiedOTP.consumedForOrderId = orderResult.order.id;

    if (typeof verifiedOTP.save === 'function') {
      await verifiedOTP.save();
    } else if (ResumeOTP.findByIdAndUpdate) {
      await ResumeOTP.findByIdAndUpdate(verifiedOTP._id, {
        isConsumed: true,
        consumedAt: now,
        consumedForOrderId: orderResult.order.id
      });
    }

    // Create pending ResumePayment record bound to version
    const payment = await ResumePayment.create({
      userId: req.user._id,
      resumeId: resume._id,
      resumeVersion: targetVersion,
      amount: RESUME_DOWNLOAD_PRICE_INR,
      amountInPaise: RESUME_DOWNLOAD_PRICE_PAISE,
      currency: 'INR',
      orderId: orderResult.order.id,
      status: 'PENDING',
      method: orderResult.gatewayMode === 'razorpay_sdk' ? 'razorpay' : 'razorpay_test',
      otpVerificationToken: verificationToken,
      downloadHistory: []
    });

    const testModeActive = shouldEmitSimulatedTestPayment();
    let testPaymentPayload = null;
    if (testModeActive) {
      const testPaymentId = `pay_res_test_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const testSignature = generateTestSignature(orderResult.order.id, testPaymentId);
      testPaymentPayload = {
        paymentId: testPaymentId,
        signature: testSignature
      };
    }

    return res.status(201).json({
      success: true,
      message: `₹50 Resume payment order created successfully for version ${targetVersion}.`,
      order: {
        id: orderResult.order.id,
        orderId: orderResult.order.id,
        amount: RESUME_DOWNLOAD_PRICE_INR,
        amountInPaise: RESUME_DOWNLOAD_PRICE_PAISE,
        currency: 'INR',
        keyId: orderResult.keyId || getPublicKeyId(),
        gatewayMode: orderResult.gatewayMode,
        resumeId: resume._id,
        version: targetVersion,
        ...(testPaymentPayload ? { testPayment: testPaymentPayload } : {})
      },
      verificationToken
    });
  } catch (error) {
    console.error('Error creating resume payment order:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create resume payment order.',
      error: error.message
    });
  }
};

/**
 * 4. Verify Razorpay payment signature & activate paid download
 * @route POST /api/resumes/:id/payment/verify
 */
exports.verifyResumePayment = async (req, res) => {
  try {
    const resume = await Resume.findById(req.params.id);

    if (!resume) {
      return res.status(404).json({
        success: false,
        message: 'Resume not found.'
      });
    }

    // Ownership check
    if (resume.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        code: 'RESUME_ACCESS_DENIED',
        message: 'Access denied: You do not own this resume.'
      });
    }

    const { orderId, paymentId, signature } = req.body || {};

    if (!orderId || !paymentId || !signature) {
      return res.status(400).json({
        success: false,
        code: 'MISSING_PAYMENT_PARAMETERS',
        message: 'Order ID, payment ID, and signature are required to verify payment.'
      });
    }

    const payment = await ResumePayment.findOne({ orderId });
    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Payment order not found.'
      });
    }

    // Ownership check on payment
    if (payment.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Payment record does not belong to the authenticated user.'
      });
    }

    // Verify payment is bound to this resume
    if (payment.resumeId.toString() !== resume._id.toString()) {
      return res.status(400).json({
        success: false,
        message: 'Payment order does not match this resume.'
      });
    }

    // Idempotency: If already verified, return successful activation without re-charging
    if (payment.status === 'SUCCESS') {
      return res.status(200).json({
        success: true,
        message: `Payment was previously verified. Version ${payment.resumeVersion} of ATS resume PDF is unlocked.`,
        payment: {
          id: payment._id,
          orderId: payment.orderId,
          paymentId: payment.paymentId,
          version: payment.resumeVersion,
          status: payment.status,
          amount: payment.amount,
          invoiceNumber: payment.invoiceNumber,
          paidAt: payment.paymentTime
        },
        downloadUrl: `/api/resumes/${resume._id}/download-pdf?version=${payment.resumeVersion}`
      });
    }

    // Cancelled orders cannot be verified after cancellation
    if (payment.status === 'CANCELLED' || payment.status === 'FAILED') {
      return res.status(400).json({
        success: false,
        code: 'ORDER_CANCELLED',
        message: `This payment order was ${payment.status}. Please create a new order.`
      });
    }

    // Prevent reusing the same Razorpay paymentId across distinct resume orders
    if (ResumePayment.findOne) {
      const replayPayment = await ResumePayment.findOne({ paymentId, status: 'SUCCESS' });
      if (replayPayment && replayPayment.orderId !== orderId) {
        return res.status(409).json({
          success: false,
          code: 'PAYMENT_ID_ALREADY_USED',
          message: 'This payment transaction ID has already been applied to another resume order.'
        });
      }
    }

    // Cryptographic signature verification using HMAC-SHA256
    const isSignatureValid = verifyPaymentSignature({
      orderId,
      paymentId,
      signature
    });

    if (!isSignatureValid) {
      payment.status = 'FAILED';
      payment.failureReason = 'INVALID_SIGNATURE';
      payment.paymentId = paymentId;
      payment.signature = signature;

      if (typeof payment.save === 'function') {
        await payment.save();
      } else if (ResumePayment.findByIdAndUpdate) {
        await ResumePayment.findByIdAndUpdate(payment._id, {
          status: 'FAILED',
          failureReason: 'INVALID_SIGNATURE',
          paymentId,
          signature
        });
      }

      return res.status(400).json({
        success: false,
        code: 'INVALID_PAYMENT_SIGNATURE',
        message: 'Payment verification failed: cryptographic signature mismatch.'
      });
    }

    // When Razorpay SDK client is active, confirm authoritative order, amount, currency & status with Razorpay API
    if (isLiveGatewayConfigured()) {
      const rzpPayment = await fetchPayment(paymentId);
      if (!rzpPayment) {
        return res.status(502).json({
          success: false,
          code: 'RAZORPAY_VERIFICATION_UNAVAILABLE',
          message: 'Could not verify payment status with Razorpay gateway.'
        });
      }
      if (
        rzpPayment.order_id !== payment.orderId ||
        Number(rzpPayment.amount) !== Number(payment.amountInPaise) ||
        String(rzpPayment.currency || '').toUpperCase() !== String(payment.currency || 'INR').toUpperCase()
      ) {
        return res.status(400).json({
          success: false,
          code: 'PAYMENT_AMOUNT_OR_ORDER_MISMATCH',
          message: 'Payment amount, currency, or order ID did not match ₹50 resume fee.'
        });
      }
      if (!['captured', 'authorized'].includes(String(rzpPayment.status).toLowerCase())) {
        return res.status(400).json({
          success: false,
          code: 'PAYMENT_NOT_CAPTURED',
          message: `Payment status '${rzpPayment.status}' cannot unlock resume PDF.`
        });
      }
    }

    // Valid Payment: Activate download for this exact resumeVersion and assign unique persistent invoice number
    const now = new Date();
    const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const prefix = `INV-RES-${yearMonth}-`;
    let maxSeq = invoiceCounter - 1;
    if (ResumePayment.find) {
      const existingSuccess = await ResumePayment.find({ status: 'SUCCESS' });
      for (const rec of existingSuccess || []) {
        if (rec.invoiceNumber && String(rec.invoiceNumber).startsWith(prefix)) {
          const seq = parseInt(String(rec.invoiceNumber).slice(prefix.length), 10);
          if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
        }
      }
    }
    const nextSeq = maxSeq + 1;
    invoiceCounter = nextSeq + 1;
    const invoiceNumber = `${prefix}${String(nextSeq).padStart(4, '0')}`;

    payment.status = 'SUCCESS';
    payment.paymentId = paymentId;
    payment.signature = signature;
    payment.paymentTime = now;
    payment.invoiceNumber = invoiceNumber;

    if (typeof payment.save === 'function') {
      await payment.save();
    } else if (ResumePayment.findByIdAndUpdate) {
      await ResumePayment.findByIdAndUpdate(payment._id, {
        status: 'SUCCESS',
        paymentId,
        signature,
        paymentTime: now,
        invoiceNumber
      });
    }

    // Version-aware resume unlock
    if (!Array.isArray(resume.paidVersions)) {
      resume.paidVersions = [];
    }
    if (!resume.paidVersions.includes(payment.resumeVersion)) {
      resume.paidVersions.push(payment.resumeVersion);
    }
    // If the payment is for the current version, mark paidDownloadActive
    if (resume.version === payment.resumeVersion) {
      resume.paidDownloadActive = true;
      resume.paidPaymentId = payment._id;
    }

    if (typeof resume.save === 'function') {
      await resume.save();
    } else if (Resume.findByIdAndUpdate) {
      await Resume.findByIdAndUpdate(resume._id, {
        paidVersions: resume.paidVersions,
        paidDownloadActive: resume.paidDownloadActive,
        paidPaymentId: resume.paidPaymentId
      });
    }

    return res.status(200).json({
      success: true,
      message: `Payment verified successfully. Version ${payment.resumeVersion} of ATS resume PDF unlocked.`,
      payment: {
        id: payment._id,
        orderId: payment.orderId,
        paymentId: payment.paymentId,
        version: payment.resumeVersion,
        status: payment.status,
        amount: payment.amount,
        invoiceNumber,
        paidAt: now
      },
      downloadUrl: `/api/resumes/${resume._id}/download-pdf?version=${payment.resumeVersion}`
    });
  } catch (error) {
    console.error('Error verifying resume payment:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to verify payment.',
      error: error.message
    });
  }
};

/**
 * 5. Record payment failure or user cancellation
 * @route POST /api/resumes/:id/payment/fail
 * @route POST /api/resumes/:id/payment/failure
 */
exports.handleResumePaymentFailure = async (req, res) => {
  try {
    const resume = await Resume.findById(req.params.id);
    if (!resume) {
      return res.status(404).json({
        success: false,
        message: 'Resume not found.'
      });
    }

    if (resume.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        code: 'RESUME_ACCESS_DENIED',
        message: 'Access denied: You do not own this resume.'
      });
    }

    const { orderId, status, failureReason } = req.body || {};

    if (!orderId) {
      return res.status(400).json({
        success: false,
        message: 'Order ID is required to record payment failure.'
      });
    }

    const payment = await ResumePayment.findOne({ orderId });
    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Payment order not found.'
      });
    }

    if (payment.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Payment record does not belong to the authenticated user.'
      });
    }

    if (payment.resumeId.toString() !== resume._id.toString()) {
      return res.status(400).json({
        success: false,
        message: 'Payment order does not match this resume.'
      });
    }

    if (payment.status === 'SUCCESS') {
      return res.status(400).json({
        success: false,
        code: 'CANNOT_FAIL_PAID_ORDER',
        message: 'Completed payment orders cannot be marked failed or cancelled.'
      });
    }

    payment.status = status === 'CANCELLED' ? 'CANCELLED' : 'FAILED';
    payment.failureReason = failureReason || 'Payment failed or cancelled by user';

    if (typeof payment.save === 'function') {
      await payment.save();
    } else if (ResumePayment.findByIdAndUpdate) {
      await ResumePayment.findByIdAndUpdate(payment._id, {
        status: payment.status,
        failureReason: payment.failureReason
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Payment failure recorded.',
      payment: {
        orderId: payment.orderId,
        status: payment.status,
        failureReason: payment.failureReason
      }
    });
  } catch (error) {
    console.error('Error handling resume payment failure:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to record payment failure.'
    });
  }
};

/**
 * 6. Generate & Download Paid ATS Resume PDF
 * Requires verified payment for the exact resume version before generating (anti-bypass rule)
 * @route GET /api/resumes/:id/download-pdf
 */
exports.downloadResumePDF = async (req, res) => {
  try {
    const resume = await Resume.findById(req.params.id);

    if (!resume) {
      return res.status(404).json({
        success: false,
        message: 'Resume not found.'
      });
    }

    // Ownership check (IDOR guard)
    if (resume.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        code: 'RESUME_ACCESS_DENIED',
        message: 'Access denied: You do not own this resume.'
      });
    }

    const requestedVersion = req.query.version !== undefined ? parseInt(req.query.version, 10) : (resume.version || 1);

    if (isNaN(requestedVersion) || requestedVersion < 1) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_VERSION',
        message: 'Invalid resume version requested.'
      });
    }

    // Check if verified payment exists for this exact resume version
    let successfulPayment = null;
    if (ResumePayment.findOne) {
      successfulPayment = await ResumePayment.findOne({
        userId: req.user._id,
        resumeId: resume._id,
        resumeVersion: requestedVersion,
        status: 'SUCCESS'
      });
    }

    if (!successfulPayment) {
      return res.status(402).json({
        success: false,
        code: 'PAYMENT_REQUIRED',
        message: `Premium ATS resume PDF generation requires a verified ₹50 payment for version ${requestedVersion}.`
      });
    }

    // Resolve exact version data to render
    let targetResumeData = null;
    if (requestedVersion === resume.version) {
      targetResumeData = resume;
    } else {
      // Look up version in historical snapshots
      const historicalSnapshot = Array.isArray(resume.versionHistory)
        ? resume.versionHistory.find((vh) => vh.version === requestedVersion)
        : null;

      if (!historicalSnapshot) {
        return res.status(404).json({
          success: false,
          code: 'VERSION_NOT_FOUND',
          message: `Snapshot for resume version ${requestedVersion} not found.`
        });
      }

      // Reconstruct resume data matching the historical snapshot
      const snap = historicalSnapshot.snapshot || {};
      targetResumeData = {
        title: snap.title || resume.title,
        targetRole: snap.targetRole || resume.targetRole,
        version: requestedVersion,
        personalInfo: snap.personalInfo || resume.personalInfo,
        summary: snap.summary || '',
        education: snap.education || [],
        skills: snap.skills || [],
        experience: snap.experience || [],
        projects: snap.projects || [],
        certifications: snap.certifications || [],
        achievements: snap.achievements || [],
        languages: snap.languages || [],
        customSections: snap.customSections || []
      };
    }

    // Generate ATS-compliant PDF buffer for the exact version
    const pdfBuffer = generateATSResumePDF(targetResumeData);

    // Update download audit count & history
    successfulPayment.pdfGenerated = true;
    successfulPayment.pdfDownloadCount = (successfulPayment.pdfDownloadCount || 0) + 1;
    if (!Array.isArray(successfulPayment.downloadHistory)) {
      successfulPayment.downloadHistory = [];
    }
    successfulPayment.downloadHistory.push({
      downloadedAt: new Date(),
      ip: req.ip || req.connection?.remoteAddress || '',
      userAgent: req.headers['user-agent'] || '',
      version: requestedVersion
    });

    if (typeof successfulPayment.save === 'function') {
      await successfulPayment.save();
    } else if (ResumePayment.findByIdAndUpdate) {
      await ResumePayment.findByIdAndUpdate(successfulPayment._id, {
        pdfGenerated: true,
        pdfDownloadCount: successfulPayment.pdfDownloadCount,
        downloadHistory: successfulPayment.downloadHistory
      });
    }

    const cleanCandidateName = (targetResumeData.personalInfo?.fullName || 'Candidate')
      .replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `${cleanCandidateName}_Resume_v${requestedVersion}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);

    return res.status(200).send(pdfBuffer);
  } catch (error) {
    console.error('Error generating resume PDF:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to generate ATS resume PDF.',
      error: error.message
    });
  }
};

/**
 * 7. Get user's resume payment & download transaction history
 * @route GET /api/resumes/payments/history
 */
exports.getResumePaymentHistory = async (req, res) => {
  try {
    let payments = [];
    if (ResumePayment.find) {
      const q = ResumePayment.find({ userId: req.user._id });
      if (q.sort) q.sort({ createdAt: -1 });
      payments = await q;
    }

    const resumeTitleMap = {};
    if (Resume.find) {
      const userResumes = await Resume.find({ userId: req.user._id });
      for (const r of userResumes || []) {
        resumeTitleMap[r._id.toString()] = r.title;
      }
    }

    const history = payments.map((p) => ({
      id: p._id,
      resumeId: p.resumeId,
      resumeTitle: resumeTitleMap[p.resumeId?.toString()] || 'Deleted Resume',
      version: p.resumeVersion,
      amount: p.amount,
      currency: p.currency,
      orderId: p.orderId,
      paymentId: p.paymentId,
      status: p.status,
      failureReason: p.failureReason,
      invoiceNumber: p.invoiceNumber,
      paymentTime: p.paymentTime || p.createdAt,
      pdfGenerated: p.pdfGenerated,
      pdfDownloadCount: p.pdfDownloadCount,
      downloadHistory: Array.isArray(p.downloadHistory) ? p.downloadHistory : []
    }));

    return res.status(200).json({
      success: true,
      count: history.length,
      history
    });
  } catch (error) {
    console.error('Error fetching resume payment history:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve resume payment history.'
    });
  }
};

/**
 * 8. Retrieve / Download PDF Invoice for any historical resume payment (strict ownership check)
 * @route GET /api/resumes/payments/:paymentId/invoice
 */
exports.downloadResumePaymentInvoice = async (req, res) => {
  try {
    const payment = await ResumePayment.findById(req.params.paymentId);
    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Resume payment record not found.'
      });
    }

    if (payment.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Access denied: You are not authorized to access this invoice.'
      });
    }

    if (payment.status !== 'SUCCESS') {
      return res.status(400).json({
        success: false,
        message: 'Invoices are only issued for successful payments.'
      });
    }

    const { buildInvoicePDFBuffer } = require('../services/invoiceService');
    const resume = await Resume.findById(payment.resumeId);
    const syntheticInvoice = {
      invoiceId: payment.invoiceNumber || `INV-RES-${payment._id.toString().slice(-6).toUpperCase()}`,
      invoiceDate: payment.paymentTime || payment.createdAt,
      invoiceDateIST: new Date(payment.paymentTime || payment.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST',
      user: {
        id: req.user._id,
        name: req.user.name || 'Candidate',
        email: req.user.email,
        mobile: req.user.mobile || ''
      },
      plan: {
        id: 'RESUME_UNLOCK',
        name: `ATS Resume PDF (${resume?.title || 'Resume'} v${payment.resumeVersion})`,
        monthlyLimit: '1 Version Unlock'
      },
      amount: payment.amount,
      currency: payment.currency || 'INR',
      paymentDetails: {
        orderId: payment.orderId,
        paymentId: payment.paymentId,
        method: 'razorpay_test',
        status: 'PAID'
      },
      billingPeriod: {
        start: payment.paymentTime || payment.createdAt,
        end: payment.paymentTime || payment.createdAt
      },
      notes: 'UPVANTA Premium ATS Resume Unlock Receipt.'
    };

    const pdfBuffer = buildInvoicePDFBuffer(syntheticInvoice);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="UPVANTA-Resume-Invoice-${syntheticInvoice.invoiceId}.pdf"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.status(200).send(pdfBuffer);
  } catch (error) {
    console.error('Error downloading resume invoice PDF:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to generate resume invoice PDF.'
    });
  }
};
