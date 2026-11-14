import React from 'react';
import {
  Compass,
  Users,
  Bookmark,
  User,
  UserPlus,
  Bell,
  Sparkles
} from 'lucide-react';

export const SidebarNav = ({
  activeTab,
  setActiveTab,
  unreadNotifCount = 0,
  pendingFriendRequestsCount = 0,
  postingQuota = null
}) => {
  const navItems = [
    {
      id: 'for-you',
      label: 'For You',
      icon: Compass,
      desc: 'Discover popular content'
    },
    {
      id: 'friends-following',
      label: 'Friends & Following',
      icon: Users,
      desc: 'Posts from your circle'
    },
    {
      id: 'my-posts',
      label: 'My Posts',
      icon: User,
      desc: 'Your authored posts'
    },
    {
      id: 'saved',
      label: 'Saved Posts',
      icon: Bookmark,
      desc: 'Bookmarked for later'
    },
    {
      id: 'friends',
      label: 'Friends & Circle',
      icon: UserPlus,
      badge: pendingFriendRequestsCount > 0 ? pendingFriendRequestsCount : null
    },
    {
      id: 'notifications',
      label: 'Notifications',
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
            <span>Posting Tier</span>
          </div>

          <div
            style={{
              fontSize: '0.86rem',
              fontWeight: 700,
              color: 'var(--text-primary)'
            }}
          >
            {postingQuota.unlimited
              ? 'Unlimited Posts'
              : `${postingQuota.remainingToday ?? 0} / ${postingQuota.dailyLimit ?? 0} left today`}
          </div>

          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            {postingQuota.acceptedFriendsCount === 0
              ? 'Connect with 1 friend to unlock daily posting'
              : `${postingQuota.acceptedFriendsCount} active friend${
                  postingQuota.acceptedFriendsCount === 1 ? '' : 's'
                }`}
          </div>
        </div>
      )}
    </aside>
  );
};

export default SidebarNav;
