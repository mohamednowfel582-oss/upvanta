/**
 * VYLO Module 3: Subscription Controller
 * Manages plan lookups, user subscription state, quotas, and application submissions.
 */

const Subscription = require('../models/Subscription');
const Payment = require('../models/Payment');
const Application = require('../models/Application');
const { getAllPlans, getPlanById } = require('../config/subscriptionPlans');
const { getOrCreateActiveSubscription, resolveEffectivePlan } = require('../middleware/quotaMiddleware');
const { getISTCurrentMonthString, getISTNextMonthResetDate } = require('../utils/timeWindow');

const PLAN_RANK = { FREE: 0, BRONZE: 1, SILVER: 2, GOLD: 3 };
const ALLOWED_APPLICATION_TYPES = ['CREATOR_VERIFICATION', 'PARTNER_PROGRAM', 'EVENT_GRANT', 'JOB_APPLICATION', 'GENERAL'];

/**
 * 1. Get all subscription plans
 * @route GET /api/subscriptions/plans
 */
exports.getPlans = async (req, res) => {
  try {
    const plans = getAllPlans();
    return res.status(200).json({
      success: true,
      count: plans.length,
      plans
    });
  } catch (error) {
    console.error('Error fetching plans:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve subscription plans.'
    });
  }
};

/**
 * 2. Get current user's subscription and quota
 * @route GET /api/subscriptions/my
 */
exports.getCurrentSubscription = async (req, res) => {
  try {
    const subscription = await getOrCreateActiveSubscription(req.user._id);
    const plan = resolveEffectivePlan(subscription);

    const isUnlimited = plan.monthlyLimit === Infinity || plan.isUnlimited === true;
    const used = subscription.monthlyApplicationsUsed || 0;
    const remaining = isUnlimited ? 'Unlimited' : Math.max(0, plan.monthlyLimit - used);

    // Fetch recent successful payment / invoice
    let lastPayment = null;
    if (Payment.findOne) {
      lastPayment = await Payment.findOne({
        userId: req.user._id,
        status: 'SUCCESS'
      }).sort({ createdAt: -1 });
    }

    return res.status(200).json({
      success: true,
      subscription: {
        id: subscription._id,
        plan: plan.id,
        subscribedPlan: subscription.plan,
        planName: plan.name,
        price: plan.price,
        status: subscription.status,
        autoRenew: Boolean(subscription.autoRenew),
        currentPeriodStart: subscription.currentPeriodStart,
        currentPeriodEnd: subscription.currentPeriodEnd,
        monthlyApplicationsUsed: used,
        monthlyLimit: plan.monthlyLimit,
        isUnlimited,
        remainingApplications: remaining,
        canApply: isUnlimited || used < plan.monthlyLimit,
        resetsAt: getISTNextMonthResetDate(),
        lastPayment: lastPayment
          ? {
              orderId: lastPayment.orderId,
              paymentId: lastPayment.paymentId,
              amount: lastPayment.amount,
              paidAt: lastPayment.paymentTime || lastPayment.createdAt,
              invoiceId: lastPayment.invoiceId
            }
          : null
      }
    });
  } catch (error) {
    console.error('Error fetching current subscription:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve subscription details.'
    });
  }
};

/**
 * 3. Get monthly application quota status
 * @route GET /api/subscriptions/quota
 */
exports.getQuotaStatus = async (req, res) => {
  try {
    const subscription = await getOrCreateActiveSubscription(req.user._id);
    const plan = resolveEffectivePlan(subscription);

    const isUnlimited = plan.monthlyLimit === Infinity || plan.isUnlimited === true;
    const used = subscription.monthlyApplicationsUsed || 0;
    const remaining = isUnlimited ? 'Unlimited' : Math.max(0, plan.monthlyLimit - used);

    return res.status(200).json({
      success: true,
      quota: {
        plan: plan.id,
        planName: plan.name,
        monthlyLimit: plan.isUnlimited ? 'Unlimited' : plan.monthlyLimit,
        used,
        remaining,
        isUnlimited,
        canApply: isUnlimited || used < plan.monthlyLimit,
        resetsAt: getISTNextMonthResetDate()
      }
    });
  } catch (error) {
    console.error('Error fetching quota status:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve quota status.'
    });
  }
};

/**
 * 4. Get subscription and payment history
 * @route GET /api/subscriptions/history
 */
exports.getSubscriptionHistory = async (req, res) => {
  try {
    let payments = [];
    if (Payment.find) {
      const q = Payment.find({ userId: req.user._id });
      if (q.sort) q.sort({ createdAt: -1 });
      payments = await q;
    }

    const history = payments.map((p) => ({
      id: p._id,
      plan: p.plan,
      amount: p.amount,
      currency: p.currency,
      orderId: p.orderId,
      paymentId: p.paymentId || null,
      status: p.status,
      method: p.method,
      invoiceId: p.invoiceId || null,
      invoiceGenerated: Boolean(p.invoiceGenerated),
      invoiceDetails: p.invoiceDetails || null,
      createdAt: p.createdAt,
      paidAt: p.paymentTime || p.createdAt
    }));

    return res.status(200).json({
      success: true,
      count: history.length,
      history
    });
  } catch (error) {
    console.error('Error fetching subscription history:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve subscription history.'
    });
  }
};

/**
 * 5. Submit an application against monthly quota
 * @route POST /api/subscriptions/applications
 */
exports.submitApplication = async (req, res) => {
  try {
    const { title, type, content, metadata } = req.body || {};

    if (!title || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Application title is required.'
      });
    }

    const requestedType = type ? String(type).toUpperCase() : 'GENERAL';
    if (!ALLOWED_APPLICATION_TYPES.includes(requestedType)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid application type specified.'
      });
    }

    const currentISTMonth = getISTCurrentMonthString();
    const subscription = req.subscription || (await getOrCreateActiveSubscription(req.user._id));
    const plan = req.plan || resolveEffectivePlan(subscription);

    // Create the Application record
    const application = await Application.create({
      userId: req.user._id,
      subscriptionId: subscription._id,
      planAtSubmission: plan.id,
      title: title.trim(),
      type: requestedType,
      content: content ? content.trim() : '',
      metadata: metadata || {},
      calendarMonth: currentISTMonth,
      status: 'SUBMITTED',
      submittedAt: new Date()
    });

    // Increment monthly applications used and persist immediately
    subscription.monthlyApplicationsUsed = (subscription.monthlyApplicationsUsed || 0) + 1;
    if (typeof subscription.save === 'function') {
      await subscription.save();
    } else if (Subscription.findByIdAndUpdate) {
      await Subscription.findByIdAndUpdate(subscription._id, {
        monthlyApplicationsUsed: subscription.monthlyApplicationsUsed
      });
    }

    const isUnlimited = plan.monthlyLimit === Infinity || plan.isUnlimited === true;
    const remaining = isUnlimited ? 'Unlimited' : Math.max(0, plan.monthlyLimit - subscription.monthlyApplicationsUsed);

    return res.status(201).json({
      success: true,
      message: 'Application submitted successfully against your monthly quota.',
      application,
      quota: {
        plan: plan.id,
        planName: plan.name,
        monthlyLimit: plan.isUnlimited ? 'Unlimited' : plan.monthlyLimit,
        used: subscription.monthlyApplicationsUsed,
        remaining,
        resetsAt: getISTNextMonthResetDate()
      }
    });
  } catch (error) {
    console.error('Error submitting application:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to submit application.'
    });
  }
};

/**
 * 6. Get user's submitted applications
 * @route GET /api/subscriptions/applications
 */
exports.getMyApplications = async (req, res) => {
  try {
    let applications = [];
    if (Application.find) {
      const q = Application.find({ userId: req.user._id });
      if (q.sort) q.sort({ submittedAt: -1 });
      applications = await q;
    }
    return res.status(200).json({
      success: true,
      count: applications.length,
      applications
    });
  } catch (error) {
    console.error('Error fetching applications:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve applications.'
    });
  }
};

/**
 * 7. Get current payment window status (5:00 AM - 11:45 AM IST)
 * @route GET /api/subscriptions/payment-window
 */
exports.getPaymentWindowStatus = (req, res) => {
  try {
    const { checkPaymentWindow, getISTDateTime } = require('../utils/timeWindow');
    const now = new Date();
    const windowCheck = checkPaymentWindow(now);
    const ist = getISTDateTime(now);
    return res.status(200).json({
      success: true,
      allowed: windowCheck.isAllowed,
      isAllowed: windowCheck.isAllowed,
      currentIST: windowCheck.currentISTTime,
      hours: ist.hour,
      minutes: ist.minute,
      windowStart: '05:00 AM IST',
      windowEnd: '11:45 AM IST',
      timezone: 'Asia/Kolkata',
      message: windowCheck.message
    });
  } catch (error) {
    console.error('Error checking payment window:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to check payment window status.'
    });
  }
};

/**
 * 8. Cancel active paid subscription
 * @route POST /api/subscriptions/cancel
 */
exports.cancelSubscription = async (req, res) => {
  try {
    const subscription = await getOrCreateActiveSubscription(req.user._id);
    if (subscription.plan === 'FREE') {
      return res.status(400).json({
        success: false,
        message: 'The Free plan cannot be cancelled.'
      });
    }
    if (subscription.status === 'CANCELLED') {
      return res.status(400).json({
        success: false,
        message: 'Subscription is already cancelled.'
      });
    }

    subscription.status = 'CANCELLED';
    subscription.autoRenew = false;
    if (typeof subscription.save === 'function') {
      await subscription.save();
    } else if (Subscription.findByIdAndUpdate) {
      await Subscription.findByIdAndUpdate(subscription._id, {
        status: 'CANCELLED',
        autoRenew: false
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Subscription cancelled. Your quota now defaults to the Free tier.',
      subscription: {
        id: subscription._id,
        plan: 'FREE',
        subscribedPlan: subscription.plan,
        status: subscription.status,
        autoRenew: false
      }
    });
  } catch (error) {
    console.error('Error cancelling subscription:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to cancel subscription.'
    });
  }
};

/**
 * 9. Downgrade subscription to a lower tier (including complimentary FREE tier)
 * @route POST /api/subscriptions/downgrade
 */
exports.downgradeSubscription = async (req, res) => {
  try {
    const { targetPlan } = req.body || {};
    const normalizedTarget = targetPlan ? String(targetPlan).trim().toUpperCase() : '';
    const nextPlan = getPlanById(normalizedTarget);

    if (!nextPlan) {
      return res.status(400).json({
        success: false,
        message: 'Valid targetPlan (FREE, BRONZE, SILVER) is required.'
      });
    }

    const subscription = await getOrCreateActiveSubscription(req.user._id);
    const currentEffective = resolveEffectivePlan(subscription);

    if ((PLAN_RANK[nextPlan.id] ?? 0) >= (PLAN_RANK[currentEffective.id] ?? 0)) {
      return res.status(400).json({
        success: false,
        message: `Target plan ${nextPlan.name} is not lower than your current ${currentEffective.name} plan.`
      });
    }

    subscription.plan = nextPlan.id;
    subscription.status = 'ACTIVE';
    subscription.autoRenew = nextPlan.id === 'FREE' ? false : Boolean(subscription.autoRenew);

    if (typeof subscription.save === 'function') {
      await subscription.save();
    } else if (Subscription.findByIdAndUpdate) {
      await Subscription.findByIdAndUpdate(subscription._id, {
        plan: subscription.plan,
        status: 'ACTIVE',
        autoRenew: subscription.autoRenew
      });
    }

    const used = subscription.monthlyApplicationsUsed || 0;
    const isUnlimited = nextPlan.monthlyLimit === Infinity || nextPlan.isUnlimited === true;
    return res.status(200).json({
      success: true,
      message: `Subscription downgraded to ${nextPlan.name}.`,
      subscription: {
        id: subscription._id,
        plan: nextPlan.id,
        planName: nextPlan.name,
        price: nextPlan.price,
        status: subscription.status,
        autoRenew: subscription.autoRenew,
        monthlyLimit: isUnlimited ? 'Unlimited' : nextPlan.monthlyLimit,
        monthlyApplicationsUsed: used,
        remainingApplications: isUnlimited ? 'Unlimited' : Math.max(0, nextPlan.monthlyLimit - used)
      }
    });
  } catch (error) {
    console.error('Error downgrading subscription:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to downgrade subscription.'
    });
  }
};

/**
 * 10. Toggle subscription auto-renew setting
 * @route PATCH /api/subscriptions/auto-renew
 */
exports.toggleAutoRenew = async (req, res) => {
  try {
    const { autoRenew } = req.body || {};
    const subscription = await getOrCreateActiveSubscription(req.user._id);
    const nextValue = typeof autoRenew === 'boolean' ? autoRenew : !subscription.autoRenew;

    subscription.autoRenew = nextValue;
    if (typeof subscription.save === 'function') {
      await subscription.save();
    } else if (Subscription.findByIdAndUpdate) {
      await Subscription.findByIdAndUpdate(subscription._id, { autoRenew: nextValue });
    }

    return res.status(200).json({
      success: true,
      message: `Auto-renewal ${nextValue ? 'enabled' : 'disabled'}.`,
      autoRenew: nextValue
    });
  } catch (error) {
    console.error('Error updating auto-renew:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update auto-renew preference.'
    });
  }
};
