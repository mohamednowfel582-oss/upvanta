/**
 * VYLO Module 3: Subscription Application Quota Middleware
 * Enforces monthly application limits strictly according to calendar month in IST.
 */

const Subscription = require('../models/Subscription');
const { getPlanById } = require('../config/subscriptionPlans');
const { getISTCurrentMonthString, getISTNextMonthResetDate } = require('../utils/timeWindow');

/**
 * Retrieve or initialize a user's active subscription with calendar month reset
 * @param {string|ObjectId} userId
 * @returns {Promise<object>} Active Subscription document
 */
async function getOrCreateActiveSubscription(userId) {
  let subscription = await Subscription.findOne({ userId });

  const currentISTMonth = getISTCurrentMonthString();
  const now = new Date();
  const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  if (!subscription) {
    subscription = await Subscription.create({
      userId,
      plan: 'FREE',
      status: 'ACTIVE',
      currentPeriodStart: now,
      currentPeriodEnd: nextMonth,
      monthlyApplicationsUsed: 0,
      lastQuotaResetMonth: currentISTMonth,
      autoRenew: false
    });
  } else {
    // Enforce expiration for paid subscriptions past currentPeriodEnd
    if (
      subscription.plan !== 'FREE' &&
      subscription.status === 'ACTIVE' &&
      subscription.currentPeriodEnd &&
      new Date(subscription.currentPeriodEnd) < now
    ) {
      subscription.status = 'EXPIRED';
      if (typeof subscription.save === 'function') {
        await subscription.save();
      } else if (Subscription.findByIdAndUpdate) {
        await Subscription.findByIdAndUpdate(subscription._id, { status: 'EXPIRED' });
      }
    }

    // Calendar month reset in IST
    if (subscription.lastQuotaResetMonth !== currentISTMonth) {
      subscription.monthlyApplicationsUsed = 0;
      subscription.lastQuotaResetMonth = currentISTMonth;
      if (typeof subscription.save === 'function') {
        await subscription.save();
      } else if (Subscription.findByIdAndUpdate) {
        await Subscription.findByIdAndUpdate(subscription._id, {
          monthlyApplicationsUsed: 0,
          lastQuotaResetMonth: currentISTMonth
        });
      }
    }
  }

  return subscription;
}

/**
 * Resolve effective plan: cancelled or expired paid plans fall back to FREE quota
 */
function resolveEffectivePlan(subscription) {
  if (
    subscription &&
    subscription.plan !== 'FREE' &&
    subscription.status !== 'ACTIVE'
  ) {
    return getPlanById('FREE');
  }
  return getPlanById(subscription?.plan) || getPlanById('FREE');
}

/**
 * Middleware: Enforce Monthly Application Quota
 */
const enforceApplicationQuota = async (req, res, next) => {
  try {
    if (!req.user || !req.user._id) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required to submit applications.'
      });
    }

    const subscription = await getOrCreateActiveSubscription(req.user._id);
    const plan = resolveEffectivePlan(subscription);

    const isUnlimited = plan.monthlyLimit === Infinity || plan.isUnlimited === true;
    const used = subscription.monthlyApplicationsUsed || 0;
    const remaining = isUnlimited ? 'Unlimited' : Math.max(0, plan.monthlyLimit - used);

    if (!isUnlimited && used >= plan.monthlyLimit) {
      return res.status(429).json({
        success: false,
        code: 'APPLICATION_QUOTA_EXHAUSTED',
        message: `Monthly application limit of ${plan.monthlyLimit} reached for the ${plan.name} plan. Please upgrade to Bronze, Silver, or Gold to submit more applications.`,
        quota: {
          plan: plan.id,
          planName: plan.name,
          monthlyLimit: plan.monthlyLimit,
          used,
          remaining: 0,
          resetsAt: getISTNextMonthResetDate()
        }
      });
    }

    req.subscription = subscription;
    req.plan = plan;
    req.quota = {
      plan: plan.id,
      planName: plan.name,
      monthlyLimit: plan.monthlyLimit,
      isUnlimited,
      used,
      remaining,
      resetsAt: getISTNextMonthResetDate()
    };

    next();
  } catch (error) {
    console.error('Error enforcing application quota:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to verify subscription application quota.'
    });
  }
};

module.exports = {
  getOrCreateActiveSubscription,
  resolveEffectivePlan,
  enforceApplicationQuota
};
