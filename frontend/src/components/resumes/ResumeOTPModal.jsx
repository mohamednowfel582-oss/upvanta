import React, { useState, useEffect, useRef } from 'react';
import { X, Mail, ShieldCheck, AlertTriangle, RefreshCw, KeyRound, Lock, Clock } from 'lucide-react';
import { resumeAPI } from '../../services/api';
import { useLanguage } from '../../context/LanguageContext';

export const ResumeOTPModal = ({ resume, version = 1, onVerified, onClose }) => {
  const { t } = useLanguage();
  const [otp, setOtp] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState(null);
  const [destination, setDestination] = useState(resume?.personalInfo?.email || '');
  const [cooldown, setCooldown] = useState(60);
  const [expiresIn, setExpiresIn] = useState(600); // 10 minutes
  const [isLocked, setIsLocked] = useState(false);
  const [attemptsRemaining, setAttemptsRemaining] = useState(3);
  const initiatedKeyRef = useRef(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Request OTP automatically on initial mount (guarded against React StrictMode double-fire)
  useEffect(() => {
    const requestKey = `${resume._id}:${version}`;
    if (initiatedKeyRef.current === requestKey) return;
    initiatedKeyRef.current = requestKey;

    const initiateOTP = async () => {
      try {
        setSendingOtp(true);
        setError(null);
        const res = await resumeAPI.requestOTP(resume._id, version);
        if (isMountedRef.current && res.success) {
          setDestination(res.destination || resume?.personalInfo?.email || '');
          setCooldown(res.cooldownSeconds || 60);
          setExpiresIn(600);
        }
      } catch (err) {
        if (isMountedRef.current) {
          if (err.code === 'OTP_COOLDOWN_ACTIVE') {
            if (err.data?.destination) setDestination(err.data.destination);
            setCooldown(err.data?.remainingSeconds || 30);
          } else {
            setError(err.message || 'Failed to dispatch verification code.');
          }
        }
      } finally {
        if (isMountedRef.current) setSendingOtp(false);
      }
    };

    initiateOTP();
  }, [resume._id, version]);

  // Timers: Resend Cooldown & Expiration
  useEffect(() => {
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      setExpiresIn((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleResend = async () => {
    if (cooldown > 0 || isLocked || sendingOtp) return;
    try {
      setSendingOtp(true);
      setError(null);
      const res = await resumeAPI.requestOTP(resume._id, version);
      if (res.success) {
        setCooldown(res.cooldownSeconds || 60);
        setExpiresIn(600);
        setOtp('');
      }
    } catch (err) {
      setError(err.message || 'Failed to resend verification code.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerify = async (e) => {
    if (e) e.preventDefault();
    if (!otp || otp.trim().length !== 6) {
      setError('Please enter a complete 6-digit verification code.');
      return;
    }

    try {
      setVerifying(true);
      setError(null);
      const res = await resumeAPI.verifyOTP(resume._id, otp.trim());

      if (res && res.success && res.verificationToken) {
        // Return verificationToken and version in memory to caller
        onVerified(res.verificationToken, res.version || version);
      } else {
        throw new Error(res.message || 'Verification failed.');
      }
    } catch (err) {
      if (err.code === 'OTP_LOCKED') {
        setIsLocked(true);
        setError('Verification locked due to 3 failed attempts. Please request a new OTP.');
      } else if (err.code === 'INVALID_OTP') {
        const remaining = err.data?.remainingAttempts;
        setAttemptsRemaining(remaining !== undefined ? remaining : 1);
        setError(`Invalid code. ${remaining} attempt(s) remaining before permanent lock.`);
      } else if (err.code === 'OTP_EXPIRED') {
        setError('This code has expired. Please request a new code.');
      } else {
        setError(err.message || 'Verification failed. Please try again.');
      }
    } finally {
      setVerifying(false);
    }
  };

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="resume-modal-overlay">
      <div className="resume-modal-container" style={{ maxWidth: '480px' }}>
        {/* Header */}
        <div className="resume-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="resume-icon-badge" style={{ backgroundColor: 'rgba(99, 102, 241, 0.15)', color: '#818cf8' }}>
              <KeyRound size={20} />
            </div>
            <div>
              <h3 id="resume-otp-title" style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text-primary)' }}>{t('resumes.emailVerifyTitle')}</h3>
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Unlock Version {version} of "{resume.title}"
              </p>
            </div>
          </div>
          <button className="resume-modal-close-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="resume-modal-body">
          <div style={{ marginBottom: '16px', padding: '12px', background: 'var(--bg-elevated)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <ShieldCheck size={16} color="#818cf8" />
              <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>Security Authentication Rule</span>
            </div>
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
              Before initiating payment or generating your premium ATS resume PDF, verify ownership of your registered email address.
            </p>
          </div>

          {destination && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px', fontSize: '0.85rem', color: 'var(--text-primary)' }}>
              <Mail size={16} color="var(--text-muted)" />
              <span>Code sent to: <strong style={{ color: 'var(--text-primary)' }}>{destination}</strong></span>
            </div>
          )}

          {/* OTP Input Form */}
          <form onSubmit={handleVerify}>
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '8px' }}>
                Enter 6-Digit Verification Code
              </label>
              <input
                type="text"
                maxLength={6}
                value={otp}
                disabled={isLocked || verifying}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setOtp(val);
                }}
                placeholder="• • • • • •"
                style={{
                  width: '100%',
                  padding: '12px',
                  fontSize: '1.4rem',
                  letterSpacing: '8px',
                  textAlign: 'center',
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '8px',
                  color: 'var(--text-primary)',
                  outline: 'none',
                  fontFamily: 'monospace'
                }}
                autoFocus
              />
            </div>

            {/* Error Banner */}
            {error && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 12px', background: 'var(--error-bg)', border: '1px solid var(--error-red)', borderRadius: '8px', color: '#fca5a5', fontSize: '0.82rem', marginBottom: '14px' }}>
                <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                <span>{error}</span>
              </div>
            )}

            {/* Timers & Counters */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Clock size={14} />
                <span>Expires in: <strong style={{ color: expiresIn < 60 ? '#ef4444' : 'inherit' }}>{formatTime(expiresIn)}</strong></span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Lock size={14} />
                <span>Attempts: {attemptsRemaining} remaining</span>
              </div>
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                className="btn-outline"
                onClick={handleResend}
                disabled={cooldown > 0 || sendingOtp || verifying || isLocked}
                style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '10px' }}
              >
                <RefreshCw size={15} className={sendingOtp ? 'spin' : ''} />
                <span>{cooldown > 0 ? `Resend (${cooldown}s)` : sendingOtp ? 'Sending...' : 'Resend Code'}</span>
              </button>

              <button
                type="submit"
                className="btn-primary"
                disabled={otp.length !== 6 || verifying || sendingOtp || isLocked || expiresIn === 0}
                style={{ flex: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '10px', backgroundColor: '#6366f1' }}
              >
                <KeyRound size={16} />
                <span>{verifying ? 'Verifying...' : sendingOtp ? 'Sending Code...' : 'Verify & Continue'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
