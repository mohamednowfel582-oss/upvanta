import React, { useState, useEffect } from 'react';
import { X, History, Clock, FileText, CheckCircle, AlertTriangle, ArrowRight, RotateCcw, Download } from 'lucide-react';
import { resumeAPI } from '../../services/api';
import { useLanguage } from '../../context/LanguageContext';

export const ResumeVersionModal = ({ resume, onRestoreVersion, onDownloadVersion, onClose }) => {
  const { t } = useLanguage();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedSnapshot, setSelectedSnapshot] = useState(null);

  useEffect(() => {
    let isMounted = true;
    const fetchHistory = async () => {
      try {
        setLoading(true);
        const res = await resumeAPI.getResumeHistory(resume._id);
        if (isMounted && res.success) {
          setHistory(res.history || []);
        }
      } catch (err) {
        if (isMounted) setError(err.message || 'Failed to load version history.');
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    fetchHistory();
    return () => { isMounted = false; };
  }, [resume._id]);

  const handleRestore = (entry) => {
    if (!entry || !entry.snapshot) return;
    const confirmRestore = window.confirm(
      `Restore snapshot of Version ${entry.version} into the active editor?\n\nNote: Editing this will save as Version ${(resume.version || 1) + 1} and preserve your existing versions.`
    );
    if (confirmRestore) {
      onRestoreVersion(entry.snapshot, entry.version);
      onClose();
    }
  };

  const isPaid = (v) => {
    return Array.isArray(resume.paidVersions) && resume.paidVersions.includes(v);
  };

  return (
    <div className="resume-modal-overlay">
      <div className="resume-modal-container" style={{ maxWidth: '640px' }}>
        {/* Header */}
        <div className="resume-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="resume-icon-badge" style={{ backgroundColor: 'rgba(99, 102, 241, 0.15)', color: '#818cf8' }}>
              <History size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text-primary)' }}>{t('resumes.versionHistoryTitle')}</h3>
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                {resume.title} — Current Version {resume.version || 1}
              </p>
            </div>
          </div>
          <button className="resume-modal-close-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="resume-modal-body">
          {/* Version Policy Advisory */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '12px', background: 'rgba(99, 102, 241, 0.08)', border: '1px solid rgba(99, 102, 241, 0.25)', borderRadius: '8px', marginBottom: '16px' }}>
            <AlertTriangle size={18} color="#818cf8" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
              <strong style={{ color: 'var(--text-primary)' }}>Version-Locked Billing Policy: </strong>
              Each version snapshot is permanently preserved in history. Every new modified version requires a separate ₹50 payment to generate its ATS PDF. Prior paid versions remain permanently accessible.
            </div>
          </div>

          {loading ? (
            <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-secondary)' }}>
              Loading version history...
            </div>
          ) : error ? (
            <div style={{ padding: '12px', background: 'var(--error-bg)', color: '#fca5a5', borderRadius: '8px', fontSize: '0.85rem' }}>
              {error}
            </div>
          ) : history.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              No previous version snapshots found. Initial version 1 is currently active.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '360px', overflowY: 'auto' }}>
              {history.map((entry, idx) => {
                const paid = isPaid(entry.version);
                const isCurrent = entry.version === resume.version;

                return (
                  <div
                    key={entry._id || idx}
                    style={{
                      padding: '12px 14px',
                      background: 'var(--bg-elevated)',
                      border: `1px solid ${isCurrent ? '#818cf8' : 'var(--border-color)'}`,
                      borderRadius: '8px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px'
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                        <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.92rem' }}>
                          Version {entry.version}
                        </span>
                        {isCurrent && (
                          <span style={{ fontSize: '0.72rem', background: '#6366f1', color: '#ffffff', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
                            ACTIVE
                          </span>
                        )}
                        {paid ? (
                          <span style={{ fontSize: '0.72rem', background: 'rgba(43, 166, 64, 0.2)', color: '#4ade80', padding: '2px 6px', borderRadius: '4px', fontWeight: 600 }}>
                            PAID (₹50)
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.72rem', background: 'rgba(113, 113, 113, 0.2)', color: 'var(--text-muted)', padding: '2px 6px', borderRadius: '4px' }}>
                            UNPAID
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {entry.changeSummary || 'Updated resume details'}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={12} />
                        <span>Saved on: {new Date(entry.savedAt).toLocaleString()}</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      {paid && onDownloadVersion && (
                        <button
                          className="btn-outline"
                          onClick={() => onDownloadVersion(entry.version)}
                          style={{ fontSize: '0.78rem', padding: '6px 10px', display: 'flex', alignItems: 'center', gap: '4px', color: '#4ade80', borderColor: 'rgba(43, 166, 64, 0.4)' }}
                          title="Download PDF for this paid version"
                        >
                          <Download size={13} />
                          <span>PDF</span>
                        </button>
                      )}
                      <button
                        className="btn-outline"
                        onClick={() => handleRestore(entry)}
                        style={{ fontSize: '0.78rem', padding: '6px 10px', display: 'flex', alignItems: 'center', gap: '4px' }}
                        title="Load this snapshot into editor"
                      >
                        <RotateCcw size={13} />
                        <span>{t('resumes.restoreDraft')}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Footer */}
          <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
            <button className="btn-outline" onClick={onClose} style={{ padding: '8px 16px', fontSize: '0.85rem' }}>
              {t('common.close')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
