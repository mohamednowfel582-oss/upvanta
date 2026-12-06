import React, { useEffect, useRef, useState } from 'react';
import { Loader2, ShieldCheck, Clock } from 'lucide-react';
import { Link, useNavigate } from '../Router';
import { authAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { Alert } from '../components/Alert';
import { ChromeOTPModal } from '../components/ChromeOTPModal';
import { UpvantaLogo } from '../components/UpvantaLogo';

export const GoogleAuthCallback = () => {
  const { establishAuthenticatedSession, completeChromeLogin } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [status, setStatus] = useState('exchanging'); // 'exchanging' | 'chrome_otp' | 'error'
  const [error, setError] = useState('');
  const [mobileRestriction, setMobileRestriction] = useState(null);
  const [chromeChallenge, setChromeChallenge] = useState(null);
  const exchangedRef = useRef(false);

  useEffect(() => {
    if (exchangedRef.current) return;
    exchangedRef.current = true;

    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const oauthError = params.get('oauthError') || params.get('error');

    if (oauthError) {
      setStatus('error');
      setError(oauthError);
      return;
    }

    if (!code) {
      setStatus('error');
      setError('Missing Google authentication exchange code.');
      return;
    }

    const completeExchange = async () => {
      try {
        const res = await authAPI.exchangeGoogleCode(code);

        if (res?.requiresOTP || res?.otpRequired) {
          setChromeChallenge({
            ...res,
            identifier: res.destination || 'Google Account'
          });
          setStatus('chrome_otp');
          return;
        }

        if (res?.success && res?.token) {
          const authRes = establishAuthenticatedSession(res);
          if (authRes?.mustChangePassword) {
            navigate('/change-password', { replace: true });
          } else {
            navigate('/', { replace: true });
          }
          return;
        }

        setStatus('error');
        setError(res?.message || 'Could not complete Google authentication.');
      } catch (err) {
        if (err.code === 'MOBILE_TIME_RESTRICTED') {
          setMobileRestriction({
            message: err.message,
            permittedWindow: err.data?.permittedWindow || '10:00 AM to 01:00 PM IST',
            currentISTTime: err.data?.currentISTTime || ''
          });
        }
        setStatus('error');
        setError(err.message || 'Google authentication failed.');
      }
    };

    completeExchange();
  }, [establishAuthenticatedSession, navigate]);

  const handleChromeOtpVerified = (verifiedRes) => {
    setChromeChallenge(null);
    const authRes = completeChromeLogin(verifiedRes);
    if (authRes?.mustChangePassword) {
      navigate('/change-password', { replace: true });
    } else {
      navigate('/', { replace: true });
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card" style={{ textAlign: 'center' }}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
          <UpvantaLogo size="lg" variant="light" />
        </div>

        {status === 'exchanging' && (
          <div style={{ padding: '24px 0' }}>
            <Loader2 size={32} className="animate-spin" style={{ margin: '0 auto 14px', color: 'var(--brand-primary)' }} />
            <h1 className="auth-title" style={{ fontSize: '1.3rem' }}>{t('auth.completingGoogle')}</h1>
            <p className="auth-subtitle">{t('auth.verifyingSessionSecurity')}</p>
          </div>
        )}

        {status === 'chrome_otp' && (
          <div style={{ padding: '16px 0' }}>
            <ShieldCheck size={32} style={{ margin: '0 auto 12px', color: 'var(--brand-primary)' }} />
            <h1 className="auth-title" style={{ fontSize: '1.25rem' }}>{t('deviceSecurity.chromeOtpTitle')}</h1>
            <p className="auth-subtitle">{t('deviceSecurity.chromeOtpSubtitle')}</p>
          </div>
        )}

        {status === 'error' && (
          <div>
            <h1 className="auth-title" style={{ fontSize: '1.3rem', marginBottom: 14 }}>Google Sign-In Failed</h1>
            {error && <Alert type="error" message={error} />}
            {mobileRestriction && (
              <div className="vylo-mobile-window-box" style={{ textAlign: 'left', marginTop: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 4 }}>
                  <Clock size={16} />
                  <span>{t('deviceSecurity.mobileRestrictedTitle')}</span>
                </div>
                <div style={{ fontSize: '0.82rem' }}>{mobileRestriction.permittedWindow}</div>
              </div>
            )}
            <Link to="/login" className="btn-primary" style={{ marginTop: 20, justifyContent: 'center' }}>
              {t('auth.backToLogin')}
            </Link>
          </div>
        )}
      </div>

      {chromeChallenge && (
        <ChromeOTPModal
          challenge={chromeChallenge}
          onVerified={handleChromeOtpVerified}
          onClose={() => {
            setChromeChallenge(null);
            navigate('/login', { replace: true });
          }}
        />
      )}
    </div>
  );
};
