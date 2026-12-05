const Post = require('../models/Post');
const Friendship = require('../models/Friendship');
const Follow = require('../models/Follow');
const User = require('../models/User');

/**
 * Helper to enrich posts with isSaved flag and authorDetails
 */
async function enrichPosts(posts, currentUserId, forceAllSaved = false) {
  let savedIds = [];
  if (currentUserId && !forceAllSaved) {
    const user = await User.findById(currentUserId);
    savedIds = (user && Array.isArray(user.savedPosts) ? user.savedPosts.map((id) => id.toString()) : []);
  }

  const enriched = [];
  for (const p of posts) {
    const obj = p.toObject ? p.toObject() : { ...p };
    const postIdStr = (p._id || p.id).toString();
    obj.isSaved = forceAllSaved ? true : savedIds.includes(postIdStr);

    if (!obj.authorDetails) {
      const authorId = obj.author ? (obj.author._id || obj.author) : null;
      if (authorId) {
        const u = await User.findById(authorId);
        if (u) {
          obj.authorDetails = {
            _id: u._id,
            id: u._id,
            name: u.fullName || u.name || 'Community Member',
            channelName: u.channelName || `@${(u.fullName || u.name || 'creator').toLowerCase().replace(/\s+/g, '')}`,
            avatar: u.avatar || 'default.png'
          };
        }
      }
    }

    if (obj.originalPostId && !obj.originalPost) {
      const orig = await Post.findById(obj.originalPostId);
      if (orig) {
        const origAuthor = await User.findById(orig.author);
        obj.originalPost = {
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

    enriched.push(obj);
  }
  return enriched;
}

/**
 * 1. Personalized "For You" Feed
 * Prioritizes friends' posts, active trending discussions, and recent public posts.
 * Never leaks private or unauthorized friends-only content.
 * @route GET /api/public-space/feed/for-you
 */
exports.getForYouFeed = async (req, res) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;

    const currentUserId = req.user ? req.user._id.toString() : null;

    let friendIds = [];
    if (currentUserId) {
      // Find all accepted friends of current user
      const friendships = await Friendship.find({
        status: 'ACCEPTED',
        $or: [{ requester: req.user._id }, { recipient: req.user._id }]
      });

      friendIds = friendships.map((f) => {
        return f.requester.toString() === currentUserId
          ? f.recipient.toString()
          : f.requester.toString();
      });
    }

    // Build privacy access query
    let baseQuery;
    if (currentUserId) {
      baseQuery = {
        status: 'ACTIVE',
        $or: [
          { privacy: 'PUBLIC' },
          { privacy: 'FRIENDS_ONLY', author: { $in: [...friendIds, currentUserId] } },
          { privacy: 'PRIVATE', author: currentUserId }
        ]
      };
    } else {
      baseQuery = {
        status: 'ACTIVE',
        privacy: 'PUBLIC'
      };
    }

    // Fetch candidate posts
    let allPosts = [];
    if (Post.find) {
      const q = Post.find(baseQuery);
      if (q.sort) q.sort({ createdAt: -1 });
      allPosts = await q;
    }

    // Personalized Scoring Algorithm:
    // Friends boost + Engagement weight - Recency decay
    const scoredPosts = allPosts.map((post) => {
      const authorId = post.author ? post.author.toString() : '';
      const isFriend = friendIds.includes(authorId);
      const isSelf = currentUserId === authorId;

      const ageInHours = (Date.now() - new Date(post.createdAt).getTime()) / (1000 * 60 * 60);
      const engagement = (post.likesCount || 0) * 2 + (post.commentsCount || 0) * 3 + (post.sharesCount || 0) * 4;

      // Friend posts receive a 50-point boost to ensure friends appear first
      const relationshipBoost = isSelf ? 20 : isFriend ? 50 : 0;
      const recencyDecay = ageInHours * 1.5;

      const score = relationshipBoost + engagement - recencyDecay;

      return {
        post,
        score
      };
    });

    // Sort by personalized score descending
    scoredPosts.sort((a, b) => b.score - a.score);

    const total = scoredPosts.length;
    const paginatedPosts = scoredPosts.slice(skip, skip + limit).map((sp) => sp.post);
    const enrichedPosts = await enrichPosts(paginatedPosts, currentUserId);

    return res.status(200).json({
      success: true,
      count: enrichedPosts.length,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
      posts: enrichedPosts
    });
  } catch (error) {
    console.error('Error fetching For You feed:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve For You feed.'
    });
  }
};

/**
 * 2. "Friends & Following" Feed
 * Pure chronological feed from creators you follow and accepted friends.
 * @route GET /api/public-space/feed/friends-following
 */
exports.getFriendsAndFollowingFeed = async (req, res) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;

    const currentUserId = req.user._id.toString();

    // 1. Get accepted friends
    const friendships = await Friendship.find({
      status: 'ACCEPTED',
      $or: [{ requester: req.user._id }, { recipient: req.user._id }]
    });

    const friendIds = friendships.map((f) =>
      f.requester.toString() === currentUserId ? f.recipient.toString() : f.requester.toString()
    );

    // 2. Get followed users
    const follows = await Follow.find({ followerId: req.user._id });
    const followedIds = follows.map((f) => f.followingId.toString());

    // Combine distinct connection IDs
    const connectionIds = Array.from(new Set([...friendIds, ...followedIds, currentUserId]));

    if (connectionIds.length === 0) {
      return res.status(200).json({
        success: true,
        count: 0,
        total: 0,
        page: 1,
        pages: 1,
        posts: []
      });
    }

    // Query posts from connections with appropriate privacy checks
    const query = {
      status: 'ACTIVE',
      author: { $in: connectionIds },
      $or: [
        { privacy: 'PUBLIC' },
        { privacy: 'FRIENDS_ONLY', author: { $in: [...friendIds, currentUserId] } },
        { privacy: 'PRIVATE', author: currentUserId }
      ]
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
    const enrichedPosts = await enrichPosts(posts, currentUserId, false);

    return res.status(200).json({
      success: true,
      count: enrichedPosts.length,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
      posts: enrichedPosts
    });
  } catch (error) {
    console.error('Error fetching Friends & Following feed:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve Friends & Following feed.'
    });
  }
};

/**
 * 3. Saved / Bookmarked Posts Feed
 * @route GET /api/public-space/feed/saved
 */
exports.getSavedPostsFeed = async (req, res) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;
    const currentUserId = req.user._id.toString();

    const user = await User.findById(req.user._id);
    const savedIds = (user && user.savedPosts) || [];

    if (!savedIds.length) {
      return res.status(200).json({
        success: true,
        count: 0,
        total: 0,
        page: 1,
        pages: 1,
        posts: []
      });
    }

    const query = {
      _id: { $in: savedIds },
      status: 'ACTIVE'
    };

    let posts = [];
    if (Post.find) {
      const q = Post.find(query);
      if (q.sort) q.sort({ createdAt: -1 });
      posts = await q;
    }

    const { canUserViewPost } = require('../utils/postSecurity');
    const authorizedPosts = [];
    for (const p of posts) {
      if (await canUserViewPost(p, currentUserId)) {
        authorizedPosts.push(p);
      }
    }

    const total = authorizedPosts.length;
    const paginatedPosts = authorizedPosts.slice(skip, skip + limit);
    const enrichedPosts = await enrichPosts(paginatedPosts, currentUserId, true);

    return res.status(200).json({
      success: true,
      count: enrichedPosts.length,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
      posts: enrichedPosts
    });
  } catch (error) {
    console.error('Error fetching saved posts feed:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve saved posts.'
    });
  }
};

/**
 * 4. Trending Public Posts Feed
 * @route GET /api/public-space/feed/trending
 */
exports.getTrendingFeed = async (req, res) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;
    const currentUserId = req.user ? req.user._id.toString() : null;

    let candidates = [];
    if (Post.find) {
      const q = Post.find({ status: 'ACTIVE', privacy: 'PUBLIC' });
      if (q.sort) q.sort({ createdAt: -1 });
      if (q.limit) q.limit(150);
      candidates = await q;
    }

    const scored = (candidates || []).map((post) => {
      const obj = post.toObject ? post.toObject() : { ...post };
      const score =
        (obj.likesCount || 0) * 2 +
        (obj.commentsCount || 0) * 3 +
        (obj.sharesCount || 0) * 4 +
        (obj.viewsCount || 0) * 0.1;
      return { post, score };
    });

    scored.sort((a, b) => b.score - a.score || new Date(b.post.createdAt) - new Date(a.post.createdAt));

    const total = scored.length;
    const sliced = scored.slice(skip, skip + limit).map((s) => s.post);
    const enrichedPosts = await enrichPosts(sliced, currentUserId, false);

    return res.status(200).json({
      success: true,
      count: enrichedPosts.length,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
      posts: enrichedPosts
    });
  } catch (error) {
    console.error('Error fetching trending feed:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve trending posts.'
    });
  }
};
