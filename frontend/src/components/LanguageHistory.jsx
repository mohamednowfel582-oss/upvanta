import React, { useState, useEffect, useCallback } from 'react';
import { Globe, RefreshCw, CheckCircle2, AlertTriangle, Lock, Clock, ShieldCheck } from 'lucide-react';
import { languageAPI } from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import { getLanguageMeta } from '../i18n';
import { Alert } from './Alert';

export const LanguageHistory = () => {
  const { t, language, historyRefreshKey } = useLanguage();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await languageAPI.getHistory();
      if (res?.success && Array.isArray(res.history)) {
        setHistory(res.history);
      }
    } catch (err) {
      setError(err.message || t('common.somethingWentWrong'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory, historyRefreshKey]);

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

  const renderStatusBadge = (status) => {
    switch (status) {
      case 'VERIFIED':
        return (
          <span className="badge badge-verified">
            <CheckCircle2 size={12} /> {t('language.statusVerified')}
          </span>
        );
      case 'NOT_REQUIRED':
        return (
          <span className="badge badge-expired" style={{ color: '#93c5fd', borderColor: 'rgba(147, 197, 253, 0.35)' }}>
            {t('language.statusNotRequired')}
          </span>
        );
      case 'FAILED':
        return (
          <span className="badge badge-failed">
            <AlertTriangle size={12} /> {t('language.statusFailed')}
          </span>
        );
      case 'LOCKED':
        return (
          <span className="badge badge-locked">
            <Lock size={12} /> {t('language.statusLocked')}
          </span>
        );
      case 'EXPIRED':
        return (
          <span className="badge badge-pending">
            <Clock size={12} /> {t('language.statusExpired')}
          </span>
        );
      default:
        return <span className="badge badge-expired">{status}</span>;
    }
  };

  const renderLanguageLabel = (code) => {
    const meta = getLanguageMeta(code);
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
        <span className="lang-code-pill sm">{meta.badge}</span>
        <span>{meta.nativeName}</span>
      </span>
    );
  };

  return (
    <div style={{ marginBottom: 32 }}>
      <div style={{ marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Globe size={20} color="#3ea6ff" />
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>{t('language.historyTitle')}</h2>
          </div>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 3 }}>
            {t('language.historySubtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={fetchHistory}
          disabled={loading}
          className="btn-outline"
          style={{ padding: '6px 12px', fontSize: '0.82rem' }}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          <span>{t('common.refresh')}</span>
        </button>
      </div>

      {error && <Alert type="error" message={error} onClose={() => setError('')} />}

      <div className="security-table-container">
        {loading ? (
          <div style={{ padding: 36, textAlign: 'center', color: 'var(--text-secondary)' }}>
            <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 10px' }} />
            <div>{t('common.loading')}</div>
          </div>
        ) : history.length === 0 ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-secondary)' }}>
            <ShieldCheck size={34} color="#3ea6ff" style={{ margin: '0 auto 10px' }} />
            <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>{t('language.historyEmptyTitle')}</h3>
            <p style={{ fontSize: '0.86rem', marginTop: 6, color: 'var(--text-muted)' }}>
              {t('language.historyEmptyDesc')}
            </p>
          </div>
        ) : (
          <table className="security-table">
            <thead>
              <tr>
                <th>{t('language.colTimestamp')}</th>
                <th>{t('language.colPrevious')}</th>
                <th>{t('language.colNew')}</th>
                <th>IP Address</th>
                <th>Browser / Device</th>
                <th>{t('language.colStatus')}</th>
              </tr>
            </thead>
            <tbody>
              {history.map((entry, idx) => (
                <tr key={entry.id || idx}>
                  <td style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                    {formatTimestamp(entry.timestamp)}
                  </td>
                  <td>{renderLanguageLabel(entry.previousLanguage)}</td>
                  <td>{renderLanguageLabel(entry.newLanguage)}</td>
                  <td style={{ fontFamily: 'monospace', fontSize: '0.84rem' }}>
                    {entry.ipAddress || '—'}
                  </td>
                  <td style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                    {entry.browser || 'Browser'} {entry.device ? `(${entry.device})` : ''}
                  </td>
                  <td>{renderStatusBadge(entry.verificationStatus)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default LanguageHistory;
