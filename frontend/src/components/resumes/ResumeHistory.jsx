import React, { useState, useEffect } from 'react';
import {
  Receipt,
  Download,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Clock,
  FileText,
  Calendar,
  CreditCard,
  RefreshCw
} from 'lucide-react';
import { resumeAPI } from '../../services/api';

export const ResumeHistory = ({ onDownloadPDF }) => {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('ALL');
  const [downloadingId, setDownloadingId] = useState(null);

  const fetchHistory = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await resumeAPI.getPaymentHistory();
      if (res && res.success) {
        setHistory(res.history || []);
      }
    } catch (err) {
      setError(err.message || 'Failed to load transaction history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const handleDownload = async (item) => {
    try {
      setError(null);
      setDownloadingId(item.id || item.orderId);
      await resumeAPI.downloadPDF(item.resumeId, item.version);
      // Re-fetch to update download count
      fetchHistory();
    } catch (err) {
      setError(err.message || 'Failed to download PDF.');
    } finally {
      setDownloadingId(null);
    }
  };

  const filteredHistory = history.filter((item) => {
    if (filter === 'SUCCESS') return item.status === 'SUCCESS';
    if (filter === 'FAILED') return item.status === 'FAILED' || item.status === 'CANCELLED';
    return true;
  });

  const successfulCount = history.filter((i) => i.status === 'SUCCESS').length;
  const totalDownloads = history.reduce((acc, curr) => acc + (curr.pdfDownloadCount || 0), 0);

  return (
    <div className="resume-history-container">
      {/* Metrics Row */}
      <div className="history-metrics-grid">
        <div className="metric-box">
          <div className="metric-label">TOTAL TRANSACTIONS</div>
          <div className="metric-val">{history.length}</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">UNLOCKED VERSIONS</div>
          <div className="metric-val" style={{ color: '#4ade80' }}>{successfulCount}</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">TOTAL PDF DOWNLOADS</div>
          <div className="metric-val" style={{ color: '#818cf8' }}>{totalDownloads}</div>
        </div>
      </div>

      {/* Filter Tabs & Refresh */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            className={`btn-filter ${filter === 'ALL' ? 'active' : ''}`}
            onClick={() => setFilter('ALL')}
          >
            All Transactions ({history.length})
          </button>
          <button
            className={`btn-filter ${filter === 'SUCCESS' ? 'active' : ''}`}
            onClick={() => setFilter('SUCCESS')}
          >
            Successful ({successfulCount})
          </button>
          <button
            className={`btn-filter ${filter === 'FAILED' ? 'active' : ''}`}
            onClick={() => setFilter('FAILED')}
          >
            Failed / Cancelled
          </button>
        </div>

        <button
          className="btn-outline"
          onClick={fetchHistory}
          disabled={loading}
          style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', padding: '6px 12px' }}
        >
          <RefreshCw size={13} className={loading ? 'spin' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {loading ? (
        <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-secondary)' }}>
          Loading payment history...
        </div>
      ) : error ? (
        <div style={{ padding: '14px', background: 'var(--error-bg)', color: '#fca5a5', borderRadius: '8px', fontSize: '0.85rem' }}>
          {error}
        </div>
      ) : filteredHistory.length === 0 ? (
        <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)', border: '1px dashed var(--border-color)', borderRadius: '10px' }}>
          No transaction records found matching the filter.
        </div>
      ) : (
        <div className="history-table-wrapper">
          <table className="history-table">
            <thead>
              <tr>
                <th>INVOICE / ORDER ID</th>
                <th>RESUME</th>
                <th>VERSION</th>
                <th>AMOUNT</th>
                <th>STATUS</th>
                <th>DATE</th>
                <th>DOWNLOADS</th>
                <th>ACTION</th>
              </tr>
            </thead>
            <tbody>
              {filteredHistory.map((item) => {
                const isSuccess = item.status === 'SUCCESS';
                const isDownloading = downloadingId === (item.id || item.orderId);

                return (
                  <tr key={item.id || item.orderId}>
                    <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>
                      <div>{item.invoiceNumber || '—'}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                        {item.orderId}
                      </div>
                    </td>
                    <td style={{ fontWeight: 500 }}>
                      {item.resumeTitle || 'Resume'}
                    </td>
                    <td>
                      <span className="badge-version">v{item.version || 1}</span>
                    </td>
                    <td style={{ fontWeight: 600 }}>₹{item.amount || 50}</td>
                    <td>
                      {isSuccess ? (
                        <span className="badge-paid" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <CheckCircle size={12} /> SUCCESS
                        </span>
                      ) : (
                        <span className="badge-unpaid" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <XCircle size={12} /> {item.status}
                        </span>
                      )}
                    </td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      {new Date(item.paymentTime || item.createdAt).toLocaleDateString()}
                    </td>
                    <td>
                      <span style={{ fontSize: '0.82rem', color: isSuccess ? '#818cf8' : 'var(--text-muted)' }}>
                        {item.pdfDownloadCount || 0} times
                      </span>
                    </td>
                    <td>
                      {isSuccess ? (
                        <button
                          className="btn-outline"
                          onClick={() => handleDownload(item)}
                          disabled={isDownloading}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem', padding: '5px 10px', color: '#4ade80', borderColor: 'rgba(43, 166, 64, 0.4)' }}
                          title="Re-download PDF without additional charge"
                        >
                          <Download size={13} />
                          <span>{isDownloading ? 'Downloading...' : 'Download PDF'}</span>
                        </button>
                      ) : (
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {item.failureReason || 'N/A'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
