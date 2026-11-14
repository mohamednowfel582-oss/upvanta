const express = require('express');
const router = express.Router();

const { register, login, getMe, changePassword } = require('../controllers/authController');
const {
  requestPasswordResetOTP,
  verifyOTPAndResetPassword,
  getPasswordResetHistory
} = require('../controllers/forgotPasswordController');

const { protect } = require('../middleware/authMiddleware');
const { forgotPasswordLimiter, verifyOTPLimiter } = require('../middleware/rateLimiter');

// Standard Authentication Routes
router.post('/register', register);
router.post('/login', login);
router.get('/me', protect, getMe);
router.post('/change-password', protect, changePassword);

// Module 2: Forgot Password & Secure OTP Verification Routes
router.post('/forgot-password/request', forgotPasswordLimiter, requestPasswordResetOTP);
router.post('/forgot-password/verify', verifyOTPLimiter, verifyOTPAndResetPassword);
router.get('/forgot-password/history', protect, getPasswordResetHistory);

module.exports = router;
