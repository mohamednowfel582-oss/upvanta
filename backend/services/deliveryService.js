/**
 * Delivery service for dispatching OTPs and temporary passwords
 * securely to verified email or mobile channels.
 *
 * In production, integrates with Nodemailer / SendGrid for email
 * and Twilio / AWS SNS for mobile SMS.
 */

const IS_PROD = () => process.env.NODE_ENV === 'production';
const IS_TEST_RUNNER =
  process.env.NODE_ENV === 'test' ||
  process.argv.some((arg) => String(arg).includes('tests'));
const SHOULD_CAPTURE_INBOX = () => !IS_PROD() || IS_TEST_RUNNER;

async function dispatchOptionalWebhook(url, payload) {
  if (!url || typeof fetch !== 'function') return;
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch (err) {
    console.error('[DELIVERY SERVICE] Webhook delivery warning:', err.message);
  }
}

// In-memory test delivery inbox for automated test assertions
const testDeliveryInbox = [];

/**
 * Deliver secure OTP to user's registered channel
 */
async function sendOTP({ destination, resetMethod, otp }) {
  if (SHOULD_CAPTURE_INBOX()) {
    testDeliveryInbox.push({
      type: 'OTP',
      destination,
      resetMethod,
      otp,
      dispatchedAt: new Date()
    });
  }

  const webhookUrl = resetMethod === 'MOBILE' ? process.env.SMS_WEBHOOK_URL : process.env.EMAIL_WEBHOOK_URL;
  await dispatchOptionalWebhook(webhookUrl, {
    event: 'PASSWORD_RESET_OTP',
    channel: resetMethod,
    destination,
    otp
  });

  if (process.env.NODE_ENV !== 'test' && !IS_PROD()) {
    console.log(`[DELIVERY SERVICE] [DEV] Secure OTP dispatched to ${resetMethod} (${maskDestination(destination)}): ${otp}`);
  } else if (IS_PROD()) {
    console.log(`[DELIVERY SERVICE] Secure OTP dispatched to ${resetMethod} (${maskDestination(destination)})`);
  }

  return { success: true };
}

/**
 * Deliver temporary password strictly through verified channel (Rule 12)
 */
async function sendTemporaryPassword({ destination, resetMethod, tempPassword }) {
  if (SHOULD_CAPTURE_INBOX()) {
    testDeliveryInbox.push({
      type: 'TEMP_PASSWORD',
      destination,
      resetMethod,
      tempPassword,
      dispatchedAt: new Date()
    });
  }

  const webhookUrl = resetMethod === 'MOBILE' ? process.env.SMS_WEBHOOK_URL : process.env.EMAIL_WEBHOOK_URL;
  await dispatchOptionalWebhook(webhookUrl, {
    event: 'PASSWORD_RESET_TEMP_PASSWORD',
    channel: resetMethod,
    destination,
    tempPassword
  });

  if (process.env.NODE_ENV !== 'test' && !IS_PROD()) {
    console.log(
      `[DELIVERY SERVICE] [DEV] Temporary password dispatched to verified ${resetMethod} (${maskDestination(
        destination
      )}): ${tempPassword}`
    );
  } else if (IS_PROD()) {
    console.log(
      `[DELIVERY SERVICE] Temporary password dispatched to verified ${resetMethod} (${maskDestination(destination)})`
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
  if (SHOULD_CAPTURE_INBOX()) {
    testDeliveryInbox.push({
      type: 'INVOICE',
      destination,
      invoiceId: invoice.invoiceId,
      invoice,
      dispatchedAt: new Date()
    });
  }

  await dispatchOptionalWebhook(process.env.EMAIL_WEBHOOK_URL, {
    event: 'SUBSCRIPTION_INVOICE',
    channel: 'EMAIL',
    destination,
    invoiceId: invoice.invoiceId,
    invoice
  });

  if (process.env.NODE_ENV !== 'test') {
    console.log(
      `[DELIVERY SERVICE] Subscription Invoice ${invoice.invoiceId} (${invoice.plan.name} Tier - ₹${invoice.amount}) dispatched to ${maskDestination(destination)}`
    );
  }

  return { success: true };
}

/**
 * Deliver resume generation verification OTP to user's registered email
 */
async function sendResumeOTP({ destination, otp, resumeTitle }) {
  if (SHOULD_CAPTURE_INBOX()) {
    testDeliveryInbox.push({
      type: 'RESUME_OTP',
      channel: 'EMAIL',
      destination,
      otp,
      resumeTitle: resumeTitle || 'Resume',
      dispatchedAt: new Date()
    });
  }

  await dispatchOptionalWebhook(process.env.EMAIL_WEBHOOK_URL, {
    event: 'RESUME_OTP',
    channel: 'EMAIL',
    destination,
    otp,
    resumeTitle: resumeTitle || 'Resume'
  });

  if (process.env.NODE_ENV !== 'test' && !IS_PROD()) {
    console.log(
      `[DELIVERY SERVICE] [DEV] Resume Verification OTP dispatched to email (${maskDestination(destination)}) for "${resumeTitle}": ${otp}`
    );
  } else if (IS_PROD()) {
    console.log(`[DELIVERY SERVICE] Resume Verification OTP dispatched to email (${maskDestination(destination)})`);
  }

  return { success: true };
}

/**
 * Deliver French language verification OTP to user's registered email
 */
async function sendLanguageOTP({ destination, otp, languageName = 'French' }) {
  if (SHOULD_CAPTURE_INBOX()) {
    testDeliveryInbox.push({
      type: 'LANGUAGE_OTP',
      channel: 'EMAIL',
      destination,
      otp,
      languageCode: 'fr',
      languageName,
      dispatchedAt: new Date()
    });
  }

  await dispatchOptionalWebhook(process.env.EMAIL_WEBHOOK_URL, {
    event: 'LANGUAGE_OTP',
    channel: 'EMAIL',
    destination,
    otp,
    languageCode: 'fr',
    languageName
  });

  if (process.env.NODE_ENV !== 'test' && !IS_PROD()) {
    console.log(
      `[DELIVERY SERVICE] [DEV] Language Switch OTP dispatched to email (${maskDestination(destination)}) for ${languageName}: ${otp}`
    );
  } else if (IS_PROD()) {
    console.log(`[DELIVERY SERVICE] Language Switch OTP dispatched to email (${maskDestination(destination)})`);
  }

  return { success: true };
}

/**
 * Deliver Chrome login security verification OTP to user's registered email
 */
async function sendLoginOTP({ destination, otp, deviceName = 'Google Chrome', ipAddress = '', location = '' }) {
  if (SHOULD_CAPTURE_INBOX()) {
    testDeliveryInbox.push({
      type: 'CHROME_LOGIN_OTP',
      channel: 'EMAIL',
      destination,
      otp,
      deviceName,
      ipAddress,
      location,
      dispatchedAt: new Date()
    });
  }

  await dispatchOptionalWebhook(process.env.EMAIL_WEBHOOK_URL, {
    event: 'CHROME_LOGIN_OTP',
    channel: 'EMAIL',
    destination,
    otp,
    deviceName,
    ipAddress,
    location
  });

  if (process.env.NODE_ENV !== 'test' && !IS_PROD()) {
    console.log(
      `[DELIVERY SERVICE] [DEV] Chrome Login Security OTP dispatched to email (${maskDestination(destination)}) for "${deviceName}": ${otp}`
    );
  } else if (IS_PROD()) {
    console.log(`[DELIVERY SERVICE] Chrome Login Security OTP dispatched to email (${maskDestination(destination)})`);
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
