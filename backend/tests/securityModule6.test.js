/**
 * VYLO - Module 6: Login Activity & Device Security Backend Test Suite (Phase 1)
 *
 * Validates:
 * 1. Non-Chrome Desktop Login & LoginActivity Recording (browserName, version, OS, IP, location, status).
 * 2. Server-Side UA Parsing & Anti-Spoofing (Edge/Opera differentiation + ignoring fake req.body device claims).
 * 3. Chrome Browser Email OTP Gate:
 *    - Requires email OTP before issuing session/token.
 *    - 6-digit CSPRNG OTP stored strictly as SHA-256 hash.
 *    - 10-minute expiry, 60-second resend cooldown, 3-attempt lockout, single-use replay prevention.
 *    - Strict binding to userId + attemptId + server-parsed device fingerprint.
 * 4. Mobile Login Time Restriction (10:00 AM - 1:00 PM IST / Asia/Kolkata):
 *    - Exact IST boundary tests (09:59:59 blocked, 10:00:00 allowed, 13:00:00 allowed, 13:00:01 blocked).
 *    - Never trusts client clocks outside NODE_ENV=test.
 * 5. Trusted Device Registration, Current Device Inspection, Last-Used Tracking & Revocation + IDOR Guard.
 * 6. Active Session Listing, Individual Session Revocation, Logout All Devices & Server-Side Invalidation.
 * 7. Unauthorized (401) Guards, Cross-User Isolation & Sensitive Data Leakage Prevention.
 */

process.env.NODE_ENV = 'test';
process.env.PORT = '5007';
process.env.JWT_SECRET = 'vylo_development_jwt_secret_secure_key_2026';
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
const LoginActivity = require('../models/LoginActivity');
const LoginOTP = require('../models/LoginOTP');
const TrustedDevice = require('../models/TrustedDevice');
const UserSession = require('../models/UserSession');
const { hashOTP } = require('../utils/cryptoUtils');
const { checkMobileLoginWindow, resolveRequestCheckDate } = require('../utils/timeWindow');
const { getTestDeliveryInbox, clearTestDeliveryInbox } = require('../services/deliveryService');

const FIREFOX_WIN_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:124.0) Gecko/20100101 Firefox/124.0';
const CHROME_WIN_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.6312.86 Safari/537.36';
const EDGE_WIN_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36 Edg/123.0.2420.65';
const SAFARI_MAC_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.3 Safari/605.1.15';
const MOBILE_SAFARI_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';
const CHROME_MOBILE_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.6312.80 Mobile Safari/537.36';
const IPAD_TABLET_UA = 'Mozilla/5.0 (iPad; CPU OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15';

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
    req.connection = { remoteAddress: headers['remoteAddress'] || '127.0.0.1' };
    req.socket = { remoteAddress: headers['remoteAddress'] || '127.0.0.1' };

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

async function runModule6Suite() {
  console.log('\n================================================================');
  console.log(' VYLO Module 6: Login Activity & Device Security Backend Suite');
  console.log('================================================================\n');

  db.reset();
  clearTestDeliveryInbox();

  const userA = await User.create({
    _id: '507f1f77bcf86cd700000001',
    name: 'Alex Johnson',
    email: 'alex@vylo.com',
    mobile: '+1234567890',
    password: 'Password123',
    channelName: '@alexjohnson'
  });

  const userB = await User.create({
    _id: '507f1f77bcf86cd700000002',
    name: 'Mohamed Nowfel',
    email: 'mohamednowfel582@vylo.com',
    mobile: '+1987654321',
    password: 'Password123',
    channelName: '@mohamednowfel'
  });

  let desktopFirefoxToken = null;
  let desktopSafariToken = null;
  let chromeDesktopToken = null;
  let desktopFirefoxSessionId = null;
  let desktopSafariSessionId = null;
  let chromeTrustedDeviceId = null;

  // -------------------------------------------------------------
  // SECTION 1: Unauthorized Guards & Non-Chrome Desktop Login
  // -------------------------------------------------------------

  await runTest('Unauthorized Guard: All protected security endpoints return 401 without token', async () => {
    const endpoints = [
      ['GET', '/api/security/login-activity'],
      ['GET', '/api/security/devices/current'],
      ['GET', '/api/security/devices/trusted'],
      ['DELETE', '/api/security/devices/trusted/507f1f77bcf86cd700009999'],
      ['GET', '/api/security/sessions'],
      ['DELETE', '/api/security/sessions/507f1f77bcf86cd700009999'],
      ['POST', '/api/security/sessions/logout-all']
    ];
    for (const [method, url] of endpoints) {
      const res = await callApp(app, method, url);
      assert.strictEqual(res.status, 401, `${method} ${url} should require auth`);
    }
  });

  await runTest('Desktop Login (Non-Chrome Firefox) + Trusted Proxy: Logs in with parsed proxy IP/geo when trust proxy is enabled', async () => {
    app.set('trust proxy', 1);
    const res = await callApp(
      app,
      'POST',
      '/api/auth/login',
      { identifier: 'alex@vylo.com', password: 'Password123' },
      {
        'user-agent': FIREFOX_WIN_UA,
        'x-forwarded-for': '203.0.113.45',
        'x-geo-city': 'Bengaluru',
        'x-geo-region': 'KA',
        'x-geo-country': 'IN'
      }
    );
    app.set('trust proxy', false);

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.token, 'Token must be issued for non-Chrome desktop login');
    assert.ok(res.body.session?.id, 'Session ID must be returned');
    desktopFirefoxToken = res.body.token;
    desktopFirefoxSessionId = res.body.session.id;

    // Verify activity recorded
    const historyRes = await callApp(app, 'GET', '/api/security/login-activity', null, {
      authorization: `Bearer ${desktopFirefoxToken}`,
      'user-agent': FIREFOX_WIN_UA
    });
    assert.strictEqual(historyRes.status, 200);
    assert.strictEqual(historyRes.body.activities.length, 1);
    const act = historyRes.body.activities[0];
    assert.strictEqual(act.ipAddress, '203.0.113.45');
    assert.strictEqual(act.browserName, 'Mozilla Firefox');
    assert.strictEqual(act.browserVersion, '124.0');
    assert.strictEqual(act.osName, 'Windows');
    assert.strictEqual(act.deviceType, 'Desktop');
    assert.strictEqual(act.location.label, 'Bengaluru, KA, IN');
    assert.strictEqual(act.loginStatus, 'SUCCESS');
    assert.strictEqual(act.verificationStatus, 'NOT_REQUIRED');
  });

  await runTest('Edge & Tablet Detection: Microsoft Edge & iPad Tablet log in without false Chrome or Mobile blocks', async () => {
    const edgeRes = await callApp(
      app,
      'POST',
      '/api/auth/login',
      { identifier: 'alex@vylo.com', password: 'Password123' },
      { 'user-agent': EDGE_WIN_UA }
    );
    assert.strictEqual(edgeRes.status, 200);
    assert.ok(edgeRes.body.token, 'Edge contains Chrome/ in UA but must not trigger Chrome OTP');

    const tabletRes = await callApp(
      app,
      'POST',
      '/api/auth/login',
      { identifier: 'alex@vylo.com', password: 'Password123' },
      {
        'user-agent': IPAD_TABLET_UA,
        'x-test-timestamp': '2026-12-05T22:00:00+05:30'
      }
    );
    assert.strictEqual(tabletRes.status, 200);
    assert.strictEqual(tabletRes.body.session.deviceType, 'Tablet');
  });

  await runTest('Wrong Password Login: Logs FAILED attempt cleanly without exposing password', async () => {
    const res = await callApp(
      app,
      'POST',
      '/api/auth/login',
      { identifier: 'alex@vylo.com', password: 'WrongPassword!' },
      { 'user-agent': SAFARI_MAC_UA, 'x-forwarded-for': '198.51.100.22' }
    );
    assert.strictEqual(res.status, 401);

    const latestFailed = db.loginActivities[db.loginActivities.length - 1];
    assert.strictEqual(latestFailed.loginStatus, 'FAILED');
    assert.strictEqual(latestFailed.verificationStatus, 'INVALID_CREDENTIALS');
    const serialized = JSON.stringify(latestFailed);
    assert.ok(!serialized.includes('WrongPassword!'), 'Activity log must never contain password');
    assert.ok(!serialized.includes('Password123'), 'Activity log must never contain password');
  });

  // -------------------------------------------------------------
  // SECTION 2: Chrome Login Email OTP Gate & Security Guards
  // -------------------------------------------------------------

  let chromeAttemptId = null;
  let capturedChromeOTP = null;

  await runTest('Chrome Login Gate & Anti-Spoofing: Ignores fake body browser fields, blocks token, stores SHA-256 OTP hash', async () => {
    clearTestDeliveryInbox();
    const res = await callApp(
      app,
      'POST',
      '/api/auth/login',
      {
        identifier: 'alex@vylo.com',
        password: 'Password123',
        // Attempt to spoof browser/device from frontend body
        browserName: 'Mozilla Firefox',
        deviceType: 'Desktop',
        isChrome: false
      },
      { 'user-agent': CHROME_WIN_UA, 'x-forwarded-for': '203.0.113.88' }
    );

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.requiresOTP, true);
    assert.strictEqual(res.body.code, 'CHROME_OTP_REQUIRED');
    assert.strictEqual(res.body.token, undefined, 'No JWT token may be issued before Chrome OTP verification');
    assert.ok(res.body.attemptId, 'Login attempt ID must be returned');
    assert.strictEqual(res.body.deviceInfo.browserName, 'Google Chrome');
    assert.strictEqual(res.body.deviceInfo.browserVersion, '123.0.6312.86');

    chromeAttemptId = res.body.attemptId;

    const inbox = getTestDeliveryInbox();
    assert.strictEqual(inbox.length, 1);
    assert.strictEqual(inbox[0].type, 'CHROME_LOGIN_OTP');
    assert.match(inbox[0].otp, /^\d{6}$/);
    capturedChromeOTP = inbox[0].otp;

    // Verify OTP stored strictly as SHA-256 hash
    const otpRec = await LoginOTP.findOne({ attemptId: chromeAttemptId, isUsed: false });
    assert.ok(otpRec);
    assert.strictEqual(otpRec.otpHash, hashOTP(capturedChromeOTP));
    assert.notStrictEqual(otpRec.otpHash, capturedChromeOTP);

    // Ensure LoginActivity shows BLOCKED + OTP_PENDING and zero plaintext OTP leakage
    const act = await LoginActivity.findOne({ attemptId: chromeAttemptId });
    assert.strictEqual(act.loginStatus, 'BLOCKED');
    assert.strictEqual(act.verificationStatus, 'OTP_PENDING');
    assert.ok(!JSON.stringify(act).includes(capturedChromeOTP), 'OTP must never be stored in LoginActivity');
  });

  await runTest('Chrome OTP Binding: Verifying from different browser/device (Firefox) is blocked with 403', async () => {
    const res = await callApp(
      app,
      'POST',
      '/api/security/chrome-otp/verify',
      { attemptId: chromeAttemptId, otp: capturedChromeOTP },
      { 'user-agent': FIREFOX_WIN_UA }
    );
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.code, 'OTP_DEVICE_MISMATCH');
  });

  await runTest('Chrome OTP Resend Cooldown: Immediate resend returns 429 OTP_COOLDOWN_ACTIVE', async () => {
    const res = await callApp(
      app,
      'POST',
      '/api/security/chrome-otp/request',
      { attemptId: chromeAttemptId },
      { 'user-agent': CHROME_WIN_UA }
    );
    assert.strictEqual(res.status, 429);
    assert.strictEqual(res.body.code, 'OTP_COOLDOWN_ACTIVE');
    assert.ok(res.body.remainingSeconds >= 1);
  });

  await runTest('Chrome OTP Resend After Cooldown: Issues fresh OTP and invalidates previous OTP', async () => {
    const oldOtpRec = await LoginOTP.findOne({ attemptId: chromeAttemptId, isUsed: false });
    oldOtpRec.resendCooldownUntil = new Date(Date.now() - 1000);
    await oldOtpRec.save();

    clearTestDeliveryInbox();
    const res = await callApp(
      app,
      'POST',
      '/api/auth/chrome-otp/request',
      { attemptId: chromeAttemptId },
      { 'user-agent': CHROME_WIN_UA }
    );
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.code, 'CHROME_OTP_SENT');

    const inbox = getTestDeliveryInbox();
    assert.strictEqual(inbox.length, 1);
    const newOtp = inbox[0].otp;

    // Old OTP must fail verification now
    const staleTry = await callApp(
      app,
      'POST',
      '/api/security/chrome-otp/verify',
      { attemptId: chromeAttemptId, otp: capturedChromeOTP },
      { 'user-agent': CHROME_WIN_UA }
    );
    // Note: in rare 1-in-900k chance newOtp === capturedChromeOTP, skip assert
    if (newOtp !== capturedChromeOTP) {
      assert.strictEqual(staleTry.status, 400);
    }
    capturedChromeOTP = newOtp;
  });

  await runTest('Chrome OTP Verification: Valid OTP issues session, logs SUCCESS/VERIFIED, registers trusted device, and blocks replay', async () => {
    // Reset attemptCount from stale test if needed
    const rec = await LoginOTP.findOne({ attemptId: chromeAttemptId, isUsed: false });
    rec.attemptCount = 0;
    await rec.save();

    const res = await callApp(
      app,
      'POST',
      '/api/security/chrome-otp/verify',
      { attemptId: chromeAttemptId, otp: capturedChromeOTP },
      { 'user-agent': CHROME_WIN_UA, 'x-forwarded-for': '203.0.113.88' }
    );

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.token, 'Authenticated JWT must be issued after valid OTP');
    assert.strictEqual(res.body.trustedDevice.isTrusted, true);
    chromeDesktopToken = res.body.token;
    chromeTrustedDeviceId = res.body.trustedDevice.id;

    // Verify LoginActivity updated to SUCCESS + VERIFIED
    const act = await LoginActivity.findOne({ attemptId: chromeAttemptId });
    assert.strictEqual(act.loginStatus, 'SUCCESS');
    assert.strictEqual(act.verificationStatus, 'VERIFIED');

    // Replay check with identical OTP must fail cleanly
    const replayRes = await callApp(
      app,
      'POST',
      '/api/security/chrome-otp/verify',
      { attemptId: chromeAttemptId, otp: capturedChromeOTP },
      { 'user-agent': CHROME_WIN_UA }
    );
    assert.strictEqual(replayRes.status, 400);
    assert.strictEqual(replayRes.body.code, 'OTP_ALREADY_USED');
  });

  await runTest('Chrome OTP 3-Attempt Lockout: Three wrong codes lock OTP and block even the real code', async () => {
    clearTestDeliveryInbox();
    const initRes = await callApp(
      app,
      'POST',
      '/api/auth/login',
      { identifier: 'alex@vylo.com', password: 'Password123' },
      { 'user-agent': CHROME_WIN_UA }
    );
    const lockAttemptId = initRes.body.attemptId;
    const realOtp = getTestDeliveryInbox()[0].otp;
    const wrongOtp = realOtp === '111111' ? '222222' : '111111';

    const fail1 = await callApp(
      app,
      'POST',
      '/api/security/chrome-otp/verify',
      { attemptId: lockAttemptId, otp: wrongOtp },
      { 'user-agent': CHROME_WIN_UA }
    );
    assert.strictEqual(fail1.status, 400);
    assert.strictEqual(fail1.body.remainingAttempts, 2);

    const fail2 = await callApp(
      app,
      'POST',
      '/api/security/chrome-otp/verify',
      { attemptId: lockAttemptId, otp: wrongOtp },
      { 'user-agent': CHROME_WIN_UA }
    );
    assert.strictEqual(fail2.status, 400);
    assert.strictEqual(fail2.body.remainingAttempts, 1);

    const fail3 = await callApp(
      app,
      'POST',
      '/api/security/chrome-otp/verify',
      { attemptId: lockAttemptId, otp: wrongOtp },
      { 'user-agent': CHROME_WIN_UA }
    );
    assert.strictEqual(fail3.status, 403);
    assert.strictEqual(fail3.body.code, 'OTP_LOCKED');

    // Real OTP must still be rejected while locked
    const afterLock = await callApp(
      app,
      'POST',
      '/api/security/chrome-otp/verify',
      { attemptId: lockAttemptId, otp: realOtp },
      { 'user-agent': CHROME_WIN_UA }
    );
    assert.strictEqual(afterLock.status, 403);
    assert.strictEqual(afterLock.body.code, 'OTP_LOCKED');

    const act = await LoginActivity.findOne({ attemptId: lockAttemptId });
    assert.strictEqual(act.loginStatus, 'BLOCKED');
    assert.strictEqual(act.verificationStatus, 'LOCKED');
  });

  await runTest('Chrome OTP Expiry: Expired 10-minute OTP is rejected with 400 OTP_EXPIRED and logged', async () => {
    clearTestDeliveryInbox();
    const initRes = await callApp(
      app,
      'POST',
      '/api/auth/login',
      { identifier: 'alex@vylo.com', password: 'Password123' },
      { 'user-agent': CHROME_WIN_UA }
    );
    const expAttemptId = initRes.body.attemptId;
    const realOtp = getTestDeliveryInbox()[0].otp;

    const rec = await LoginOTP.findOne({ attemptId: expAttemptId, isUsed: false });
    rec.expiresAt = new Date(Date.now() - 5 * 60 * 1000);
    await rec.save();

    const expRes = await callApp(
      app,
      'POST',
      '/api/security/chrome-otp/verify',
      { attemptId: expAttemptId, otp: realOtp },
      { 'user-agent': CHROME_WIN_UA }
    );
    assert.strictEqual(expRes.status, 400);
    assert.strictEqual(expRes.body.code, 'OTP_EXPIRED');

    const act = await LoginActivity.findOne({ attemptId: expAttemptId });
    assert.strictEqual(act.loginStatus, 'FAILED');
    assert.strictEqual(act.verificationStatus, 'EXPIRED');
  });

  // -------------------------------------------------------------
  // SECTION 3: Mobile Login Time Restriction (10:00 AM - 1:00 PM IST)
  // -------------------------------------------------------------

  await runTest('IST Timezone Boundary Conditions: checkMobileLoginWindow strictly enforces 10:00:00 to 13:00:00 Asia/Kolkata', async () => {
    assert.strictEqual(checkMobileLoginWindow(new Date('2026-12-05T09:59:59+05:30')).isAllowed, false);
    assert.strictEqual(checkMobileLoginWindow(new Date('2026-12-05T10:00:00+05:30')).isAllowed, true);
    assert.strictEqual(checkMobileLoginWindow(new Date('2026-12-05T11:45:00+05:30')).isAllowed, true);
    assert.strictEqual(checkMobileLoginWindow(new Date('2026-12-05T13:00:00+05:30')).isAllowed, true);
    assert.strictEqual(checkMobileLoginWindow(new Date('2026-12-05T13:00:01+05:30')).isAllowed, false);
    assert.strictEqual(checkMobileLoginWindow(new Date('2026-12-05T00:00:00+05:30')).isAllowed, false);

    // Ensure frontend clocks / test headers are ignored in non-test environments
    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const resolved = resolveRequestCheckDate({
      headers: { 'x-test-timestamp': '2026-12-05T11:00:00+05:30' }
    });
    assert.ok(Math.abs(Date.now() - resolved.getTime()) < 5000, 'Must ignore test time header in production');
    process.env.NODE_ENV = originalEnv;
  });

  await runTest('Mobile Login Outside Window: Blocked with 403 MOBILE_TIME_RESTRICTED and logged without OTP or session', async () => {
    clearTestDeliveryInbox();
    // 09:59:59 AM IST
    const earlyRes = await callApp(
      app,
      'POST',
      '/api/auth/login',
      { identifier: 'alex@vylo.com', password: 'Password123' },
      {
        'user-agent': MOBILE_SAFARI_UA,
        'x-test-timestamp': '2026-12-05T09:59:59+05:30'
      }
    );
    assert.strictEqual(earlyRes.status, 403);
    assert.strictEqual(earlyRes.body.code, 'MOBILE_TIME_RESTRICTED');
    assert.strictEqual(earlyRes.body.token, undefined);

    // 1:00:01 PM IST even with Chrome Mobile (must NOT send OTP when blocked)
    const lateChromeMobile = await callApp(
      app,
      'POST',
      '/api/auth/login',
      { identifier: 'alex@vylo.com', password: 'Password123' },
      {
        'user-agent': CHROME_MOBILE_UA,
        'x-test-timestamp': '2026-12-05T13:00:01+05:30'
      }
    );
    assert.strictEqual(lateChromeMobile.status, 403);
    assert.strictEqual(lateChromeMobile.body.code, 'MOBILE_TIME_RESTRICTED');
    assert.strictEqual(getTestDeliveryInbox().length, 0, 'Must not dispatch Chrome OTP when mobile login is outside IST window');

    const latestAct = db.loginActivities[db.loginActivities.length - 1];
    assert.strictEqual(latestAct.deviceType, 'Mobile');
    assert.strictEqual(latestAct.loginStatus, 'BLOCKED');
    assert.strictEqual(latestAct.verificationStatus, 'BLOCKED_TIME_WINDOW');
  });

  await runTest('Mobile Login Inside Window (10:00 AM - 1:00 PM IST): Non-Chrome Mobile succeeds & Chrome Mobile completes OTP', async () => {
    const mobileOk = await callApp(
      app,
      'POST',
      '/api/auth/login',
      { identifier: 'alex@vylo.com', password: 'Password123' },
      {
        'user-agent': MOBILE_SAFARI_UA,
        'x-test-timestamp': '2026-12-05T10:30:00+05:30'
      }
    );
    assert.strictEqual(mobileOk.status, 200);
    assert.ok(mobileOk.body.token);
    assert.strictEqual(mobileOk.body.session.deviceType, 'Mobile');

    clearTestDeliveryInbox();
    const chromeMobileInit = await callApp(
      app,
      'POST',
      '/api/auth/login',
      { identifier: 'alex@vylo.com', password: 'Password123' },
      {
        'user-agent': CHROME_MOBILE_UA,
        'x-test-timestamp': '2026-12-05T12:15:00+05:30'
      }
    );
    assert.strictEqual(chromeMobileInit.status, 200);
    assert.strictEqual(chromeMobileInit.body.requiresOTP, true);

    const mobileChromeOtp = getTestDeliveryInbox()[0].otp;
    const chromeMobileVerify = await callApp(
      app,
      'POST',
      '/api/security/chrome-otp/verify',
      { attemptId: chromeMobileInit.body.attemptId, otp: mobileChromeOtp },
      {
        'user-agent': CHROME_MOBILE_UA,
        'x-test-timestamp': '2026-12-05T12:16:00+05:30'
      }
    );
    assert.strictEqual(chromeMobileVerify.status, 200);
    assert.ok(chromeMobileVerify.body.token);
    assert.strictEqual(chromeMobileVerify.body.session.deviceType, 'Mobile');
  });

  // -------------------------------------------------------------
  // SECTION 4: Trusted Devices, Session Management & Cross-User Isolation
  // -------------------------------------------------------------

  await runTest('Current Device & Trusted Devices: Lists trusted devices with server-parsed info and enforces IDOR guard', async () => {
    // Log in userB on Safari macOS
    const loginB = await callApp(
      app,
      'POST',
      '/api/auth/login',
      { identifier: 'mohamednowfel582@vylo.com', password: 'Password123' },
      { 'user-agent': SAFARI_MAC_UA }
    );
    assert.strictEqual(loginB.status, 200);
    const tokenB = loginB.body.token;

    // Inspect User A current Chrome device
    const currentRes = await callApp(app, 'GET', '/api/security/devices/current', null, {
      authorization: `Bearer ${chromeDesktopToken}`,
      'user-agent': CHROME_WIN_UA
    });
    assert.strictEqual(currentRes.status, 200);
    assert.strictEqual(currentRes.body.device.browserName, 'Google Chrome');
    assert.strictEqual(currentRes.body.device.isTrusted, true);

    // Inspect User A trusted devices
    const listRes = await callApp(app, 'GET', '/api/security/devices/trusted', null, {
      authorization: `Bearer ${chromeDesktopToken}`,
      'user-agent': CHROME_WIN_UA
    });
    assert.strictEqual(listRes.status, 200);
    assert.ok(listRes.body.devices.length >= 3);
    assert.ok(listRes.body.devices.some((d) => d.id.toString() === chromeTrustedDeviceId.toString() && d.isCurrentDevice));

    // User B MUST NOT revoke User A's trusted device (403 IDOR)
    const idorRes = await callApp(app, 'DELETE', `/api/security/devices/trusted/${chromeTrustedDeviceId}`, null, {
      authorization: `Bearer ${tokenB}`
    });
    assert.strictEqual(idorRes.status, 403);

    // User B login history MUST NOT expose User A's records
    const histB = await callApp(app, 'GET', '/api/security/login-activity', null, {
      authorization: `Bearer ${tokenB}`
    });
    assert.strictEqual(histB.status, 200);
    assert.strictEqual(histB.body.activities.length, 1);
  });

  await runTest('Revoke Trusted Device: Revokes device and immediately invalidates sessions tied to that device', async () => {
    const revokeRes = await callApp(
      app,
      'DELETE',
      `/api/security/devices/trusted/${chromeTrustedDeviceId}`,
      null,
      {
        authorization: `Bearer ${desktopFirefoxToken}`,
        'user-agent': FIREFOX_WIN_UA
      }
    );
    assert.strictEqual(revokeRes.status, 200);
    assert.strictEqual(revokeRes.body.success, true);

    // Chrome token issued for that revoked device must now fail server-side
    const rejectedRes = await callApp(app, 'GET', '/api/auth/me', null, {
      authorization: `Bearer ${chromeDesktopToken}`
    });
    assert.strictEqual(rejectedRes.status, 401);
    assert.strictEqual(rejectedRes.body.code, 'SESSION_REVOKED');
  });

  await runTest('Session Listing & Individual Revocation: Revokes specific session server-side while keeping others active', async () => {
    const loginSafari = await callApp(
      app,
      'POST',
      '/api/auth/login',
      { identifier: 'alex@vylo.com', password: 'Password123' },
      { 'user-agent': SAFARI_MAC_UA }
    );
    assert.strictEqual(loginSafari.status, 200);
    desktopSafariToken = loginSafari.body.token;
    desktopSafariSessionId = loginSafari.body.session.id;

    // List active sessions as Firefox user
    const sessionsRes = await callApp(app, 'GET', '/api/security/sessions', null, {
      authorization: `Bearer ${desktopFirefoxToken}`
    });
    assert.strictEqual(sessionsRes.status, 200);
    assert.ok(sessionsRes.body.sessions.length >= 2);
    assert.ok(
      sessionsRes.body.sessions.some((s) => s.id.toString() === desktopFirefoxSessionId.toString() && s.isCurrent === true)
    );

    // Cross-user session revocation must fail with 403
    const userBLogin = await callApp(
      app,
      'POST',
      '/api/auth/login',
      { identifier: 'mohamednowfel582@vylo.com', password: 'Password123' },
      { 'user-agent': FIREFOX_WIN_UA }
    );
    const idorSessionRes = await callApp(
      app,
      'DELETE',
      `/api/security/sessions/${desktopSafariSessionId}`,
      null,
      { authorization: `Bearer ${userBLogin.body.token}` }
    );
    assert.strictEqual(idorSessionRes.status, 403);

    // Revoke Safari session from Firefox session
    const revokeSingle = await callApp(
      app,
      'DELETE',
      `/api/security/sessions/${desktopSafariSessionId}`,
      null,
      { authorization: `Bearer ${desktopFirefoxToken}` }
    );
    assert.strictEqual(revokeSingle.status, 200);

    // Safari session token must now fail with 401
    const safariAfterRevoke = await callApp(app, 'GET', '/api/auth/me', null, {
      authorization: `Bearer ${desktopSafariToken}`
    });
    assert.strictEqual(safariAfterRevoke.status, 401);
    assert.strictEqual(safariAfterRevoke.body.code, 'SESSION_REVOKED');

    // Firefox session remains active
    const firefoxStillOk = await callApp(app, 'GET', '/api/auth/me', null, {
      authorization: `Bearer ${desktopFirefoxToken}`
    });
    assert.strictEqual(firefoxStillOk.status, 200);
  });

  await runTest('Logout From All Devices: Invalidates every active session for user immediately server-side', async () => {
    const logoutAllRes = await callApp(app, 'POST', '/api/security/sessions/logout-all', null, {
      authorization: `Bearer ${desktopFirefoxToken}`
    });
    assert.strictEqual(logoutAllRes.status, 200);
    assert.ok(logoutAllRes.body.revokedSessions >= 1);

    // Firefox session itself is now revoked immediately
    const meAfterLogoutAll = await callApp(app, 'GET', '/api/auth/me', null, {
      authorization: `Bearer ${desktopFirefoxToken}`
    });
    assert.strictEqual(meAfterLogoutAll.status, 401);
    assert.strictEqual(meAfterLogoutAll.body.code, 'SESSION_REVOKED');

    // Fresh login succeeds cleanly after logout-all
    const freshLogin = await callApp(
      app,
      'POST',
      '/api/auth/login',
      { identifier: 'alex@vylo.com', password: 'Password123' },
      { 'user-agent': FIREFOX_WIN_UA }
    );
    assert.strictEqual(freshLogin.status, 200);
    assert.ok(freshLogin.body.token);

    // Verify sessions count is strictly 1
    const activeAfter = await callApp(app, 'GET', '/api/security/sessions', null, {
      authorization: `Bearer ${freshLogin.body.token}`
    });
    assert.strictEqual(activeAfter.status, 200);
    assert.strictEqual(activeAfter.body.count, 1);

    // Test single-session /api/auth/logout
    const singleLogout = await callApp(app, 'POST', '/api/auth/logout', null, {
      authorization: `Bearer ${freshLogin.body.token}`
    });
    assert.strictEqual(singleLogout.status, 200);
    const afterSingleLogout = await callApp(app, 'GET', '/api/auth/me', null, {
      authorization: `Bearer ${freshLogin.body.token}`
    });
    assert.strictEqual(afterSingleLogout.status, 401);
  });

  await runTest('Security Audit Hardening: Proxy spoofing blocked, expired session rejected, malformed IDs handled, prod JWT enforced', async () => {
    // 1. Untrusted proxy (trust proxy = false): spoofed X-Forwarded-For & X-Geo-City MUST be ignored
    app.set('trust proxy', false);
    const spoofRes = await callApp(
      app,
      'POST',
      '/api/auth/login',
      { identifier: 'alex@vylo.com', password: 'Password123' },
      {
        'user-agent': FIREFOX_WIN_UA,
        'x-forwarded-for': '8.8.8.8',
        'x-geo-city': 'FakeCity',
        'x-geo-country': 'XX'
      }
    );
    assert.strictEqual(spoofRes.status, 200);
    const devCurrent = await callApp(app, 'GET', '/api/security/devices/current', null, {
      authorization: `Bearer ${spoofRes.body.token}`,
      'user-agent': FIREFOX_WIN_UA,
      'x-forwarded-for': '8.8.8.8',
      'x-geo-city': 'FakeCity'
    });
    assert.strictEqual(devCurrent.status, 200);
    assert.strictEqual(devCurrent.body.device.ipAddress, '127.0.0.1', 'Must ignore untrusted X-Forwarded-For');
    assert.strictEqual(devCurrent.body.device.location.label, 'Local Network', 'Must ignore untrusted geo headers');

    // 2. Malformed ObjectId guards return 400 cleanly instead of 500
    const badDeviceRes = await callApp(app, 'DELETE', '/api/security/devices/trusted/not-a-valid-id', null, {
      authorization: `Bearer ${spoofRes.body.token}`
    });
    assert.strictEqual(badDeviceRes.status, 400);
    assert.strictEqual(badDeviceRes.body.code, 'INVALID_DEVICE_ID');

    const badSessRes = await callApp(app, 'DELETE', '/api/security/sessions/not-a-valid-id', null, {
      authorization: `Bearer ${spoofRes.body.token}`
    });
    assert.strictEqual(badSessRes.status, 400);
    assert.strictEqual(badSessRes.body.code, 'INVALID_SESSION_ID');

    // 3. Expired UserSession is rejected server-side with 401 SESSION_REVOKED
    const sessDoc = await UserSession.findById(spoofRes.body.session.id);
    sessDoc.expiresAt = new Date(Date.now() - 60 * 1000);
    await sessDoc.save();
    const expiredSessMe = await callApp(app, 'GET', '/api/auth/me', null, {
      authorization: `Bearer ${spoofRes.body.token}`
    });
    assert.strictEqual(expiredSessMe.status, 401);
    assert.strictEqual(expiredSessMe.body.code, 'SESSION_REVOKED');

    // 4. Production mode requires JWT_SECRET (no insecure fallback)
    const { getJwtSecret } = require('../services/securityService');
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.JWT_SECRET;
    process.env.NODE_ENV = 'production';
    delete process.env.JWT_SECRET;
    assert.throws(() => getJwtSecret(), /FATAL: JWT_SECRET/);
    process.env.NODE_ENV = prevEnv;
    process.env.JWT_SECRET = prevSecret;
  });

  console.log('\n================================================================');
  console.log(` ALL ${passedCount}/${totalTests} MODULE 6 SECURITY TESTS PASSED!`);
  console.log('================================================================\n');
}

runModule6Suite().catch((err) => {
  console.error('\nMODULE 6 TEST SUITE FAILED:', err);
  process.exit(1);
});
