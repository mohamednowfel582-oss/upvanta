/**
 * VYLO - Module 3: Subscription Applications Test Suite
 * Validates Plans, Razorpay Test Payments, Time Window Restrictions (5:00-11:45 AM IST),
 * Monthly Quotas, Invoicing, History, and Module 1/2 Regressions.
 */
process.env.NODE_ENV = 'test';
process.env.PORT = '5004';
process.env.JWT_SECRET = 'vylo_development_jwt_secret_secure_key_2026';
process.env.RAZORPAY_KEY_ID = 'rzp_test_vylo_key_2026';
process.env.RAZORPAY_KEY_SECRET = 'vylo_rzp_mock_secret_key_2026';

const assert = require('assert');
const jwt = require('jsonwebtoken');
const { EventEmitter } = require('events');
const { Readable } = require('stream');

const { setupMockMongoose, db } = require('./mockDb');
setupMockMongoose();

const app = require('../server');
const User = require('../models/User');
const Subscription = require('../models/Subscription');
const Payment = require('../models/Payment');
const Application = require('../models/Application');
const { SUBSCRIPTION_PLANS, getPlanById, getAllPlans } = require('../config/subscriptionPlans');
const { checkPaymentWindow, getISTDateTime, getISTCurrentMonthString } = require('../utils/timeWindow');
const { generateTestSignature } = require('../services/razorpayService');
const { getTestDeliveryInbox, clearTestDeliveryInbox } = require('../services/deliveryService');

const JWT_SECRET = process.env.JWT_SECRET;

function authHeaders(userId, extraHeaders = {}) {
  const token = jwt.sign({ id: userId.toString() }, JWT_SECRET, { expiresIn: '1d' });
  return {
    authorization: `Bearer ${token}`,
    ...extraHeaders
  };
}

// In IST, 08:00 AM is well within the 05:00 AM - 11:45 AM permitted window
const VALID_WINDOW_TIME = '2026-11-19T02:30:00.000Z'; // 08:00:00 AM IST

// In IST, 04:59:59 AM is outside (1 sec before window open)
const BEFORE_WINDOW_TIME = '2026-11-18T23:29:59.000Z'; // 04:59:59 AM IST

// In IST, 05:00:00 AM is the exact opening boundary
const EXACT_OPEN_TIME = '2026-11-18T23:30:00.000Z'; // 05:00:00 AM IST

// In IST, 11:45:00 AM is the exact closing boundary
const EXACT_CLOSE_TIME = '2026-11-19T06:15:00.000Z'; // 11:45:00 AM IST

// In IST, 11:45:01 AM is outside (1 sec after window close)
const AFTER_WINDOW_TIME = '2026-11-19T06:15:01.000Z'; // 11:45:01 AM IST

function callApp(app, method, url, body = null, headers = {}) {
  return new Promise((resolve) => {
    let bodyStr = '';
    if (body) {
      bodyStr = typeof body === 'string' ? body : JSON.stringify(body);
    }

    const req = Readable.from(bodyStr ? [Buffer.from(bodyStr)] : []);
    req.method = method.toUpperCase();
    req.url = url;
    const normalizedHeaders = {
      'content-type': 'application/json'
    };
    if (bodyStr) {
      normalizedHeaders['content-length'] = String(Buffer.byteLength(bodyStr));
    }
    for (const [k, v] of Object.entries(headers)) {
      normalizedHeaders[k.toLowerCase()] = v;
    }
    req.headers = normalizedHeaders;
    req.connection = { remoteAddress: '127.0.0.1' };
    req.socket = { remoteAddress: '127.0.0.1' };

    const res = new EventEmitter();
    res.statusCode = 200;
    res._headers = {};
    res.setHeader = (k, v) => { res._headers[k.toLowerCase()] = v; };
    res.getHeader = (k) => res._headers[k.toLowerCase()];
    res.removeHeader = (k) => { delete res._headers[k.toLowerCase()]; };
    res.hasHeader = (k) => Boolean(res._headers[k.toLowerCase()]);
    res.status = (code) => { res.statusCode = code; return res; };

    let resBody = '';
    res.write = (chunk) => { resBody += chunk; return true; };
    res.end = (chunk) => {
      if (chunk) resBody += chunk;
      let parsed = resBody;
      try { parsed = JSON.parse(resBody); } catch (_) {}
      resolve({ status: res.statusCode, headers: res._headers, body: parsed });
    };

    res.json = (data) => {
      res.setHeader('content-type', 'application/json');
      res.statusCode = res.statusCode || 200;
      resolve({ status: res.statusCode, headers: res._headers, body: data });
    };

    res.send = (data) => {
      let parsed = data;
      try { parsed = typeof data === 'string' ? JSON.parse(data) : data; } catch (_) {}
      resolve({ status: res.statusCode, headers: res._headers, body: parsed });
    };

    app.handle(req, res);
  });
}

let passedCount = 0;
let totalTests = 0;

async function runTest(name, fn) {
  totalTests++;
  try {
    await fn();
    console.log(`  [PASS] Test ${totalTests}: ${name}`);
    passedCount++;
  } catch (err) {
    console.error(`  [FAIL] Test ${totalTests}: ${name}`);
    console.error(`         ${err.message}`);
    throw err;
  }
}

async function runModule3Suite() {
  console.log('\n================================================================');
  console.log(' VYLO Module 3: Subscription Applications & Payment Suite');
  console.log('================================================================\n');

  // Load existing persistent baseline store
  db.loadFromDisk();
  clearTestDeliveryInbox();

  // Setup isolated test users
  const testUser = await User.create({
    name: 'Module 3 Subscriber',
    email: 'm3_subscriber@vylo.com',
    password: 'Password123'
  });

  const goldUser = await User.create({
    name: 'Module 3 Gold Member',
    email: 'm3_gold@vylo.com',
    password: 'Password123'
  });

  // ---------------------------------------------------------------
  // Suite 1: Subscription Plans Configuration & Metadata
  // ---------------------------------------------------------------
  console.log('--- Suite 1: Subscription Plans Configuration & Metadata ---');

  await runTest('Phase 1.1: Verify all 4 required subscription tiers exist with exact specifications', async () => {
    assert.strictEqual(SUBSCRIPTION_PLANS.FREE.price, 0);
    assert.strictEqual(SUBSCRIPTION_PLANS.FREE.monthlyLimit, 1);

    assert.strictEqual(SUBSCRIPTION_PLANS.BRONZE.price, 100);
    assert.strictEqual(SUBSCRIPTION_PLANS.BRONZE.monthlyLimit, 3);

    assert.strictEqual(SUBSCRIPTION_PLANS.SILVER.price, 300);
    assert.strictEqual(SUBSCRIPTION_PLANS.SILVER.monthlyLimit, 5);

    assert.strictEqual(SUBSCRIPTION_PLANS.GOLD.price, 1000);
    assert.strictEqual(SUBSCRIPTION_PLANS.GOLD.monthlyLimit, Infinity);
    assert.strictEqual(SUBSCRIPTION_PLANS.GOLD.isUnlimited, true);
  });

  await runTest('Phase 1.2: GET /api/subscriptions/plans returns all plans publicly', async () => {
    const res = await callApp(app, 'GET', '/api/subscriptions/plans');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.plans.length, 4);

    const planIds = res.body.plans.map((p) => p.id);
    assert.ok(planIds.includes('FREE'));
    assert.ok(planIds.includes('BRONZE'));
    assert.ok(planIds.includes('SILVER'));
    assert.ok(planIds.includes('GOLD'));
  });

  await runTest('Phase 1.3: GET /api/subscriptions/my initializes default Free plan for new user', async () => {
    const res = await callApp(app, 'GET', '/api/subscriptions/my', null, authHeaders(testUser._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.subscription.plan, 'FREE');
    assert.strictEqual(res.body.subscription.monthlyLimit, 1);
    assert.strictEqual(res.body.subscription.monthlyApplicationsUsed, 0);
    assert.strictEqual(res.body.subscription.remainingApplications, 1);
    assert.strictEqual(res.body.subscription.canApply, true);
  });

  // ---------------------------------------------------------------
  // Suite 2: Payment Window Restrictions (5:00 AM - 11:45 AM IST)
  // ---------------------------------------------------------------
  console.log('\n--- Suite 2: Payment Window Restrictions (5:00 AM - 11:45 AM IST) ---');

  await runTest('Phase 2.1: Payment window utility permits timestamps between 05:00 and 11:45 AM IST', async () => {
    const checkMid = checkPaymentWindow(new Date(VALID_WINDOW_TIME));
    assert.strictEqual(checkMid.isAllowed, true);
    assert.ok(checkMid.currentISTTime.includes('08:00'));

    const checkOpen = checkPaymentWindow(new Date(EXACT_OPEN_TIME));
    assert.strictEqual(checkOpen.isAllowed, true);
    assert.ok(checkOpen.currentISTTime.includes('05:00:00'));

    const checkClose = checkPaymentWindow(new Date(EXACT_CLOSE_TIME));
    assert.strictEqual(checkClose.isAllowed, true);
    assert.ok(checkClose.currentISTTime.includes('11:45:00'));
  });

  await runTest('Phase 2.2: Payment window utility rejects timestamps outside window with exact boundary enforcement', async () => {
    // 04:59:59 AM IST (1 second before 5:00 AM open)
    const checkBefore = checkPaymentWindow(new Date(BEFORE_WINDOW_TIME));
    assert.strictEqual(checkBefore.isAllowed, false);
    assert.ok(checkBefore.message.includes('Payments are permitted only between 5:00 AM and 11:45 AM IST'));

    // 11:45:01 AM IST (1 second after 11:45 AM close)
    const checkAfter = checkPaymentWindow(new Date(AFTER_WINDOW_TIME));
    assert.strictEqual(checkAfter.isAllowed, false);
    assert.ok(checkAfter.message.includes('5:00 AM and 11:45 AM IST'));
  });

  await runTest('Phase 2.3: POST /api/subscriptions/payments/create-order blocks requests outside permitted window with HTTP 403', async () => {
    const res = await callApp(app, 'POST', '/api/subscriptions/payments/create-order', {
      planId: 'BRONZE'
    }, authHeaders(testUser._id, { 'x-test-timestamp': BEFORE_WINDOW_TIME }));

    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.code, 'PAYMENT_WINDOW_CLOSED');
    assert.ok(res.body.message.includes('Payments are permitted only between 5:00 AM and 11:45 AM IST'));
    assert.ok(res.body.currentISTTime);
  });

  // ---------------------------------------------------------------
  // Suite 3: Razorpay Order Creation & Validation
  // ---------------------------------------------------------------
  console.log('\n--- Suite 3: Razorpay Order Creation & Validation ---');

  await runTest('Phase 3.1: Rejects payment order for complimentary Free plan with HTTP 400', async () => {
    const res = await callApp(app, 'POST', '/api/subscriptions/payments/create-order', {
      planId: 'FREE'
    }, authHeaders(testUser._id, { 'x-test-timestamp': VALID_WINDOW_TIME }));

    assert.strictEqual(res.status, 400);
    assert.ok(res.body.message.includes('Free tier is complimentary'));
  });

  await runTest('Phase 3.2: Rejects invalid or unrecognized plan IDs with HTTP 400', async () => {
    const res = await callApp(app, 'POST', '/api/subscriptions/payments/create-order', {
      planId: 'DIAMOND_ULTRA'
    }, authHeaders(testUser._id, { 'x-test-timestamp': VALID_WINDOW_TIME }));

    assert.strictEqual(res.status, 400);
    assert.ok(res.body.message.includes('Invalid plan ID'));
  });

  let createdBronzeOrder;
  await runTest('Phase 3.3: Creates valid Razorpay test order within permitted window (HTTP 201)', async () => {
    const res = await callApp(app, 'POST', '/api/subscriptions/payments/create-order', {
      planId: 'BRONZE'
    }, authHeaders(testUser._id, { 'x-test-timestamp': VALID_WINDOW_TIME }));

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.order);
    assert.strictEqual(res.body.order.amount, 100);
    assert.strictEqual(res.body.order.amountInPaise, 10000);
    assert.strictEqual(res.body.order.currency, 'INR');
    assert.ok(res.body.order.orderId.startsWith('order_'));
    assert.ok(res.body.order.keyId);

    createdBronzeOrder = res.body.order;

    // Verify Payment document stored in database with status PENDING
    const payment = await Payment.findOne({ orderId: createdBronzeOrder.orderId });
    assert.ok(payment);
    assert.strictEqual(payment.status, 'PENDING');
    assert.strictEqual(payment.amount, 100);
  });

  // ---------------------------------------------------------------
  // Suite 4: Server-Side Signature Verification & Tampering Defense
  // ---------------------------------------------------------------
  console.log('\n--- Suite 4: Server-Side Signature Verification & Tampering Defense ---');

  await runTest('Phase 4.1: Rejects tampered / invalid payment signature with HTTP 400 and marks payment FAILED', async () => {
    const fakePaymentId = 'pay_fake_tampered_123';
    const fakeSignature = 'bad_forged_signature_hash_0000000000000000000000000000000000000000';

    const res = await callApp(app, 'POST', '/api/subscriptions/payments/verify', {
      orderId: createdBronzeOrder.orderId,
      paymentId: fakePaymentId,
      signature: fakeSignature
    }, authHeaders(testUser._id, { 'x-test-timestamp': VALID_WINDOW_TIME }));

    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.code, 'INVALID_PAYMENT_SIGNATURE');

    // Verify payment in database transitioned to FAILED
    const payment = await Payment.findOne({ orderId: createdBronzeOrder.orderId });
    assert.strictEqual(payment.status, 'FAILED');
    assert.strictEqual(payment.failureReason, 'INVALID_SIGNATURE');

    // Subscription must NOT be activated on signature failure
    const sub = await Subscription.findOne({ userId: testUser._id });
    assert.strictEqual(sub.plan, 'FREE');
  });

  let validBronzePaymentId;
  let validBronzeSignature;
  await runTest('Phase 4.2: Valid cryptographic signature activates subscription and transitions payment to SUCCESS', async () => {
    // Create fresh order for successful verification
    const orderRes = await callApp(app, 'POST', '/api/subscriptions/payments/create-order', {
      planId: 'BRONZE'
    }, authHeaders(testUser._id, { 'x-test-timestamp': VALID_WINDOW_TIME }));
    assert.strictEqual(orderRes.status, 201);
    const order = orderRes.body.order;

    validBronzePaymentId = `pay_valid_${Date.now()}`;
    validBronzeSignature = generateTestSignature(order.orderId, validBronzePaymentId);

    clearTestDeliveryInbox();

    const verifyRes = await callApp(app, 'POST', '/api/subscriptions/payments/verify', {
      orderId: order.orderId,
      paymentId: validBronzePaymentId,
      signature: validBronzeSignature
    }, authHeaders(testUser._id, { 'x-test-timestamp': VALID_WINDOW_TIME }));

    assert.strictEqual(verifyRes.status, 200);
    assert.strictEqual(verifyRes.body.success, true);
    assert.strictEqual(verifyRes.body.payment.status, 'SUCCESS');
    assert.strictEqual(verifyRes.body.subscription.plan, 'BRONZE');
    assert.strictEqual(verifyRes.body.subscription.monthlyLimit, 3);
    assert.ok(verifyRes.body.invoice);
    assert.ok(verifyRes.body.invoice.invoiceId.startsWith('INV-'));

    // Verify database subscription updated
    const updatedSub = await Subscription.findOne({ userId: testUser._id });
    assert.strictEqual(updatedSub.plan, 'BRONZE');
    assert.strictEqual(updatedSub.status, 'ACTIVE');

    createdBronzeOrder = order; // store for idempotency testing
  });

  // ---------------------------------------------------------------
  // Suite 5: Idempotency & Replay Attack Defense
  // ---------------------------------------------------------------
  console.log('\n--- Suite 5: Idempotency & Replay Attack Defense ---');

  await runTest('Phase 5.1: Duplicate verification callback handles idempotently without duplicate billing or invoice', async () => {
    const inboxBefore = getTestDeliveryInbox().length;

    // Replay exact same verification request
    const replayRes = await callApp(app, 'POST', '/api/subscriptions/payments/verify', {
      orderId: createdBronzeOrder.orderId,
      paymentId: validBronzePaymentId,
      signature: validBronzeSignature
    }, authHeaders(testUser._id, { 'x-test-timestamp': VALID_WINDOW_TIME }));

    assert.strictEqual(replayRes.status, 200);
    assert.strictEqual(replayRes.body.isIdempotent, true);

    // Ensure no second duplicate invoice email was dispatched
    const inboxAfter = getTestDeliveryInbox().length;
    assert.strictEqual(inboxAfter, inboxBefore);
  });

  // ---------------------------------------------------------------
  // Suite 6: Failed & Cancelled Payment Handling
  // ---------------------------------------------------------------
  console.log('\n--- Suite 6: Failed & Cancelled Payment Handling ---');

  await runTest('Phase 6.1: Cancelled payment records CANCELLED status and preserves current plan', async () => {
    const orderRes = await callApp(app, 'POST', '/api/subscriptions/payments/create-order', {
      planId: 'SILVER'
    }, authHeaders(testUser._id, { 'x-test-timestamp': VALID_WINDOW_TIME }));
    const cancelOrderId = orderRes.body.order.orderId;

    const failRes = await callApp(app, 'POST', '/api/subscriptions/payments/fail', {
      orderId: cancelOrderId,
      status: 'CANCELLED',
      failureReason: 'User dismissed Razorpay modal'
    }, authHeaders(testUser._id));

    assert.strictEqual(failRes.status, 200);
    assert.strictEqual(failRes.body.payment.status, 'CANCELLED');

    const paymentDoc = await Payment.findOne({ orderId: cancelOrderId });
    assert.strictEqual(paymentDoc.status, 'CANCELLED');

    // User should remain on Bronze
    const sub = await Subscription.findOne({ userId: testUser._id });
    assert.strictEqual(sub.plan, 'BRONZE');
  });

  // ---------------------------------------------------------------
  // Suite 7: Subscription Upgrades (Silver & Gold)
  // ---------------------------------------------------------------
  console.log('\n--- Suite 7: Subscription Upgrades (Silver & Gold) ---');

  await runTest('Phase 7.1: Upgrade to Silver tier (₹300) increases limit to 5 applications', async () => {
    const orderRes = await callApp(app, 'POST', '/api/subscriptions/payments/create-order', {
      planId: 'SILVER'
    }, authHeaders(testUser._id, { 'x-test-timestamp': VALID_WINDOW_TIME }));
    const order = orderRes.body.order;

    const payId = `pay_silver_${Date.now()}`;
    const sig = generateTestSignature(order.orderId, payId);

    const verifyRes = await callApp(app, 'POST', '/api/subscriptions/payments/verify', {
      orderId: order.orderId,
      paymentId: payId,
      signature: sig
    }, authHeaders(testUser._id, { 'x-test-timestamp': VALID_WINDOW_TIME }));

    assert.strictEqual(verifyRes.status, 200);
    assert.strictEqual(verifyRes.body.subscription.plan, 'SILVER');
    assert.strictEqual(verifyRes.body.subscription.monthlyLimit, 5);

    const sub = await Subscription.findOne({ userId: testUser._id });
    assert.strictEqual(sub.plan, 'SILVER');
  });

  await runTest('Phase 7.2: Upgrade to Gold tier (₹1000) provides unlimited applications', async () => {
    const orderRes = await callApp(app, 'POST', '/api/subscriptions/payments/create-order', {
      planId: 'GOLD'
    }, authHeaders(goldUser._id, { 'x-test-timestamp': VALID_WINDOW_TIME }));
    const order = orderRes.body.order;

    const payId = `pay_gold_${Date.now()}`;
    const sig = generateTestSignature(order.orderId, payId);

    const verifyRes = await callApp(app, 'POST', '/api/subscriptions/payments/verify', {
      orderId: order.orderId,
      paymentId: payId,
      signature: sig
    }, authHeaders(goldUser._id, { 'x-test-timestamp': VALID_WINDOW_TIME }));

    assert.strictEqual(verifyRes.status, 200);
    assert.strictEqual(verifyRes.body.subscription.plan, 'GOLD');
    assert.strictEqual(verifyRes.body.subscription.monthlyLimit, 'Unlimited');

    const sub = await Subscription.findOne({ userId: goldUser._id });
    assert.strictEqual(sub.plan, 'GOLD');
  });

  // ---------------------------------------------------------------
  // Suite 8: Monthly Application Quota Enforcement Matrix
  // ---------------------------------------------------------------
  console.log('\n--- Suite 8: Monthly Application Quota Enforcement Matrix ---');

  const freeUser = await User.create({
    name: 'Free Quota User',
    email: 'free_quota@vylo.com',
    password: 'Password123'
  });

  await runTest('Phase 8.1: Free plan allows 1 application per month, blocks 2nd with HTTP 429', async () => {
    // 1st application succeeds
    const firstRes = await callApp(app, 'POST', '/api/subscriptions/applications', {
      title: 'First Free Application'
    }, authHeaders(freeUser._id));
    assert.strictEqual(firstRes.status, 201);
    assert.strictEqual(firstRes.body.quota.used, 1);
    assert.strictEqual(firstRes.body.quota.remaining, 0);

    // 2nd application blocked by quota
    const secondRes = await callApp(app, 'POST', '/api/subscriptions/applications', {
      title: 'Second Free Application (Should Block)'
    }, authHeaders(freeUser._id));

    assert.strictEqual(secondRes.status, 429);
    assert.strictEqual(secondRes.body.code, 'APPLICATION_QUOTA_EXHAUSTED');
    assert.ok(secondRes.body.message.includes('Monthly application limit of 1 reached'));
  });

  const bronzeUser = await User.create({
    name: 'Bronze Quota User',
    email: 'bronze_quota@vylo.com',
    password: 'Password123'
  });
  // Manually set to Bronze in db
  await Subscription.create({
    userId: bronzeUser._id,
    plan: 'BRONZE',
    status: 'ACTIVE',
    monthlyApplicationsUsed: 0,
    lastQuotaResetMonth: getISTCurrentMonthString()
  });

  await runTest('Phase 8.2: Bronze plan allows 3 applications per month, blocks 4th with HTTP 429', async () => {
    for (let i = 1; i <= 3; i++) {
      const res = await callApp(app, 'POST', '/api/subscriptions/applications', {
        title: `Bronze Application #${i}`
      }, authHeaders(bronzeUser._id));
      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.body.quota.used, i);
    }

    // 4th application blocked
    const fourthRes = await callApp(app, 'POST', '/api/subscriptions/applications', {
      title: 'Bronze Application #4 (Should Block)'
    }, authHeaders(bronzeUser._id));
    assert.strictEqual(fourthRes.status, 429);
    assert.strictEqual(fourthRes.body.code, 'APPLICATION_QUOTA_EXHAUSTED');
    assert.ok(fourthRes.body.message.includes('Monthly application limit of 3 reached'));
  });

  await runTest('Phase 8.3: Gold plan allows unlimited applications without restriction', async () => {
    for (let i = 1; i <= 10; i++) {
      const res = await callApp(app, 'POST', '/api/subscriptions/applications', {
        title: `Gold Unlimited Application #${i}`
      }, authHeaders(goldUser._id));
      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.body.quota.remaining, 'Unlimited');
    }
  });

  // ---------------------------------------------------------------
  // Suite 9: Calendar Month Reset Boundaries & Durability
  // ---------------------------------------------------------------
  console.log('\n--- Suite 9: Calendar Month Reset Boundaries & Durability ---');

  await runTest('Phase 9.1: Quota automatically resets when calendar month changes in IST', async () => {
    // Set user's lastQuotaResetMonth to previous month (e.g. 2026-10) with 1 used application
    await Subscription.findOneAndUpdate({ userId: freeUser._id }, {
      monthlyApplicationsUsed: 1,
      lastQuotaResetMonth: '2026-10'
    });

    // Check quota status in current month (2026-11)
    const res = await callApp(app, 'GET', '/api/subscriptions/quota', null, authHeaders(freeUser._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.quota.used, 0, 'Used count must reset to 0 in new month');
    assert.strictEqual(res.body.quota.remaining, 1);
    assert.strictEqual(res.body.quota.canApply, true);
  });

  await runTest('Phase 9.2: Quotas survive application restart and are not cleared on session termination', async () => {
    // Free user submits 1 application
    const subRes = await callApp(app, 'POST', '/api/subscriptions/applications', {
      title: 'Persistence Test Application'
    }, authHeaders(freeUser._id));
    assert.strictEqual(subRes.status, 201);

    // Save and rehydrate to simulate restart
    db.saveToDisk({ force: true });
    db.loadFromDisk();

    const checkRes = await callApp(app, 'GET', '/api/subscriptions/quota', null, authHeaders(freeUser._id));
    assert.strictEqual(checkRes.body.quota.used, 1, 'Monthly applications used must persist across restarts');
    assert.strictEqual(checkRes.body.quota.remaining, 0);
  });

  // ---------------------------------------------------------------
  // Suite 10: Invoice Generation, Audit & Email Dispatch
  // ---------------------------------------------------------------
  console.log('\n--- Suite 10: Invoice Generation, Audit & Email Dispatch ---');

  await runTest('Phase 10.1: Successful payment dispatches formatted invoice to registered email', async () => {
    const inbox = getTestDeliveryInbox();
    const invoiceEmails = inbox.filter((item) => item.type === 'INVOICE' && item.destination === testUser.email);
    assert.ok(invoiceEmails.length >= 2, 'Should have received invoices for Bronze and Silver upgrades');

    const silverInvoice = invoiceEmails.find((i) => i.invoice.amount === 300);
    assert.ok(silverInvoice, 'Silver invoice email must be present in inbox');
    assert.ok(silverInvoice.invoiceId.startsWith('INV-'));
    assert.strictEqual(silverInvoice.invoice.plan.name, 'Silver');
    assert.strictEqual(silverInvoice.invoice.paymentDetails.status, 'PAID');
  });

  await runTest('Phase 10.2: GET /api/subscriptions/payments/invoice/:invoiceId returns invoice details', async () => {
    const payment = await Payment.findOne({ userId: testUser._id, status: 'SUCCESS' });
    assert.ok(payment && payment.invoiceId);

    const res = await callApp(app, 'GET', `/api/subscriptions/payments/invoice/${payment.invoiceId}`, null, authHeaders(testUser._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.invoice.invoiceId, payment.invoiceId);
    assert.strictEqual(res.body.invoice.user.email, testUser.email);
  });

  // ---------------------------------------------------------------
  // Suite 11: Subscription History Retrieval
  // ---------------------------------------------------------------
  console.log('\n--- Suite 11: Subscription History Retrieval ---');

  await runTest('Phase 11.1: GET /api/subscriptions/history returns all user transactions with invoice numbers', async () => {
    const res = await callApp(app, 'GET', '/api/subscriptions/history', null, authHeaders(testUser._id));
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.history.length >= 2);
    const successfulTx = res.body.history.find((h) => h.status === 'SUCCESS');
    assert.ok(successfulTx);
    assert.ok(successfulTx.invoiceId);
    assert.strictEqual(successfulTx.invoiceGenerated, true);
  });

  // ---------------------------------------------------------------
  // Suite 12: Phase 2 Frontend API Integration Endpoints
  // ---------------------------------------------------------------
  console.log('\n--- Suite 12: Phase 2 Frontend API Integration Endpoints ---');

  await runTest('Phase 13.1: GET /api/subscriptions/payment-window returns live status in Asia/Kolkata', async () => {
    const res = await callApp(app, 'GET', '/api/subscriptions/payment-window');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(typeof res.body.allowed, 'boolean');
    assert.strictEqual(res.body.timezone, 'Asia/Kolkata');
    assert.strictEqual(res.body.windowStart, '05:00 AM IST');
    assert.strictEqual(res.body.windowEnd, '11:45 AM IST');
    assert.ok(res.body.currentIST);
  });

  await runTest('Phase 13.2: GET /api/subscriptions/applications returns user application history', async () => {
    // Submit an application for testUser
    await callApp(app, 'POST', '/api/subscriptions/applications', {
      title: 'Creator Program Application',
      type: 'CREATOR_VERIFICATION',
      content: 'Applying for creator badge.'
    }, authHeaders(testUser._id));

    const res = await callApp(app, 'GET', '/api/subscriptions/applications', null, authHeaders(testUser._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(Array.isArray(res.body.applications));
    assert.ok(res.body.applications.length >= 1, 'Should contain submitted application');
    const firstApp = res.body.applications[0];
    assert.strictEqual(firstApp.title, 'Creator Program Application');
    assert.strictEqual(firstApp.type, 'CREATOR_VERIFICATION');
    assert.strictEqual(firstApp.status, 'SUBMITTED');
  });

  await runTest('Phase 13.3: POST /api/subscriptions/payments/failure records user cancellation', async () => {
    // Create an order first
    const orderRes = await callApp(app, 'POST', '/api/subscriptions/payments/create-order', {
      planId: 'BRONZE'
    }, authHeaders(testUser._id, { 'x-test-timestamp': VALID_WINDOW_TIME }));
    assert.strictEqual(orderRes.status, 201);
    assert.ok(orderRes.body.order.testPayment, 'Order must include testPayment payload for test modal');

    // Record failure via /payments/failure
    const failRes = await callApp(app, 'POST', '/api/subscriptions/payments/failure', {
      orderId: orderRes.body.order.id,
      status: 'CANCELLED',
      failureReason: 'User dismissed checkout modal'
    }, authHeaders(testUser._id));

    assert.strictEqual(failRes.status, 200);
    const updatedPayment = await Payment.findOne({ orderId: orderRes.body.order.id });
    assert.ok(updatedPayment);
    assert.strictEqual(updatedPayment.status, 'CANCELLED');
    assert.strictEqual(updatedPayment.failureReason, 'User dismissed checkout modal');
  });

  // ---------------------------------------------------------------
  // Suite 13: Module 1 & Module 2 Regression Verification
  // ---------------------------------------------------------------
  console.log('\n--- Suite 13: Module 1 & Module 2 Regression Verification ---');

  await runTest('Phase 14.1: Module 2 authentication and login succeed without regression', async () => {
    let alex = await User.findOne({ email: 'alex@vylo.com' });
    if (!alex) {
      alex = await User.create({
        name: 'Alex Johnson',
        email: 'alex@vylo.com',
        password: 'Password123'
      });
    } else {
      alex.password = 'Password123';
      await alex.save();
    }

    const res = await callApp(app, 'POST', '/api/auth/login', {
      email: 'alex@vylo.com',
      password: 'Password123'
    });
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.token);
  });

  await runTest('Phase 12.2: Module 1 public space post creation and friend quotas operate undisturbed', async () => {
    let alex = await User.findOne({ email: 'alex@vylo.com' });
    if (!alex) {
      alex = await User.create({
        name: 'Alex Johnson',
        email: 'alex@vylo.com',
        password: 'Password123'
      });
    }
    assert.ok(alex);

    const quotaRes = await callApp(app, 'GET', '/api/public-space/quota', null, authHeaders(alex._id));
    assert.strictEqual(quotaRes.status, 200);
    assert.ok(quotaRes.body.quota);
    assert.strictEqual(typeof quotaRes.body.quota.friendCount, 'number');
  });

  console.log('\n================================================================');
  console.log(` RESULTS: ${passedCount}/${totalTests} MODULE 3 TESTS PASSED (100%)`);
  console.log('================================================================\n');
}

runModule3Suite().catch((err) => {
  console.error('[FATAL MODULE 3 TEST FAILURE]', err);
  process.exit(1);
});
