import React, { useState, useEffect } from 'react';
import { Mail, Smartphone, Lock, User, Eye, EyeOff, ArrowRight, Loader2 } from 'lucide-react';
import { Link, useNavigate } from '../Router';
import { useLanguage } from '../context/LanguageContext';
import { authAPI } from '../services/api';
import { Alert } from '../components/Alert';
import { GoogleAuthButton } from '../components/GoogleAuthButton';
import { UpvantaLogo } from '../components/UpvantaLogo';

export const Register = () => {
  const { t } = useLanguage();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const navigate = useNavigate();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthErr = params.get('oauthError');
    if (oauthErr) {
      setError(oauthErr);
    }
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!name.trim() || !email.trim() || !password) {
      setError(t('auth.errFillAllRequired'));
      return;
    }

    if (password.length < 6) {
      setError(t('auth.errPasswordMin'));
      return;
    }

    setLoading(true);

    try {
      await authAPI.register({
        name: name.trim(),
        email: email.trim(),
        mobile: mobile.trim() || undefined,
        password
      });

      setSuccess('Account created successfully! Redirecting to login...');
      setTimeout(() => {
        navigate('/login');
      }, 1200);
    } catch (err) {
      setError(err.message || 'Registration failed.');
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
          <h1 className="auth-title">{t('auth.registerTitle')}</h1>
          <p className="auth-subtitle">
            {t('auth.registerSubtitle')}
          </p>
        </div>

        {error && <Alert type="error" message={error} onClose={() => setError('')} />}
        {success && <Alert type="success" message={success} />}

        <form onSubmit={handleSubmit}>
          {/* Full Name */}
          <div className="form-group">
            <label className="form-label">{t('auth.fullNameLabel')}</label>
            <div className="input-container">
              <User className="input-icon" size={18} />
              <input
                type="text"
                placeholder={t('auth.fullNamePlaceholder')}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="form-input"
                disabled={loading}
                required
              />
            </div>
          </div>

          {/* Email */}
          <div className="form-group">
            <label className="form-label">{t('auth.emailLabel')}</label>
            <div className="input-container">
              <Mail className="input-icon" size={18} />
              <input
                type="email"
                placeholder={t('auth.emailPlaceholder')}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="form-input"
                disabled={loading}
                required
              />
            </div>
          </div>

          {/* Mobile (Optional) */}
          <div className="form-group">
            <label className="form-label">{t('auth.mobileLabel')}</label>
            <div className="input-container">
              <Smartphone className="input-icon" size={18} />
              <input
                type="tel"
                placeholder={t('auth.mobilePlaceholder')}
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                className="form-input"
                disabled={loading}
              />
            </div>
          </div>

          {/* Password */}
          <div className="form-group">
            <label className="form-label">{t('auth.passwordLabel')} *</label>
            <div className="input-container">
              <Lock className="input-icon" size={18} />
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder={t('auth.passwordMinPlaceholder')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="form-input"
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
                <span>{t('auth.creatingAccount')}</span>
              </>
            ) : (
              <>
                <span>{t('auth.registerBtn')}</span>
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>

        <GoogleAuthButton mode="register" disabled={loading} onError={setError} />

        <div style={{ marginTop: 24, textAlign: 'center', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
          {t('auth.alreadyHaveAccount')}{' '}
          <Link to="/login" style={{ color: 'var(--brand-red)', fontWeight: 600 }}>
            {t('auth.signInBtn')}
          </Link>
        </div>
      </div>
    </div>
  );
};
