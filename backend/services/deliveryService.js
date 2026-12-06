/**
 * UPVANTA Delivery Service
 * Dispatches OTPs, temporary passwords, and invoices via:
 *   1. Resend Email API over HTTPS (port 443 — primary email transport)
 *   2. Optional SMTP fallback (Nodemailer) when Resend is not configured
 *   3. Optional transactional HTTP webhook (EMAIL_WEBHOOK_URL / SMS_WEBHOOK_URL)
 *   4. Local non-production dev-inbox (for automated tests & dev-inbox UI testing only)
 *
 * SECURITY: Never logs plaintext OTP codes, temporary passwords, API keys, or SMTP credentials to stdout.
 */

const { Resend } = require('resend');
const nodemailer = require('nodemailer');

const PLACEHOLDER_REGEX = /^(your_|replace_|<.*>$)/i;
const IS_PROD = () => process.env.NODE_ENV === 'production';
const IS_TEST_RUNNER =
  process.env.NODE_ENV === 'test' ||
  process.argv.some((arg) => String(arg).includes('tests'));
const SHOULD_CAPTURE_INBOX = () => !IS_PROD() || IS_TEST_RUNNER;

let customResendClientForTest = null;
let customEmailTransporterForTest = null;
const testDeliveryInbox = [];

function setResendClientForTest(client) {
  customResendClientForTest = client || null;
}

function setEmailTransporterForTest(transporter) {
  customEmailTransporterForTest = transporter || null;
}

function sanitizeProviderError(message, fallback = 'Email provider delivery failed') {
  const raw = String(message || fallback).trim() || fallback;
  return raw.replace(/\bre_[A-Za-z0-9_]+\b/g, 're_[REDACTED]');
}

function maskDestination(str) {
  if (!str) return '****';
  if (str.includes('@')) {
    const [name, domain] = str.split('@');
    return `${name.slice(0, 2)}***@${domain}`;
  }
  return `${str.slice(0, 3)}****${str.slice(-2)}`;
}

function getResendConfig() {
  const apiKey = String(process.env.RESEND_API_KEY || '').trim();
  const rawFrom = String(process.env.EMAIL_FROM || process.env.SMTP_FROM || '').trim();
  const from = rawFrom && !PLACEHOLDER_REGEX.test(rawFrom)
    ? rawFrom
    : 'UPVANTA Security <onboarding@resend.dev>';

  const isConfigured = Boolean(
    apiKey &&
    !PLACEHOLDER_REGEX.test(apiKey) &&
    /^re_/i.test(apiKey)
  );

  return { isConfigured, apiKey, from };
}

function getSmtpConfig() {
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '').trim();
  const host = String(process.env.SMTP_HOST || (user.toLowerCase().endsWith('@gmail.com') ? 'smtp.gmail.com' : '')).trim();
  const port = parseInt(process.env.SMTP_PORT || '465', 10);
  const secure = process.env.SMTP_SECURE !== undefined
    ? String(process.env.SMTP_SECURE).toLowerCase() === 'true'
    : port === 465;
  const from = String(process.env.EMAIL_FROM || process.env.SMTP_FROM || (user ? `UPVANTA Security <${user}>` : 'UPVANTA Security <no-reply@upvanta.com>')).trim();

  const isConfigured = Boolean(
    host &&
    user &&
    pass &&
    !PLACEHOLDER_REGEX.test(host) &&
    !PLACEHOLDER_REGEX.test(user) &&
    !PLACEHOLDER_REGEX.test(pass)
  );

  return { isConfigured, host, port, secure, user, pass, from };
}

function isEmailProviderConfigured() {
  if (customResendClientForTest || customEmailTransporterForTest) return true;
  if (getResendConfig().isConfigured) return true;
  if (getSmtpConfig().isConfigured) return true;
  const webhook = String(process.env.EMAIL_WEBHOOK_URL || '').trim();
  return Boolean(webhook && !PLACEHOLDER_REGEX.test(webhook));
}

function getActiveResendClient() {
  const cfg = getResendConfig();
  if (customResendClientForTest) {
    return { client: customResendClientForTest, from: cfg.from };
  }
  if (!cfg.isConfigured) return null;
  return { client: new Resend(cfg.apiKey), from: cfg.from };
}

function getActiveTransporter() {
  if (customEmailTransporterForTest) {
    return { transporter: customEmailTransporterForTest, from: getSmtpConfig().from };
  }
  const cfg = getSmtpConfig();
  if (!cfg.isConfigured) return null;

  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000
  });

  return { transporter, from: cfg.from };
}

async function dispatchOptionalWebhook(url, payload) {
  const cleanUrl = String(url || '').trim();
  if (!cleanUrl || PLACEHOLDER_REGEX.test(cleanUrl) || typeof fetch !== 'function') {
    return { attempted: false, delivered: false };
  }
  try {
    const response = await fetch(cleanUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!response.ok) {
      const errMsg = `Webhook endpoint responded with HTTP ${response.status}`;
      console.error('[DELIVERY SERVICE ERROR]', errMsg);
      return { attempted: true, delivered: false, error: errMsg };
    }
    return { attempted: true, delivered: true };
  } catch (err) {
    console.error('[DELIVERY SERVICE ERROR] Webhook delivery failed:', err.message);
    return { attempted: true, delivered: false, error: err.message };
  }
}

function getEmailProviderSummary() {
  const resendCfg = getResendConfig();
  const smtpCfg = getSmtpConfig();
  const webhook = String(process.env.EMAIL_WEBHOOK_URL || '').trim();
  const webhookConfigured = Boolean(webhook && !PLACEHOLDER_REGEX.test(webhook));

  if (customResendClientForTest || resendCfg.isConfigured) {
    return {
      configured: true,
      primaryTransport: 'resend',
      from: resendCfg.from,
      webhookConfigured
    };
  }
  if (customEmailTransporterForTest || smtpCfg.isConfigured) {
    return {
      configured: true,
      primaryTransport: 'smtp',
      from: smtpCfg.from,
      webhookConfigured
    };
  }
  if (webhookConfigured) {
    return {
      configured: true,
      primaryTransport: 'webhook',
      from: resendCfg.from,
      webhookConfigured: true
    };
  }
  return {
    configured: false,
    primaryTransport: 'dev_inbox_only',
    from: resendCfg.from,
    webhookConfigured: false
  };
}

async function dispatchEmail({ destination, subject, text, html, webhookEvent, webhookPayload }) {
  const resendActive = (!customEmailTransporterForTest || customResendClientForTest)
    ? getActiveResendClient()
    : null;
  const smtp = resendActive ? null : getActiveTransporter();

  let resendAttempted = false;
  let resendDelivered = false;
  let resendMessageId = null;
  let resendError = null;

  if (resendActive) {
    resendAttempted = true;
    try {
      const response = await resendActive.client.emails.send({
        from: resendActive.from,
        to: [destination],
        subject,
        text,
        html
      });

      if (response?.error) {
        resendError = sanitizeProviderError(
          response.error.message || response.error.name || 'Resend rejected email request'
        );
        console.error(
          `[DELIVERY SERVICE ERROR] Resend rejected ${webhookEvent} for ${maskDestination(destination)}: ${resendError}`
        );
      } else if (response?.data?.id) {
        resendDelivered = true;
        resendMessageId = response.data.id;
        if (process.env.NODE_ENV !== 'test') {
          console.log(
            `[DELIVERY SERVICE] Email (${webhookEvent}) accepted by Resend for ${maskDestination(destination)} (id: ${resendMessageId})`
          );
        }
      } else {
        resendError = 'Resend API returned no message id or error payload';
        console.error(
          `[DELIVERY SERVICE ERROR] Unexpected Resend response for ${webhookEvent} to ${maskDestination(destination)}`
        );
      }
    } catch (err) {
      resendError = sanitizeProviderError(err?.message, 'Resend HTTPS request failed');
      console.error(
        `[DELIVERY SERVICE ERROR] Resend request failed for ${webhookEvent} to ${maskDestination(destination)}: ${resendError}`
      );
    }
  }

  let smtpAttempted = false;
  let smtpDelivered = false;
  let smtpMessageId = null;
  let smtpError = null;

  if (!resendAttempted && smtp) {
    smtpAttempted = true;
    try {
      const info = await smtp.transporter.sendMail({
        from: smtp.from,
        to: destination,
        subject,
        text,
        html
      });
      smtpDelivered = true;
      smtpMessageId = info?.messageId || null;
      if (process.env.NODE_ENV !== 'test') {
        console.log(`[DELIVERY SERVICE] Email (${webhookEvent}) sent via SMTP to ${maskDestination(destination)}`);
      }
    } catch (err) {
      smtpError = sanitizeProviderError(err?.message, 'SMTP sendMail failed');
      console.error(
        `[DELIVERY SERVICE ERROR] SMTP failed for ${webhookEvent} to ${maskDestination(destination)}: ${smtpError}`
      );
    }
  }

  const webhookResult = await dispatchOptionalWebhook(process.env.EMAIL_WEBHOOK_URL, {
    event: webhookEvent,
    channel: 'EMAIL',
    destination,
    ...webhookPayload
  });

  const attemptedRealDelivery = resendAttempted || smtpAttempted || webhookResult.attempted;
  const delivered = resendDelivered || smtpDelivered || webhookResult.delivered;

  if (!attemptedRealDelivery) {
    const advisory = `[DELIVERY SERVICE ADVISORY] No RESEND_API_KEY, SMTP, or EMAIL_WEBHOOK_URL configured; ${webhookEvent} for ${maskDestination(destination)} queued only in local dev-inbox.`;
    if (IS_PROD()) {
      console.error(advisory);
    } else if (process.env.NODE_ENV !== 'test') {
      console.warn(advisory);
    }
  }

  const provider = resendDelivered
    ? 'resend'
    : smtpDelivered
      ? 'smtp'
      : webhookResult.delivered
        ? 'webhook'
        : resendAttempted
          ? 'resend_failed'
          : attemptedRealDelivery
            ? 'failed'
            : 'dev_inbox_only';

  return {
    success: !attemptedRealDelivery || delivered,
    delivered,
    attemptedRealDelivery,
    provider,
    messageId: resendMessageId || smtpMessageId || null,
    error: delivered ? null : (resendError || smtpError || webhookResult.error || null)
  };
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildOtpEmailTemplate({ title, subtitle, otp, detailsLines = [] }) {
  const detailsText = detailsLines.length ? `\n${detailsLines.join('\n')}\n` : '';
  const text = `${title}\n\n${subtitle}\n\nVerification Code: ${otp}\nValid for 10 minutes. Do not share this code with anyone.${detailsText}\n— UPVANTA Security`;

  const detailsHtml = detailsLines.length
    ? `<div style="margin-top:16px;padding:12px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;color:#475569;line-height:1.5;">${detailsLines
        .map((line) => `<div>${escapeHtml(line)}</div>`)
        .join('')}</div>`
    : '';

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:540px;margin:0 auto;padding:24px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;">
      <div style="font-size:20px;font-weight:800;color:#1769E0;margin-bottom:6px;">UPVANTA</div>
      <h2 style="margin:0 0 8px;font-size:18px;color:#0f172a;">${escapeHtml(title)}</h2>
      <p style="margin:0 0 18px;font-size:14px;color:#475569;line-height:1.5;">${escapeHtml(subtitle)}</p>
      <div style="padding:16px;text-align:center;background:#eff6ff;border:1px dashed #1769E0;border-radius:10px;">
        <div style="font-size:30px;font-weight:800;letter-spacing:8px;color:#0f172a;font-family:monospace;">${escapeHtml(otp)}</div>
      </div>
      <p style="margin:14px 0 0;font-size:13px;color:#64748b;">This code expires in <strong>10 minutes</strong> and can only be used once. If you did not request this verification, secure your account immediately.</p>
      ${detailsHtml}
    </div>
  `;

  return { text, html };
}

/**
 * Deliver password reset OTP via registered Email or Mobile SMS channel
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

  if (resetMethod === 'MOBILE') {
    const wh = await dispatchOptionalWebhook(process.env.SMS_WEBHOOK_URL, {
      event: 'PASSWORD_RESET_OTP',
      channel: 'MOBILE',
      destination,
      otp
    });
    if (process.env.NODE_ENV !== 'test') {
      console.log(`[DELIVERY SERVICE] Password reset SMS OTP processed for ${maskDestination(destination)}`);
    }
    return { success: !wh.attempted || wh.delivered, delivered: wh.delivered, attemptedRealDelivery: wh.attempted };
  }

  const { text, html } = buildOtpEmailTemplate({
    title: 'Password Reset Verification Code',
    subtitle: 'Use the 6-digit code below to verify your UPVANTA password recovery request.',
    otp
  });

  return await dispatchEmail({
    destination,
    subject: 'UPVANTA Password Reset OTP',
    text,
    html,
    webhookEvent: 'PASSWORD_RESET_OTP',
    webhookPayload: { otp }
  });
}

/**
 * Deliver temporary password strictly through verified channel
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

  if (resetMethod === 'MOBILE') {
    const wh = await dispatchOptionalWebhook(process.env.SMS_WEBHOOK_URL, {
      event: 'PASSWORD_RESET_TEMP_PASSWORD',
      channel: 'MOBILE',
      destination,
      tempPassword
    });
    if (process.env.NODE_ENV !== 'test') {
      console.log(`[DELIVERY SERVICE] Temporary password SMS processed for ${maskDestination(destination)}`);
    }
    return { success: !wh.attempted || wh.delivered, delivered: wh.delivered, attemptedRealDelivery: wh.attempted };
  }

  const text = `Your UPVANTA temporary password is: ${tempPassword}\nPlease sign in and change your password immediately.`;
  const html = `<div style="font-family:Inter,Arial,sans-serif;max-width:540px;padding:24px;"><h2>UPVANTA Temporary Password</h2><p>Your temporary password is: <strong>${escapeHtml(tempPassword)}</strong></p><p>You will be required to set a new permanent password right after signing in.</p></div>`;

  return await dispatchEmail({
    destination,
    subject: 'UPVANTA Temporary Recovery Password',
    text,
    html,
    webhookEvent: 'PASSWORD_RESET_TEMP_PASSWORD',
    webhookPayload: { tempPassword }
  });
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

  const text = `UPVANTA Subscription Invoice ${invoice.invoiceId}\nPlan: ${invoice.plan?.name || ''}\nAmount: ₹${invoice.amount} INR`;
  const html = `<div style="font-family:Inter,Arial,sans-serif;max-width:540px;padding:24px;"><h2>UPVANTA Payment Receipt</h2><p>Invoice ID: <strong>${escapeHtml(invoice.invoiceId)}</strong></p><p>Plan: <strong>${escapeHtml(invoice.plan?.name || '')}</strong></p><p>Amount Paid: <strong>₹${escapeHtml(String(invoice.amount))} INR</strong></p></div>`;

  return await dispatchEmail({
    destination,
    subject: `UPVANTA Invoice ${invoice.invoiceId}`,
    text,
    html,
    webhookEvent: 'SUBSCRIPTION_INVOICE',
    webhookPayload: { invoiceId: invoice.invoiceId, invoice }
  });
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

  const { text, html } = buildOtpEmailTemplate({
    title: 'ATS Resume Payment Verification Code',
    subtitle: `Confirm your identity before unlocking PDF download for "${resumeTitle || 'Resume'}".`,
    otp
  });

  return await dispatchEmail({
    destination,
    subject: 'UPVANTA Resume Verification OTP',
    text,
    html,
    webhookEvent: 'RESUME_OTP',
    webhookPayload: { otp, resumeTitle: resumeTitle || 'Resume' }
  });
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

  const { text, html } = buildOtpEmailTemplate({
    title: 'French Language Verification Code',
    subtitle: `Verify your email address to activate ${languageName} language preferences on UPVANTA.`,
    otp
  });

  return await dispatchEmail({
    destination,
    subject: 'UPVANTA Language Security OTP',
    text,
    html,
    webhookEvent: 'LANGUAGE_OTP',
    webhookPayload: { otp, languageCode: 'fr', languageName }
  });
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

  const { text, html } = buildOtpEmailTemplate({
    title: 'Chrome Login Security Verification',
    subtitle: 'A sign-in attempt to your UPVANTA account using Google Chrome requires email verification.',
    otp,
    detailsLines: [
      `Device: ${deviceName}`,
      `IP Address: ${ipAddress || 'Unavailable'}`,
      `Location: ${location || 'Unavailable'}`
    ]
  });

  return await dispatchEmail({
    destination,
    subject: 'UPVANTA Chrome Security Verification Code',
    text,
    html,
    webhookEvent: 'CHROME_LOGIN_OTP',
    webhookPayload: { otp, deviceName, ipAddress, location }
  });
}

function getTestDeliveryInbox() {
  return testDeliveryInbox;
}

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
  maskDestination,
  isEmailProviderConfigured,
  getEmailProviderSummary,
  setResendClientForTest,
  setEmailTransporterForTest
};
