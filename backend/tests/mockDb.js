const bcrypt = require('bcryptjs');

class MockDatabase {
  constructor() {
    this.users = [];
    this.otps = [];
    this.histories = [];
    this.posts = [];
    this.comments = [];
    this.friendships = [];
    this.follows = [];
    this.notifications = [];
    this.reports = [];
    this.idCounter = 1;
  }

  generateId() {
    return '507f1f77bcf86cd79943901' + this.idCounter++;
  }

  reset() {
    this.users = [];
    this.otps = [];
    this.histories = [];
    this.posts = [];
    this.comments = [];
    this.friendships = [];
    this.follows = [];
    this.notifications = [];
    this.reports = [];
    this.idCounter = 1;
  }
}

const db = new MockDatabase();

function setupMockMongoose() {
  const User = require('../models/User');
  const PasswordResetOTP = require('../models/PasswordResetOTP');
  const PasswordResetHistory = require('../models/PasswordResetHistory');

  // Override User methods
  User.create = async function (doc) {
    let hashedPassword = doc.password;
    if (doc.password && !doc.password.startsWith('$2')) {
      const salt = await bcrypt.genSalt(10);
      hashedPassword = await bcrypt.hash(doc.password, salt);
    }

    const user = {
      _id: doc._id || db.generateId(),
      name: doc.name,
      email: (doc.email || '').toLowerCase(),
      mobile: doc.mobile,
      password: hashedPassword,
      avatar: doc.avatar || 'default.png',
      channelName: doc.channelName,
      mustChangePassword: doc.mustChangePassword || false,
      lastPasswordResetRequestAt: doc.lastPasswordResetRequestAt || null,
      createdAt: new Date(),
      updatedAt: new Date(),
      comparePassword: async function (entered) {
        return await bcrypt.compare(entered, this.password);
      },
      save: async function () {
        if (this.password && !this.password.startsWith('$2')) {
          const salt = await bcrypt.genSalt(10);
          this.password = await bcrypt.hash(this.password, salt);
        }
        return this;
      }
    };
    db.users.push(user);
    return user;
  };

  User.findOne = function (query) {
    const exec = async () => {
      let found = null;
      if (query._id) {
        found = db.users.find((u) => u._id.toString() === query._id.toString());
      } else if (query.email) {
        found = db.users.find((u) => u.email === query.email.toLowerCase());
      } else if (query.mobile) {
        found = db.users.find((u) => u.mobile === query.mobile);
      }
      return found || null;
    };

    return {
      select: () => ({ exec, then: (resolve, reject) => exec().then(resolve, reject) }),
      exec,
      then: (resolve, reject) => exec().then(resolve, reject)
    };
  };

  User.findById = function (id) {
    const exec = async () => {
      const user = db.users.find((u) => u._id.toString() === id.toString());
      return user || null;
    };
    return {
      select: () => ({ exec, then: (resolve, reject) => exec().then(resolve, reject) }),
      exec,
      then: (resolve, reject) => exec().then(resolve, reject)
    };
  };

  User.findByIdAndUpdate = async function (id, update) {
    const user = db.users.find((u) => u._id.toString() === id.toString());
    if (user) {
      if (update.password) user.password = update.password;
      if (update.mustChangePassword !== undefined) user.mustChangePassword = update.mustChangePassword;
      if (update.lastPasswordResetRequestAt) user.lastPasswordResetRequestAt = update.lastPasswordResetRequestAt;
      user.updatedAt = new Date();
    }
    return user;
  };

  User.deleteMany = async function () {
    db.users = [];
    return { acknowledged: true };
  };

  // Override PasswordResetOTP methods
  PasswordResetOTP.create = async function (doc) {
    const record = {
      _id: db.generateId(),
      userId: doc.userId,
      otpHash: doc.otpHash,
      resetMethod: doc.resetMethod,
      targetDestination: doc.targetDestination,
      expiresAt: new Date(doc.expiresAt),
      resendCooldownUntil: new Date(doc.resendCooldownUntil),
      attemptCount: doc.attemptCount || 0,
      maxAttempts: doc.maxAttempts || 3,
      isUsed: doc.isUsed || false,
      isLocked: doc.isLocked || false,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    db.otps.push(record);
    return record;
  };

  PasswordResetOTP.findOne = function (query) {
    const filter = (item) => {
      if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
      if (query.isUsed !== undefined && item.isUsed !== query.isUsed) return false;
      if (query.resendCooldownUntil && query.resendCooldownUntil.$gt) {
        if (!(item.resendCooldownUntil > query.resendCooldownUntil.$gt)) return false;
      }
      return true;
    };

    const exec = async () => {
      const matching = db.otps.filter(filter);
      return matching.length ? matching[matching.length - 1] : null;
    };

    return {
      sort: () => ({ exec, then: (resolve, reject) => exec().then(resolve, reject) }),
      exec,
      then: (resolve, reject) => exec().then(resolve, reject)
    };
  };

  PasswordResetOTP.findByIdAndUpdate = async function (id, update, options) {
    const record = db.otps.find((o) => o._id.toString() === id.toString());
    if (record) {
      if (update.$inc && update.$inc.attemptCount) {
        record.attemptCount += update.$inc.attemptCount;
      }
      if (update.isUsed !== undefined) record.isUsed = update.isUsed;
      if (update.isLocked !== undefined) record.isLocked = update.isLocked;
      if (update.expiresAt) record.expiresAt = new Date(update.expiresAt);
      record.updatedAt = new Date();
    }
    return record;
  };

  PasswordResetOTP.findOneAndUpdate = async function (query, update) {
    const record = db.otps.find((o) => {
      if (query.userId && o.userId.toString() !== query.userId.toString()) return false;
      return true;
    });
    if (record && update.expiresAt) {
      record.expiresAt = new Date(update.expiresAt);
    }
    return record;
  };

  PasswordResetOTP.updateMany = async function (filter, update) {
    db.otps.forEach((o) => {
      if (filter.userId && o.userId.toString() === filter.userId.toString()) {
        if (filter.isUsed !== undefined && o.isUsed === filter.isUsed) {
          if (update.isUsed !== undefined) o.isUsed = update.isUsed;
        }
      }
    });
    return { acknowledged: true };
  };

  PasswordResetOTP.deleteMany = async function () {
    db.otps = [];
    return { acknowledged: true };
  };

  PasswordResetOTP.countDocuments = async function () {
    return db.otps.length;
  };

  // Override PasswordResetHistory methods
  PasswordResetHistory.create = async function (doc) {
    const record = {
      _id: db.generateId(),
      userId: doc.userId,
      requestTimestamp: doc.requestTimestamp ? new Date(doc.requestTimestamp) : new Date(),
      verificationStatus: doc.verificationStatus,
      ipAddress: doc.ipAddress,
      browser: doc.browser,
      device: doc.device,
      resetMethod: doc.resetMethod,
      details: doc.details || '',
      createdAt: new Date(),
      updatedAt: new Date()
    };
    db.histories.push(record);
    return record;
  };

  PasswordResetHistory.findOne = function (query) {
    const filter = (item) => {
      if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
      if (query.verificationStatus && item.verificationStatus !== query.verificationStatus) return false;
      if (query.requestTimestamp && query.requestTimestamp.$gte) {
        if (!(item.requestTimestamp >= query.requestTimestamp.$gte)) return false;
      }
      return true;
    };

    const exec = async () => {
      const matching = db.histories.filter(filter);
      return matching.length ? matching[matching.length - 1] : null;
    };

    return {
      sort: () => ({ exec, then: (resolve, reject) => exec().then(resolve, reject) }),
      exec,
      then: (resolve, reject) => exec().then(resolve, reject)
    };
  };

  PasswordResetHistory.find = function (query) {
    const exec = async () => {
      return db.histories.filter((item) => {
        if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
        return true;
      });
    };

    return {
      sort: () => ({
        limit: () => ({ exec, then: (resolve, reject) => exec().then(resolve, reject) }),
        exec,
        then: (resolve, reject) => exec().then(resolve, reject)
      }),
      limit: () => ({ exec, then: (resolve, reject) => exec().then(resolve, reject) }),
      exec,
      then: (resolve, reject) => exec().then(resolve, reject)
    };
  };

  PasswordResetHistory.deleteMany = async function () {
    db.histories = [];
    return { acknowledged: true };
  };

  // Override Friendship methods
  const Friendship = require('../models/Friendship');
  Friendship.create = async function (doc) {
    if (doc.requester && doc.recipient && doc.requester.toString() === doc.recipient.toString()) {
      throw new Error('Users cannot send friend requests to themselves.');
    }
    const record = {
      _id: doc._id || db.generateId(),
      requester: doc.requester,
      recipient: doc.recipient,
      status: doc.status || 'PENDING',
      acceptedAt: doc.status === 'ACCEPTED' ? (doc.acceptedAt || new Date()) : null,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    db.friendships.push(record);
    return record;
  };

  Friendship.countDocuments = async function (query = {}) {
    return db.friendships.filter((item) => {
      if (query.status && item.status !== query.status) return false;
      if (query.$or) {
        const matchesOr = query.$or.some((cond) => {
          if (cond.requester && item.requester.toString() === cond.requester.toString()) return true;
          if (cond.recipient && item.recipient.toString() === cond.recipient.toString()) return true;
          return false;
        });
        if (!matchesOr) return false;
      }
      return true;
    }).length;
  };

  Friendship.findOne = function (query = {}) {
    const exec = async () => {
      return db.friendships.find((item) => {
        if (query.status && item.status !== query.status) return false;
        if (query.$or) {
          const matchesOr = query.$or.some((cond) => {
            const reqMatch = !cond.requester || item.requester.toString() === cond.requester.toString();
            const recMatch = !cond.recipient || item.recipient.toString() === cond.recipient.toString();
            return reqMatch && recMatch;
          });
          if (!matchesOr) return false;
        }
        return true;
      }) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  Friendship.getAcceptedFriendsCount = async function (userId) {
    return db.friendships.filter((item) => {
      if (item.status !== 'ACCEPTED') return false;
      return (
        item.requester.toString() === userId.toString() ||
        item.recipient.toString() === userId.toString()
      );
    }).length;
  };

  Friendship.areFriends = async function (userIdA, userIdB) {
    if (!userIdA || !userIdB) return false;
    if (userIdA.toString() === userIdB.toString()) return true;
    const found = db.friendships.find((item) => {
      if (item.status !== 'ACCEPTED') return false;
      const match1 = item.requester.toString() === userIdA.toString() && item.recipient.toString() === userIdB.toString();
      const match2 = item.requester.toString() === userIdB.toString() && item.recipient.toString() === userIdA.toString();
      return match1 || match2;
    });
    return Boolean(found);
  };

  Friendship.deleteMany = async function () {
    db.friendships = [];
    return { acknowledged: true };
  };

  // Override Post methods
  const Post = require('../models/Post');
  Post.create = async function (doc) {
    if (!doc.content) {
      throw new Error('Post content cannot be empty');
    }
    const record = {
      _id: doc._id || db.generateId(),
      author: doc.author,
      content: doc.content,
      mediaType: doc.mediaType || 'NONE',
      mediaUrls: doc.mediaUrls || [],
      linkedVideoId: doc.linkedVideoId || null,
      originalPostId: doc.originalPostId || null,
      hashtags: doc.hashtags || [],
      mentions: doc.mentions || [],
      likes: doc.likes || [],
      likesCount: doc.likesCount || 0,
      commentsCount: doc.commentsCount || 0,
      sharesCount: doc.sharesCount || 0,
      savesCount: doc.savesCount || 0,
      viewsCount: doc.viewsCount || 0,
      reportsCount: doc.reportsCount || 0,
      privacy: doc.privacy || 'PUBLIC',
      friendCountAtCreation: doc.friendCountAtCreation || 0,
      isEdited: doc.isEdited || false,
      editedAt: doc.editedAt || null,
      status: doc.status || 'ACTIVE',
      idempotencyKey: doc.idempotencyKey || null,
      createdAt: doc.createdAt || new Date(),
      updatedAt: doc.updatedAt || new Date()
    };
    db.posts.push(record);
    return record;
  };

  Post.countDocuments = async function (query = {}) {
    return db.posts.filter((item) => {
      if (query.author && item.author.toString() !== query.author.toString()) return false;
      if (query.status && item.status !== query.status) return false;
      if (query.createdAt) {
        if (query.createdAt.$gte && !(new Date(item.createdAt) >= new Date(query.createdAt.$gte))) return false;
        if (query.createdAt.$lte && !(new Date(item.createdAt) <= new Date(query.createdAt.$lte))) return false;
      }
      return true;
    }).length;
  };

  Post.findOne = function (query = {}) {
    const exec = async () => {
      return db.posts.find((item) => {
        if (query._id && item._id.toString() !== query._id.toString()) return false;
        if (query.author && item.author.toString() !== query.author.toString()) return false;
        if (query.idempotencyKey && item.idempotencyKey !== query.idempotencyKey) return false;
        if (query.createdAt && query.createdAt.$gte) {
          if (!(new Date(item.createdAt) >= new Date(query.createdAt.$gte))) return false;
        }
        return true;
      }) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  Post.findById = function (id) {
    const exec = async () => {
      return db.posts.find((item) => item._id.toString() === id.toString()) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  Post.findByIdAndUpdate = async function (id, update) {
    const record = db.posts.find((item) => item._id.toString() === id.toString());
    if (record) {
      if (update.content) record.content = update.content;
      if (update.isEdited !== undefined) record.isEdited = update.isEdited;
      if (update.editedAt) record.editedAt = update.editedAt;
      if (update.status) record.status = update.status;
      if (update.reportsCount !== undefined) record.reportsCount = update.reportsCount;
      record.updatedAt = new Date();
    }
    return record;
  };

  Post.deleteMany = async function () {
    db.posts = [];
    return { acknowledged: true };
  };

  // Override Follow methods
  const Follow = require('../models/Follow');
  Follow.create = async function (doc) {
    if (doc.followerId && doc.followingId && doc.followerId.toString() === doc.followingId.toString()) {
      throw new Error('Users cannot follow themselves.');
    }
    const record = {
      _id: doc._id || db.generateId(),
      followerId: doc.followerId,
      followingId: doc.followingId,
      createdAt: new Date()
    };
    db.follows.push(record);
    return record;
  };

  Follow.deleteMany = async function () {
    db.follows = [];
    return { acknowledged: true };
  };

  // Override PostReport methods
  const PostReport = require('../models/PostReport');
  PostReport.create = async function (doc) {
    const record = {
      _id: doc._id || db.generateId(),
      postId: doc.postId,
      reporterId: doc.reporterId,
      reason: doc.reason,
      description: doc.description || '',
      status: doc.status || 'PENDING',
      createdAt: new Date(),
      updatedAt: new Date()
    };
    db.reports.push(record);
    return record;
  };

  PostReport.countDocuments = async function (query = {}) {
    return db.reports.filter((item) => {
      if (query.postId && item.postId.toString() !== query.postId.toString()) return false;
      if (query.status && item.status !== query.status) return false;
      return true;
    }).length;
  };

  PostReport.findOne = function (query = {}) {
    const exec = async () => {
      return db.reports.find((item) => {
        if (query.postId && item.postId.toString() !== query.postId.toString()) return false;
        if (query.reporterId && item.reporterId.toString() !== query.reporterId.toString()) return false;
        return true;
      }) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  PostReport.processReport = async function ({ postId, reporterId, reason, description }) {
    const existing = await this.findOne({ postId, reporterId });
    if (existing) {
      const error = new Error('You have already submitted a report for this post.');
      error.statusCode = 409;
      throw error;
    }

    const report = await this.create({ postId, reporterId, reason, description });
    const totalReports = await this.countDocuments({ postId });

    const updateData = { reportsCount: totalReports };
    if (totalReports >= 5) {
      updateData.status = 'FLAGGED';
    }
    await Post.findByIdAndUpdate(postId, updateData);

    return { report, totalReports, isFlagged: totalReports >= 5 };
  };

  PostReport.deleteMany = async function () {
    db.reports = [];
    return { acknowledged: true };
  };

  // Override Notification methods
  const Notification = require('../models/Notification');
  Notification.create = async function (doc) {
    const record = {
      _id: doc._id || db.generateId(),
      recipient: doc.recipient,
      sender: doc.sender,
      type: doc.type,
      entityId: doc.entityId || null,
      entityModel: doc.entityModel || null,
      message: doc.message || '',
      isRead: doc.isRead || false,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    db.notifications.push(record);
    return record;
  };

  Notification.deleteMany = async function () {
    db.notifications = [];
    return { acknowledged: true };
  };

  // Override PostComment methods
  const PostComment = require('../models/PostComment');
  PostComment.create = async function (doc) {
    const record = {
      _id: doc._id || db.generateId(),
      postId: doc.postId,
      author: doc.author,
      content: doc.content,
      parentCommentId: doc.parentCommentId || null,
      likes: doc.likes || [],
      likesCount: doc.likesCount || 0,
      mentions: doc.mentions || [],
      isEdited: doc.isEdited || false,
      editedAt: doc.editedAt || null,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    db.comments.push(record);
    return record;
  };

  PostComment.deleteMany = async function () {
    db.comments = [];
    return { acknowledged: true };
  };
}

module.exports = {
  db,
  setupMockMongoose
};
