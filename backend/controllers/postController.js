const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Post = require('../models/Post');
const PostComment = require('../models/PostComment');
const PostReport = require('../models/PostReport');
const Notification = require('../models/Notification');
const User = require('../models/User');
const Friendship = require('../models/Friendship');
const { uploadImage, uploadVideo, deleteMedia, extractCloudinaryPublicId } = require('../services/cloudinaryService');
const { validateImage, validateVideo } = require('../middleware/mediaValidationMiddleware');
const {
  checkPostDuplicate,
  canUserViewPost,
  parseContentTags,
  resolveMentionedUserIds,
  validatePostAntiSpam
} = require('../utils/postSecurity');
const { getUserPostingQuota } = require('../middleware/postingLimitMiddleware');

const PUBLIC_SPACE_UPLOADS_DIR = path.join(__dirname, '../uploads/public-space');

/**
 * 0. Upload genuine image/video media file (validated base64 data URI -> disk / Cloudinary)
 * @route POST /api/public-space/media/upload
 */
exports.uploadPostMedia = async (req, res) => {
  try {
    const { dataUri, fileName = 'upload', mediaType = 'IMAGE' } = req.body || {};

    if (!dataUri || typeof dataUri !== 'string' || !dataUri.startsWith('data:')) {
      return res.status(400).json({
        success: false,
        message: 'A valid base64 dataUri file payload is required.'
      });
    }

    const match = dataUri.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) {
      return res.status(400).json({
        success: false,
        message: 'Malformed media file encoding.'
      });
    }

    const mimetype = match[1].toLowerCase();
    const buffer = Buffer.from(match[2], 'base64');
    const fileDescriptor = { mimetype, size: buffer.length, originalname: fileName };

    const isVideo = String(mediaType).toUpperCase() === 'VIDEO' || mimetype.startsWith('video/');
    const check = isVideo ? validateVideo(fileDescriptor) : validateImage(fileDescriptor);
    if (!check.isValid) {
      return res.status(400).json({
        success: false,
        message: check.message
      });
    }

    // Deduplicate identical binary uploads by SHA-256 digest
    const hash = crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 24);
    const ext = path.extname(fileName) || (mimetype.split('/')[1] ? `.${mimetype.split('/')[1]}` : isVideo ? '.mp4' : '.png');

    const isProd = process.env.NODE_ENV === 'production';
    const cloudinary = require('../services/cloudinaryService');

    if (cloudinary.isConfigured()) {
      try {
        const result = isVideo ? await uploadVideo(dataUri) : await uploadImage(dataUri);
        if (result && result.url && !result.isSimulated) {
          return res.status(201).json({
            success: true,
            url: result.url,
            mediaType: isVideo ? 'VIDEO' : 'IMAGE',
            bytes: buffer.length,
            hash
          });
        }
      } catch (cloudErr) {
        if (isProd) {
          return res.status(502).json({
            success: false,
            code: 'MEDIA_STORAGE_ERROR',
            message: 'Persistent cloud media upload failed. Please try again shortly.'
          });
        }
        throw cloudErr;
      }
    }

    if (isProd) {
      return res.status(503).json({
        success: false,
        code: 'MEDIA_STORAGE_UNCONFIGURED',
        message: 'Persistent Cloudinary media storage is required in production.'
      });
    }

    if (!fs.existsSync(PUBLIC_SPACE_UPLOADS_DIR)) {
      fs.mkdirSync(PUBLIC_SPACE_UPLOADS_DIR, { recursive: true });
    }
    const safeExt = ext.replace(/[^a-zA-Z0-9.]/g, '') || (isVideo ? '.mp4' : '.png');
    const diskFilename = `${req.user._id.toString().slice(-6)}_${hash}${safeExt}`;
    const diskPath = path.join(PUBLIC_SPACE_UPLOADS_DIR, diskFilename);
    if (!fs.existsSync(diskPath)) {
      fs.writeFileSync(diskPath, buffer);
    }

    return res.status(201).json({
      success: true,
      url: `/uploads/public-space/${diskFilename}`,
      mediaType: isVideo ? 'VIDEO' : 'IMAGE',
      bytes: buffer.length,
      hash
    });
  } catch (error) {
    console.error('Error uploading post media:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to upload media file.'
    });
  }
};

/**
 * 1. Create a Post
 * @route POST /api/public-space/posts
 */
exports.createPost = async (req, res) => {
  try {
    const { content, mediaType = 'NONE', mediaUrls = [], linkedVideoId, privacy = 'PUBLIC' } = req.body;

    if (!content || !content.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Post content cannot be empty.'
      });
    }

    validatePostAntiSpam(content);

    // Security: Check persistent database duplicate prevention
    const idempotencyKey = await checkPostDuplicate(Post, req.user._id, content, mediaUrls);

    // Extract hashtags and mentions
    const { hashtags, mentions } = parseContentTags(content);
    const mentionedUserIds = await resolveMentionedUserIds(mentions);

    // Friend count at post creation
    const friendCount = req.postingQuota ? req.postingQuota.friendCount : await Friendship.getAcceptedFriendsCount(req.user._id);

    const post = await Post.create({
      author: req.user._id,
      content: content.trim(),
      mediaType,
      mediaUrls,
      linkedVideoId: linkedVideoId || null,
      hashtags,
      mentions: mentionedUserIds,
      privacy,
      friendCountAtCreation: friendCount,
      idempotencyKey
    });

    // Dispatch notifications for user mentions
    if (mentionedUserIds.length > 0) {
      for (const mentionedId of mentionedUserIds) {
        if (mentionedId.toString() !== req.user._id.toString()) {
          await Notification.create({
            recipient: mentionedId,
            sender: req.user._id,
            type: 'POST_MENTION',
            entityId: post._id,
            entityModel: 'Post',
            message: `${req.user.name || 'A user'} mentioned you in a post.`
          });
        }
      }
    }

    const postObj = typeof post.toObject === 'function' ? post.toObject() : { ...post };
    postObj.authorDetails = {
      _id: req.user._id,
      id: req.user._id,
      name: req.user.name || 'Member',
      channelName: req.user.channelName || `@${(req.user.name || 'member').toLowerCase().replace(/\s+/g, '')}`,
      avatar: req.user.avatar || ''
    };

    return res.status(201).json({
      success: true,
      message: 'Post published successfully.',
      post: postObj,
      quota: req.postingQuota || null
    });
  } catch (error) {
    if (error.code === 'SPAM_DETECTED') {
      return res.status(400).json({
        success: false,
        code: 'SPAM_DETECTED',
        message: error.message
      });
    }
    if (error.code === 'DUPLICATE_POST' || error.statusCode === 409) {
      return res.status(409).json({
        success: false,
        code: 'DUPLICATE_POST',
        message: error.message
      });
    }
    console.error('Error creating post:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create post.'
    });
  }
};

/**
 * 2. Get Single Post by ID
 * @route GET /api/public-space/posts/:id
 */
exports.getPostById = async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found.'
      });
    }

    // Verify privacy authorization
    const canView = await canUserViewPost(post, req.user ? req.user._id : null);
    if (!canView) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to view this post.'
      });
    }

    // Safely increment view count
    const updatedRecord = await Post.findByIdAndUpdate(post._id, { $inc: { viewsCount: 1 } });
    post.viewsCount = updatedRecord ? updatedRecord.viewsCount : (post.viewsCount || 0) + 1;

    // Attach contextual flags for requesting user
    const userId = req.user ? req.user._id.toString() : null;
    const isLiked = userId && Array.isArray(post.likes)
      ? post.likes.some((id) => id.toString() === userId)
      : false;

    let isSaved = false;
    if (userId) {
      const user = await User.findById(userId);
      isSaved = user && Array.isArray(user.savedPosts)
        ? user.savedPosts.some((id) => id.toString() === post._id.toString())
        : false;
    }

    // Attach authorDetails if not already present
    if (!post.authorDetails) {
      const authorId = post.author ? (post.author._id || post.author) : null;
      if (authorId) {
        const authorUser = await User.findById(authorId);
        if (authorUser) {
          post.authorDetails = {
            _id: authorUser._id,
            id: authorUser._id,
            name: authorUser.fullName || authorUser.name || 'Community Member',
            channelName: authorUser.channelName || `@${(authorUser.fullName || authorUser.name || 'creator').toLowerCase().replace(/\s+/g, '')}`,
            avatar: authorUser.avatar || 'default.png'
          };
        }
      }
    }

    // Attach originalPost details if this is a quote/shared post
    if (post.originalPostId && !post.originalPost) {
      const orig = await Post.findById(post.originalPostId);
      if (orig) {
        const origAuthor = await User.findById(orig.author);
        post.originalPost = {
          _id: orig._id,
          content: orig.content,
          mediaType: orig.mediaType,
          mediaUrls: orig.mediaUrls,
          author: origAuthor ? {
            _id: origAuthor._id,
            name: origAuthor.fullName || origAuthor.name || 'Community Member',
            channelName: origAuthor.channelName || `@${(origAuthor.fullName || origAuthor.name || 'creator').toLowerCase().replace(/\s+/g, '')}`,
            avatar: origAuthor.avatar || 'default.png'
          } : { name: 'Community Member', avatar: 'default.png' }
        };
      }
    }

    return res.status(200).json({
      success: true,
      post,
      isLiked,
      isSaved
    });
  } catch (error) {
    console.error('Error fetching post:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve post.'
    });
  }
};

/**
 * 3. Edit Post (guarded by checkEditWindow middleware: <= 15 minutes)
 * @route PUT /api/public-space/posts/:id
 */
exports.editPost = async (req, res) => {
  try {
    const post = req.post; // Provided by checkEditWindow
    const { content, mediaType, mediaUrls, privacy } = req.body;

    if (!content || !content.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Post content cannot be empty.'
      });
    }

    validatePostAntiSpam(content);

    const { hashtags, mentions } = parseContentTags(content);
    const mentionedUserIds = await resolveMentionedUserIds(mentions);

    const updateData = {
      content: content.trim(),
      hashtags,
      mentions: mentionedUserIds,
      isEdited: true,
      editedAt: new Date()
    };

    if (mediaType !== undefined) updateData.mediaType = mediaType;
    if (mediaUrls !== undefined) updateData.mediaUrls = mediaUrls;
    if (privacy !== undefined) updateData.privacy = privacy;

    const updatedPost = await Post.findByIdAndUpdate(post._id, updateData, { new: true });

    const updatedObj = updatedPost && typeof updatedPost.toObject === 'function'
      ? updatedPost.toObject()
      : { ...(updatedPost || post), ...updateData };
    updatedObj.authorDetails = {
      _id: req.user._id,
      id: req.user._id,
      name: req.user.name || 'Member',
      channelName: req.user.channelName || `@${(req.user.name || 'member').toLowerCase().replace(/\s+/g, '')}`,
      avatar: req.user.avatar || ''
    };

    return res.status(200).json({
      success: true,
      message: 'Post updated successfully.',
      post: updatedObj
    });
  } catch (error) {
    if (error.code === 'SPAM_DETECTED') {
      return res.status(400).json({
        success: false,
        code: 'SPAM_DETECTED',
        message: error.message
      });
    }
    console.error('Error editing post:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to edit post.'
    });
  }
};

/**
 * 4. Delete Post (guarded by checkPostDeletionAuth middleware: author or admin)
 * @route DELETE /api/public-space/posts/:id
 */
exports.deletePost = async (req, res) => {
  try {
    const post = req.post; // Provided by checkPostDeletionAuth

    // Fix 3: Capture media info before database deletion
    const mediaUrls = Array.isArray(post.mediaUrls) ? [...post.mediaUrls] : [];
    const mediaType = post.mediaType || 'NONE';

    if (Post.findByIdAndDelete) {
      await Post.findByIdAndDelete(post._id);
    } else {
      await Post.findByIdAndUpdate(post._id, { status: 'REMOVED' });
    }

    // Cascade delete associated comments, reports, and notifications
    await PostComment.deleteMany({ postId: post._id });
    await PostReport.deleteMany({ postId: post._id });
    await Notification.deleteMany({ entityId: post._id });

    // Fix 3: Cloudinary media asset cleanup
    // Safely delete Cloudinary media assets that are not referenced by any other post
    if (mediaUrls.length > 0 && (mediaType === 'IMAGE' || mediaType === 'VIDEO')) {
      const resourceType = mediaType === 'VIDEO' ? 'video' : 'image';

      for (const mediaUrl of mediaUrls) {
        try {
          // Check if any other post still references this asset (e.g. repost/shared post)
          const otherReferencingPost = await Post.findOne({
            _id: { $ne: post._id },
            mediaUrls: mediaUrl
          });

          if (!otherReferencingPost) {
            const publicId = extractCloudinaryPublicId(mediaUrl);
            if (publicId) {
              await deleteMedia(publicId, resourceType);
            }
          }
        } catch (mediaErr) {
          // Non-critical: Cloudinary failure must not fail the HTTP request or leave DB inconsistent
          console.error('[POST CONTROLLER] Cloudinary asset deletion non-fatal failure:', mediaErr.message);
        }
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Post deleted successfully.'
    });
  } catch (error) {
    console.error('Error deleting post:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete post.'
    });
  }
};

/**
 * 5. Get Posts Created by a Particular User
 * @route GET /api/public-space/users/:userId/posts
 */
exports.getUserPosts = async (req, res) => {
  try {
    const { userId } = req.params;
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;

    const targetUser = await User.findById(userId);
    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: 'User not found.'
      });
    }

    const currentUserId = req.user ? req.user._id.toString() : null;
    const isSelf = currentUserId === userId.toString();
    const isFriend = currentUserId ? await Friendship.areFriends(currentUserId, userId) : false;

    // Filter by privacy
    let privacyFilter = ['PUBLIC'];
    if (isSelf) {
      privacyFilter = ['PUBLIC', 'FRIENDS_ONLY', 'PRIVATE'];
    } else if (isFriend) {
      privacyFilter = ['PUBLIC', 'FRIENDS_ONLY'];
    }

    const query = {
      author: userId,
      privacy: { $in: privacyFilter },
      ...(isSelf ? {} : { status: 'ACTIVE' })
    };

    let posts = [];
    if (Post.find) {
      const q = Post.find(query);
      if (q.sort) q.sort({ createdAt: -1 });
      if (q.skip) q.skip(skip);
      if (q.limit) q.limit(limit);
      posts = await q;
    }

    const total = await Post.countDocuments(query);

    let savedIds = [];
    if (currentUserId) {
      const u = await User.findById(currentUserId);
      savedIds = (u && Array.isArray(u.savedPosts) ? u.savedPosts.map((id) => id.toString()) : []);
    }

    const targetAuthorDetails = {
      _id: targetUser._id,
      id: targetUser._id,
      name: targetUser.fullName || targetUser.name || 'Community Member',
      channelName: targetUser.channelName || `@${(targetUser.fullName || targetUser.name || 'creator').toLowerCase().replace(/\s+/g, '')}`,
      avatar: targetUser.avatar || 'default.png'
    };

    const enrichedPosts = posts.map((p) => {
      const obj = p.toObject ? p.toObject() : { ...p };
      const postIdStr = (p._id || p.id).toString();
      obj.isSaved = savedIds.includes(postIdStr);
      if (!obj.authorDetails) {
        obj.authorDetails = targetAuthorDetails;
      }
      return obj;
    });

    return res.status(200).json({
      success: true,
      count: enrichedPosts.length,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
      posts: enrichedPosts
    });
  } catch (error) {
    console.error('Error fetching user posts:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve user posts.'
    });
  }
};

/**
 * 6. Save or Unsave a Post (Bookmark)
 * @route POST /api/public-space/posts/:id/save
 */
exports.toggleSavePost = async (req, res) => {
  try {
    const postId = req.params.id;
    const post = await Post.findById(postId);

    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found.'
      });
    }

    // Fix 2: Bookmark Privacy Enforcement
    // Verify viewer authorization: private & friends-only posts cannot be bookmarked by unauthorized users
    const canView = await canUserViewPost(post, req.user._id);
    if (!canView) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to bookmark this post.'
      });
    }

    const user = await User.findById(req.user._id);
    user.savedPosts = user.savedPosts || [];

    const existingIndex = user.savedPosts.findIndex((id) => id.toString() === postId.toString());
    let isSaved = false;

    if (existingIndex > -1) {
      // Unsave
      user.savedPosts.splice(existingIndex, 1);
      await Post.findByIdAndUpdate(postId, { $inc: { savesCount: -1 } });
      isSaved = false;
    } else {
      // Save
      user.savedPosts.push(post._id);
      await Post.findByIdAndUpdate(postId, { $inc: { savesCount: 1 } });
      isSaved = true;
    }

    await user.save();

    const updatedPost = await Post.findById(postId);

    return res.status(200).json({
      success: true,
      isSaved,
      savesCount: updatedPost ? updatedPost.savesCount : post.savesCount,
      message: isSaved ? 'Post saved to bookmarks.' : 'Post removed from bookmarks.'
    });
  } catch (error) {
    console.error('Error toggling save post:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to save or unsave post.'
    });
  }
};

/**
 * 7. Get Posting Quota Status
 * @route GET /api/public-space/quota
 */
exports.getPostingQuotaStatus = async (req, res) => {
  try {
    const quota = await getUserPostingQuota(req.user._id);
    return res.status(200).json({
      success: true,
      quota
    });
  } catch (error) {
    console.error('Error fetching posting quota status:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve posting quota status.'
    });
  }
};
