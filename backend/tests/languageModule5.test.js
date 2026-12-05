/**
 * VYLO - Module 5: Multi-Language Support Backend Test Suite (Phase 1)
 *
 * Validates:
 * 1. Supported Languages Catalog (en, es, hi, pt, zh, fr).
 * 2. Default English ('en') preference & cross-session persistence.
 * 3. Unauthenticated browser-based Accept-Language / query / header negotiation.
 * 4. Standard non-OTP switching for en, es, hi, pt, zh & invalid language rejection (400).
 * 5. French OTP Security: 6-digit generation, SHA-256 hashing, 10m expiry, 60s cooldown,
 *    3-attempt lockout, single-use replay protection, user/action binding, and bypass block (403).
 * 6. Unauthorized (401) protections & cross-user isolation.
 * 7. Auditable Language History (previousLanguage, newLanguage, verificationStatus, timestamp, userId).
 * 8. Baseline account & regression safety.
 */

process.env.NODE_ENV = 'test';
process.env.PORT = '5006';
process.env.JWT_SECRET = 'vylo_development_jwt_secret_secure_key_2026';

const assert = require('assert');
const jwt = require('jsonwebtoken');
const { EventEmitter } = require('events');
const { Readable } = require('stream');

const { setupMockMongoose, db } = require('./mockDb');
setupMockMongoose();

const app = require('../server');
const User = require('../models/User');
const LanguageOTP = require('../models/LanguageOTP');
const LanguageHistory = require('../models/LanguageHistory');
const { hashOTP } = require('../utils/cryptoUtils');
const { getTestDeliveryInbox, clearTestDeliveryInbox } = require('../services/deliveryService');

const JWT_SECRET = process.env.JWT_SECRET;

function authHeaders(userId, extraHeaders = {}) {
  const token = jwt.sign({ id: userId.toString() }, JWT_SECRET, { expiresIn: '1d' });
  return {
    authorization: `Bearer ${token}`,
    ...extraHeaders
  };
}

function callApp(appInstance, method, url, body = null, headers = {}) {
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
    res.write = (chunk) => {
      resBody += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : chunk;
      return true;
    };
    res.end = (chunk) => {
      if (chunk) {
        resBody += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : chunk;
      }
      let parsed = resBody;
      try {
        parsed = JSON.parse(resBody);
      } catch (_) {}
      resolve({ status: res.statusCode, headers: res._headers, body: parsed });
    };
    res.json = (data) => {
      res.setHeader('content-type', 'application/json');
      res.statusCode = res.statusCode || 200;
      resolve({ status: res.statusCode, headers: res._headers, body: data });
    };
    res.send = (data) => {
      let parsed = data;
      try {
        parsed = typeof data === 'string' ? JSON.parse(data) : data;
      } catch (_) {}
      resolve({ status: res.statusCode, headers: res._headers, body: parsed });
    };

    appInstance.handle(req, res);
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

async function runModule5Suite() {
  console.log('\n================================================================');
  console.log(' VYLO Module 5: Multi-Language Support Backend Test Suite');
  console.log('================================================================\n');

  db.loadFromDisk();

  let userA = await User.findOne({ email: 'alex@vylo.com' });
  if (!userA) {
    userA = await User.create({
      _id: '507f1f77bcf86cd700000001',
      name: 'Alex Johnson',
      email: 'alex@vylo.com',
      password: 'Password123'
    });
  } else {
    userA.preferredLanguage = 'en';
    await userA.save();
  }

  let userB = await User.findOne({ email: 'mohamednowfel582@vylo.com' });
  if (!userB) {
    userB = await User.create({
      _id: '507f1f77bcf86cd700000002',
      name: 'Mohamed Nowfel',
      email: 'mohamednowfel582@vylo.com',
      password: 'Password123'
    });
  } else {
    userB.preferredLanguage = 'en';
    await userB.save();
  }

  await LanguageOTP.deleteMany({ userId: userA._id });
  await LanguageOTP.deleteMany({ userId: userB._id });
  await LanguageHistory.deleteMany({ userId: userA._id });
  await LanguageHistory.deleteMany({ userId: userB._id });
  clearTestDeliveryInbox();

  // -------------------------------------------------------------
  // SECTION 1: Supported Languages & Default Preference
  // -------------------------------------------------------------

  await runTest('Catalog: GET /api/languages/supported returns all 6 supported languages', async () => {
    const res = await callApp(app, 'GET', '/api/languages/supported');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.defaultLanguage, 'en');
    assert.strictEqual(res.body.count, 6);

    const codes = res.body.languages.map((l) => l.code);
    assert.deepStrictEqual(codes, ['en', 'es', 'hi', 'pt', 'zh', 'fr']);

    const french = res.body.languages.find((l) => l.code === 'fr');
    assert.strictEqual(french.requiresOTP, true);
    res.body.languages
      .filter((l) => l.code !== 'fr')
      .forEach((l) => assert.strictEqual(l.requiresOTP, false));
  });

  await runTest('Default Language: Authenticated user defaults to English (en)', async () => {
    const res = await callApp(app, 'GET', '/api/languages/preference', null, authHeaders(userA._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.authenticated, true);
    assert.strictEqual(res.body.source, 'USER_PROFILE');
    assert.strictEqual(res.body.language, 'en');
  });

  // -------------------------------------------------------------
  // SECTION 2: Browser-Based Unauthenticated Preferences
  // -------------------------------------------------------------

  await runTest('Browser Preference: Unauthenticated Accept-Language header negotiates supported language', async () => {
    const res = await callApp(app, 'GET', '/api/languages/preference', null, {
      'accept-language': 'de-DE,de;q=0.9,es-ES;q=0.8,en;q=0.7'
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.authenticated, false);
    assert.strictEqual(res.body.persisted, false);
    assert.strictEqual(res.body.source, 'BROWSER_PREFERENCE');
    assert.strictEqual(res.body.language, 'es');
  });

  await runTest('Browser Preference: Explicit ?browserLang=hi & unsupported fallback to en', async () => {
    const hiRes = await callApp(app, 'GET', '/api/languages/preference?browserLang=hi');
    assert.strictEqual(hiRes.status, 200);
    assert.strictEqual(hiRes.body.language, 'hi');
    assert.strictEqual(hiRes.body.source, 'BROWSER_PREFERENCE');

    const fallbackRes = await callApp(app, 'GET', '/api/languages/preference', null, {
      'accept-language': 'ja-JP,de;q=0.9'
    });
    assert.strictEqual(fallbackRes.status, 200);
    assert.strictEqual(fallbackRes.body.language, 'en');
    assert.strictEqual(fallbackRes.body.source, 'DEFAULT');
  });

  // -------------------------------------------------------------
  // SECTION 3: Unauthorized Guards & Input Validation
  // -------------------------------------------------------------

  await runTest('Unauthorized Guard: Protected language endpoints reject unauthenticated calls with HTTP 401', async () => {
    const putRes = await callApp(app, 'PUT', '/api/languages/preference', { language: 'es' });
    const reqRes = await callApp(app, 'POST', '/api/languages/french/otp/request', {});
    const verRes = await callApp(app, 'POST', '/api/languages/french/otp/verify', { otp: '123456' });
    const histRes = await callApp(app, 'GET', '/api/languages/history');

    assert.strictEqual(putRes.status, 401);
    assert.strictEqual(reqRes.status, 401);
    assert.strictEqual(verRes.status, 401);
    assert.strictEqual(histRes.status, 401);
  });

  await runTest('Validation: Unsupported language codes rejected with HTTP 400', async () => {
    const res1 = await callApp(app, 'PUT', '/api/languages/preference', { language: 'de' }, authHeaders(userA._id));
    assert.strictEqual(res1.status, 400);
    assert.strictEqual(res1.body.code, 'UNSUPPORTED_LANGUAGE');

    const res2 = await callApp(app, 'PUT', '/api/languages/preference', { language: '' }, authHeaders(userA._id));
    assert.strictEqual(res2.status, 400);
    assert.strictEqual(res2.body.code, 'UNSUPPORTED_LANGUAGE');
  });

  // -------------------------------------------------------------
  // SECTION 4: Standard Languages (es, hi, pt, zh, en) & Persistence
  // -------------------------------------------------------------

  await runTest('Standard Switch: Switching across es, hi, pt, zh succeeds without OTP', async () => {
    for (const code of ['es', 'hi', 'pt', 'zh']) {
      const res = await callApp(app, 'PUT', '/api/languages/preference', { language: code }, authHeaders(userA._id));
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.language, code);
    }
  });

  await runTest('Persistence: Language preference persists across login & /api/auth/me', async () => {
    const loginRes = await callApp(app, 'POST', '/api/auth/login', {
      email: 'alex@vylo.com',
      password: 'Password123'
    });
    assert.strictEqual(loginRes.status, 200);
    assert.strictEqual(loginRes.body.user.preferredLanguage, 'zh');

    const meRes = await callApp(app, 'GET', '/api/auth/me', null, {
      authorization: `Bearer ${loginRes.body.token}`
    });
    assert.strictEqual(meRes.status, 200);
    assert.strictEqual(meRes.body.user.preferredLanguage, 'zh');
  });

  // -------------------------------------------------------------
  // SECTION 5: French Language OTP Security Workflow
  // -------------------------------------------------------------

  await runTest('French Bypass Guard: Direct PUT /preference with "fr" is blocked with HTTP 403', async () => {
    const res = await callApp(app, 'PUT', '/api/languages/preference', { language: 'fr' }, authHeaders(userA._id));
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.code, 'OTP_VERIFICATION_REQUIRED');

    const currentUser = await User.findById(userA._id);
    assert.strictEqual(currentUser.preferredLanguage, 'zh');
  });

  let dispatchedOTP = null;

  await runTest('French OTP Request: Generates 6-digit OTP, stores SHA-256 hash only, dispatches email', async () => {
    clearTestDeliveryInbox();
    const res = await callApp(app, 'POST', '/api/languages/french/otp/request', {}, authHeaders(userA._id));

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.targetLanguage, 'fr');
    assert.strictEqual(res.body.otp, undefined);
    assert.strictEqual(res.body.otpHash, undefined);

    const inbox = getTestDeliveryInbox();
    assert.strictEqual(inbox.length, 1);
    assert.strictEqual(inbox[0].type, 'LANGUAGE_OTP');
    assert.strictEqual(inbox[0].channel, 'EMAIL');
    assert.strictEqual(inbox[0].destination, 'alex@vylo.com');
    assert.match(inbox[0].otp, /^\d{6}$/);
    dispatchedOTP = inbox[0].otp;

    const storedRecord = await LanguageOTP.findOne({ userId: userA._id, isUsed: false });
    assert.ok(storedRecord);
    assert.notStrictEqual(storedRecord.otpHash, dispatchedOTP);
    assert.strictEqual(storedRecord.otpHash, hashOTP(dispatchedOTP));
    assert.strictEqual(storedRecord.action, 'LANGUAGE_SWITCH_FR');
  });

  await runTest('OTP Cooldown: Immediate resend within 60s returns HTTP 429 OTP_COOLDOWN_ACTIVE', async () => {
    const res = await callApp(app, 'POST', '/api/languages/french/otp/request', {}, authHeaders(userA._id));
    assert.strictEqual(res.status, 429);
    assert.strictEqual(res.body.code, 'OTP_COOLDOWN_ACTIVE');
    assert.ok(res.body.remainingSeconds > 0);
  });

  await runTest('Cross-User Binding: User B cannot verify User A\'s French OTP', async () => {
    const res = await callApp(app, 'POST', '/api/languages/french/otp/verify', {
      otp: dispatchedOTP
    }, authHeaders(userB._id));
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.code, 'NO_ACTIVE_OTP');

    const userBRecord = await User.findById(userB._id);
    assert.strictEqual(userBRecord.preferredLanguage, 'en');
  });

  await runTest('Invalid OTP & 3-Attempt Lockout: 3 failed attempts lock OTP with HTTP 403', async () => {
    const badOtp = dispatchedOTP === '000000' ? '111111' : '000000';

    const r1 = await callApp(app, 'POST', '/api/languages/french/otp/verify', { otp: badOtp }, authHeaders(userA._id));
    assert.strictEqual(r1.status, 400);
    assert.strictEqual(r1.body.code, 'INVALID_OTP');
    assert.strictEqual(r1.body.remainingAttempts, 2);

    const r2 = await callApp(app, 'POST', '/api/languages/french/otp/verify', { otp: badOtp }, authHeaders(userA._id));
    assert.strictEqual(r2.status, 400);
    assert.strictEqual(r2.body.code, 'INVALID_OTP');
    assert.strictEqual(r2.body.remainingAttempts, 1);

    const r3 = await callApp(app, 'POST', '/api/languages/french/otp/verify', { otp: badOtp }, authHeaders(userA._id));
    assert.strictEqual(r3.status, 403);
    assert.strictEqual(r3.body.code, 'OTP_LOCKED');

    // Even entering valid OTP after lockout fails with 403
    const r4 = await callApp(app, 'POST', '/api/languages/french/otp/verify', { otp: dispatchedOTP }, authHeaders(userA._id));
    assert.strictEqual(r4.status, 403);
    assert.strictEqual(r4.body.code, 'OTP_LOCKED');

    const uA = await User.findById(userA._id);
    assert.strictEqual(uA.preferredLanguage, 'zh');
  });

  await runTest('Expired OTP: Expired OTP returns HTTP 400 OTP_EXPIRED and does not activate French', async () => {
    await LanguageOTP.deleteMany({ userId: userA._id });
    clearTestDeliveryInbox();

    await callApp(app, 'POST', '/api/languages/french/otp/request', {}, authHeaders(userA._id));
    const otpRec = await LanguageOTP.findOne({ userId: userA._id, isUsed: false });
    otpRec.expiresAt = new Date(Date.now() - 5000);
    await otpRec.save();

    const expiredOtp = getTestDeliveryInbox()[0].otp;
    const res = await callApp(app, 'POST', '/api/languages/french/otp/verify', { otp: expiredOtp }, authHeaders(userA._id));
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.code, 'OTP_EXPIRED');

    const uA = await User.findById(userA._id);
    assert.strictEqual(uA.preferredLanguage, 'zh');
  });

  await runTest('Successful French OTP Verification: Updates user language to French (fr) & persists', async () => {
    await LanguageOTP.deleteMany({ userId: userA._id });
    clearTestDeliveryInbox();

    const reqRes = await callApp(app, 'POST', '/api/languages/french/otp/request', {}, authHeaders(userA._id));
    assert.strictEqual(reqRes.status, 200);
    dispatchedOTP = getTestDeliveryInbox()[0].otp;

    const verifyRes = await callApp(app, 'POST', '/api/languages/french/otp/verify', {
      otp: dispatchedOTP
    }, authHeaders(userA._id));

    assert.strictEqual(verifyRes.status, 200);
    assert.strictEqual(verifyRes.body.success, true);
    assert.strictEqual(verifyRes.body.language, 'fr');
    assert.strictEqual(verifyRes.body.previousLanguage, 'zh');

    const prefRes = await callApp(app, 'GET', '/api/languages/preference', null, authHeaders(userA._id));
    assert.strictEqual(prefRes.body.language, 'fr');

    const loginRes = await callApp(app, 'POST', '/api/auth/login', {
      email: 'alex@vylo.com',
      password: 'Password123'
    });
    assert.strictEqual(loginRes.body.user.preferredLanguage, 'fr');
  });

  await runTest('OTP Replay Prevention: Re-submitting used French OTP is rejected with HTTP 400', async () => {
    const res = await callApp(app, 'POST', '/api/languages/french/otp/verify', {
      otp: dispatchedOTP
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.code, 'NO_ACTIVE_OTP');
  });

  // -------------------------------------------------------------
  // SECTION 6: Language Switch History & Isolation
  // -------------------------------------------------------------

  await runTest('Language History: Records all transitions, statuses, timestamps, without exposing OTP hashes', async () => {
    // Switch back to English cleanly
    const backRes = await callApp(app, 'PUT', '/api/languages/preference', { language: 'en' }, authHeaders(userA._id));
    assert.strictEqual(backRes.status, 200);

    const histRes = await callApp(app, 'GET', '/api/languages/history', null, authHeaders(userA._id));
    assert.strictEqual(histRes.status, 200);
    assert.strictEqual(histRes.body.success, true);
    assert.ok(histRes.body.history.length >= 9);

    const serialized = JSON.stringify(histRes.body.history);
    assert.ok(!serialized.includes('otpHash'));

    const statuses = new Set(histRes.body.history.map((h) => h.verificationStatus));
    assert.ok(statuses.has('NOT_REQUIRED'));
    assert.ok(statuses.has('FAILED'));
    assert.ok(statuses.has('LOCKED'));
    assert.ok(statuses.has('EXPIRED'));
    assert.ok(statuses.has('VERIFIED'));

    const frVerified = histRes.body.history.find(
      (h) => h.newLanguage === 'fr' && h.verificationStatus === 'VERIFIED'
    );
    assert.ok(frVerified);
    assert.strictEqual(frVerified.previousLanguage, 'zh');
    assert.strictEqual(frVerified.userId.toString(), userA._id.toString());
    assert.ok(frVerified.timestamp);

    // Ensure User B cannot see User A's history
    const histB = await callApp(app, 'GET', '/api/languages/history', null, authHeaders(userB._id));
    assert.strictEqual(histB.status, 200);
    assert.strictEqual(histB.body.history.length, 0);
  });

  await runTest('Regression Safety: Baseline accounts Alex & Mohamed remain intact with English default', async () => {
    const alex = await User.findOne({ email: 'alex@vylo.com' });
    const mohamed = await User.findOne({ email: 'mohamednowfel582@vylo.com' });
    assert.ok(alex && mohamed);
    assert.strictEqual(alex.preferredLanguage, 'en');
    assert.strictEqual(mohamed.preferredLanguage, 'en');
  });

  console.log('\n================================================================');
  console.log(` ALL ${passedCount}/${totalTests} MODULE 5 MULTI-LANGUAGE TESTS PASSED!`);
  console.log('================================================================\n');
}

runModule5Suite().catch((err) => {
  console.error('\nTest Suite Terminated with Error:', err);
  process.exit(1);
});
