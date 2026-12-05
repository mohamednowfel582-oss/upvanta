/**
 * VYLO Module 3: Razorpay Payment Gateway Service (Test Mode)
 * Securely handles order generation and server-side HMAC signature verification.
 */

const crypto = require('crypto');

const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_vylo_key_2026';
const RAZORPAY_KEY_SECRET =
  process.env.RAZORPAY_KEY_SECRET ||
  (process.env.NODE_ENV === 'production'
    ? (() => {
        throw new Error('FATAL: RAZORPAY_KEY_SECRET environment variable must be configured in production.');
      })()
    : 'vylo_rzp_mock_secret_key_2026');

/**
 * Check whether Razorpay service is in test mode
 */
function isTestMode() {
  return (
    process.env.NODE_ENV !== 'production' &&
    String(RAZORPAY_KEY_ID).startsWith('rzp_test_')
  );
}

/**
 * Retrieve public Razorpay Key ID for client checkout integration
 */
function getPublicKeyId() {
  return RAZORPAY_KEY_ID;
}

/**
 * Creates a Razorpay payment order
 * @param {object} params
 * @param {number} params.amountInPaise - e.g. 10000 for ₹100
 * @param {string} [params.currency='INR']
 * @param {string} [params.receipt]
 * @param {object} [params.notes]
 */
async function createOrder({ amountInPaise, currency = 'INR', receipt, notes = {} }) {
  if (!amountInPaise || amountInPaise <= 0) {
    throw new Error('Valid positive amountInPaise is required to create a payment order');
  }

  // Generate unique order ID conforming to Razorpay order format
  const orderId = `order_${crypto.randomBytes(8).toString('hex')}`;

  const orderPayload = {
    id: orderId,
    entity: 'order',
    amount: amountInPaise,
    amount_paid: 0,
    amount_due: amountInPaise,
    currency,
    receipt: receipt || `rcpt_${Date.now()}`,
    status: 'created',
    attempts: 0,
    notes,
    created_at: Math.floor(Date.now() / 1000)
  };

  return {
    success: true,
    order: orderPayload,
    keyId: RAZORPAY_KEY_ID
  };
}

/**
 * Verifies Razorpay payment signature using server-side HMAC-SHA256
 * Signature formula: HMAC_SHA256(order_id + "|" + payment_id, secret)
 *
 * @param {object} params
 * @param {string} params.orderId
 * @param {string} params.paymentId
 * @param {string} params.signature
 * @returns {boolean}
 */
function verifyPaymentSignature({ orderId, paymentId, signature }) {
  if (!orderId || !paymentId || !signature) {
    return false;
  }

  try {
    const payload = `${orderId}|${paymentId}`;
    const expectedSignature = crypto
      .createHmac('sha256', RAZORPAY_KEY_SECRET)
      .update(payload)
      .digest('hex');

    // Use timing-safe comparison to prevent timing attacks
    const sigBuffer = Buffer.from(signature, 'utf8');
    const expectedBuffer = Buffer.from(expectedSignature, 'utf8');

    if (sigBuffer.length !== expectedBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(sigBuffer, expectedBuffer);
  } catch (err) {
    return false;
  }
}

/**
 * Helper strictly for automated tests to generate matching valid test signatures
 * @param {string} orderId
 * @param {string} paymentId
 * @returns {string}
 */
function generateTestSignature(orderId, paymentId) {
  const payload = `${orderId}|${paymentId}`;
  return crypto
    .createHmac('sha256', RAZORPAY_KEY_SECRET)
    .update(payload)
    .digest('hex');
}

module.exports = {
  isTestMode,
  getPublicKeyId,
  createOrder,
  verifyPaymentSignature,
  generateTestSignature
};
