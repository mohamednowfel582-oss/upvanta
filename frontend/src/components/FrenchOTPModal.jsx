import React, { useState, useEffect, useRef } from 'react';
import { X, Mail, ShieldCheck, AlertTriangle, RefreshCw, KeyRound, Lock, Clock } from 'lucide-react';
import { languageAPI } from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import { useNavigate } from '../Router';

export const FrenchOTPModal = ({
  user,
  isAuthenticated,
  authRequiredOnly = false,
  onVerified,
  onClose
}) => {
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [otp, setOtp] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const [destination, setDestination] = useState(user?.email || '');
  const [cooldown, setCooldown] = useState(60);
  const [expiresIn, setExpiresIn] = useState(600); // 10 minutes
  const [isLocked, setIsLocked] = useState(false);
  const [attemptsRemaining, setAttemptsRemaining] = useState(3);

  const initiatedRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Automatically request OTP when modal opens for authenticated user
  useEffect(() => {
    if (authRequiredOnly || !isAuthenticated) return;
    if (initiatedRef.current) return;
    initiatedRef.current = true;

    const requestCode = async () => {
      try {
        setSendingOtp(true);
        setError('');
        const res = await languageAPI.requestFrenchOTP();
        if (isMountedRef.current && res?.success) {
          setDestination(res.destination || user?.email || '');
          setCooldown(res.cooldownSeconds || 60);
          setExpiresIn(600);
        }
      } catch (err) {
        if (isMountedRef.current) {
          if (err.code === 'OTP_COOLDOWN_ACTIVE') {
            setCooldown(err.data?.remainingSeconds || 30);
          } else {
            setError(err.message || t('common.somethingWentWrong'));
          }
        }
      } finally {
        if (isMountedRef.current) setSendingOtp(false);
      }
    };

    requestCode();
  }, [authRequiredOnly, isAuthenticated, user?.email, t]);

  // Countdown timers for expiry (10m) & resend cooldown (60s)
  useEffect(() => {
    if (authRequiredOnly || !isAuthenticated) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      setExpiresIn((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [authRequiredOnly, isAuthenticated]);

  const handleResend = async () => {
    if (cooldown > 0 || sendingOtp || verifying) return;
    try {
      setSendingOtp(true);
      setError('');
      setIsLocked(false);
      setAttemptsRemaining(3);
      const res = await languageAPI.requestFrenchOTP();
      if (res?.success) {
        setDestination(res.destination || user?.email || '');
        setCooldown(res.cooldownSeconds || 60);
        setExpiresIn(600);
        setOtp('');
      }
    } catch (err) {
      if (err.code === 'OTP_COOLDOWN_ACTIVE') {
        setCooldown(err.data?.remainingSeconds || 30);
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
      setError(t('language.otpIncompleteError'));
      return;
    }

    try {
      setVerifying(true);
      setError('');
      const res = await languageAPI.verifyFrenchOTP(otp.trim());
      if (res?.success && res.language === 'fr') {
        onVerified(res);
      } else {
        throw new Error(res?.message || t('common.somethingWentWrong'));
      }
    } catch (err) {
      if (err.code === 'OTP_LOCKED') {
        setIsLocked(true);
        setAttemptsRemaining(0);
        setError(t('language.otpLockedError'));
      } else if (err.code === 'OTP_EXPIRED') {
        setExpiresIn(0);
        setError(t('language.otpExpiredError'));
      } else if (err.code === 'INVALID_OTP') {
        const remaining = err.data?.remainingAttempts ?? 0;
        setAttemptsRemaining(remaining);
        setError(t('language.otpInvalidError', { remaining }));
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
    <div className="vylo-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="french-otp-modal-title">
      <div className="vylo-modal-card" style={{ maxWidth: '470px' }}>
        <div className="vylo-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="vylo-modal-badge">
              <KeyRound size={20} />
            </div>
            <div>
              <h3 id="french-otp-modal-title" style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text-primary)' }}>
                {t('language.frenchModalTitle')}
              </h3>
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                {t('language.frenchModalSubtitle')}
              </p>
            </div>
          </div>
          <button type="button" className="vylo-modal-close" onClick={onClose} aria-label={t('common.close')}>
            <X size={18} />
          </button>
        </div>

        <div className="vylo-modal-body">
          <div className="vylo-security-box">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <ShieldCheck size={16} color="var(--brand-primary)" />
              <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                {t('language.frenchSecurityTitle')}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: '1.45' }}>
              {t('language.frenchSecurityDesc')}
            </p>
          </div>

          {authRequiredOnly || !isAuthenticated ? (
            <div>
              <div className="alert alert-warning" style={{ marginBottom: '16px' }}>
                <Lock size={16} className="alert-icon" />
                <span>{t('language.frenchRequiresAuth')}</span>
              </div>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ flex: 1 }}
                  onClick={() => {
                    onClose();
                    navigate('/login');
                  }}
                >
                  {t('common.signInToContinue')}
                </button>
                <button type="button" className="btn-outline" onClick={onClose}>
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleVerify}>
              {destination && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px', fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                  <Mail size={16} color="var(--text-muted)" />
                  <span>
                    {t('language.codeSentTo')} <strong style={{ color: 'var(--text-primary)' }}>{destination}</strong>
                  </span>
                </div>
              )}

              <div style={{ marginBottom: '14px' }}>
                <label
                  htmlFor="french-otp-input"
                  style={{ display: 'block', fontSize: '0.84rem', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '8px' }}
                >
                  {t('language.enterOtpLabel')}
                </label>
                <input
                  id="french-otp-input"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otp}
                  disabled={isLocked || verifying}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="• • • • • •"
                  className="vylo-otp-single-input"
                  autoFocus
                />
              </div>

              {error && (
                <div className="alert alert-error" style={{ marginBottom: '14px', padding: '10px 12px', fontSize: '0.82rem' }}>
                  <AlertTriangle size={16} className="alert-icon" />
                  <span>{error}</span>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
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
                  <span>{t('language.attemptsRemaining', { count: attemptsRemaining })}</span>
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
                      ? t('language.resendIn', { seconds: cooldown })
                      : sendingOtp
                      ? t('language.sendingCode')
                      : t('language.resendCode')}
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
                    {verifying
                      ? t('language.verifying')
                      : sendingOtp
                      ? t('language.sendingCode')
                      : t('language.verifyAndSwitch')}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default FrenchOTPModal;
