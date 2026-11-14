const Post = require('../models/Post');

const POST_EDIT_WINDOW_MINUTES = parseInt(process.env.POST_EDIT_WINDOW_MINUTES, 10) || 15;

/**
 * Middleware to enforce the 15-minute post editing window and author authorization
 */
const checkEditWindow = async (req, res, next) => {
  try {
    const postId = req.params.id || req.params.postId;

    if (!postId) {
      return res.status(400).json({
        success: false,
        message: 'Post ID is required.'
      });
    }

    const post = await Post.findById(postId);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found.'
      });
    }

    // Authorization: Only the author can edit
    if (post.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        code: 'UNAUTHORIZED_POST_EDIT',
        message: 'You are not authorized to edit this post.'
      });
    }

    // Check time restriction (15-minute window)
    const createdAtTime = new Date(post.createdAt).getTime();
    const currentTime = Date.now();
    const elapsedMinutes = (currentTime - createdAtTime) / (60 * 1000);

    if (elapsedMinutes > POST_EDIT_WINDOW_MINUTES) {
      const minutesAgo = Math.floor(elapsedMinutes);
      return res.status(403).json({
        success: false,
        code: 'EDIT_WINDOW_EXPIRED',
        message: `Post editing is only permitted within ${POST_EDIT_WINDOW_MINUTES} minutes of publication (created ${minutesAgo} minute(s) ago). This post can no longer be edited.`,
        allowedWindowMinutes: POST_EDIT_WINDOW_MINUTES,
        elapsedMinutes: Math.round(elapsedMinutes * 10) / 10
      });
    }

    // Attach post to request
    req.post = post;
    next();
  } catch (error) {
    console.error('Error in checkEditWindow middleware:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to verify post edit window.'
    });
  }
};

/**
 * Middleware to authorize post deletion (author or admin, without time limitation)
 */
const checkPostDeletionAuth = async (req, res, next) => {
  try {
    const postId = req.params.id || req.params.postId;

    if (!postId) {
      return res.status(400).json({
        success: false,
        message: 'Post ID is required.'
      });
    }

    const post = await Post.findById(postId);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found.'
      });
    }

    // Authorization: author or admin
    const isAuthor = post.author.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isAuthor && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to delete this post.'
      });
    }

    req.post = post;
    next();
  } catch (error) {
    console.error('Error in checkPostDeletionAuth middleware:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to verify post deletion authorization.'
    });
  }
};

module.exports = {
  checkEditWindow,
  checkPostDeletionAuth,
  POST_EDIT_WINDOW_MINUTES
};
