/**
 * VYLO Module 4: Resume Routes
 * Secure endpoints for resume CRUD, versioning, default selection, version history,
 * email OTP verification, ₹50 Razorpay payments, and ATS PDF generation.
 */

const express = require('express');
const router = express.Router();

const { protect } = require('../middleware/authMiddleware');
const { sensitiveActionLimiter } = require('../middleware/rateLimiter');
const resumeController = require('../controllers/resumeController');
const resumePaymentController = require('../controllers/resumePaymentController');

// All resume operations require authentication
router.use(protect);

// 1. Resume Collection & Global Operations
router.route('/')
  .post(resumeController.createResume)
  .get(resumeController.getResumes);

// 2. Resume Payments Global History (must precede /:id)
router.get('/payments/history', resumePaymentController.getResumePaymentHistory);
router.get('/payments/:paymentId/invoice', resumePaymentController.downloadResumePaymentInvoice);

// 3. Single Resume Operations
router.route('/:id')
  .get(resumeController.getResumeById)
  .put(resumeController.updateResume)
  .delete(resumeController.deleteResume);

// 4. Default Resume Selection & History
router.put('/:id/default', resumeController.setDefaultResume);
router.get('/:id/history', resumeController.getResumeHistory);

// 5. Email OTP Verification for Paid Actions
router.post('/:id/otp/request', sensitiveActionLimiter, resumePaymentController.requestResumeOTP);
router.post('/:id/otp/verify', sensitiveActionLimiter, resumePaymentController.verifyResumeOTP);

// 6. ₹50 Razorpay Payment Workflow
router.post('/:id/payment/create-order', resumePaymentController.createResumePaymentOrder);
router.post('/:id/payment/verify', resumePaymentController.verifyResumePayment);
router.post('/:id/payment/fail', resumePaymentController.handleResumePaymentFailure);
router.post('/:id/payment/failure', resumePaymentController.handleResumePaymentFailure);

// 7. Paid ATS PDF Generation & Download
router.get('/:id/download-pdf', resumePaymentController.downloadResumePDF);

module.exports = router;
