import React, { useState, useEffect } from 'react';
import { Hash, TrendingUp, UserPlus, Check, X, RefreshCw } from 'lucide-react';
import { publicSpaceAPI } from '../../services/api';
import { useLanguage } from '../../context/LanguageContext';

export const TrendingWidget = ({
  onSelectHashtag,
  onOpenFriendsTab,
  onFriendActionSuccess,
  showToast
}) => {
  const { t } = useLanguage();
  const [trendingTags, setTrendingTags] = useState([]);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [loadingTags, setLoadingTags] = useState(false);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [actionInProgress, setActionInProgress] = useState({});

  const loadTrending = async () => {
    setLoadingTags(true);
    try {
      const res = await publicSpaceAPI.getTrendingHashtags(8);
      if (res && res.tags) {
        setTrendingTags(res.tags);
      }
    } catch (err) {
      console.warn('Could not load trending hashtags:', err);
    } finally {
      setLoadingTags(false);
    }
  };

  const loadRequests = async () => {
    setLoadingRequests(true);
    try {
      const res = await publicSpaceAPI.getPendingFriendRequests();
      const list = res?.requests || res?.incoming || [];
      setPendingRequests(list.slice(0, 4));
    } catch (err) {
      // User might be unauthenticated or error
    } finally {
      setLoadingRequests(false);
    }
  };

  useEffect(() => {
    loadTrending();
    loadRequests();
  }, []);

  const handleAcceptRequest = async (requestId, requesterName) => {
    setActionInProgress((prev) => ({ ...prev, [requestId]: true }));
    try {
      await publicSpaceAPI.respondFriendRequest(requestId, 'ACCEPT');
      setPendingRequests((prev) => prev.filter((r) => (r._id || r.requestId) !== requestId));
      showToast && showToast(`You and ${requesterName} are now friends!`, 'success');
      if (onFriendActionSuccess) onFriendActionSuccess();
    } catch (err) {
      showToast && showToast(err.message || 'Could not accept friend request', 'error');
    } finally {
      setActionInProgress((prev) => ({ ...prev, [requestId]: false }));
    }
  };

  const handleDeclineRequest = async (requestId) => {
    setActionInProgress((prev) => ({ ...prev, [requestId]: true }));
    try {
      await publicSpaceAPI.respondFriendRequest(requestId, 'REJECT');
      setPendingRequests((prev) => prev.filter((r) => (r._id || r.requestId) !== requestId));
      showToast && showToast('Friend request declined', 'info');
      if (onFriendActionSuccess) onFriendActionSuccess();
    } catch (err) {
      showToast && showToast(err.message || 'Could not decline request', 'error');
    } finally {
      setActionInProgress((prev) => ({ ...prev, [requestId]: false }));
    }
  };

  return (
    <aside className="ps-widgets-column">
      {/* Trending Hashtags Card */}
      <div className="ps-widget-card">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '12px'
          }}
        >
          <div className="ps-widget-title" style={{ marginBottom: 0 }}>
            <TrendingUp size={16} color="var(--brand-red)" />
            <span>{t('publicSpace.trendingTitle')}</span>
          </div>
          <button
            onClick={loadTrending}
            className="ps-icon-btn"
            title={t('common.refresh')}
            aria-label={t('common.refresh')}
            style={{ padding: '4px' }}
          >
            <RefreshCw size={13} className={loadingTags ? 'spin' : ''} />
          </button>
        </div>

        {loadingTags ? (
          <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem', padding: '12px 0' }}>
            {t('common.loading')}
          </div>
        ) : trendingTags.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem', padding: '8px 0' }}>
            {t('publicSpace.noTrends')}
          </div>
        ) : (
          <div className="ps-trending-list">
            {trendingTags.map((item) => (
              <div
                key={item.tag}
                className="ps-trending-item"
                onClick={() => onSelectHashtag && onSelectHashtag(item.tag)}
                role="button"
                tabIndex={0}
              >
                <div className="ps-trending-tag">#{item.tag}</div>
                <div className="ps-trending-count">
                  {item.count} {item.count === 1 ? 'post' : 'posts'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pending Friend Requests Quick Widget */}
      {pendingRequests.length > 0 && (
        <div className="ps-widget-card">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '12px'
            }}
          >
            <div className="ps-widget-title" style={{ marginBottom: 0 }}>
              <UserPlus size={16} color="#38bdf8" />
              <span>Friend Requests</span>
            </div>
            {onOpenFriendsTab && (
              <button
                onClick={onOpenFriendsTab}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--brand-red)',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                View all
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {pendingRequests.map((req) => {
              const reqId = req._id || req.requestId;
              const requester = req.requester || req.user || {};
              const isWorking = actionInProgress[reqId];

              return (
                <div key={reqId} className="ps-req-item">
                  <div className="ps-avatar-circle small">
                    {requester.name ? requester.name[0].toUpperCase() : 'U'}
                  </div>

                  <div className="ps-req-user">
                    <div className="ps-req-name">{requester.name || 'UPVANTA Member'}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                      @{requester.channelName || 'creator'}
                    </div>
                  </div>

                  <div className="ps-req-actions">
                    <button
                      onClick={() => handleAcceptRequest(reqId, requester.name)}
                      disabled={isWorking}
                      className="ps-btn-accept"
                      title="Accept request"
                    >
                      <Check size={14} />
                    </button>
                    <button
                      onClick={() => handleDeclineRequest(reqId)}
                      disabled={isWorking}
                      className="ps-btn-decline"
                      title="Decline request"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Community Guidelines Card */}
      <div
        className="ps-widget-card"
        style={{
          fontSize: '0.78rem',
          color: 'var(--text-muted)',
          lineHeight: 1.5,
          background: 'transparent',
          borderStyle: 'dashed'
        }}
      >
        <div style={{ fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
          Public Space Rules
        </div>
        <div>
          Share authentic thoughts, media, and discoveries. Edits are open for 15 minutes. Daily posting limits grow as you make genuine friends.
        </div>
      </div>
    </aside>
  );
};

export default TrendingWidget;
