import React, { useState, useEffect, useCallback } from 'react';
import {
  Compass,
  Users,
  Bookmark,
  User,
  Hash,
  Sparkles,
  RefreshCw,
  X,
  AlertCircle,
  CheckCircle2,
  Info,
  Layers,
  Flame
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useParams, useLocation } from '../Router';
import { publicSpaceAPI } from '../services/api';

import { SidebarNav } from '../components/public-space/SidebarNav';
import { TrendingWidget } from '../components/public-space/TrendingWidget';
import { PostComposer } from '../components/public-space/PostComposer';
import { PostCard } from '../components/public-space/PostCard';
import { FriendshipManager } from '../components/public-space/FriendshipManager';
import { NotificationsView } from '../components/public-space/NotificationsView';
import { UserProfileModal } from '../components/public-space/UserProfileModal';

import './PublicSpace.css';

export const PublicSpace = () => {
  const { user, isAuthenticated } = useAuth();
  const { t } = useLanguage();
  const params = useParams();
  const location = useLocation();

  // Navigation and active view
  const [activeTab, setActiveTab] = useState('for-you'); // 'for-you' | 'friends-following' | 'trending' | 'my-posts' | 'saved' | 'friends' | 'notifications' | 'hashtag'
  const [activeHashtag, setActiveHashtag] = useState(null);
  const [pinnedNotificationPost, setPinnedNotificationPost] = useState(null);
  const [selectedUserForProfile, setSelectedUserForProfile] = useState(null);

  // Feed items & pagination
  const [posts, setPosts] = useState([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  // Metadata & quotas
  const [postingQuota, setPostingQuota] = useState(null);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [pendingReqCount, setPendingReqCount] = useState(0);

  // Toast notifications
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = 'info') => {
    const id = Date.now() + Math.random().toString(36).substring(2, 6);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  // Fetch Posting Quota
  const loadQuota = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await publicSpaceAPI.getPostingQuota();
      if (res && res.quota) {
        setPostingQuota(res.quota);
      }
    } catch (err) {
      console.warn('Could not load posting quota:', err);
    }
  }, [isAuthenticated]);

  // Fetch Unread Notifications Count
  const loadUnreadCount = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await publicSpaceAPI.getNotifications({ page: 1, limit: 1 });
      if (res && typeof res.unreadCount === 'number') {
        setUnreadNotifCount(res.unreadCount);
      }
    } catch (err) {
      // Unread count fallback
    }
  }, [isAuthenticated]);

  // Fetch Pending Friend Requests Count
  const loadPendingCount = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await publicSpaceAPI.getPendingFriendRequests();
      const count = res?.incomingCount ?? (res?.requests?.length || res?.incoming?.length || 0);
      setPendingReqCount(count);
    } catch (err) {
      // Ignore
    }
  }, [isAuthenticated]);

  // Load feed based on current activeTab and activeHashtag
  const loadFeed = useCallback(
    async (pageNum = 1, append = false) => {
      if (pageNum === 1) {
        setLoadingPosts(true);
      } else {
        setLoadingMore(true);
      }

      try {
        let res;
        const limit = 15;

        if (activeHashtag) {
          res = await publicSpaceAPI.getHashtagFeed(activeHashtag, { page: pageNum, limit });
        } else if (activeTab === 'for-you') {
          res = await publicSpaceAPI.getForYouFeed({ page: pageNum, limit });
        } else if (activeTab === 'friends-following') {
          res = await publicSpaceAPI.getFeed({ page: pageNum, limit });
        } else if (activeTab === 'trending') {
          res = await publicSpaceAPI.getTrendingFeed({ page: pageNum, limit });
        } else if (activeTab === 'my-posts') {
          if (user?._id || user?.id) {
            res = await publicSpaceAPI.getUserPosts(user._id || user.id, pageNum, limit);
          } else {
            res = { posts: [], pages: 1 };
          }
        } else if (activeTab === 'saved') {
          res = await publicSpaceAPI.getBookmarks({ page: pageNum, limit });
        }

        const newPosts = res?.posts || [];
        const pagination = res?.pagination || {};
        const totalPages = pagination.pages || res?.pages || 1;

        if (append) {
          setPosts((prev) => [...prev, ...newPosts]);
        } else {
          setPosts(newPosts);
        }

        setPage(pageNum);
        if (typeof pagination.hasMore === 'boolean') {
          setHasMore(pagination.hasMore);
        } else if (totalPages) {
          setHasMore(pageNum < totalPages);
        } else {
          setHasMore(newPosts.length === limit);
        }
      } catch (err) {
        showToast(err.message || 'Failed to load posts', 'error');
      } finally {
        setLoadingPosts(false);
        setLoadingMore(false);
      }
    },
    [activeTab, activeHashtag, user, showToast]
  );

  // Initialize and handle URL params & query tab
  useEffect(() => {
    if (params?.tag) {
      setActiveHashtag(params.tag.replace(/^#/, ''));
      setActiveTab('hashtag');
      return;
    }
    if (params?.userId) {
      setSelectedUserForProfile(params.userId);
    }
    const queryTab = new URLSearchParams(location?.search || '').get('tab');
    const allowedTabs = ['for-you', 'friends-following', 'trending', 'my-posts', 'saved', 'friends', 'notifications'];
    if (queryTab && allowedTabs.includes(queryTab)) {
      setActiveHashtag(null);
      setActiveTab(queryTab);
    }
  }, [params, location?.search]);

  // Refresh feed when activeTab or activeHashtag changes
  useEffect(() => {
    if (pinnedNotificationPost) {
      setPosts([pinnedNotificationPost]);
      setHasMore(false);
      return;
    }
    if (['for-you', 'friends-following', 'trending', 'my-posts', 'saved', 'hashtag'].includes(activeTab)) {
      loadFeed(1, false);
    }
  }, [activeTab, activeHashtag, pinnedNotificationPost, loadFeed]);

  // Initial user metadata fetch
  useEffect(() => {
    if (isAuthenticated) {
      loadQuota();
      loadUnreadCount();
      loadPendingCount();
    }
  }, [isAuthenticated, loadQuota, loadUnreadCount, loadPendingCount]);

  // Handle Tab Switch
  const handleTabSwitch = (tabId) => {
    setPinnedNotificationPost(null);
    setActiveHashtag(null);
    setActiveTab(tabId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Handle Hashtag Click
  const handleSelectHashtag = (tag) => {
    const cleanTag = tag.replace(/^#/, '');
    setActiveHashtag(cleanTag);
    setActiveTab('hashtag');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Handle Post Created
  const handlePostCreated = (newPost) => {
    setPosts((prev) => [newPost, ...prev]);
    loadQuota(); // Update quota count after posting
    showToast('Your post has been published to Public Space!', 'success');
  };

  // Handle Post Updated
  const handlePostUpdated = (updatedPost) => {
    setPosts((prev) =>
      prev.map((p) => (p._id === updatedPost._id ? updatedPost : p))
    );
  };

  // Handle Post Deleted
  const handlePostDeleted = (deletedPostId) => {
    setPosts((prev) => prev.filter((p) => p._id !== deletedPostId));
    showToast('Post deleted', 'info');
  };

  // Handle Open User Profile
  const handleOpenUserProfile = (targetUser) => {
    setSelectedUserForProfile(targetUser);
  };

  return (
    <div className="public-space-container">
      <div className="public-space-layout">
        {/* Left Column: Navigation Sidebar */}
        <SidebarNav
          activeTab={activeTab}
          setActiveTab={handleTabSwitch}
          unreadNotifCount={unreadNotifCount}
          pendingFriendRequestsCount={pendingReqCount}
          postingQuota={postingQuota}
        />

        {/* Center Column: Feed & Main Content */}
        <section className="ps-feed-column" aria-label="Community Feed">
          {/* Active Hashtag Filter Banner */}
          {activeHashtag && (
            <div
              style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-color)',
                borderRadius: '14px',
                padding: '12px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '16px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Hash size={18} color="#38bdf8" />
                <span style={{ fontWeight: 700, fontSize: '1rem', color: '#38bdf8' }}>
                  #{activeHashtag}
                </span>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                  discovery feed
                </span>
              </div>
              <button
                onClick={() => {
                  setActiveHashtag(null);
                  setActiveTab('for-you');
                }}
                className="ps-icon-btn"
                title="Clear hashtag filter"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* Feed Header Tabs (only visible when browsing general feeds) */}
          {['for-you', 'friends-following', 'trending', 'saved', 'my-posts'].includes(activeTab) && (
            <div className="ps-feed-header">
              <button
                onClick={() => handleTabSwitch('for-you')}
                className={`ps-tab-btn ${activeTab === 'for-you' ? 'active' : ''}`}
              >
                <Compass size={16} />
                <span>{t('publicSpace.forYou')}</span>
              </button>

              <button
                onClick={() => handleTabSwitch('friends-following')}
                className={`ps-tab-btn ${activeTab === 'friends-following' ? 'active' : ''}`}
              >
                <Users size={16} />
                <span>{t('publicSpace.friendsFollowing')}</span>
              </button>

              <button
                onClick={() => handleTabSwitch('trending')}
                className={`ps-tab-btn ${activeTab === 'trending' ? 'active' : ''}`}
              >
                <Flame size={16} />
                <span>{t('publicSpace.trending')}</span>
              </button>

              <button
                onClick={() => handleTabSwitch('my-posts')}
                className={`ps-tab-btn ${activeTab === 'my-posts' ? 'active' : ''}`}
              >
                <User size={16} />
                <span>{t('publicSpace.myPosts')}</span>
              </button>

              <button
                onClick={() => handleTabSwitch('saved')}
                className={`ps-tab-btn ${activeTab === 'saved' ? 'active' : ''}`}
              >
                <Bookmark size={16} />
                <span>{t('publicSpace.savedPosts')}</span>
              </button>
            </div>
          )}

          {/* Feed Mode: Render Composer + Post List */}
          {['for-you', 'friends-following', 'trending', 'my-posts', 'saved', 'hashtag'].includes(activeTab) && (
            <>
              {/* Post Composer (Only shown on feeds if authenticated) */}
              {isAuthenticated && activeTab !== 'saved' && (
                <PostComposer
                  user={user}
                  quota={postingQuota}
                  postingQuota={postingQuota}
                  onPostCreated={handlePostCreated}
                  showToast={showToast}
                />
              )}

              {/* Feed Stream */}
              {loadingPosts ? (
                <div
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '16px',
                    padding: '48px',
                    textAlign: 'center',
                    color: 'var(--text-muted)'
                  }}
                >
                  <RefreshCw
                    size={28}
                    className="spin"
                    style={{ margin: '0 auto 12px', color: 'var(--brand-red)' }}
                  />
                  <p>{t('publicSpace.loadingPosts')}</p>
                </div>
              ) : posts.length === 0 ? (
                <div
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px dashed var(--border-color)',
                    borderRadius: '16px',
                    padding: '56px 24px',
                    textAlign: 'center',
                    color: 'var(--text-muted)'
                  }}
                >
                  <Layers size={44} style={{ margin: '0 auto 14px', opacity: 0.4 }} />
                  <h3
                    style={{
                      fontWeight: 600,
                      color: 'var(--text-secondary)',
                      fontSize: '1.05rem',
                      marginBottom: '6px'
                    }}
                  >
                    {t('publicSpace.noPostsFound')}
                  </h3>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                  {posts.map((post) => (
                    <PostCard
                      key={post._id}
                      post={post}
                      currentUser={user}
                      onPostUpdated={handlePostUpdated}
                      onPostShared={(sharedPost) => {
                        if (sharedPost) setPosts((prev) => [sharedPost, ...prev]);
                        loadQuota();
                      }}
                      onPostDeleted={handlePostDeleted}
                      onHashtagClick={handleSelectHashtag}
                      onUserClick={handleOpenUserProfile}
                      showToast={showToast}
                    />
                  ))}

                  {/* Load More Button */}
                  {hasMore && (
                    <button
                      onClick={() => loadFeed(page + 1, true)}
                      disabled={loadingMore}
                      className="btn-outline"
                      style={{
                        padding: '12px',
                        borderRadius: '12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                        marginTop: '8px'
                      }}
                    >
                      {loadingMore ? (
                        <>
                          <RefreshCw size={15} className="spin" />
                          <span>{t('publicSpace.loadingPosts')}</span>
                        </>
                      ) : (
                        <span>{t('publicSpace.loadMore')}</span>
                      )}
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {/* Friends & Social Circle Manager Tab */}
          {activeTab === 'friends' && (
            <FriendshipManager
              onUpdate={() => {
                loadQuota();
                loadPendingCount();
              }}
              showToast={showToast}
            />
          )}

          {/* Notifications Tab */}
          {activeTab === 'notifications' && (
            <NotificationsView
              onNotificationsUpdated={(count) => setUnreadNotifCount(count)}
              onSelectPost={(post) => {
                setPinnedNotificationPost(post);
                setActiveTab('for-you');
              }}
              onSelectUser={handleOpenUserProfile}
              showToast={showToast}
            />
          )}
        </section>

        {/* Right Column: Trending Hashtags & Widgets */}
        <TrendingWidget
          onSelectHashtag={handleSelectHashtag}
          onOpenFriendsTab={() => handleTabSwitch('friends')}
          onFriendActionSuccess={() => {
            loadQuota();
            loadPendingCount();
          }}
          showToast={showToast}
        />
      </div>

      {/* User Profile Modal */}
      {selectedUserForProfile && (
        <UserProfileModal
          targetUser={selectedUserForProfile}
          currentUser={user}
          currentUserId={user?._id || user?.id}
          onClose={() => setSelectedUserForProfile(null)}
          showToast={showToast}
          onRelationChanged={() => {
            loadQuota();
            loadPendingCount();
          }}
        />
      )}

      {/* Global Toast Notifications Container */}
      <div className="ps-toast-container">
        {toasts.map((toast) => (
          <div key={toast.id} className={`ps-toast ${toast.type}`}>
            {toast.type === 'success' && <CheckCircle2 size={16} />}
            {toast.type === 'error' && <AlertCircle size={16} />}
            {toast.type === 'info' && <Info size={16} />}
            <span>{toast.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default PublicSpace;
