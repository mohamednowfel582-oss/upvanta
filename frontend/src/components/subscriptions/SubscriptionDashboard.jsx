import React from 'react';
import {
  Crown,
  FileCheck2,
  Calendar,
  Sparkles,
  ArrowUpRight,
  Clock,
  CheckCircle,
  AlertTriangle,
  History,
  Send
} from 'lucide-react';

import { useLanguage } from '../../context/LanguageContext';

export const SubscriptionDashboard = ({
  subscription,
  quota,
  onNavigateTab,
  onOpenApply,
  onCancelSubscription,
  onToggleAutoRenew
}) => {
  const { t } = useLanguage();
  const currentPlan = subscription?.plan || quota?.plan || 'FREE';
  const planName = subscription?.planName || quota?.planName || 'Free';
  const monthlyLimit = quota?.monthlyLimit ?? subscription?.monthlyLimit ?? 1;
  const used = quota?.used ?? subscription?.monthlyApplicationsUsed ?? 0;
  const remaining = quota?.remaining ?? subscription?.remainingApplications ?? 0;
  const isUnlimited = quota?.isUnlimited || subscription?.isUnlimited || monthlyLimit === 'Unlimited';

  // Calculate percentage used for progress bar
  let percentUsed = 0;
  if (isUnlimited) {
    percentUsed = 0;
  } else if (typeof monthlyLimit === 'number' && monthlyLimit > 0) {
    percentUsed = Math.min(100, Math.round((used / monthlyLimit) * 100));
  }

  // Format next reset date in IST
  const resetDateStr = quota?.resetsAt || subscription?.resetsAt;
  const formattedResetDate = resetDateStr
    ? new Date(resetDateStr).toLocaleDateString('en-IN', {
        timeZone: 'Asia/Kolkata',
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      }) + ' at 12:00 AM IST'
    : '1st of next month (IST)';

  // Format expiry date if active period end exists
  const periodEndStr = subscription?.currentPeriodEnd;
  const formattedExpiryDate = periodEndStr
    ? new Date(periodEndStr).toLocaleDateString('en-IN', {
        timeZone: 'Asia/Kolkata',
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      })
    : null;

  const isQuotaExhausted = !isUnlimited && remaining === 0;

  return (
    <div className="subscription-dashboard-wrap">
      {/* Top Hero Banner */}
      <div className={`subscription-hero-card tier-${currentPlan.toLowerCase()}`}>
        <div className="hero-left">
          <div className="plan-pill-badge">
            <Crown size={15} />
            <span>{planName.toUpperCase()} PLAN</span>
          </div>
          <h2 className="hero-title">
            {isUnlimited
              ? t('subscriptions.unlimitedApplications')
              : t('subscriptions.appsAvailable', { remaining, limit: monthlyLimit })}
          </h2>
          <p className="hero-subtitle">
            {isQuotaExhausted ? (
              <span className="text-warning">
                Monthly application limit reached. Limit automatically resets on {formattedResetDate} or upgrade to increase quota.
              </span>
            ) : isUnlimited ? (
              'You have unrestricted access to submit creator grant, partner, and verification applications.'
            ) : (
              `You have used ${used} out of your ${monthlyLimit} monthly application quota.`
            )}
          </p>

          <div className="hero-actions">
            <button
              onClick={onOpenApply}
              disabled={isQuotaExhausted}
              className={`btn-primary ${isQuotaExhausted ? 'disabled' : ''}`}
            >
              <Send size={16} />
              <span>{t('subscriptions.submitApplication')}</span>
            </button>

            {currentPlan !== 'GOLD' && (
              <button
                onClick={() => onNavigateTab('plans')}
                className="btn-outline btn-upgrade-hero"
              >
                <Sparkles size={16} color="var(--brand-red)" />
                <span>{t('subscriptions.upgradePlan')}</span>
                <ArrowUpRight size={14} />
              </button>
            )}

            <button
              onClick={() => onNavigateTab('history')}
              className="btn-outline"
            >
              <History size={16} />
              <span>{t('subscriptions.billingHistory')}</span>
            </button>
          </div>
        </div>

        {/* Hero Progress Gauge */}
        <div className="hero-right">
          <div className="gauge-card">
            <span className="gauge-title">{t('subscriptions.monthlyConsumption')}</span>
            <div className="gauge-metric">
              <span className="gauge-number">{used}</span>
              <span className="gauge-divider">/</span>
              <span className="gauge-total">
                {isUnlimited ? '∞' : monthlyLimit}
              </span>
            </div>
            <div className="gauge-bar-track">
              <div
                className={`gauge-bar-fill ${isQuotaExhausted ? 'exhausted' : ''}`}
                style={{ width: `${isUnlimited ? 100 : percentUsed}%` }}
              />
            </div>
            <div className="gauge-footer">
              <span>{isUnlimited ? 'Unlimited Access' : `${percentUsed}% used`}</span>
              <span>{isUnlimited ? 'No Limit' : `${remaining} left`}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Metric Cards Grid */}
      <div className="dashboard-metrics-grid">
        {/* Metric 1: Current Tier */}
        <div className="metric-box">
          <div className="metric-icon-wrap icon-tier">
            <Crown size={20} />
          </div>
          <div className="metric-content">
            <span className="metric-label">{t('subscriptions.activePlanLabel')}</span>
            <div className="metric-value-row">
              <span className="metric-value">{planName}</span>
              <span className={`status-tag ${subscription?.status === 'CANCELLED' || subscription?.status === 'EXPIRED' ? 'status-neutral' : 'status-active'}`}>
                {subscription?.status || 'ACTIVE'}
              </span>
            </div>
            <span className="metric-sub">
              {currentPlan === 'FREE' ? 'Complimentary Tier' : subscription?.autoRenew ? 'Auto-renew enabled' : 'Manual renewal'}
            </span>
            {currentPlan !== 'FREE' && (onCancelSubscription || onToggleAutoRenew) && (
              <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                {onToggleAutoRenew && subscription?.status === 'ACTIVE' && (
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => onToggleAutoRenew(!subscription?.autoRenew)}
                    style={{ fontSize: '0.72rem', padding: '4px 8px' }}
                  >
                    {subscription?.autoRenew ? 'Disable Auto-Renew' : 'Enable Auto-Renew'}
                  </button>
                )}
                {onCancelSubscription && subscription?.status === 'ACTIVE' && (
                  <button
                    type="button"
                    className="btn-outline vylo-btn-danger-outline"
                    onClick={onCancelSubscription}
                    style={{ fontSize: '0.72rem', padding: '4px 8px' }}
                  >
                    Cancel Plan
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Metric 2: Applications Remaining */}
        <div className="metric-box">
          <div className={`metric-icon-wrap ${isQuotaExhausted ? 'icon-warning' : 'icon-quota'}`}>
            <FileCheck2 size={20} />
          </div>
          <div className="metric-content">
            <span className="metric-label">{t('subscriptions.remainingMonthLabel')}</span>
            <div className="metric-value-row">
              <span className={`metric-value ${isQuotaExhausted ? 'text-exhausted' : ''}`}>
                {isUnlimited ? 'Unlimited' : remaining}
              </span>
            </div>
            <span className="metric-sub">
              {isQuotaExhausted
                ? 'Limit reached for this month'
                : `${used} applications submitted`}
            </span>
          </div>
        </div>

        {/* Metric 3: Next Reset Date */}
        <div className="metric-box">
          <div className="metric-icon-wrap icon-date">
            <Calendar size={20} />
          </div>
          <div className="metric-content">
            <span className="metric-label">{t('subscriptions.nextResetLabel')}</span>
            <div className="metric-value-row">
              <span className="metric-value text-sm-value">{formattedResetDate}</span>
            </div>
            <span className="metric-sub">Automatic IST calendar reset</span>
          </div>
        </div>

        {/* Metric 4: Subscription Expiry */}
        <div className="metric-box">
          <div className="metric-icon-wrap icon-time">
            <Clock size={20} />
          </div>
          <div className="metric-content">
            <span className="metric-label">{t('subscriptions.cycleEndLabel')}</span>
            <div className="metric-value-row">
              <span className="metric-value text-sm-value">
                {formattedExpiryDate ? formattedExpiryDate : 'Continuous (Free)'}
              </span>
            </div>
            <span className="metric-sub">
              {currentPlan === 'FREE' ? 'Free tier never expires' : '30-day active period'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SubscriptionDashboard;
