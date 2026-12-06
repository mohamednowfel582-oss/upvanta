/**
 * UPVANTA Integration Tests: Real Razorpay Checkout/Webhooks & Continue with Google OAuth
 */

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'upvanta_test_jwt_secret_for_features_2026';
process.env.RAZORPAY_KEY_ID = 'rzp_test_unit_real_key_2026';
process.env.RAZORPAY_KEY_SECRET = 'rzp_test_unit_real_secret_2026';
process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_test_webhook_secret_2026';
process.env.GOOGLE_CLIENT_ID = 'google_test_client_id_2026.apps.googleusercontent.com';

const { describe, test, beforeEach, after } = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const request = require('supertest');

const { setupMockMongoose, db } = require('./mockDb');
setupMockMongoose();

const app = require('../server');
const User = require('../models/User');
const Payment = require('../models/Payment');
const Subscription = require('../models/Subscription');
const Resume = require('../models/Resume');
const UserSession = require('../models/UserSession');
const LoginActivity = require('../models/LoginActivity');
const WebhookEvent = require('../models/WebhookEvent');
const { getTestDeliveryInbox, clearTestDeliveryInbox, setResendClientForTest, setEmailTransporterForTest, sendOTP, isEmailProviderConfigured } = require('../services/deliveryService');
const { setRazorpayClientForTest, generateTestSignature } = require('../services/razorpayService');
const { setGoogleVerifierForTest, signOAuthState, issueOneTimeExchangeCode, isGoogleOAuthConfigured, getGoogleCallbackUrl } = require('../services/googleAuthService');

const FIREFOX_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:124.0) Gecko/20100101 Firefox/124.0';
const CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const MOBILE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
const VALID_PAYMENT_IST = '2026-12-06T09:30:00+05:30';
const CLOSED_MOBILE_IST = '2026-12-06T16:30:00+05:30';

function signWebhookBody(rawBodyString, secret = process.env.RAZORPAY_WEBHOOK_SECRET) {
  return crypto.createHmac('sha256', secret).update(rawBodyString).digest('hex');
}

describe('UPVANTA Real Razorpay & Continue with Google Suite', () => {
  beforeEach(() => {
    db.reset();
    clearTestDeliveryInbox();
    setRazorpayClientForTest(null);
    setGoogleVerifierForTest(null);
    setResendClientForTest(null);
    setEmailTransporterForTest(null);
  });

  after(() => {
    setRazorpayClientForTest(null);
    setGoogleVerifierForTest(null);
    setResendClientForTest(null);
    setEmailTransporterForTest(null);
  });

  async function registerFirefoxUser(name, email, password = 'Password123') {
    const res = await request(app)
      .post('/api/auth/register')
      .set('User-Agent', FIREFOX_UA)
      .send({ name, email, password });
    assert.strictEqual(res.status, 201);
    return { token: res.body.token, user: res.body.user };
  }

  describe('1. Real Razorpay Checkout, Security & Webhooks', () => {
    test('Successful order creation via mocked Razorpay SDK, no simulated testPayment leak, and subscription activation', async () => {
      const { token } = await registerFirefoxUser('Priya Nair', 'priya.rzp@example.com');

      const mockOrders = [];
      setRazorpayClientForTest({
        orders: {
          create: async (opts) => {
            mockOrders.push(opts);
            return { id: 'order_sdk_gold_001', amount: opts.amount, currency: opts.currency, status: 'created' };
          }
        },
        payments: {
          fetch: async (pid) => ({
            id: pid,
            order_id: 'order_sdk_gold_001',
            amount: 100000,
            currency: 'INR',
            status: 'captured',
            method: 'upi'
          })
        }
      });

      const orderRes = await request(app)
        .post('/api/subscriptions/payments/create-order')
        .set('Authorization', `Bearer ${token}`)
        .set('x-test-timestamp', VALID_PAYMENT_IST)
        .send({ planId: 'GOLD' });

      assert.strictEqual(orderRes.status, 201);
      assert.strictEqual(orderRes.body.order.id, 'order_sdk_gold_001');
      assert.strictEqual(orderRes.body.order.gatewayMode, 'razorpay_sdk');
      assert.strictEqual(orderRes.body.order.testPayment, undefined, 'Must not emit testPayment when SDK gateway active');
      assert.strictEqual(mockOrders[0].amount, 100000);

      const paymentId = 'pay_sdk_live_001';
      const sig = generateTestSignature('order_sdk_gold_001', paymentId);

      const verifyRes = await request(app)
        .post('/api/subscriptions/payments/verify')
        .set('Authorization', `Bearer ${token}`)
        .set('x-test-timestamp', VALID_PAYMENT_IST)
        .send({ orderId: 'order_sdk_gold_001', paymentId, signature: sig });

      assert.strictEqual(verifyRes.status, 200);
      assert.strictEqual(verifyRes.body.subscription.plan, 'GOLD');
      assert.ok(verifyRes.body.invoice.invoiceId);

      // Duplicate verify returns idempotent response cleanly without double-activating
      const dupRes = await request(app)
        .post('/api/subscriptions/payments/verify')
        .set('Authorization', `Bearer ${token}`)
        .set('x-test-timestamp', VALID_PAYMENT_IST)
        .send({ orderId: 'order_sdk_gold_001', paymentId, signature: sig });

      assert.strictEqual(dupRes.status, 200);
      assert.strictEqual(dupRes.body.isIdempotent, true);
    });

    test('Rejects invalid plan, tampered amount on create-order, and mismatched amount returned from gateway', async () => {
      const { token } = await registerFirefoxUser('Tamper Tester', 'tamper.rzp@example.com');

      const invalidPlan = await request(app)
        .post('/api/subscriptions/payments/create-order')
        .set('Authorization', `Bearer ${token}`)
        .set('x-test-timestamp', VALID_PAYMENT_IST)
        .send({ planId: 'PLATINUM_FAKE' });
      assert.strictEqual(invalidPlan.status, 400);

      const tamperedAmount = await request(app)
        .post('/api/subscriptions/payments/create-order')
        .set('Authorization', `Bearer ${token}`)
        .set('x-test-timestamp', VALID_PAYMENT_IST)
        .send({ planId: 'GOLD', amount: 1 });
      assert.strictEqual(tamperedAmount.status, 400);
      assert.strictEqual(tamperedAmount.body.code, 'AMOUNT_MISMATCH');

      // Now test gateway payment amount mismatch during verification
      setRazorpayClientForTest({
        orders: {
          create: async () => ({ id: 'order_sdk_mismatch', amount: 30000, currency: 'INR' })
        },
        payments: {
          fetch: async (pid) => ({
            id: pid,
            order_id: 'order_sdk_mismatch',
            amount: 100, // tampered partial payment
            currency: 'INR',
            status: 'captured'
          })
        }
      });

      const okOrder = await request(app)
        .post('/api/subscriptions/payments/create-order')
        .set('Authorization', `Bearer ${token}`)
        .set('x-test-timestamp', VALID_PAYMENT_IST)
        .send({ planId: 'SILVER' });
      assert.strictEqual(okOrder.status, 201);

      const pid = 'pay_mismatch_001';
      const sig = generateTestSignature('order_sdk_mismatch', pid);
      const mismatchVerify = await request(app)
        .post('/api/subscriptions/payments/verify')
        .set('Authorization', `Bearer ${token}`)
        .set('x-test-timestamp', VALID_PAYMENT_IST)
        .send({ orderId: 'order_sdk_mismatch', paymentId: pid, signature: sig });

      assert.strictEqual(mismatchVerify.status, 400);
      assert.strictEqual(mismatchVerify.body.code, 'PAYMENT_AMOUNT_OR_ORDER_MISMATCH');
    });

    test('Rejects invalid signature, enforces ownership, and handles failed payments properly', async () => {
      const alice = await registerFirefoxUser('Alice Buyer', 'alice.buy@example.com');
      const bob = await registerFirefoxUser('Bob Attacker', 'bob.atk@example.com');

      const orderRes = await request(app)
        .post('/api/subscriptions/payments/create-order')
        .set('Authorization', `Bearer ${alice.token}`)
        .set('x-test-timestamp', VALID_PAYMENT_IST)
        .send({ planId: 'BRONZE' });
      assert.strictEqual(orderRes.status, 201);
      const orderId = orderRes.body.order.id;

      // Bob cannot verify Alice's order
      const bobVerify = await request(app)
        .post('/api/subscriptions/payments/verify')
        .set('Authorization', `Bearer ${bob.token}`)
        .set('x-test-timestamp', VALID_PAYMENT_IST)
        .send({ orderId, paymentId: 'pay_bob_01', signature: generateTestSignature(orderId, 'pay_bob_01') });
      assert.strictEqual(bobVerify.status, 403);

      // Invalid signature marks FAILED & rejects
      const badSig = await request(app)
        .post('/api/subscriptions/payments/verify')
        .set('Authorization', `Bearer ${alice.token}`)
        .set('x-test-timestamp', VALID_PAYMENT_IST)
        .send({ orderId, paymentId: 'pay_bad_01', signature: '0000_invalid_sig' });
      assert.strictEqual(badSig.status, 400);
      assert.strictEqual(badSig.body.code, 'INVALID_PAYMENT_SIGNATURE');

      const stored = await Payment.findOne({ orderId });
      assert.strictEqual(stored.status, 'FAILED');

      // Failed order cannot be verified afterwards
      const retryAfterFail = await request(app)
        .post('/api/subscriptions/payments/verify')
        .set('Authorization', `Bearer ${alice.token}`)
        .set('x-test-timestamp', VALID_PAYMENT_IST)
        .send({ orderId, paymentId: 'pay_bad_02', signature: generateTestSignature(orderId, 'pay_bad_02') });
      assert.strictEqual(retryAfterFail.status, 400);
    });

    test('Resume ₹50 payment verification via SDK mock and PDF download unlock', async () => {
      const { token } = await registerFirefoxUser('Rohan Resume', 'rohan.res@example.com');

      const createRes = await request(app)
        .post('/api/resumes')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'SDK Paid Resume',
          personalInfo: { fullName: 'Rohan Rao', email: 'rohan.res@example.com' }
        });
      assert.strictEqual(createRes.status, 201);
      const resumeId = createRes.body.resume._id;

      await request(app).post(`/api/resumes/${resumeId}/otp/request`).set('Authorization', `Bearer ${token}`).send({});
      const otp = getTestDeliveryInbox().slice(-1)[0].otp;
      const verOtp = await request(app).post(`/api/resumes/${resumeId}/otp/verify`).set('Authorization', `Bearer ${token}`).send({ otp });
      assert.strictEqual(verOtp.status, 200);
      const verificationToken = verOtp.body.verificationToken;

      // Tampered amount rejected on resume create-order
      const badAmt = await request(app)
        .post(`/api/resumes/${resumeId}/payment/create-order`)
        .set('Authorization', `Bearer ${token}`)
        .send({ verificationToken, amount: 5 });
      assert.strictEqual(badAmt.status, 400);
      assert.strictEqual(badAmt.body.code, 'AMOUNT_MISMATCH');

      setRazorpayClientForTest({
        orders: {
          create: async (opts) => ({ id: 'order_res_sdk_01', amount: opts.amount, currency: opts.currency })
        },
        payments: {
          fetch: async (pid) => ({ id: pid, order_id: 'order_res_sdk_01', amount: 5000, currency: 'INR', status: 'captured' })
        }
      });

      const ordRes = await request(app)
        .post(`/api/resumes/${resumeId}/payment/create-order`)
        .set('Authorization', `Bearer ${token}`)
        .send({ verificationToken });
      assert.strictEqual(ordRes.status, 201);
      assert.strictEqual(ordRes.body.order.id, 'order_res_sdk_01');
      assert.strictEqual(ordRes.body.order.amountInPaise, 5000);

      const pid = 'pay_res_sdk_01';
      const sig = generateTestSignature('order_res_sdk_01', pid);
      const payVer = await request(app)
        .post(`/api/resumes/${resumeId}/payment/verify`)
        .set('Authorization', `Bearer ${token}`)
        .send({ orderId: 'order_res_sdk_01', paymentId: pid, signature: sig });
      assert.strictEqual(payVer.status, 200);
      assert.strictEqual(payVer.body.payment.status, 'SUCCESS');

      const pdfRes = await request(app)
        .get(`/api/resumes/${resumeId}/download-pdf`)
        .set('Authorization', `Bearer ${token}`);
      assert.strictEqual(pdfRes.status, 200);
      assert.ok(Buffer.from(pdfRes.body).toString('ascii', 0, 5).startsWith('%PDF-'));
    });

    test('Webhook signature verification, payment.captured activation, duplicate event idempotency, and refund revocation', async () => {
      const { token, user } = await registerFirefoxUser('Webhook User', 'webhook.user@example.com');

      const ordRes = await request(app)
        .post('/api/subscriptions/payments/create-order')
        .set('Authorization', `Bearer ${token}`)
        .set('x-test-timestamp', VALID_PAYMENT_IST)
        .send({ planId: 'SILVER' });
      assert.strictEqual(ordRes.status, 201);
      const orderId = ordRes.body.order.id;

      const capturePayload = JSON.stringify({
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: 'pay_wh_silver_01',
              order_id: orderId,
              amount: 30000,
              currency: 'INR',
              status: 'captured'
            }
          }
        }
      });

      // Reject forged signature
      const badWebhook = await request(app)
        .post('/api/payments/razorpay/webhook')
        .set('Content-Type', 'application/json')
        .set('x-razorpay-signature', 'forged_webhook_signature')
        .set('x-razorpay-event-id', 'evt_forged_01')
        .send(capturePayload);
      assert.strictEqual(badWebhook.status, 400);
      assert.strictEqual(badWebhook.body.code, 'INVALID_WEBHOOK_SIGNATURE');

      // Valid webhook activates subscription & generates invoice
      const validSig = signWebhookBody(capturePayload);
      const goodWebhook = await request(app)
        .post('/api/payments/razorpay/webhook')
        .set('Content-Type', 'application/json')
        .set('x-razorpay-signature', validSig)
        .set('x-razorpay-event-id', 'evt_capture_01')
        .send(capturePayload);
      assert.strictEqual(goodWebhook.status, 200);
      assert.strictEqual(goodWebhook.body.status, 'PROCESSED');

      const subAfterCapture = await Subscription.findOne({ userId: user.id });
      assert.strictEqual(subAfterCapture.plan, 'SILVER');
      assert.strictEqual(subAfterCapture.status, 'ACTIVE');

      // Duplicate webhook event returns 200 duplicate: true safely
      const dupWebhook = await request(app)
        .post('/api/payments/razorpay/webhook')
        .set('Content-Type', 'application/json')
        .set('x-razorpay-signature', validSig)
        .set('x-razorpay-event-id', 'evt_capture_01')
        .send(capturePayload);
      assert.strictEqual(dupWebhook.status, 200);
      assert.strictEqual(dupWebhook.body.duplicate, true);

      // Refund webhook marks Payment REFUNDED & cancels entitlement
      const refundPayload = JSON.stringify({
        event: 'refund.processed',
        payload: {
          refund: {
            entity: {
              id: 'rfnd_01',
              payment_id: 'pay_wh_silver_01',
              amount: 30000
            }
          }
        }
      });
      const refundWebhook = await request(app)
        .post('/api/payments/razorpay/webhook')
        .set('Content-Type', 'application/json')
        .set('x-razorpay-signature', signWebhookBody(refundPayload))
        .set('x-razorpay-event-id', 'evt_refund_01')
        .send(refundPayload);
      assert.strictEqual(refundWebhook.status, 200);

      const paymentAfterRefund = await Payment.findOne({ orderId });
      assert.strictEqual(paymentAfterRefund.status, 'REFUNDED');
      const subAfterRefund = await Subscription.findOne({ userId: user.id });
      assert.strictEqual(subAfterRefund.status, 'CANCELLED');
    });
  });

  describe('2. Continue with Google (OAuth, Linking, Sessions & Chrome Security)', () => {
    test('New Google user registration creates account, JWT, UserSession, LoginActivity, and supports revocation', async () => {
      setGoogleVerifierForTest(async (token) => {
        assert.strictEqual(token, 'valid_new_google_token');
        return {
          sub: 'google_sub_1001',
          email: 'ananya.google@example.com',
          email_verified: true,
          name: 'Ananya Verma',
          picture: 'https://lh3.googleusercontent.com/a/avatar1001'
        };
      });

      const res = await request(app)
        .post('/api/auth/google/token')
        .set('User-Agent', FIREFOX_UA)
        .send({ idToken: 'valid_new_google_token' });

      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.isNewUser, true);
      assert.strictEqual(res.body.user.authProvider, 'google');
      assert.strictEqual(res.body.user.emailVerified, true);
      assert.ok(res.body.token);
      assert.strictEqual(res.body.session.loginMethod, 'GOOGLE');

      // Verify JWT works for protected endpoints
      const meRes = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${res.body.token}`);
      assert.strictEqual(meRes.status, 200);
      assert.strictEqual(meRes.body.user.email, 'ananya.google@example.com');

      // Verify LoginActivity & UserSession persisted
      const act = await LoginActivity.findOne({ userId: res.body.user.id, loginStatus: 'SUCCESS' });
      assert.ok(act);
      const sess = await UserSession.findById(res.body.session.id);
      assert.strictEqual(sess.isActive, true);

      // Logout revokes session server-side immediately
      const logoutRes = await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${res.body.token}`);
      assert.strictEqual(logoutRes.status, 200);

      const revokedMe = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${res.body.token}`);
      assert.strictEqual(revokedMe.status, 401);
    });

    test('Existing email/password account links Google safely without overwriting password and prevents duplicates', async () => {
      const localUser = await User.create({
        name: 'Karan Mehta',
        email: 'karan.local@example.com',
        password: 'OriginalPassword123'
      });

      setGoogleVerifierForTest(async () => ({
        sub: 'google_sub_karan_22',
        email: 'karan.local@example.com',
        email_verified: true,
        name: 'Google Display Name Ignored',
        picture: 'https://lh3.googleusercontent.com/a/karan'
      }));

      // First Google sign-in links account
      const linkRes = await request(app)
        .post('/api/auth/google/token')
        .set('User-Agent', FIREFOX_UA)
        .send({ idToken: 'token_karan_1' });

      assert.strictEqual(linkRes.status, 200);
      assert.strictEqual(linkRes.body.isNewUser, false);
      assert.strictEqual(linkRes.body.user.id.toString(), localUser._id.toString());
      assert.strictEqual(linkRes.body.user.authProvider, 'both');
      assert.strictEqual(linkRes.body.user.name, 'Karan Mehta', 'Existing user name must be preserved');

      // Second Google sign-in logs into SAME account with zero duplicates
      const repeatRes = await request(app)
        .post('/api/auth/google/token')
        .set('User-Agent', FIREFOX_UA)
        .send({ idToken: 'token_karan_2' });
      assert.strictEqual(repeatRes.status, 200);
      assert.strictEqual(repeatRes.body.user.id.toString(), localUser._id.toString());
      assert.strictEqual(db.users.length, 1, 'No duplicate account must be created');

      // Original local password still works!
      const localLogin = await request(app)
        .post('/api/auth/login')
        .set('User-Agent', FIREFOX_UA)
        .send({ email: 'karan.local@example.com', password: 'OriginalPassword123' });
      assert.strictEqual(localLogin.status, 200);
      assert.ok(localLogin.body.token);

      // Different Google ID claiming same email is rejected cleanly
      setGoogleVerifierForTest(async () => ({
        sub: 'google_sub_different_999',
        email: 'karan.local@example.com',
        email_verified: true
      }));
      const conflictRes = await request(app)
        .post('/api/auth/google/token')
        .set('User-Agent', FIREFOX_UA)
        .send({ idToken: 'token_conflict' });
      assert.strictEqual(conflictRes.status, 409);
      assert.strictEqual(conflictRes.body.code, 'GOOGLE_ACCOUNT_CONFLICT');
    });

    test('Rejects invalid Google token and unverified Google email', async () => {
      setGoogleVerifierForTest(async () => {
        const err = new Error('Wrong number of segments in token');
        err.statusCode = 401;
        err.code = 'INVALID_GOOGLE_TOKEN';
        throw err;
      });

      const invalidRes = await request(app)
        .post('/api/auth/google/token')
        .set('User-Agent', FIREFOX_UA)
        .send({ idToken: 'bad_token' });
      assert.strictEqual(invalidRes.status, 401);

      setGoogleVerifierForTest(async () => ({
        sub: 'google_sub_unverified',
        email: 'unverified@example.com',
        email_verified: false,
        name: 'Unverified User'
      }));

      const unverifiedRes = await request(app)
        .post('/api/auth/google/token')
        .set('User-Agent', FIREFOX_UA)
        .send({ idToken: 'unverified_token' });
      assert.strictEqual(unverifiedRes.status, 403);
      assert.strictEqual(unverifiedRes.body.code, 'GOOGLE_EMAIL_UNVERIFIED');
      assert.strictEqual(db.users.length, 0);
    });

    test('Preserves Chrome Login Email OTP and Mobile IST Window gates on Google login + single-use exchange code', async () => {
      const code = issueOneTimeExchangeCode(
        {
          sub: 'google_sub_chrome_55',
          email: 'chrome.google@example.com',
          email_verified: true,
          name: 'Chrome Google User'
        },
        'login'
      );

      // Chrome browser exchanging callback code MUST hit Chrome Email OTP gate (no JWT yet!)
      const chromeExchange = await request(app)
        .post('/api/auth/google/exchange')
        .set('User-Agent', CHROME_UA)
        .send({ code });

      assert.strictEqual(chromeExchange.status, 200);
      assert.strictEqual(chromeExchange.body.requiresOTP, true);
      assert.strictEqual(chromeExchange.body.token, undefined, 'Chrome OTP gate must block premature JWT');
      assert.ok(chromeExchange.body.attemptId);

      // Replay of same exchange code is rejected
      const replayRes = await request(app)
        .post('/api/auth/google/exchange')
        .set('User-Agent', CHROME_UA)
        .send({ code });
      assert.strictEqual(replayRes.status, 400);

      // Complete Chrome OTP verification -> issues session + JWT
      const otp = getTestDeliveryInbox().slice(-1)[0].otp;
      const otpVerify = await request(app)
        .post('/api/security/chrome-otp/verify')
        .set('User-Agent', CHROME_UA)
        .send({ attemptId: chromeExchange.body.attemptId, otp });
      assert.strictEqual(otpVerify.status, 200);
      assert.ok(otpVerify.body.token);

      // Mobile outside 10 AM - 1 PM IST blocked cleanly even via Google
      setGoogleVerifierForTest(async () => ({
        sub: 'google_sub_chrome_55',
        email: 'chrome.google@example.com',
        email_verified: true,
        name: 'Chrome Google User'
      }));
      const mobBlocked = await request(app)
        .post('/api/auth/google/token')
        .set('User-Agent', MOBILE_UA)
        .set('x-test-timestamp', CLOSED_MOBILE_IST)
        .send({ idToken: 'valid_mobile_google' });
      assert.strictEqual(mobBlocked.status, 403);
      assert.strictEqual(mobBlocked.body.code, 'MOBILE_TIME_RESTRICTED');
    });

    test('Signed OAuth CSRF state validation rejects tampered state tokens', async () => {
      const signed = signOAuthState({ frontendOrigin: 'http://localhost:5173', mode: 'login' });
      assert.ok(signed.includes('.'));

      const badCb = await request(app).get('/api/auth/google/callback?code=fake&state=tampered.state');
      assert.strictEqual(badCb.status, 302);
      assert.ok(badCb.headers.location.includes('oauthError='));
    });

    test('Google OAuth configuration check accepts valid secrets and rejects placeholder values', async () => {
      const prevId = process.env.GOOGLE_CLIENT_ID;
      const prevSecret = process.env.GOOGLE_CLIENT_SECRET;
      const prevCb = process.env.GOOGLE_CALLBACK_URL;
      try {
        process.env.GOOGLE_CLIENT_ID = 'your_google_oauth_client_id';
        process.env.GOOGLE_CLIENT_SECRET = 'your_google_oauth_client_secret';
        assert.strictEqual(isGoogleOAuthConfigured(), false);

        process.env.GOOGLE_CLIENT_ID = ' 1234567890-abc.apps.googleusercontent.com ';
        process.env.GOOGLE_CLIENT_SECRET = 'GOCSPX-random_your_secret_value';
        process.env.GOOGLE_CALLBACK_URL = 'http://localhost:5000/api/auth/google/callback';
        assert.strictEqual(isGoogleOAuthConfigured(), true);
        assert.strictEqual(getGoogleCallbackUrl(), 'http://localhost:5000/api/auth/google/callback');
      } finally {
        process.env.GOOGLE_CLIENT_ID = prevId;
        process.env.GOOGLE_CLIENT_SECRET = prevSecret;
        process.env.GOOGLE_CALLBACK_URL = prevCb;
      }
    });

    test('Chrome OTP SMTP delivery sends 6-digit OTP to user email without logging OTP, enforces cooldown & handles SMTP failures', async () => {
      await User.create({
        name: 'Mohan Test',
        email: 'mohan.otp@gmail.com',
        password: 'Password123'
      });

      const sentMails = [];
      setEmailTransporterForTest({
        sendMail: async (mail) => {
          sentMails.push(mail);
          return { messageId: 'msg_smtp_001' };
        }
      });

      const loggedLines = [];
      const origLog = console.log;
      console.log = (...args) => loggedLines.push(args.join(' '));
      let loginRes;
      try {
        loginRes = await request(app)
          .post('/api/auth/login')
          .set('User-Agent', CHROME_UA)
          .send({ email: 'mohan.otp@gmail.com', password: 'Password123' });
      } finally {
        console.log = origLog;
      }

      assert.strictEqual(loginRes.status, 200);
      assert.strictEqual(loginRes.body.requiresOTP, true);
      assert.strictEqual(loginRes.body.emailDelivered, true);
      assert.strictEqual(loginRes.body.deliveryMode, 'smtp');
      assert.strictEqual(sentMails.length, 1);
      assert.strictEqual(sentMails[0].to, 'mohan.otp@gmail.com');
      assert.match(sentMails[0].subject, /Chrome Security Verification/i);

      const otpMatch = sentMails[0].text.match(/Verification Code:\s*(\d{6})/);
      assert.ok(otpMatch, 'SMTP email body must include 6-digit OTP');
      const emailedOtp = otpMatch[1];

      // Ensure OTP value was NEVER logged to stdout
      for (const line of loggedLines) {
        assert.ok(!line.includes(emailedOtp), 'OTP must never be logged to console stdout');
      }

      // Resend immediately hits 60s cooldown
      const resendCooldown = await request(app)
        .post('/api/security/chrome-otp/request')
        .set('User-Agent', CHROME_UA)
        .send({ attemptId: loginRes.body.attemptId });
      assert.strictEqual(resendCooldown.status, 429);
      assert.strictEqual(resendCooldown.body.code, 'OTP_COOLDOWN_ACTIVE');

      // When SMTP rejects after cooldown expires, resend returns 502 EMAIL_DELIVERY_FAILED cleanly
      const LoginOTP = require('../models/LoginOTP');
      const otpDoc = await LoginOTP.findOne({ attemptId: loginRes.body.attemptId, isUsed: false });
      otpDoc.resendCooldownUntil = new Date(Date.now() - 1000);
      setEmailTransporterForTest({
        sendMail: async () => {
          throw new Error('535 5.7.8 Username and Password not accepted');
        }
      });

      const failedResend = await request(app)
        .post('/api/security/chrome-otp/request')
        .set('User-Agent', CHROME_UA)
        .send({ attemptId: loginRes.body.attemptId });
      assert.strictEqual(failedResend.status, 502);
      assert.strictEqual(failedResend.body.code, 'EMAIL_DELIVERY_FAILED');
    });
  });

  describe('3. Resend Email API (HTTPS 443 Primary Transport)', () => {
    test('Resend delivers Chrome login OTP cleanly, never logs OTP or API key, and completes OTP verification flow', async () => {
      await User.create({
        name: 'Resend Chrome User',
        email: 'chrome.resend@example.com',
        password: 'Password123'
      });

      const prevFrom = process.env.EMAIL_FROM;
      const prevKey = process.env.RESEND_API_KEY;
      process.env.RESEND_API_KEY = 're_test_secret_key_should_never_log_999';
      process.env.EMAIL_FROM = 'UPVANTA Security <security@upvanta.test>';

      const dispatchedEmails = [];
      setResendClientForTest({
        emails: {
          send: async (payload) => {
            dispatchedEmails.push(payload);
            return { data: { id: 're_msg_chrome_101' }, error: null };
          }
        }
      });

      const loggedLines = [];
      const origLog = console.log;
      console.log = (...args) => loggedLines.push(args.join(' '));
      let loginRes;
      try {
        assert.strictEqual(isEmailProviderConfigured(), true);
        loginRes = await request(app)
          .post('/api/auth/login')
          .set('User-Agent', CHROME_UA)
          .send({ email: 'chrome.resend@example.com', password: 'Password123' });
      } finally {
        console.log = origLog;
        process.env.EMAIL_FROM = prevFrom;
        process.env.RESEND_API_KEY = prevKey;
      }

      assert.strictEqual(loginRes.status, 200);
      assert.strictEqual(loginRes.body.requiresOTP, true);
      assert.strictEqual(loginRes.body.emailDelivered, true);
      assert.strictEqual(loginRes.body.deliveryMode, 'resend');
      assert.strictEqual(dispatchedEmails.length, 1);
      assert.strictEqual(dispatchedEmails[0].from, 'UPVANTA Security <security@upvanta.test>');
      assert.deepStrictEqual(dispatchedEmails[0].to, ['chrome.resend@example.com']);
      assert.match(dispatchedEmails[0].subject, /Chrome Security Verification/i);

      const otpMatch = dispatchedEmails[0].text.match(/Verification Code:\s*(\d{6})/);
      assert.ok(otpMatch, 'Resend email must carry 6-digit OTP');
      const rawOtp = otpMatch[1];

      for (const line of loggedLines) {
        assert.ok(!line.includes(rawOtp), 'OTP must never be logged');
        assert.ok(!line.includes('re_test_secret_key_should_never_log_999'), 'API key must never be logged');
      }

      // Complete Chrome OTP verification and confirm JWT + active session are issued
      const verifyRes = await request(app)
        .post('/api/security/chrome-otp/verify')
        .set('User-Agent', CHROME_UA)
        .send({ attemptId: loginRes.body.attemptId, otp: rawOtp });
      assert.strictEqual(verifyRes.status, 200);
      assert.ok(verifyRes.body.token);
      assert.strictEqual(verifyRes.body.success, true);
    });

    test('Resend invalid API key, provider rejection, and network error return explicit errors without false success', async () => {
      const prevKey = process.env.RESEND_API_KEY;
      process.env.RESEND_API_KEY = 're_invalid_unit_key_12345';

      try {
        // 1. Invalid API key rejection (Resend SDK returns { data: null, error })
        setResendClientForTest({
          emails: {
            send: async () => ({
              data: null,
              error: {
                name: 'validation_error',
                message: 'API key is invalid for re_invalid_unit_key_12345',
                statusCode: 401
              }
            })
          }
        });

        const origErr = console.error;
        const errLogs = [];
        console.error = (...args) => errLogs.push(args.join(' '));
        let invalidKeyResult;
        try {
          invalidKeyResult = await sendOTP({
            destination: 'user@example.com',
            resetMethod: 'EMAIL',
            otp: '654321'
          });
        } finally {
          console.error = origErr;
        }

        assert.strictEqual(invalidKeyResult.success, false);
        assert.strictEqual(invalidKeyResult.delivered, false);
        assert.strictEqual(invalidKeyResult.attemptedRealDelivery, true);
        assert.strictEqual(invalidKeyResult.provider, 'resend_failed');
        assert.ok(!invalidKeyResult.error.includes('re_invalid_unit_key_12345'), 'Returned error must redact API key');
        for (const l of errLogs) {
          assert.ok(!l.includes('654321'), 'OTP must never appear in error logs');
          assert.ok(!l.includes('re_invalid_unit_key_12345'), 'API key must never appear in error logs');
        }

        // 2. Provider rejection (e.g., unverified sender domain 403) propagates 502 on Chrome login
        await User.create({
          name: 'Blocked Mail User',
          email: 'chrome.reject@example.com',
          password: 'Password123'
        });

        setResendClientForTest({
          emails: {
            send: async () => ({
              data: null,
              error: {
                name: 'validation_error',
                message: 'The gmail.com domain is not verified.',
                statusCode: 403
              }
            })
          }
        });

        const rejectedChrome = await request(app)
          .post('/api/auth/login')
          .set('User-Agent', CHROME_UA)
          .send({ email: 'chrome.reject@example.com', password: 'Password123' });
        assert.strictEqual(rejectedChrome.status, 502);
        assert.strictEqual(rejectedChrome.body.success, false);
        assert.strictEqual(rejectedChrome.body.code, 'EMAIL_DELIVERY_FAILED');
        assert.strictEqual(rejectedChrome.body.token, undefined);

        // 3. Network error (thrown exception) fails cleanly without reporting success
        setResendClientForTest({
          emails: {
            send: async () => {
              throw new Error('connect ECONNRESET api.resend.com:443');
            }
          }
        });

        const netFailResult = await sendOTP({
          destination: 'user@example.com',
          resetMethod: 'EMAIL',
          otp: '112233'
        });
        assert.strictEqual(netFailResult.success, false);
        assert.strictEqual(netFailResult.delivered, false);
        assert.strictEqual(netFailResult.provider, 'resend_failed');
        assert.match(netFailResult.error, /ECONNRESET/);
      } finally {
        process.env.RESEND_API_KEY = prevKey;
      }
    });

    test('Password-reset OTP & temporary password delivery via Resend succeeds and propagates failures with 502', async () => {
      await User.create({
        name: 'Reset Resend User',
        email: 'reset.resend@example.com',
        password: 'OldPassword123'
      });

      const PasswordResetOTP = require('../models/PasswordResetOTP');
      const prevKey = process.env.RESEND_API_KEY;
      process.env.RESEND_API_KEY = 're_test_reset_flow_key_123';

      try {
        // First test provider failure: must return 502 EMAIL_DELIVERY_FAILED and NOT consume 24h cooldown
        setResendClientForTest({
          emails: {
            send: async () => ({
              data: null,
              error: { name: 'application_error', message: 'Upstream Resend error', statusCode: 500 }
            })
          }
        });

        const failReq = await request(app)
          .post('/api/auth/forgot-password/request')
          .send({ identifier: 'reset.resend@example.com', resetMethod: 'EMAIL' });
        assert.strictEqual(failReq.status, 502);
        assert.strictEqual(failReq.body.code, 'EMAIL_DELIVERY_FAILED');

        const userAfterFail = await User.findOne({ email: 'reset.resend@example.com' });
        assert.strictEqual(userAfterFail.lastPasswordResetRequestAt, null, 'Failed delivery must not trigger 24h lockout');

        // Now test successful Resend delivery for request -> verify OTP -> temp password email
        const resetEmails = [];
        setResendClientForTest({
          emails: {
            send: async (payload) => {
              resetEmails.push(payload);
              return { data: { id: `re_reset_${resetEmails.length}` }, error: null };
            }
          }
        });

        const okReq = await request(app)
          .post('/api/auth/forgot-password/request')
          .send({ identifier: 'reset.resend@example.com', resetMethod: 'EMAIL' });
        assert.strictEqual(okReq.status, 200);
        assert.strictEqual(okReq.body.success, true);
        assert.strictEqual(resetEmails.length, 1);
        assert.match(resetEmails[0].subject, /Password Reset OTP/i);

        const otpMatch = resetEmails[0].text.match(/Verification Code:\s*(\d{6})/);
        assert.ok(otpMatch, 'Forgot-password Resend email must contain 6-digit OTP');

        // Active OTP enforces 60s resend cooldown
        const activeOtp = await PasswordResetOTP.findOne({ resetMethod: 'EMAIL', isUsed: false });
        assert.ok(activeOtp);
        const cooldownRes = await request(app)
          .post('/api/auth/forgot-password/resend')
          .send({ identifier: 'reset.resend@example.com', resetMethod: 'EMAIL' });
        assert.strictEqual(cooldownRes.status, 429);

        // Verify OTP & confirm temporary password is delivered via Resend
        const verifyReset = await request(app)
          .post('/api/auth/forgot-password/verify')
          .send({ identifier: 'reset.resend@example.com', otp: otpMatch[1] });
        assert.strictEqual(verifyReset.status, 200);
        assert.strictEqual(verifyReset.body.success, true);
        assert.strictEqual(resetEmails.length, 2);
        assert.match(resetEmails[1].subject, /Temporary Recovery Password/i);
      } finally {
        process.env.RESEND_API_KEY = prevKey;
      }
    });
  });
});
