/**
 * UPVANTA Module 3 & 4: Razorpay Payment Gateway Service
 * Supports official Razorpay Node SDK orders, payment inspection, HMAC-SHA256
 * checkout signature verification, and webhook signature verification.
 */

const crypto = require('crypto');

let RazorpaySDK = null;
try {
  RazorpaySDK = require('razorpay');
} catch (_) {
  RazorpaySDK = null;
}

const DEFAULT_MOCK_KEY_ID = 'rzp_test_vylo_key_2026';
const DEFAULT_MOCK_KEY_SECRET = 'vylo_rzp_mock_secret_key_2026';

let customTestClient = null;

function getKeyId() {
  return process.env.RAZORPAY_KEY_ID || DEFAULT_MOCK_KEY_ID;
}

function getKeySecret() {
  if (process.env.RAZORPAY_KEY_SECRET && !process.env.RAZORPAY_KEY_SECRET.includes('your_razorpay_key_secret')) {
    return process.env.RAZORPAY_KEY_SECRET;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('FATAL: RAZORPAY_KEY_SECRET environment variable must be configured in production.');
  }
  return DEFAULT_MOCK_KEY_SECRET;
}

function getWebhookSecret() {
  if (process.env.RAZORPAY_WEBHOOK_SECRET && !process.env.RAZORPAY_WEBHOOK_SECRET.includes('your_razorpay_webhook_secret')) {
    return process.env.RAZORPAY_WEBHOOK_SECRET;
  }
  return '';
}

function hasRealCredentials() {
  const keyId = process.env.RAZORPAY_KEY_ID || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  if (!keyId || !keySecret) return false;
  if (keyId === DEFAULT_MOCK_KEY_ID || keyId.includes('your_')) return false;
  if (keySecret === DEFAULT_MOCK_KEY_SECRET || keySecret.includes('your_razorpay')) return false;
  return true;
}

/**
 * Returns true when running with real Razorpay SDK credentials (or an injected SDK client)
 */
function isLiveGatewayConfigured() {
  if (customTestClient) return true;
  if (process.env.NODE_ENV === 'test') return false;
  return Boolean(RazorpaySDK && hasRealCredentials());
}

/**
 * Inject a mock/stubbed Razorpay SDK client strictly for automated unit/integration tests
 */
function setRazorpayClientForTest(client) {
  customTestClient = client || null;
}

function getRazorpayClient() {
  if (customTestClient) return customTestClient;
  if (!isLiveGatewayConfigured()) return null;
  return new RazorpaySDK({
    key_id: getKeyId(),
    key_secret: getKeySecret()
  });
}

/**
 * Check whether Razorpay key is in Test Mode (non-production rzp_test_...)
 */
function isTestMode() {
  return (
    process.env.NODE_ENV !== 'production' &&
    String(getKeyId()).startsWith('rzp_test_')
  );
}

/**
 * Whether offline simulated testPayment signatures should be emitted (never in prod or with real API keys)
 */
function shouldEmitSimulatedTestPayment() {
  return isTestMode() && !isLiveGatewayConfigured();
}

/**
 * Retrieve public Razorpay Key ID for client checkout integration
 */
function getPublicKeyId() {
  return getKeyId();
}

/**
 * Creates a Razorpay payment order via official SDK when configured,
 * or deterministic local test order when running offline/unit tests without API keys.
 */
async function createOrder({ amountInPaise, currency = 'INR', receipt, notes = {} }) {
  if (!Number.isInteger(amountInPaise) || amountInPaise <= 0) {
    throw new Error('Valid positive integer amountInPaise is required to create a payment order');
  }

  const normalizedCurrency = String(currency || 'INR').toUpperCase();
  const safeReceipt = String(receipt || `rcpt_${Date.now()}`).slice(0, 40);
  const client = getRazorpayClient();

  if (client) {
    const order = await client.orders.create({
      amount: amountInPaise,
      currency: normalizedCurrency,
      receipt: safeReceipt,
      notes
    });

    if (!order || !order.id) {
      throw new Error('Razorpay SDK returned an invalid order response.');
    }

    return {
      success: true,
      order,
      keyId: getKeyId(),
      gatewayMode: 'razorpay_sdk'
    };
  }

  const orderId = `order_${crypto.randomBytes(8).toString('hex')}`;
  const orderPayload = {
    id: orderId,
    entity: 'order',
    amount: amountInPaise,
    amount_paid: 0,
    amount_due: amountInPaise,
    currency: normalizedCurrency,
    receipt: safeReceipt,
    status: 'created',
    attempts: 0,
    notes,
    created_at: Math.floor(Date.now() / 1000)
  };

  return {
    success: true,
    order: orderPayload,
    keyId: getKeyId(),
    gatewayMode: 'local_test'
  };
}

/**
 * Fetches authoritative payment entity from Razorpay SDK when live/SDK client is active.
 */
async function fetchPayment(paymentId) {
  const client = getRazorpayClient();
  if (!client || !client.payments || typeof client.payments.fetch !== 'function') {
    return null;
  }
  return await client.payments.fetch(paymentId);
}

/**
 * Fetches authoritative order entity from Razorpay SDK when live/SDK client is active.
 */
async function fetchOrder(orderId) {
  const client = getRazorpayClient();
  if (!client || !client.orders || typeof client.orders.fetch !== 'function') {
    return null;
  }
  return await client.orders.fetch(orderId);
}

/**
 * Verifies Razorpay payment signature using server-side HMAC-SHA256
 * Signature formula: HMAC_SHA256(order_id + "|" + payment_id, secret)
 */
function verifyPaymentSignature({ orderId, paymentId, signature }) {
  if (!orderId || !paymentId || !signature) {
    return false;
  }

  try {
    const payload = `${orderId}|${paymentId}`;
    const expectedSignature = crypto
      .createHmac('sha256', getKeySecret())
      .update(payload)
      .digest('hex');

    const sigBuffer = Buffer.from(String(signature), 'utf8');
    const expectedBuffer = Buffer.from(expectedSignature, 'utf8');

    if (sigBuffer.length !== expectedBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(sigBuffer, expectedBuffer);
  } catch (_) {
    return false;
  }
}

/**
 * Verifies Razorpay Webhook signature using raw request body and RAZORPAY_WEBHOOK_SECRET
 */
function verifyWebhookSignature({ rawBody, signature, secretOverride }) {
  if (!rawBody || !signature) {
    return false;
  }

  const secret = secretOverride || getWebhookSecret();
  if (!secret) {
    return false;
  }

  try {
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');

    const sigBuffer = Buffer.from(String(signature), 'utf8');
    const expectedBuffer = Buffer.from(expectedSignature, 'utf8');

    if (sigBuffer.length !== expectedBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(sigBuffer, expectedBuffer);
  } catch (_) {
    return false;
  }
}

/**
 * Helper strictly for automated tests to generate matching valid test signatures
 */
function generateTestSignature(orderId, paymentId) {
  const payload = `${orderId}|${paymentId}`;
  return crypto
    .createHmac('sha256', getKeySecret())
    .update(payload)
    .digest('hex');
}

module.exports = {
  isTestMode,
  isLiveGatewayConfigured,
  shouldEmitSimulatedTestPayment,
  setRazorpayClientForTest,
  getPublicKeyId,
  createOrder,
  fetchPayment,
  fetchOrder,
  verifyPaymentSignature,
  verifyWebhookSignature,
  generateTestSignature
};
