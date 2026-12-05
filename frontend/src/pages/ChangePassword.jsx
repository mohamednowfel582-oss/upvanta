import React, { useState } from 'react';
import { Lock, Eye, EyeOff, ShieldCheck, ArrowRight, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useNavigate } from '../Router';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { authAPI } from '../services/api';
import { Alert } from '../components/Alert';

export const ChangePassword = () => {
  const { t } = useLanguage();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const { mustChangePassword, updatePasswordSuccess, isAuthenticated, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  // Wait for auth bootstrap before redirecting
  if (authLoading) {
    return null;
  }

  // Redirect to login if unauthenticated
  if (!isAuthenticated) {
    navigate('/login');
    return null;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!currentPassword) {
      setError('Please enter your current or temporary password.');
      return;
    }

    if (!newPassword) {
      setError('Please enter your new password.');
      return;
    }

    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }

    if (newPassword === currentPassword) {
      setError('Your new password must be different from your current/temporary password.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('New passwords do not match. Please re-enter.');
      return;
    }

    setLoading(true);

    try {
      const res = await authAPI.changePassword(currentPassword, newPassword);
      setSuccess(res.message || 'Password changed successfully!');
      updatePasswordSuccess();

      setTimeout(() => {
        navigate('/account');
      }, 1500);
    } catch (err) {
      setError(err.message || 'Failed to update password.');
    } finally {
      setLoading(false);
    }
  };

  // Simple password strength calculation
  const getPasswordStrength = (pass) => {
    if (!pass) return { score: 0, text: '', color: '' };
    let score = 0;
    if (pass.length >= 6) score++;
    if (pass.length >= 8) score++;
    if (/[A-Z]/.test(pass) && /[a-z]/.test(pass)) score++;
    if (/\d/.test(pass)) score++;
    if (/[^A-Za-z0-9]/.test(pass)) score++;

    if (score <= 2) return { score: 1, text: t('auth.strengthWeak'), color: '#ef4444' };
    if (score <= 4) return { score: 2, text: t('auth.strengthModerate'), color: '#f59e0b' };
    return { score: 3, text: t('auth.strengthStrong'), color: '#2ba640' };
  };

  const strength = getPasswordStrength(newPassword);

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <div
            style={{
              width: 50,
              height: 50,
              borderRadius: 12,
              background: 'rgba(43, 166, 64, 0.15)',
              color: '#4ade80',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px'
            }}
          >
            <ShieldCheck size={28} />
          </div>
          <h1 className="auth-title">{t('auth.changePasswordTitle')}</h1>
          <p className="auth-subtitle">
            {mustChangePassword
              ? t('auth.changePasswordRequiredSub')
              : t('auth.changePasswordOptionalSub')}
          </p>
        </div>

        {/* REQUIREMENT 11 banner: When mandatory change is active */}
        {mustChangePassword && (
          <div
            style={{
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              borderRadius: 10,
              padding: '12px 14px',
              color: '#f87171',
              fontSize: '0.88rem',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              marginBottom: 20
            }}
          >
            <AlertTriangle size={20} style={{ flexShrink: 0 }} />
            <div>
              <strong>Action Required:</strong> You signed in using a temporary password. Choose a new permanent password to secure your account.
            </div>
          </div>
        )}

        {error && <Alert type="error" message={error} onClose={() => setError('')} />}
        {success && <Alert type="success" message={success} />}

        <form onSubmit={handleSubmit}>
          {/* Current / Temporary Password */}
          <div className="form-group">
            <label className="form-label">
              {t('auth.currentPasswordLabel')}
            </label>
            <div className="input-container">
              <Lock className="input-icon" size={18} />
              <input
                type={showCurrent ? 'text' : 'password'}
                placeholder={t('auth.currentPasswordLabel')}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="form-input"
                autoComplete="current-password"
                disabled={loading}
                required
              />
              <button
                type="button"
                onClick={() => setShowCurrent(!showCurrent)}
                className="password-toggle-btn"
                aria-label={showCurrent ? t('auth.hidePassword') : t('auth.showPassword')}
              >
                {showCurrent ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {/* New Password */}
          <div className="form-group">
            <label className="form-label">{t('auth.newPasswordLabel')}</label>
            <div className="input-container">
              <Lock className="input-icon" size={18} />
              <input
                type={showNew ? 'text' : 'password'}
                placeholder={t('auth.passwordMinPlaceholder')}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="form-input"
                autoComplete="new-password"
                disabled={loading}
                required
              />
              <button
                type="button"
                onClick={() => setShowNew(!showNew)}
                className="password-toggle-btn"
                aria-label={showNew ? t('auth.hidePassword') : t('auth.showPassword')}
              >
                {showNew ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            {/* Password strength indicator */}
            {newPassword && (
              <div style={{ marginTop: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: 4 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>{t('auth.passwordLabel')}:</span>
                  <span style={{ color: strength.color, fontWeight: 600 }}>{strength.text}</span>
                </div>
                <div style={{ height: 4, background: '#333', borderRadius: 2, overflow: 'hidden' }}>
                  <div
                    style={{
                      height: '100%',
                      width: `${(strength.score / 3) * 100}%`,
                      background: strength.color,
                      transition: 'width 0.3s'
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Confirm New Password */}
          <div className="form-group">
            <label className="form-label">{t('auth.confirmPasswordLabel')}</label>
            <div className="input-container">
              <Lock className="input-icon" size={18} />
              <input
                type="password"
                placeholder={t('auth.confirmPasswordLabel')}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="form-input"
                autoComplete="new-password"
                disabled={loading}
                required
              />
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
                <span>{t('auth.updatingPasswordBtn')}</span>
              </>
            ) : (
              <>
                <span>{t('auth.updatePasswordBtn')}</span>
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
