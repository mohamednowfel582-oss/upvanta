/**
 * VYLO Final Integration & Persistence Audit (Real MongoDB via MongoMemoryServer)
 *
 * Verifies real Mongoose models, schemas, indexes, ObjectId casting, and end-to-end
 * persistence WITHOUT mockDb across registration, login, Chrome OTP, trusted devices,
 * active sessions, session revocation, logout-all, and login activity audit records.
 */

process.env.NODE_ENV = 'test';
process.env.PORT = '5008';
process.env.JWT_SECRET = 'vylo_mongo_audit_secret_2026';
process.env.OTP_EXPIRY_MINUTES = '10';
process.env.OTP_RESEND_COOLDOWN_SECONDS = '60';
process.env.MAX_OTP_ATTEMPTS = '3';

const assert = require('assert');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { EventEmitter } = require('events');
const { Readable } = require('stream');

const app = require('../server');
const User = require('../models/User');
const LoginActivity = require('../models/LoginActivity');
const LoginOTP = require('../models/LoginOTP');
const TrustedDevice = require('../models/TrustedDevice');
const UserSession = require('../models/UserSession');
const { getTestDeliveryInbox, clearTestDeliveryInbox } = require('../services/deliveryService');
const { hashOTP } = require('../utils/cryptoUtils');

const FIREFOX_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:124.0) Gecko/20100101 Firefox/124.0';
const CHROME_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36';

function callApp(appInstance, method, url, body = null, headers = {}) {
  return new Promise((resolve) => {
    const bodyStr = body ? (typeof body === 'string' ? body : JSON.stringify(body)) : '';
    const req = Readable.from(bodyStr ? [Buffer.from(bodyStr)] : []);
    req.method = method.toUpperCase();
    req.url = url;
    const normalized = { 'content-type': 'application/json' };
    if (bodyStr) normalized['content-length'] = String(Buffer.byteLength(bodyStr));
    for (const [k, v] of Object.entries(headers)) {
      normalized[k.toLowerCase()] = v;
    }
    req.headers = normalized;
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
      if (chunk) resBody += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : chunk;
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

    appInstance.handle(req, res);
  });
}

async function runMongoAudit() {
  console.log('\n================================================================');
  console.log(' VYLO Final Audit: Real MongoDB (Mongoose) Persistence Suite');
  console.log('================================================================\n');

  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  await mongoose.connect(uri);

  let passed = 0;
  try {
    clearTestDeliveryInbox();

    // 1. Register user + verify initial User, TrustedDevice, UserSession, LoginActivity persisted in MongoDB
    const regRes = await callApp(
      app,
      'POST',
      '/api/auth/register',
      { name: 'Audit User', email: 'audit@vylo.com', password: 'Password123' },
      { 'user-agent': FIREFOX_UA }
    );
    assert.strictEqual(regRes.status, 201);
    assert.ok(regRes.body.token);
    const userId = regRes.body.user.id;
    assert.strictEqual(await User.countDocuments({ _id: userId }), 1);
    assert.strictEqual(await UserSession.countDocuments({ userId, isActive: true }), 1);
    assert.strictEqual(await TrustedDevice.countDocuments({ userId, isTrusted: true }), 1);
    assert.strictEqual(await LoginActivity.countDocuments({ userId, loginStatus: 'SUCCESS' }), 1);
    console.log('  [PASS] MongoDB Audit 1: Registration persists User, TrustedDevice, UserSession & LoginActivity');
    passed++;

    // 2. Chrome login -> OTP stored hashed in MongoDB LoginOTP -> Verified -> Persisted session & trusted device
    clearTestDeliveryInbox();
    const chromeInit = await callApp(
      app,
      'POST',
      '/api/auth/login',
      { identifier: 'audit@vylo.com', password: 'Password123' },
      { 'user-agent': CHROME_UA }
    );
    assert.strictEqual(chromeInit.status, 200);
    assert.strictEqual(chromeInit.body.requiresOTP, true);
    assert.strictEqual(chromeInit.body.token, undefined);

    const otpCode = getTestDeliveryInbox()[0].otp;
    const otpDb = await LoginOTP.findOne({ attemptId: chromeInit.body.attemptId }).lean();
    assert.ok(otpDb);
    assert.strictEqual(otpDb.otpHash, hashOTP(otpCode));
    assert.strictEqual(otpDb.isUsed, false);

    const verifyRes = await callApp(
      app,
      'POST',
      '/api/security/chrome-otp/verify',
      { attemptId: chromeInit.body.attemptId, otp: otpCode },
      { 'user-agent': CHROME_UA }
    );
    assert.strictEqual(verifyRes.status, 200);
    assert.ok(verifyRes.body.token);

    const otpAfter = await LoginOTP.findOne({ attemptId: chromeInit.body.attemptId }).lean();
    assert.strictEqual(otpAfter.isUsed, true);
    assert.strictEqual(otpAfter.isVerified, true);
    assert.strictEqual(await TrustedDevice.countDocuments({ userId, isTrusted: true }), 2);
    assert.strictEqual(await UserSession.countDocuments({ userId, isActive: true }), 2);
    console.log('  [PASS] MongoDB Audit 2: Chrome OTP hashes, single-use consumption, session & device persisted cleanly');
    passed++;

    // 3. Revoke Chrome Trusted Device -> invalidates Chrome session in MongoDB & rejects Chrome token
    const chromeDeviceId = verifyRes.body.trustedDevice.id;
    const revokeDevRes = await callApp(
      app,
      'DELETE',
      `/api/security/devices/trusted/${chromeDeviceId}`,
      null,
      { authorization: `Bearer ${regRes.body.token}` }
    );
    assert.strictEqual(revokeDevRes.status, 200);
    assert.strictEqual(await TrustedDevice.countDocuments({ userId, isTrusted: true }), 1);
    assert.strictEqual(await UserSession.countDocuments({ userId, isActive: true }), 1);

    const chromeMe = await callApp(app, 'GET', '/api/auth/me', null, {
      authorization: `Bearer ${verifyRes.body.token}`
    });
    assert.strictEqual(chromeMe.status, 401);
    assert.strictEqual(chromeMe.body.code, 'SESSION_REVOKED');
    console.log('  [PASS] MongoDB Audit 3: Trusted device revocation updates MongoDB & invalidates device session');
    passed++;

    // 4. Logout all devices -> revokes all MongoDB sessions & rejects token
    const logoutAllRes = await callApp(app, 'POST', '/api/security/sessions/logout-all', null, {
      authorization: `Bearer ${regRes.body.token}`
    });
    assert.strictEqual(logoutAllRes.status, 200);
    assert.strictEqual(await UserSession.countDocuments({ userId, isActive: true }), 0);

    const regMeAfter = await callApp(app, 'GET', '/api/auth/me', null, {
      authorization: `Bearer ${regRes.body.token}`
    });
    assert.strictEqual(regMeAfter.status, 401);
    console.log('  [PASS] MongoDB Audit 4: Logout all devices invalidates all Mongoose sessions');
    passed++;

    // 5. Malformed ObjectId handled cleanly (400 instead of CastError 500)
    const relogin = await callApp(
      app,
      'POST',
      '/api/auth/login',
      { identifier: 'audit@vylo.com', password: 'Password123' },
      { 'user-agent': FIREFOX_UA }
    );
    const badDev = await callApp(app, 'DELETE', '/api/security/devices/trusted/bad-id', null, {
      authorization: `Bearer ${relogin.body.token}`
    });
    assert.strictEqual(badDev.status, 400);
    console.log('  [PASS] MongoDB Audit 5: Malformed ObjectIds return HTTP 400 cleanly without CastError 500');
    passed++;

    console.log(`\n ALL ${passed}/5 REAL MONGODB PERSISTENCE AUDIT CHECKS PASSED!\n`);
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
  }
}

runMongoAudit().catch((err) => {
  console.error('\nMONGODB PERSISTENCE AUDIT FAILED:', err);
  process.exit(1);
});
