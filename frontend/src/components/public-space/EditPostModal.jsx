import React, { useState, useEffect } from 'react';
import { X, Clock, Edit3, AlertCircle } from 'lucide-react';
import { publicSpaceAPI } from '../../services/api';

export const EditPostModal = ({ post, onClose, onPostUpdated, showToast }) => {
  const [content, setContent] = useState(post?.content || '');
  const [privacy, setPrivacy] = useState(post?.privacy || 'PUBLIC');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Calculate live remaining minutes in the 15-minute edit window
  const [minutesRemaining, setMinutesRemaining] = useState(() => {
    const elapsed = (Date.now() - new Date(post.createdAt).getTime()) / (60 * 1000);
    return Math.max(0, 15 - Math.floor(elapsed));
  });

  useEffect(() => {
    const timer = setInterval(() => {
      const elapsed = (Date.now() - new Date(post.createdAt).getTime()) / (60 * 1000);
      const remaining = Math.max(0, 15 - Math.floor(elapsed));
      setMinutesRemaining(remaining);
      if (remaining === 0) {
        setErrorMsg('The 15-minute post editing window has expired.');
      }
    }, 15000);

    return () => clearInterval(timer);
  }, [post.createdAt]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!content.trim()) {
      setErrorMsg('Content cannot be empty.');
      return;
    }

    if (minutesRemaining <= 0) {
      setErrorMsg('Edit window has expired. Posts can only be edited within 15 minutes of creation.');
      return;
    }

    setLoading(true);
    setErrorMsg('');

    try {
      const res = await publicSpaceAPI.editPost(post._id, {
        content: content.trim(),
        privacy
      });

      if (res.success && res.post) {
        showToast('Post updated successfully!', 'success');
        if (onPostUpdated) onPostUpdated(res.post);
        onClose();
      } else {
        setErrorMsg(res.message || 'Failed to update post.');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update post.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ps-modal-overlay" onClick={onClose}>
      <div className="ps-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="ps-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Edit3 size={18} color="var(--brand-red)" />
            <span className="ps-modal-title">Edit Post</span>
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

        <form onSubmit={handleSave}>
          <div className="ps-modal-body">
            {/* Edit window indicator */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', background: 'var(--bg-elevated)', padding: '10px 14px', borderRadius: '10px', fontSize: '0.84rem' }}>
              <Clock size={16} color="#f59e0b" />
              <span>
                15-Minute Edit Window: <strong>{minutesRemaining} minute(s) remaining</strong>
              </span>
            </div>

            {errorMsg && (
              <div style={{ color: '#ef4444', fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertCircle size={15} />
                <span>{errorMsg}</span>
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Post Content:
              </label>
              <textarea
                className="ps-comment-input"
                style={{ width: '100%', minHeight: '120px', borderRadius: '12px', resize: 'vertical' }}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                disabled={loading || minutesRemaining <= 0}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Privacy:
              </label>
              <select
                className="ps-privacy-select"
                style={{ width: '100%' }}
                value={privacy}
                onChange={(e) => setPrivacy(e.target.value)}
                disabled={loading || minutesRemaining <= 0}
              >
                <option value="PUBLIC">🌐 Public</option>
                <option value="FRIENDS_ONLY">👥 Friends Only</option>
                <option value="PRIVATE">🔒 Private</option>
              </select>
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
              style={{ width: 'auto', padding: '8px 20px', fontSize: '0.86rem' }}
              disabled={loading || !content.trim() || minutesRemaining <= 0}
            >
              {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
