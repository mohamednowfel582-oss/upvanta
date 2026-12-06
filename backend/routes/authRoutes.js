const express = require('express');
const router = express.Router();

const { register, login, logout, getMe, changePassword, devResetPassword } = require('../controllers/authController');
const {
  requestPasswordResetOTP,
  resendPasswordResetOTP,
  verifyOTPAndResetPassword,
  getPasswordResetHistory
} = require('../controllers/forgotPasswordController');
const {
  requestChromeLoginOTP,
  verifyChromeLoginOTP
} = require('../controllers/securityController');

const {
  getGoogleAuthStatus,
  initiateGoogleAuth,
  handleGoogleCallback,
  exchangeGoogleCallbackCode,
  loginWithGoogleToken
} = require('../controllers/googleAuthController');

const { protect } = require('../middleware/authMiddleware');
const { forgotPasswordLimiter, verifyOTPLimiter, loginLimiter, registerLimiter } = require('../middleware/rateLimiter');

// Standard Authentication Routes
router.post('/register', registerLimiter, register);
router.post('/login', loginLimiter, login);
router.post('/logout', protect, logout);
router.get('/me', protect, getMe);
router.post('/change-password', protect, changePassword);

// Continue with Google (OAuth 2.0 & ID Token Verification)
router.get('/google/status', getGoogleAuthStatus);
router.get('/google', initiateGoogleAuth);
router.get('/google/callback', handleGoogleCallback);
router.post('/google/exchange', loginLimiter, exchangeGoogleCallbackCode);
router.post('/google/token', loginLimiter, loginWithGoogleToken);

// Module 6: Chrome Login Email OTP Endpoints
router.post('/chrome-otp/request', verifyOTPLimiter, requestChromeLoginOTP);
router.post('/chrome-otp/verify', verifyOTPLimiter, verifyChromeLoginOTP);

// Module 2: Forgot Password & Secure OTP Verification Routes
router.post('/forgot-password/request', forgotPasswordLimiter, requestPasswordResetOTP);
router.post('/forgot-password/resend', forgotPasswordLimiter, resendPasswordResetOTP);
router.post('/forgot-password/verify', verifyOTPLimiter, verifyOTPAndResetPassword);
router.get('/forgot-password/history', protect, getPasswordResetHistory);

// Dev Mode Delivery & Testing Helpers (for local frontend verification)
const { getTestDeliveryInbox } = require('../services/deliveryService');
if (process.env.NODE_ENV !== 'production') {
  router.post('/dev-reset-password', devResetPassword);
  router.get('/dev-inbox', (req, res) => {
    res.json({
      success: true,
      count: getTestDeliveryInbox().length,
      items: getTestDeliveryInbox().slice(-10)
    });
  });
}

module.exports = router;
