import React, { useState, useEffect } from 'react';
import { Mail, Lock, Eye, EyeOff, ArrowRight, Loader2, Clock } from 'lucide-react';
import { Link, useNavigate } from '../Router';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { authAPI } from '../services/api';
import { Alert } from '../components/Alert';
import { ChromeOTPModal } from '../components/ChromeOTPModal';
import { GoogleAuthButton } from '../components/GoogleAuthButton';
import { UpvantaLogo } from '../components/UpvantaLogo';

export const Login = () => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [mobileRestriction, setMobileRestriction] = useState(null);
  const [chromeChallenge, setChromeChallenge] = useState(null);

  const { login, completeChromeLogin, sessionNotice, clearSessionNotice } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  useEffect(() => {
    if (sessionNotice) {
      setInfo(sessionNotice);
      clearSessionNotice();
    }
  }, [sessionNotice, clearSessionNotice]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthErr = params.get('oauthError');
    if (oauthErr) {
      setError(oauthErr);
    }
  }, []);

  const finishAuthenticatedRedirect = (result) => {
    if (result?.mustChangePassword) {
      setInfo(result.message);
      setTimeout(() => {
        navigate('/change-password');
      }, 600);
    } else {
      navigate('/');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setMobileRestriction(null);

    if (!identifier.trim()) {
      setError(t('auth.errIdentifierRequired'));
      return;
    }

    if (!password) {
      setError(t('auth.errPasswordRequired'));
      return;
    }

    setLoading(true);

    try {
      const result = await login(identifier.trim(), password);

      if (result?.requiresOTP || result?.otpRequired) {
        setChromeChallenge(result);
        return;
      }

      finishAuthenticatedRedirect(result);
    } catch (err) {
      if (err.code === 'MOBILE_TIME_RESTRICTED') {
        setMobileRestriction({
          message: err.message,
          permittedWindow: err.data?.permittedWindow || '10:00 AM to 01:00 PM IST',
          currentISTTime: err.data?.currentISTTime || '',
          timezone: err.data?.timezone || 'Asia/Kolkata'
        });
      } else {
        setError(err.message || t('common.somethingWentWrong'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleChromeOtpVerified = (verifyResponse) => {
    const authResult = completeChromeLogin(verifyResponse);
    setChromeChallenge(null);
    if (authResult?.success) {
      finishAuthenticatedRedirect(authResult);
    }
  };

  const handleDevResetMohamed = async () => {
    try {
      setLoading(true);
      await authAPI.devResetPassword('mohamednowfel582@vylo.com', 'Password123');
      setIdentifier('mohamednowfel582@vylo.com');
      setPassword('Password123');
      setInfo("Mohamed's password has been reset to Password123. Click Sign In to continue.");
      setError('');
    } catch (err) {
      setError(err.message || 'Failed to reset development password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
            <UpvantaLogo size="lg" variant="light" />
          </div>
          <h1 className="auth-title">{t('auth.signInTitle')}</h1>
          <p className="auth-subtitle">
            {t('auth.signInSubtitle')}
          </p>
        </div>

        {error && <Alert type="error" message={error} onClose={() => setError('')} />}
        {info && <Alert type="info" message={info} onClose={() => setInfo('')} />}

        {mobileRestriction && (
          <div className="vylo-mobile-window-box" role="alert">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: '#fbbf24', marginBottom: 6 }}>
              <Clock size={17} />
              <span>{t('deviceSecurity.mobileRestrictedTitle')}</span>
            </div>
            <p style={{ margin: '0 0 8px', fontSize: '0.86rem', color: '#fef3c7', lineHeight: 1.45 }}>
              {mobileRestriction.message}
            </p>
            <div style={{ fontSize: '0.8rem', color: '#fde68a', display: 'flex', flexDirection: 'column', gap: 3 }}>
              <div>
                <strong>{t('deviceSecurity.mobilePermittedWindow')}</strong> {mobileRestriction.permittedWindow}
              </div>
              {mobileRestriction.currentISTTime && (
                <div>
                  <strong>{t('deviceSecurity.mobileCurrentIst')}</strong> {mobileRestriction.currentISTTime}
                </div>
              )}
              <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>
                {t('deviceSecurity.mobilePolicyNote')}
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* Identifier Field */}
          <div className="form-group">
            <label className="form-label">{t('auth.identifierLabel')}</label>
            <div className="input-container">
              <Mail className="input-icon" size={18} />
              <input
                type="text"
                placeholder={t('auth.identifierPlaceholder')}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="form-input"
                autoComplete="username"
                disabled={loading}
                required
              />
            </div>
          </div>

          {/* Password Field */}
          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <label className="form-label" style={{ margin: 0 }}>{t('auth.passwordLabel')}</label>
              <Link
                to="/forgot-password"
                style={{
                  fontSize: '0.84rem',
                  color: '#3ea6ff',
                  fontWeight: 500
                }}
              >
                {t('auth.forgotPassword')}
              </Link>
            </div>
            <div className="input-container">
              <Lock className="input-icon" size={18} />
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder={t('auth.passwordPlaceholder')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="form-input"
                autoComplete="current-password"
                disabled={loading}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="password-toggle-btn"
                aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn-primary"
            disabled={loading}
            style={{ marginTop: 24 }}
          >
            {loading ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span>{t('auth.signingIn')}</span>
              </>
            ) : (
              <>
                <span>{t('auth.signInBtn')}</span>
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>

        <GoogleAuthButton mode="login" disabled={loading} onError={setError} />

        <div style={{ marginTop: 24, textAlign: 'center', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
          {t('auth.noAccount')}{' '}
          <Link to="/register" style={{ color: 'var(--brand-red)', fontWeight: 600 }}>
            {t('auth.createAccount')}
          </Link>
        </div>

        {/* Development Helper Box */}
        {(import.meta.env.DEV || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') && (
          <div
            style={{
              marginTop: 20,
              padding: '12px 14px',
              borderRadius: 10,
              background: 'var(--bg-elevated)',
              border: '1px dashed var(--border-color)',
              fontSize: '0.8rem',
              color: 'var(--text-muted)',
              textAlign: 'left'
            }}
          >
            <div style={{ fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
              🛠️ Local Development Accounts
            </div>
            <div>• Alex Johnson: <code>alex@vylo.com</code> (Password: <code>Password123</code>)</div>
            <div>• Mohamed Nowfel: <code>mohamednowfel582@vylo.com</code> (Password: <code>Password123</code>)</div>
            <button
              type="button"
              onClick={handleDevResetMohamed}
              disabled={loading}
              style={{
                marginTop: 8,
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                padding: '4px 10px',
                borderRadius: 6,
                fontSize: '0.75rem',
                cursor: 'pointer'
              }}
            >
              Reset Mohamed's Password to Password123
            </button>
          </div>
        )}
      </div>

      {chromeChallenge && (
        <ChromeOTPModal
          challenge={chromeChallenge}
          onVerified={handleChromeOtpVerified}
          onClose={() => setChromeChallenge(null)}
        />
      )}
    </div>
  );
};
