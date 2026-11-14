import React, { useState } from 'react';
import { X, Flag, AlertTriangle, AlertCircle } from 'lucide-react';
import { publicSpaceAPI } from '../../services/api';

export const ReportPostModal = ({ post, onClose, showToast }) => {
  const [reason, setReason] = useState('SPAM');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const reportReasons = [
    { id: 'SPAM', label: 'Spam or misleading links' },
    { id: 'HARASSMENT', label: 'Harassment or cyberbullying' },
    { id: 'HATE_SPEECH', label: 'Hate speech or discriminatory language' },
    { id: 'INAPPROPRIATE_MEDIA', label: 'Inappropriate or graphic media' },
    { id: 'MISINFORMATION', label: 'Misinformation or false claims' },
    { id: 'OTHER', label: 'Other violation' }
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    try {
      const res = await publicSpaceAPI.reportPost(post._id, {
        reason,
        description: description.trim()
      });

      if (res.success) {
        showToast('Report submitted. Our moderation team will review this content.', 'success');
        onClose();
      } else {
        setErrorMsg(res.message || 'Failed to submit report.');
      }
    } catch (err) {
      if (err.status === 409) {
        setErrorMsg('You have already submitted a moderation report for this post.');
      } else {
        setErrorMsg(err.message || 'Failed to submit report.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ps-modal-overlay" onClick={onClose}>
      <div className="ps-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="ps-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Flag size={18} color="#ef4444" />
            <span className="ps-modal-title">Report Content</span>
          </div>
          <button
            type="button"
            className="ps-icon-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="ps-modal-body">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#fca5a5', padding: '10px 14px', borderRadius: '10px', fontSize: '0.84rem' }}>
              <AlertTriangle size={16} color="#ef4444" style={{ flexShrink: 0 }} />
              <span>
                Posts receiving 5 distinct reports are automatically quarantined for review.
              </span>
            </div>

            {errorMsg && (
              <div style={{ color: '#ef4444', fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertCircle size={15} />
                <span>{errorMsg}</span>
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '10px' }}>
                Why are you reporting this post?
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {reportReasons.map((r) => (
                  <label
                    key={r.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '10px 14px',
                      background: reason === r.id ? 'var(--brand-red-light)' : 'var(--bg-elevated)',
                      border: `1px solid ${reason === r.id ? 'var(--brand-red)' : 'var(--border-color)'}`,
                      borderRadius: '10px',
                      cursor: 'pointer',
                      fontSize: '0.88rem',
                      color: reason === r.id ? '#ffffff' : 'var(--text-secondary)'
                    }}
                  >
                    <input
                      type="radio"
                      name="reportReason"
                      value={r.id}
                      checked={reason === r.id}
                      onChange={(e) => setReason(e.target.value)}
                      style={{ accentColor: 'var(--brand-red)' }}
                    />
                    <span>{r.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Additional Details (optional):
              </label>
              <textarea
                className="ps-comment-input"
                style={{ width: '100%', minHeight: '80px', borderRadius: '10px', resize: 'vertical' }}
                placeholder="Help us understand the issue..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={500}
                disabled={loading}
              />
            </div>
          </div>

          <div className="ps-modal-footer">
            <button
              type="button"
              className="btn-outline"
              style={{ padding: '8px 16px', fontSize: '0.86rem' }}
              onClick={onClose}
              disabled={loading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              style={{ width: 'auto', padding: '8px 22px', fontSize: '0.86rem', background: '#ef4444' }}
              disabled={loading}
            >
              {loading ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
