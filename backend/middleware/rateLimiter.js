const rateLimit = require('express-rate-limit');

// Rate limiter for requesting password reset OTP
const forgotPasswordLimiter = process.env.NODE_ENV === 'test'
  ? (req, res, next) => next()
  : rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes window
      max: 10, // Max 10 requests per IP per window
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        message: 'Too many password reset requests from this IP. Please try again after 15 minutes.'
      }
    });

// Rate limiter for verifying OTP (prevents brute forcing)
const verifyOTPLimiter = process.env.NODE_ENV === 'test'
  ? (req, res, next) => next()
  : rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 15,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        message: 'Too many OTP verification attempts from this IP. Please try again later.'
      }
    });

// Rate limiter for login endpoints (prevents credential stuffing)
const loginLimiter = process.env.NODE_ENV === 'test'
  ? (req, res, next) => next()
  : rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 25,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        message: 'Too many login attempts from this IP. Please try again after 15 minutes.'
      }
    });

module.exports = {
  forgotPasswordLimiter,
  verifyOTPLimiter,
  loginLimiter
};
