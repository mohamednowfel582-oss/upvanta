/**
 * VYLO Module 6: Login Activity, Chrome OTP, Trusted Devices & Session Routes
 */

const express = require('express');
const router = express.Router();

const {
  requestChromeLoginOTP,
  verifyChromeLoginOTP,
  getLoginActivity,
  getCurrentDeviceInfo,
  getTrustedDevices,
  revokeTrustedDevice,
  getActiveSessions,
  revokeSession,
  logoutAllDevices
} = require('../controllers/securityController');

const { protect } = require('../middleware/authMiddleware');
const { verifyOTPLimiter } = require('../middleware/rateLimiter');

// Chrome Email OTP Flow (pre-session, attempt-bound + rate-limited)
router.post('/chrome-otp/request', verifyOTPLimiter, requestChromeLoginOTP);
router.post('/chrome-otp/verify', verifyOTPLimiter, verifyChromeLoginOTP);

// Login Activity History
router.get('/login-activity', protect, getLoginActivity);

// Current Device & Trusted Device Management
router.get('/devices/current', protect, getCurrentDeviceInfo);
router.get('/devices/trusted', protect, getTrustedDevices);
router.delete('/devices/trusted/:deviceId', protect, revokeTrustedDevice);
router.post('/devices/trusted/:deviceId/revoke', protect, revokeTrustedDevice);

// Active Session Management & Global Logout
router.get('/sessions', protect, getActiveSessions);
router.post('/sessions/logout-all', protect, logoutAllDevices);
router.delete('/sessions/:sessionId', protect, revokeSession);
router.post('/sessions/:sessionId/revoke', protect, revokeSession);

module.exports = router;
