import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Lock,
  Clock,
  Monitor,
  Smartphone,
  Tablet,
  MapPin
} from 'lucide-react';
import { securityAPI } from '../../services/api';
import { useLanguage } from '../../context/LanguageContext';
import { Alert } from '../Alert';

function DeviceIcon({ type }) {
  if (type === 'Mobile') return <Smartphone size={14} color="var(--text-muted)" />;
  if (type === 'Tablet') return <Tablet size={14} color="var(--text-muted)" />;
  return <Monitor size={14} color="var(--text-muted)" />;
}

export const LoginActivitySection = ({ limit = 50 }) => {
  const { t, language } = useLanguage();
  const [activities, setActivities] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchActivities = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await securityAPI.getLoginActivity({ limit, status: statusFilter });
      if (res?.success && Array.isArray(res.activities)) {
        setActivities(res.activities);
      }
    } catch (err) {
      if (err.status === 401 || err.code === 'SESSION_REVOKED') {
        return;
      }
      setError(err.message || t('common.somethingWentWrong'));
    } finally {
      setLoading(false);
    }
  }, [limit, statusFilter, t]);

  useEffect(() => {
    fetchActivities();
  }, [fetchActivities]);

  const formatTimestamp = (iso) => {
    if (!iso) return t('common.na');
    return new Date(iso).toLocaleString(language || 'en', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  const renderLoginStatus = (status) => {
    switch (status) {
      case 'SUCCESS':
        return (
          <span className="badge badge-verified">
            <CheckCircle2 size={12} /> {t('deviceSecurity.statusSuccess')}
          </span>
        );
      case 'BLOCKED':
        return (
          <span className="badge badge-locked">
            <ShieldAlert size={12} /> {t('deviceSecurity.statusBlocked')}
          </span>
        );
      case 'FAILED':
      default:
        return (
          <span className="badge badge-failed">
            <AlertTriangle size={12} /> {t('deviceSecurity.statusFailed')}
          </span>
        );
    }
  };

  const renderVerificationStatus = (status) => {
    switch (status) {
      case 'VERIFIED':
        return (
          <span className="badge badge-verified">
            <CheckCircle2 size={12} /> {t('deviceSecurity.verifyVerified')}
          </span>
        );
      case 'NOT_REQUIRED':
        return (
          <span className="badge badge-expired" style={{ color: '#93c5fd', borderColor: 'rgba(147, 197, 253, 0.35)' }}>
            {t('deviceSecurity.verifyNotRequired')}
          </span>
        );
      case 'OTP_PENDING':
        return (
          <span className="badge badge-pending">
            <Clock size={12} /> {t('deviceSecurity.verifyPending')}
          </span>
        );
      case 'OTP_FAILED':
        return (
          <span className="badge badge-failed">
            <AlertTriangle size={12} /> {t('deviceSecurity.verifyOtpFailed')}
          </span>
        );
      case 'LOCKED':
        return (
          <span className="badge badge-locked">
            <Lock size={12} /> {t('deviceSecurity.verifyLocked')}
          </span>
        );
      case 'EXPIRED':
        return (
          <span className="badge badge-expired">
            <Clock size={12} /> {t('deviceSecurity.verifyExpired')}
          </span>
        );
      case 'BLOCKED_TIME_WINDOW':
        return (
          <span className="badge badge-locked">
            <Clock size={12} /> {t('deviceSecurity.verifyTimeBlocked')}
          </span>
        );
      case 'INVALID_CREDENTIALS':
        return (
          <span className="badge badge-failed">{t('deviceSecurity.verifyInvalidCreds')}</span>
        );
      default:
        return <span className="badge badge-expired">{status}</span>;
    }
  };

  const filters = [
    { key: 'ALL', label: t('deviceSecurity.filterAll') },
    { key: 'SUCCESS', label: t('deviceSecurity.filterSuccess') },
    { key: 'FAILED', label: t('deviceSecurity.filterFailed') },
    { key: 'BLOCKED', label: t('deviceSecurity.filterBlocked') }
  ];

  return (
    <div style={{ marginBottom: 32 }}>
      <div
        style={{
          marginBottom: 14,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Activity size={20} color="#3ea6ff" />
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>
              {t('deviceSecurity.loginActivityTitle')}
            </h2>
          </div>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 3 }}>
            {t('deviceSecurity.loginActivitySubtitle')}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div className="vylo-filter-pills" role="group" aria-label={t('deviceSecurity.colLoginStatus')}>
            {filters.map((f) => (
              <button
                key={f.key}
                type="button"
                className={`vylo-filter-pill ${statusFilter === f.key ? 'active' : ''}`}
                onClick={() => setStatusFilter(f.key)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={fetchActivities}
            disabled={loading}
            className="btn-outline"
            style={{ padding: '6px 12px', fontSize: '0.82rem' }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>{t('common.refresh')}</span>
          </button>
        </div>
      </div>

      {error && <Alert type="error" message={error} onClose={() => setError('')} />}

      <div className="security-table-container">
        {loading ? (
          <div style={{ padding: 24 }} aria-busy="true">
            <div className="vylo-skeleton-list">
              <div className="vylo-skeleton-row" />
              <div className="vylo-skeleton-row" />
              <div className="vylo-skeleton-row" />
            </div>
          </div>
        ) : activities.length === 0 ? (
          <div style={{ padding: 44, textAlign: 'center', color: 'var(--text-secondary)' }}>
            <Activity size={34} color="#3ea6ff" style={{ margin: '0 auto 10px' }} />
            <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
              {t('deviceSecurity.noLoginActivityTitle')}
            </h3>
            <p style={{ fontSize: '0.86rem', marginTop: 6, color: 'var(--text-muted)' }}>
              {t('deviceSecurity.noLoginActivityDesc')}
            </p>
          </div>
        ) : (
          <table className="security-table">
            <thead>
              <tr>
                <th>{t('deviceSecurity.colLoginTime')}</th>
                <th>{t('deviceSecurity.colBrowserDevice')}</th>
                <th>{t('deviceSecurity.colOs')}</th>
                <th>{t('deviceSecurity.colIpLocation')}</th>
                <th>{t('deviceSecurity.colLoginStatus')}</th>
                <th>{t('deviceSecurity.colVerification')}</th>
              </tr>
            </thead>
            <tbody>
              {activities.map((item) => (
                <tr key={item.id || item.attemptId}>
                  <td style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                    {formatTimestamp(item.loginAt)}
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <DeviceIcon type={item.deviceType} />
                      <div>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                          {item.browser || item.browserName}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          {item.deviceType}{item.deviceModel ? ` • ${item.deviceModel}` : ''}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>{item.os || item.osName}</td>
                  <td>
                    <div style={{ fontFamily: 'monospace', fontSize: '0.84rem' }}>
                      {item.ipAddress || '127.0.0.1'}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: '0.78rem',
                        color: 'var(--text-muted)',
                        marginTop: 2
                      }}
                    >
                      <MapPin size={11} />
                      <span>{item.location?.label || t('common.na')}</span>
                    </div>
                  </td>
                  <td>{renderLoginStatus(item.loginStatus)}</td>
                  <td>
                    <div>{renderVerificationStatus(item.verificationStatus)}</div>
                    {item.failureReason && (
                      <div
                        style={{
                          fontSize: '0.75rem',
                          color: 'var(--text-muted)',
                          marginTop: 4,
                          maxWidth: 220
                        }}
                      >
                        {item.failureReason}
                      </div>
                    )}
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

export default LoginActivitySection;
