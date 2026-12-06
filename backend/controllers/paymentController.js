/**
 * VYLO Module 3: Payment Controller
 * Manages Razorpay test order creation, server-side HMAC signature verification, and invoice generation.
 */

const Payment = require('../models/Payment');
const Subscription = require('../models/Subscription');
const { getPlanById, isPaidPlan } = require('../config/subscriptionPlans');
const {
  createOrder,
  fetchPayment,
  verifyPaymentSignature,
  generateTestSignature,
  getPublicKeyId,
  isLiveGatewayConfigured,
  shouldEmitSimulatedTestPayment
} = require('../services/razorpayService');
const { generateAndSendInvoice, buildInvoicePDFBuffer } = require('../services/invoiceService');
const { getOrCreateActiveSubscription } = require('../middleware/quotaMiddleware');
const { getISTCurrentMonthString } = require('../utils/timeWindow');

/**
 * 1. Create a Razorpay payment order
 * @route POST /api/subscriptions/payments/create-order
 */
exports.createPaymentOrder = async (req, res) => {
  try {
    const { planId } = req.body || {};

    if (!planId) {
      return res.status(400).json({
        success: false,
        message: 'Plan ID (e.g. BRONZE, SILVER, GOLD) is required to initiate a payment.'
      });
    }

    const plan = getPlanById(planId);
    if (!plan) {
      return res.status(400).json({
        success: false,
        message: `Invalid plan ID '${planId}'. Available plans: FREE, BRONZE, SILVER, GOLD.`
      });
    }

    if (!isPaidPlan(plan.id)) {
      return res.status(400).json({
        success: false,
        message: 'The Free tier is complimentary and does not require a payment order.'
      });
    }

    // Security: Reject client-tampered amount/currency if supplied (authoritative price is always server-side)
    const { amount: reqAmount, amountInPaise: reqPaise, currency: reqCurrency } = req.body || {};
    if (reqAmount !== undefined && Number(reqAmount) !== plan.price) {
      return res.status(400).json({
        success: false,
        code: 'AMOUNT_MISMATCH',
        message: `Submitted amount (${reqAmount}) does not match authoritative plan price (${plan.price} INR).`
      });
    }
    if (reqPaise !== undefined && Number(reqPaise) !== plan.priceInPaise) {
      return res.status(400).json({
        success: false,
        code: 'AMOUNT_MISMATCH',
        message: 'Submitted amountInPaise does not match authoritative plan price.'
      });
    }
    if (reqCurrency !== undefined && String(reqCurrency).toUpperCase() !== 'INR') {
      return res.status(400).json({
        success: false,
        code: 'CURRENCY_MISMATCH',
        message: 'Only INR currency is supported for subscription plans.'
      });
    }

    // Create Razorpay order (Official SDK when configured, local test order otherwise)
    const receiptId = `rcpt_${req.user._id.toString().slice(-6)}_${Date.now()}`;
    const orderResult = await createOrder({
      amountInPaise: plan.priceInPaise,
      currency: 'INR',
      receipt: receiptId,
      notes: {
        userId: req.user._id.toString(),
        planId: plan.id,
        userEmail: req.user.email
      }
    });

    // Create pending Payment record in database
    const payment = await Payment.create({
      userId: req.user._id,
      plan: plan.id,
      amount: plan.price,
      amountInPaise: plan.priceInPaise,
      currency: 'INR',
      orderId: orderResult.order.id,
      status: 'PENDING',
      method: orderResult.gatewayMode === 'razorpay_sdk' ? 'razorpay' : 'razorpay_test',
      invoiceGenerated: false
    });

    const orderPayload = {
      id: orderResult.order.id,
      orderId: orderResult.order.id,
      amount: plan.price,
      amountInPaise: plan.priceInPaise,
      currency: 'INR',
      keyId: orderResult.keyId || getPublicKeyId(),
      gatewayMode: orderResult.gatewayMode,
      plan: {
        id: plan.id,
        name: plan.name,
        price: plan.price,
        monthlyLimit: plan.isUnlimited ? 'Unlimited' : plan.monthlyLimit
      }
    };

    if (shouldEmitSimulatedTestPayment()) {
      const testPaymentId = `pay_test_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      orderPayload.testPayment = {
        paymentId: testPaymentId,
        signature: generateTestSignature(orderResult.order.id, testPaymentId)
      };
    }

    return res.status(201).json({
      success: true,
      message: 'Payment order created successfully.',
      order: orderPayload
    });
  } catch (error) {
    console.error('Error creating payment order:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create payment order.'
    });
  }
};

/**
 * 2. Verify Razorpay payment signature & activate subscription
 * @route POST /api/subscriptions/payments/verify
 */
exports.verifyPayment = async (req, res) => {
  try {
    const { orderId, paymentId, signature } = req.body || {};

    if (!orderId || !paymentId || !signature) {
      return res.status(400).json({
        success: false,
        code: 'MISSING_PAYMENT_PARAMETERS',
        message: 'Order ID, payment ID, and signature are required to verify payment.'
      });
    }

    // Locate the payment record
    const payment = await Payment.findOne({ orderId });
    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Payment order not found in database.'
      });
    }

    // Authorization check
    if (payment.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to verify this payment order.'
      });
    }

    // Idempotency / Duplicate Prevention: if already marked SUCCESS, return existing activation
    if (payment.status === 'SUCCESS') {
      const existingSubscription = await getOrCreateActiveSubscription(req.user._id);
      return res.status(200).json({
        success: true,
        isIdempotent: true,
        message: 'Payment was already verified. Subscription is active.',
        subscription: existingSubscription,
        invoiceId: payment.invoiceId || null
      });
    }

    if (payment.status === 'CANCELLED' || payment.status === 'FAILED') {
      return res.status(400).json({
        success: false,
        code: 'ORDER_NO_LONGER_VALID',
        message: `This payment order is already ${payment.status}. Please create a new order.`
      });
    }

    // Prevent reusing the same Razorpay paymentId across distinct orders
    if (Payment.findOne) {
      const replayPayment = await Payment.findOne({ paymentId, status: 'SUCCESS' });
      if (replayPayment && replayPayment.orderId !== orderId) {
        return res.status(409).json({
          success: false,
          code: 'PAYMENT_ID_ALREADY_USED',
          message: 'This payment transaction ID has already been applied to another order.'
        });
      }
    }

    // Verify cryptographic HMAC-SHA256 signature
    const isValid = verifyPaymentSignature({ orderId, paymentId, signature });

    if (!isValid) {
      // Mark as FAILED and persist failure reason
      payment.status = 'FAILED';
      payment.failureReason = 'INVALID_SIGNATURE';
      payment.paymentId = paymentId;
      payment.signature = signature;
      if (typeof payment.save === 'function') {
        await payment.save();
      } else if (Payment.findByIdAndUpdate) {
        await Payment.findByIdAndUpdate(payment._id, {
          status: 'FAILED',
          failureReason: 'INVALID_SIGNATURE',
          paymentId,
          signature
        });
      }

      return res.status(400).json({
        success: false,
        code: 'INVALID_PAYMENT_SIGNATURE',
        message: 'Payment verification failed: cryptographic signature mismatch.'
      });
    }

    // When Razorpay SDK client is active, confirm authoritative order, amount, currency & status with Razorpay API
    if (isLiveGatewayConfigured()) {
      const rzpPayment = await fetchPayment(paymentId);
      if (!rzpPayment) {
        return res.status(502).json({
          success: false,
          code: 'RAZORPAY_VERIFICATION_UNAVAILABLE',
          message: 'Could not verify payment status with Razorpay gateway.'
        });
      }
      if (
        rzpPayment.order_id !== payment.orderId ||
        Number(rzpPayment.amount) !== Number(payment.amountInPaise) ||
        String(rzpPayment.currency || '').toUpperCase() !== String(payment.currency || 'INR').toUpperCase()
      ) {
        return res.status(400).json({
          success: false,
          code: 'PAYMENT_AMOUNT_OR_ORDER_MISMATCH',
          message: 'Payment amount, currency, or order ID did not match expected server values.'
        });
      }
      if (!['captured', 'authorized'].includes(String(rzpPayment.status).toLowerCase())) {
        return res.status(400).json({
          success: false,
          code: 'PAYMENT_NOT_CAPTURED',
          message: `Payment status '${rzpPayment.status}' cannot activate a subscription.`
        });
      }
      if (rzpPayment.method) {
        payment.method = `razorpay_${rzpPayment.method}`;
      }
    }

    // Valid payment: Update Payment status to SUCCESS
    const paymentTime = new Date();
    payment.status = 'SUCCESS';
    payment.paymentId = paymentId;
    payment.signature = signature;
    payment.paymentTime = paymentTime;

    const plan = getPlanById(payment.plan);
    const now = new Date();
    const currentISTMonth = getISTCurrentMonthString();

    // Activate / Upgrade / Renew user subscription
    let subscription = await Subscription.findOne({ userId: req.user._id });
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
        userId: req.user._id,
        plan: payment.plan,
        status: 'ACTIVE',
        currentPeriodStart: now,
        currentPeriodEnd,
        monthlyApplicationsUsed: 0,
        lastQuotaResetMonth: currentISTMonth,
        lastPaymentId: payment._id
      });
    } else {
      subscription.plan = payment.plan;
      subscription.status = 'ACTIVE';
      if (!isSamePlanRenewal) {
        subscription.currentPeriodStart = now;
      }
      subscription.currentPeriodEnd = currentPeriodEnd;
      subscription.lastPaymentId = payment._id;
      if (typeof subscription.save === 'function') {
        await subscription.save();
      } else if (Subscription.findByIdAndUpdate) {
        await Subscription.findByIdAndUpdate(subscription._id, {
          plan: payment.plan,
          status: 'ACTIVE',
          currentPeriodStart: subscription.currentPeriodStart,
          currentPeriodEnd,
          lastPaymentId: payment._id
        });
      }
    }

    // Generate and dispatch invoice
    const { invoice } = await generateAndSendInvoice(payment, req.user, plan);

    payment.invoiceId = invoice.invoiceId;
    payment.invoiceGenerated = true;
    payment.invoiceDetails = invoice;

    if (typeof payment.save === 'function') {
      await payment.save();
    } else if (Payment.findByIdAndUpdate) {
      await Payment.findByIdAndUpdate(payment._id, {
        status: 'SUCCESS',
        paymentId,
        signature,
        paymentTime,
        invoiceId: invoice.invoiceId,
        invoiceGenerated: true,
        invoiceDetails: invoice
      });
    }

    return res.status(200).json({
      success: true,
      message: `Payment successful! Upgraded to ${plan.name} plan.`,
      payment: {
        orderId: payment.orderId,
        paymentId: payment.paymentId,
        amount: payment.amount,
        status: payment.status,
        invoiceId: invoice.invoiceId
      },
      subscription: {
        plan: plan.id,
        planName: plan.name,
        monthlyLimit: plan.isUnlimited ? 'Unlimited' : plan.monthlyLimit,
        currentPeriodEnd: subscription.currentPeriodEnd
      },
      invoice
    });
  } catch (error) {
    console.error('Error verifying payment:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to verify payment.'
    });
  }
};

/**
 * 3. Handle payment cancellation or gateway failure
 * @route POST /api/subscriptions/payments/failure
 * @route POST /api/subscriptions/payments/fail
 */
exports.handlePaymentFailure = async (req, res) => {
  try {
    const { orderId, razorpay_order_id, failureReason, error_description, error_code, status } = req.body || {};
    const targetOrderId = orderId || razorpay_order_id;

    if (!targetOrderId) {
      return res.status(400).json({
        success: false,
        message: 'Order ID is required to record payment failure.'
      });
    }

    const payment = await Payment.findOne({ orderId: targetOrderId });
    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Payment order not found.'
      });
    }

    if (payment.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to modify this payment order.'
      });
    }

    if (payment.status === 'SUCCESS') {
      return res.status(400).json({
        success: false,
        message: 'Cannot mark a completed payment as failed or cancelled.'
      });
    }

    payment.status = status === 'CANCELLED' ? 'CANCELLED' : 'FAILED';
    payment.failureReason = failureReason || error_description || error_code || 'Payment failed or cancelled by user';

    if (typeof payment.save === 'function') {
      await payment.save();
    } else if (Payment.findByIdAndUpdate) {
      await Payment.findByIdAndUpdate(payment._id, {
        status: payment.status,
        failureReason: payment.failureReason
      });
    }

    return res.status(200).json({
      success: true,
      message: `Payment status updated to ${payment.status}.`,
      payment: {
        orderId: payment.orderId,
        status: payment.status,
        failureReason: payment.failureReason
      }
    });
  } catch (error) {
    console.error('Error handling payment failure:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to record payment failure.'
    });
  }
};

/**
 * 4. Get invoice details by invoice ID
 * @route GET /api/subscriptions/payments/invoice/:invoiceId
 */
exports.getInvoice = async (req, res) => {
  try {
    const { invoiceId } = req.params;

    const payment = await Payment.findOne({ invoiceId });
    if (!payment || !payment.invoiceDetails) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found.'
      });
    }

    // Verify ownership
    if (payment.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to view this invoice.'
      });
    }

    return res.status(200).json({
      success: true,
      invoice: payment.invoiceDetails
    });
  } catch (error) {
    console.error('Error fetching invoice:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve invoice.'
    });
  }
};

/**
 * 5. Download subscription invoice as PDF
 * @route GET /api/subscriptions/payments/invoice/:invoiceId/download
 */
exports.downloadInvoicePDF = async (req, res) => {
  try {
    const { invoiceId } = req.params;
    const payment = await Payment.findOne({ invoiceId });

    if (!payment || !payment.invoiceDetails) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found.'
      });
    }

    if (payment.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to download this invoice.'
      });
    }

    const pdfBuffer = buildInvoicePDFBuffer(payment.invoiceDetails);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="UPVANTA-Invoice-${invoiceId}.pdf"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.status(200).send(pdfBuffer);
  } catch (error) {
    console.error('Error downloading invoice PDF:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to download invoice PDF.'
    });
  }
};
