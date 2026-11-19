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
  verifyPaymentSignature,
  generateTestSignature,
  getPublicKeyId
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

    const now = new Date();

    // Check for existing active unexpired OTP to enforce resend cooldown
    if (ResumeOTP.findOne) {
      const activeOTP = await ResumeOTP.findOne({
        userId: req.user._id,
        resumeId: resume._id,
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
      email: targetEmail.toLowerCase(),
      otpHash,
      expiresAt,
      resendCooldownUntil,
      attemptCount: 0,
      maxAttempts: MAX_OTP_ATTEMPTS,
      isUsed: false,
      isLocked: false,
      isVerified: false,
      action: 'RESUME_PAID_DOWNLOAD'
    });

    // Dispatch OTP through delivery service (captured in testDeliveryInbox)
    await sendResumeOTP({
      destination: targetEmail,
      otp: rawOTP,
      resumeTitle: resume.title
    });

    return res.status(200).json({
      success: true,
      message: 'Verification OTP sent to your registered email address.',
      destination: targetEmail,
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
    otpRecord.verificationToken = verificationToken;
    otpRecord.verificationTokenExpiresAt = tokenExpiry;

    if (typeof otpRecord.save === 'function') {
      await otpRecord.save();
    } else if (ResumeOTP.findByIdAndUpdate) {
      await ResumeOTP.findByIdAndUpdate(otpRecord._id, {
        isUsed: true,
        isVerified: true,
        verificationToken,
        verificationTokenExpiresAt: tokenExpiry
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Email identity verified successfully. You may now proceed to payment.',
      verificationToken,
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

    // Ownership check
    if (resume.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        code: 'RESUME_ACCESS_DENIED',
        message: 'Access denied: You do not own this resume.'
      });
    }

    const { verificationToken } = req.body || {};

    if (!verificationToken) {
      return res.status(403).json({
        success: false,
        code: 'OTP_VERIFICATION_REQUIRED',
        message: 'Email OTP verification is required before initiating resume payment.'
      });
    }

    // Validate verification token
    const now = new Date();
    let verifiedOTP = null;
    if (ResumeOTP.findOne) {
      verifiedOTP = await ResumeOTP.findOne({
        userId: req.user._id,
        resumeId: resume._id,
        verificationToken,
        isVerified: true,
        verificationTokenExpiresAt: { $gt: now }
      });
    }

    if (!verifiedOTP) {
      return res.status(403).json({
        success: false,
        code: 'INVALID_VERIFICATION_TOKEN',
        message: 'Invalid or expired OTP verification token. Please verify your email again.'
      });
    }

    // Create Razorpay payment order for exactly ₹50
    const receipt = `rcpt_res_${resume._id.toString().slice(-6)}_${Date.now()}`;
    const orderResult = await createOrder({
      amountInPaise: RESUME_DOWNLOAD_PRICE_PAISE,
      currency: 'INR',
      receipt,
      notes: {
        userId: req.user._id.toString(),
        resumeId: resume._id.toString(),
        resumeVersion: resume.version,
        action: 'RESUME_PDF_DOWNLOAD'
      }
    });

    // Create pending ResumePayment record
    const payment = await ResumePayment.create({
      userId: req.user._id,
      resumeId: resume._id,
      resumeVersion: resume.version,
      amount: RESUME_DOWNLOAD_PRICE_INR,
      amountInPaise: RESUME_DOWNLOAD_PRICE_PAISE,
      currency: 'INR',
      orderId: orderResult.order.id,
      status: 'PENDING',
      otpVerificationToken: verificationToken
    });

    // Generate precalculated test signature payload for sandbox/test modal
    const testPaymentId = `pay_res_test_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const testSignature = generateTestSignature(orderResult.order.id, testPaymentId);

    return res.status(201).json({
      success: true,
      message: '₹50 Resume payment order created successfully.',
      order: {
        id: orderResult.order.id,
        orderId: orderResult.order.id,
        amount: RESUME_DOWNLOAD_PRICE_INR,
        amountInPaise: RESUME_DOWNLOAD_PRICE_PAISE,
        currency: 'INR',
        keyId: getPublicKeyId(),
        resumeId: resume._id,
        version: resume.version,
        testPayment: {
          paymentId: testPaymentId,
          signature: testSignature
        }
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

    // Idempotency: If already verified, return successful activation without re-charging
    if (payment.status === 'SUCCESS') {
      return res.status(200).json({
        success: true,
        message: 'Payment was previously verified. Premium ATS resume PDF is unlocked.',
        payment: {
          id: payment._id,
          orderId: payment.orderId,
          paymentId: payment.paymentId,
          status: payment.status,
          amount: payment.amount,
          invoiceNumber: payment.invoiceNumber,
          paidAt: payment.paymentTime
        },
        downloadUrl: `/api/resumes/${resume._id}/download-pdf`
      });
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

    // Valid Payment: Activate download and assign unique invoice number
    const now = new Date();
    const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const invoiceNumber = `INV-RES-${yearMonth}-${String(invoiceCounter++).padStart(4, '0')}`;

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

    // Mark resume as paid
    resume.paidDownloadActive = true;
    resume.paidPaymentId = payment._id;

    if (typeof resume.save === 'function') {
      await resume.save();
    } else if (Resume.findByIdAndUpdate) {
      await Resume.findByIdAndUpdate(resume._id, {
        paidDownloadActive: true,
        paidPaymentId: payment._id
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Payment verified successfully. Premium ATS resume PDF unlocked.',
      payment: {
        id: payment._id,
        orderId: payment.orderId,
        paymentId: payment.paymentId,
        status: payment.status,
        amount: payment.amount,
        invoiceNumber,
        paidAt: now
      },
      downloadUrl: `/api/resumes/${resume._id}/download-pdf`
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
 * Requires verified payment before generating (anti-bypass rule)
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

    // Check if verified payment exists for this resume
    let successfulPayment = null;
    if (ResumePayment.findOne) {
      successfulPayment = await ResumePayment.findOne({
        userId: req.user._id,
        resumeId: resume._id,
        status: 'SUCCESS'
      });
    }

    if (!successfulPayment && !resume.paidDownloadActive) {
      return res.status(402).json({
        success: false,
        code: 'PAYMENT_REQUIRED',
        message: 'Premium ATS resume PDF generation requires a verified ₹50 payment and email OTP verification.'
      });
    }

    // Generate ATS-compliant PDF buffer
    const pdfBuffer = generateATSResumePDF(resume);

    // Update download audit count
    if (successfulPayment) {
      successfulPayment.pdfGenerated = true;
      successfulPayment.pdfDownloadCount = (successfulPayment.pdfDownloadCount || 0) + 1;
      if (typeof successfulPayment.save === 'function') {
        await successfulPayment.save();
      } else if (ResumePayment.findByIdAndUpdate) {
        await ResumePayment.findByIdAndUpdate(successfulPayment._id, {
          pdfGenerated: true,
          pdfDownloadCount: successfulPayment.pdfDownloadCount
        });
      }
    }

    const cleanCandidateName = (resume.personalInfo?.fullName || 'Candidate')
      .replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `${cleanCandidateName}_Resume_v${resume.version || 1}.pdf`;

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

    const history = payments.map((p) => ({
      id: p._id,
      resumeId: p.resumeId,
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
      pdfDownloadCount: p.pdfDownloadCount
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
