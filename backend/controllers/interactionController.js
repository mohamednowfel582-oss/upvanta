const Post = require('../models/Post');
const PostComment = require('../models/PostComment');
const Notification = require('../models/Notification');
const User = require('../models/User');
const mongoose = require('mongoose');
const { checkPostDuplicate, canUserViewPost, parseContentTags, resolveMentionedUserIds } = require('../utils/postSecurity');

/**
 * 1. Toggle Like on Post
 * @route POST /api/public-space/posts/:id/like
 */
exports.toggleLikePost = async (req, res) => {
  try {
    const postId = req.params.id;
    const post = await Post.findById(postId);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found.'
      });
    }

    const canView = await canUserViewPost(post, req.user._id);
    if (!canView) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to interact with this post.'
      });
    }

    post.likes = post.likes || [];
    const userIdStr = req.user._id.toString();
    const existingIndex = post.likes.findIndex((id) => id.toString() === userIdStr);
    let isLiked = false;

    if (existingIndex > -1) {
      // Unlike
      post.likes.splice(existingIndex, 1);
      post.likesCount = Math.max(0, (post.likesCount || 1) - 1);
      isLiked = false;
      await Post.findByIdAndUpdate(postId, {
        likes: post.likes,
        likesCount: post.likesCount
      });
    } else {
      // Like
      post.likes.push(req.user._id);
      post.likesCount = (post.likesCount || 0) + 1;
      isLiked = true;
      await Post.findByIdAndUpdate(postId, {
        likes: post.likes,
        likesCount: post.likesCount
      });

      // Dispatch notification if not liking own post
      if (post.author.toString() !== userIdStr) {
        await Notification.create({
          recipient: post.author,
          sender: req.user._id,
          type: 'POST_LIKE',
          entityId: post._id,
          entityModel: 'Post',
          message: `${req.user.name || 'Someone'} liked your post.`
        });
      }
    }

    return res.status(200).json({
      success: true,
      isLiked,
      likesCount: post.likesCount,
      message: isLiked ? 'Post liked.' : 'Post unliked.'
    });
  } catch (error) {
    console.error('Error toggling like:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update like status.'
    });
  }
};

/**
 * 2. Add Comment (supports root comments and threaded replies)
 * @route POST /api/public-space/posts/:id/comments
 */
exports.addComment = async (req, res) => {
  try {
    const postId = req.params.id;
    const { content, parentCommentId } = req.body;

    if (!content || !content.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Comment content cannot be empty.'
      });
    }

    if (content.length > 1000) {
      return res.status(400).json({
        success: false,
        message: 'Comment cannot exceed 1000 characters.'
      });
    }

    const post = await Post.findById(postId);
    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found.'
      });
    }

    const canView = await canUserViewPost(post, req.user._id);
    if (!canView) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to comment on this post.'
      });
    }

    // Verify parent comment if provided
    let parentComment = null;
    if (parentCommentId) {
      parentComment = await PostComment.findById(parentCommentId);
      if (!parentComment || parentComment.postId.toString() !== postId.toString()) {
        return res.status(400).json({
          success: false,
          message: 'Invalid parent comment reference.'
        });
      }
    }

    const { mentions } = parseContentTags(content);
    const mentionedUserIds = await resolveMentionedUserIds(mentions);

    const comment = await PostComment.create({
      postId: post._id,
      author: req.user._id,
      content: content.trim(),
      parentCommentId: parentCommentId || null,
      mentions: mentionedUserIds
    });

    // Increment post comment count
    await Post.findByIdAndUpdate(postId, { $inc: { commentsCount: 1 } });

    // Notification to post author
    if (post.author.toString() !== req.user._id.toString()) {
      await Notification.create({
        recipient: post.author,
        sender: req.user._id,
        type: 'POST_COMMENT',
        entityId: post._id,
        entityModel: 'Post',
        message: `${req.user.name || 'Someone'} commented on your post.`
      });
    }

    // Notification to parent comment author if reply
    if (parentComment && parentComment.author.toString() !== req.user._id.toString()) {
      await Notification.create({
        recipient: parentComment.author,
        sender: req.user._id,
        type: 'POST_COMMENT',
        entityId: post._id,
        entityModel: 'PostComment',
        message: `${req.user.name || 'Someone'} replied to your comment.`
      });
    }

    // Notification to mentioned users in comment
    if (mentionedUserIds.length > 0) {
      for (const mentionedId of mentionedUserIds) {
        if (
          mentionedId.toString() !== req.user._id.toString() &&
          mentionedId.toString() !== post.author.toString() &&
          (!parentComment || mentionedId.toString() !== parentComment.author.toString())
        ) {
          await Notification.create({
            recipient: mentionedId,
            sender: req.user._id,
            type: 'POST_MENTION',
            entityId: post._id,
            entityModel: 'PostComment',
            message: `${req.user.name || 'A user'} mentioned you in a comment.`
          });
        }
      }
    }

    return res.status(201).json({
      success: true,
      message: 'Comment added successfully.',
      comment
    });
  } catch (error) {
    console.error('Error adding comment:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to add comment.'
    });
  }
};

/**
 * 3. Delete Comment
 * @route DELETE /api/public-space/comments/:commentId
 */
exports.deleteComment = async (req, res) => {
  try {
    const commentId = req.params.commentId;
    const comment = await PostComment.findById(commentId);

    if (!comment) {
      return res.status(404).json({
        success: false,
        message: 'Comment not found.'
      });
    }

    const post = await Post.findById(comment.postId);

    // Authorization: comment author or post owner
    const isCommentAuthor = comment.author.toString() === req.user._id.toString();
    const isPostOwner = post && post.author.toString() === req.user._id.toString();

    if (!isCommentAuthor && !isPostOwner) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to delete this comment.'
      });
    }

    let deletedCount = 1;
    if (PostComment.find) {
      const replies = await PostComment.find({ parentCommentId: commentId });
      if (Array.isArray(replies) && replies.length > 0) {
        deletedCount += replies.length;
        await PostComment.deleteMany({ parentCommentId: commentId });
      }
    }

    if (PostComment.findByIdAndDelete) {
      await PostComment.findByIdAndDelete(commentId);
    } else {
      await PostComment.deleteMany({ _id: commentId });
    }

    // Decrement post commentsCount accurately
    if (post) {
      await Post.findByIdAndUpdate(post._id, { $inc: { commentsCount: -deletedCount } });
    }

    return res.status(200).json({
      success: true,
      message: 'Comment deleted successfully.'
    });
  } catch (error) {
    console.error('Error deleting comment:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete comment.'
    });
  }
};

/**
 * 4. Get Comments for a Post
 * @route GET /api/public-space/posts/:id/comments
 */
exports.getPostComments = async (req, res) => {
  try {
    const postId = req.params.id;
    const post = await Post.findById(postId);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found.'
      });
    }

    const canView = await canUserViewPost(post, req.user ? req.user._id : null);
    if (!canView) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to view comments on this post.'
      });
    }

    let comments = [];
    if (PostComment.find) {
      const q = PostComment.find({ postId });
      if (q.sort) q.sort({ createdAt: 1 });
      comments = await q;
    }

    // Attach populated author details
    const populatedComments = [];
    for (const c of comments) {
      let authorObj = c.author;
      if (!c.author || typeof c.author !== 'object' || !c.author.name) {
        const authorUser = await User.findById(c.author);
        if (authorUser) {
          authorObj = {
            _id: authorUser._id,
            id: authorUser._id,
            name: authorUser.fullName || authorUser.name || 'Community Member',
            avatar: authorUser.avatar || 'default.png',
            channelName: authorUser.channelName || `@${(authorUser.fullName || authorUser.name || 'creator').toLowerCase().replace(/\s+/g, '')}`
          };
        }
      }
      const commentObj = c.toObject ? c.toObject() : { ...c };
      commentObj.author = authorObj;
      populatedComments.push(commentObj);
    }

    return res.status(200).json({
      success: true,
      count: populatedComments.length,
      comments: populatedComments
    });
  } catch (error) {
    console.error('Error fetching comments:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve comments.'
    });
  }
};

/**
 * 5. Share a Post (Repost with Commentary)
 * @route POST /api/public-space/posts/:id/share
 */
exports.sharePost = async (req, res) => {
  try {
    const originalPostId = req.params.id;
    const commentary = (req.body && (req.body.commentary !== undefined ? req.body.commentary : req.body.content)) || '';
    const requestedPrivacy = (req.body && req.body.privacy) || 'PUBLIC';

    const originalPost = await Post.findById(originalPostId);
    if (!originalPost) {
      return res.status(404).json({
        success: false,
        message: 'Original post not found.'
      });
    }

    const canView = await canUserViewPost(originalPost, req.user._id);
    if (!canView) {
      return res.status(403).json({
        success: false,
        message: 'You cannot share a post you do not have permission to view.'
      });
    }

    // Never leak FRIENDS_ONLY or PRIVATE posts into PUBLIC shares
    let privacy = requestedPrivacy;
    if (originalPost.privacy === 'PRIVATE') {
      privacy = 'PRIVATE';
    } else if (originalPost.privacy === 'FRIENDS_ONLY' && privacy === 'PUBLIC') {
      privacy = 'FRIENDS_ONLY';
    }

    const idempotencyKey = await checkPostDuplicate(Post, req.user._id, commentary || `share:${originalPostId}`, originalPost.mediaUrls || []);

    const { hashtags, mentions } = parseContentTags(commentary);
    const mentionedUserIds = await resolveMentionedUserIds(mentions);

    // Fetch original author details for quote repost embedding
    let origAuthor = null;
    if (originalPost.author) {
      origAuthor = await User.findById(originalPost.author);
    }
    const origAuthorName = origAuthor ? (origAuthor.name || origAuthor.channelName) : 'User';

    // Create shared post
    const sharedPost = await Post.create({
      author: req.user._id,
      content: commentary.trim() || `Shared post by ${origAuthorName}`,
      originalPostId: originalPost._id,
      mediaType: originalPost.mediaType,
      mediaUrls: originalPost.mediaUrls,
      hashtags,
      mentions: mentionedUserIds,
      privacy,
      friendCountAtCreation: req.postingQuota ? req.postingQuota.friendCount : 0,
      idempotencyKey
    });

    // Notify mentioned users in commentary
    if (mentionedUserIds.length > 0) {
      for (const mentionedId of mentionedUserIds) {
        if (mentionedId.toString() !== req.user._id.toString()) {
          await Notification.create({
            recipient: mentionedId,
            sender: req.user._id,
            type: 'POST_MENTION',
            entityId: sharedPost._id,
            entityModel: 'Post',
            message: `${req.user.name || 'Someone'} mentioned you in a shared post.`
          });
        }
      }
    }

    // Increment original post shares count
    await Post.findByIdAndUpdate(originalPostId, { $inc: { sharesCount: 1 } });

    // Notify original post author
    if (originalPost.author.toString() !== req.user._id.toString()) {
      await Notification.create({
        recipient: originalPost.author,
        sender: req.user._id,
        type: 'POST_SHARE',
        entityId: sharedPost._id,
        entityModel: 'Post',
        message: `${req.user.name || 'Someone'} shared your post.`
      });
    }

    const sharedPostObj = typeof sharedPost.toObject === 'function' ? sharedPost.toObject() : { ...sharedPost };
    sharedPostObj.originalPost = {
      _id: originalPost._id,
      content: originalPost.content,
      mediaType: originalPost.mediaType,
      mediaUrls: originalPost.mediaUrls,
      author: origAuthor ? {
        _id: origAuthor._id,
        name: origAuthor.name,
        channelName: origAuthor.channelName,
        avatar: origAuthor.avatar
      } : originalPost.author,
      createdAt: originalPost.createdAt
    };

    return res.status(201).json({
      success: true,
      message: 'Post shared successfully.',
      sharedPost: sharedPostObj
    });
  } catch (error) {
    console.error('Error sharing post:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to share post.'
    });
  }
};
