/**
 * UPVANTA Razorpay Webhook Controller
 * Verifies webhook HMAC-SHA256 signatures over raw request payloads,
 * prevents duplicate event execution via WebhookEvent ledger,
 * and reconciles Subscription Payment and ResumePayment entitlements.
 */

const crypto = require('crypto');
const Payment = require('../models/Payment');
const Subscription = require('../models/Subscription');
const Resume = require('../models/Resume');
const ResumePayment = require('../models/ResumePayment');
const User = require('../models/User');
const WebhookEvent = require('../models/WebhookEvent');
const { getPlanById } = require('../config/subscriptionPlans');
const { verifyWebhookSignature } = require('../services/razorpayService');
const { generateAndSendInvoice } = require('../services/invoiceService');
const { getISTCurrentMonthString } = require('../utils/timeWindow');

async function persistDoc(Model, doc, updateFields) {
  Object.assign(doc, updateFields);
  if (typeof doc.save === 'function') {
    await doc.save();
  } else if (Model.findByIdAndUpdate) {
    await Model.findByIdAndUpdate(doc._id, updateFields);
  }
  return doc;
}

async function activateSubscriptionFromWebhook(payment, paymentId) {
  if (payment.status === 'SUCCESS') return { alreadyActive: true };

  const user = await User.findById(payment.userId);
  const plan = getPlanById(payment.plan);
  if (!plan) return { skipped: true };

  const now = new Date();
  const currentISTMonth = getISTCurrentMonthString();

  let subscription = await Subscription.findOne({ userId: payment.userId });
  const isSamePlanRenewal =
    subscription &&
    subscription.plan === payment.plan &&
    subscription.status === 'ACTIVE' &&
    subscription.currentPeriodEnd &&
    new Date(subscription.currentPeriodEnd) > now;

  const currentPeriodEnd = isSamePlanRenewal
    ? new Date(new Date(subscription.currentPeriodEnd).getTime() + 30 * 24 * 60 * 60 * 1000)
    : new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  if (!subscription) {
    subscription = await Subscription.create({
      userId: payment.userId,
      plan: payment.plan,
      status: 'ACTIVE',
      currentPeriodStart: now,
      currentPeriodEnd,
      monthlyApplicationsUsed: 0,
      lastQuotaResetMonth: currentISTMonth,
      lastPaymentId: payment._id
    });
  } else {
    await persistDoc(Subscription, subscription, {
      plan: payment.plan,
      status: 'ACTIVE',
      currentPeriodStart: isSamePlanRenewal ? subscription.currentPeriodStart : now,
      currentPeriodEnd,
      lastPaymentId: payment._id
    });
  }

  let invoiceUpdates = {};
  if (user && !payment.invoiceGenerated) {
    const { invoice } = await generateAndSendInvoice(
      { ...payment, paymentId, paymentTime: now },
      user,
      plan
    );
    invoiceUpdates = {
      invoiceId: invoice.invoiceId,
      invoiceGenerated: true,
      invoiceDetails: invoice
    };
  }

  await persistDoc(Payment, payment, {
    status: 'SUCCESS',
    paymentId: paymentId || payment.paymentId,
    paymentTime: now,
    ...invoiceUpdates
  });

  return { activated: true };
}

async function activateResumePaymentFromWebhook(resumePayment, paymentId) {
  if (resumePayment.status === 'SUCCESS') return { alreadyActive: true };

  const now = new Date();
  const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prefix = `INV-RES-${yearMonth}-`;
  let maxSeq = 0;
  if (ResumePayment.find) {
    const existingSuccess = await ResumePayment.find({ status: 'SUCCESS' });
    for (const rec of existingSuccess || []) {
      if (rec.invoiceNumber && String(rec.invoiceNumber).startsWith(prefix)) {
        const seq = parseInt(String(rec.invoiceNumber).slice(prefix.length), 10);
        if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
      }
    }
  }
  const invoiceNumber = resumePayment.invoiceNumber || `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;

  await persistDoc(ResumePayment, resumePayment, {
    status: 'SUCCESS',
    paymentId: paymentId || resumePayment.paymentId,
    paymentTime: now,
    invoiceNumber
  });

  const resume = await Resume.findById(resumePayment.resumeId);
  if (resume) {
    const paidVersions = Array.isArray(resume.paidVersions) ? [...resume.paidVersions] : [];
    if (!paidVersions.includes(resumePayment.resumeVersion)) {
      paidVersions.push(resumePayment.resumeVersion);
    }
    const updateFields = { paidVersions };
    if (resume.version === resumePayment.resumeVersion) {
      updateFields.paidDownloadActive = true;
      updateFields.paidPaymentId = resumePayment._id;
    }
    await persistDoc(Resume, resume, updateFields);
  }

  return { activated: true };
}

async function revokeSubscriptionOnRefund(payment, refundId) {
  const now = new Date();
  await persistDoc(Payment, payment, {
    status: 'REFUNDED',
    refundId: refundId || null,
    refundedAt: now
  });

  const subscription = await Subscription.findOne({ userId: payment.userId });
  if (subscription && subscription.lastPaymentId && subscription.lastPaymentId.toString() === payment._id.toString()) {
    await persistDoc(Subscription, subscription, {
      status: 'CANCELLED',
      autoRenew: false
    });
  }
}

async function revokeResumePaymentOnRefund(resumePayment, refundId) {
  const now = new Date();
  await persistDoc(ResumePayment, resumePayment, {
    status: 'REFUNDED',
    refundId: refundId || null,
    refundedAt: now
  });

  const resume = await Resume.findById(resumePayment.resumeId);
  if (resume) {
    const paidVersions = Array.isArray(resume.paidVersions)
      ? resume.paidVersions.filter((v) => v !== resumePayment.resumeVersion)
      : [];
    const updateFields = { paidVersions };
    if (resume.version === resumePayment.resumeVersion) {
      updateFields.paidDownloadActive = false;
    }
    await persistDoc(Resume, resume, updateFields);
  }
}

/**
 * POST /api/payments/razorpay/webhook
 * Expects express.raw({ type: 'application/json' }) so req.body is the exact raw Buffer.
 */
exports.handleRazorpayWebhook = async (req, res) => {
  try {
    const signature = req.headers['x-razorpay-signature'];
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}), 'utf8');

    const isValidSig = verifyWebhookSignature({ rawBody, signature });
    if (!isValidSig) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_WEBHOOK_SIGNATURE',
        message: 'Razorpay webhook signature verification failed.'
      });
    }

    let payload;
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch (_) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_WEBHOOK_PAYLOAD',
        message: 'Malformed Razorpay webhook JSON payload.'
      });
    }

    const eventType = payload?.event;
    if (!eventType) {
      return res.status(400).json({
        success: false,
        code: 'MISSING_WEBHOOK_EVENT',
        message: 'Webhook event type is required.'
      });
    }

    const eventId =
      req.headers['x-razorpay-event-id'] ||
      crypto.createHash('sha256').update(rawBody).digest('hex');

    // Duplicate webhook event check (idempotent delivery)
    const existingEvent = await WebhookEvent.findOne({ eventId });
    if (existingEvent) {
      return res.status(200).json({
        success: true,
        duplicate: true,
        eventId,
        message: 'Webhook event already processed.'
      });
    }

    const paymentEntity = payload?.payload?.payment?.entity || null;
    const orderEntity = payload?.payload?.order?.entity || null;
    const refundEntity = payload?.payload?.refund?.entity || null;

    const orderId = paymentEntity?.order_id || orderEntity?.id || null;
    const paymentId = paymentEntity?.id || refundEntity?.payment_id || null;
    const refundId = refundEntity?.id || null;

    const subPayment = orderId
      ? await Payment.findOne({ orderId })
      : paymentId
      ? await Payment.findOne({ paymentId })
      : null;
    const resumePayment = !subPayment
      ? (orderId
          ? await ResumePayment.findOne({ orderId })
          : paymentId
          ? await ResumePayment.findOne({ paymentId })
          : null)
      : null;

    let outcomeStatus = 'IGNORED';

    if (eventType === 'payment.captured' || eventType === 'order.paid') {
      const targetRecord = subPayment || resumePayment;
      if (targetRecord) {
        const entityAmount = Number(paymentEntity?.amount ?? orderEntity?.amount_paid ?? orderEntity?.amount);
        const entityCurrency = String(paymentEntity?.currency || orderEntity?.currency || 'INR').toUpperCase();

        if (entityAmount !== Number(targetRecord.amountInPaise) || entityCurrency !== String(targetRecord.currency || 'INR').toUpperCase()) {
          return res.status(400).json({
            success: false,
            code: 'WEBHOOK_AMOUNT_MISMATCH',
            message: 'Webhook payment amount or currency does not match order record.'
          });
        }

        if (subPayment) {
          await activateSubscriptionFromWebhook(subPayment, paymentId);
        } else if (resumePayment) {
          await activateResumePaymentFromWebhook(resumePayment, paymentId);
        }
        outcomeStatus = 'PROCESSED';
      }
    } else if (eventType === 'payment.failed') {
      const targetRecord = subPayment || resumePayment;
      if (targetRecord && targetRecord.status === 'PENDING') {
        const reason = paymentEntity?.error_description || paymentEntity?.error_code || 'Payment failed via Razorpay webhook';
        await persistDoc(subPayment ? Payment : ResumePayment, targetRecord, {
          status: 'FAILED',
          paymentId: paymentId || targetRecord.paymentId,
          failureReason: reason
        });
        outcomeStatus = 'PROCESSED';
      }
    } else if (eventType === 'refund.processed') {
      if (subPayment) {
        await revokeSubscriptionOnRefund(subPayment, refundId);
        outcomeStatus = 'PROCESSED';
      } else if (resumePayment) {
        await revokeResumePaymentOnRefund(resumePayment, refundId);
        outcomeStatus = 'PROCESSED';
      }
    }

    try {
      await WebhookEvent.create({
        provider: 'razorpay',
        eventId,
        eventType,
        orderId,
        paymentId,
        status: outcomeStatus,
        payloadSummary: {
          amount: paymentEntity?.amount ?? orderEntity?.amount ?? refundEntity?.amount ?? null,
          currency: paymentEntity?.currency ?? orderEntity?.currency ?? 'INR'
        }
      });
    } catch (dupErr) {
      if (dupErr.code === 11000) {
        return res.status(200).json({
          success: true,
          duplicate: true,
          eventId,
          message: 'Webhook event already processed.'
        });
      }
      throw dupErr;
    }

    return res.status(200).json({
      success: true,
      eventId,
      eventType,
      status: outcomeStatus
    });
  } catch (error) {
    console.error('Error handling Razorpay webhook:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to process Razorpay webhook.'
    });
  }
};
