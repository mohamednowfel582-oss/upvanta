import React, { useState } from 'react';
import { X, CreditCard, ShieldCheck, AlertTriangle, CheckCircle, RefreshCw, Lock, ExternalLink } from 'lucide-react';
import { resumeAPI } from '../../services/api';
import { useLanguage } from '../../context/LanguageContext';
import { ensureRazorpayLoaded, resolveRazorpayPublicKey } from '../../utils/razorpayCheckout';

export const ResumeCheckoutModal = ({ resume, version, order, onSuccess, onClose }) => {
  const { t } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [infoMessage, setInfoMessage] = useState(null);
  const [tamperTested, setTamperTested] = useState(false);

  if (!order) return null;

  const hasTestModePayload = Boolean(order.testPayment?.paymentId && order.testPayment?.signature);
  const isSdkOrder = order.gatewayMode === 'razorpay_sdk' || !hasTestModePayload;
  const publicKeyId = resolveRazorpayPublicKey(order.keyId);

  const handleCompletePayment = async () => {
    if (!hasTestModePayload) {
      setError('Simulated test checkout is disabled for live Razorpay orders.');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      setInfoMessage('Verifying cryptographic signature on backend...');

      const res = await resumeAPI.verifyPayment(resume._id, {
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

  const handleTestTampering = async () => {
    try {
      setLoading(true);
      setError(null);
      setInfoMessage('Submitting tampered signature to test backend security...');

      await resumeAPI.verifyPayment(resume._id, {
        orderId: order.id || order.orderId,
        paymentId: order.testPayment?.paymentId || `pay_tamper_${Date.now()}`,
        signature: 'invalid_tampered_signature_hex_payload_1234567890'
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

  const handleCancelPayment = async () => {
    try {
      setLoading(true);
      await resumeAPI.recordPaymentFailure(resume._id, {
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

  const handleOpenStandardRazorpay = async () => {
    try {
      setLoading(true);
      setError(null);
      setInfoMessage('Loading Razorpay secure checkout...');

      const loaded = await ensureRazorpayLoaded();
      if (!loaded || typeof window.Razorpay !== 'function') {
        if (hasTestModePayload) {
          setInfoMessage(null);
          setError('Razorpay script could not load offline. You can complete local Test Mode verification below.');
        } else {
          setError('Razorpay Checkout script failed to load. Please check your connection and try again.');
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
        name: 'UPVANTA Premium ATS Resume',
        description: `Unlock Version ${version} of "${resume.title}"`,
        order_id: order.id || order.orderId,
        handler: async (response) => {
          try {
            setLoading(true);
            setInfoMessage('Verifying payment signature with backend...');
            const res = await resumeAPI.verifyPayment(resume._id, {
              orderId: response.razorpay_order_id,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature
            });
            if (res && res.success) {
              onSuccess(res);
            } else {
              setError(res?.message || 'Payment verification failed.');
            }
          } catch (verifyErr) {
            setError(verifyErr.message || 'Payment signature verification failed.');
          } finally {
            setLoading(false);
            setInfoMessage(null);
          }
        },
        prefill: {
          name: resume.personalInfo?.fullName || 'Candidate',
          email: resume.personalInfo?.email || '',
          contact: resume.personalInfo?.phone || ''
        },
        theme: {
          color: '#1769E0'
        },
        modal: {
          ondismiss: () => {
            handleCancelPayment();
          }
        }
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', async (failResp) => {
        const reason = failResp?.error?.description || failResp?.error?.reason || 'Razorpay payment failed.';
        try {
          await resumeAPI.recordPaymentFailure(resume._id, {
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
      setError(err.message || 'Unable to launch Razorpay Checkout.');
      setLoading(false);
      setInfoMessage(null);
    }
  };

  return (
    <div className="resume-modal-overlay">
      <div className="resume-modal-container" style={{ maxWidth: '520px' }}>
        <div className="resume-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="resume-icon-badge" style={{ backgroundColor: 'rgba(43, 166, 64, 0.15)', color: '#2ba640' }}>
              <CreditCard size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text-primary)' }}>{t('resumes.checkoutTitle')}</h3>
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Unlock Premium ATS PDF for Version {version}
              </p>
            </div>
          </div>
          <button className="resume-modal-close-btn" onClick={handleCancelPayment} aria-label="Cancel and close">
            <X size={18} />
          </button>
        </div>

        <div className="resume-modal-body">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px', background: 'var(--bg-elevated)', borderRadius: '10px', border: '1px solid var(--border-color)', marginBottom: '16px' }}>
            <div>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Item: ATS Resume PDF Generation</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)', marginTop: '2px' }}>{resume.title} (v{version})</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>Order ID: {order.orderId || order.id}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '1.6rem', fontWeight: 700, color: '#2ba640' }}>₹{order.amount || 50}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>One-time fee</div>
            </div>
          </div>

          <div style={{ padding: '12px 14px', background: 'rgba(23, 105, 224, 0.08)', border: '1px solid rgba(23, 105, 224, 0.25)', borderRadius: '8px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--brand-primary)', fontSize: '0.85rem', fontWeight: 600, marginBottom: '4px' }}>
              <ShieldCheck size={16} />
              <span>{isSdkOrder ? 'Razorpay Secure Checkout Active' : 'Razorpay Local Test Mode Active'}</span>
            </div>
            <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
              {isSdkOrder
                ? 'Pay using UPI, Cards, Net Banking, or Wallets. Your ATS Resume PDF unlocks strictly after server-side Razorpay signature and amount verification.'
                : 'Local Test Mode is active (no live gateway keys detected). Cryptographic HMAC-SHA256 verification and invoice generation are enforced on the server.'}
            </p>
          </div>

          {infoMessage && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px', background: 'rgba(99, 102, 241, 0.1)', border: '1px solid #6366f1', borderRadius: '8px', color: '#4f46e5', fontSize: '0.82rem', marginBottom: '14px' }}>
              <RefreshCw size={15} className="spin" />
              <span>{infoMessage}</span>
            </div>
          )}

          {error && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px', background: tamperTested ? 'rgba(43, 166, 64, 0.12)' : 'var(--error-bg)', border: `1px solid ${tamperTested ? '#2ba640' : 'var(--error-red)'}`, borderRadius: '8px', color: tamperTested ? '#15803d' : '#b91c1c', fontSize: '0.82rem', marginBottom: '14px' }}>
              {tamperTested ? <CheckCircle size={16} style={{ flexShrink: 0 }} /> : <AlertTriangle size={16} style={{ flexShrink: 0 }} />}
              <span>{error}</span>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <button
              className="btn-primary"
              onClick={handleOpenStandardRazorpay}
              disabled={loading}
              style={{ padding: '12px', fontSize: '0.95rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', backgroundColor: '#1769E0' }}
            >
              <ExternalLink size={17} />
              <span>{loading ? 'Processing Payment...' : `Pay ₹${order.amount || 50} with Razorpay`}</span>
            </button>

            {hasTestModePayload && (
              <>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={handleCompletePayment}
                  disabled={loading}
                  style={{ padding: '10px', fontSize: '0.84rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', color: '#15803d', borderColor: 'rgba(22, 163, 74, 0.35)' }}
                >
                  <CheckCircle size={15} />
                  <span>{t('resumes.payUnlockBtn')} (Offline Test Mode)</span>
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={handleTestTampering}
                  disabled={loading}
                  style={{ padding: '9px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', color: '#d97706', borderColor: 'rgba(245, 158, 11, 0.3)' }}
                  title="Test backend cryptographic signature verification by submitting invalid signature payload"
                >
                  <Lock size={14} />
                  <span>Test Tampered Signature Security (Verify 400 Reject)</span>
                </button>
              </>
            )}

            <button
              type="button"
              className="btn-outline"
              onClick={handleCancelPayment}
              disabled={loading}
              style={{ padding: '9px', fontSize: '0.82rem', color: 'var(--text-secondary)' }}
            >
              Cancel Payment
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
