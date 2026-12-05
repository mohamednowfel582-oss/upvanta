import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  KeyRound,
  History,
  Laptop,
  Globe,
  Mail,
  Smartphone,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  User,
  Activity
} from 'lucide-react';
import { Link, useNavigate } from '../Router';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { authAPI } from '../services/api';
import { Alert } from '../components/Alert';
import { LanguageSelector } from '../components/LanguageSelector';
import { LanguageHistory } from '../components/LanguageHistory';
import { DeviceSecuritySection } from '../components/security/DeviceSecuritySection';
import { LoginActivitySection } from '../components/security/LoginActivitySection';

export const AccountSecurity = () => {
  const { user, isAuthenticated, loading: authLoading, mustChangePassword } = useAuth();
  const { t, language } = useLanguage();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const fetchHistory = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await authAPI.getPasswordResetHistory();
      if (res.success && Array.isArray(res.history)) {
        setHistory(res.history);
      }
    } catch (err) {
      if (err.status === 401 || err.code === 'SESSION_REVOKED') return;
      setError(err.message || t('common.somethingWentWrong'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    fetchHistory();
  }, [authLoading, isAuthenticated]);

  const formatDate = (isoString) => {
    if (!isoString) return t('common.na');
    const date = new Date(isoString);
    return date.toLocaleString(language || 'en', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'VERIFIED':
        return <span className="badge badge-verified"><CheckCircle2 size={12} /> {t('language.statusVerified')}</span>;
      case 'PENDING':
        return <span className="badge badge-pending"><AlertTriangle size={12} /> Pending</span>;
      case 'FAILED':
        return <span className="badge badge-failed"><AlertTriangle size={12} /> {t('language.statusFailed')}</span>;
      case 'EXPIRED':
        return <span className="badge badge-expired">{t('language.statusExpired')}</span>;
      case 'LOCKED':
        return <span className="badge badge-locked">{t('language.statusLocked')}</span>;
      default:
        return <span className="badge badge-expired">{status}</span>;
    }
  };

  return (
    <div className="page-wrapper" style={{ maxWidth: 1000, margin: '24px auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldCheck size={28} color="#4ade80" />
            <span>{t('security.pageTitle')}</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: 4 }}>
            {t('security.pageSubtitle')}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Link to="/login-activity" className="btn-outline">
            <Activity size={16} color="#3ea6ff" />
            <span>{t('deviceSecurity.viewLoginActivity')}</span>
          </Link>
          <Link to="/change-password" className="btn-secondary">
            <KeyRound size={16} />
            <span>{t('security.changePasswordBtn')}</span>
          </Link>
        </div>
      </div>

      {mustChangePassword && (
        <div style={{ marginBottom: 24 }}>
          <Alert
            type="warning"
            title={t('security.mandatoryAlertTitle')}
            message={t('security.mandatoryAlertMsg')}
          />
        </div>
      )}

      {/* User Security Summary Card */}
      <div
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-color)',
          borderRadius: 16,
          padding: '24px 28px',
          marginBottom: 28,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 20
        }}
      >
        <div>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>
            {t('security.channelAccount')}
          </div>
          <div style={{ fontSize: '1.15rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <User size={18} color="var(--brand-red)" />
            <span>{user?.name || t('nav.creator')}</span>
          </div>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: 4 }}>
            {t('security.channelPrefix')} {user?.channelName || `@${(user?.name || 'creator').toLowerCase().replace(/\s+/g, '')}`}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>
            {t('security.registeredChannels')}
          </div>
          <div style={{ fontSize: '0.92rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Mail size={15} color="#3ea6ff" />
            <span>{user?.email || t('common.na')}</span>
          </div>
          <div style={{ fontSize: '0.92rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
            <Smartphone size={15} color="#4ade80" />
            <span>{user?.mobile || t('security.noMobileLinked')}</span>
          </div>
        </div>

        <div>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>
            {t('security.credentialStatus')}
          </div>
          <div>
            {mustChangePassword ? (
              <span className="badge badge-failed" style={{ fontSize: '0.82rem' }}>
                {t('security.tempPasswordActive')}
              </span>
            ) : (
              <span className="badge badge-verified" style={{ fontSize: '0.82rem' }}>
                {t('security.securedPassword')}
              </span>
            )}
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 6 }}>
            {t('security.policyCooldown')}
          </div>
        </div>
      </div>

      {/* Module 6: Current Device, Policy, Trusted Devices & Active Sessions */}
      <div id="devices-sessions">
        <DeviceSecuritySection />
      </div>

      {/* Module 6: Login Activity Preview */}
      <LoginActivitySection limit={10} />

      {/* Module 5: Language Preferences Card */}
      <div
        id="language-preferences"
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-color)',
          borderRadius: 16,
          padding: '24px 28px',
          marginBottom: 28
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <Globe size={20} color="#3ea6ff" />
          <h2 style={{ fontSize: '1.2rem', fontWeight: 700, margin: 0 }}>{t('language.title')}</h2>
        </div>
        <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginBottom: 16 }}>
          {t('language.subtitle')} {t('language.profileSyncedHint')}
        </p>

        <LanguageSelector variant="settings" />
      </div>

      {/* Module 5: Language Switch History Section */}
      <LanguageHistory />

      {/* Password Reset History Section */}
      <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <History size={20} color="var(--brand-red)" />
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>{t('security.resetHistoryTitle')}</h2>
        </div>

        <button
          onClick={fetchHistory}
          disabled={loading}
          className="btn-outline"
          style={{ padding: '6px 12px', fontSize: '0.82rem' }}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          <span>{t('security.refreshAudit')}</span>
        </button>
      </div>

      {error && <Alert type="error" message={error} onClose={() => setError('')} />}

      <div className="security-table-container">
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-secondary)' }}>
            <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 12px' }} />
            <div>{t('security.loadingAudit')}</div>
          </div>
        ) : history.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-secondary)' }}>
            <ShieldCheck size={36} color="#4ade80" style={{ margin: '0 auto 12px' }} />
            <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)' }}>{t('security.noResetsTitle')}</h3>
            <p style={{ fontSize: '0.88rem', marginTop: 6, color: 'var(--text-muted)' }}>
              {t('security.noResetsDesc')}
            </p>
          </div>
        ) : (
          <table className="security-table">
            <thead>
              <tr>
                <th>{t('security.colReqTime')}</th>
                <th>{t('security.colStatus')}</th>
                <th>Completion</th>
                <th>{t('security.colMethod')}</th>
                <th>{t('security.colIp')}</th>
                <th>OS / {t('security.colDevice')}</th>
                <th>{t('security.colDetails')}</th>
              </tr>
            </thead>
            <tbody>
              {history.map((record) => (
                <tr key={record._id || Math.random()}>
                  <td style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                    {formatDate(record.requestTimestamp)}
                  </td>
                  <td>{getStatusBadge(record.verificationStatus)}</td>
                  <td>
                    <span className={`badge ${record.completionStatus === 'COMPLETED' ? 'badge-verified' : 'badge-neutral'}`} style={{ fontSize: '0.74rem' }}>
                      {record.completionStatus || record.verificationStatus}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {record.resetMethod === 'EMAIL' ? (
                        <Mail size={15} color="#3ea6ff" />
                      ) : (
                        <Smartphone size={15} color="#4ade80" />
                      )}
                      <span>{record.resetMethod}</span>
                    </div>
                  </td>
                  <td style={{ fontFamily: 'monospace', fontSize: '0.85rem' }}>
                    {record.ipAddress || '127.0.0.1'}
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Laptop size={14} color="var(--text-muted)" />
                      <span>{record.browser || 'Browser'} • {record.os || 'OS'} ({record.device || 'Desktop'})</span>
                    </div>
                  </td>
                  <td style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', maxWidth: 260 }}>
                    {record.details || t('common.na')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
