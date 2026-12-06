import React, { useState } from 'react';
import { X, CreditCard, ShieldCheck, AlertTriangle, CheckCircle, RefreshCw, AlertCircle, ExternalLink } from 'lucide-react';
import { subscriptionAPI } from '../../services/api';
import { ensureRazorpayLoaded, resolveRazorpayPublicKey } from '../../utils/razorpayCheckout';

export const RazorpayCheckoutModal = ({ order, user, onSuccess, onClose }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [infoMessage, setInfoMessage] = useState(null);
  const [tamperTested, setTamperTested] = useState(false);

  if (!order) return null;

  const hasTestModePayload = Boolean(order.testPayment?.paymentId && order.testPayment?.signature);
  const isSdkOrder = order.gatewayMode === 'razorpay_sdk' || !hasTestModePayload;
  const publicKeyId = resolveRazorpayPublicKey(order.keyId);

  // 1. Offline mock/test mode verification (only available when backend explicitly issues testPayment)
  const handleCompleteTestModePayment = async () => {
    if (!hasTestModePayload) {
      setError('Simulated test checkout is disabled for live Razorpay orders.');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      setInfoMessage('Verifying cryptographic signature on backend...');

      const res = await subscriptionAPI.verifyPayment({
        orderId: order.id || order.orderId,
        paymentId: order.testPayment.paymentId,
        signature: order.testPayment.signature
      });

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

  // 2. Tampering test (local mock test mode only)
  const handleTestTampering = async () => {
    try {
      setLoading(true);
      setError(null);
      setInfoMessage('Submitting tampered signature to verify server security...');

      await subscriptionAPI.verifyPayment({
        orderId: order.id || order.orderId,
        paymentId: order.testPayment?.paymentId || `pay_test_${Date.now()}`,
        signature: 'invalid_tampered_signature_payload_1234567890'
      });

      setError('Unexpected: Server accepted an invalid signature!');
    } catch (err) {
      setTamperTested(true);
      setError(`[SECURITY VERIFIED] Server properly rejected tampered signature: ${err.message}`);
    } finally {
      setLoading(false);
      setInfoMessage(null);
    }
  };

  // 3. Cancel checkout & record cancellation on server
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

  // 4. Open official Razorpay Checkout (UPI, Cards, NetBanking, Wallets)
  const handleOpenStandardRazorpay = async () => {
    try {
      setLoading(true);
      setError(null);
      setInfoMessage('Loading Razorpay secure checkout...');

      const loaded = await ensureRazorpayLoaded();
      if (!loaded || typeof window.Razorpay !== 'function') {
        if (hasTestModePayload) {
          setInfoMessage(null);
          setError('Razorpay checkout script could not load offline. You can complete local Test Mode verification below.');
        } else {
          setError('Unable to load Razorpay Checkout script. Please check your internet connection and retry.');
        }
        setLoading(false);
        return;
      }

      if (!publicKeyId) {
        setError('Razorpay public key ID is not configured.');
        setLoading(false);
        return;
      }

      setInfoMessage(null);
      const options = {
        key: publicKeyId,
        amount: order.amountInPaise,
        currency: order.currency || 'INR',
        name: 'UPVANTA',
        description: `${order.plan?.name} Subscription Plan`,
        order_id: order.id || order.orderId,
        handler: async (response) => {
          try {
            setLoading(true);
            setInfoMessage('Verifying payment signature with server...');
            const res = await subscriptionAPI.verifyPayment({
              orderId: response.razorpay_order_id,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature
            });
            if (res && res.success) {
              onSuccess(res);
            } else {
              setError(res?.message || 'Payment verification failed on server.');
            }
          } catch (err) {
            setError(err.message || 'Server signature verification failed.');
          } finally {
            setLoading(false);
            setInfoMessage(null);
          }
        },
        modal: {
          ondismiss: () => {
            handleCancelPayment();
          }
        },
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
          contact: user?.mobile || ''
        },
        notes: {
          planId: order.plan?.id
        },
        theme: {
          color: '#1769E0'
        }
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', async (failResp) => {
        const reason = failResp?.error?.description || failResp?.error?.reason || 'Razorpay payment failed.';
        try {
          await subscriptionAPI.recordPaymentFailure({
            orderId: order.id || order.orderId,
            status: 'FAILED',
            failureReason: reason
          });
        } catch (_) {}
        setError(reason);
        setLoading(false);
      });
      setLoading(false);
      rzp.open();
    } catch (err) {
      setError(err.message || 'Failed to launch Razorpay Checkout.');
      setLoading(false);
      setInfoMessage(null);
    }
  };

  return (
    <div className="modal-backdrop" onClick={handleCancelPayment} role="dialog" aria-modal="true">
      <div className="checkout-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="checkout-modal-header">
          <div className="checkout-header-title">
            <div className="checkout-icon-wrap">
              <CreditCard size={20} color="#fff" />
            </div>
            <div>
              <h3>{isSdkOrder ? 'Razorpay Secure Checkout' : 'Razorpay Test Mode Checkout'}</h3>
              <p className="checkout-subtitle">UPI, Cards, Net Banking &amp; Wallets Supported</p>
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

        <div className="checkout-test-notice">
          <ShieldCheck size={16} color="#16A36A" />
          <span>
            {isSdkOrder
              ? 'Server-signed Razorpay order active. Subscription activates only after backend signature & payment status verification.'
              : 'Local Test Mode Active: No real money will be charged. Signatures and amounts are verified cryptographically on the server.'}
          </span>
        </div>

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

        <div className="checkout-actions">
          <button
            onClick={handleOpenStandardRazorpay}
            disabled={loading}
            className="btn-primary btn-checkout"
          >
            {loading ? (
              <>
                <RefreshCw size={16} className="spinning" />
                <span>Processing...</span>
              </>
            ) : (
              <>
                <ExternalLink size={16} />
                <span>Pay ₹{order.amount} with Razorpay</span>
              </>
            )}
          </button>

          {hasTestModePayload && (
            <div className="checkout-test-row">
              <button
                type="button"
                onClick={handleCompleteTestModePayment}
                disabled={loading}
                className="btn-outline btn-sm"
              >
                <CheckCircle size={14} color="#16A36A" />
                <span>Complete Offline Test Mode</span>
              </button>
              <button
                type="button"
                onClick={handleTestTampering}
                disabled={loading}
                className="btn-outline btn-tamper"
                title="Verify server rejects fake or tampered signatures"
              >
                <AlertTriangle size={14} color="#f59e0b" />
                <span>Test Signature Guard</span>
              </button>
            </div>
          )}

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
