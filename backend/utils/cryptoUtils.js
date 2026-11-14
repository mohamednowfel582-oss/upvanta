const crypto = require('crypto');

/**
 * Generate a cryptographically secure numeric OTP
 * @param {number} length Default 6
 * @returns {string} 6-digit numeric OTP string
 */
function generateSecureOTP(length = 6) {
  const min = Math.pow(10, length - 1);
  const max = Math.pow(10, length);
  const otpNumber = crypto.randomInt(min, max);
  return otpNumber.toString();
}

/**
 * Hash OTP using SHA-256 for secure storage (never plaintext)
 * @param {string} otp
 * @returns {string} Hex-encoded SHA-256 hash
 */
function hashOTP(otp) {
  return crypto.createHash('sha256').update(String(otp).trim()).digest('hex');
}

/**
 * Generate a random temporary password containing ONLY uppercase and lowercase English letters
 * Requirement 10: "Generate a random temporary password containing only uppercase and lowercase English letters."
 * @param {number} length Default 12
 * @returns {string} Temporary password string [A-Za-z]
 */
function generateTemporaryPassword(length = 12) {
  const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  let tempPassword = '';
  for (let i = 0; i < length; i++) {
    const randomIndex = crypto.randomInt(0, charset.length);
    tempPassword += charset[randomIndex];
  }
  return tempPassword;
}

module.exports = {
  generateSecureOTP,
  hashOTP,
  generateTemporaryPassword
};
