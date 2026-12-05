import React from 'react';
import {
  Compass,
  Users,
  Bookmark,
  User,
  UserPlus,
  Bell,
  Sparkles,
  Crown,
  FileText,
  Flame
} from 'lucide-react';

import { Link } from '../../Router';
import { useLanguage } from '../../context/LanguageContext';

export const SidebarNav = ({
  activeTab,
  setActiveTab,
  unreadNotifCount = 0,
  pendingFriendRequestsCount = 0,
  postingQuota = null
}) => {
  const { t } = useLanguage();
  const navItems = [
    {
      id: 'for-you',
      label: t('publicSpace.forYou'),
      icon: Compass
    },
    {
      id: 'friends-following',
      label: t('publicSpace.friendsFollowing'),
      icon: Users
    },
    {
      id: 'trending',
      label: t('publicSpace.trending'),
      icon: Flame
    },
    {
      id: 'my-posts',
      label: t('publicSpace.myPosts'),
      icon: User
    },
    {
      id: 'saved',
      label: t('publicSpace.savedPosts'),
      icon: Bookmark
    },
    {
      id: 'friends',
      label: t('publicSpace.friendsCircle'),
      icon: UserPlus,
      badge: pendingFriendRequestsCount > 0 ? pendingFriendRequestsCount : null
    },
    {
      id: 'notifications',
      label: t('publicSpace.notifications'),
      icon: Bell,
      badge: unreadNotifCount > 0 ? unreadNotifCount : null
    }
  ];

  return (
    <aside className="ps-sidebar">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = activeTab === item.id;

        return (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className={`ps-nav-item ${isActive ? 'active' : ''}`}
            aria-current={isActive ? 'page' : undefined}
          >
            <Icon size={18} />
            <span style={{ flex: 1, textAlign: 'left' }}>{item.label}</span>
            {item.badge && (
              <span className="ps-nav-badge">{item.badge}</span>
            )}
          </button>
        );
      })}

      <div className="ps-sidebar-extras">
        <div className="ps-nav-divider" />

        {/* Quota Status Card in Sidebar */}
        {postingQuota && (
          <div
            style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-color)',
              borderRadius: '12px',
              padding: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px'
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: 'var(--text-secondary)'
              }}
            >
              <Sparkles size={14} color="var(--brand-red)" />
              <span>{t('publicSpace.postingTier')}</span>
            </div>

            <div
              style={{
                fontSize: '0.86rem',
                fontWeight: 700,
                color: 'var(--text-primary)'
              }}
            >
              {postingQuota.unlimited ||
              postingQuota.dailyQuota === Infinity ||
              postingQuota.dailyQuota === null ||
              postingQuota.dailyLimit === 'Unlimited' ||
              postingQuota.remainingToday === 'Unlimited'
                ? t('publicSpace.unlimitedPosts')
                : t('publicSpace.postsLeftToday', {
                    remaining: postingQuota.remainingToday ?? postingQuota.remaining ?? 0,
                    limit: postingQuota.dailyLimit ?? postingQuota.dailyQuota ?? 0
                  })}
            </div>

            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              {(postingQuota.acceptedFriendsCount ?? postingQuota.friendCount ?? 0) === 0
                ? t('publicSpace.connectOneFriend')
                : t('publicSpace.activeFriendsCount', {
                    count: postingQuota.acceptedFriendsCount ?? postingQuota.friendCount ?? 0
                  })}
            </div>
          </div>
        )}

        {/* Subscriptions & Resume Hub Links */}
        <div style={{ marginTop: 'auto', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <Link
            to="/subscriptions"
            className="ps-nav-item"
            style={{
              border: '1px solid rgba(251, 191, 36, 0.25)',
              background: 'rgba(251, 191, 36, 0.05)',
              borderRadius: '10px'
            }}
            title={t('nav.subscriptions')}
          >
            <Crown size={18} color="#fbbf24" />
            <span style={{ flex: 1, textAlign: 'left', fontWeight: 600 }}>{t('nav.subscriptions')}</span>
          </Link>

          <Link
            to="/resumes"
            className="ps-nav-item"
            style={{
              border: '1px solid rgba(99, 102, 241, 0.25)',
              background: 'rgba(99, 102, 241, 0.05)',
              borderRadius: '10px'
            }}
            title={t('nav.resumeBuilder')}
          >
            <FileText size={18} color="#818cf8" />
            <span style={{ flex: 1, textAlign: 'left', fontWeight: 600 }}>{t('nav.resumeBuilder')}</span>
          </Link>
        </div>
      </div>
    </aside>
  );
};

export default SidebarNav;
