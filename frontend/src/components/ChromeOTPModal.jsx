import React, { useState, useEffect } from 'react';
import { X, Mail, ShieldCheck, AlertTriangle, RefreshCw, KeyRound, Lock, Clock, Laptop } from 'lucide-react';
import { securityAPI } from '../services/api';
import { useLanguage } from '../context/LanguageContext';

export const ChromeOTPModal = ({ challenge, onVerified, onClose }) => {
  const { t } = useLanguage();

  const calcSecondsUntil = (isoDate, fallbackSeconds = 600) => {
    if (!isoDate) return fallbackSeconds;
    const diff = Math.floor((new Date(isoDate).getTime() - Date.now()) / 1000);
    return Math.max(0, diff);
  };

  const [attemptId, setAttemptId] = useState(challenge?.attemptId || '');
  const [destination, setDestination] = useState(challenge?.destination || '');
  const [deviceInfo, setDeviceInfo] = useState(challenge?.deviceInfo || null);
  const [otp, setOtp] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const [infoNotice, setInfoNotice] = useState('');
  const [cooldown, setCooldown] = useState(challenge?.cooldownSeconds ?? 60);
  const [expiresIn, setExpiresIn] = useState(() => calcSecondsUntil(challenge?.expiresAt, 600));
  const [isLocked, setIsLocked] = useState(false);
  const [attemptsRemaining, setAttemptsRemaining] = useState(3);

  useEffect(() => {
    if (!challenge) return;
    setAttemptId(challenge.attemptId || '');
    setDestination(challenge.destination || '');
    setDeviceInfo(challenge.deviceInfo || null);
    setCooldown(challenge.cooldownSeconds ?? 60);
    setExpiresIn(calcSecondsUntil(challenge.expiresAt, 600));
    setOtp('');
    setError('');
    setInfoNotice('');
    setIsLocked(false);
    setAttemptsRemaining(3);
  }, [challenge]);

  useEffect(() => {
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      setExpiresIn((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !verifying && !sendingOtp) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [verifying, sendingOtp, onClose]);

  const handleResend = async () => {
    if (cooldown > 0 || sendingOtp || verifying || !attemptId) return;
    try {
      setSendingOtp(true);
      setError('');
      setInfoNotice('');
      const res = await securityAPI.requestChromeOTP({ attemptId });
      if (res?.success) {
        setDestination(res.destination || destination);
        setCooldown(res.cooldownSeconds ?? 60);
        setExpiresIn(calcSecondsUntil(res.expiresAt, 600));
        setIsLocked(false);
        setAttemptsRemaining(3);
        setOtp('');
        setInfoNotice(res.message || t('deviceSecurity.otpSentTo'));
      }
    } catch (err) {
      if (err.code === 'OTP_COOLDOWN_ACTIVE') {
        setCooldown(err.data?.remainingSeconds || 30);
        setError(err.message || t('common.somethingWentWrong'));
      } else if (err.code === 'MOBILE_TIME_RESTRICTED') {
        setError(err.message);
      } else {
        setError(err.message || t('common.somethingWentWrong'));
      }
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerify = async (e) => {
    if (e) e.preventDefault();
    if (!otp || otp.trim().length !== 6) {
      setError(t('deviceSecurity.otpIncomplete'));
      return;
    }

    try {
      setVerifying(true);
      setError('');
      setInfoNotice('');
      const res = await securityAPI.verifyChromeOTP({
        attemptId,
        otp: otp.trim()
      });

      if (res?.success && res.token) {
        onVerified(res);
      } else {
        throw new Error(res?.message || t('common.somethingWentWrong'));
      }
    } catch (err) {
      if (err.code === 'OTP_LOCKED') {
        setIsLocked(true);
        setAttemptsRemaining(0);
        setError(err.message || t('deviceSecurity.otpLockedNotice'));
      } else if (err.code === 'OTP_EXPIRED') {
        setExpiresIn(0);
        setError(err.message || t('deviceSecurity.otpExpiredNotice'));
      } else if (err.code === 'OTP_DEVICE_MISMATCH') {
        setError(err.message || t('deviceSecurity.otpDeviceMismatchNotice'));
      } else if (err.code === 'INVALID_OTP') {
        const remaining = err.data?.remainingAttempts ?? 0;
        setAttemptsRemaining(remaining);
        setError(err.message || t('deviceSecurity.attemptsLeft', { count: remaining }));
      } else {
        setError(err.message || t('common.somethingWentWrong'));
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
    <div
      className="vylo-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chrome-otp-modal-title"
    >
      <div className="vylo-modal-card" style={{ maxWidth: '480px' }}>
        <div className="vylo-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="vylo-modal-badge">
              <KeyRound size={20} />
            </div>
            <div>
              <h3 id="chrome-otp-modal-title" style={{ margin: 0, fontSize: '1.08rem', color: 'var(--text-primary)' }}>
                {t('deviceSecurity.chromeOtpTitle')}
              </h3>
              <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                {t('deviceSecurity.chromeOtpSubtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="vylo-modal-close"
            onClick={onClose}
            disabled={verifying || sendingOtp}
            aria-label={t('common.close')}
          >
            <X size={18} />
          </button>
        </div>

        <div className="vylo-modal-body">
          <div className="vylo-security-box">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <ShieldCheck size={16} color="var(--brand-primary)" />
              <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                {t('deviceSecurity.chromeSecurityBoxTitle')}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: '1.45' }}>
              {t('deviceSecurity.chromeSecurityBoxDesc')}
            </p>
            {deviceInfo && (
              <div
                style={{
                  marginTop: '10px',
                  paddingTop: '8px',
                  borderTop: '1px solid var(--border-color)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '0.78rem',
                  color: 'var(--text-muted)'
                }}
              >
                <Laptop size={14} color="#3ea6ff" />
                <span>
                  {t('deviceSecurity.detectedDevice')}:{' '}
                  <strong style={{ color: 'var(--text-primary)' }}>
                    {deviceInfo.browser || deviceInfo.browserName} • {deviceInfo.os} ({deviceInfo.deviceType})
                  </strong>
                </span>
              </div>
            )}
          </div>

          <form onSubmit={handleVerify}>
            {destination && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  marginBottom: '14px',
                  fontSize: '0.85rem',
                  color: 'var(--text-primary)'
                }}
              >
                <Mail size={16} color="#3ea6ff" />
                <span>
                  {t('deviceSecurity.otpSentTo')} <strong style={{ color: 'var(--text-primary)' }}>{destination}</strong>
                </span>
              </div>
            )}

            <div style={{ marginBottom: '14px' }}>
              <label
                htmlFor="chrome-otp-input"
                style={{
                  display: 'block',
                  fontSize: '0.84rem',
                  fontWeight: 500,
                  color: 'var(--text-secondary)',
                  marginBottom: '8px'
                }}
              >
                {t('deviceSecurity.otpInputLabel')}
              </label>
              <input
                id="chrome-otp-input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                disabled={isLocked || verifying || expiresIn === 0}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="• • • • • •"
                className="vylo-otp-single-input"
                autoFocus
              />
            </div>

            {infoNotice && (
              <div
                className="alert alert-success"
                style={{ marginBottom: '14px', padding: '10px 12px', fontSize: '0.82rem' }}
              >
                <ShieldCheck size={16} className="alert-icon" />
                <span>{infoNotice}</span>
              </div>
            )}

            {error && (
              <div
                className="alert alert-error"
                style={{ marginBottom: '14px', padding: '10px 12px', fontSize: '0.82rem' }}
                role="alert"
              >
                <AlertTriangle size={16} className="alert-icon" />
                <span>{error}</span>
              </div>
            )}

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '0.8rem',
                color: 'var(--text-muted)',
                marginBottom: '16px',
                flexWrap: 'wrap',
                gap: '8px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Clock size={14} />
                <span>
                  {t('language.expiresIn')}{' '}
                  <strong style={{ color: expiresIn < 60 ? '#ef4444' : 'var(--text-primary)' }}>
                    {formatTime(expiresIn)}
                  </strong>
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Lock size={14} />
                <span>{t('deviceSecurity.attemptsLeft', { count: attemptsRemaining })}</span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn-outline"
                onClick={handleResend}
                disabled={cooldown > 0 || sendingOtp || verifying}
                style={{ flex: 1, justifyContent: 'center' }}
              >
                <RefreshCw size={15} className={sendingOtp ? 'animate-spin' : ''} />
                <span>
                  {cooldown > 0
                    ? t('deviceSecurity.resendIn', { seconds: cooldown })
                    : sendingOtp
                    ? t('language.sendingCode')
                    : t('deviceSecurity.resendOtp')}
                </span>
              </button>

              <button
                type="submit"
                className="btn-primary"
                disabled={otp.length !== 6 || verifying || sendingOtp || isLocked || expiresIn === 0}
                style={{ flex: 1.4, width: 'auto', padding: '10px 14px', fontSize: '0.9rem' }}
              >
                <KeyRound size={16} />
                <span>
                  {verifying ? t('deviceSecurity.verifyingOtp') : t('deviceSecurity.verifyAndSignIn')}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default ChromeOTPModal;
