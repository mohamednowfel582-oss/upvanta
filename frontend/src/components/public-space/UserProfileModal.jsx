import React, { useState, useEffect } from 'react';
import {
  X,
  UserPlus,
  UserCheck,
  UserMinus,
  Ban,
  Clock,
  Users,
  Grid,
  Heart,
  MessageCircle,
  Share2
} from 'lucide-react';
import { publicSpaceAPI } from '../../services/api';
import { PostCard } from './PostCard';

export const UserProfileModal = ({
  targetUser,
  currentUser,
  currentUserId,
  onClose,
  showToast,
  onRelationChanged
}) => {
  const [profilePosts, setProfilePosts] = useState([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [followersList, setFollowersList] = useState([]);
  const [followingList, setFollowingList] = useState([]);
  const [socialListView, setSocialListView] = useState(null); // 'followers' | 'following' | null
  const [isFollowing, setIsFollowing] = useState(false);
  const [friendStatus, setFriendStatus] = useState('none'); // 'none' | 'pending' | 'friends'
  const [actionLoading, setActionLoading] = useState(false);

  const userId = targetUser?._id || targetUser?.id || targetUser;
  const isSelf = currentUserId && String(currentUserId) === String(userId);

  useEffect(() => {
    if (!userId) return;

    // Load followers and following counts
    const loadSocialCounts = async () => {
      try {
        const [followersRes, followingRes] = await Promise.all([
          publicSpaceAPI.getFollowers(userId).catch(() => ({ count: 0, followers: [] })),
          publicSpaceAPI.getFollowing(userId).catch(() => ({ count: 0, following: [] }))
        ]);

        setFollowersCount(followersRes.count || 0);
        setFollowingCount(followingRes.count || 0);
        setFollowersList(followersRes.followers || []);
        setFollowingList(followingRes.following || []);

        // Check if current user is in followers list
        if (followersRes.followers && currentUserId) {
          const followerMatch = followersRes.followers.some(
            (f) => String(f.follower?._id || f.follower) === String(currentUserId)
          );
          setIsFollowing(followerMatch);
        }
      } catch (err) {
        console.warn('Error loading social counts:', err);
      }
    };

    // Load friendship status
    const loadFriendshipStatus = async () => {
      if (isSelf || !currentUserId) return;
      try {
        const [friendsRes, sentRes] = await Promise.all([
          publicSpaceAPI.getFriends().catch(() => ({ friends: [] })),
          publicSpaceAPI.getSentFriendRequests().catch(() => ({ requests: [] }))
        ]);

        const isFriend = (friendsRes.friends || []).some(
          (f) => String(f.user?._id || f._id) === String(userId)
        );
        if (isFriend) {
          setFriendStatus('friends');
          return;
        }

        const isPending = (sentRes.requests || sentRes.outgoing || []).some(
          (r) => {
            const targetId = r.recipient?._id || r.recipient?.id || r.recipient || r.user?._id || r.user?.id || r.user;
            return String(targetId) === String(userId);
          }
        );
        if (isPending) {
          setFriendStatus('pending');
          return;
        }

        setFriendStatus('none');
      } catch (err) {
        console.warn('Error checking friendship:', err);
      }
    };

    // Load posts authored by user
    const loadUserPosts = async () => {
      setLoadingPosts(true);
      try {
        const res = await publicSpaceAPI.getUserPosts(userId, 1, 20);
        setProfilePosts(res?.posts || []);
      } catch (err) {
        console.warn('Error loading user posts:', err);
      } finally {
        setLoadingPosts(false);
      }
    };

    loadSocialCounts();
    loadFriendshipStatus();
    loadUserPosts();
  }, [userId, currentUserId, isSelf]);

  const handleToggleFollow = async () => {
    setActionLoading(true);
    try {
      if (isFollowing) {
        await publicSpaceAPI.unfollowUser(userId);
        setIsFollowing(false);
        setFollowersCount((prev) => Math.max(0, prev - 1));
        showToast && showToast(`Unfollowed ${targetUser?.name || 'user'}`, 'info');
      } else {
        await publicSpaceAPI.followUser(userId);
        setIsFollowing(true);
        setFollowersCount((prev) => prev + 1);
        showToast && showToast(`Now following ${targetUser?.name || 'user'}`, 'success');
      }
      if (onRelationChanged) onRelationChanged();
    } catch (err) {
      showToast && showToast(err.message || 'Follow action failed', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSendFriendRequest = async () => {
    setActionLoading(true);
    try {
      await publicSpaceAPI.sendFriendRequest(userId);
      setFriendStatus('pending');
      showToast && showToast('Friend request sent!', 'success');
      if (onRelationChanged) onRelationChanged();
    } catch (err) {
      showToast && showToast(err.message || 'Could not send friend request', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRemoveFriend = async () => {
    if (!window.confirm(`Remove ${targetUser?.name || 'this user'} from friends?`)) return;
    setActionLoading(true);
    try {
      await publicSpaceAPI.removeFriend(userId);
      setFriendStatus('none');
      showToast && showToast('Friend removed', 'info');
      if (onRelationChanged) onRelationChanged();
    } catch (err) {
      showToast && showToast(err.message || 'Failed to remove friend', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleBlockUser = async () => {
    if (!window.confirm(`Block ${targetUser?.name || 'this user'}? You won't see each other's posts.`)) return;
    setActionLoading(true);
    try {
      await publicSpaceAPI.blockUser(userId);
      showToast && showToast('User blocked', 'info');
      if (onRelationChanged) onRelationChanged();
      onClose();
    } catch (err) {
      showToast && showToast(err.message || 'Failed to block user', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="ps-modal-overlay" onClick={onClose}>
      <div
        className="ps-modal-card"
        style={{ maxWidth: '640px', maxHeight: '92vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Close */}
        <div className="ps-modal-header">
          <div className="ps-modal-title">Creator Profile</div>
          <button onClick={onClose} className="ps-icon-btn" aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        {/* Profile Card Body */}
        <div className="ps-modal-body">
          {/* User Hero Info */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              borderBottom: '1px solid var(--border-color)',
              paddingBottom: '16px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div
                  className="ps-avatar-circle"
                  style={{ width: 56, height: 56, fontSize: '1.4rem' }}
                >
                  {targetUser?.name ? targetUser.name[0].toUpperCase() : 'U'}
                </div>
                <div>
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 700, margin: 0 }}>
                    {targetUser?.name || 'UPVANTA Member'}
                  </h3>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    @{targetUser?.channelName || 'creator'}
                  </div>
                </div>
              </div>

              {/* Action Buttons for other users */}
              {!isSelf && currentUserId && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {/* Follow Button */}
                  <button
                    onClick={handleToggleFollow}
                    disabled={actionLoading}
                    className={`ps-tab-btn ${isFollowing ? 'active' : ''}`}
                    style={{ borderRadius: '20px', padding: '7px 14px', fontSize: '0.82rem' }}
                  >
                    {isFollowing ? (
                      <>
                        <UserCheck size={14} />
                        <span>Following</span>
                      </>
                    ) : (
                      <>
                        <UserPlus size={14} />
                        <span>Follow</span>
                      </>
                    )}
                  </button>

                  {/* Friend Request Button */}
                  {friendStatus === 'friends' ? (
                    <button
                      onClick={handleRemoveFriend}
                      disabled={actionLoading}
                      className="ps-btn-decline"
                      style={{ padding: '7px 12px', fontSize: '0.82rem' }}
                      title="Remove Friend"
                    >
                      <UserMinus size={14} />
                    </button>
                  ) : friendStatus === 'pending' ? (
                    <span
                      style={{
                        fontSize: '0.78rem',
                        color: 'var(--text-muted)',
                        padding: '6px 10px',
                        background: 'var(--bg-card)',
                        borderRadius: '12px'
                      }}
                    >
                      Request Sent
                    </span>
                  ) : (
                    <button
                      onClick={handleSendFriendRequest}
                      disabled={actionLoading}
                      className="ps-btn-accept"
                      style={{ padding: '7px 14px', fontSize: '0.82rem' }}
                    >
                      <UserPlus size={14} />
                      <span>Add Friend</span>
                    </button>
                  )}

                  {/* Block Menu Item */}
                  <button
                    onClick={handleBlockUser}
                    disabled={actionLoading}
                    className="ps-icon-btn"
                    title="Block User"
                    style={{ color: '#ef4444' }}
                  >
                    <Ban size={16} />
                  </button>
                </div>
              )}
            </div>

            {/* Social stats */}
            <div style={{ display: 'flex', gap: '20px', fontSize: '0.86rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setSocialListView((v) => (v === 'followers' ? null : 'followers'))}
                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'inherit', fontSize: 'inherit' }}
              >
                <strong style={{ color: 'var(--brand-primary)' }}>{followersCount}</strong>{' '}
                <span style={{ color: 'var(--text-muted)' }}>Followers</span>
              </button>
              <button
                type="button"
                onClick={() => setSocialListView((v) => (v === 'following' ? null : 'following'))}
                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'inherit', fontSize: 'inherit' }}
              >
                <strong style={{ color: 'var(--brand-primary)' }}>{followingCount}</strong>{' '}
                <span style={{ color: 'var(--text-muted)' }}>Following</span>
              </button>
              <div>
                <strong style={{ color: 'var(--text-primary)' }}>{profilePosts.length}</strong>{' '}
                <span style={{ color: 'var(--text-muted)' }}>Posts</span>
              </div>
            </div>

            {socialListView && (
              <div style={{ marginTop: 12, padding: 12, background: 'var(--bg-elevated)', border: '1px solid var(--border-color)', borderRadius: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <strong style={{ fontSize: '0.84rem' }}>
                    {socialListView === 'followers' ? `Followers (${followersList.length})` : `Following (${followingList.length})`}
                  </strong>
                  <button type="button" onClick={() => setSocialListView(null)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.78rem' }}>
                    Close
                  </button>
                </div>
                {(socialListView === 'followers' ? followersList : followingList).length === 0 ? (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No users to display yet.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 150, overflowY: 'auto' }}>
                    {(socialListView === 'followers' ? followersList : followingList).map((entry, idx) => {
                      const person = entry.follower || entry.following || entry;
                      return (
                        <div key={person?._id || idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                          <span style={{ fontWeight: 600 }}>{person?.name || 'Member'}</span>
                          <span style={{ color: 'var(--text-muted)' }}>{person?.channelName || ''}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* User's Posts Feed */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.9rem',
                fontWeight: 600,
                color: 'var(--text-secondary)'
              }}
            >
              <Grid size={16} />
              <span>Posts by {targetUser?.name || 'User'}</span>
            </div>

            {loadingPosts ? (
              <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                Loading posts...
              </div>
            ) : profilePosts.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '30px',
                  color: 'var(--text-muted)',
                  fontSize: '0.85rem'
                }}
              >
                No public posts yet.
              </div>
            ) : (
              profilePosts.map((post) => (
                <PostCard
                  key={post._id}
                  post={post}
                  currentUser={currentUser || (currentUserId ? { _id: currentUserId, id: currentUserId } : null)}
                  onPostUpdated={(updated) => {
                    setProfilePosts((prev) =>
                      prev.map((p) => (p._id === updated._id ? updated : p))
                    );
                  }}
                  onPostDeleted={(deletedId) => {
                    setProfilePosts((prev) => prev.filter((p) => p._id !== deletedId));
                  }}
                  showToast={showToast}
                />
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default UserProfileModal;
