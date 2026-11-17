const Friendship = require('../models/Friendship');
const Post = require('../models/Post');

/**
 * Calculates daily post allowance based on the accepted friend count matrix
 *
 * | Accepted friends | Daily posts |
 * |---|---:|
 * | 0 | 0 |
 * | 1 | 1 |
 * | 2–5 | 2 |
 * | 6–10 | 5 |
 * | Above 10 | Unlimited (Infinity) |
 */
function calculateDailyPostingQuota(friendCount) {
  if (friendCount === 0) return 0;
  if (friendCount === 1) return 1;
  if (friendCount >= 2 && friendCount <= 5) return 2;
  if (friendCount >= 6 && friendCount <= 10) return 5;
  return Infinity;
}

/**
 * Calculates start and end timestamps for the calendar day boundary.
 * Defaults to UTC or configured APP_TIMEZONE (not a rolling 24-hour limit).
 */
function getCalendarDayBounds(timezone = process.env.APP_TIMEZONE || 'UTC', referenceDate = new Date()) {
  const year = referenceDate.getUTCFullYear();
  const month = referenceDate.getUTCMonth();
  const date = referenceDate.getUTCDate();

  const startOfDay = new Date(Date.UTC(year, month, date, 0, 0, 0, 0));
  const endOfDay = new Date(Date.UTC(year, month, date, 23, 59, 59, 999));

  return { startOfDay, endOfDay };
}

/**
 * Retrieves posting quota stats for a specific user ID
 */
async function getUserPostingQuota(userId, referenceDate = new Date()) {
  const friendCount = await Friendship.getAcceptedFriendsCount(userId);
  const dailyQuota = calculateDailyPostingQuota(friendCount);

  const { startOfDay, endOfDay } = getCalendarDayBounds(process.env.APP_TIMEZONE || 'UTC', referenceDate);

  const postsToday = await Post.countDocuments({
    author: userId,
    createdAt: { $gte: startOfDay, $lte: endOfDay }
  });

  const isUnlimited = dailyQuota === Infinity;
  const remaining = isUnlimited ? Infinity : Math.max(0, dailyQuota - postsToday);
  const canPost = isUnlimited || dailyQuota > postsToday;

  return {
    friendCount,
    acceptedFriendsCount: friendCount,
    dailyQuota,
    dailyLimit: isUnlimited ? 'Unlimited' : dailyQuota,
    postsToday,
    remaining,
    remainingToday: isUnlimited ? 'Unlimited' : remaining,
    unlimited: isUnlimited,
    canPost,
    calendarDate: startOfDay.toISOString().split('T')[0]
  };
}

/**
 * Express middleware to enforce posting quotas on post creation requests
 */
const checkPostingLimit = async (req, res, next) => {
  try {
    if (!req.user || !req.user._id) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.'
      });
    }

    const quotaInfo = await getUserPostingQuota(req.user._id);

    if (!quotaInfo.canPost) {
      if (quotaInfo.dailyQuota === 0) {
        return res.status(429).json({
          success: false,
          code: 'POSTING_QUOTA_ZERO_FRIENDS',
          message: 'You need at least 1 accepted friend to create posts. Add friends in Public Space to unlock posting permissions.',
          quota: 0,
          dailyLimit: 0,
          remaining: 0,
          remainingToday: 0,
          postsToday: quotaInfo.postsToday,
          friendCount: quotaInfo.friendCount,
          acceptedFriendsCount: quotaInfo.friendCount
        });
      }

      return res.status(429).json({
        success: false,
        code: 'POSTING_QUOTA_EXCEEDED',
        message: `Daily posting limit reached (${quotaInfo.postsToday}/${quotaInfo.dailyQuota} posts for today based on ${quotaInfo.friendCount} accepted friend(s)). Connect with more friends to unlock higher posting limits.`,
        quota: quotaInfo.dailyQuota,
        dailyLimit: quotaInfo.dailyQuota,
        remaining: 0,
        remainingToday: 0,
        postsToday: quotaInfo.postsToday,
        friendCount: quotaInfo.friendCount,
        acceptedFriendsCount: quotaInfo.friendCount
      });
    }

    // Attach quota info to request for downstream controller usage
    req.postingQuota = quotaInfo;
    next();
  } catch (error) {
    console.error('Error in checkPostingLimit middleware:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to verify daily posting limits.'
    });
  }
};

module.exports = {
  checkPostingLimit,
  getUserPostingQuota,
  calculateDailyPostingQuota,
  getCalendarDayBounds
};
