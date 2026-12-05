import React, { useState } from 'react';
import {
  Check,
  Crown,
  Sparkles,
  Zap,
  Shield,
  HelpCircle,
  AlertTriangle,
  RefreshCw,
  Lock
} from 'lucide-react';
import { subscriptionAPI } from '../../services/api';
import { useLanguage } from '../../context/LanguageContext';
import PaymentWindowBanner from './PaymentWindowBanner';

export const SubscriptionPlans = ({
  plans = [],
  currentPlan = 'FREE',
  onInitiateUpgrade,
  onDowngradePlan,
  isPaymentWindowOpen = true
}) => {
  const { t } = useLanguage();
  const [selectedPlanId, setSelectedPlanId] = useState(null);
  const [creatingOrderFor, setCreatingOrderFor] = useState(null);
  const [orderError, setOrderError] = useState(null);
  const PLAN_RANK = { FREE: 0, BRONZE: 1, SILVER: 2, GOLD: 3 };

  const fallbackPlans = [
    {
      id: 'FREE',
      name: 'Free',
      price: 0,
      monthlyLimit: 1,
      isUnlimited: false,
      features: [
        '1 Application per month',
        'Standard review queue',
        'Community support',
        'Access to standard grant forms'
      ]
    },
    {
      id: 'BRONZE',
      name: 'Bronze',
      price: 100,
      monthlyLimit: 3,
      isUnlimited: false,
      features: [
        '3 Applications per month',
        'Priority review queue',
        'Email notification updates',
        'Partner program eligibility'
      ]
    },
    {
      id: 'SILVER',
      name: 'Silver',
      price: 300,
      monthlyLimit: 5,
      isUnlimited: false,
      badge: 'MOST POPULAR',
      features: [
        '5 Applications per month',
        'Expedited 48-hour review',
        'Direct creator team feedback',
        'Verification badge eligibility',
        'Priority partner consideration'
      ]
    },
    {
      id: 'GOLD',
      name: 'Gold',
      price: 1000,
      monthlyLimit: null,
      isUnlimited: true,
      badge: 'POWER CREATOR',
      features: [
        'Unlimited Monthly Applications',
        'VIP instant review queue',
        'Dedicated partner manager',
        'Guaranteed fast-track evaluation',
        'All future creator program perks'
      ]
    }
  ];

  const displayPlans = plans && plans.length > 0 ? plans : fallbackPlans;

  const handleUpgradeClick = async (plan) => {
    if (plan.price === 0) return; // Free cannot be purchased; use downgrade button

    try {
      setCreatingOrderFor(plan.id);
      setOrderError(null);

      // Create Razorpay payment order through backend
      const res = await subscriptionAPI.createPaymentOrder(plan.id);

      if (res && res.success && res.order) {
        onInitiateUpgrade(res.order);
      } else {
        throw new Error(res.message || 'Failed to initialize payment order.');
      }
    } catch (err) {
      console.error('Order creation error:', err);
      setOrderError(err.message || 'Order creation failed. Check payment window restriction.');
    } finally {
      setCreatingOrderFor(null);
    }
  };

  return (
    <div className="subscription-plans-container">
      {/* Time Window Notice */}
      <PaymentWindowBanner />

      {/* Plan Section Header */}
      <div className="plans-header">
        <h2 className="plans-title">{t('subscriptions.choosePlanTitle')}</h2>
        <p className="plans-subtitle">
          {t('subscriptions.choosePlanSub')}
        </p>
      </div>

      {orderError && (
        <div className="plans-error-banner">
          <AlertTriangle size={18} color="#ef4444" />
          <span>{orderError}</span>
        </div>
      )}

      {/* 4-Tier Plan Grid */}
      <div className="plans-cards-grid">
        {displayPlans.map((plan) => {
          const isCurrent = plan.id === currentPlan;
          const isFree = plan.price === 0;
          const isProcessing = creatingOrderFor === plan.id;
          const isGold = plan.id === 'GOLD';
          const isSilver = plan.id === 'SILVER';

          return (
            <div
              key={plan.id}
              className={`plan-card ${isCurrent ? 'current-plan-card' : ''} ${
                isGold ? 'plan-card-gold' : isSilver ? 'plan-card-silver' : ''
              }`}
            >
              {/* Badge */}
              {plan.badge && (
                <div className={`plan-ribbon ${isGold ? 'ribbon-gold' : 'ribbon-silver'}`}>
                  {plan.badge}
                </div>
              )}

              {isCurrent && (
                <div className="plan-ribbon ribbon-current">
                  ACTIVE PLAN
                </div>
              )}

              <div className="plan-card-header">
                <div className="plan-icon-name">
                  {isGold ? (
                    <Crown size={22} color="#fbbf24" />
                  ) : isSilver ? (
                    <Sparkles size={22} color="#38bdf8" />
                  ) : plan.id === 'BRONZE' ? (
                    <Zap size={22} color="#f97316" />
                  ) : (
                    <Shield size={22} color="#94a3b8" />
                  )}
                  <h3 className="plan-card-name">{plan.name}</h3>
                </div>

                <div className="plan-price-row">
                  <span className="plan-currency">₹</span>
                  <span className="plan-price-num">{plan.price}</span>
                  <span className="plan-price-period">/ month</span>
                </div>

                <div className="plan-limit-pill">
                  {plan.isUnlimited || plan.monthlyLimit === Infinity || !plan.monthlyLimit ? (
                    <strong>Unlimited Applications</strong>
                  ) : (
                    <strong>{plan.monthlyLimit} Applications / month</strong>
                  )}
                </div>
              </div>

              <div className="plan-card-divider" />

              {/* Feature Checklist */}
              <ul className="plan-features-list">
                {(plan.features || []).map((feat, idx) => (
                  <li key={idx} className="plan-feature-item">
                    <Check size={16} className="feature-check-icon" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              {/* Action Button */}
              <div className="plan-card-footer">
                {isCurrent ? (
                  isFree ? (
                    <button disabled className="btn-plan btn-current">
                      {t('subscriptions.currentPlanBtn')}
                    </button>
                  ) : (
                    <button
                      onClick={() => handleUpgradeClick(plan)}
                      disabled={isProcessing}
                      className="btn-plan btn-plan-primary"
                    >
                      {isProcessing ? 'Renewing...' : `Renew ${plan.name} (₹${plan.price})`}
                    </button>
                  )
                ) : isFree ? (
                  (PLAN_RANK[currentPlan] || 0) > 0 && onDowngradePlan ? (
                    <button
                      onClick={() => onDowngradePlan('FREE')}
                      disabled={isProcessing}
                      className="btn-plan btn-outline"
                      style={{ justifyContent: 'center' }}
                    >
                      Downgrade to Free
                    </button>
                  ) : (
                    <button disabled className="btn-plan btn-disabled">
                      {t('subscriptions.freeTierBtn')}
                    </button>
                  )
                ) : (PLAN_RANK[plan.id] || 0) < (PLAN_RANK[currentPlan] || 0) && onDowngradePlan ? (
                  <button
                    onClick={() => onDowngradePlan(plan.id)}
                    disabled={isProcessing}
                    className="btn-plan btn-outline"
                    style={{ justifyContent: 'center' }}
                  >
                    Downgrade to {plan.name}
                  </button>
                ) : (
                  <button
                    onClick={() => handleUpgradeClick(plan)}
                    disabled={isProcessing}
                    className={`btn-plan ${
                      isGold
                        ? 'btn-plan-gold'
                        : isSilver
                        ? 'btn-plan-silver'
                        : 'btn-plan-primary'
                    }`}
                  >
                    {isProcessing ? (
                      <>
                        <RefreshCw size={15} className="spinning" />
                        <span>Generating Order...</span>
                      </>
                    ) : (
                      <span>{t('subscriptions.upgradeToPlanBtn', { plan: plan.name })} (₹{plan.price})</span>
                    )}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Feature Comparison Table */}
      <div className="plan-comparison-section">
        <h3 className="comparison-title">Detailed Plan Comparison</h3>
        <div className="table-responsive">
          <table className="comparison-table">
            <thead>
              <tr>
                <th style={{ width: '40%' }}>Feature / Capability</th>
                <th className="text-center">Free (₹0)</th>
                <th className="text-center">Bronze (₹100)</th>
                <th className="text-center">Silver (₹300)</th>
                <th className="text-center">Gold (₹1000)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Monthly Application Limit</td>
                <td className="text-center">1 / month</td>
                <td className="text-center font-bold">3 / month</td>
                <td className="text-center font-bold">5 / month</td>
                <td className="text-center font-bold text-gold">Unlimited</td>
              </tr>
              <tr>
                <td>Evaluation Queue Priority</td>
                <td className="text-center">Standard</td>
                <td className="text-center">Priority</td>
                <td className="text-center">Expedited (48 hrs)</td>
                <td className="text-center text-gold">VIP Instant</td>
              </tr>
              <tr>
                <td>Creator Grant Eligibility</td>
                <td className="text-center">Basic</td>
                <td className="text-center">Standard</td>
                <td className="text-center">Priority</td>
                <td className="text-center text-gold">Fast-Track Guaranteed</td>
              </tr>
              <tr>
                <td>Platform Verification Request</td>
                <td className="text-center">—</td>
                <td className="text-center">—</td>
                <td className="text-center"><Check size={16} color="#2ba640" /></td>
                <td className="text-center"><Check size={16} color="#2ba640" /></td>
              </tr>
              <tr>
                <td>Dedicated Account Manager</td>
                <td className="text-center">—</td>
                <td className="text-center">—</td>
                <td className="text-center">—</td>
                <td className="text-center"><Check size={16} color="#2ba640" /></td>
              </tr>
              <tr>
                <td>GST Compliant Invoice</td>
                <td className="text-center">—</td>
                <td className="text-center"><Check size={16} color="#2ba640" /></td>
                <td className="text-center"><Check size={16} color="#2ba640" /></td>
                <td className="text-center"><Check size={16} color="#2ba640" /></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default SubscriptionPlans;
