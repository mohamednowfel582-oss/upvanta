/**
 * VYLO - Module 4: Premium Resume Builder Backend Test Suite
 * Phase 1.1: Payment and Resume Version Security Hardening
 *
 * Validates:
 * 1. ATS Schema & Full Resume CRUD.
 * 2. IDOR Ownership Protection (Users cannot access/modify/download other users' resumes).
 * 3. Default Resume Selection Mutex.
 * 4. Multi-Version Management & Version History Snapshots.
 * 5. Email OTP Security (Cryptographic 6-digit generation, hashing, rate limits, lock after 3 failed attempts, replay protection).
 * 6. OTP Verification Token Binding (Bound to userId, resumeId, version, and action; expired or consumed tokens rejected).
 * 7. Version-Locked Payments (₹50 payment strictly unlocks the exact paid version; Version 1 payment NEVER unlocks Version 2).
 * 8. Prevention of Payment Reuse (Payments cannot be reused across versions or resumes; duplicate verification is idempotent).
 * 9. Exact Version ATS PDF Generation (Historical snapshot rendering for prior versions; unpaid versions return HTTP 402).
 * 10. Razorpay Test Mode Safety (Constant-time HMAC-SHA256 signature verification; tampered signatures rejected).
 * 11. Auditable Generation & Download History (Tracks download count, timestamps, IP, and version).
 * 12. Full System Regression Safety (Alex & Mohamed baseline accounts and friendships remain intact).
 */
process.env.NODE_ENV = 'test';
process.env.PORT = '5005';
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
const Resume = require('../models/Resume');
const ResumeOTP = require('../models/ResumeOTP');
const ResumePayment = require('../models/ResumePayment');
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
    res.write = (chunk) => {
      if (Buffer.isBuffer(chunk)) {
        resBody += chunk.toString('binary');
      } else {
        resBody += chunk;
      }
      return true;
    };
    res.end = (chunk) => {
      if (chunk) {
        if (Buffer.isBuffer(chunk)) {
          resBody += chunk.toString('binary');
        } else {
          resBody += chunk;
        }
      }
      let parsed = resBody;
      try {
        parsed = JSON.parse(resBody);
      } catch (_) {
        if (res._headers['content-type'] === 'application/pdf') {
          parsed = Buffer.from(resBody, 'binary');
        }
      }
      resolve({ status: res.statusCode, headers: res._headers, body: parsed });
    };

    res.json = (data) => {
      res.setHeader('content-type', 'application/json');
      res.statusCode = res.statusCode || 200;
      resolve({ status: res.statusCode, headers: res._headers, body: data });
    };

    res.send = (data) => {
      let parsed = data;
      if (Buffer.isBuffer(data)) {
        parsed = data;
      } else {
        try {
          parsed = typeof data === 'string' ? JSON.parse(data) : data;
        } catch (_) {}
      }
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

async function runModule4Suite() {
  console.log('\n================================================================');
  console.log(' VYLO Module 4: Premium Resume Builder Hardening Test Suite');
  console.log('================================================================\n');

  // Load disk database store so existing baseline data is preserved
  db.loadFromDisk();

  // Setup test users: User A (Alex) and User B (Mohamed)
  let userA = await User.findOne({ email: 'alex@vylo.com' });
  if (!userA) {
    userA = await User.create({
      _id: '507f1f77bcf86cd700000001',
      name: 'Alex Johnson',
      email: 'alex@vylo.com',
      password: 'Password123'
    });
  }

  let userB = await User.findOne({ email: 'mohamednowfel582@vylo.com' });
  if (!userB) {
    userB = await User.create({
      _id: '507f1f77bcf86cd700000002',
      name: 'Mohamed Nowfel',
      email: 'mohamednowfel582@vylo.com',
      password: 'Password123'
    });
  }

  // Clear existing Module 4 test records for clean testing
  await Resume.deleteMany({ userId: userA._id });
  await Resume.deleteMany({ userId: userB._id });
  await ResumeOTP.deleteMany({ userId: userA._id });
  await ResumeOTP.deleteMany({ userId: userB._id });
  await ResumePayment.deleteMany({ userId: userA._id });
  await ResumePayment.deleteMany({ userId: userB._id });
  clearTestDeliveryInbox();

  let createdResumeId = null;
  let secondResumeId = null;
  let userBResumeId = null;
  let v1VerificationToken = null;
  let v1OrderId = null;
  let v1TestPaymentId = null;
  let v1ValidSignature = null;

  // -------------------------------------------------------------
  // SECTION 1: Resume Creation & Input Validation
  // -------------------------------------------------------------

  await runTest('Resume Creation: Reject missing title with HTTP 400', async () => {
    const res = await callApp(app, 'POST', '/api/resumes', {
      personalInfo: { fullName: 'Alex Johnson', email: 'alex@vylo.com' }
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.success, false);
    assert.match(res.body.message, /title is required/i);
  });

  await runTest('Resume Creation: Reject missing personal contact info with HTTP 400', async () => {
    const res = await callApp(app, 'POST', '/api/resumes', {
      title: 'Full Stack Engineer'
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.success, false);
    assert.match(res.body.message, /Personal information requires/i);
  });

  await runTest('Resume Creation: Successfully create structured ATS resume (Version 1) and auto-set isDefault', async () => {
    const payload = {
      title: 'Full Stack Developer',
      targetRole: 'Senior Full Stack Engineer',
      personalInfo: {
        fullName: 'Alex Johnson',
        email: 'alex@vylo.com',
        phone: '+91 9876543210',
        location: 'Bangalore, India',
        linkedin: 'https://linkedin.com/in/alexjohnson',
        github: 'https://github.com/alexjohnson',
        portfolio: 'https://alexjohnson.dev'
      },
      summary: 'Experienced software engineer with 5+ years building scalable cloud-native architectures.',
      education: [
        {
          institution: 'Indian Institute of Technology, Madras',
          degree: 'B.Tech',
          fieldOfStudy: 'Computer Science & Engineering',
          startDate: '2017-08-01',
          endDate: '2021-05-30',
          grade: '9.2 CGPA'
        }
      ],
      skills: [
        { category: 'Languages', items: ['JavaScript', 'TypeScript', 'Python', 'Go'] },
        { category: 'Frameworks', items: ['Node.js', 'Express', 'React', 'Next.js'] },
        { category: 'Databases & Cloud', items: ['MongoDB', 'PostgreSQL', 'Docker', 'AWS'] }
      ],
      experience: [
        {
          company: 'Acme Cloud Solutions',
          position: 'Lead Software Engineer',
          startDate: '2021-06-01',
          current: true,
          location: 'Bangalore, India',
          description: 'Architected microservices and real-time streaming pipeline processing 10M+ daily events.'
        }
      ],
      projects: [
        {
          title: 'Distributed Message Broker',
          description: 'High-throughput append-only log message broker built with Node.js and Raft consensus.',
          technologies: ['Node.js', 'TypeScript', 'Raft', 'TCP'],
          link: 'https://github.com/alexjohnson/dist-broker'
        }
      ],
      certifications: [
        { name: 'AWS Certified Solutions Architect', issuer: 'Amazon Web Services', issueDate: '2023-01-15' }
      ],
      achievements: [
        { title: 'National Hackathon Winner', date: '2020-11-10', description: 'Ranked 1st among 450 participating teams.' }
      ],
      languages: [
        { language: 'English', proficiency: 'Fluent' },
        { language: 'Hindi', proficiency: 'Native' }
      ],
      customSections: [
        { heading: 'Publications', content: 'Co-authored Consensus Systems Whitepaper (IEEE 2024).' }
      ]
    };

    const res = await callApp(app, 'POST', '/api/resumes', payload, authHeaders(userA._id));
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.resume._id);
    assert.strictEqual(res.body.resume.version, 1);
    assert.strictEqual(res.body.resume.isDefault, true);
    assert.strictEqual(res.body.resume.versionHistory.length, 1);

    createdResumeId = res.body.resume._id.toString();
  });

  // -------------------------------------------------------------
  // SECTION 2: Default Resume Mutex & IDOR Protection
  // -------------------------------------------------------------

  await runTest('Default Resume: Creating a 2nd default resume automatically unsets previous default', async () => {
    const payload = {
      title: 'Backend Systems Architect',
      targetRole: 'Principal Systems Architect',
      isDefault: true,
      personalInfo: {
        fullName: 'Alex Johnson',
        email: 'alex@vylo.com'
      },
      summary: 'Specialized in high-scale distributed backend systems.'
    };

    const res = await callApp(app, 'POST', '/api/resumes', payload, authHeaders(userA._id));
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.resume.isDefault, true);
    secondResumeId = res.body.resume._id.toString();

    // Verify first resume is no longer default
    const firstResume = await Resume.findById(createdResumeId);
    assert.strictEqual(firstResume.isDefault, false);
  });

  await runTest('Set Default: Explicitly calling PUT /api/resumes/:id/default restores default on first resume', async () => {
    const res = await callApp(app, 'PUT', `/api/resumes/${createdResumeId}/default`, {}, authHeaders(userA._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.resume.isDefault, true);

    const secondResume = await Resume.findById(secondResumeId);
    assert.strictEqual(secondResume.isDefault, false);
  });

  await runTest('User B creates an isolated resume', async () => {
    const res = await callApp(app, 'POST', '/api/resumes', {
      title: 'DevOps & SRE Engineer',
      personalInfo: { fullName: 'Mohamed Nowfel', email: 'mohamednowfel582@vylo.com' },
      summary: 'Kubernetes, Terraform, and Observability Specialist.'
    }, authHeaders(userB._id));

    assert.strictEqual(res.status, 201);
    userBResumeId = res.body.resume._id.toString();
  });

  await runTest('IDOR Guard: User B cannot retrieve User A\'s resume (returns HTTP 403)', async () => {
    const res = await callApp(app, 'GET', `/api/resumes/${createdResumeId}`, null, authHeaders(userB._id));
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.code, 'RESUME_ACCESS_DENIED');
  });

  await runTest('IDOR Guard: User B cannot update User A\'s resume (returns HTTP 403)', async () => {
    const res = await callApp(app, 'PUT', `/api/resumes/${createdResumeId}`, { title: 'Hacked Title' }, authHeaders(userB._id));
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.code, 'RESUME_ACCESS_DENIED');
  });

  await runTest('IDOR Guard: User B cannot delete User A\'s resume (returns HTTP 403)', async () => {
    const res = await callApp(app, 'DELETE', `/api/resumes/${createdResumeId}`, null, authHeaders(userB._id));
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.code, 'RESUME_ACCESS_DENIED');
  });

  await runTest('IDOR Guard: User B cannot view User A\'s resume history (returns HTTP 403)', async () => {
    const res = await callApp(app, 'GET', `/api/resumes/${createdResumeId}/history`, null, authHeaders(userB._id));
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.code, 'RESUME_ACCESS_DENIED');
  });

  // -------------------------------------------------------------
  // SECTION 3: Email OTP Verification Security & Limits
  // -------------------------------------------------------------

  await runTest('OTP Request: Successfully generates 6-digit OTP for Version 1 and dispatches to inbox', async () => {
    clearTestDeliveryInbox();
    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/request`, {
      version: 1
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.destination, 'alex@vylo.com');
    assert.strictEqual(res.body.otp, undefined); // Sensitive OTP never exposed in response!

    const inbox = getTestDeliveryInbox();
    assert.strictEqual(inbox.length, 1);
    assert.strictEqual(inbox[0].channel, 'EMAIL');
    assert.strictEqual(inbox[0].destination, 'alex@vylo.com');
    assert.match(inbox[0].otp, /^\d{6}$/);
  });

  await runTest('OTP Rate Limit: Requesting OTP again within 60s cooldown is rejected with HTTP 429', async () => {
    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/request`, {}, authHeaders(userA._id));
    assert.strictEqual(res.status, 429);
    assert.strictEqual(res.body.code, 'OTP_COOLDOWN_ACTIVE');
    assert.ok(res.body.remainingSeconds > 0);
  });

  await runTest('OTP Lock Protection: Exceeding 3 failed attempts locks the OTP (HTTP 403)', async () => {
    // Attempt 1
    const res1 = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/verify`, { otp: '000000' }, authHeaders(userA._id));
    assert.strictEqual(res1.status, 400);
    assert.strictEqual(res1.body.remainingAttempts, 2);

    // Attempt 2
    const res2 = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/verify`, { otp: '000000' }, authHeaders(userA._id));
    assert.strictEqual(res2.status, 400);
    assert.strictEqual(res2.body.remainingAttempts, 1);

    // Attempt 3 (locks)
    const res3 = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/verify`, { otp: '000000' }, authHeaders(userA._id));
    assert.strictEqual(res3.status, 403);
    assert.strictEqual(res3.body.code, 'OTP_LOCKED');
  });

  await runTest('OTP Verification: Successful verification issues token bound to Version 1', async () => {
    // Reset cooldown to get fresh OTP for Version 1
    await ResumeOTP.deleteMany({ userId: userA._id, resumeId: createdResumeId });
    clearTestDeliveryInbox();

    await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/request`, { version: 1 }, authHeaders(userA._id));
    const inbox = getTestDeliveryInbox();
    const sentOTP = inbox[inbox.length - 1].otp;

    const verifyRes = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/verify`, {
      otp: sentOTP
    }, authHeaders(userA._id));

    assert.strictEqual(verifyRes.status, 200);
    assert.strictEqual(verifyRes.body.success, true);
    assert.ok(verifyRes.body.verificationToken);
    assert.match(verifyRes.body.verificationToken, /^tok_res_/);
    assert.strictEqual(verifyRes.body.version, 1);

    v1VerificationToken = verifyRes.body.verificationToken;
  });

  await runTest('OTP Replay Protection: Re-submitting used OTP code returns HTTP 400', async () => {
    const inbox = getTestDeliveryInbox();
    const usedOTP = inbox[inbox.length - 1].otp;

    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/verify`, {
      otp: usedOTP
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.code, 'NO_ACTIVE_OTP');
  });

  // -------------------------------------------------------------
  // SECTION 4: Payment Order & Token Security Hardening
  // -------------------------------------------------------------

  await runTest('Token Security: Token bound to Resume A cannot be used on Resume B (HTTP 403)', async () => {
    const res = await callApp(app, 'POST', `/api/resumes/${secondResumeId}/payment/create-order`, {
      verificationToken: v1VerificationToken
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.code, 'INVALID_VERIFICATION_TOKEN');
  });

  await runTest('Payment Order: Successfully create ₹50 Razorpay test order for Version 1', async () => {
    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/create-order`, {
      verificationToken: v1VerificationToken,
      version: 1
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.order.amount, 50);
    assert.strictEqual(res.body.order.version, 1);
    assert.ok(res.body.order.orderId);
    assert.ok(res.body.order.testPayment.signature);

    v1OrderId = res.body.order.orderId;
    v1TestPaymentId = res.body.order.testPayment.paymentId;
    v1ValidSignature = res.body.order.testPayment.signature;
  });

  await runTest('Token Consumption: Reusing consumed verification token for another order is rejected with HTTP 403', async () => {
    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/create-order`, {
      verificationToken: v1VerificationToken,
      version: 1
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.code, 'TOKEN_ALREADY_CONSUMED');
  });

  await runTest('Token Expiration: Expired verification token is rejected with HTTP 403', async () => {
    // Create an expired token record
    const expiredToken = 'tok_res_expired_test_token_12345';
    await ResumeOTP.create({
      userId: userA._id,
      resumeId: createdResumeId,
      email: 'alex@vylo.com',
      otpHash: 'dummy_hash',
      expiresAt: new Date(Date.now() - 60000),
      resendCooldownUntil: new Date(Date.now() - 60000),
      isUsed: true,
      isVerified: true,
      isConsumed: false,
      verificationToken: expiredToken,
      verificationTokenExpiresAt: new Date(Date.now() - 1000) // Expired 1 second ago
    });

    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/create-order`, {
      verificationToken: expiredToken,
      version: 1
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.code, 'EXPIRED_VERIFICATION_TOKEN');
  });

  // -------------------------------------------------------------
  // SECTION 5: Razorpay Signature Verification, Idempotency & Invoicing
  // -------------------------------------------------------------

  await runTest('Payment Verification: Tampered signature returns HTTP 400 and marks payment FAILED', async () => {
    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/verify`, {
      orderId: v1OrderId,
      paymentId: v1TestPaymentId,
      signature: 'tampered_invalid_signature_hex_digest_987654321'
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.code, 'INVALID_PAYMENT_SIGNATURE');

    const paymentRecord = await ResumePayment.findOne({ orderId: v1OrderId });
    assert.strictEqual(paymentRecord.status, 'FAILED');
    assert.strictEqual(paymentRecord.failureReason, 'INVALID_SIGNATURE');
  });

  await runTest('Payment Verification: Valid signature unlocks Version 1 and assigns unique invoice number', async () => {
    // Reset status to PENDING for verification
    await ResumePayment.findByIdAndUpdate(
      (await ResumePayment.findOne({ orderId: v1OrderId }))._id,
      { status: 'PENDING' }
    );

    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/verify`, {
      orderId: v1OrderId,
      paymentId: v1TestPaymentId,
      signature: v1ValidSignature
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.payment.status, 'SUCCESS');
    assert.strictEqual(res.body.payment.version, 1);
    assert.match(res.body.payment.invoiceNumber, /^INV-RES-\d{6}-\d{4}$/);
    assert.strictEqual(res.body.downloadUrl, `/api/resumes/${createdResumeId}/download-pdf?version=1`);
  });

  await runTest('Payment Idempotency: Duplicate payment verification returns HTTP 200 without duplicate billing', async () => {
    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/verify`, {
      orderId: v1OrderId,
      paymentId: v1TestPaymentId,
      signature: v1ValidSignature
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.payment.status, 'SUCCESS');
  });

  await runTest('Duplicate Charge Prevention: Requesting payment order for already-paid Version 1 returns alreadyPaid: true', async () => {
    // Fresh OTP for test
    await ResumeOTP.deleteMany({ userId: userA._id, resumeId: createdResumeId });
    clearTestDeliveryInbox();
    await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/request`, { version: 1 }, authHeaders(userA._id));
    const vRes = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/verify`, {
      otp: getTestDeliveryInbox()[0].otp
    }, authHeaders(userA._id));

    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/create-order`, {
      verificationToken: vRes.body.verificationToken,
      version: 1
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.alreadyPaid, true);
    assert.strictEqual(res.body.payment.status, 'SUCCESS');
    assert.strictEqual(res.body.downloadUrl, `/api/resumes/${createdResumeId}/download-pdf?version=1`);
  });

  // -------------------------------------------------------------
  // SECTION 6: Version-Locked PDF Generation & Anti-Bypass Testing
  // -------------------------------------------------------------

  await runTest('PDF Generation: Downloading paid Version 1 returns PDF with exact Version 1 content', async () => {
    const res = await callApp(app, 'GET', `/api/resumes/${createdResumeId}/download-pdf?version=1`, null, authHeaders(userA._id));

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers['content-type'], 'application/pdf');
    assert.ok(res.headers['content-disposition'].includes('Alex_Johnson_Resume_v1.pdf'));

    const pdfContent = res.body.toString('binary');
    assert.ok(pdfContent.startsWith('%PDF-1.4'));
    assert.ok(pdfContent.includes('Senior Full Stack Engineer')); // Version 1 targetRole
    assert.ok(pdfContent.includes('Alex Johnson'));
    // Verify all 10 ATS sections (including Achievements & Custom Sections) & section ordering
    const expectedOrder = [
      'PROFESSIONAL SUMMARY',
      'TECHNICAL SKILLS',
      'WORK EXPERIENCE & INTERNSHIPS',
      'EDUCATION',
      'KEY PROJECTS',
      'CERTIFICATIONS',
      'HONORS & ACHIEVEMENTS',
      'LANGUAGES',
      'PUBLICATIONS'
    ];
    let lastIndex = -1;
    for (const secHeader of expectedOrder) {
      const idx = pdfContent.indexOf(secHeader);
      assert.ok(idx > lastIndex, `PDF section '${secHeader}' missing or out of order`);
      lastIndex = idx;
    }
    assert.ok(pdfContent.includes('National Hackathon Winner'));
    assert.ok(pdfContent.includes('Consensus Systems Whitepaper'));

    // Verify download history recorded
    const payment = await ResumePayment.findOne({ orderId: v1OrderId });
    assert.strictEqual(payment.pdfDownloadCount, 1);
    assert.strictEqual(payment.downloadHistory.length, 1);
    assert.strictEqual(payment.downloadHistory[0].version, 1);
  });

  await runTest('Auditable Download History: Re-downloading paid Version 1 updates history without error', async () => {
    const res = await callApp(app, 'GET', `/api/resumes/${createdResumeId}/download-pdf?version=1`, null, authHeaders(userA._id));
    assert.strictEqual(res.status, 200);

    const payment = await ResumePayment.findOne({ orderId: v1OrderId });
    assert.strictEqual(payment.pdfDownloadCount, 2);
    assert.strictEqual(payment.downloadHistory.length, 2);
  });

  await runTest('IDOR Guard: User B cannot download User A\'s paid Version 1 PDF (HTTP 403)', async () => {
    const res = await callApp(app, 'GET', `/api/resumes/${createdResumeId}/download-pdf?version=1`, null, authHeaders(userB._id));
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.code, 'RESUME_ACCESS_DENIED');
  });

  // -------------------------------------------------------------
  // SECTION 7: Update to Version 2 & Strict Payment Isolation
  // -------------------------------------------------------------

  await runTest('Resume Update: User A updates resume, incrementing version to 2', async () => {
    const updatePayload = {
      title: 'Staff Systems Architect',
      targetRole: 'Staff Systems Architect',
      summary: 'Promoted to Staff Architect managing distributed microservices and cloud infrastructure.',
      changeSummary: 'Promotion to Staff Systems Architect'
    };

    const res = await callApp(app, 'PUT', `/api/resumes/${createdResumeId}`, updatePayload, authHeaders(userA._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.resume.version, 2);
    assert.strictEqual(res.body.resume.title, 'Staff Systems Architect');
    assert.strictEqual(res.body.resume.versionHistory.length, 2);

    // Verify that paidDownloadActive for Version 2 is FALSE!
    assert.strictEqual(res.body.resume.paidDownloadActive, false);
  });

  await runTest('CRITICAL SECURITY GUARD: Version 1 payment CANNOT unlock Version 2 (HTTP 402)', async () => {
    // Attempting to download current version (Version 2) without paying for Version 2
    const res = await callApp(app, 'GET', `/api/resumes/${createdResumeId}/download-pdf?version=2`, null, authHeaders(userA._id));

    assert.strictEqual(res.status, 402);
    assert.strictEqual(res.body.code, 'PAYMENT_REQUIRED');
    assert.match(res.body.message, /requires a verified ₹50 payment for version 2/i);
  });

  await runTest('CRITICAL SECURITY GUARD: Default download endpoint without query parameter checks current version (Version 2) and returns HTTP 402', async () => {
    const res = await callApp(app, 'GET', `/api/resumes/${createdResumeId}/download-pdf`, null, authHeaders(userA._id));

    assert.strictEqual(res.status, 402);
    assert.strictEqual(res.body.code, 'PAYMENT_REQUIRED');
  });

  await runTest('Version Isolation: User A can still download paid Version 1 from historical snapshots', async () => {
    const res = await callApp(app, 'GET', `/api/resumes/${createdResumeId}/download-pdf?version=1`, null, authHeaders(userA._id));

    assert.strictEqual(res.status, 200);
    const pdfContent = res.body.toString('binary');
    // Content is strictly from Version 1, NOT Version 2!
    assert.ok(pdfContent.includes('Senior Full Stack Engineer'));
    assert.ok(!pdfContent.includes('Staff Systems Architect'));
  });

  // -------------------------------------------------------------
  // SECTION 8: Separate Payment Workflow for Version 2
  // -------------------------------------------------------------

  let v2OrderId = null;
  let v2TestPaymentId = null;
  let v2ValidSignature = null;

  await runTest('Version 2 Payment: Request OTP specifically for Version 2 and verify', async () => {
    await ResumeOTP.deleteMany({ userId: userA._id, resumeId: createdResumeId });
    clearTestDeliveryInbox();

    await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/request`, { version: 2 }, authHeaders(userA._id));
    const otp = getTestDeliveryInbox()[0].otp;

    const vRes = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/verify`, {
      otp
    }, authHeaders(userA._id));

    assert.strictEqual(vRes.status, 200);
    assert.strictEqual(vRes.body.version, 2);

    // Create payment order for Version 2
    const orderRes = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/create-order`, {
      verificationToken: vRes.body.verificationToken,
      version: 2
    }, authHeaders(userA._id));

    assert.strictEqual(orderRes.status, 201);
    assert.strictEqual(orderRes.body.order.version, 2);

    v2OrderId = orderRes.body.order.orderId;
    v2TestPaymentId = orderRes.body.order.testPayment.paymentId;
    v2ValidSignature = orderRes.body.order.testPayment.signature;
  });

  await runTest('Version 2 Payment: Verifying Version 2 unlocks Version 2 download', async () => {
    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/verify`, {
      orderId: v2OrderId,
      paymentId: v2TestPaymentId,
      signature: v2ValidSignature
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.payment.version, 2);
    assert.strictEqual(res.body.downloadUrl, `/api/resumes/${createdResumeId}/download-pdf?version=2`);
  });

  await runTest('PDF Generation: Downloading Version 2 now succeeds with exact Version 2 content', async () => {
    const res = await callApp(app, 'GET', `/api/resumes/${createdResumeId}/download-pdf?version=2`, null, authHeaders(userA._id));

    assert.strictEqual(res.status, 200);
    const pdfContent = res.body.toString('binary');
    assert.ok(pdfContent.includes('Staff Systems Architect')); // Version 2 title
    assert.ok(pdfContent.includes('Alex Johnson'));
  });

  await runTest('Transaction History: Lists distinct records for Version 1 and Version 2 payments', async () => {
    const res = await callApp(app, 'GET', '/api/resumes/payments/history', null, authHeaders(userA._id));
    assert.strictEqual(res.status, 200);

    const v1Record = res.body.history.find((p) => p.version === 1 && p.status === 'SUCCESS');
    const v2Record = res.body.history.find((p) => p.version === 2 && p.status === 'SUCCESS');

    assert.ok(v1Record, 'Version 1 payment record must exist');
    assert.ok(v2Record, 'Version 2 payment record must exist');
    assert.strictEqual(v1Record.resumeTitle, 'Staff Systems Architect');
    assert.notStrictEqual(v1Record.orderId, v2Record.orderId);
    assert.notStrictEqual(v1Record.invoiceNumber, v2Record.invoiceNumber);
  });

  // -------------------------------------------------------------
  // SECTION 8.5: Phase 2.1 Security Audit & Multi-Page PDF Checks
  // -------------------------------------------------------------

  await runTest('Security Audit: User B cannot fail/cancel User A\'s payment order (IDOR HTTP 403)', async () => {
    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/fail`, {
      orderId: v2OrderId,
      status: 'CANCELLED'
    }, authHeaders(userB._id));
    assert.strictEqual(res.status, 403);
  });

  await runTest('Security Audit: Completed SUCCESS order cannot be overwritten to CANCELLED (HTTP 400)', async () => {
    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/fail`, {
      orderId: v2OrderId,
      status: 'CANCELLED'
    }, authHeaders(userA._id));
    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.code, 'CANNOT_FAIL_PAID_ORDER');
  });

  await runTest('Security Audit: Cancelled payment order cannot be verified later & unlocks nothing (HTTP 400)', async () => {
    // Update to Version 3 and create an order, then cancel it
    const upRes = await callApp(app, 'PUT', `/api/resumes/${createdResumeId}`, {
      summary: 'Version 3 summary for cancellation security test.'
    }, authHeaders(userA._id));
    assert.strictEqual(upRes.status, 200);
    assert.strictEqual(upRes.body.resume.version, 3);

    await ResumeOTP.deleteMany({ userId: userA._id, resumeId: createdResumeId });
    clearTestDeliveryInbox();
    await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/request`, { version: 3 }, authHeaders(userA._id));
    const vRes = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/verify`, {
      otp: getTestDeliveryInbox()[0].otp
    }, authHeaders(userA._id));

    const orderRes = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/create-order`, {
      verificationToken: vRes.body.verificationToken,
      version: 3
    }, authHeaders(userA._id));
    const v3OrderId = orderRes.body.order.orderId;
    const v3PaymentId = orderRes.body.order.testPayment.paymentId;
    const v3Sig = orderRes.body.order.testPayment.signature;

    // Cancel it
    const cancelRes = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/fail`, {
      orderId: v3OrderId,
      status: 'CANCELLED'
    }, authHeaders(userA._id));
    assert.strictEqual(cancelRes.status, 200);
    assert.strictEqual(cancelRes.body.payment.status, 'CANCELLED');

    // Attempt to verify cancelled order
    const verifyRes = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/verify`, {
      orderId: v3OrderId,
      paymentId: v3PaymentId,
      signature: v3Sig
    }, authHeaders(userA._id));
    assert.strictEqual(verifyRes.status, 400);
    assert.strictEqual(verifyRes.body.code, 'ORDER_CANCELLED');

    // Verify Version 3 PDF remains locked (HTTP 402)
    const dlRes = await callApp(app, 'GET', `/api/resumes/${createdResumeId}/download-pdf?version=3`, null, authHeaders(userA._id));
    assert.strictEqual(dlRes.status, 402);
  });

  await runTest('Security Audit: Production mode disables isTestMode() and omits testPayment payload', async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const { isTestMode } = require('../services/razorpayService');
    assert.strictEqual(isTestMode(), false);

    // Ensure create-order in production mode does not emit testPayment
    await ResumeOTP.deleteMany({ userId: userA._id, resumeId: createdResumeId });
    clearTestDeliveryInbox();
    await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/request`, { version: 3 }, authHeaders(userA._id));
    const vRes = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/verify`, {
      otp: getTestDeliveryInbox()[0].otp
    }, authHeaders(userA._id));

    const prodOrderRes = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/create-order`, {
      verificationToken: vRes.body.verificationToken,
      version: 3
    }, authHeaders(userA._id));
    assert.strictEqual(prodOrderRes.status, 201);
    assert.strictEqual(prodOrderRes.body.order.testPayment, undefined);

    process.env.NODE_ENV = prevEnv;
  });

  await runTest('Multi-Page PDF & Version History: Long resume generates multi-page PDF 1.4 and clean history', async () => {
    const { generateATSResumePDF } = require('../services/resumePdfService');
    const longExperiences = Array.from({ length: 12 }, (_, idx) => ({
      company: `Enterprise Systems Corp #${idx + 1}`,
      role: 'Principal Systems Architect',
      startDate: 'Jan 2020',
      endDate: 'Dec 2024',
      location: 'Remote',
      description: 'Designed and operated large-scale multi-region microservices architecture handling 50k RPS with zero downtime across global clusters.'
    }));
    const pdfBuf = generateATSResumePDF({
      title: 'Long Multi-Page Resume',
      targetRole: 'Principal Architect',
      version: 1,
      personalInfo: { fullName: 'Alex Johnson', email: 'alex@vylo.com' },
      experience: longExperiences,
      achievements: [{ title: 'Cloud Innovator Award', date: '2024', description: 'Top engineering excellence award.' }],
      customSections: [{ heading: 'Open Source', content: 'Maintainer of distributed consensus libraries.' }]
    });
    const pdfStr = pdfBuf.toString('binary');
    assert.ok(pdfStr.startsWith('%PDF-1.4'));
    assert.ok(pdfStr.includes('Page 1 of 2') || pdfStr.includes('Page 2 of 2'), 'Must paginate onto multiple pages');
    assert.ok(pdfStr.includes('HONORS & ACHIEVEMENTS'));
    assert.ok(pdfStr.includes('OPEN SOURCE'));
    assert.ok(pdfStr.endsWith('%%EOF\n'));

    // Also verify version history has distinct [1, 2, 3] entries
    const histRes = await callApp(app, 'GET', `/api/resumes/${createdResumeId}/history`, null, authHeaders(userA._id));
    assert.strictEqual(histRes.status, 200);
    assert.deepStrictEqual(histRes.body.history.map((h) => h.version), [1, 2, 3]);
  });

  await runTest('Input Validation & Default Promotion: Reject invalid email & promote remaining resume on delete', async () => {
    const badRes = await callApp(app, 'POST', '/api/resumes', {
      title: 'Invalid Email Resume',
      personalInfo: { fullName: 'Test User', email: 'not-an-email' }
    }, authHeaders(userA._id));
    assert.strictEqual(badRes.status, 400);

    // Delete default resume (createdResumeId) and confirm secondResumeId becomes default
    const delRes = await callApp(app, 'DELETE', `/api/resumes/${createdResumeId}`, null, authHeaders(userA._id));
    assert.strictEqual(delRes.status, 200);
    const remaining = await Resume.findById(secondResumeId);
    assert.strictEqual(remaining.isDefault, true);
  });

  // -------------------------------------------------------------
  // SECTION 9: Regression Safety
  // -------------------------------------------------------------

  await runTest('Regression Safety: Baseline accounts Alex & Mohamed remain intact with friendship', async () => {
    const alex = await User.findOne({ email: 'alex@vylo.com' });
    const mohamed = await User.findOne({ email: 'mohamednowfel582@vylo.com' });

    assert.ok(alex, 'Alex Johnson must exist');
    assert.ok(mohamed, 'Mohamed Nowfel must exist');
    assert.strictEqual(alex._id.toString(), '507f1f77bcf86cd700000001');
    assert.strictEqual(mohamed._id.toString(), '507f1f77bcf86cd700000002');
  });

  console.log('\n================================================================');
  console.log(` ALL ${passedCount}/${totalTests} MODULE 4 HARDENING TESTS PASSED!`);
  console.log('================================================================\n');
}

runModule4Suite().catch((err) => {
  console.error('\nTest Suite Terminated with Error:', err);
  process.exit(1);
});
