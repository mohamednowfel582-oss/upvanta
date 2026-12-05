const Post = require('../models/Post');
const PostReport = require('../models/PostReport');

/**
 * 1. Trending Hashtag Discovery
 * Finds top trending hashtags from active public posts published in the last 7 days.
 * @route GET /api/public-space/hashtags/trending
 */
exports.getTrendingHashtags = async (req, res) => {
  try {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    let posts = [];
    if (Post.find) {
      posts = await Post.find({
        status: 'ACTIVE',
        privacy: 'PUBLIC',
        createdAt: { $gte: sevenDaysAgo }
      });
    }

    const tagCounts = {};
    for (const p of posts) {
      if (Array.isArray(p.hashtags)) {
        for (const tag of p.hashtags) {
          const lower = tag.toLowerCase();
          tagCounts[lower] = (tagCounts[lower] || 0) + 1;
        }
      }
    }

    const trending = Object.entries(tagCounts)
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 15);

    return res.status(200).json({
      success: true,
      count: trending.length,
      trending,
      tags: trending
    });
  } catch (error) {
    console.error('Error fetching trending hashtags:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve trending hashtags.'
    });
  }
};

/**
 * 2. Retrieve Public Posts by Hashtag
 * @route GET /api/public-space/hashtags/:tag
 */
exports.getPostsByHashtag = async (req, res) => {
  try {
    const tag = req.params.tag.toLowerCase();
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;

    const query = {
      status: 'ACTIVE',
      privacy: 'PUBLIC',
      hashtags: tag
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

    return res.status(200).json({
      success: true,
      tag,
      count: posts.length,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
      posts
    });
  } catch (error) {
    console.error('Error fetching posts by hashtag:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve posts by hashtag.'
    });
  }
};

/**
 * 3. Report an Abusive / Inappropriate Post
 * @route POST /api/public-space/posts/:id/report
 */
exports.reportPost = async (req, res) => {
  try {
    const postId = req.params.id;
    const { reason, description = '' } = req.body;

    if (!reason) {
      return res.status(400).json({
        success: false,
        message: 'Report reason is required.'
      });
    }

    const validReasons = ['SPAM', 'HARASSMENT', 'HATE_SPEECH', 'INAPPROPRIATE_MEDIA', 'MISINFORMATION', 'OTHER'];
    if (!validReasons.includes(reason.toUpperCase())) {
      return res.status(400).json({
        success: false,
        message: `Invalid report reason. Allowed reasons: ${validReasons.join(', ')}`
      });
    }

    const post = await Post.findById(postId);
    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found.'
      });
    }

    const result = await PostReport.processReport({
      postId,
      reporterId: req.user._id,
      reason: reason.toUpperCase(),
      description: description.trim()
    });

    return res.status(201).json({
      success: true,
      message: 'Report submitted successfully. Our safety team will review this content.',
      isFlagged: result.isFlagged,
      totalReports: result.totalReports
    });
  } catch (error) {
    if (error.statusCode === 409) {
      return res.status(409).json({
        success: false,
        message: error.message
      });
    }
    console.error('Error reporting post:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to submit report.'
    });
  }
};

/**
 * 4. Retrieve Content Moderation Reports (for user's own reports or flagged queue review)
 * @route GET /api/public-space/moderation/reports
 */
exports.getModerationReports = async (req, res) => {
  try {
    const query = req.user.role === 'admin' ? {} : { reporterId: req.user._id };
    let reports = [];
    if (PostReport.find) {
      const q = PostReport.find(query);
      if (q.sort) q.sort({ createdAt: -1 });
      if (q.limit) q.limit(50);
      reports = await q;
    }

    return res.status(200).json({
      success: true,
      count: reports.length,
      reports
    });
  } catch (error) {
    console.error('Error fetching moderation reports:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve moderation reports.'
    });
  }
};
