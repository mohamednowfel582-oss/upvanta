import React, { useState } from 'react';
import { X, CreditCard, ShieldCheck, AlertTriangle, CheckCircle, RefreshCw, AlertCircle, Lock } from 'lucide-react';
import { resumeAPI } from '../../services/api';
import { useLanguage } from '../../context/LanguageContext';

export const ResumeCheckoutModal = ({ resume, version, order, onSuccess, onClose }) => {
  const { t } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [infoMessage, setInfoMessage] = useState(null);
  const [tamperTested, setTamperTested] = useState(false);

  if (!order) return null;

  const hasTestModePayload = Boolean(order.testPayment?.paymentId && order.testPayment?.signature);
  const hasLiveRazorpay = typeof window.Razorpay === 'function';

  // 1. Complete backend-signed Razorpay Test Mode payment (only when backend issued testPayment)
  const handleCompletePayment = async () => {
    if (!hasTestModePayload) {
      setError('Test-mode simulation is disabled in production. Please use the live Razorpay checkout.');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      setInfoMessage('Verifying cryptographic signature on backend...');

      const paymentData = {
        orderId: order.id || order.orderId,
        paymentId: order.testPayment.paymentId,
        signature: order.testPayment.signature
      };

      const res = await resumeAPI.verifyPayment(resume._id, paymentData);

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

  // 3. User cancels checkout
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

  // Standard live Razorpay checkout if window.Razorpay script exists; test simulation only if backend issued testPayment
  const handleOpenStandardRazorpay = () => {
    if (hasLiveRazorpay) {
      const options = {
        key: order.keyId,
        amount: order.amountInPaise,
        currency: order.currency || 'INR',
        name: 'UPVANTA Premium ATS Resume',
        description: `Unlock Version ${version} of "${resume.title}"`,
        order_id: order.id,
        handler: async (response) => {
          try {
            setLoading(true);
            const res = await resumeAPI.verifyPayment(resume._id, {
              orderId: response.razorpay_order_id,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature
            });
            if (res && res.success) {
              onSuccess(res);
            }
          } catch (verifyErr) {
            setError(verifyErr.message || 'Payment signature verification failed.');
          } finally {
            setLoading(false);
          }
        },
        prefill: {
          name: resume.personalInfo?.fullName || 'Candidate',
          email: resume.personalInfo?.email || 'user@upvanta.com',
          contact: resume.personalInfo?.phone || ''
        },
        theme: {
          color: '#6366f1'
        },
        modal: {
          ondismiss: () => {
            handleCancelPayment();
          }
        }
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } else if (hasTestModePayload) {
      handleCompletePayment();
    } else {
      setError('Razorpay live checkout script failed to load. Please refresh and try again.');
    }
  };

  return (
    <div className="resume-modal-overlay">
      <div className="resume-modal-container" style={{ maxWidth: '520px' }}>
        {/* Header */}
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

        {/* Body */}
        <div className="resume-modal-body">
          {/* Amount Card */}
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

          {/* Test Mode Advisory */}
          <div style={{ padding: '12px 14px', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.3)', borderRadius: '8px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#f59e0b', fontSize: '0.85rem', fontWeight: 600, marginBottom: '4px' }}>
              <ShieldCheck size={16} />
              <span>Razorpay Test Mode Active</span>
            </div>
            <p style={{ margin: 0, fontSize: '0.78rem', color: '#d97706', lineHeight: '1.4' }}>
              This environment uses Razorpay sandbox test credentials. No real funds will be charged. All cryptographic HMAC-SHA256 signatures are verified strictly on the backend.
            </p>
          </div>

          {/* Status/Error Messages */}
          {infoMessage && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px', background: 'rgba(99, 102, 241, 0.1)', border: '1px solid #6366f1', borderRadius: '8px', color: '#818cf8', fontSize: '0.82rem', marginBottom: '14px' }}>
              <RefreshCw size={15} className="spin" />
              <span>{infoMessage}</span>
            </div>
          )}

          {error && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px', background: tamperTested ? 'rgba(43, 166, 64, 0.12)' : 'var(--error-bg)', border: `1px solid ${tamperTested ? '#2ba640' : 'var(--error-red)'}`, borderRadius: '8px', color: tamperTested ? '#4ade80' : '#fca5a5', fontSize: '0.82rem', marginBottom: '14px' }}>
              {tamperTested ? <CheckCircle size={16} style={{ flexShrink: 0 }} /> : <AlertTriangle size={16} style={{ flexShrink: 0 }} />}
              <span>{error}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <button
              className="btn-primary"
              onClick={handleOpenStandardRazorpay}
              disabled={loading}
              style={{ padding: '12px', fontSize: '0.95rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', backgroundColor: '#2ba640' }}
            >
              <CreditCard size={17} />
              <span>
                {loading
                  ? 'Processing Payment...'
                  : hasTestModePayload
                  ? t('resumes.payUnlockBtn')
                  : t('resumes.payUnlockBtn')}
              </span>
            </button>

            {hasTestModePayload && (
              <button
                type="button"
                className="btn-outline"
                onClick={handleTestTampering}
                disabled={loading}
                style={{ padding: '9px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', color: '#f59e0b', borderColor: 'rgba(245, 158, 11, 0.3)' }}
                title="Test backend cryptographic signature verification by submitting invalid signature payload"
              >
                <Lock size={14} />
                <span>Test Tampered Signature Security (Verify 400 Reject)</span>
              </button>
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
