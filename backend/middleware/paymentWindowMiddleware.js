/**
 * VYLO Module 3: Payment Window Enforcement Middleware
 * Validates that payment initiation and completion occur strictly within 5:00 AM - 11:45 AM IST.
 */

const { checkPaymentWindow } = require('../utils/timeWindow');

const enforcePaymentWindow = (req, res, next) => {
  // Allow test timestamp injection during automated test runs
  let checkDate = new Date();
  if (process.env.NODE_ENV === 'test') {
    const testHeader = req.headers['x-test-timestamp'] || req.headers['x-test-ist-time'];
    if (testHeader) {
      checkDate = new Date(testHeader);
    }
  }

  const windowCheck = checkPaymentWindow(checkDate);

  if (!windowCheck.isAllowed) {
    return res.status(403).json({
      success: false,
      code: 'PAYMENT_WINDOW_CLOSED',
      message: windowCheck.message,
      currentISTTime: windowCheck.currentISTTime,
      permittedWindow: windowCheck.permittedWindow
    });
  }

  req.paymentWindow = windowCheck;
  next();
};

module.exports = {
  enforcePaymentWindow
};
