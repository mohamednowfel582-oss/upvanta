import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { authAPI, buildApiUrl } from '../services/api';
import { useLanguage } from '../context/LanguageContext';

/**
 * Official Google Identity-compliant "Continue with Google" button
 * Includes "OR" divider, loading spinner, double-click prevention, and graceful config checks.
 */
export const GoogleAuthButton = ({ mode = 'login', disabled = false, onError }) => {
  const { t } = useLanguage();
  const [redirecting, setRedirecting] = useState(false);

  const isBusy = disabled || redirecting;

  const handleGoogleClick = async () => {
    if (isBusy) return;
    try {
      setRedirecting(true);
      if (onError) onError('');

      const status = await authAPI.getGoogleStatus();
      if (!status?.configured) {
        setRedirecting(false);
        if (onError) {
          onError(t('auth.googleNotConfigured'));
        }
        return;
      }

      const authUrl = buildApiUrl(`/auth/google?mode=${encodeURIComponent(mode)}`);
      window.location.assign(authUrl);
    } catch (err) {
      setRedirecting(false);
      if (onError) {
        onError(err.message || t('auth.googleStartFailed'));
      }
    }
  };

  return (
    <div className="auth-oauth-section">
      <div className="auth-or-divider" role="separator" aria-label={t('auth.orDivider')}>
        <span>{t('auth.orDivider')}</span>
      </div>

      <button
        type="button"
        onClick={handleGoogleClick}
        disabled={isBusy}
        className="btn-google-oauth"
        aria-busy={redirecting}
      >
        {redirecting ? (
          <>
            <Loader2 size={18} className="animate-spin" />
            <span>{t('auth.redirectingToGoogle')}</span>
          </>
        ) : (
          <>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.3 0 6.08-1.09 8.105-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.225 1.18-3.25 0-6.01-2.19-7-5.14H1.01v3.14C3.05 21.2 7.21 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5 14.03c-.25-.74-.39-1.53-.39-2.34 0-.81.14-1.6.39-2.34V6.21H1.01A11.96 11.96 0 0 0 0 11.69c0 1.93.46 3.76 1.01 5.48L5 14.03Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.8 1.01 6.86L5 10c.99-2.95 3.75-5.25 7-5.25Z"
              />
            </svg>
            <span>{t('auth.continueWithGoogle')}</span>
          </>
        )}
      </button>
    </div>
  );
};
