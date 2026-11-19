import React, { useState, useEffect } from 'react';
import { X, Mail, ShieldCheck, AlertTriangle, RefreshCw, KeyRound, Lock, Clock } from 'lucide-react';
import { resumeAPI } from '../../services/api';

export const ResumeOTPModal = ({ resume, version = 1, onVerified, onClose }) => {
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [destination, setDestination] = useState('');
  const [cooldown, setCooldown] = useState(60);
  const [expiresIn, setExpiresIn] = useState(600); // 10 minutes
  const [isLocked, setIsLocked] = useState(false);
  const [attemptsRemaining, setAttemptsRemaining] = useState(3);
  const [requested, setRequested] = useState(false);

  // Request OTP automatically on initial mount
  useEffect(() => {
    let isMounted = true;

    const initiateOTP = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await resumeAPI.requestOTP(resume._id, version);
        if (isMounted && res.success) {
          setDestination(res.destination || '');
          setCooldown(res.cooldownSeconds || 60);
          setRequested(true);
        }
      } catch (err) {
        if (isMounted) {
          if (err.code === 'OTP_COOLDOWN_ACTIVE') {
            setCooldown(err.data?.remainingSeconds || 30);
            setRequested(true);
          } else {
            setError(err.message || 'Failed to dispatch verification code.');
          }
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    if (!requested) {
      initiateOTP();
    }

    return () => {
      isMounted = false;
    };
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
    if (cooldown > 0 || isLocked) return;
    try {
      setLoading(true);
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
      setLoading(false);
    }
  };

  const handleVerify = async (e) => {
    if (e) e.preventDefault();
    if (!otp || otp.trim().length !== 6) {
      setError('Please enter a complete 6-digit verification code.');
      return;
    }

    try {
      setLoading(true);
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
      setLoading(false);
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
              <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#ffffff' }}>Email Verification Required</h3>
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
              <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#f1f1f1' }}>Security Authentication Rule</span>
            </div>
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
              Before initiating payment or generating your premium ATS resume PDF, verify ownership of your registered email address.
            </p>
          </div>

          {destination && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px', fontSize: '0.85rem', color: 'var(--text-primary)' }}>
              <Mail size={16} color="var(--text-muted)" />
              <span>Code sent to: <strong style={{ color: '#ffffff' }}>{destination}</strong></span>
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
                disabled={isLocked || loading}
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
                  color: '#ffffff',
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
                disabled={cooldown > 0 || loading || isLocked}
                style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '10px' }}
              >
                <RefreshCw size={15} className={loading && cooldown === 0 ? 'spin' : ''} />
                <span>{cooldown > 0 ? `Resend (${cooldown}s)` : 'Resend Code'}</span>
              </button>

              <button
                type="submit"
                className="btn-primary"
                disabled={otp.length !== 6 || loading || isLocked || expiresIn === 0}
                style={{ flex: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '10px', backgroundColor: '#6366f1' }}
              >
                <KeyRound size={16} />
                <span>{loading ? 'Verifying...' : 'Verify & Continue'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
