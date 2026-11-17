import React, { useState, useEffect } from 'react';
import {
  Bell,
  Heart,
  MessageCircle,
  Repeat,
  AtSign,
  UserPlus,
  CheckCircle,
  UserCheck,
  CheckCheck,
  RefreshCw
} from 'lucide-react';
import { publicSpaceAPI } from '../../services/api';

const formatTimeAgo = (dateInput) => {
  if (!dateInput) return '';
  const now = new Date();
  const date = new Date(dateInput);
  const diffInSec = Math.floor((now - date) / 1000);

  if (diffInSec < 60) return 'Just now';
  const diffInMin = Math.floor(diffInSec / 60);
  if (diffInMin < 60) return `${diffInMin}m ago`;
  const diffInHours = Math.floor(diffInMin / 60);
  if (diffInHours < 24) return `${diffInHours}h ago`;
  const diffInDays = Math.floor(diffInHours / 24);
  if (diffInDays < 7) return `${diffInDays}d ago`;
  return date.toLocaleDateString();
};

const getNotificationMeta = (type) => {
  switch (type) {
    case 'POST_LIKE':
      return {
        icon: Heart,
        color: '#ff0033',
        bgColor: 'rgba(255, 0, 51, 0.15)'
      };
    case 'POST_COMMENT':
      return {
        icon: MessageCircle,
        color: '#38bdf8',
        bgColor: 'rgba(56, 189, 248, 0.15)'
      };
    case 'POST_SHARE':
      return {
        icon: Repeat,
        color: '#22c55e',
        bgColor: 'rgba(34, 197, 94, 0.15)'
      };
    case 'POST_MENTION':
      return {
        icon: AtSign,
        color: '#a78bfa',
        bgColor: 'rgba(167, 139, 250, 0.15)'
      };
    case 'FRIEND_REQUEST':
      return {
        icon: UserPlus,
        color: '#38bdf8',
        bgColor: 'rgba(56, 189, 248, 0.15)'
      };
    case 'FRIEND_ACCEPT':
    case 'FRIEND_ACCEPTED':
      return {
        icon: CheckCircle,
        color: '#22c55e',
        bgColor: 'rgba(34, 197, 94, 0.15)'
      };
    case 'FOLLOW':
      return {
        icon: UserCheck,
        color: '#fbbf24',
        bgColor: 'rgba(251, 191, 36, 0.15)'
      };
    default:
      return {
        icon: Bell,
        color: '#ffffff',
        bgColor: 'rgba(255, 255, 255, 0.1)'
      };
  }
};

export const NotificationsView = ({ onNotificationsUpdated, onSelectPost, onSelectUser, showToast }) => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const res = await publicSpaceAPI.getNotifications({ page: 1, limit: 40 });
      if (res && res.notifications) {
        setNotifications(res.notifications);
        const unread = res.notifications.filter((n) => !n.isRead).length;
        setUnreadCount(unread);
        if (onNotificationsUpdated) onNotificationsUpdated(unread);
      }
    } catch (err) {
      showToast && showToast(err.message || 'Could not load notifications', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const handleMarkAsRead = async (notif) => {
    if (notif.isRead) return;
    try {
      await publicSpaceAPI.markNotificationRead(notif._id);
      setNotifications((prev) =>
        prev.map((n) => (n._id === notif._id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => {
        const next = Math.max(0, prev - 1);
        if (onNotificationsUpdated) onNotificationsUpdated(next);
        return next;
      });
    } catch (err) {
      console.warn('Could not mark notification as read:', err);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await publicSpaceAPI.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      if (onNotificationsUpdated) onNotificationsUpdated(0);
      showToast && showToast('All notifications marked as read', 'info');
    } catch (err) {
      showToast && showToast(err.message || 'Failed to mark all as read', 'error');
    }
  };

  const handleItemClick = async (notif) => {
    handleMarkAsRead(notif);
    if ((notif.entityModel === 'Post' || notif.post || notif.type?.startsWith('POST_')) && onSelectPost) {
      const postId = notif.post?._id || notif.post || notif.entityId;
      if (postId) {
        try {
          const res = await publicSpaceAPI.getPostById(postId);
          if (res && res.success && res.post) {
            onSelectPost(res.post);
            return;
          }
        } catch (e) {
          // Fallback to sender profile
        }
      }
    }
    if (notif.sender && onSelectUser) {
      onSelectUser(notif.sender);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Top action bar */}
      <div
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-color)',
          borderRadius: '16px',
          padding: '16px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Bell size={20} color="var(--brand-red)" />
          <h2 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0 }}>Notifications</h2>
          {unreadCount > 0 && (
            <span className="ps-nav-badge" style={{ fontSize: '0.75rem' }}>
              {unreadCount} unread
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllAsRead}
              className="btn-outline"
              style={{
                fontSize: '0.8rem',
                padding: '6px 12px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <CheckCheck size={14} color="#22c55e" />
              <span>Mark all read</span>
            </button>
          )}

          <button
            onClick={loadNotifications}
            className="ps-icon-btn"
            title="Refresh notifications"
          >
            <RefreshCw size={15} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      {/* Notifications list */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
          Loading your notifications...
        </div>
      ) : notifications.length === 0 ? (
        <div
          style={{
            background: 'var(--bg-surface)',
            border: '1px dashed var(--border-color)',
            borderRadius: '16px',
            padding: '48px 24px',
            textAlign: 'center',
            color: 'var(--text-muted)'
          }}
        >
          <Bell size={38} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
          <p style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>No notifications yet</p>
          <p style={{ fontSize: '0.84rem', marginTop: '4px' }}>
            When someone likes your posts, replies, mentions you, or connects, you'll see it here.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {notifications.map((notif) => {
            const meta = getNotificationMeta(notif.type);
            const Icon = meta.icon;

            return (
              <div
                key={notif._id}
                onClick={() => handleItemClick(notif)}
                className={`ps-notif-item ${!notif.isRead ? 'unread' : ''}`}
                role="button"
                tabIndex={0}
              >
                <div
                  className="ps-notif-icon"
                  style={{ background: meta.bgColor, color: meta.color }}
                >
                  <Icon size={16} />
                </div>

                <div className="ps-notif-content">
                  <div className="ps-notif-message">{notif.message}</div>
                  <div className="ps-notif-time">{formatTimeAgo(notif.createdAt)}</div>
                </div>

                {!notif.isRead && (
                  <div
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: 'var(--brand-red)',
                      alignSelf: 'center'
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default NotificationsView;
