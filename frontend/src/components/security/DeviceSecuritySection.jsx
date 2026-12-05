import React, { useState, useEffect, useCallback } from 'react';
import {
  Monitor,
  Smartphone,
  Tablet,
  ShieldCheck,
  ShieldAlert,
  MapPin,
  Globe,
  Clock,
  RefreshCw,
  Trash2,
  LogOut,
  CheckCircle2,
  Cpu,
  KeyRound
} from 'lucide-react';
import { securityAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useNavigate } from '../../Router';
import { Alert } from '../Alert';
import { ConfirmDialog } from '../ConfirmDialog';

function DeviceTypeIcon({ type, size = 18, color = '#3ea6ff' }) {
  if (type === 'Mobile') return <Smartphone size={size} color={color} />;
  if (type === 'Tablet') return <Tablet size={size} color={color} />;
  return <Monitor size={size} color={color} />;
}

export const DeviceSecuritySection = () => {
  const { logout } = useAuth();
  const { t, language } = useLanguage();
  const navigate = useNavigate();

  const [currentDevice, setCurrentDevice] = useState(null);
  const [mobilePolicy, setMobilePolicy] = useState(null);
  const [currentSessionId, setCurrentSessionId] = useState(null);
  const [trustedDevices, setTrustedDevices] = useState([]);
  const [sessions, setSessions] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  const [confirmState, setConfirmState] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const fetchSecurityOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [currentRes, trustedRes, sessionsRes] = await Promise.all([
        securityAPI.getCurrentDevice(),
        securityAPI.getTrustedDevices(false),
        securityAPI.getActiveSessions()
      ]);

      if (currentRes?.success) {
        setCurrentDevice(currentRes.device || null);
        setMobilePolicy(currentRes.mobileLoginPolicy || null);
        setCurrentSessionId(currentRes.currentSessionId || null);
      }
      if (trustedRes?.success && Array.isArray(trustedRes.devices)) {
        setTrustedDevices(trustedRes.devices);
      }
      if (sessionsRes?.success && Array.isArray(sessionsRes.sessions)) {
        setSessions(sessionsRes.sessions);
      }
    } catch (err) {
      if (err.status === 401 || err.code === 'SESSION_REVOKED') {
        return; // Global session-revoked handler redirects cleanly
      }
      setError(err.message || t('common.somethingWentWrong'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    fetchSecurityOverview();
  }, [fetchSecurityOverview]);

  const formatTimestamp = (iso) => {
    if (!iso) return t('common.na');
    return new Date(iso).toLocaleString(language || 'en', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const handleConfirmAction = async () => {
    if (!confirmState) return;
    setActionLoading(true);
    setError('');

    try {
      if (confirmState.type === 'REVOKE_DEVICE') {
        const dev = confirmState.payload;
        await securityAPI.revokeTrustedDevice(dev.id);
        setConfirmState(null);

        if (dev.isCurrentDevice) {
          await logout({
            skipServerCall: true,
            notice: t('deviceSecurity.deviceRevokedSuccess')
          });
          navigate('/login');
          return;
        }

        showToast('success', t('deviceSecurity.deviceRevokedSuccess'));
        await fetchSecurityOverview();
      } else if (confirmState.type === 'REVOKE_SESSION') {
        const sess = confirmState.payload;
        await securityAPI.revokeSession(sess.id);
        setConfirmState(null);

        const wasCurrent =
          sess.isCurrent || (currentSessionId && String(sess.id) === String(currentSessionId));

        if (wasCurrent) {
          await logout({
            skipServerCall: true,
            notice: t('deviceSecurity.sessionRevokedSuccess')
          });
          navigate('/login');
          return;
        }

        showToast('success', t('deviceSecurity.sessionRevokedSuccess'));
        await fetchSecurityOverview();
      } else if (confirmState.type === 'LOGOUT_ALL') {
        await securityAPI.logoutAllDevices();
        setConfirmState(null);
        await logout({
          skipServerCall: true,
          notice: t('deviceSecurity.logoutAllSuccess')
        });
        navigate('/login');
      }
    } catch (err) {
      setConfirmState(null);
      if (err.status !== 401 && err.code !== 'SESSION_REVOKED') {
        setError(err.message || t('common.somethingWentWrong'));
        showToast('error', err.message || t('common.somethingWentWrong'));
      }
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div style={{ marginBottom: 32 }}>
      {toast && (
        <div className="vylo-lang-toast-wrap" role="status" aria-live="polite">
          <div
            className={`vylo-lang-toast ${toast.type === 'error' ? 'error' : 'success'}`}
            onClick={() => setToast(null)}
          >
            {toast.message}
          </div>
        </div>
      )}

      {error && <Alert type="error" message={error} onClose={() => setError('')} />}

      {/* 1. Current Device & Security Policy Card */}
      <div className="vylo-sec-card">
        <div className="vylo-sec-card-header">
          <div>
            <h2 className="vylo-sec-title">
              <Cpu size={20} color="#3ea6ff" />
              <span>{t('deviceSecurity.currentDeviceTitle')}</span>
            </h2>
            <p className="vylo-sec-subtitle">{t('deviceSecurity.currentDeviceSubtitle')}</p>
          </div>

          <button
            type="button"
            className="btn-outline"
            onClick={fetchSecurityOverview}
            disabled={loading}
            style={{ padding: '6px 12px', fontSize: '0.82rem' }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>{t('common.refresh')}</span>
          </button>
        </div>

        {loading ? (
          <div className="vylo-skeleton-grid" aria-busy="true" aria-label={t('common.loading')}>
            <div className="vylo-skeleton-box" />
            <div className="vylo-skeleton-box" />
            <div className="vylo-skeleton-box" />
          </div>
        ) : currentDevice ? (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 18 }}>
              {currentDevice.isTrusted ? (
                <span className="badge badge-verified" style={{ fontSize: '0.8rem' }}>
                  <CheckCircle2 size={13} /> {t('deviceSecurity.deviceTrustedBadge')}
                </span>
              ) : (
                <span className="badge badge-pending" style={{ fontSize: '0.8rem' }}>
                  <ShieldAlert size={13} /> {t('deviceSecurity.deviceUnverifiedBadge')}
                </span>
              )}

              {mobilePolicy && (
                <span
                  className="badge"
                  style={{
                    fontSize: '0.78rem',
                    background: 'rgba(62, 166, 255, 0.12)',
                    color: '#93c5fd',
                    border: '1px solid rgba(62, 166, 255, 0.3)'
                  }}
                >
                  <Clock size={12} /> {t('deviceSecurity.mobilePolicyBadge')}
                </span>
              )}
            </div>

            <div className="vylo-device-meta-grid">
              <div className="vylo-device-meta-item">
                <div className="vylo-meta-label">{t('deviceSecurity.browserLabel')}</div>
                <div className="vylo-meta-value">
                  <Globe size={15} color="#3ea6ff" />
                  <span>{currentDevice.browser || currentDevice.browserName}</span>
                </div>
              </div>

              <div className="vylo-device-meta-item">
                <div className="vylo-meta-label">{t('deviceSecurity.osLabel')}</div>
                <div className="vylo-meta-value">
                  <Cpu size={15} color="#a78bfa" />
                  <span>{currentDevice.os}</span>
                </div>
              </div>

              <div className="vylo-device-meta-item">
                <div className="vylo-meta-label">{t('deviceSecurity.deviceTypeLabel')}</div>
                <div className="vylo-meta-value">
                  <DeviceTypeIcon type={currentDevice.deviceType} size={15} color="#4ade80" />
                  <span>{currentDevice.deviceType}</span>
                </div>
              </div>

              <div className="vylo-device-meta-item">
                <div className="vylo-meta-label">{t('deviceSecurity.ipAddressLabel')}</div>
                <div className="vylo-meta-value" style={{ fontFamily: 'monospace' }}>
                  <span>{currentDevice.ipAddress || '127.0.0.1'}</span>
                </div>
              </div>

              <div className="vylo-device-meta-item">
                <div className="vylo-meta-label">{t('deviceSecurity.locationLabel')}</div>
                <div className="vylo-meta-value">
                  <MapPin size={15} color="#fbbf24" />
                  <span>{currentDevice.location?.label || t('common.na')}</span>
                </div>
              </div>

              <div className="vylo-device-meta-item">
                <div className="vylo-meta-label">{t('deviceSecurity.fingerprintLabel')}</div>
                <div className="vylo-meta-value" style={{ fontFamily: 'monospace', fontSize: '0.84rem' }}>
                  <KeyRound size={14} color="var(--text-muted)" />
                  <span>{currentDevice.fingerprintId || t('common.na')}</span>
                </div>
              </div>
            </div>
          </>
        ) : null}
      </div>

      {/* 2. Trusted Devices Section */}
      <div className="vylo-sec-card">
        <div className="vylo-sec-card-header">
          <div>
            <h2 className="vylo-sec-title">
              <ShieldCheck size={20} color="#4ade80" />
              <span>{t('deviceSecurity.trustedDevicesTitle')}</span>
            </h2>
            <p className="vylo-sec-subtitle">{t('deviceSecurity.trustedDevicesSubtitle')}</p>
          </div>
        </div>

        {loading ? (
          <div className="vylo-skeleton-list" aria-busy="true">
            <div className="vylo-skeleton-row" />
            <div className="vylo-skeleton-row" />
          </div>
        ) : trustedDevices.length === 0 ? (
          <div className="vylo-empty-state">
            <ShieldCheck size={34} color="#4ade80" style={{ margin: '0 auto 10px' }} />
            <h3>{t('deviceSecurity.noTrustedDevicesTitle')}</h3>
            <p>{t('deviceSecurity.noTrustedDevicesDesc')}</p>
          </div>
        ) : (
          <div className="vylo-security-list">
            {trustedDevices.map((dev) => (
              <div key={dev.id} className="vylo-security-row-card">
                <div className="vylo-row-main">
                  <div className="vylo-row-icon">
                    <DeviceTypeIcon type={dev.deviceType} size={20} color="#4ade80" />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ color: 'var(--text-primary)', fontSize: '0.96rem' }}>
                        {dev.deviceName || `${dev.browserName} (${dev.deviceType})`}
                      </strong>
                      {dev.isCurrentDevice && (
                        <span className="badge badge-verified" style={{ fontSize: '0.72rem' }}>
                          {t('deviceSecurity.currentDeviceTag')}
                        </span>
                      )}
                      {dev.isTrusted && (
                        <span
                          className="badge"
                          style={{
                            fontSize: '0.72rem',
                            background: 'rgba(62, 166, 255, 0.14)',
                            color: '#93c5fd'
                          }}
                        >
                          {t('deviceSecurity.deviceTrustedBadge')}
                        </span>
                      )}
                    </div>

                    <div className="vylo-row-meta">
                      <span>
                        {dev.browserName} {dev.browserVersion || ''} • {dev.os} • {dev.deviceType}
                      </span>
                      <span>•</span>
                      <span style={{ fontFamily: 'monospace' }}>{dev.lastIpAddress || '127.0.0.1'}</span>
                      <span>•</span>
                      <span>{dev.lastLocation || t('common.na')}</span>
                    </div>

                    <div className="vylo-row-timestamps">
                      <span>
                        {t('deviceSecurity.trustedOn')}: {formatTimestamp(dev.trustedAt)}
                      </span>
                      <span>
                        {t('deviceSecurity.lastUsedOn')}: {formatTimestamp(dev.lastUsedAt)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="vylo-row-actions">
                  <button
                    type="button"
                    className="btn-outline vylo-btn-danger-outline"
                    onClick={() =>
                      setConfirmState({
                        type: 'REVOKE_DEVICE',
                        payload: dev
                      })
                    }
                    aria-label={`${t('deviceSecurity.revokeDeviceBtn')} ${dev.deviceName}`}
                  >
                    <Trash2 size={14} />
                    <span>{t('deviceSecurity.revokeDeviceBtn')}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Active Sessions Section */}
      <div className="vylo-sec-card">
        <div className="vylo-sec-card-header">
          <div>
            <h2 className="vylo-sec-title">
              <Globe size={20} color="#fbbf24" />
              <span>{t('deviceSecurity.activeSessionsTitle')}</span>
            </h2>
            <p className="vylo-sec-subtitle">{t('deviceSecurity.activeSessionsSubtitle')}</p>
          </div>

          {sessions.length > 0 && (
            <button
              type="button"
              className="btn-outline vylo-btn-danger-outline"
              onClick={() => setConfirmState({ type: 'LOGOUT_ALL' })}
              disabled={loading || actionLoading}
            >
              <LogOut size={15} />
              <span>{t('deviceSecurity.logoutAllBtn')}</span>
            </button>
          )}
        </div>

        {loading ? (
          <div className="vylo-skeleton-list" aria-busy="true">
            <div className="vylo-skeleton-row" />
            <div className="vylo-skeleton-row" />
          </div>
        ) : sessions.length === 0 ? (
          <div className="vylo-empty-state">
            <Globe size={34} color="#fbbf24" style={{ margin: '0 auto 10px' }} />
            <h3>{t('deviceSecurity.noActiveSessionsTitle')}</h3>
            <p>{t('deviceSecurity.noActiveSessionsDesc')}</p>
          </div>
        ) : (
          <div className="vylo-security-list">
            {sessions.map((sess) => {
              const isCurrent =
                sess.isCurrent || (currentSessionId && String(sess.id) === String(currentSessionId));

              return (
                <div key={sess.id} className="vylo-security-row-card">
                  <div className="vylo-row-main">
                    <div className="vylo-row-icon">
                      <DeviceTypeIcon type={sess.deviceType} size={20} color="#fbbf24" />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ color: 'var(--text-primary)', fontSize: '0.96rem' }}>
                          {sess.deviceName || `${sess.browserName} (${sess.deviceType})`}
                        </strong>
                        {isCurrent && (
                          <span className="badge badge-verified" style={{ fontSize: '0.72rem' }}>
                            {t('deviceSecurity.currentSessionTag')}
                          </span>
                        )}
                      </div>

                      <div className="vylo-row-meta">
                        <span>
                          {sess.browserName} {sess.browserVersion || ''} • {sess.os}
                        </span>
                        <span>•</span>
                        <span style={{ fontFamily: 'monospace' }}>{sess.ipAddress || '127.0.0.1'}</span>
                        <span>•</span>
                        <span>{sess.location || t('common.na')}</span>
                      </div>

                      <div className="vylo-row-timestamps">
                        <span>
                          {t('deviceSecurity.lastActiveOn')}: {formatTimestamp(sess.lastActiveAt)}
                        </span>
                        <span>
                          {t('deviceSecurity.expiresOn')}: {formatTimestamp(sess.expiresAt)}
                        </span>
                        <span>
                          {t('deviceSecurity.loginMethodLabel')}: {sess.loginMethod}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="vylo-row-actions">
                    <button
                      type="button"
                      className="btn-outline vylo-btn-danger-outline"
                      onClick={() =>
                        setConfirmState({
                          type: 'REVOKE_SESSION',
                          payload: { ...sess, isCurrent }
                        })
                      }
                      aria-label={`${t('deviceSecurity.revokeSessionBtn')} ${sess.deviceName}`}
                    >
                      <LogOut size={14} />
                      <span>{t('deviceSecurity.revokeSessionBtn')}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(confirmState)}
        loading={actionLoading}
        title={
          confirmState?.type === 'REVOKE_DEVICE'
            ? t('deviceSecurity.revokeDeviceConfirmTitle')
            : confirmState?.type === 'REVOKE_SESSION'
            ? t('deviceSecurity.revokeSessionConfirmTitle')
            : t('deviceSecurity.logoutAllConfirmTitle')
        }
        message={
          confirmState?.type === 'REVOKE_DEVICE'
            ? t('deviceSecurity.revokeDeviceConfirmMsg', {
                device: confirmState.payload?.deviceName || 'Device'
              })
            : confirmState?.type === 'REVOKE_SESSION'
            ? t('deviceSecurity.revokeSessionConfirmMsg', {
                device: confirmState.payload?.deviceName || 'Session'
              })
            : t('deviceSecurity.logoutAllConfirmMsg')
        }
        confirmLabel={
          confirmState?.type === 'REVOKE_DEVICE'
            ? t('deviceSecurity.revokeDeviceBtn')
            : confirmState?.type === 'REVOKE_SESSION'
            ? t('deviceSecurity.revokeSessionBtn')
            : t('deviceSecurity.logoutAllBtn')
        }
        onCancel={() => !actionLoading && setConfirmState(null)}
        onConfirm={handleConfirmAction}
      />
    </div>
  );
};

export default DeviceSecuritySection;
