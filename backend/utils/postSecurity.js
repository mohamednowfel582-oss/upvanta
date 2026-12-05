const crypto = require('crypto');
const Friendship = require('../models/Friendship');
const User = require('../models/User');

const DUPLICATE_POST_WINDOW_SECONDS = 300; // 5 minutes

/**
 * Generates a persistent database idempotency key from author, content, and media
 */
function generatePostIdempotencyKey(authorId, content, mediaUrls = []) {
  const normalizedContent = (content || '').trim().toLowerCase();
  const sortedMedia = [...mediaUrls].sort().join(',');
  return crypto
    .createHash('sha256')
    .update(`${authorId}:${normalizedContent}:${sortedMedia}`)
    .digest('hex');
}

/**
 * Persistent database duplicate prevention check
 */
async function checkPostDuplicate(PostModel, authorId, content, mediaUrls = []) {
  const key = generatePostIdempotencyKey(authorId, content, mediaUrls);
  const cutoffTime = new Date(Date.now() - DUPLICATE_POST_WINDOW_SECONDS * 1000);

  const duplicate = await PostModel.findOne({
    author: authorId,
    idempotencyKey: key,
    createdAt: { $gte: cutoffTime }
  });

  if (duplicate) {
    const error = new Error('A post with identical content was recently published. Duplicate submissions are prevented.');
    error.statusCode = 409;
    error.code = 'DUPLICATE_POST';
    throw error;
  }

  return key;
}

/**
 * Enforces privacy access control for viewing posts
 * - PUBLIC: Visible to everyone
 * - FRIENDS_ONLY: Visible to author and accepted friends
 * - PRIVATE: Visible only to author
 */
async function canUserViewPost(post, requestingUserId) {
  if (!post) return false;

  // Author can always view their own post
  if (requestingUserId && post.author.toString() === requestingUserId.toString()) {
    return true;
  }

  // Active status check (FLAGGED or REMOVED posts are restricted)
  if (post.status !== 'ACTIVE') {
    return false;
  }

  // PUBLIC
  if (post.privacy === 'PUBLIC') {
    return true;
  }

  // FRIENDS_ONLY
  if (post.privacy === 'FRIENDS_ONLY') {
    if (!requestingUserId) return false;
    return await Friendship.areFriends(post.author, requestingUserId);
  }

  // PRIVATE
  if (post.privacy === 'PRIVATE') {
    return false;
  }

  return false;
}

/**
 * Extracts hashtags and user mentions from post text
 */
function parseContentTags(content = '') {
  if (!content) return { hashtags: [], mentions: [] };

  // Parse hashtags (#word)
  const hashtagRegex = /(?:^|\s)#([a-zA-Z0-9_]{2,30})/g;
  const rawHashtags = [];
  let hashMatch;
  while ((hashMatch = hashtagRegex.exec(content)) !== null) {
    rawHashtags.push(hashMatch[1].toLowerCase());
  }
  const hashtags = Array.from(new Set(rawHashtags)).slice(0, 10);

  // Parse mentions (@username)
  const mentionRegex = /(?:^|\s)@([a-zA-Z0-9_]{2,30})/g;
  const rawMentions = [];
  let mentionMatch;
  while ((mentionMatch = mentionRegex.exec(content)) !== null) {
    rawMentions.push(mentionMatch[1]);
  }
  const mentions = Array.from(new Set(rawMentions)).slice(0, 10);

  return { hashtags, mentions };
}

/**
 * Resolves text mentions into user ObjectId references
 */
async function resolveMentionedUserIds(mentions = []) {
  if (!mentions.length) return [];

  const foundUsers = await User.find({
    $or: [
      { name: { $in: mentions.map((m) => new RegExp(`^${m}$`, 'i')) } },
      { channelName: { $in: mentions.map((m) => new RegExp(`^@?${m}$`, 'i')) } }
    ]
  }).select('_id');

  return foundUsers.map((u) => u._id);
}

/**
 * Lightweight anti-spam screening for post text
 */
function validatePostAntiSpam(content = '') {
  const text = String(content || '');
  if (/(.)\1{24,}/.test(text)) {
    const error = new Error('Post content triggers repeated-character spam protection.');
    error.statusCode = 400;
    error.code = 'SPAM_DETECTED';
    throw error;
  }
  const urlMatches = text.match(/https?:\/\/[^\s]+/gi) || [];
  if (urlMatches.length > 6) {
    const error = new Error('Post cannot contain more than 6 external links.');
    error.statusCode = 400;
    error.code = 'SPAM_DETECTED';
    throw error;
  }
}

module.exports = {
  generatePostIdempotencyKey,
  checkPostDuplicate,
  canUserViewPost,
  parseContentTags,
  resolveMentionedUserIds,
  validatePostAntiSpam,
  DUPLICATE_POST_WINDOW_SECONDS
};
