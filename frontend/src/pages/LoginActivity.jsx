import React, { useEffect } from 'react';
import { Activity, ArrowLeft, ShieldCheck } from 'lucide-react';
import { Link, useNavigate } from '../Router';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { LoginActivitySection } from '../components/security/LoginActivitySection';

export const LoginActivity = () => {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      navigate('/login');
    }
  }, [authLoading, isAuthenticated, navigate]);

  if (authLoading || !isAuthenticated) {
    return null;
  }

  return (
    <div className="page-wrapper" style={{ maxWidth: 1080, margin: '24px auto' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          marginBottom: 24
        }}
      >
        <div>
          <h1 style={{ fontSize: '1.7rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 10 }}>
            <Activity size={26} color="#3ea6ff" />
            <span>{t('deviceSecurity.loginActivityTitle')}</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: 4 }}>
            {t('deviceSecurity.loginActivitySubtitle')}
          </p>
        </div>

        <Link to="/account" className="btn-secondary">
          <ArrowLeft size={16} />
          <ShieldCheck size={16} color="#4ade80" />
          <span>{t('deviceSecurity.backToSecurity')}</span>
        </Link>
      </div>

      <LoginActivitySection limit={100} />
    </div>
  );
};

export default LoginActivity;
