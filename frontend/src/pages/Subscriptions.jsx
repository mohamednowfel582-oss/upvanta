import React, { useState, useEffect } from 'react';
import {
  Crown,
  LayoutDashboard,
  Layers,
  Send,
  History,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  ShieldCheck,
  UserCheck
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { subscriptionAPI } from '../services/api';
import { SubscriptionDashboard } from '../components/subscriptions/SubscriptionDashboard';
import { SubscriptionPlans } from '../components/subscriptions/SubscriptionPlans';
import { ApplicationSubmitModal } from '../components/subscriptions/ApplicationSubmitModal';
import { ApplicationsList } from '../components/subscriptions/ApplicationsList';
import { PaymentHistory } from '../components/subscriptions/PaymentHistory';
import { InvoiceModal } from '../components/subscriptions/InvoiceModal';
import { RazorpayCheckoutModal } from '../components/subscriptions/RazorpayCheckoutModal';
import { PaymentWindowBanner } from '../components/subscriptions/PaymentWindowBanner';
import { Link } from '../Router';
import './Subscriptions.css';

export const Subscriptions = () => {
  const { user, isAuthenticated } = useAuth();

  // Navigation tab: 'dashboard' | 'plans' | 'apply' | 'history'
  const [activeTab, setActiveTab] = useState('dashboard');

  // Core Data State
  const [plans, setPlans] = useState([]);
  const [subscription, setSubscription] = useState(null);
  const [quota, setQuota] = useState(null);
  const [history, setHistory] = useState([]);
  const [applications, setApplications] = useState([]);

  // Modals & Flows
  const [checkoutOrder, setCheckoutOrder] = useState(null);
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [viewingInvoice, setViewingInvoice] = useState(null);

  // Status & Feedback
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', message: string }
  const [isPaymentWindowOpen, setIsPaymentWindowOpen] = useState(true);

  // Fetch all subscription data
  const loadData = async (isBackground = false) => {
    if (!isBackground) setLoading(true);
    else setRefreshing(true);

    try {
      // 1. Public plans
      const plansRes = await subscriptionAPI.getPlans().catch(() => ({ plans: [] }));
      if (plansRes && plansRes.plans) setPlans(plansRes.plans);

      // 2. Authenticated user data
      if (isAuthenticated) {
        const [mySubRes, quotaRes, histRes, appsRes] = await Promise.all([
          subscriptionAPI.getMySubscription().catch(() => ({})),
          subscriptionAPI.getQuota().catch(() => ({})),
          subscriptionAPI.getHistory().catch(() => ({ history: [] })),
          subscriptionAPI.getMyApplications().catch(() => ({ applications: [] }))
        ]);

        if (mySubRes && mySubRes.subscription) {
          setSubscription(mySubRes.subscription);
        }
        if (quotaRes && quotaRes.quota) {
          setQuota(quotaRes.quota);
        }
        if (histRes && histRes.history) {
          setHistory(histRes.history);
        }
        if (appsRes && appsRes.applications) {
          setApplications(appsRes.applications);
        }
      }
    } catch (err) {
      console.error('Error loading subscription dashboard:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [isAuthenticated]);

  // Payment Upgrade Initiated from Plans component
  const handleInitiateUpgrade = (order) => {
    setCheckoutOrder(order);
    setFeedback(null);
  };

  // Payment Verification Succeeded
  const handlePaymentSuccess = (verifyResult) => {
    setCheckoutOrder(null);
    setFeedback({
      type: 'success',
      message: `Payment verified successfully! You have upgraded to the ${
        verifyResult.subscription?.planName || 'new'
      } tier. An invoice (${verifyResult.invoiceId}) has been generated.`
    });

    // If an invoice is returned, give option to view it
    if (verifyResult.invoice) {
      setViewingInvoice(verifyResult.invoice);
    }

    // Refresh data immediately
    loadData(true);
    setActiveTab('dashboard');
  };

  // Application Submitted Callback
  const handleApplicationSubmitted = (res) => {
    setFeedback({
      type: 'success',
      message: 'Application submitted successfully against your monthly quota!'
    });
    loadData(true);
  };

  // Not signed in state
  if (!isAuthenticated && !loading) {
    return (
      <div className="page-wrapper subscriptions-page-wrap">
        <div className="auth-required-banner">
          <Crown size={36} color="var(--brand-red)" />
          <h2>VYLO Creator Subscriptions</h2>
          <p>
            Sign in to your VYLO account to manage monthly application quotas, submit creator grant proposals,
            and view upgrade plans.
          </p>
          <div style={{ marginTop: '16px', display: 'flex', gap: '12px' }}>
            <Link to="/login" className="btn-primary">
              Sign In to Continue
            </Link>
            <Link to="/register" className="btn-outline">
              Create Free Account
            </Link>
          </div>
        </div>

        {/* Still render public plans for guests to preview */}
        <div style={{ marginTop: '36px' }}>
          <SubscriptionPlans
            plans={plans}
            currentPlan="FREE"
            onInitiateUpgrade={() => alert('Please sign in to upgrade your subscription plan.')}
          />
        </div>
      </div>
    );
  }

  const currentPlan = subscription?.plan || quota?.plan || 'FREE';

  return (
    <div className="page-wrapper subscriptions-page-wrap">
      {/* Top Breadcrumb & Title */}
      <div className="sub-header-row">
        <div>
          <div className="sub-header-pill">
            <Crown size={14} color="var(--brand-red)" />
            <span>CREATOR MEMBERSHIPS & QUOTAS</span>
          </div>
          <h1 className="sub-main-title">Subscription & Applications Hub</h1>
        </div>

        <div className="sub-top-actions">
          <PaymentWindowBanner
            compact={true}
            onWindowStatusChange={(allowed) => setIsPaymentWindowOpen(allowed)}
          />

          <button
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="btn-outline btn-sm"
            title="Refresh subscription data"
          >
            <RefreshCw size={14} className={refreshing ? 'spinning' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Global Feedback Alert */}
      {feedback && (
        <div className={`sub-feedback-banner feedback-${feedback.type}`}>
          {feedback.type === 'success' ? (
            <CheckCircle2 size={18} color="#2ba640" />
          ) : (
            <AlertTriangle size={18} color="#ef4444" />
          )}
          <span>{feedback.message}</span>
          <button
            onClick={() => setFeedback(null)}
            className="btn-feedback-close"
            aria-label="Dismiss message"
          >
            &times;
          </button>
        </div>
      )}

      {/* Tabs Navigation */}
      <div className="sub-tabs-bar">
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`sub-tab-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
        >
          <LayoutDashboard size={16} />
          <span>Overview</span>
        </button>

        <button
          onClick={() => setActiveTab('plans')}
          className={`sub-tab-btn ${activeTab === 'plans' ? 'active' : ''}`}
        >
          <Layers size={16} />
          <span>Plans & Upgrade</span>
          {currentPlan !== 'GOLD' && <span className="tab-pill-badge">UPGRADE</span>}
        </button>

        <button
          onClick={() => setActiveTab('apply')}
          className={`sub-tab-btn ${activeTab === 'apply' ? 'active' : ''}`}
        >
          <Send size={16} />
          <span>My Applications</span>
          {applications.length > 0 && (
            <span className="tab-count-badge">{applications.length}</span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('history')}
          className={`sub-tab-btn ${activeTab === 'history' ? 'active' : ''}`}
        >
          <History size={16} />
          <span>Billing & Invoices</span>
          {history.length > 0 && (
            <span className="tab-count-badge">{history.length}</span>
          )}
        </button>
      </div>

      {/* Tab Panels */}
      {loading ? (
        <div className="sub-main-loading">
          <RefreshCw size={32} className="spinning" color="var(--brand-red)" />
          <p>Loading your subscription and quota state...</p>
        </div>
      ) : (
        <div className="sub-panel-content">
          {/* 1. Dashboard Tab */}
          {activeTab === 'dashboard' && (
            <SubscriptionDashboard
              subscription={subscription}
              quota={quota}
              onNavigateTab={(tab) => setActiveTab(tab)}
              onOpenApply={() => setShowApplyModal(true)}
            />
          )}

          {/* 2. Plans Tab */}
          {activeTab === 'plans' && (
            <SubscriptionPlans
              plans={plans}
              currentPlan={currentPlan}
              onInitiateUpgrade={handleInitiateUpgrade}
              isPaymentWindowOpen={isPaymentWindowOpen}
            />
          )}

          {/* 3. Apply Tab */}
          {activeTab === 'apply' && (
            <ApplicationsList
              applications={applications}
              loading={refreshing}
              onOpenSubmit={() => setShowApplyModal(true)}
              onRefresh={() => loadData(true)}
            />
          )}

          {/* 4. History Tab */}
          {activeTab === 'history' && (
            <PaymentHistory
              history={history}
              loading={refreshing}
              onRefresh={() => loadData(true)}
              onViewInvoice={(inv) => setViewingInvoice(inv)}
            />
          )}
        </div>
      )}

      {/* Modal 1: Razorpay Checkout Dialog */}
      {checkoutOrder && (
        <RazorpayCheckoutModal
          order={checkoutOrder}
          user={user}
          onSuccess={handlePaymentSuccess}
          onClose={() => setCheckoutOrder(null)}
        />
      )}

      {/* Modal 2: Application Submission Dialog */}
      {showApplyModal && (
        <ApplicationSubmitModal
          quota={quota}
          subscription={subscription}
          onClose={() => setShowApplyModal(false)}
          onApplicationSubmitted={handleApplicationSubmitted}
          onOpenUpgrade={() => {
            setShowApplyModal(false);
            setActiveTab('plans');
          }}
        />
      )}

      {/* Modal 3: Formal Tax Invoice Viewer */}
      {viewingInvoice && (
        <InvoiceModal
          invoice={viewingInvoice}
          onClose={() => setViewingInvoice(null)}
        />
      )}
    </div>
  );
};

export default Subscriptions;
