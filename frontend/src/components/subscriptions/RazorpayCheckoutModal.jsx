import React, { useState } from 'react';
import { X, CreditCard, ShieldCheck, AlertTriangle, CheckCircle, RefreshCw, AlertCircle } from 'lucide-react';
import { subscriptionAPI } from '../../services/api';

export const RazorpayCheckoutModal = ({ order, user, onSuccess, onClose }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [infoMessage, setInfoMessage] = useState(null);
  const [tamperTested, setTamperTested] = useState(false);

  if (!order) return null;

  // 1. Simulate standard / verified Razorpay test payment
  const handleCompletePayment = async () => {
    try {
      setLoading(true);
      setError(null);
      setInfoMessage('Verifying cryptographic signature on backend...');

      const paymentData = {
        orderId: order.id || order.orderId,
        paymentId: order.testPayment?.paymentId || `pay_test_${Date.now()}`,
        signature: order.testPayment?.signature || 'simulated_valid_test_signature'
      };

      const res = await subscriptionAPI.verifyPayment(paymentData);

      if (res && res.success) {
        onSuccess(res);
      } else {
        throw new Error(res.message || 'Payment verification failed.');
      }
    } catch (err) {
      console.error('Payment verification error:', err);
      setError(err.message || 'Server rejected payment verification.');
    } finally {
      setLoading(false);
      setInfoMessage(null);
    }
  };

  // 2. Tampering test: sends an invalid signature to prove server-side rejection
  const handleTestTampering = async () => {
    try {
      setLoading(true);
      setError(null);
      setInfoMessage('Submitting tampered signature to test backend security...');

      await subscriptionAPI.verifyPayment({
        orderId: order.id || order.orderId,
        paymentId: order.testPayment?.paymentId || `pay_test_${Date.now()}`,
        signature: 'invalid_tampered_signature_payload_1234567890'
      });

      // If it didn't throw, something is wrong
      setError('Unexpected: Server accepted an invalid signature!');
    } catch (err) {
      setTamperTested(true);
      setError(`[SECURITY VERIFIED] Server properly rejected tampered signature: ${err.message}`);
    } finally {
      setLoading(false);
      setInfoMessage(null);
    }
  };

  // 3. User cancels the checkout
  const handleCancelPayment = async () => {
    try {
      setLoading(true);
      await subscriptionAPI.recordPaymentFailure({
        orderId: order.id || order.orderId,
        status: 'CANCELLED',
        failureReason: 'User cancelled payment during checkout modal.'
      });
    } catch (_) {
      // Non-fatal
    } finally {
      setLoading(false);
      onClose();
    }
  };

  // Try standard Razorpay checkout if window.Razorpay script exists
  const handleOpenStandardRazorpay = () => {
    if (typeof window.Razorpay === 'function') {
      const options = {
        key: order.keyId,
        amount: order.amountInPaise,
        currency: order.currency || 'INR',
        name: 'UPVANTA Subscriptions',
        description: `${order.plan?.name} Tier Upgrade`,
        order_id: order.id,
        handler: async (response) => {
          try {
            setLoading(true);
            const res = await subscriptionAPI.verifyPayment({
              orderId: response.razorpay_order_id,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature
            });
            onSuccess(res);
          } catch (err) {
            setError(err.message || 'Signature verification failed.');
          } finally {
            setLoading(false);
          }
        },
        modal: {
          ondismiss: () => {
            handleCancelPayment();
          }
        },
        prefill: {
          name: user?.name,
          email: user?.email
        },
        theme: {
          color: '#1769E0'
        }
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } else {
      setError('External Razorpay checkout script not available in sandbox. Use the instant test-mode payment below.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={handleCancelPayment} role="dialog" aria-modal="true">
      <div className="checkout-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="checkout-modal-header">
          <div className="checkout-header-title">
            <div className="checkout-icon-wrap">
              <CreditCard size={20} color="#fff" />
            </div>
            <div>
              <h3>Razorpay Test Mode Checkout</h3>
              <p className="checkout-subtitle">Secure Server-Side Payment Verification</p>
            </div>
          </div>
          <button
            onClick={handleCancelPayment}
            className="btn-icon"
            disabled={loading}
            aria-label="Cancel checkout"
          >
            <X size={18} />
          </button>
        </div>

        {/* Order Details Card */}
        <div className="checkout-order-summary">
          <div className="checkout-summary-row">
            <span className="summary-label">Upgrading To:</span>
            <span className="summary-value plan-name">{order.plan?.name} Tier</span>
          </div>
          <div className="checkout-summary-row">
            <span className="summary-label">Monthly Limit:</span>
            <span className="summary-value">{order.plan?.monthlyLimit} Applications</span>
          </div>
          <div className="checkout-summary-row">
            <span className="summary-label">Razorpay Order ID:</span>
            <span className="summary-value order-id">{order.id}</span>
          </div>
          <div className="checkout-summary-row total-row">
            <span className="summary-label">Total Payable:</span>
            <span className="summary-value total-price">₹{order.amount} INR</span>
          </div>
        </div>

        {/* Test Mode Notification */}
        <div className="checkout-test-notice">
          <ShieldCheck size={16} color="#4ade80" />
          <span>
            <strong>Razorpay Test Mode Active:</strong> No real money will be charged. Payment signature is cryptographically verified on the backend before subscription activation.
          </span>
        </div>

        {/* Alert Messages */}
        {error && (
          <div className={`checkout-alert ${tamperTested ? 'alert-info' : 'alert-error'}`}>
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {infoMessage && (
          <div className="checkout-alert alert-info">
            <RefreshCw size={14} className="spinning" />
            <span>{infoMessage}</span>
          </div>
        )}

        {/* Action Controls */}
        <div className="checkout-actions">
          {/* Main Action: Complete Valid Payment */}
          <button
            onClick={handleCompletePayment}
            disabled={loading}
            className="btn-primary btn-checkout"
          >
            {loading ? (
              <>
                <RefreshCw size={16} className="spinning" />
                <span>Verifying Signature...</span>
              </>
            ) : (
              <>
                <CheckCircle size={16} />
                <span>Pay ₹{order.amount} (Test Mode)</span>
              </>
            )}
          </button>

          {/* Test Security / Tamper Simulation */}
          <div className="checkout-test-row">
            <button
              onClick={handleTestTampering}
              disabled={loading}
              className="btn-outline btn-tamper"
              title="Verify server rejects fake or tampered signatures"
            >
              <AlertTriangle size={14} color="#f59e0b" />
              <span>Test Signature Tampering Guard</span>
            </button>

            {typeof window.Razorpay === 'function' && (
              <button
                onClick={handleOpenStandardRazorpay}
                disabled={loading}
                className="btn-outline btn-sm"
              >
                Open Official Checkout Modal
              </button>
            )}
          </div>

          {/* Cancel */}
          <button
            onClick={handleCancelPayment}
            disabled={loading}
            className="btn-text btn-cancel"
          >
            Cancel and Discard Order
          </button>
        </div>
      </div>
    </div>
  );
};

export default RazorpayCheckoutModal;
