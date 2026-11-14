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
  Lock,
  User,
  ArrowRight
} from 'lucide-react';
import { Link, useNavigate } from '../Router';
import { useAuth } from '../context/AuthContext';
import { authAPI } from '../services/api';
import { Alert } from '../components/Alert';

export const AccountSecurity = () => {
  const { user, isAuthenticated, mustChangePassword } = useAuth();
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
      setError(err.message || 'Unable to load password reset history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    fetchHistory();
  }, [isAuthenticated]);

  const formatDate = (isoString) => {
    if (!isoString) return 'N/A';
    const date = new Date(isoString);
    return date.toLocaleString('en-US', {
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
        return <span className="badge badge-verified"><CheckCircle2 size={12} /> Verified</span>;
      case 'PENDING':
        return <span className="badge badge-pending"><AlertTriangle size={12} /> Pending</span>;
      case 'FAILED':
        return <span className="badge badge-failed"><AlertTriangle size={12} /> Failed</span>;
      case 'EXPIRED':
        return <span className="badge badge-expired">Expired</span>;
      case 'LOCKED':
        return <span className="badge badge-locked">Locked</span>;
      default:
        return <span className="badge badge-expired">{status}</span>;
    }
  };

  return (
    <div className="page-wrapper" style={{ maxWidth: 1000, margin: '24px auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldCheck size={28} color="#4ade80" />
            <span>Account Security & Audit</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: 4 }}>
            Monitor security events, recover credentials, and audit all password reset activity.
          </p>
        </div>

        <Link to="/change-password" className="btn-secondary">
          <KeyRound size={16} />
          <span>Change Password</span>
        </Link>
      </div>

      {mustChangePassword && (
        <div style={{ marginBottom: 24 }}>
          <Alert
            type="warning"
            title="Action Required: Mandatory Password Change"
            message="Your account was accessed via a temporary recovery password. You must change your password before full channel privileges are restored."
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
          marginBottom: 32,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 20
        }}
      >
        <div>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>
            Channel Account
          </div>
          <div style={{ fontSize: '1.15rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <User size={18} color="var(--brand-red)" />
            <span>{user?.name || 'Creator'}</span>
          </div>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: 4 }}>
            Channel: {user?.channelName || `@${(user?.name || 'creator').toLowerCase().replace(/\s+/g, '')}`}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>
            Registered Channels
          </div>
          <div style={{ fontSize: '0.92rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Mail size={15} color="#3ea6ff" />
            <span>{user?.email || 'N/A'}</span>
          </div>
          <div style={{ fontSize: '0.92rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
            <Smartphone size={15} color="#4ade80" />
            <span>{user?.mobile || 'No mobile linked'}</span>
          </div>
        </div>

        <div>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>
            Credential Status
          </div>
          <div>
            {mustChangePassword ? (
              <span className="badge badge-failed" style={{ fontSize: '0.82rem' }}>
                Temporary Password Active
              </span>
            ) : (
              <span className="badge badge-verified" style={{ fontSize: '0.82rem' }}>
                Secured Permanent Password
              </span>
            )}
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 6 }}>
            Policy: 24h cooldown enforced
          </div>
        </div>
      </div>

      {/* REQUIREMENT 13: Password Reset History Section */}
      <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <History size={20} color="var(--brand-red)" />
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Password Reset History & Audit Logs</h2>
        </div>

        <button
          onClick={fetchHistory}
          disabled={loading}
          className="btn-outline"
          style={{ padding: '6px 12px', fontSize: '0.82rem' }}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          <span>Refresh Audit</span>
        </button>
      </div>

      {error && <Alert type="error" message={error} onClose={() => setError('')} />}

      <div className="security-table-container">
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-secondary)' }}>
            <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 12px' }} />
            <div>Loading security audit records...</div>
          </div>
        ) : history.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-secondary)' }}>
            <ShieldCheck size={36} color="#4ade80" style={{ margin: '0 auto 12px' }} />
            <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: '#fff' }}>No Password Reset Requests Recorded</h3>
            <p style={{ fontSize: '0.88rem', marginTop: 6, color: 'var(--text-muted)' }}>
              No password reset requests have been initiated for your account. All authentication logs are clean.
            </p>
          </div>
        ) : (
          <table className="security-table">
            <thead>
              <tr>
                <th>Request Timestamp</th>
                <th>Status</th>
                <th>Reset Method</th>
                <th>IP Address</th>
                <th>Browser & Device</th>
                <th>Audit Details</th>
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
                      <span>{record.browser || 'Browser'} on {record.device || 'Desktop'}</span>
                    </div>
                  </td>
                  <td style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', maxWidth: 260 }}>
                    {record.details || 'N/A'}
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
