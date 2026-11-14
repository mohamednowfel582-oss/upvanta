import React, { useState, useEffect } from 'react';
import { Send, CornerDownRight, Trash2, X, MessageSquare, AlertCircle } from 'lucide-react';
import { publicSpaceAPI } from '../../services/api';

export const PostComments = ({ postId, postAuthorId, currentUser, onCommentCountChanged, showToast }) => {
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [replyingTo, setReplyingTo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Fetch comments
  const fetchComments = async () => {
    try {
      const res = await publicSpaceAPI.getComments(postId);
      if (res.success && Array.isArray(res.comments)) {
        setComments(res.comments);
        if (onCommentCountChanged) onCommentCountChanged(res.comments.length);
      }
    } catch (err) {
      console.error('Error fetching comments:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchComments();
  }, [postId]);

  // Submit comment or reply
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    if (!currentUser) {
      showToast('Please sign in to join the conversation.', 'warning');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    try {
      const payload = {
        content: newComment.trim(),
        parentCommentId: replyingTo ? replyingTo._id : null
      };

      const res = await publicSpaceAPI.addComment(postId, payload);
      if (res.success && res.comment) {
        setNewComment('');
        setReplyingTo(null);
        showToast('Comment added!', 'success');
        await fetchComments();
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to submit comment.');
    } finally {
      setSubmitting(false);
    }
  };

  // Delete comment
  const handleDeleteComment = async (commentId) => {
    if (!window.confirm('Are you sure you want to delete this comment?')) return;

    try {
      const res = await publicSpaceAPI.deleteComment(commentId);
      if (res.success) {
        showToast('Comment deleted.', 'success');
        setComments((prev) => prev.filter((c) => c._id !== commentId));
        if (onCommentCountChanged) onCommentCountChanged(Math.max(0, comments.length - 1));
      }
    } catch (err) {
      showToast(err.message || 'Failed to delete comment.', 'error');
    }
  };

  // Group comments: top-level vs replies
  const rootComments = comments.filter((c) => !c.parentCommentId);
  const getRepliesFor = (parentId) =>
    comments.filter((c) => c.parentCommentId && c.parentCommentId.toString() === parentId.toString());

  // Format relative time
  const formatTimeAgo = (dateStr) => {
    const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  };

  return (
    <div className="ps-comments-section">
      {/* Replying banner */}
      {replyingTo && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--bg-elevated)', padding: '6px 12px', borderRadius: '8px', fontSize: '0.82rem', color: '#a78bfa' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <CornerDownRight size={14} />
            <span>Replying to <strong>{replyingTo.authorName || 'comment'}</strong></span>
          </div>
          <button
            type="button"
            onClick={() => setReplyingTo(null)}
            style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Comment Input */}
      {currentUser ? (
        <form onSubmit={handleSubmit} className="ps-comment-input-box">
          <div className="ps-avatar-circle small">
            {currentUser?.name ? currentUser.name[0].toUpperCase() : 'U'}
          </div>
          <input
            type="text"
            className="ps-comment-input"
            placeholder={replyingTo ? `Write a reply...` : `Add a comment... (use @username)`}
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            maxLength={1000}
            disabled={submitting}
          />
          <button
            type="submit"
            className="ps-comment-send-btn"
            disabled={submitting || !newComment.trim()}
            title="Send comment"
          >
            <Send size={15} />
          </button>
        </form>
      ) : (
        <div style={{ textAlign: 'center', padding: '10px', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
          Please sign in to join the discussion.
        </div>
      )}

      {errorMsg && (
        <div style={{ color: '#ef4444', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <AlertCircle size={14} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Comments List */}
      {loading ? (
        <div style={{ color: 'var(--text-muted)', fontSize: '0.86rem', textAlign: 'center', padding: '12px' }}>
          Loading comments...
        </div>
      ) : rootComments.length === 0 ? (
        <div style={{ color: 'var(--text-muted)', fontSize: '0.86rem', textAlign: 'center', padding: '12px' }}>
          No comments yet. Start the conversation!
        </div>
      ) : (
        <div className="ps-comments-list">
          {rootComments.map((comment) => {
            const replies = getRepliesFor(comment._id);
            const isCommentAuthor = currentUser && (comment.author?._id || comment.author)?.toString() === currentUser._id?.toString();
            const isPostOwner = currentUser && postAuthorId && postAuthorId.toString() === currentUser._id?.toString();
            const canDelete = isCommentAuthor || isPostOwner;
            const authorName = comment.author?.name || 'Community Member';

            return (
              <div key={comment._id} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {/* Root Comment */}
                <div className="ps-comment-item">
                  <div className="ps-avatar-circle small">
                    {authorName[0]?.toUpperCase() || 'U'}
                  </div>
                  <div className="ps-comment-bubble">
                    <div className="ps-comment-header">
                      <span className="ps-comment-author">{authorName}</span>
                      <span className="ps-comment-time">{formatTimeAgo(comment.createdAt)}</span>
                    </div>
                    <div className="ps-comment-body">{comment.content}</div>

                    <div className="ps-comment-actions">
                      {currentUser && (
                        <button
                          type="button"
                          className="ps-reply-btn"
                          onClick={() => setReplyingTo({ _id: comment._id, authorName })}
                        >
                          Reply
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          className="ps-del-comment-btn"
                          onClick={() => handleDeleteComment(comment._id)}
                          title="Delete comment"
                        >
                          <Trash2 size={12} style={{ display: 'inline', marginRight: '3px' }} />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Nested Threaded Replies */}
                {replies.map((reply) => {
                  const isReplyAuthor = currentUser && (reply.author?._id || reply.author)?.toString() === currentUser._id?.toString();
                  const canDeleteReply = isReplyAuthor || isPostOwner;
                  const replyAuthorName = reply.author?.name || 'Community Member';

                  return (
                    <div key={reply._id} className="ps-comment-item ps-threaded-reply">
                      <div className="ps-avatar-circle small" style={{ width: 28, height: 28, fontSize: '0.75rem' }}>
                        {replyAuthorName[0]?.toUpperCase() || 'U'}
                      </div>
                      <div className="ps-comment-bubble">
                        <div className="ps-comment-header">
                          <span className="ps-comment-author">{replyAuthorName}</span>
                          <span className="ps-comment-time">{formatTimeAgo(reply.createdAt)}</span>
                        </div>
                        <div className="ps-comment-body">{reply.content}</div>

                        <div className="ps-comment-actions">
                          {canDeleteReply && (
                            <button
                              type="button"
                              className="ps-del-comment-btn"
                              onClick={() => handleDeleteComment(reply._id)}
                            >
                              <Trash2 size={12} style={{ display: 'inline', marginRight: '3px' }} />
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
