/**
 * VYLO Module 3: Subscription Plans Configuration
 * Canonical definition for all subscription tiers, monthly quotas, and pricing.
 */

const SUBSCRIPTION_PLANS = {
  FREE: {
    id: 'FREE',
    name: 'Free',
    price: 0,
    priceInPaise: 0,
    currency: 'INR',
    monthlyLimit: 1,
    isUnlimited: false,
    description: 'Free tier for all community members to get started.',
    features: [
      '1 application per month',
      'Standard application review',
      'Community discussion access'
    ]
  },
  BRONZE: {
    id: 'BRONZE',
    name: 'Bronze',
    price: 100,
    priceInPaise: 10000,
    currency: 'INR',
    monthlyLimit: 3,
    isUnlimited: false,
    description: 'Bronze tier for active creators submitting monthly applications.',
    features: [
      '3 applications per month',
      'Priority application review',
      'Email support assistance',
      'Verified applicant badge'
    ]
  },
  SILVER: {
    id: 'SILVER',
    name: 'Silver',
    price: 300,
    priceInPaise: 30000,
    currency: 'INR',
    monthlyLimit: 5,
    isUnlimited: false,
    description: 'Silver tier for growing creators and frequent applicants.',
    features: [
      '5 applications per month',
      'Fast-track application review',
      'Priority email and ticket support',
      'Detailed application status analytics'
    ]
  },
  GOLD: {
    id: 'GOLD',
    name: 'Gold',
    price: 1000,
    priceInPaise: 100000,
    currency: 'INR',
    monthlyLimit: Infinity,
    isUnlimited: true,
    description: 'Gold tier for professional power applicants and verified partners.',
    features: [
      'Unlimited applications',
      'VIP fast-track application review within 24 hours',
      '24/7 dedicated account manager',
      'Exclusive creator grant access'
    ]
  }
};

/**
 * Get plan configuration by plan ID (case-insensitive)
 * @param {string} planId - e.g. 'FREE', 'BRONZE', 'SILVER', 'GOLD'
 */
function getPlanById(planId) {
  if (!planId || typeof planId !== 'string') return null;
  const key = planId.trim().toUpperCase();
  return SUBSCRIPTION_PLANS[key] || null;
}

/**
 * Check if a plan ID is valid
 */
function isValidPlan(planId) {
  return Boolean(getPlanById(planId));
}

/**
 * Check if a plan requires payment
 */
function isPaidPlan(planId) {
  const plan = getPlanById(planId);
  return Boolean(plan && plan.price > 0);
}

/**
 * Return all plans formatted for client consumption
 */
function getAllPlans() {
  return Object.values(SUBSCRIPTION_PLANS).map((p) => ({
    ...p,
    monthlyLimitDisplay: p.isUnlimited ? 'Unlimited' : `${p.monthlyLimit} per month`,
    priceDisplay: p.price === 0 ? 'Free' : `₹${p.price}`
  }));
}

module.exports = {
  SUBSCRIPTION_PLANS,
  getPlanById,
  isValidPlan,
  isPaidPlan,
  getAllPlans
};
