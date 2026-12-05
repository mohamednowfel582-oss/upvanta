import React, { useState, useEffect } from 'react';
import {
  Heart,
  MessageSquare,
  Share2,
  Bookmark,
  Eye,
  MoreVertical,
  Edit3,
  Trash2,
  Flag,
  Globe,
  Users,
  Lock,
  Clock,
  User as UserIcon
} from 'lucide-react';
import { publicSpaceAPI, resolveMediaUrl } from '../../services/api';
import { PostComments } from './PostComments';
import { EditPostModal } from './EditPostModal';
import { SharePostModal } from './SharePostModal';
import { ReportPostModal } from './ReportPostModal';

export const PostCard = ({
  post: initialPost,
  currentUser,
  onPostUpdated,
  onPostShared,
  onPostDeleted,
  onHashtagClick,
  onUserClick,
  showToast
}) => {
  const currentUid = (currentUser?._id || currentUser?.id)?.toString() || null;
  const [post, setPost] = useState(initialPost);
  const [isLiked, setIsLiked] = useState(Boolean(initialPost.isLiked));
  const [likesCount, setLikesCount] = useState(initialPost.likesCount || 0);
  const [isSaved, setIsSaved] = useState(Boolean(initialPost.isSaved));
  const [savesCount, setSavesCount] = useState(initialPost.savesCount || 0);
  const [commentsCount, setCommentsCount] = useState(initialPost.commentsCount || 0);
  const [showComments, setShowComments] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Modals state
  const [showEditModal, setShowEditModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);

  useEffect(() => {
    setPost(initialPost);
  }, [initialPost]);

  // Synchronize initial like/save states if present
  useEffect(() => {
    if (currentUid) {
      if (Array.isArray(post.likes)) {
        setIsLiked(post.likes.some((id) => (id?._id || id)?.toString() === currentUid));
      }
      if (post.isSaved !== undefined) {
        setIsSaved(Boolean(post.isSaved));
      } else if (Array.isArray(currentUser?.savedPosts)) {
        setIsSaved(currentUser.savedPosts.some((id) => (id?._id || id)?.toString() === post._id?.toString()));
      }
    }
  }, [currentUid, currentUser, post.likes, post.isSaved, post._id]);

  const author = post.authorDetails || (typeof post.author === 'object' && post.author.name ? post.author : {});
  const authorId = (post.author?._id || post.author || author._id || author)?.toString();
  const isAuthor = currentUid && authorId === currentUid;
  const authorName = author.name || (isAuthor ? (currentUser.fullName || currentUser.name) : 'Community Member');
  const authorChannel = author.channelName || `@creator_${authorId?.slice(-4) || 'user'}`;

  // Check 15-minute edit window status
  const createdAtTime = new Date(post.createdAt).getTime();
  const elapsedMinutes = (Date.now() - createdAtTime) / (60 * 1000);
  const canEdit = isAuthor && elapsedMinutes <= 15;

  // Toggle Like
  const handleToggleLike = async () => {
    if (!currentUser) {
      showToast('Please sign in to like posts.', 'warning');
      return;
    }

    // Optimistic UI update
    const prevLiked = isLiked;
    const prevCount = likesCount;
    setIsLiked(!prevLiked);
    setLikesCount(prevLiked ? Math.max(0, prevCount - 1) : prevCount + 1);

    try {
      const res = await publicSpaceAPI.toggleLikePost(post._id);
      if (res.success) {
        setIsLiked(Boolean(res.isLiked));
        setLikesCount(res.likesCount);
      } else {
        // Rollback
        setIsLiked(prevLiked);
        setLikesCount(prevCount);
      }
    } catch (err) {
      setIsLiked(prevLiked);
      setLikesCount(prevCount);
      showToast(err.message || 'Failed to update like status.', 'error');
    }
  };

  // Toggle Save (Bookmark)
  const handleToggleSave = async () => {
    if (!currentUser) {
      showToast('Please sign in to save bookmarks.', 'warning');
      return;
    }

    try {
      const res = await publicSpaceAPI.toggleSavePost(post._id);
      if (res.success) {
        setIsSaved(Boolean(res.isSaved));
        setSavesCount(res.savesCount);
        showToast(res.message || (res.isSaved ? 'Post bookmarked.' : 'Bookmark removed.'), 'success');
      }
    } catch (err) {
      showToast(err.message || 'Failed to update bookmark.', 'error');
    }
  };

  // Delete Post
  const handleDeletePost = async () => {
    setMenuOpen(false);
    if (!window.confirm('Are you sure you want to delete this post? This action cannot be undone.')) {
      return;
    }

    try {
      const res = await publicSpaceAPI.deletePost(post._id);
      if (res.success) {
        showToast('Post deleted successfully.', 'success');
        if (onPostDeleted) onPostDeleted(post._id);
      }
    } catch (err) {
      showToast(err.message || 'Failed to delete post.', 'error');
    }
  };

  // Format relative time
  const formatTimeAgo = (dateStr) => {
    const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return new Date(dateStr).toLocaleDateString();
  };

  // Render clickable hashtags & mentions in post content
  const renderRichContent = (text = '') => {
    const tokens = text.split(/((?:^|\s)#[a-zA-Z0-9_]{2,30}|(?:^|\s)@[a-zA-Z0-9_]{2,30})/g);
    return tokens.map((token, i) => {
      const trimmed = token.trim();
      if (trimmed.startsWith('#')) {
        const tag = trimmed.slice(1).toLowerCase();
        return (
          <span
            key={i}
            className="ps-clickable-hashtag"
            onClick={(e) => {
              e.stopPropagation();
              if (onHashtagClick) onHashtagClick(tag);
            }}
          >
            {token}
          </span>
        );
      }
      if (trimmed.startsWith('@')) {
        const username = trimmed.slice(1).toLowerCase();
        return (
          <span
            key={i}
            className="ps-clickable-mention"
            onClick={(e) => {
              e.stopPropagation();
              const matchedMention = Array.isArray(post.mentions)
                ? post.mentions.find(
                    (m) =>
                      typeof m === 'object' &&
                      (String(m.channelName || '').replace(/^@/, '').toLowerCase() === username ||
                        String(m.name || '').toLowerCase() === username)
                  )
                : null;
              if (matchedMention && onUserClick) {
                onUserClick(matchedMention._id || matchedMention.id || matchedMention);
              } else if (authorChannel.replace(/^@/, '').toLowerCase() === username && onUserClick) {
                onUserClick(authorId);
              } else if (showToast) {
                showToast(`@${trimmed.slice(1)} mentioned`, 'info');
              }
            }}
          >
            {token}
          </span>
        );
      }
      return token;
    });
  };

  // Privacy Icon
  const getPrivacyIcon = () => {
    if (post.privacy === 'FRIENDS_ONLY') return <Users size={12} color="#a78bfa" />;
    if (post.privacy === 'PRIVATE') return <Lock size={12} color="#f59e0b" />;
    return <Globe size={12} color="#60a5fa" />;
  };

  return (
    <div className="ps-post-card">
      {/* Post Header */}
      <div className="ps-post-header">
        <div className="ps-post-author-info">
          <div
            className="ps-avatar-circle"
            onClick={() => onUserClick && onUserClick(authorId)}
            style={{ cursor: 'pointer' }}
          >
            {authorName ? authorName[0].toUpperCase() : 'U'}
          </div>
          <div className="ps-author-text">
            <span
              className="ps-author-name"
              onClick={() => onUserClick && onUserClick(authorId)}
            >
              {authorName}
            </span>
            <div className="ps-post-meta">
              <span className="ps-author-channel">{authorChannel}</span>
              <span>•</span>
              <span>{formatTimeAgo(post.createdAt)}</span>
              <span>•</span>
              <span className="ps-privacy-badge">
                {getPrivacyIcon()}
                <span>{post.privacy === 'FRIENDS_ONLY' ? 'Friends' : post.privacy === 'PRIVATE' ? 'Private' : 'Public'}</span>
              </span>
              {post.isEdited && <span className="ps-edited-badge">Edited</span>}
            </div>
          </div>
        </div>

        {/* Options Menu (Three dots) */}
        <div className="ps-post-menu-wrap">
          <button
            type="button"
            className="ps-icon-btn"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Post actions"
          >
            <MoreVertical size={18} />
          </button>

          {menuOpen && (
            <div className="ps-menu-dropdown">
              {isAuthor && canEdit && (
                <button
                  type="button"
                  className="ps-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    setShowEditModal(true);
                  }}
                >
                  <Edit3 size={15} />
                  <span>Edit post ({15 - Math.floor(elapsedMinutes)}m left)</span>
                </button>
              )}

              {isAuthor && (
                <button
                  type="button"
                  className="ps-menu-item danger"
                  onClick={handleDeletePost}
                >
                  <Trash2 size={15} />
                  <span>Delete post</span>
                </button>
              )}

              {!isAuthor && (
                <>
                  <button
                    type="button"
                    className="ps-menu-item"
                    onClick={() => {
                      setMenuOpen(false);
                      if (onUserClick) onUserClick(authorId);
                    }}
                  >
                    <UserIcon size={15} />
                    <span>View profile</span>
                  </button>
                  <button
                    type="button"
                    className="ps-menu-item danger"
                    onClick={() => {
                      setMenuOpen(false);
                      setShowReportModal(true);
                    }}
                  >
                    <Flag size={15} />
                    <span>Report post</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Post Content Body */}
      <div className="ps-post-content">{renderRichContent(post.content)}</div>

      {/* Embedded Quote Repost Preview */}
      {post.originalPost && (
        <div className="ps-shared-quote-box" style={{ margin: '8px 0 12px 0' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            <div className="ps-avatar-circle small" style={{ width: 24, height: 24, fontSize: '0.75rem' }}>
              {(post.originalPost.author?.name || 'U')[0]?.toUpperCase()}
            </div>
            <span style={{ fontWeight: 600, fontSize: '0.86rem' }}>
              {post.originalPost.author?.name || 'Community Member'}
            </span>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              {post.originalPost.author?.channelName || ''}
            </span>
          </div>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.45, margin: 0 }}>
            {post.originalPost.content}
          </p>
        </div>
      )}

      {/* Post Media Gallery */}
      {Array.isArray(post.mediaUrls) && post.mediaUrls.length > 0 && (
        <div className="ps-post-media-gallery">
          {post.mediaType === 'VIDEO' ? (
            <div className="ps-media-video">
              <video src={resolveMediaUrl(post.mediaUrls[0])} controls preload="metadata" />
            </div>
          ) : (
            <div className={`ps-media-grid-${Math.min(4, post.mediaUrls.length)}`}>
              {post.mediaUrls.slice(0, 4).map((url, idx) => (
                <img key={idx} src={resolveMediaUrl(url)} alt={`Post media asset ${idx + 1}`} loading="lazy" decoding="async" />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Engagement Action Bar */}
      <div className="ps-post-engagement-bar">
        <div className="ps-engagement-group">
          {/* Like */}
          <button
            type="button"
            className={`ps-action-btn ${isLiked ? 'liked' : ''}`}
            onClick={handleToggleLike}
            title={isLiked ? 'Unlike' : 'Like'}
          >
            <Heart size={18} fill={isLiked ? '#ff0033' : 'none'} color={isLiked ? '#ff0033' : 'currentColor'} />
            <span>{likesCount}</span>
          </button>

          {/* Comment */}
          <button
            type="button"
            className="ps-action-btn"
            onClick={() => setShowComments(!showComments)}
            title="Comments"
          >
            <MessageSquare size={18} />
            <span>{commentsCount}</span>
          </button>

          {/* Share */}
          <button
            type="button"
            className="ps-action-btn"
            onClick={() => {
              if (!currentUser) {
                showToast('Please sign in to share posts.', 'warning');
                return;
              }
              setShowShareModal(true);
            }}
            title="Share / Repost"
          >
            <Share2 size={18} />
            <span>{post.sharesCount || 0}</span>
          </button>

          {/* Save / Bookmark */}
          <button
            type="button"
            className={`ps-action-btn ${isSaved ? 'saved' : ''}`}
            onClick={handleToggleSave}
            title={isSaved ? 'Remove Bookmark' : 'Save Post'}
          >
            <Bookmark size={18} fill={isSaved ? '#f59e0b' : 'none'} color={isSaved ? '#f59e0b' : 'currentColor'} />
          </button>
        </div>

        {/* View Count */}
        <div className="ps-views-stat" title={`${post.viewsCount || 0} views`}>
          <Eye size={15} />
          <span>{post.viewsCount || 0}</span>
        </div>
      </div>

      {/* Collapsible Comments Section */}
      {showComments && (
        <PostComments
          postId={post._id}
          postAuthorId={authorId}
          currentUser={currentUser}
          onCommentCountChanged={(count) => setCommentsCount(count)}
          showToast={showToast}
        />
      )}

      {/* Modals */}
      {showEditModal && (
        <EditPostModal
          post={post}
          onClose={() => setShowEditModal(false)}
          onPostUpdated={(updated) => {
            setPost(updated);
            if (onPostUpdated) onPostUpdated(updated);
          }}
          showToast={showToast}
        />
      )}

      {showShareModal && (
        <SharePostModal
          post={post}
          onClose={() => setShowShareModal(false)}
          onPostShared={(sharedPost) => {
            setPost((prev) => ({ ...prev, sharesCount: (prev.sharesCount || 0) + 1 }));
            if (onPostShared) onPostShared(sharedPost);
          }}
          showToast={showToast}
        />
      )}

      {showReportModal && (
        <ReportPostModal
          post={post}
          onClose={() => setShowReportModal(false)}
          showToast={showToast}
        />
      )}
    </div>
  );
};
