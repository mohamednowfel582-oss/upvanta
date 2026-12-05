import React, { useState } from 'react';
import { Mail, Smartphone, ArrowLeft, ArrowRight, ShieldCheck, Loader2, RefreshCw, KeyRound, CheckCircle2 } from 'lucide-react';
import { Link, useNavigate } from '../Router';
import { useLanguage } from '../context/LanguageContext';
import { authAPI } from '../services/api';
import { Alert } from '../components/Alert';
import { OTPInput } from '../components/OTPInput';
import { CountdownTimer } from '../components/CountdownTimer';
import { DevInboxBanner } from '../components/DevInboxBanner';

export const ForgotPassword = () => {
  const { t } = useLanguage();
  // Steps: 'REQUEST' | 'VERIFY' | 'SUCCESS'
  const [step, setStep] = useState('REQUEST');
  const [method, setMethod] = useState('EMAIL'); // 'EMAIL' | 'MOBILE'
  const [identifier, setIdentifier] = useState('');
  const [otp, setOtp] = useState('');

  // Loading & Feedback
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [is24HrBlocked, setIs24HrBlocked] = useState(false);

  // Timers & Cooldown
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isOtpExpired, setIsOtpExpired] = useState(false);

  const navigate = useNavigate();

  // Helper to mask identifier for UI display
  const getMaskedIdentifier = (str) => {
    if (!str) return '****';
    if (str.includes('@')) {
      const [name, domain] = str.split('@');
      return `${name.slice(0, 2)}***@${domain}`;
    }
    return `${str.slice(0, 3)}****${str.slice(-2)}`;
  };

  // Start resend cooldown countdown
  const startResendCooldownTimer = (seconds = 60) => {
    setResendCooldown(seconds);
    const interval = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  // 1. Submit Request for OTP
  const handleRequestOTP = async (e) => {
    e?.preventDefault();
    setError('');
    setSuccessMsg('');
    setIs24HrBlocked(false);

    const cleanInput = identifier.trim();
    if (!cleanInput) {
      setError(`Please enter your registered ${method === 'EMAIL' ? 'email address' : 'mobile number'}.`);
      return;
    }

    // Client-side quick validation
    if (method === 'EMAIL' && !cleanInput.includes('@')) {
      setError('Please enter a valid email address with @ domain.');
      return;
    }

    if (method === 'MOBILE' && !/^\+?[0-9]{8,15}$/.test(cleanInput)) {
      setError('Please enter a valid mobile number with country code (e.g. +1234567890).');
      return;
    }

    setLoading(true);

    try {
      const res = await authAPI.requestPasswordResetOTP(cleanInput, method);
      setSuccessMsg(res.message || 'If an account exists, a secure OTP has been dispatched.');
      setStep('VERIFY');
      setIsOtpExpired(false);
      startResendCooldownTimer(60);
    } catch (err) {
      const msg = err.message || 'Unable to process your password reset request.';
      setError(msg);

      // REQUIREMENT 7 & 8: Check for exact 24-hour restriction block
      if (err.status === 429 && msg.includes('You can use this option only once per day.')) {
        setIs24HrBlocked(true);
      }
    } finally {
      setLoading(false);
    }
  };

  // 2. Resend OTP
  const handleResendOTP = async () => {
    if (resendCooldown > 0 || is24HrBlocked || resending) return;

    setError('');
    setSuccessMsg('');
    setResending(true);

    try {
      const res = await authAPI.requestPasswordResetOTP(identifier.trim(), method);
      setSuccessMsg(res.message || 'A new secure OTP has been dispatched.');
      setOtp('');
      setIsOtpExpired(false);
      startResendCooldownTimer(60);
    } catch (err) {
      const msg = err.message || 'Failed to resend OTP.';
      setError(msg);

      if (err.status === 429 && msg.includes('You can use this option only once per day.')) {
        setIs24HrBlocked(true);
      }
    } finally {
      setResending(false);
    }
  };

  // 3. Verify OTP & Reset Password
  const handleVerifyOTP = async (e) => {
    e?.preventDefault();
    setError('');
    setSuccessMsg('');

    const cleanOTP = otp.trim();
    if (cleanOTP.length !== 6) {
      setError('Please enter the complete 6-digit OTP code.');
      return;
    }

    if (isOtpExpired) {
      setError('This OTP has expired. Please request a new one.');
      return;
    }

    setLoading(true);

    try {
      const res = await authAPI.verifyOTPAndResetPassword(identifier.trim(), cleanOTP);
      setSuccessMsg(res.message);
      setStep('SUCCESS');
    } catch (err) {
      setError(err.message || 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        {/* Step 1: Request OTP Form */}
        {step === 'REQUEST' && (
          <>
            <div className="auth-header">
              <div
                style={{
                  width: 50,
                  height: 50,
                  borderRadius: 12,
                  background: 'rgba(255, 0, 51, 0.12)',
                  color: 'var(--brand-red)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 16px'
                }}
              >
                <KeyRound size={26} />
              </div>
              <h1 className="auth-title">{t('auth.forgotTitle')}</h1>
              <p className="auth-subtitle">
                {t('auth.forgotSubtitle')}
              </p>
            </div>

            {/* Error & 24-hr restriction banner */}
            {error && (
              <Alert
                type={is24HrBlocked ? 'warning' : 'error'}
                title={is24HrBlocked ? t('common.warning') : null}
                message={error}
                onClose={() => setError('')}
              />
            )}

            {/* REQUIREMENT 3: Recovery Method Selector (Email vs Mobile) */}
            <div className="tab-group">
              <button
                type="button"
                className={`tab-btn ${method === 'EMAIL' ? 'active' : ''}`}
                onClick={() => {
                  setMethod('EMAIL');
                  setError('');
                }}
              >
                <Mail size={16} />
                <span>{t('auth.emailTab')}</span>
              </button>
              <button
                type="button"
                className={`tab-btn ${method === 'MOBILE' ? 'active' : ''}`}
                onClick={() => {
                  setMethod('MOBILE');
                  setError('');
                }}
              >
                <Smartphone size={16} />
                <span>{t('auth.mobileTab')}</span>
              </button>
            </div>

            <form onSubmit={handleRequestOTP}>
              <div className="form-group">
                <label className="form-label">
                  {method === 'EMAIL' ? 'Registered Email Address' : 'Registered Mobile Number'}
                </label>
                <div className="input-container">
                  {method === 'EMAIL' ? (
                    <Mail className="input-icon" size={18} />
                  ) : (
                    <Smartphone className="input-icon" size={18} />
                  )}
                  <input
                    type={method === 'EMAIL' ? 'email' : 'tel'}
                    placeholder={
                      method === 'EMAIL'
                        ? 'e.g. alex@upvanta.com'
                        : 'e.g. +1234567890 (with country code)'
                    }
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className="form-input"
                    disabled={loading || is24HrBlocked}
                    required
                  />
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 6 }}>
                  {method === 'EMAIL'
                    ? 'We will send a one-time verification code to this email.'
                    : 'We will send an SMS with a one-time verification code to this phone.'}
                </div>
              </div>

              <button
                type="submit"
                className="btn-primary"
                disabled={loading || is24HrBlocked}
                style={{ marginTop: 24 }}
              >
                {loading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>{t('auth.sendingOtpBtn')}</span>
                  </>
                ) : (
                  <>
                    <span>{t('auth.sendOtpBtn')}</span>
                    <ArrowRight size={18} />
                  </>
                )}
              </button>
            </form>

            <div style={{ marginTop: 24, textAlign: 'center' }}>
              <Link
                to="/login"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  color: 'var(--text-secondary)',
                  fontSize: '0.88rem'
                }}
              >
                <ArrowLeft size={16} />
                <span>{t('auth.backToLogin')}</span>
              </Link>
            </div>
          </>
        )}

        {/* Step 2: 6-Digit OTP Verification */}
        {step === 'VERIFY' && (
          <>
            <div className="auth-header">
              <div
                style={{
                  width: 50,
                  height: 50,
                  borderRadius: 12,
                  background: 'rgba(59, 130, 246, 0.12)',
                  color: '#3b82f6',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 16px'
                }}
              >
                <ShieldCheck size={28} />
              </div>
              <h1 className="auth-title">Verify OTP Code</h1>
              <p className="auth-subtitle">
                Enter the 6-digit code sent to{' '}
                <strong style={{ color: 'var(--text-primary)' }}>
                  {getMaskedIdentifier(identifier)}
                </strong>
              </p>
            </div>

            {/* Developer Test Helper Banner (Simulated Channel Inbox) */}
            <DevInboxBanner onFillOTP={(code) => setOtp(code)} />

            {error && (
              <Alert
                type={is24HrBlocked ? 'warning' : 'error'}
                message={error}
                onClose={() => setError('')}
              />
            )}
            {successMsg && (
              <Alert
                type="success"
                message={successMsg}
                onClose={() => setSuccessMsg('')}
              />
            )}

            <form onSubmit={handleVerifyOTP}>
              {/* REQUIREMENT 5: 6-digit OTP verification interface */}
              <OTPInput
                value={otp}
                onChange={setOtp}
                onComplete={(code) => {
                  setOtp(code);
                }}
                disabled={loading}
              />

              {/* REQUIREMENT 6: OTP expiration countdown & resend functionality */}
              <div className="otp-meta">
                <CountdownTimer
                  initialSeconds={600}
                  onExpire={() => setIsOtpExpired(true)}
                  label="Expires in"
                />

                <button
                  type="button"
                  onClick={handleResendOTP}
                  disabled={resendCooldown > 0 || resending || is24HrBlocked}
                  className="resend-btn"
                >
                  {resending ? (
                    'Resending...'
                  ) : resendCooldown > 0 ? (
                    `Resend code in ${resendCooldown}s`
                  ) : (
                    'Resend Code'
                  )}
                </button>
              </div>

              <button
                type="submit"
                className="btn-primary"
                disabled={loading || otp.length !== 6 || isOtpExpired}
              >
                {loading ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>Verifying Code...</span>
                  </>
                ) : (
                  <>
                    <span>Verify & Generate Temp Password</span>
                    <ShieldCheck size={18} />
                  </>
                )}
              </button>
            </form>

            <div style={{ marginTop: 24, display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}>
              <button
                type="button"
                onClick={() => {
                  setStep('REQUEST');
                  setOtp('');
                  setError('');
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: 'pointer'
                }}
              >
                <ArrowLeft size={16} />
                <span>Change recovery destination</span>
              </button>

              <Link to="/login" style={{ color: 'var(--text-muted)' }}>
                Cancel
              </Link>
            </div>
          </>
        )}

        {/* Step 3: Success Notification & Next Steps */}
        {step === 'SUCCESS' && (
          <div style={{ textAlign: 'center' }}>
            <div
              style={{
                width: 60,
                height: 60,
                borderRadius: '50%',
                background: 'rgba(43, 166, 64, 0.15)',
                color: '#4ade80',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 20px'
              }}
            >
              <CheckCircle2 size={36} />
            </div>

            <h1 className="auth-title" style={{ fontSize: '1.5rem', marginBottom: 12 }}>
              Password Reset Complete!
            </h1>

            <p style={{ color: 'var(--text-secondary)', fontSize: '0.94rem', lineHeight: 1.6, marginBottom: 20 }}>
              A random temporary password containing{' '}
              <strong style={{ color: 'var(--text-primary)' }}>strictly English letters</strong> has been generated and dispatched to your verified channel{' '}
              (<strong style={{ color: 'var(--text-primary)' }}>{getMaskedIdentifier(identifier)}</strong>).
            </p>

            <DevInboxBanner />

            {/* REQUIREMENT 13 notice */}
            <div
              style={{
                background: 'rgba(245, 158, 11, 0.1)',
                border: '1px solid rgba(245, 158, 11, 0.3)',
                borderRadius: 10,
                padding: '12px 16px',
                color: '#fcd34d',
                fontSize: '0.88rem',
                textAlign: 'left',
                marginBottom: 24
              }}
            >
              <strong>Security Protocol Notice:</strong>
              <div style={{ marginTop: 4 }}>
                For your safety, password change is mandatory after signing in with this temporary password.
              </div>
            </div>

            <button
              onClick={() => navigate('/login')}
              className="btn-primary"
            >
              <span>Proceed to Sign In</span>
              <ArrowRight size={18} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
