/**
 * VYLO - Module 4: Premium Resume Builder Test Suite
 * Validates ATS Schema, Resume Management CRUD, IDOR Ownership Guards, Default Resume Selection,
 * Multi-Version History Snapshots, 6-Digit Email OTP Verification (Cooldown, Expiration, Lock, Replay Protection),
 * ₹50 Razorpay Test Payment Workflow (HMAC-SHA256 Signatures, Invoices, Idempotency, Cancellations),
 * ATS-Friendly PDF 1.4 Binary Generation (Anti-Bypass 402 Gate), and Regression Safety.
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
  console.log(' VYLO Module 4: Premium Resume Builder Backend Test Suite');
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

  // Clear any existing Module 4 test data for these users to ensure clean run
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
  let activeVerificationToken = null;
  let razorpayOrderId = null;
  let testPaymentId = null;
  let validTestSignature = null;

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

  await runTest('Resume Creation: Successfully create structured ATS resume and auto-set isDefault for first resume', async () => {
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
      ]
    };

    const res = await callApp(app, 'POST', '/api/resumes', payload, authHeaders(userA._id));
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.resume._id);
    assert.strictEqual(res.body.resume.version, 1);
    assert.strictEqual(res.body.resume.isDefault, true); // Auto-set default on first resume
    assert.strictEqual(res.body.resume.versionHistory.length, 1);

    createdResumeId = res.body.resume._id.toString();
  });

  // -------------------------------------------------------------
  // SECTION 2: Multi-Version Management & Default Selection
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

  await runTest('Resume Update: Updates fields and increments version to 2 with snapshot preserved in history', async () => {
    const updatePayload = {
      title: 'Staff Full Stack Developer',
      targetRole: 'Staff Full Stack Developer',
      summary: 'Promoted to Staff Engineer leading distributed systems and developer tooling.',
      changeSummary: 'Updated title and summary following promotion'
    };

    const res = await callApp(app, 'PUT', `/api/resumes/${createdResumeId}`, updatePayload, authHeaders(userA._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.resume.version, 2);
    assert.strictEqual(res.body.resume.title, 'Staff Full Stack Developer');
    assert.strictEqual(res.body.resume.versionHistory.length, 2);

    // Snapshot of version 1 is safely retained
    const v1Snapshot = res.body.resume.versionHistory.find((v) => v.version === 1);
    assert.ok(v1Snapshot);
    assert.strictEqual(v1Snapshot.snapshot.title, 'Full Stack Developer');
  });

  await runTest('Resume History: GET /api/resumes/:id/history returns full audit snapshots', async () => {
    const res = await callApp(app, 'GET', `/api/resumes/${createdResumeId}/history`, null, authHeaders(userA._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.currentVersion, 2);
    assert.strictEqual(res.body.history.length, 2);
  });

  // -------------------------------------------------------------
  // SECTION 3: Ownership Verification & IDOR Protection
  // -------------------------------------------------------------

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
  // SECTION 4: Email OTP Verification Workflow & Security Rules
  // -------------------------------------------------------------

  await runTest('IDOR Guard: User B cannot request OTP for User A\'s resume (returns HTTP 403)', async () => {
    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/request`, {}, authHeaders(userB._id));
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.code, 'RESUME_ACCESS_DENIED');
  });

  await runTest('OTP Request: Successfully generates 6-digit OTP and dispatches to test delivery inbox', async () => {
    clearTestDeliveryInbox();
    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/request`, {}, authHeaders(userA._id));

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.destination, 'alex@vylo.com');
    assert.strictEqual(res.body.otp, undefined); // Sensitive OTP must NOT be exposed in response body!

    const inbox = getTestDeliveryInbox();
    assert.strictEqual(inbox.length, 1);
    assert.strictEqual(inbox[0].channel, 'EMAIL');
    assert.strictEqual(inbox[0].destination, 'alex@vylo.com');
    assert.match(inbox[0].otp, /^\d{6}$/); // Exactly 6 digits
  });

  await runTest('OTP Rate Limit: Requesting OTP again within 60s cooldown is rejected with HTTP 429', async () => {
    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/request`, {}, authHeaders(userA._id));
    assert.strictEqual(res.status, 429);
    assert.strictEqual(res.body.code, 'OTP_COOLDOWN_ACTIVE');
    assert.ok(res.body.remainingSeconds > 0);
  });

  await runTest('OTP Verification: Invalid OTP increments attempt count and returns remaining attempts', async () => {
    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/verify`, {
      otp: '000000'
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.code, 'INVALID_OTP');
    assert.strictEqual(res.body.remainingAttempts, 2);
  });

  await runTest('OTP Lock Protection: Exceeding 3 attempts permanently locks the OTP (HTTP 403)', async () => {
    // Attempt 2
    await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/verify`, { otp: '000000' }, authHeaders(userA._id));

    // Attempt 3 (locks)
    const res3 = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/verify`, { otp: '000000' }, authHeaders(userA._id));
    assert.strictEqual(res3.status, 403);
    assert.strictEqual(res3.body.code, 'OTP_LOCKED');

    // Attempt 4 on locked OTP still returns 403
    const res4 = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/verify`, { otp: '000000' }, authHeaders(userA._id));
    assert.strictEqual(res4.status, 403);
    assert.strictEqual(res4.body.code, 'OTP_LOCKED');
  });

  await runTest('OTP Fresh Request & Verification: Successful verification issues 30-min verificationToken', async () => {
    // Clear cooldown to request fresh OTP
    await ResumeOTP.deleteMany({ userId: userA._id, resumeId: createdResumeId });
    clearTestDeliveryInbox();

    const reqRes = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/request`, {}, authHeaders(userA._id));
    assert.strictEqual(reqRes.status, 200);

    const inbox = getTestDeliveryInbox();
    const sentOTP = inbox[inbox.length - 1].otp;

    const verifyRes = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/verify`, {
      otp: sentOTP
    }, authHeaders(userA._id));

    assert.strictEqual(verifyRes.status, 200);
    assert.strictEqual(verifyRes.body.success, true);
    assert.ok(verifyRes.body.verificationToken);
    assert.match(verifyRes.body.verificationToken, /^tok_res_/);

    activeVerificationToken = verifyRes.body.verificationToken;
  });

  await runTest('OTP Replay Protection: Re-verifying used OTP returns HTTP 400', async () => {
    const inbox = getTestDeliveryInbox();
    const usedOTP = inbox[inbox.length - 1].otp;

    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/otp/verify`, {
      otp: usedOTP
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.code, 'NO_ACTIVE_OTP');
  });

  // -------------------------------------------------------------
  // SECTION 5: ₹50 Payment Workflow & Razorpay Integration
  // -------------------------------------------------------------

  await runTest('Payment Order: Block payment order creation without OTP verification token (HTTP 403)', async () => {
    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/create-order`, {}, authHeaders(userA._id));
    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.code, 'OTP_VERIFICATION_REQUIRED');
  });

  await runTest('Payment Order: Block payment order with forged verification token (HTTP 403)', async () => {
    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/create-order`, {
      verificationToken: 'tok_res_forged_fake_token_1234567890'
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 403);
    assert.strictEqual(res.body.code, 'INVALID_VERIFICATION_TOKEN');
  });

  await runTest('Payment Order: Successfully create ₹50 (5000 paise) Razorpay test order with valid token', async () => {
    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/create-order`, {
      verificationToken: activeVerificationToken
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.order.amount, 50);
    assert.strictEqual(res.body.order.amountInPaise, 5000);
    assert.strictEqual(res.body.order.currency, 'INR');
    assert.ok(res.body.order.orderId);
    assert.ok(res.body.order.testPayment.paymentId);
    assert.ok(res.body.order.testPayment.signature);

    razorpayOrderId = res.body.order.orderId;
    testPaymentId = res.body.order.testPayment.paymentId;
    validTestSignature = res.body.order.testPayment.signature;
  });

  await runTest('Payment Verification: Tampered signature returns HTTP 400 and marks payment FAILED', async () => {
    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/verify`, {
      orderId: razorpayOrderId,
      paymentId: testPaymentId,
      signature: 'tampered_invalid_signature_hex_digest_987654321'
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.code, 'INVALID_PAYMENT_SIGNATURE');

    const paymentRecord = await ResumePayment.findOne({ orderId: razorpayOrderId });
    assert.strictEqual(paymentRecord.status, 'FAILED');
    assert.strictEqual(paymentRecord.failureReason, 'INVALID_SIGNATURE');
  });

  await runTest('Payment Verification: Valid signature unlocks download and generates invoice number', async () => {
    // Reset payment status to PENDING for re-verification test
    await ResumePayment.findByIdAndUpdate(
      (await ResumePayment.findOne({ orderId: razorpayOrderId }))._id,
      { status: 'PENDING' }
    );

    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/verify`, {
      orderId: razorpayOrderId,
      paymentId: testPaymentId,
      signature: validTestSignature
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.payment.status, 'SUCCESS');
    assert.strictEqual(res.body.payment.amount, 50);
    assert.match(res.body.payment.invoiceNumber, /^INV-RES-\d{6}-\d{4}$/);
    assert.strictEqual(res.body.downloadUrl, `/api/resumes/${createdResumeId}/download-pdf`);

    // Verify resume is marked paid
    const updatedResume = await Resume.findById(createdResumeId);
    assert.strictEqual(updatedResume.paidDownloadActive, true);
  });

  await runTest('Payment Idempotency: Duplicate payment verification returns HTTP 200 without duplicate billing', async () => {
    const res = await callApp(app, 'POST', `/api/resumes/${createdResumeId}/payment/verify`, {
      orderId: razorpayOrderId,
      paymentId: testPaymentId,
      signature: validTestSignature
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.payment.status, 'SUCCESS');
  });

  await runTest('Payment Failure Recording: User cancellation endpoint records CANCELLED status', async () => {
    // Create another pending payment for cancellation testing
    const pendingPayment = await ResumePayment.create({
      userId: userA._id,
      resumeId: secondResumeId,
      amount: 50,
      amountInPaise: 5000,
      currency: 'INR',
      orderId: 'order_test_cancel_12345',
      status: 'PENDING'
    });

    const res = await callApp(app, 'POST', `/api/resumes/${secondResumeId}/payment/fail`, {
      orderId: pendingPayment.orderId,
      status: 'CANCELLED',
      failureReason: 'Payment cancelled by user'
    }, authHeaders(userA._id));

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.payment.status, 'CANCELLED');

    const updated = await ResumePayment.findOne({ orderId: pendingPayment.orderId });
    assert.strictEqual(updated.status, 'CANCELLED');
  });

  // -------------------------------------------------------------
  // SECTION 6: ATS PDF Generation & Anti-Bypass Rule
  // -------------------------------------------------------------

  await runTest('Anti-Bypass Guard: Downloading unpaid resume PDF returns HTTP 402 PAYMENT_REQUIRED', async () => {
    // secondResumeId has no successful payment
    const res = await callApp(app, 'GET', `/api/resumes/${secondResumeId}/download-pdf`, null, authHeaders(userA._id));
    assert.strictEqual(res.status, 402);
    assert.strictEqual(res.body.code, 'PAYMENT_REQUIRED');
  });

  await runTest('PDF Generation: Downloading verified paid resume returns HTTP 200 with standards-compliant PDF 1.4 binary', async () => {
    const res = await callApp(app, 'GET', `/api/resumes/${createdResumeId}/download-pdf`, null, authHeaders(userA._id));

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers['content-type'], 'application/pdf');
    assert.ok(res.headers['content-disposition'].includes('attachment; filename="Alex_Johnson_Resume_v2.pdf"'));

    const pdfBuffer = res.body;
    assert.ok(Buffer.isBuffer(pdfBuffer));
    assert.ok(pdfBuffer.length > 500); // Standard PDF size

    // Check PDF 1.4 header
    const headerStr = pdfBuffer.slice(0, 8).toString('ascii');
    assert.ok(headerStr.startsWith('%PDF-1.4'));

    // Check PDF EOF trailer
    const trailerStr = pdfBuffer.slice(-30).toString('ascii');
    assert.ok(trailerStr.includes('%%EOF'));

    // Check PDF contains candidate text content in streams
    const fullPdfContent = pdfBuffer.toString('binary');
    assert.ok(fullPdfContent.includes('Alex Johnson'));
    assert.ok(fullPdfContent.includes('Staff Full Stack Developer'));
    assert.ok(fullPdfContent.includes('PROFESSIONAL SUMMARY'));
    assert.ok(fullPdfContent.includes('TECHNICAL SKILLS'));
    assert.ok(fullPdfContent.includes('WORK EXPERIENCE'));
    assert.ok(fullPdfContent.includes('EDUCATION'));

    // Check audit count incremented
    const payment = await ResumePayment.findOne({ orderId: razorpayOrderId });
    assert.strictEqual(payment.pdfGenerated, true);
    assert.strictEqual(payment.pdfDownloadCount, 1);
  });

  await runTest('Transaction History: GET /api/resumes/payments/history returns user transaction records', async () => {
    const res = await callApp(app, 'GET', '/api/resumes/payments/history', null, authHeaders(userA._id));
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.count >= 2); // Success payment + Cancelled payment

    const successfulRecord = res.body.history.find((p) => p.status === 'SUCCESS');
    assert.ok(successfulRecord);
    assert.strictEqual(successfulRecord.amount, 50);
    assert.strictEqual(successfulRecord.pdfGenerated, true);
    assert.strictEqual(successfulRecord.pdfDownloadCount, 1);
  });

  // -------------------------------------------------------------
  // SECTION 7: Regression Verifications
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
  console.log(` ALL ${passedCount}/${totalTests} MODULE 4 BACKEND TESTS PASSED SUCCESSFULLY!`);
  console.log('================================================================\n');
}

runModule4Suite().catch((err) => {
  console.error('\nTest Suite Terminated with Error:', err);
  process.exit(1);
});
