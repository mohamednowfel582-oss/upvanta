const fs = require('fs');
const path = require('path');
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
    this._suppressDiskSync = false;
    this._isWriting = false;
    this._writeQueued = false;
  }

  generateId() {
    const hex = (this.idCounter++).toString(16).padStart(8, '0');
    return '507f1f77bcf86cd7' + hex;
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

  saveToDisk(options = {}) {
    if (this._suppressDiskSync) return;
    if (process.env.NODE_ENV === 'test' && !options.force) {
      return;
    }
    if (this._isWriting) {
      this._writeQueued = true;
      return;
    }
    this._isWriting = true;
    try {
      const dataDir = path.join(__dirname, '../data');
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      const filePath = path.join(dataDir, 'mock-db-store.json');
      const tempPath = path.join(dataDir, 'mock-db-store.json.tmp');
      const bakPath = path.join(dataDir, 'mock-db-store.json.bak');

      const payload = {
        users: this.users,
        otps: this.otps,
        histories: this.histories,
        posts: this.posts,
        comments: this.comments,
        friendships: this.friendships,
        follows: this.follows,
        notifications: this.notifications,
        reports: this.reports,
        idCounter: this.idCounter
      };

      const serialized = JSON.stringify(payload, null, 2);
      // Atomic write: write to temp file first
      fs.writeFileSync(tempPath, serialized, 'utf8');

      // Create/update backup file if target exists
      if (fs.existsSync(filePath)) {
        try {
          fs.copyFileSync(filePath, bakPath);
        } catch (_) {}
      }

      // Atomically replace target file
      try {
        fs.renameSync(tempPath, filePath);
      } catch (renameErr) {
        fs.copyFileSync(tempPath, filePath);
        try { fs.unlinkSync(tempPath); } catch (_) {}
      }
    } catch (e) {
      // non-fatal
    } finally {
      this._isWriting = false;
      if (this._writeQueued) {
        this._writeQueued = false;
        this.saveToDisk(options);
      }
    }
  }

  loadFromDisk() {
    try {
      const dataDir = path.join(__dirname, '../data');
      const filePath = path.join(dataDir, 'mock-db-store.json');
      const bakPath = path.join(dataDir, 'mock-db-store.json.bak');

      let parsed = null;
      let loaded = false;

      if (fs.existsSync(filePath)) {
        try {
          const raw = fs.readFileSync(filePath, 'utf8');
          if (raw && raw.trim().length > 0) {
            parsed = JSON.parse(raw);
            loaded = true;
          }
        } catch (readErr) {
          console.warn('[VYLO DB WARN] Primary store corrupted or invalid. Attempting recovery from backup...', readErr.message);
        }
      }

      // If primary file missing or corrupted, recover from backup (.bak)
      if (!loaded && fs.existsSync(bakPath)) {
        try {
          const bakRaw = fs.readFileSync(bakPath, 'utf8');
          if (bakRaw && bakRaw.trim().length > 0) {
            parsed = JSON.parse(bakRaw);
            loaded = true;
            console.log('[VYLO DB RECOVERY] Successfully recovered database from backup store (mock-db-store.json.bak).');
            try {
              fs.writeFileSync(filePath, bakRaw, 'utf8');
            } catch (_) {}
          }
        } catch (bakErr) {
          console.error('[VYLO DB ERROR] Failed to recover from backup store:', bakErr.message);
        }
      }

      if (loaded && parsed) {
        if (Array.isArray(parsed.users)) this.users = parsed.users;
        if (Array.isArray(parsed.otps)) this.otps = parsed.otps;
        if (Array.isArray(parsed.histories)) this.histories = parsed.histories;
        if (Array.isArray(parsed.posts)) this.posts = parsed.posts;
        if (Array.isArray(parsed.comments)) this.comments = parsed.comments;
        if (Array.isArray(parsed.friendships)) this.friendships = parsed.friendships;
        if (Array.isArray(parsed.follows)) this.follows = parsed.follows;
        if (Array.isArray(parsed.notifications)) this.notifications = parsed.notifications;
        if (Array.isArray(parsed.reports)) this.reports = parsed.reports;
        if (typeof parsed.idCounter === 'number') this.idCounter = parsed.idCounter;
        this.rehydrateDatesAndMethods();
        return true;
      }
    } catch (e) {
      // non-fatal
    }
    return false;
  }

  rehydrateDatesAndMethods() {
    const parseDateField = (item, field) => {
      if (item && item[field] && typeof item[field] === 'string') {
        item[field] = new Date(item[field]);
      }
    };

    const rehydrateCollection = (arr, dateFields) => {
      if (!Array.isArray(arr)) return;
      for (const item of arr) {
        for (const f of dateFields) {
          parseDateField(item, f);
        }
      }
    };

    rehydrateCollection(this.users, ['createdAt', 'updatedAt']);
    rehydrateCollection(this.otps, ['expiresAt', 'createdAt', 'updatedAt']);
    rehydrateCollection(this.histories, ['createdAt', 'updatedAt']);
    rehydrateCollection(this.posts, ['createdAt', 'updatedAt', 'editedAt']);
    rehydrateCollection(this.comments, ['createdAt', 'updatedAt', 'editedAt']);
    rehydrateCollection(this.friendships, ['createdAt', 'updatedAt']);
    rehydrateCollection(this.follows, ['createdAt', 'updatedAt']);
    rehydrateCollection(this.notifications, ['createdAt', 'updatedAt']);
    rehydrateCollection(this.reports, ['createdAt', 'updatedAt', 'reviewedAt']);

    if (Array.isArray(this.follows)) {
      this.follows.forEach((f) => {
        if (!f.followerId && f.follower) f.followerId = f.follower;
        if (!f.followingId && f.following) f.followingId = f.following;
        if (!f.follower && f.followerId) f.follower = f.followerId;
        if (!f.following && f.followingId) f.following = f.followingId;
      });
    }

    this.users.forEach((u) => this.attachUserMethods(u));
    this.posts.forEach((p) => this.attachPostMethods(p));
    this.comments.forEach((c) => this.attachCommentMethods(c));
    this.friendships.forEach((f) => this.attachFriendshipMethods(f));
  }

  attachUserMethods(user) {
    if (!user) return user;
    const self = this;
    if (!user.comparePassword) {
      user.comparePassword = async function (entered) {
        if (!this.password) return false;
        if (!this.password.startsWith('$2')) {
          return entered === this.password;
        }
        return await bcrypt.compare(entered, this.password);
      };
    }
    if (!user.save) {
      user.save = async function () {
        if (this.password && !this.password.startsWith('$2')) {
          const salt = await bcrypt.genSalt(10);
          this.password = await bcrypt.hash(this.password, salt);
        }
        this.updatedAt = new Date();
        self.saveToDisk();
        return this;
      };
    }
    if (!user.savedPosts) {
      user.savedPosts = [];
    }
    return user;
  }

  attachPostMethods(post) {
    if (!post) return post;
    const self = this;
    if (!post.save) {
      post.save = async function () {
        this.updatedAt = new Date();
        self.saveToDisk();
        return this;
      };
    }
    if (!post.toObject) {
      post.toObject = function () {
        return { ...this };
      };
    }
    return post;
  }

  attachCommentMethods(c) {
    if (!c) return c;
    const self = this;
    if (!c.save) {
      c.save = async function () {
        this.updatedAt = new Date();
        self.saveToDisk();
        return this;
      };
    }
    return c;
  }

  attachFriendshipMethods(f) {
    if (!f) return f;
    const self = this;
    if (!f.save) {
      f.save = async function () {
        this.updatedAt = new Date();
        self.saveToDisk();
        return this;
      };
    }
    return f;
  }
}

const db = new MockDatabase();

function makeChainableQuery(getItems) {
  let sortCriteria = null;
  let skipCount = 0;
  let limitCount = null;

  const queryObj = {
    sort(criteria) {
      sortCriteria = criteria;
      return queryObj;
    },
    skip(n) {
      skipCount = Number(n) || 0;
      return queryObj;
    },
    limit(n) {
      limitCount = Number(n);
      return queryObj;
    },
    select() {
      return queryObj;
    },
    populate() {
      return queryObj;
    },
    async exec() {
      let items = await getItems();
      if (!Array.isArray(items)) return items;
      items = [...items];

      if (sortCriteria) {
        const [field, direction] = Object.entries(sortCriteria)[0] || [];
        if (field) {
          const dir = direction === -1 || direction === 'desc' || direction === 'descending' ? -1 : 1;
          items.sort((a, b) => {
            let valA = a[field];
            let valB = b[field];
            if (valA instanceof Date) valA = valA.getTime();
            if (valB instanceof Date) valB = valB.getTime();
            if (valA < valB) return -1 * dir;
            if (valA > valB) return 1 * dir;
            return 0;
          });
        }
      }

      if (skipCount > 0) {
        items = items.slice(skipCount);
      }
      if (limitCount !== null && limitCount !== undefined && limitCount >= 0) {
        items = items.slice(0, limitCount);
      }

      return items;
    },
    then(resolve, reject) {
      return queryObj.exec().then(resolve, reject);
    },
    catch(reject) {
      return queryObj.exec().catch(reject);
    }
  };

  return queryObj;
}

function setupMockMongoose() {
  if (process.env.NODE_ENV !== 'test') {
    db.loadFromDisk();
  }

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
        if (!this.password) return false;
        if (!this.password.startsWith('$2')) {
          return entered === this.password;
        }
        return await bcrypt.compare(entered, this.password);
      },
      save: async function () {
        if (this.password && !this.password.startsWith('$2')) {
          const salt = await bcrypt.genSalt(10);
          this.password = await bcrypt.hash(this.password, salt);
        }
        this.updatedAt = new Date();
        db.saveToDisk();
        return this;
      }
    };
    db.users.push(user);
    db.saveToDisk();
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
      } else if (query.channelName) {
        const targetChannel = query.channelName.toLowerCase();
        found = db.users.find((u) => (u.channelName || '').toLowerCase() === targetChannel);
      } else if (query.$or && Array.isArray(query.$or)) {
        found = db.users.find((u) => {
          return query.$or.some((cond) => {
            if (cond._id && u._id.toString() === cond._id.toString()) return true;
            if (cond.email && u.email === cond.email.toLowerCase()) return true;
            if (cond.mobile && u.mobile === cond.mobile) return true;
            if (cond.channelName && (u.channelName || '').toLowerCase() === cond.channelName.toLowerCase()) return true;
            return false;
          });
        });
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
      if (update.password) {
        let hashed = update.password;
        if (!hashed.startsWith('$2')) {
          const salt = await bcrypt.genSalt(10);
          hashed = await bcrypt.hash(update.password, salt);
        }
        user.password = hashed;
      }
      if (update.mustChangePassword !== undefined) user.mustChangePassword = update.mustChangePassword;
      if (update.lastPasswordResetRequestAt) user.lastPasswordResetRequestAt = update.lastPasswordResetRequestAt;
      if (update.savedPosts) user.savedPosts = update.savedPosts;
      if (update.bio !== undefined) user.bio = update.bio;
      user.updatedAt = new Date();
      db.saveToDisk();
    }
    return user;
  };

  User.find = function (query = {}) {
    const getItems = async () => {
      return db.users.filter((item) => {
        if (query._id) {
          if (query._id.$in) {
            if (!query._id.$in.some((id) => id.toString() === item._id.toString())) return false;
          } else if (query._id.toString() !== item._id.toString()) {
            return false;
          }
        }
        if (query.$or) {
          return query.$or.some((cond) => {
            if (cond.name && cond.name.$in) {
              return cond.name.$in.some((r) => (r instanceof RegExp ? r.test(item.name) : r === item.name));
            }
            if (cond.channelName && cond.channelName.$in) {
              return cond.channelName.$in.some((r) => (r instanceof RegExp ? r.test(item.channelName || '') : r === item.channelName));
            }
            return false;
          });
        }
        return true;
      });
    };
    return makeChainableQuery(getItems);
  };

  User.deleteMany = async function () {
    db.users = [];
    db.saveToDisk();
    return { acknowledged: true };
  };

  User.findOneAndUpdate = async function (query, update, options) {
    const user = await this.findOne(query);
    if (!user) return null;
    return this.findByIdAndUpdate(user._id, update, options);
  };

  User.countDocuments = async function () {
    return db.users.length;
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
    db.saveToDisk();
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
      db.saveToDisk();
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
      record.updatedAt = new Date();
      db.saveToDisk();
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
    db.saveToDisk();
    return { acknowledged: true };
  };

  PasswordResetOTP.deleteMany = async function () {
    db.otps = [];
    db.saveToDisk();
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
    db.saveToDisk();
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
    db.saveToDisk();
    return { acknowledged: true };
  };

  // Override Friendship methods
  const Friendship = require('../models/Friendship');
  Friendship.create = async function (doc) {
    const requester = doc.requester || doc.requesterId;
    const recipient = doc.recipient || doc.recipientId;
    if (requester && recipient && requester.toString() === recipient.toString()) {
      throw new Error('Users cannot send friend requests to themselves.');
    }
    const record = {
      _id: doc._id || db.generateId(),
      requester,
      recipient,
      requesterId: requester,
      recipientId: recipient,
      status: doc.status || 'PENDING',
      acceptedAt: doc.status === 'ACCEPTED' ? (doc.acceptedAt || new Date()) : null,
      createdAt: new Date(),
      updatedAt: new Date(),
      save: async function () {
        this.updatedAt = new Date();
        db.saveToDisk();
        return this;
      }
    };
    db.friendships.push(record);
    db.saveToDisk();
    return record;
  };

  Friendship.countDocuments = async function (query = {}) {
    const targetRequester = query.requester || query.requesterId;
    const targetRecipient = query.recipient || query.recipientId;
    return db.friendships.filter((item) => {
      if (query.status && item.status !== query.status) return false;
      const itemReq = item.requester || item.requesterId;
      const itemRec = item.recipient || item.recipientId;
      if (targetRequester && (!itemReq || itemReq.toString() !== targetRequester.toString())) return false;
      if (targetRecipient && (!itemRec || itemRec.toString() !== targetRecipient.toString())) return false;
      if (query.$or) {
        const matchesOr = query.$or.some((cond) => {
          const condReq = cond.requester || cond.requesterId;
          const condRec = cond.recipient || cond.recipientId;
          if (condReq && condRec) {
            return itemReq && itemRec &&
              itemReq.toString() === condReq.toString() &&
              itemRec.toString() === condRec.toString();
          }
          if (condReq && itemReq && itemReq.toString() === condReq.toString()) return true;
          if (condRec && itemRec && itemRec.toString() === condRec.toString()) return true;
          return false;
        });
        if (!matchesOr) return false;
      }
      return true;
    }).length;
  };

  Friendship.findOne = function (query = {}) {
    const exec = async () => {
      const targetRequester = query.requester || query.requesterId;
      const targetRecipient = query.recipient || query.recipientId;
      return db.friendships.find((item) => {
        if (query.status && item.status !== query.status) return false;
        const itemReq = item.requester || item.requesterId;
        const itemRec = item.recipient || item.recipientId;
        if (targetRequester && (!itemReq || itemReq.toString() !== targetRequester.toString())) return false;
        if (targetRecipient && (!itemRec || itemRec.toString() !== targetRecipient.toString())) return false;
        if (query.$or) {
          const matchesOr = query.$or.some((cond) => {
            const condReq = cond.requester || cond.requesterId;
            const condRec = cond.recipient || cond.recipientId;
            const reqMatch = !condReq || (itemReq && itemReq.toString() === condReq.toString());
            const recMatch = !condRec || (itemRec && itemRec.toString() === condRec.toString());
            return reqMatch && recMatch;
          });
          if (!matchesOr) return false;
        }
        return true;
      }) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  Friendship.findById = function (id) {
    const exec = async () => {
      return db.friendships.find((item) => item._id.toString() === id.toString()) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  Friendship.findByIdAndUpdate = async function (id, update) {
    const record = db.friendships.find((item) => item._id.toString() === id.toString());
    if (record) {
      if (update.status) record.status = update.status;
      if (update.acceptedAt) record.acceptedAt = update.acceptedAt;
      record.updatedAt = new Date();
      db.saveToDisk();
    }
    return record;
  };

  Friendship.findByIdAndDelete = async function (id) {
    const index = db.friendships.findIndex((item) => item._id.toString() === id.toString());
    if (index > -1) {
      const deleted = db.friendships.splice(index, 1)[0];
      db.saveToDisk();
      return deleted;
    }
    return null;
  };

  Friendship.find = function (query = {}) {
    const getItems = async () => {
      const targetRequester = query.requester || query.requesterId;
      const targetRecipient = query.recipient || query.recipientId;
      return db.friendships.filter((item) => {
        if (query.status && item.status !== query.status) return false;
        const itemReq = item.requester || item.requesterId;
        const itemRec = item.recipient || item.recipientId;
        if (targetRequester && (!itemReq || itemReq.toString() !== targetRequester.toString())) return false;
        if (targetRecipient && (!itemRec || itemRec.toString() !== targetRecipient.toString())) return false;
        if (query.$or) {
          const matchesOr = query.$or.some((cond) => {
            const condReq = cond.requester || cond.requesterId;
            const condRec = cond.recipient || cond.recipientId;
            if (condReq && condRec) {
              const reqMatch = itemReq && itemReq.toString() === condReq.toString();
              const recMatch = itemRec && itemRec.toString() === condRec.toString();
              return reqMatch && recMatch;
            }
            if (condReq && itemReq && itemReq.toString() === condReq.toString()) return true;
            if (condRec && itemRec && itemRec.toString() === condRec.toString()) return true;
            return false;
          });
          if (!matchesOr) return false;
        }
        return true;
      });
    };
    return makeChainableQuery(getItems);
  };

  Friendship.getAcceptedFriendsCount = async function (userId) {
    if (!userId) return 0;
    return db.friendships.filter((item) => {
      if (item.status !== 'ACCEPTED') return false;
      const itemReq = item.requester || item.requesterId;
      const itemRec = item.recipient || item.recipientId;
      return (
        (itemReq && itemReq.toString() === userId.toString()) ||
        (itemRec && itemRec.toString() === userId.toString())
      );
    }).length;
  };

  Friendship.areFriends = async function (userIdA, userIdB) {
    if (!userIdA || !userIdB) return false;
    if (userIdA.toString() === userIdB.toString()) return true;
    const found = db.friendships.find((item) => {
      if (item.status !== 'ACCEPTED') return false;
      const itemReq = item.requester || item.requesterId;
      const itemRec = item.recipient || item.recipientId;
      if (!itemReq || !itemRec) return false;
      const match1 = itemReq.toString() === userIdA.toString() && itemRec.toString() === userIdB.toString();
      const match2 = itemReq.toString() === userIdB.toString() && itemRec.toString() === userIdA.toString();
      return match1 || match2;
    });
    return Boolean(found);
  };

  Friendship.deleteMany = async function (filter = {}) {
    if (!filter || Object.keys(filter).length === 0) {
      db.friendships = [];
      return { acknowledged: true };
    }
    const filterReq = filter.requester || filter.requesterId;
    const filterRec = filter.recipient || filter.recipientId;
    db.friendships = db.friendships.filter((item) => {
      if (filter._id && item._id.toString() === filter._id.toString()) return false;
      const itemReq = item.requester || item.requesterId;
      const itemRec = item.recipient || item.recipientId;
      if (filterReq && itemReq && itemReq.toString() === filterReq.toString()) {
        if (!filterRec && !filter.status) return false;
        if (filterRec && itemRec && itemRec.toString() === filterRec.toString()) {
          if (!filter.status || item.status === filter.status) return false;
        }
      }
      if (filter.status && !filterReq && !filterRec && item.status === filter.status) return false;
      if (filter.$or) {
        const matchesOr = filter.$or.some((cond) => {
          const condReq = cond.requester || cond.requesterId;
          const condRec = cond.recipient || cond.recipientId;
          const reqMatch = !condReq || (itemReq && itemReq.toString() === condReq.toString());
          const recMatch = !condRec || (itemRec && itemRec.toString() === condRec.toString());
          return reqMatch && recMatch;
        });
        if (matchesOr) return false;
      }
      return true;
    });
    db.saveToDisk();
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
      updatedAt: doc.updatedAt || new Date(),
      save: async function () {
        this.updatedAt = new Date();
        db.saveToDisk();
        return this;
      },
      toObject: function () {
        return { ...this };
      }
    };
    db.posts.push(record);
    db.saveToDisk();
    return record;
  };

  function matchPostFilter(item, query) {
    if (query._id) {
      if (query._id.$in) {
        if (!query._id.$in.some((id) => id.toString() === item._id.toString())) return false;
      } else if (query._id.$ne) {
        if (query._id.$ne.toString() === item._id.toString()) return false;
      } else if (query._id.toString() !== item._id.toString()) {
        return false;
      }
    }
    if (query.mediaUrls) {
      if (!Array.isArray(item.mediaUrls) || !item.mediaUrls.includes(query.mediaUrls)) return false;
    }
    if (query.author) {
      if (query.author.$in) {
        if (!query.author.$in.some((id) => id.toString() === item.author.toString())) return false;
      } else if (query.author.toString() !== item.author.toString()) {
        return false;
      }
    }
    if (query.status && item.status !== query.status) return false;
    if (query.privacy) {
      if (query.privacy.$in) {
        if (!query.privacy.$in.includes(item.privacy)) return false;
      } else if (query.privacy !== item.privacy) {
        return false;
      }
    }
    if (query.hashtags) {
      if (!Array.isArray(item.hashtags) || !item.hashtags.includes(query.hashtags.toLowerCase())) return false;
    }
    if (query.idempotencyKey) {
      if (!item.idempotencyKey || item.idempotencyKey !== query.idempotencyKey) return false;
    }
    if (query.createdAt) {
      if (query.createdAt.$gte && !(new Date(item.createdAt) >= new Date(query.createdAt.$gte))) return false;
      if (query.createdAt.$lte && !(new Date(item.createdAt) <= new Date(query.createdAt.$lte))) return false;
    }
    if (query.$or) {
      const orMatched = query.$or.some((subQ) => {
        if (subQ.privacy && item.privacy !== subQ.privacy) return false;
        if (subQ.author) {
          if (subQ.author.$in) {
            if (!subQ.author.$in.some((id) => id.toString() === item.author.toString())) return false;
          } else if (subQ.author.toString() !== item.author.toString()) {
            return false;
          }
        }
        return true;
      });
      if (!orMatched) return false;
    }
    return true;
  }

  Post.countDocuments = async function (query = {}) {
    return db.posts.filter((item) => matchPostFilter(item, query)).length;
  };

  Post.find = function (query = {}) {
    const getItems = async () => {
      return db.posts.filter((item) => matchPostFilter(item, query));
    };
    return makeChainableQuery(getItems);
  };

  Post.findOne = function (query = {}) {
    const exec = async () => {
      return db.posts.find((item) => matchPostFilter(item, query)) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  Post.findById = function (id) {
    const exec = async () => {
      if (!id) return null;
      return db.posts.find((item) => item._id && item._id.toString() === id.toString()) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  Post.findByIdAndUpdate = async function (id, update) {
    if (!id) return null;
    const record = db.posts.find((item) => item._id && item._id.toString() === id.toString());
    if (record) {
      if (update.content) record.content = update.content;
      if (update.isEdited !== undefined) record.isEdited = update.isEdited;
      if (update.editedAt) record.editedAt = update.editedAt;
      if (update.status) record.status = update.status;
      if (update.reportsCount !== undefined) record.reportsCount = update.reportsCount;
      if (update.likes) record.likes = update.likes;
      if (update.likesCount !== undefined) record.likesCount = update.likesCount;
      if (update.savesCount !== undefined) record.savesCount = update.savesCount;
      if (update.commentsCount !== undefined) record.commentsCount = update.commentsCount;
      if (update.sharesCount !== undefined) record.sharesCount = update.sharesCount;
      if (update.viewsCount !== undefined) record.viewsCount = update.viewsCount;
      if (update.hashtags) record.hashtags = update.hashtags;
      if (update.mentions) record.mentions = update.mentions;
      if (update.mediaType) record.mediaType = update.mediaType;
      if (update.mediaUrls) record.mediaUrls = update.mediaUrls;
      if (update.privacy) record.privacy = update.privacy;
      if (update.$inc) {
        for (const [k, v] of Object.entries(update.$inc)) {
          record[k] = (record[k] || 0) + v;
        }
      }
      record.updatedAt = new Date();
      db.saveToDisk();
    }
    return record;
  };

  Post.findByIdAndDelete = async function (id) {
    const index = db.posts.findIndex((item) => item._id.toString() === id.toString());
    if (index > -1) {
      const deleted = db.posts.splice(index, 1)[0];
      db.saveToDisk();
      return deleted;
    }
    return null;
  };

  Post.deleteMany = async function () {
    db.posts = [];
    db.saveToDisk();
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
    db.saveToDisk();
    return record;
  };

  Follow.findOne = function (query = {}) {
    const exec = async () => {
      const targetFollower = query.followerId || query.follower;
      const targetFollowing = query.followingId || query.following;
      return db.follows.find((item) => {
        const itemFollower = item.followerId || item.follower;
        const itemFollowing = item.followingId || item.following;
        if (targetFollower && (!itemFollower || itemFollower.toString() !== targetFollower.toString())) return false;
        if (targetFollowing && (!itemFollowing || itemFollowing.toString() !== targetFollowing.toString())) return false;
        return true;
      }) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  Follow.find = function (query = {}) {
    const getItems = async () => {
      const targetFollower = query.followerId || query.follower;
      const targetFollowing = query.followingId || query.following;
      return db.follows.filter((item) => {
        const itemFollower = item.followerId || item.follower;
        const itemFollowing = item.followingId || item.following;
        if (targetFollower && (!itemFollower || itemFollower.toString() !== targetFollower.toString())) return false;
        if (targetFollowing && (!itemFollowing || itemFollowing.toString() !== targetFollowing.toString())) return false;
        return true;
      });
    };
    return makeChainableQuery(getItems);
  };

  Follow.findByIdAndDelete = async function (id) {
    const index = db.follows.findIndex((item) => item._id.toString() === id.toString());
    if (index > -1) {
      const deleted = db.follows.splice(index, 1)[0];
      db.saveToDisk();
      return deleted;
    }
    return null;
  };

  Follow.deleteMany = async function (query = {}) {
    if (!query || Object.keys(query).length === 0) {
      db.follows = [];
      db.saveToDisk();
      return { acknowledged: true };
    }
    db.follows = db.follows.filter((item) => {
      const itemF = item.followerId || item.follower;
      const itemT = item.followingId || item.following;
      if (query.$or) {
        const matchesOr = query.$or.some((cond) => {
          const targetF = cond.followerId || cond.follower;
          const targetT = cond.followingId || cond.following;
          const fMatch = !targetF || (itemF && itemF.toString() === targetF.toString());
          const tMatch = !targetT || (itemT && itemT.toString() === targetT.toString());
          return fMatch && tMatch;
        });
        if (matchesOr) return false;
      }
      const qF = query.followerId || query.follower;
      const qT = query.followingId || query.following;
      if (qF && itemF && itemF.toString() === qF.toString()) {
        if (!qT || (itemT && itemT.toString() === qT.toString())) return false;
      }
      if (qT && itemT && itemT.toString() === qT.toString()) {
        if (!qF || (itemF && itemF.toString() === qF.toString())) return false;
      }
      return true;
    });
    db.saveToDisk();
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
    db.saveToDisk();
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

  PostReport.findByIdAndUpdate = async function (id, update) {
    const record = db.reports.find((r) => r._id.toString() === id.toString());
    if (record) {
      if (update.status) record.status = update.status;
      if (update.reason) record.reason = update.reason;
      if (update.reviewedAt) record.reviewedAt = new Date(update.reviewedAt);
      record.updatedAt = new Date();
      db.saveToDisk();
    }
    return record;
  };

  PostReport.deleteMany = async function () {
    db.reports = [];
    db.saveToDisk();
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
      updatedAt: new Date(),
      save: async function () {
        this.updatedAt = new Date();
        db.saveToDisk();
        return this;
      }
    };
    db.notifications.push(record);
    db.saveToDisk();
    return record;
  };

  Notification.countDocuments = async function (query = {}) {
    return db.notifications.filter((item) => {
      if (query.recipient && item.recipient.toString() !== query.recipient.toString()) return false;
      if (query.sender && item.sender.toString() !== query.sender.toString()) return false;
      if (query.type && item.type !== query.type) return false;
      if (query.isRead !== undefined && item.isRead !== query.isRead) return false;
      return true;
    }).length;
  };

  Notification.findOne = function (query = {}) {
    const exec = async () => {
      return db.notifications.find((item) => {
        if (query._id && item._id.toString() !== query._id.toString()) return false;
        if (query.recipient && item.recipient.toString() !== query.recipient.toString()) return false;
        if (query.sender && item.sender.toString() !== query.sender.toString()) return false;
        if (query.type && item.type !== query.type) return false;
        return true;
      }) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  Notification.find = function (query = {}) {
    const getItems = async () => {
      return db.notifications.filter((item) => {
        if (query.recipient && item.recipient.toString() !== query.recipient.toString()) return false;
        if (query.sender && item.sender.toString() !== query.sender.toString()) return false;
        if (query.type && item.type !== query.type) return false;
        if (query.isRead !== undefined && item.isRead !== query.isRead) return false;
        return true;
      });
    };
    return makeChainableQuery(getItems);
  };

  Notification.findByIdAndUpdate = async function (id, update) {
    const record = db.notifications.find((item) => item._id.toString() === id.toString());
    if (record) {
      if (update.isRead !== undefined) record.isRead = update.isRead;
      record.updatedAt = new Date();
      db.saveToDisk();
    }
    return record;
  };

  Notification.updateMany = async function (filter, update) {
    db.notifications.forEach((item) => {
      if (filter.recipient && item.recipient.toString() === filter.recipient.toString()) {
        if (filter.isRead !== undefined && item.isRead === filter.isRead) {
          if (update.isRead !== undefined) item.isRead = update.isRead;
        }
      }
    });
    db.saveToDisk();
    return { acknowledged: true };
  };

  Notification.deleteMany = async function (filter = {}) {
    if (!filter || Object.keys(filter).length === 0) {
      db.notifications = [];
      db.saveToDisk();
      return { acknowledged: true };
    }
    db.notifications = db.notifications.filter((item) => {
      if (filter.entityId && item.entityId && item.entityId.toString() === filter.entityId.toString()) return false;
      return true;
    });
    db.saveToDisk();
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
      updatedAt: new Date(),
      save: async function () {
        this.updatedAt = new Date();
        db.saveToDisk();
        return this;
      }
    };
    db.comments.push(record);
    db.saveToDisk();
    return record;
  };

  PostComment.find = function (query = {}) {
    const getItems = async () => {
      return db.comments.filter((item) => {
        if (query.postId && item.postId.toString() !== query.postId.toString()) return false;
        if (query.author && item.author.toString() !== query.author.toString()) return false;
        return true;
      });
    };
    return makeChainableQuery(getItems);
  };

  PostComment.findOne = function (query = {}) {
    const exec = async () => {
      return db.comments.find((item) => {
        if (query._id && item._id.toString() !== query._id.toString()) return false;
        if (query.postId && item.postId.toString() !== query.postId.toString()) return false;
        if (query.author && item.author.toString() !== query.author.toString()) return false;
        return true;
      }) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  PostComment.findById = function (id) {
    const exec = async () => {
      if (!id) return null;
      return db.comments.find((item) => item._id && item._id.toString() === id.toString()) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  PostComment.findByIdAndUpdate = async function (id, update) {
    const record = db.comments.find((c) => c._id.toString() === id.toString());
    if (record) {
      if (update.content !== undefined) record.content = update.content;
      if (update.isEdited !== undefined) record.isEdited = update.isEdited;
      if (update.editedAt !== undefined) record.editedAt = update.editedAt;
      if (update.likes !== undefined) record.likes = update.likes;
      if (update.likesCount !== undefined) record.likesCount = update.likesCount;
      record.updatedAt = new Date();
      db.saveToDisk();
    }
    return record;
  };

  PostComment.findByIdAndDelete = async function (id) {
    const index = db.comments.findIndex((item) => item._id.toString() === id.toString());
    if (index > -1) {
      const deleted = db.comments.splice(index, 1)[0];
      db.saveToDisk();
      return deleted;
    }
    return null;
  };

  PostComment.deleteMany = async function (filter = {}) {
    if (!filter || Object.keys(filter).length === 0) {
      db.comments = [];
      db.saveToDisk();
      return { acknowledged: true };
    }
    db.comments = db.comments.filter((item) => {
      if (filter._id && item._id.toString() === filter._id.toString()) return false;
      if (filter.postId && item.postId.toString() === filter.postId.toString()) return false;
      return true;
    });
    db.saveToDisk();
    return { acknowledged: true };
  };
}

module.exports = {
  db,
  setupMockMongoose
};
