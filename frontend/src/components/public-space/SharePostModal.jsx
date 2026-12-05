import React, { useState } from 'react';
import { X, Share2, AlertCircle } from 'lucide-react';
import { publicSpaceAPI } from '../../services/api';

export const SharePostModal = ({ post, onClose, onPostShared, showToast }) => {
  const [commentary, setCommentary] = useState('');
  const [privacy, setPrivacy] = useState(post?.privacy === 'FRIENDS_ONLY' ? 'FRIENDS_ONLY' : 'PUBLIC');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const originalAuthorName = post?.authorDetails?.name || post?.author?.name || 'Community Member';

  const handleShare = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    try {
      const res = await publicSpaceAPI.sharePost(post._id, {
        commentary: commentary.trim(),
        privacy
      });

      if (res.success && res.sharedPost) {
        showToast('Post shared to your space!', 'success');
        if (onPostShared) onPostShared(res.sharedPost);
        onClose();
      } else {
        setErrorMsg(res.message || 'Failed to share post.');
      }
    } catch (err) {
      if (err.status === 429) {
        setErrorMsg('Daily posting quota reached. You cannot share additional posts today.');
      } else {
        setErrorMsg(err.message || 'Failed to share post.');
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
            <Share2 size={18} color="var(--brand-red)" />
            <span className="ps-modal-title">Share Post</span>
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

        <form onSubmit={handleShare}>
          <div className="ps-modal-body">
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Add your thoughts (optional):
              </label>
              <textarea
                className="ps-comment-input"
                style={{ width: '100%', minHeight: '90px', borderRadius: '12px', resize: 'vertical' }}
                placeholder="What do you think about this post? Use #hashtags or @mentions..."
                value={commentary}
                onChange={(e) => setCommentary(e.target.value)}
                disabled={loading}
              />
            </div>

            {/* Embedded Quote Preview */}
            <div className="ps-shared-quote-box">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                <div className="ps-avatar-circle small" style={{ width: 24, height: 24, fontSize: '0.75rem' }}>
                  {originalAuthorName[0]?.toUpperCase() || 'U'}
                </div>
                <span style={{ fontWeight: 600, fontSize: '0.86rem' }}>{originalAuthorName}</span>
              </div>
              <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                {post?.content?.length > 200 ? `${post.content.slice(0, 200)}...` : post?.content}
              </p>
            </div>

            {errorMsg && (
              <div style={{ color: '#ef4444', fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertCircle size={15} />
                <span>{errorMsg}</span>
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                Privacy:
              </label>
              <select
                className="ps-privacy-select"
                style={{ width: '100%' }}
                value={privacy}
                onChange={(e) => setPrivacy(e.target.value)}
                disabled={loading}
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
              style={{ width: 'auto', padding: '8px 22px', fontSize: '0.86rem' }}
              disabled={loading}
            >
              {loading ? 'Sharing...' : 'Share Now'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
