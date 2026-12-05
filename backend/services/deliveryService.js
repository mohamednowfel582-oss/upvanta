/**
 * Delivery service for dispatching OTPs and temporary passwords
 * securely to verified email or mobile channels.
 *
 * In production, integrates with Nodemailer / SendGrid for email
 * and Twilio / AWS SNS for mobile SMS.
 */

// In-memory test delivery inbox for automated test assertions
const testDeliveryInbox = [];

/**
 * Deliver secure OTP to user's registered channel
 */
async function sendOTP({ destination, resetMethod, otp }) {
  const deliveryRecord = {
    type: 'OTP',
    destination,
    resetMethod,
    otp, // captured for test suites
    dispatchedAt: new Date()
  };

  testDeliveryInbox.push(deliveryRecord);

  if (process.env.NODE_ENV !== 'test') {
    console.log(`[DELIVERY SERVICE] [DEV] Secure OTP dispatched to ${resetMethod} (${maskDestination(destination)}): ${otp}`);
  }

  return { success: true };
}

/**
 * Deliver temporary password strictly through verified channel (Rule 12)
 */
async function sendTemporaryPassword({ destination, resetMethod, tempPassword }) {
  const deliveryRecord = {
    type: 'TEMP_PASSWORD',
    destination,
    resetMethod,
    tempPassword, // captured for test suites
    dispatchedAt: new Date()
  };

  testDeliveryInbox.push(deliveryRecord);

  if (process.env.NODE_ENV !== 'test') {
    console.log(
      `[DELIVERY SERVICE] [DEV] Temporary password dispatched to verified ${resetMethod} (${maskDestination(
        destination
      )}): ${tempPassword}`
    );
  }

  return { success: true };
}

/**
 * Helper to mask destination for logging safety
 */
function maskDestination(str) {
  if (!str) return '****';
  if (str.includes('@')) {
    const [name, domain] = str.split('@');
    return `${name.slice(0, 2)}***@${domain}`;
  }
  return `${str.slice(0, 3)}****${str.slice(-2)}`;
}

/**
 * Deliver subscription invoice to user's registered email
 */
async function sendInvoiceEmail({ destination, invoice }) {
  const deliveryRecord = {
    type: 'INVOICE',
    destination,
    invoiceId: invoice.invoiceId,
    invoice,
    dispatchedAt: new Date()
  };

  testDeliveryInbox.push(deliveryRecord);

  if (process.env.NODE_ENV !== 'test') {
    console.log(
      `[DELIVERY SERVICE] [DEV] Subscription Invoice ${invoice.invoiceId} (${invoice.plan.name} Tier - ₹${invoice.amount}) dispatched to ${maskDestination(destination)}`
    );
  }

  return { success: true };
}

/**
 * Deliver resume generation verification OTP to user's registered email
 */
async function sendResumeOTP({ destination, otp, resumeTitle }) {
  const deliveryRecord = {
    type: 'RESUME_OTP',
    channel: 'EMAIL',
    destination,
    otp,
    resumeTitle: resumeTitle || 'Resume',
    dispatchedAt: new Date()
  };

  testDeliveryInbox.push(deliveryRecord);

  if (process.env.NODE_ENV !== 'test') {
    console.log(
      `[DELIVERY SERVICE] [DEV] Resume Verification OTP dispatched to email (${maskDestination(destination)}) for "${resumeTitle}": ${otp}`
    );
  }

  return { success: true };
}

/**
 * Deliver French language verification OTP to user's registered email
 */
async function sendLanguageOTP({ destination, otp, languageName = 'French' }) {
  const deliveryRecord = {
    type: 'LANGUAGE_OTP',
    channel: 'EMAIL',
    destination,
    otp,
    languageCode: 'fr',
    languageName,
    dispatchedAt: new Date()
  };

  testDeliveryInbox.push(deliveryRecord);

  if (process.env.NODE_ENV !== 'test') {
    console.log(
      `[DELIVERY SERVICE] [DEV] Language Switch OTP dispatched to email (${maskDestination(destination)}) for ${languageName}: ${otp}`
    );
  }

  return { success: true };
}

/**
 * Deliver Chrome login security verification OTP to user's registered email
 */
async function sendLoginOTP({ destination, otp, deviceName = 'Google Chrome', ipAddress = '', location = '' }) {
  const deliveryRecord = {
    type: 'CHROME_LOGIN_OTP',
    channel: 'EMAIL',
    destination,
    otp,
    deviceName,
    ipAddress,
    location,
    dispatchedAt: new Date()
  };

  testDeliveryInbox.push(deliveryRecord);

  if (process.env.NODE_ENV !== 'test') {
    console.log(
      `[DELIVERY SERVICE] [DEV] Chrome Login Security OTP dispatched to email (${maskDestination(destination)}) for "${deviceName}": ${otp}`
    );
  }

  return { success: true };
}

/**
 * Get test delivery inbox (used by automated tests)
 */
function getTestDeliveryInbox() {
  return testDeliveryInbox;
}

/**
 * Clear test delivery inbox
 */
function clearTestDeliveryInbox() {
  testDeliveryInbox.length = 0;
}

module.exports = {
  sendOTP,
  sendTemporaryPassword,
  sendInvoiceEmail,
  sendResumeOTP,
  sendLanguageOTP,
  sendLoginOTP,
  getTestDeliveryInbox,
  clearTestDeliveryInbox,
  maskDestination
};
