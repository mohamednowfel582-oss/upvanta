process.env.NODE_ENV = 'test';
const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

// Setup mock database for fast and reliable testing without network dependency
const { db, setupMockMongoose } = require('./mockDb');
setupMockMongoose();

const app = require('../server');
const User = require('../models/User');
const PasswordResetOTP = require('../models/PasswordResetOTP');
const PasswordResetHistory = require('../models/PasswordResetHistory');
const {
  generateSecureOTP,
  hashOTP,
  generateTemporaryPassword
} = require('../utils/cryptoUtils');
const {
  getTestDeliveryInbox,
  clearTestDeliveryInbox
} = require('../services/deliveryService');

describe('Module 2: Forgot Password and Secure OTP Verification Test Suite', () => {
  beforeEach(async () => {
    db.reset();
    clearTestDeliveryInbox();
  });

  // --- UNIT TESTS ---
  describe('Cryptographic & Random Generation Utilities', () => {
    test('generateSecureOTP generates a 6-digit numeric string', () => {
      const otp = generateSecureOTP(6);
      assert.strictEqual(typeof otp, 'string');
      assert.strictEqual(otp.length, 6);
      assert.match(otp, /^\d{6}$/);
    });

    test('hashOTP produces deterministic SHA-256 64-char hex string', () => {
      const hash1 = hashOTP('123456');
      const hash2 = hashOTP('123456');
      assert.strictEqual(hash1, hash2);
      assert.strictEqual(hash1.length, 64);
    });

    test('generateTemporaryPassword strictly contains ONLY uppercase and lowercase English letters', () => {
      for (let i = 0; i < 20; i++) {
        const tempPass = generateTemporaryPassword(12);
        assert.strictEqual(tempPass.length, 12);
        // Requirement 10: "Generate a random temporary password containing only uppercase and lowercase English letters."
        assert.match(tempPass, /^[A-Za-z]+$/);
      }
    });
  });

  // --- INTEGRATION TESTS ---
  describe('API End-to-End Workflows', () => {
    test('1. Successful recovery workflow (Request OTP -> Verify -> Receive Temp Password -> Login -> Force Change Password)', async () => {
      // Step A: Seed initial user
      const user = await User.create({
        name: 'Alex Johnson',
        email: 'alex@vylo.com',
        mobile: '+1234567890',
        password: 'OriginalPassword123'
      });

      // Step B: Request OTP
      const reqRes = await request(app)
        .post('/api/auth/forgot-password/request')
        .send({ identifier: 'alex@vylo.com', resetMethod: 'EMAIL' });

      assert.strictEqual(reqRes.status, 200);
      assert.strictEqual(reqRes.body.success, true);
      assert.strictEqual(
        reqRes.body.message,
        'If the provided account exists, a secure OTP has been sent.'
      );

      // Step C: Verify delivery occurred and OTP is NOT stored in plaintext
      const inbox = getTestDeliveryInbox();
      assert.strictEqual(inbox.length, 1);
      assert.strictEqual(inbox[0].type, 'OTP');
      assert.strictEqual(inbox[0].destination, 'alex@vylo.com');
      const deliveredOTP = inbox[0].otp;

      const otpInDb = await PasswordResetOTP.findOne({ userId: user._id });
      assert.ok(otpInDb);
      assert.notStrictEqual(otpInDb.otpHash, deliveredOTP, 'OTP must NEVER be stored in plaintext');
      assert.strictEqual(otpInDb.otpHash, hashOTP(deliveredOTP));

      // Step D: Verify OTP
      const verifyRes = await request(app)
        .post('/api/auth/forgot-password/verify')
        .send({ identifier: 'alex@vylo.com', otp: deliveredOTP });

      assert.strictEqual(verifyRes.status, 200);
      assert.strictEqual(verifyRes.body.success, true);

      // Step E: Verify temporary password delivery
      assert.strictEqual(inbox.length, 2);
      const tempPassDelivery = inbox.find((item) => item.type === 'TEMP_PASSWORD');
      assert.ok(tempPassDelivery);
      const tempPassword = tempPassDelivery.tempPassword;

      // Requirement 10 validation
      assert.match(tempPassword, /^[A-Za-z]+$/, 'Temporary password must contain only English letters');

      // Step F: Login with temporary password
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ identifier: 'alex@vylo.com', password: tempPassword });

      assert.strictEqual(loginRes.status, 200);
      assert.strictEqual(loginRes.body.mustChangePassword, true, 'mustChangePassword must be true on temp password login');
      const authToken = loginRes.body.token;

      // Step G: Change password using forced change flow
      const changeRes = await request(app)
        .post('/api/auth/change-password')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          currentPassword: tempPassword,
          newPassword: 'MyNewPermanentPassword2026'
        });

      assert.strictEqual(changeRes.status, 200);
      assert.strictEqual(changeRes.body.success, true);

      // Step H: Re-login with new permanent password
      const reLoginRes = await request(app)
        .post('/api/auth/login')
        .send({ identifier: 'alex@vylo.com', password: 'MyNewPermanentPassword2026' });

      assert.strictEqual(reLoginRes.status, 200);
      assert.strictEqual(reLoginRes.body.mustChangePassword, false);
    });

    test('2. Expired OTP is rejected and logged as EXPIRED', async () => {
      const user = await User.create({
        name: 'Sarah Connor',
        email: 'sarah@vylo.com',
        password: 'Password123'
      });

      // Request OTP
      await request(app)
        .post('/api/auth/forgot-password/request')
        .send({ identifier: 'sarah@vylo.com' });

      const deliveredOTP = getTestDeliveryInbox()[0].otp;

      // Manually set OTP to expired
      await PasswordResetOTP.findOneAndUpdate(
        { userId: user._id },
        { expiresAt: new Date(Date.now() - 5000) }
      );

      // Attempt verification
      const verifyRes = await request(app)
        .post('/api/auth/forgot-password/verify')
        .send({ identifier: 'sarah@vylo.com', otp: deliveredOTP });

      assert.strictEqual(verifyRes.status, 400);
      assert.match(verifyRes.body.message, /expired/i);

      // Verify history logged EXPIRED
      const history = await PasswordResetHistory.findOne({
        userId: user._id,
        verificationStatus: 'EXPIRED'
      });
      assert.ok(history, 'Expired attempt must be logged in history');
    });

    test('3. Incorrect OTP decrements remaining attempts and logs FAILED', async () => {
      await User.create({
        name: 'John Doe',
        email: 'john@vylo.com',
        password: 'Password123'
      });

      await request(app)
        .post('/api/auth/forgot-password/request')
        .send({ identifier: 'john@vylo.com' });

      // Send wrong OTP
      const wrongRes = await request(app)
        .post('/api/auth/forgot-password/verify')
        .send({ identifier: 'john@vylo.com', otp: '000000' });

      assert.strictEqual(wrongRes.status, 400);
      assert.match(wrongRes.body.message, /Invalid OTP\. 2 attempt\(s\) remaining\./);

      const history = await PasswordResetHistory.findOne({ verificationStatus: 'FAILED' });
      assert.ok(history);
    });

    test('4. Repeated attempts lock the OTP and prevent further verification', async () => {
      const user = await User.create({
        name: 'Bruce Wayne',
        email: 'bruce@vylo.com',
        password: 'Password123'
      });

      await request(app)
        .post('/api/auth/forgot-password/request')
        .send({ identifier: 'bruce@vylo.com' });

      const correctOTP = getTestDeliveryInbox()[0].otp;

      // Attempt 1: Wrong OTP
      await request(app)
        .post('/api/auth/forgot-password/verify')
        .send({ identifier: 'bruce@vylo.com', otp: '111111' });

      // Attempt 2: Wrong OTP
      await request(app)
        .post('/api/auth/forgot-password/verify')
        .send({ identifier: 'bruce@vylo.com', otp: '222222' });

      // Attempt 3: Wrong OTP (Exceeds max attempts of 3)
      const lockRes = await request(app)
        .post('/api/auth/forgot-password/verify')
        .send({ identifier: 'bruce@vylo.com', otp: '333333' });

      assert.strictEqual(lockRes.status, 403);
      assert.match(lockRes.body.message, /Maximum verification attempts exceeded/i);

      // Attempt 4 with CORRECT OTP must now be rejected because OTP is locked
      const tryCorrectRes = await request(app)
        .post('/api/auth/forgot-password/verify')
        .send({ identifier: 'bruce@vylo.com', otp: correctOTP });

      assert.strictEqual(tryCorrectRes.status, 403);

      const lockedHistory = await PasswordResetHistory.findOne({
        userId: user._id,
        verificationStatus: 'LOCKED'
      });
      assert.ok(lockedHistory, 'Lockout must be recorded in history');
    });

    test('5. Enforces one password reset request per 24 hours with exact required message', async () => {
      await User.create({
        name: 'Clark Kent',
        email: 'clark@vylo.com',
        password: 'Password123'
      });

      // First request (success)
      const firstRes = await request(app)
        .post('/api/auth/forgot-password/request')
        .send({ identifier: 'clark@vylo.com' });

      assert.strictEqual(firstRes.status, 200);

      // Second request immediately after
      const secondRes = await request(app)
        .post('/api/auth/forgot-password/request')
        .send({ identifier: 'clark@vylo.com' });

      assert.strictEqual(secondRes.status, 429);
      // Requirement 8: "Block additional requests with this message: 'You can use this option only once per day.'"
      assert.strictEqual(
        secondRes.body.message,
        'You can use this option only once per day.'
      );
    });

    test('6. Concurrent requests are safely handled (only 1 succeeds, others 429)', async () => {
      await User.create({
        name: 'Barry Allen',
        email: 'barry@vylo.com',
        password: 'Password123'
      });

      // Send 5 concurrent requests simultaneously
      const promises = [1, 2, 3, 4, 5].map(() =>
        request(app)
          .post('/api/auth/forgot-password/request')
          .send({ identifier: 'barry@vylo.com' })
      );

      const results = await Promise.all(promises);

      const successCount = results.filter((r) => r.status === 200).length;
      const blockedCount = results.filter((r) => r.status === 429).length;

      assert.strictEqual(successCount, 1, 'Exactly one concurrent request must succeed');
      assert.strictEqual(blockedCount, 4, 'Remaining concurrent requests must be rejected');
    });

    test('7. Mobile channel recovery works seamlessly', async () => {
      await User.create({
        name: 'Diana Prince',
        email: 'diana@vylo.com',
        mobile: '+919876543210',
        password: 'Password123'
      });

      // Request via mobile number
      const reqRes = await request(app)
        .post('/api/auth/forgot-password/request')
        .send({ identifier: '+919876543210', resetMethod: 'MOBILE' });

      assert.strictEqual(reqRes.status, 200);

      const inbox = getTestDeliveryInbox();
      assert.strictEqual(inbox.length, 1);
      assert.strictEqual(inbox[0].resetMethod, 'MOBILE');
      assert.strictEqual(inbox[0].destination, '+919876543210');

      // Verify OTP
      const verifyRes = await request(app)
        .post('/api/auth/forgot-password/verify')
        .send({ identifier: '+919876543210', otp: inbox[0].otp });

      assert.strictEqual(verifyRes.status, 200);

      // Temp password was delivered to mobile channel
      assert.strictEqual(inbox[1].type, 'TEMP_PASSWORD');
      assert.strictEqual(inbox[1].resetMethod, 'MOBILE');
      assert.strictEqual(inbox[1].destination, '+919876543210');
    });

    test('8. Anti-enumeration does not reveal whether account exists', async () => {
      const res = await request(app)
        .post('/api/auth/forgot-password/request')
        .send({ identifier: 'nonexistent_account@vylo.com' });

      // Must return HTTP 200 with standard message, NOT 404
      assert.strictEqual(res.status, 200);
      assert.strictEqual(
        res.body.message,
        'If the provided account exists, a secure OTP has been sent.'
      );

      // No OTPs created in database
      const count = await PasswordResetOTP.countDocuments();
      assert.strictEqual(count, 0);
    });
  });
});
