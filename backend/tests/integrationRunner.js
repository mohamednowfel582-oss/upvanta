process.env.NODE_ENV = 'test';
process.env.PORT = '5001';
process.env.OTP_EXPIRY_MINUTES = '10';
process.env.OTP_RESEND_COOLDOWN_SECONDS = '60';
process.env.MAX_OTP_ATTEMPTS = '3';

const assert = require('assert');
const { EventEmitter } = require('events');
const { Readable } = require('stream');
const { setupMockMongoose, db } = require('./mockDb');
setupMockMongoose();

const app = require('../server');
const User = require('../models/User');
const PasswordResetOTP = require('../models/PasswordResetOTP');
const PasswordResetHistory = require('../models/PasswordResetHistory');
const { getTestDeliveryInbox, clearTestDeliveryInbox } = require('../services/deliveryService');
const { hashOTP } = require('../utils/cryptoUtils');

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

async function runAllTests() {
  console.log('================================================================');
  console.log(' VYLO Module 2: Complete Integration & E2E Verification Suite');
  console.log('================================================================\n');

  let passed = 0;
  let total = 0;

  async function testCase(name, fn) {
    total++;
    try {
      await fn();
      console.log(`  [PASS] Test ${total}: ${name}`);
      passed++;
    } catch (err) {
      console.error(`  [FAIL] Test ${total}: ${name}`);
      console.error(`         Error: ${err.message}`);
      if (err.stack) console.error(`         ${err.stack.split('\n')[1]}`);
    }
  }

  // Reset database before suite
  db.reset();
  clearTestDeliveryInbox();

  // Seed user
  const initialUser = await User.create({
    name: 'Alex Johnson',
    email: 'alex@vylo.com',
    mobile: '+1234567890',
    password: 'OriginalPassword123'
  });

  // Test 1: Standard Login with Original Password
  await testCase('Standard Login with Original Credentials succeeds', async () => {
    const res = await callApp(app, 'POST', '/api/auth/login', {
      identifier: 'alex@vylo.com',
      password: 'OriginalPassword123'
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.mustChangePassword, false);
    assert.ok(res.body.token, 'Token should be returned');
  });

  // Test 2: Request Password Reset OTP (Email channel)
  let capturedOTP = null;
  await testCase('Request OTP via Email channel dispatches secure 6-digit OTP', async () => {
    clearTestDeliveryInbox();
    const res = await callApp(app, 'POST', '/api/auth/forgot-password/request', {
      identifier: 'alex@vylo.com',
      resetMethod: 'EMAIL'
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);

    const inbox = getTestDeliveryInbox();
    assert.strictEqual(inbox.length, 1);
    assert.strictEqual(inbox[0].type, 'OTP');
    assert.strictEqual(inbox[0].resetMethod, 'EMAIL');
    assert.match(inbox[0].otp, /^\d{6}$/);
    capturedOTP = inbox[0].otp;

    // Verify OTP was stored hashed, never plaintext
    assert.strictEqual(db.otps.length, 1);
    assert.strictEqual(db.otps[0].otpHash, hashOTP(capturedOTP));
    assert.notStrictEqual(db.otps[0].otpHash, capturedOTP);

    // Verify Audit Log entry created with PENDING
    const lastHistory = db.histories[db.histories.length - 1];
    assert.strictEqual(lastHistory.verificationStatus, 'PENDING');
    assert.strictEqual(lastHistory.resetMethod, 'EMAIL');
  });

  // Test 3: OTP Resend Cooldown Enforcement
  await testCase('Immediate resend triggers cooldown rate limit (429)', async () => {
    const res = await callApp(app, 'POST', '/api/auth/forgot-password/request', {
      identifier: 'alex@vylo.com',
      resetMethod: 'EMAIL'
    });
    assert.strictEqual(res.status, 429);
    assert.strictEqual(res.body.success, false);
    assert.match(res.body.message, /Please wait \d+ second\(s\) before requesting a new OTP\./);
  });

  // Test 4: Enforce 24-hour restriction with exact message
  await testCase('24-Hour restriction blocks subsequent requests with exact required message', async () => {
    // Clear active cooldown to test the 24-hour restriction specifically
    db.otps[0].resendCooldownUntil = new Date(Date.now() - 1000);

    const res = await callApp(app, 'POST', '/api/auth/forgot-password/request', {
      identifier: 'alex@vylo.com',
      resetMethod: 'EMAIL'
    });
    assert.strictEqual(res.status, 429);
    assert.strictEqual(res.body.success, false);
    // Requirement 8: "Block additional requests with this message: 'You can use this option only once per day.'"
    assert.strictEqual(res.body.message, 'You can use this option only once per day.');
  });

  // Test 5: Incorrect OTP verification
  await testCase('Incorrect OTP decrements attempts and logs FAILED', async () => {
    const res = await callApp(app, 'POST', '/api/auth/forgot-password/verify', {
      identifier: 'alex@vylo.com',
      otp: '000000'
    });
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.success, false);
    assert.match(res.body.message, /Invalid OTP\. 2 attempt\(s\) remaining\./);

    const lastHistory = db.histories[db.histories.length - 1];
    assert.strictEqual(lastHistory.verificationStatus, 'FAILED');
  });

  // Test 6: Repeated attempts lock the OTP
  await testCase('Exceeding max attempts locks OTP and rejects verification (403)', async () => {
    // Attempt 2
    await callApp(app, 'POST', '/api/auth/forgot-password/verify', { identifier: 'alex@vylo.com', otp: '111111' });
    // Attempt 3 (Lock threshold)
    const res = await callApp(app, 'POST', '/api/auth/forgot-password/verify', { identifier: 'alex@vylo.com', otp: '222222' });

    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.success, false);
    assert.strictEqual(res.body.message, 'Maximum verification attempts exceeded. This OTP is now locked.');

    const lastHistory = db.histories[db.histories.length - 1];
    assert.strictEqual(lastHistory.verificationStatus, 'LOCKED');
  });

  // Test 7: Expired OTP rejection
  await testCase('Expired OTP is rejected with 400 and logged as EXPIRED', async () => {
    // Manually create an expired OTP
    db.otps.push({
      _id: db.generateId(),
      userId: initialUser._id,
      otpHash: hashOTP('999999'),
      resetMethod: 'EMAIL',
      targetDestination: 'alex@vylo.com',
      expiresAt: new Date(Date.now() - 5000), // 5 seconds in the past
      resendCooldownUntil: new Date(Date.now() - 5000),
      attemptCount: 0,
      maxAttempts: 3,
      isUsed: false,
      isLocked: false
    });

    const res = await callApp(app, 'POST', '/api/auth/forgot-password/verify', {
      identifier: 'alex@vylo.com',
      otp: '999999'
    });
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.success, false);
    assert.strictEqual(res.body.message, 'OTP has expired. Please request a new one.');

    const lastHistory = db.histories[db.histories.length - 1];
    assert.strictEqual(lastHistory.verificationStatus, 'EXPIRED');
  });

  // Test 8: Successful OTP Verification & Temporary Password Delivery
  let capturedTempPassword = null;
  await testCase('Successful OTP Verification generates random temp password with strictly English letters', async () => {
    clearTestDeliveryInbox();

    // Create a fresh active OTP for the user
    const validOTP = '765432';
    db.otps.push({
      _id: db.generateId(),
      userId: initialUser._id,
      otpHash: hashOTP(validOTP),
      resetMethod: 'EMAIL',
      targetDestination: 'alex@vylo.com',
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      resendCooldownUntil: new Date(Date.now() + 60 * 1000),
      attemptCount: 0,
      maxAttempts: 3,
      isUsed: false,
      isLocked: false
    });

    const res = await callApp(app, 'POST', '/api/auth/forgot-password/verify', {
      identifier: 'alex@vylo.com',
      otp: validOTP
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.match(res.body.message, /OTP verified successfully\./);

    // Verify temp password dispatched to verified channel
    const inbox = getTestDeliveryInbox();
    const tempPassItem = inbox.find((i) => i.type === 'TEMP_PASSWORD');
    assert.ok(tempPassItem, 'Temporary password should be dispatched to channel');
    capturedTempPassword = tempPassItem.tempPassword;

    // Requirement 10: "Generate a random temporary password containing only uppercase and lowercase English letters."
    assert.strictEqual(capturedTempPassword.length, 12);
    assert.match(capturedTempPassword, /^[A-Za-z]+$/, 'Must contain ONLY uppercase and lowercase English letters');

    // Requirement 13: "Force password change after the next successful login."
    const updatedUser = await User.findById(initialUser._id);
    assert.strictEqual(updatedUser.mustChangePassword, true);

    // Requirement 14: Log VERIFIED in history
    const lastHistory = db.histories[db.histories.length - 1];
    assert.strictEqual(lastHistory.verificationStatus, 'VERIFIED');
  });

  // Test 9: Login with Temporary Password & mustChangePassword flag
  let authToken = null;
  await testCase('Login with temporary password returns mustChangePassword: true', async () => {
    assert.ok(capturedTempPassword, 'Captured temp password required');

    const res = await callApp(app, 'POST', '/api/auth/login', {
      identifier: 'alex@vylo.com',
      password: capturedTempPassword
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.mustChangePassword, true);
    assert.strictEqual(res.body.message, 'Login successful. Password change required before proceeding.');
    assert.ok(res.body.token, 'Token must be present');
    authToken = res.body.token;
  });

  // Test 10: Mandatory Password Change Enforcement
  await testCase('User changes password with token, clearing mustChangePassword', async () => {
    assert.ok(authToken, 'Auth token required');

    const res = await callApp(
      app,
      'POST',
      '/api/auth/change-password',
      {
        currentPassword: capturedTempPassword,
        newPassword: 'BrandNewPermanentPassword789'
      },
      { Authorization: `Bearer ${authToken}` }
    );

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.match(res.body.message, /Password changed successfully\./);

    const user = await User.findById(initialUser._id);
    assert.strictEqual(user.mustChangePassword, false);
  });

  // Test 11: Subsequent Login with New Permanent Password
  await testCase('Login with new permanent password succeeds with mustChangePassword: false', async () => {
    const res = await callApp(app, 'POST', '/api/auth/login', {
      identifier: 'alex@vylo.com',
      password: 'BrandNewPermanentPassword789'
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.mustChangePassword, false);

    // Verify old temp password no longer works
    const oldRes = await callApp(app, 'POST', '/api/auth/login', {
      identifier: 'alex@vylo.com',
      password: capturedTempPassword
    });
    assert.strictEqual(oldRes.status, 401);
  });

  // Test 12: Account Security History Retrieval
  await testCase('GET /api/auth/forgot-password/history returns complete audit log', async () => {
    const res = await callApp(
      app,
      'GET',
      '/api/auth/forgot-password/history',
      null,
      { Authorization: `Bearer ${authToken}` }
    );

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(Array.isArray(res.body.history));
    assert.ok(res.body.history.length >= 3);

    // Verify audit log properties
    const sample = res.body.history[0];
    assert.ok(sample.userId);
    assert.ok(sample.requestTimestamp);
    assert.ok(sample.verificationStatus);
    assert.ok(sample.ipAddress);
    assert.ok(sample.browser);
    assert.ok(sample.device);
    assert.ok(sample.resetMethod);
  });

  // Test 13: Mobile Recovery Channel Flow
  await testCase('Mobile recovery channel flow works identically with SMS dispatch', async () => {
    clearTestDeliveryInbox();

    // Create a new user with mobile
    const mobileUser = await User.create({
      name: 'Mobile Creator',
      email: 'mobile@vylo.com',
      mobile: '+9876543210',
      password: 'InitialPassword1'
    });

    // Request via MOBILE
    const reqRes = await callApp(app, 'POST', '/api/auth/forgot-password/request', {
      identifier: '+9876543210',
      resetMethod: 'MOBILE'
    });
    assert.strictEqual(reqRes.status, 200);

    const inbox = getTestDeliveryInbox();
    assert.strictEqual(inbox.length, 1);
    assert.strictEqual(inbox[0].resetMethod, 'MOBILE');
    assert.strictEqual(inbox[0].destination, '+9876543210');
    assert.match(inbox[0].otp, /^\d{6}$/);

    // Verify OTP
    const verifyRes = await callApp(app, 'POST', '/api/auth/forgot-password/verify', {
      identifier: '+9876543210',
      otp: inbox[0].otp
    });
    assert.strictEqual(verifyRes.status, 200);

    const tempItem = inbox.find((i) => i.type === 'TEMP_PASSWORD');
    assert.ok(tempItem);
    assert.strictEqual(tempItem.resetMethod, 'MOBILE');
    assert.match(tempItem.tempPassword, /^[A-Za-z]+$/);
  });

  console.log('\n================================================================');
  console.log(` RESULTS: ${passed}/${total} TESTS PASSED (${((passed / total) * 100).toFixed(0)}%)`);
  console.log('================================================================\n');

  if (passed === total) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runAllTests().catch((e) => {
  console.error('Fatal error in integration tests:', e);
  process.exit(1);
});
