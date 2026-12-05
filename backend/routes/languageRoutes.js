/**
 * VYLO Module 5: Multi-Language Routes
 * Endpoints for supported languages, user/browser preferences, French OTP verification, and language history.
 */

const express = require('express');
const router = express.Router();

const { protect, optionalProtect } = require('../middleware/authMiddleware');
const { verifyOTPLimiter } = require('../middleware/rateLimiter');
const languageController = require('../controllers/languageController');

// 1. Public supported languages catalog
router.get('/', languageController.getSupportedLanguages);
router.get('/supported', languageController.getSupportedLanguages);

// 2. Get active language preference (user profile if signed in, or browser Accept-Language / query fallback)
router.get('/preference', optionalProtect, languageController.getLanguagePreference);

// 3. Protected routes (require valid JWT authentication)
router.put('/preference', protect, languageController.updateLanguagePreference);
router.post('/preference', protect, languageController.updateLanguagePreference);

// 4. French OTP Security Workflow
router.post('/french/otp/request', protect, verifyOTPLimiter, languageController.requestFrenchOTP);
router.post('/french/otp/verify', protect, verifyOTPLimiter, languageController.verifyFrenchOTP);

// 5. Auditable Language Switch History
router.get('/history', protect, languageController.getLanguageHistory);

module.exports = router;
