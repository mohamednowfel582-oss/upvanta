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
    this.subscriptions = [];
    this.payments = [];
    this.applications = [];
    this.resumes = [];
    this.resumeOtps = [];
    this.resumePayments = [];
    this.languageOtps = [];
    this.languageHistories = [];
    this.loginActivities = [];
    this.loginOtps = [];
    this.trustedDevices = [];
    this.userSessions = [];
    this.webhookEvents = [];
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
    this.subscriptions = [];
    this.payments = [];
    this.applications = [];
    this.resumes = [];
    this.resumeOtps = [];
    this.resumePayments = [];
    this.languageOtps = [];
    this.languageHistories = [];
    this.loginActivities = [];
    this.loginOtps = [];
    this.trustedDevices = [];
    this.userSessions = [];
    this.webhookEvents = [];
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
        subscriptions: this.subscriptions,
        payments: this.payments,
        applications: this.applications,
        resumes: this.resumes,
        resumeOtps: this.resumeOtps,
        resumePayments: this.resumePayments,
        languageOtps: this.languageOtps,
        languageHistories: this.languageHistories,
        loginActivities: this.loginActivities,
        loginOtps: this.loginOtps,
        trustedDevices: this.trustedDevices,
        userSessions: this.userSessions,
        webhookEvents: this.webhookEvents,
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
        if (Array.isArray(parsed.subscriptions)) this.subscriptions = parsed.subscriptions;
        if (Array.isArray(parsed.payments)) this.payments = parsed.payments;
        if (Array.isArray(parsed.applications)) this.applications = parsed.applications;
        if (Array.isArray(parsed.resumes)) this.resumes = parsed.resumes;
        if (Array.isArray(parsed.resumeOtps)) this.resumeOtps = parsed.resumeOtps;
        if (Array.isArray(parsed.resumePayments)) this.resumePayments = parsed.resumePayments;
        if (Array.isArray(parsed.languageOtps)) this.languageOtps = parsed.languageOtps;
        if (Array.isArray(parsed.languageHistories)) this.languageHistories = parsed.languageHistories;
        if (Array.isArray(parsed.loginActivities)) this.loginActivities = parsed.loginActivities;
        if (Array.isArray(parsed.loginOtps)) this.loginOtps = parsed.loginOtps;
        if (Array.isArray(parsed.trustedDevices)) this.trustedDevices = parsed.trustedDevices;
        if (Array.isArray(parsed.userSessions)) this.userSessions = parsed.userSessions;
        if (Array.isArray(parsed.webhookEvents)) this.webhookEvents = parsed.webhookEvents;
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

    rehydrateCollection(this.users, ['createdAt', 'updatedAt', 'tokensValidAfter']);
    rehydrateCollection(this.otps, ['expiresAt', 'createdAt', 'updatedAt']);
    rehydrateCollection(this.histories, ['createdAt', 'updatedAt']);
    rehydrateCollection(this.posts, ['createdAt', 'updatedAt', 'editedAt']);
    rehydrateCollection(this.comments, ['createdAt', 'updatedAt', 'editedAt']);
    rehydrateCollection(this.friendships, ['createdAt', 'updatedAt']);
    rehydrateCollection(this.follows, ['createdAt', 'updatedAt']);
    rehydrateCollection(this.notifications, ['createdAt', 'updatedAt']);
    rehydrateCollection(this.reports, ['createdAt', 'updatedAt', 'reviewedAt']);
    rehydrateCollection(this.subscriptions, ['currentPeriodStart', 'currentPeriodEnd', 'createdAt', 'updatedAt']);
    rehydrateCollection(this.payments, ['paymentTime', 'createdAt', 'updatedAt']);
    rehydrateCollection(this.applications, ['submittedAt', 'createdAt', 'updatedAt']);
    rehydrateCollection(this.resumes, ['createdAt', 'updatedAt']);
    if (Array.isArray(this.resumes)) {
      this.resumes.forEach((r) => {
        if (Array.isArray(r.versionHistory)) {
          r.versionHistory.forEach((v) => {
            if (v && v.savedAt && typeof v.savedAt === 'string') {
              v.savedAt = new Date(v.savedAt);
            }
          });
        }
      });
    }
    rehydrateCollection(this.resumeOtps, ['expiresAt', 'resendCooldownUntil', 'verificationTokenExpiresAt', 'consumedAt', 'createdAt', 'updatedAt']);
    rehydrateCollection(this.resumePayments, ['paymentTime', 'createdAt', 'updatedAt']);
    if (Array.isArray(this.resumePayments)) {
      this.resumePayments.forEach((p) => {
        if (Array.isArray(p.downloadHistory)) {
          p.downloadHistory.forEach((d) => {
            if (d && d.downloadedAt && typeof d.downloadedAt === 'string') {
              d.downloadedAt = new Date(d.downloadedAt);
            }
          });
        }
      });
    }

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
    this.subscriptions.forEach((s) => this.attachSubscriptionMethods(s));
    this.payments.forEach((p) => this.attachPaymentMethods(p));
    this.applications.forEach((a) => this.attachApplicationMethods(a));
    this.resumes.forEach((r) => this.attachResumeMethods(r));
    this.resumeOtps.forEach((o) => this.attachResumeOtpMethods(o));
    this.resumePayments.forEach((p) => this.attachResumePaymentMethods(p));
    rehydrateCollection(this.languageOtps, ['expiresAt', 'resendCooldownUntil', 'verifiedAt', 'createdAt', 'updatedAt']);
    rehydrateCollection(this.languageHistories, ['timestamp', 'createdAt', 'updatedAt']);
    this.users.forEach((u) => {
      if (!u.preferredLanguage) u.preferredLanguage = 'en';
    });
    this.languageOtps.forEach((o) => this.attachLanguageOtpMethods(o));
    rehydrateCollection(this.loginActivities, ['loginAt', 'createdAt', 'updatedAt']);
    rehydrateCollection(this.loginOtps, ['expiresAt', 'resendCooldownUntil', 'verifiedAt', 'createdAt', 'updatedAt']);
    rehydrateCollection(this.trustedDevices, ['trustedAt', 'lastUsedAt', 'revokedAt', 'createdAt', 'updatedAt']);
    rehydrateCollection(this.userSessions, ['lastActiveAt', 'expiresAt', 'revokedAt', 'createdAt', 'updatedAt']);
    this.loginActivities.forEach((item) => this.attachLanguageOtpMethods(item));
    this.loginOtps.forEach((item) => this.attachLanguageOtpMethods(item));
    this.trustedDevices.forEach((item) => this.attachLanguageOtpMethods(item));
    this.userSessions.forEach((item) => this.attachLanguageOtpMethods(item));
  }

  attachLanguageOtpMethods(o) {
    if (!o) return o;
    const self = this;
    if (!o.save) {
      o.save = async function () {
        this.updatedAt = new Date();
        self.saveToDisk();
        return this;
      };
    }
    if (!o.toObject) {
      o.toObject = function () {
        return { ...this };
      };
    }
    return o;
  }

  attachResumeMethods(r) {
    if (!r) return r;
    const self = this;
    if (!r.save) {
      r.save = async function () {
        this.updatedAt = new Date();
        self.saveToDisk();
        return this;
      };
    }
    if (!r.toObject) {
      r.toObject = function () {
        return { ...this };
      };
    }
    return r;
  }

  attachResumeOtpMethods(o) {
    if (!o) return o;
    const self = this;
    if (!o.save) {
      o.save = async function () {
        this.updatedAt = new Date();
        self.saveToDisk();
        return this;
      };
    }
    if (!o.toObject) {
      o.toObject = function () {
        return { ...this };
      };
    }
    return o;
  }

  attachResumePaymentMethods(p) {
    if (!p) return p;
    const self = this;
    if (!p.save) {
      p.save = async function () {
        this.updatedAt = new Date();
        self.saveToDisk();
        return this;
      };
    }
    if (!p.toObject) {
      p.toObject = function () {
        return { ...this };
      };
    }
    return p;
  }

  attachSubscriptionMethods(s) {
    if (!s) return s;
    const self = this;
    if (!s.save) {
      s.save = async function () {
        this.updatedAt = new Date();
        self.saveToDisk();
        return this;
      };
    }
    if (!s.toObject) {
      s.toObject = function () {
        return { ...this };
      };
    }
    return s;
  }

  attachPaymentMethods(p) {
    if (!p) return p;
    const self = this;
    if (!p.save) {
      p.save = async function () {
        this.updatedAt = new Date();
        self.saveToDisk();
        return this;
      };
    }
    if (!p.toObject) {
      p.toObject = function () {
        return { ...this };
      };
    }
    return p;
  }

  attachApplicationMethods(a) {
    if (!a) return a;
    const self = this;
    if (!a.save) {
      a.save = async function () {
        this.updatedAt = new Date();
        self.saveToDisk();
        return this;
      };
    }
    if (!a.toObject) {
      a.toObject = function () {
        return { ...this };
      };
    }
    return a;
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
      googleId: doc.googleId || undefined,
      authProvider: doc.authProvider || (doc.googleId ? 'google' : 'local'),
      emailVerified: Boolean(doc.emailVerified),
      avatar: doc.avatar || 'default.png',
      channelName: doc.channelName,
      preferredLanguage: doc.preferredLanguage || 'en',
      mustChangePassword: doc.mustChangePassword || false,
      lastPasswordResetRequestAt: doc.lastPasswordResetRequestAt || null,
      tokensValidAfter: doc.tokensValidAfter || null,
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
      } else if (query.googleId) {
        found = db.users.find((u) => u.googleId && u.googleId === query.googleId);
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
            if (cond.googleId && u.googleId && u.googleId === cond.googleId) return true;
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
      if (update.preferredLanguage !== undefined) user.preferredLanguage = update.preferredLanguage;
      if (update.tokensValidAfter !== undefined) user.tokensValidAfter = update.tokensValidAfter;
      if (update.googleId !== undefined) user.googleId = update.googleId;
      if (update.authProvider !== undefined) user.authProvider = update.authProvider;
      if (update.emailVerified !== undefined) user.emailVerified = update.emailVerified;
      if (update.avatar !== undefined) user.avatar = update.avatar;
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
      if (query._id && o._id.toString() !== query._id.toString()) return false;
      if (query.userId && o.userId.toString() !== query.userId.toString()) return false;
      if (query.isUsed !== undefined && o.isUsed !== query.isUsed) return false;
      if (query.isLocked !== undefined && o.isLocked !== query.isLocked) return false;
      return true;
    });
    if (!record) return null;
    const patch = update && update.$set ? update.$set : update || {};
    if (patch.expiresAt) record.expiresAt = new Date(patch.expiresAt);
    if (patch.isUsed !== undefined) record.isUsed = patch.isUsed;
    if (patch.isLocked !== undefined) record.isLocked = patch.isLocked;
    record.updatedAt = new Date();
    db.saveToDisk();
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
      os: doc.os || 'Unknown OS',
      device: doc.device,
      resetMethod: doc.resetMethod,
      completionStatus: doc.completionStatus || 'PENDING',
      details: doc.details || '',
      createdAt: new Date(),
      updatedAt: new Date()
    };
    db.histories.push(record);
    db.saveToDisk();
    return record;
  };

  PasswordResetHistory.updateMany = async function (filter, update) {
    const patch = update && update.$set ? update.$set : update || {};
    db.histories.forEach((h) => {
      if (filter.userId && h.userId.toString() !== filter.userId.toString()) return;
      if (filter.completionStatus && h.completionStatus !== filter.completionStatus) return;
      Object.assign(h, patch);
      h.updatedAt = new Date();
    });
    db.saveToDisk();
    return { acknowledged: true };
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

  PostReport.find = function (query = {}) {
    const getItems = async () => {
      return db.reports.filter((item) => {
        if (query.postId && item.postId.toString() !== query.postId.toString()) return false;
        if (query.reporterId && item.reporterId.toString() !== query.reporterId.toString()) return false;
        if (query.status && item.status !== query.status) return false;
        return true;
      });
    };
    return makeChainableQuery(getItems);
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
        if (query.parentCommentId !== undefined) {
          if (query.parentCommentId === null) {
            if (item.parentCommentId) return false;
          } else if (!item.parentCommentId || item.parentCommentId.toString() !== query.parentCommentId.toString()) {
            return false;
          }
        }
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
      if (filter.parentCommentId && item.parentCommentId && item.parentCommentId.toString() === filter.parentCommentId.toString()) return false;
      return true;
    });
    db.saveToDisk();
    return { acknowledged: true };
  };

  // Override Subscription methods
  const Subscription = require('../models/Subscription');
  Subscription.create = async function (doc) {
    const record = {
      _id: doc._id || db.generateId(),
      userId: doc.userId,
      plan: doc.plan || 'FREE',
      status: doc.status || 'ACTIVE',
      currentPeriodStart: doc.currentPeriodStart ? new Date(doc.currentPeriodStart) : new Date(),
      currentPeriodEnd: doc.currentPeriodEnd ? new Date(doc.currentPeriodEnd) : new Date(Date.now() + 30 * 86400000),
      monthlyApplicationsUsed: doc.monthlyApplicationsUsed || 0,
      lastQuotaResetMonth: doc.lastQuotaResetMonth || '2026-11',
      autoRenew: doc.autoRenew || false,
      lastPaymentId: doc.lastPaymentId || null,
      createdAt: doc.createdAt ? new Date(doc.createdAt) : new Date(),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt) : new Date(),
      save: async function () {
        this.updatedAt = new Date();
        db.saveToDisk();
        return this;
      },
      toObject: function () {
        return { ...this };
      }
    };
    db.subscriptions.push(record);
    db.saveToDisk();
    return record;
  };

  Subscription.findOne = function (query = {}) {
    const exec = async () => {
      return db.subscriptions.find((item) => {
        if (query._id && item._id.toString() !== query._id.toString()) return false;
        if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
        if (query.status && item.status !== query.status) return false;
        if (query.plan && item.plan !== query.plan) return false;
        return true;
      }) || null;
    };
    return {
      exec,
      sort: () => ({ exec, then: (resolve, reject) => exec().then(resolve, reject) }),
      then: (resolve, reject) => exec().then(resolve, reject)
    };
  };

  Subscription.findById = function (id) {
    const exec = async () => {
      if (!id) return null;
      return db.subscriptions.find((item) => item._id.toString() === id.toString()) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  Subscription.findByIdAndUpdate = async function (id, update) {
    const record = db.subscriptions.find((item) => item._id.toString() === id.toString());
    if (record) {
      if (update.plan) record.plan = update.plan;
      if (update.status) record.status = update.status;
      if (update.currentPeriodStart) record.currentPeriodStart = new Date(update.currentPeriodStart);
      if (update.currentPeriodEnd) record.currentPeriodEnd = new Date(update.currentPeriodEnd);
      if (update.monthlyApplicationsUsed !== undefined) record.monthlyApplicationsUsed = update.monthlyApplicationsUsed;
      if (update.lastQuotaResetMonth) record.lastQuotaResetMonth = update.lastQuotaResetMonth;
      if (update.autoRenew !== undefined) record.autoRenew = update.autoRenew;
      if (update.lastPaymentId) record.lastPaymentId = update.lastPaymentId;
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

  Subscription.findOneAndUpdate = async function (query, update) {
    const record = await this.findOne(query);
    if (!record) return null;
    return this.findByIdAndUpdate(record._id, update);
  };

  Subscription.find = function (query = {}) {
    const getItems = async () => {
      return db.subscriptions.filter((item) => {
        if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
        if (query.plan && item.plan !== query.plan) return false;
        if (query.status && item.status !== query.status) return false;
        return true;
      });
    };
    return makeChainableQuery(getItems);
  };

  Subscription.deleteMany = async function (filter = {}) {
    if (!filter || Object.keys(filter).length === 0) {
      db.subscriptions = [];
      db.saveToDisk();
      return { acknowledged: true };
    }
    db.subscriptions = db.subscriptions.filter((s) => {
      if (filter.userId && s.userId.toString() === filter.userId.toString()) return false;
      return true;
    });
    db.saveToDisk();
    return { acknowledged: true };
  };

  // Override Payment methods
  const Payment = require('../models/Payment');
  Payment.create = async function (doc) {
    const record = {
      _id: doc._id || db.generateId(),
      userId: doc.userId,
      plan: doc.plan,
      amount: doc.amount,
      amountInPaise: doc.amountInPaise,
      currency: doc.currency || 'INR',
      orderId: doc.orderId,
      paymentId: doc.paymentId || null,
      signature: doc.signature || null,
      status: doc.status || 'PENDING',
      method: doc.method || 'razorpay_test',
      failureReason: doc.failureReason || null,
      invoiceId: doc.invoiceId || null,
      invoiceGenerated: doc.invoiceGenerated || false,
      invoiceDetails: doc.invoiceDetails || null,
      paymentTime: doc.paymentTime ? new Date(doc.paymentTime) : null,
      createdAt: doc.createdAt ? new Date(doc.createdAt) : new Date(),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt) : new Date(),
      save: async function () {
        this.updatedAt = new Date();
        db.saveToDisk();
        return this;
      },
      toObject: function () {
        return { ...this };
      }
    };
    db.payments.push(record);
    db.saveToDisk();
    return record;
  };

  Payment.findOne = function (query = {}) {
    const exec = async () => {
      const found = db.payments.filter((item) => {
        if (query._id && item._id.toString() !== query._id.toString()) return false;
        if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
        if (query.orderId && item.orderId !== query.orderId) return false;
        if (query.paymentId && item.paymentId !== query.paymentId) return false;
        if (query.invoiceId && item.invoiceId !== query.invoiceId) return false;
        if (query.status && item.status !== query.status) return false;
        return true;
      });
      return found.length ? found[found.length - 1] : null;
    };
    return {
      exec,
      sort: () => ({ exec, then: (resolve, reject) => exec().then(resolve, reject) }),
      then: (resolve, reject) => exec().then(resolve, reject)
    };
  };

  Payment.findById = function (id) {
    const exec = async () => {
      if (!id) return null;
      return db.payments.find((item) => item._id.toString() === id.toString()) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  Payment.findByIdAndUpdate = async function (id, update) {
    const record = db.payments.find((item) => item._id.toString() === id.toString());
    if (record) {
      if (update.status) record.status = update.status;
      if (update.paymentId) record.paymentId = update.paymentId;
      if (update.signature) record.signature = update.signature;
      if (update.paymentTime) record.paymentTime = new Date(update.paymentTime);
      if (update.failureReason !== undefined) record.failureReason = update.failureReason;
      if (update.refundId !== undefined) record.refundId = update.refundId;
      if (update.refundedAt !== undefined) record.refundedAt = update.refundedAt ? new Date(update.refundedAt) : null;
      if (update.invoiceId) record.invoiceId = update.invoiceId;
      if (update.invoiceGenerated !== undefined) record.invoiceGenerated = update.invoiceGenerated;
      if (update.invoiceDetails) record.invoiceDetails = update.invoiceDetails;
      record.updatedAt = new Date();
      db.saveToDisk();
    }
    return record;
  };

  Payment.findOneAndUpdate = async function (query, update) {
    const record = await this.findOne(query);
    if (!record) return null;
    return this.findByIdAndUpdate(record._id, update);
  };

  Payment.find = function (query = {}) {
    const getItems = async () => {
      return db.payments.filter((item) => {
        if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
        if (query.status && item.status !== query.status) return false;
        if (query.plan && item.plan !== query.plan) return false;
        return true;
      });
    };
    return makeChainableQuery(getItems);
  };

  Payment.deleteMany = async function (filter = {}) {
    if (!filter || Object.keys(filter).length === 0) {
      db.payments = [];
      db.saveToDisk();
      return { acknowledged: true };
    }
    db.payments = db.payments.filter((p) => {
      if (filter.userId && p.userId.toString() === filter.userId.toString()) return false;
      return true;
    });
    db.saveToDisk();
    return { acknowledged: true };
  };

  // Override Application methods
  const Application = require('../models/Application');
  Application.create = async function (doc) {
    const record = {
      _id: doc._id || db.generateId(),
      userId: doc.userId,
      subscriptionId: doc.subscriptionId || null,
      planAtSubmission: doc.planAtSubmission,
      title: doc.title,
      type: doc.type || 'GENERAL',
      content: doc.content || '',
      metadata: doc.metadata || {},
      status: doc.status || 'SUBMITTED',
      calendarMonth: doc.calendarMonth,
      submittedAt: doc.submittedAt ? new Date(doc.submittedAt) : new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      save: async function () {
        this.updatedAt = new Date();
        db.saveToDisk();
        return this;
      },
      toObject: function () {
        return { ...this };
      }
    };
    db.applications.push(record);
    db.saveToDisk();
    return record;
  };

  Application.find = function (query = {}) {
    const getItems = async () => {
      return db.applications.filter((item) => {
        if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
        if (query.status && item.status !== query.status) return false;
        if (query.calendarMonth && item.calendarMonth !== query.calendarMonth) return false;
        return true;
      });
    };
    return makeChainableQuery(getItems);
  };

  Application.findOne = function (query = {}) {
    const exec = async () => {
      return db.applications.find((item) => {
        if (query._id && item._id.toString() !== query._id.toString()) return false;
        if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
        return true;
      }) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  Application.findById = function (id) {
    const exec = async () => {
      if (!id) return null;
      return db.applications.find((item) => item._id.toString() === id.toString()) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  Application.countDocuments = async function (query = {}) {
    return db.applications.filter((item) => {
      if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
      if (query.status && item.status !== query.status) return false;
      if (query.calendarMonth && item.calendarMonth !== query.calendarMonth) return false;
      return true;
    }).length;
  };

  Application.deleteMany = async function (filter = {}) {
    if (!filter || Object.keys(filter).length === 0) {
      db.applications = [];
      db.saveToDisk();
      return { acknowledged: true };
    }
    db.applications = db.applications.filter((a) => {
      if (filter.userId && a.userId.toString() === filter.userId.toString()) return false;
      return true;
    });
    db.saveToDisk();
    return { acknowledged: true };
  };

  // Override Resume methods
  const Resume = require('../models/Resume');
  Resume.create = async function (doc) {
    const record = {
      _id: doc._id || db.generateId(),
      userId: doc.userId,
      title: doc.title,
      targetRole: doc.targetRole || 'Software Engineer',
      isDefault: doc.isDefault || false,
      version: doc.version || 1,
      personalInfo: doc.personalInfo || {},
      careerObjective: doc.careerObjective || '',
      summary: doc.summary || '',
      education: doc.education || [],
      skills: doc.skills || [],
      experience: doc.experience || [],
      internships: doc.internships || [],
      projects: doc.projects || [],
      certifications: doc.certifications || [],
      achievements: doc.achievements || [],
      languages: doc.languages || [],
      references: doc.references || [],
      customSections: doc.customSections || [],
      customization: doc.customization || { template: 'classic', font: 'helvetica', accentColor: '#1769E0' },
      versionHistory: doc.versionHistory || [],
      paidDownloadActive: doc.paidDownloadActive || false,
      paidVersions: doc.paidVersions || [],
      paidPaymentId: doc.paidPaymentId || null,
      createdAt: doc.createdAt ? new Date(doc.createdAt) : new Date(),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt) : new Date()
    };
    db.attachResumeMethods(record);
    db.resumes.push(record);
    db.saveToDisk();
    return record;
  };

  Resume.countDocuments = async function (query = {}) {
    return db.resumes.filter((item) => {
      if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
      return true;
    }).length;
  };

  Resume.find = function (query = {}) {
    const getItems = async () => {
      return db.resumes.filter((item) => {
        if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
        return true;
      });
    };
    return makeChainableQuery(getItems);
  };

  Resume.findById = function (id) {
    const exec = async () => {
      if (!id) return null;
      return db.resumes.find((item) => item._id.toString() === id.toString()) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  Resume.findOne = function (query = {}) {
    const exec = async () => {
      return db.resumes.find((item) => {
        if (query._id && item._id.toString() !== query._id.toString()) return false;
        if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
        if (query.isDefault !== undefined && item.isDefault !== query.isDefault) return false;
        return true;
      }) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  Resume.findByIdAndUpdate = async function (id, update) {
    const record = db.resumes.find((item) => item._id.toString() === id.toString());
    if (record) {
      Object.assign(record, update);
      record.updatedAt = new Date();
      db.saveToDisk();
    }
    return record;
  };

  Resume.findOneAndUpdate = async function (query, update) {
    const record = await this.findOne(query);
    if (!record) return null;
    return this.findByIdAndUpdate(record._id, update);
  };

  Resume.updateMany = async function (filter = {}, update = {}) {
    let count = 0;
    for (const item of db.resumes) {
      let match = true;
      if (filter.userId && item.userId.toString() !== filter.userId.toString()) match = false;
      if (filter._id) {
        if (filter._id.$ne && item._id.toString() === filter._id.$ne.toString()) match = false;
        else if (!filter._id.$ne && item._id.toString() !== filter._id.toString()) match = false;
      }
      if (match) {
        if (update.isDefault !== undefined) item.isDefault = update.isDefault;
        item.updatedAt = new Date();
        count++;
      }
    }
    db.saveToDisk();
    return { acknowledged: true, modifiedCount: count };
  };

  Resume.findByIdAndDelete = async function (id) {
    const index = db.resumes.findIndex((item) => item._id.toString() === id.toString());
    if (index !== -1) {
      const removed = db.resumes.splice(index, 1)[0];
      db.saveToDisk();
      return removed;
    }
    return null;
  };

  Resume.deleteOne = async function (query = {}) {
    const index = db.resumes.findIndex((item) => {
      if (query._id && item._id.toString() !== query._id.toString()) return false;
      if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
      return true;
    });
    if (index !== -1) {
      db.resumes.splice(index, 1);
      db.saveToDisk();
      return { acknowledged: true, deletedCount: 1 };
    }
    return { acknowledged: true, deletedCount: 0 };
  };

  Resume.deleteMany = async function (filter = {}) {
    if (!filter || Object.keys(filter).length === 0) {
      db.resumes = [];
      db.saveToDisk();
      return { acknowledged: true };
    }
    db.resumes = db.resumes.filter((r) => {
      if (filter.userId && r.userId.toString() === filter.userId.toString()) return false;
      return true;
    });
    db.saveToDisk();
    return { acknowledged: true };
  };

  // Override ResumeOTP methods
  const ResumeOTP = require('../models/ResumeOTP');
  ResumeOTP.create = async function (doc) {
    const record = {
      _id: doc._id || db.generateId(),
      userId: doc.userId,
      resumeId: doc.resumeId,
      email: doc.email,
      otpHash: doc.otpHash,
      expiresAt: doc.expiresAt ? new Date(doc.expiresAt) : new Date(Date.now() + 10 * 60 * 1000),
      resendCooldownUntil: doc.resendCooldownUntil ? new Date(doc.resendCooldownUntil) : new Date(Date.now() + 60 * 1000),
      attemptCount: doc.attemptCount || 0,
      maxAttempts: doc.maxAttempts || 3,
      isUsed: doc.isUsed || false,
      isLocked: doc.isLocked || false,
      isVerified: doc.isVerified || false,
      resumeVersion: doc.resumeVersion || 1,
      isConsumed: doc.isConsumed || false,
      consumedAt: doc.consumedAt ? new Date(doc.consumedAt) : null,
      consumedForOrderId: doc.consumedForOrderId || null,
      verificationToken: doc.verificationToken || null,
      verificationTokenExpiresAt: doc.verificationTokenExpiresAt ? new Date(doc.verificationTokenExpiresAt) : null,
      action: doc.action || 'RESUME_PAID_DOWNLOAD',
      createdAt: doc.createdAt ? new Date(doc.createdAt) : new Date(),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt) : new Date()
    };
    db.attachResumeOtpMethods(record);
    db.resumeOtps.push(record);
    db.saveToDisk();
    return record;
  };

  ResumeOTP.findOne = function (query = {}) {
    const exec = async () => {
      const found = db.resumeOtps.filter((item) => {
        if (query._id && item._id.toString() !== query._id.toString()) return false;
        if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
        if (query.resumeId && item.resumeId.toString() !== query.resumeId.toString()) return false;
        if (query.isUsed !== undefined && item.isUsed !== query.isUsed) return false;
        if (query.isLocked !== undefined && item.isLocked !== query.isLocked) return false;
        if (query.isVerified !== undefined && item.isVerified !== query.isVerified) return false;
        if (query.isConsumed !== undefined && item.isConsumed !== query.isConsumed) return false;
        if (query.resumeVersion !== undefined && item.resumeVersion !== query.resumeVersion) return false;
        if (query.action && item.action !== query.action) return false;
        if (query.verificationToken && item.verificationToken !== query.verificationToken) return false;
        if (query.resendCooldownUntil && query.resendCooldownUntil.$gt) {
          if (!item.resendCooldownUntil || item.resendCooldownUntil <= query.resendCooldownUntil.$gt) return false;
        }
        if (query.verificationTokenExpiresAt && query.verificationTokenExpiresAt.$gt) {
          if (!item.verificationTokenExpiresAt || item.verificationTokenExpiresAt <= query.verificationTokenExpiresAt.$gt) return false;
        }
        return true;
      });
      return found.length ? found[found.length - 1] : null;
    };
    return {
      exec,
      sort: () => ({ exec, then: (resolve, reject) => exec().then(resolve, reject) }),
      then: (resolve, reject) => exec().then(resolve, reject)
    };
  };

  ResumeOTP.findById = function (id) {
    const exec = async () => {
      if (!id) return null;
      return db.resumeOtps.find((item) => item._id.toString() === id.toString()) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  ResumeOTP.findByIdAndUpdate = async function (id, update) {
    const record = db.resumeOtps.find((item) => item._id.toString() === id.toString());
    if (record) {
      Object.assign(record, update);
      record.updatedAt = new Date();
      db.saveToDisk();
    }
    return record;
  };

  ResumeOTP.updateMany = async function (filter = {}, update = {}) {
    let count = 0;
    for (const item of db.resumeOtps) {
      let match = true;
      if (filter.userId && item.userId.toString() !== filter.userId.toString()) match = false;
      if (filter.resumeId && item.resumeId.toString() !== filter.resumeId.toString()) match = false;
      if (filter.isUsed !== undefined && item.isUsed !== filter.isUsed) match = false;
      if (match) {
        if (update.isUsed !== undefined) item.isUsed = update.isUsed;
        item.updatedAt = new Date();
        count++;
      }
    }
    db.saveToDisk();
    return { acknowledged: true, modifiedCount: count };
  };

  ResumeOTP.deleteMany = async function (filter = {}) {
    if (!filter || Object.keys(filter).length === 0) {
      db.resumeOtps = [];
      db.saveToDisk();
      return { acknowledged: true };
    }
    db.resumeOtps = db.resumeOtps.filter((o) => {
      if (filter.userId && o.userId.toString() === filter.userId.toString()) return false;
      if (filter.resumeId && o.resumeId.toString() === filter.resumeId.toString()) return false;
      return true;
    });
    db.saveToDisk();
    return { acknowledged: true };
  };

  // Override ResumePayment methods
  const ResumePayment = require('../models/ResumePayment');
  ResumePayment.create = async function (doc) {
    const record = {
      _id: doc._id || db.generateId(),
      userId: doc.userId,
      resumeId: doc.resumeId,
      resumeVersion: doc.resumeVersion || 1,
      amount: doc.amount || 50,
      amountInPaise: doc.amountInPaise || 5000,
      currency: doc.currency || 'INR',
      orderId: doc.orderId,
      paymentId: doc.paymentId || null,
      signature: doc.signature || null,
      status: doc.status || 'PENDING',
      method: doc.method || 'razorpay_test',
      failureReason: doc.failureReason || null,
      invoiceNumber: doc.invoiceNumber || null,
      otpVerificationToken: doc.otpVerificationToken || null,
      pdfGenerated: doc.pdfGenerated || false,
      pdfDownloadCount: doc.pdfDownloadCount || 0,
      downloadHistory: doc.downloadHistory || [],
      paymentTime: doc.paymentTime ? new Date(doc.paymentTime) : null,
      createdAt: doc.createdAt ? new Date(doc.createdAt) : new Date(),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt) : new Date()
    };
    db.attachResumePaymentMethods(record);
    db.resumePayments.push(record);
    db.saveToDisk();
    return record;
  };

  ResumePayment.findOne = function (query = {}) {
    const exec = async () => {
      const found = db.resumePayments.filter((item) => {
        if (query._id && item._id.toString() !== query._id.toString()) return false;
        if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
        if (query.resumeId && item.resumeId.toString() !== query.resumeId.toString()) return false;
        if (query.resumeVersion !== undefined && item.resumeVersion !== query.resumeVersion) return false;
        if (query.orderId && item.orderId !== query.orderId) return false;
        if (query.paymentId && item.paymentId !== query.paymentId) return false;
        if (query.status && item.status !== query.status) return false;
        return true;
      });
      return found.length ? found[found.length - 1] : null;
    };
    return {
      exec,
      sort: () => ({ exec, then: (resolve, reject) => exec().then(resolve, reject) }),
      then: (resolve, reject) => exec().then(resolve, reject)
    };
  };

  ResumePayment.findById = function (id) {
    const exec = async () => {
      if (!id) return null;
      return db.resumePayments.find((item) => item._id.toString() === id.toString()) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  ResumePayment.findByIdAndUpdate = async function (id, update) {
    const record = db.resumePayments.find((item) => item._id.toString() === id.toString());
    if (record) {
      Object.assign(record, update);
      record.updatedAt = new Date();
      db.saveToDisk();
    }
    return record;
  };

  ResumePayment.find = function (query = {}) {
    const getItems = async () => {
      return db.resumePayments.filter((item) => {
        if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
        if (query.resumeId && item.resumeId.toString() !== query.resumeId.toString()) return false;
        if (query.status && item.status !== query.status) return false;
        return true;
      });
    };
    return makeChainableQuery(getItems);
  };

  ResumePayment.countDocuments = async function (query = {}) {
    return db.resumePayments.filter((item) => {
      if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
      if (query.status && item.status !== query.status) return false;
      return true;
    }).length;
  };

  ResumePayment.deleteMany = async function (filter = {}) {
    if (!filter || Object.keys(filter).length === 0) {
      db.resumePayments = [];
      db.saveToDisk();
      return { acknowledged: true };
    }
    db.resumePayments = db.resumePayments.filter((p) => {
      if (filter.userId && p.userId.toString() === filter.userId.toString()) return false;
      return true;
    });
    db.saveToDisk();
    return { acknowledged: true };
  };

  // Override LanguageOTP methods
  const LanguageOTP = require('../models/LanguageOTP');
  LanguageOTP.create = async function (doc) {
    const record = {
      _id: doc._id || db.generateId(),
      userId: doc.userId,
      targetLanguage: doc.targetLanguage || 'fr',
      action: doc.action || 'LANGUAGE_SWITCH_FR',
      email: doc.email,
      otpHash: doc.otpHash,
      expiresAt: doc.expiresAt ? new Date(doc.expiresAt) : new Date(Date.now() + 10 * 60 * 1000),
      resendCooldownUntil: doc.resendCooldownUntil ? new Date(doc.resendCooldownUntil) : new Date(Date.now() + 60 * 1000),
      attemptCount: doc.attemptCount || 0,
      maxAttempts: doc.maxAttempts || 3,
      isUsed: doc.isUsed || false,
      isLocked: doc.isLocked || false,
      isVerified: doc.isVerified || false,
      verifiedAt: doc.verifiedAt ? new Date(doc.verifiedAt) : null,
      createdAt: doc.createdAt ? new Date(doc.createdAt) : new Date(),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt) : new Date()
    };
    db.attachLanguageOtpMethods(record);
    db.languageOtps.push(record);
    db.saveToDisk();
    return record;
  };

  LanguageOTP.findOne = function (query = {}) {
    const exec = async () => {
      const found = db.languageOtps.filter((item) => {
        if (query._id && item._id.toString() !== query._id.toString()) return false;
        if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
        if (query.targetLanguage && item.targetLanguage !== query.targetLanguage) return false;
        if (query.action && item.action !== query.action) return false;
        if (query.isUsed !== undefined && item.isUsed !== query.isUsed) return false;
        if (query.isLocked !== undefined && item.isLocked !== query.isLocked) return false;
        if (query.isVerified !== undefined && item.isVerified !== query.isVerified) return false;
        if (query.resendCooldownUntil && query.resendCooldownUntil.$gt) {
          if (!item.resendCooldownUntil || item.resendCooldownUntil <= query.resendCooldownUntil.$gt) return false;
        }
        return true;
      });
      return found.length ? found[found.length - 1] : null;
    };
    return {
      exec,
      sort: () => ({ exec, then: (resolve, reject) => exec().then(resolve, reject) }),
      then: (resolve, reject) => exec().then(resolve, reject)
    };
  };

  LanguageOTP.findByIdAndUpdate = async function (id, update) {
    const record = db.languageOtps.find((item) => item._id.toString() === id.toString());
    if (record) {
      Object.assign(record, update);
      record.updatedAt = new Date();
      db.saveToDisk();
    }
    return record;
  };

  LanguageOTP.updateMany = async function (filter = {}, update = {}) {
    let count = 0;
    for (const item of db.languageOtps) {
      let match = true;
      if (filter.userId && item.userId.toString() !== filter.userId.toString()) match = false;
      if (filter.targetLanguage && item.targetLanguage !== filter.targetLanguage) match = false;
      if (filter.action && item.action !== filter.action) match = false;
      if (filter.isUsed !== undefined && item.isUsed !== filter.isUsed) match = false;
      if (match) {
        Object.assign(item, update);
        item.updatedAt = new Date();
        count++;
      }
    }
    db.saveToDisk();
    return { acknowledged: true, modifiedCount: count };
  };

  LanguageOTP.deleteMany = async function (filter = {}) {
    if (!filter || Object.keys(filter).length === 0) {
      db.languageOtps = [];
      db.saveToDisk();
      return { acknowledged: true };
    }
    db.languageOtps = db.languageOtps.filter((o) => {
      if (filter.userId && o.userId.toString() === filter.userId.toString()) return false;
      return true;
    });
    db.saveToDisk();
    return { acknowledged: true };
  };

  // Override LanguageHistory methods
  const LanguageHistory = require('../models/LanguageHistory');
  LanguageHistory.create = async function (doc) {
    const record = {
      _id: doc._id || db.generateId(),
      userId: doc.userId,
      previousLanguage: doc.previousLanguage,
      newLanguage: doc.newLanguage,
      verificationStatus: doc.verificationStatus,
      requiresOTP: doc.requiresOTP || false,
      ipAddress: doc.ipAddress || '',
      browser: doc.browser || '',
      device: doc.device || '',
      userAgent: doc.userAgent || '',
      timestamp: doc.timestamp ? new Date(doc.timestamp) : new Date(),
      createdAt: new Date(),
      updatedAt: new Date()
    };
    db.languageHistories.push(record);
    db.saveToDisk();
    return record;
  };

  LanguageHistory.find = function (query = {}) {
    const getItems = async () => {
      return db.languageHistories.filter((item) => {
        if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
        if (query.verificationStatus && item.verificationStatus !== query.verificationStatus) return false;
        return true;
      });
    };
    return makeChainableQuery(getItems);
  };

  LanguageHistory.deleteMany = async function (filter = {}) {
    if (!filter || Object.keys(filter).length === 0) {
      db.languageHistories = [];
      db.saveToDisk();
      return { acknowledged: true };
    }
    db.languageHistories = db.languageHistories.filter((h) => {
      if (filter.userId && h.userId.toString() === filter.userId.toString()) return false;
      return true;
    });
    db.saveToDisk();
    return { acknowledged: true };
  };

  // Override LoginActivity methods (Module 6)
  const LoginActivity = require('../models/LoginActivity');
  LoginActivity.create = async function (doc) {
    const record = {
      _id: doc._id || db.generateId(),
      userId: doc.userId !== undefined ? doc.userId : null,
      attemptId: doc.attemptId,
      identifierMasked: doc.identifierMasked || '',
      ipAddress: doc.ipAddress || '',
      browserName: doc.browserName || 'Unknown Browser',
      browserVersion: doc.browserVersion || '',
      browser: doc.browser || 'Unknown Browser',
      osName: doc.osName || 'Unknown OS',
      osVersion: doc.osVersion || '',
      os: doc.os || 'Unknown OS',
      deviceType: doc.deviceType || 'Desktop',
      deviceModel: doc.deviceModel || '',
      deviceFingerprint: doc.deviceFingerprint || '',
      userAgent: doc.userAgent || '',
      location: doc.location || { city: '', region: '', country: '', label: 'Unavailable' },
      loginStatus: doc.loginStatus,
      verificationStatus: doc.verificationStatus,
      failureReason: doc.failureReason || '',
      loginAt: doc.loginAt ? new Date(doc.loginAt) : new Date(),
      createdAt: new Date(),
      updatedAt: new Date()
    };
    db.attachLanguageOtpMethods(record);
    db.loginActivities.push(record);
    db.saveToDisk();
    return record;
  };

  LoginActivity.findOne = function (query = {}) {
    const exec = async () => {
      const found = db.loginActivities.filter((item) => {
        if (query._id && item._id.toString() !== query._id.toString()) return false;
        if (query.attemptId && item.attemptId !== query.attemptId) return false;
        if (query.userId && (!item.userId || item.userId.toString() !== query.userId.toString())) return false;
        if (query.loginStatus && item.loginStatus !== query.loginStatus) return false;
        return true;
      });
      return found.length ? found[found.length - 1] : null;
    };
    return {
      exec,
      sort: () => ({ exec, then: (resolve, reject) => exec().then(resolve, reject) }),
      then: (resolve, reject) => exec().then(resolve, reject)
    };
  };

  LoginActivity.findById = function (id) {
    const exec = async () => {
      if (!id) return null;
      return db.loginActivities.find((item) => item._id.toString() === id.toString()) || null;
    };
    return {
      exec,
      then: (resolve, reject) => exec().then(resolve, reject)
    };
  };

  LoginActivity.find = function (query = {}) {
    const getItems = async () => {
      return db.loginActivities.filter((item) => {
        if (query.userId && (!item.userId || item.userId.toString() !== query.userId.toString())) return false;
        if (query.attemptId && item.attemptId !== query.attemptId) return false;
        if (query.loginStatus && item.loginStatus !== query.loginStatus) return false;
        if (query.verificationStatus && item.verificationStatus !== query.verificationStatus) return false;
        return true;
      });
    };
    return makeChainableQuery(getItems);
  };

  LoginActivity.findByIdAndUpdate = async function (id, update) {
    const record = db.loginActivities.find((item) => item._id.toString() === id.toString());
    if (record) {
      Object.assign(record, update);
      record.updatedAt = new Date();
      db.saveToDisk();
    }
    return record;
  };

  LoginActivity.deleteMany = async function (filter = {}) {
    if (!filter || Object.keys(filter).length === 0) {
      db.loginActivities = [];
      db.saveToDisk();
      return { acknowledged: true };
    }
    db.loginActivities = db.loginActivities.filter((item) => {
      if (filter.userId && item.userId && item.userId.toString() === filter.userId.toString()) return false;
      return true;
    });
    db.saveToDisk();
    return { acknowledged: true };
  };

  // Override LoginOTP methods (Module 6)
  const LoginOTP = require('../models/LoginOTP');
  LoginOTP.create = async function (doc) {
    const record = {
      _id: doc._id || db.generateId(),
      userId: doc.userId,
      attemptId: doc.attemptId,
      loginActivityId: doc.loginActivityId || null,
      action: doc.action || 'CHROME_LOGIN_OTP',
      email: doc.email,
      deviceFingerprint: doc.deviceFingerprint,
      ipAddress: doc.ipAddress || '',
      otpHash: doc.otpHash,
      expiresAt: doc.expiresAt ? new Date(doc.expiresAt) : new Date(Date.now() + 10 * 60 * 1000),
      resendCooldownUntil: doc.resendCooldownUntil ? new Date(doc.resendCooldownUntil) : new Date(Date.now() + 60 * 1000),
      attemptCount: doc.attemptCount || 0,
      maxAttempts: doc.maxAttempts || 3,
      isUsed: doc.isUsed || false,
      isLocked: doc.isLocked || false,
      isVerified: doc.isVerified || false,
      verifiedAt: doc.verifiedAt ? new Date(doc.verifiedAt) : null,
      createdAt: doc.createdAt ? new Date(doc.createdAt) : new Date(),
      updatedAt: doc.updatedAt ? new Date(doc.updatedAt) : new Date()
    };
    db.attachLanguageOtpMethods(record);
    db.loginOtps.push(record);
    db.saveToDisk();
    return record;
  };

  LoginOTP.findOne = function (query = {}) {
    const exec = async () => {
      const found = db.loginOtps.filter((item) => {
        if (query._id && item._id.toString() !== query._id.toString()) return false;
        if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
        if (query.attemptId && item.attemptId !== query.attemptId) return false;
        if (query.action && item.action !== query.action) return false;
        if (query.isUsed !== undefined && item.isUsed !== query.isUsed) return false;
        if (query.isLocked !== undefined && item.isLocked !== query.isLocked) return false;
        if (query.isVerified !== undefined && item.isVerified !== query.isVerified) return false;
        if (query.resendCooldownUntil && query.resendCooldownUntil.$gt) {
          if (!item.resendCooldownUntil || new Date(item.resendCooldownUntil) <= query.resendCooldownUntil.$gt) return false;
        }
        return true;
      });
      return found.length ? found[found.length - 1] : null;
    };
    return {
      exec,
      sort: () => ({ exec, then: (resolve, reject) => exec().then(resolve, reject) }),
      then: (resolve, reject) => exec().then(resolve, reject)
    };
  };

  LoginOTP.findByIdAndUpdate = async function (id, update) {
    const record = db.loginOtps.find((item) => item._id.toString() === id.toString());
    if (record) {
      Object.assign(record, update);
      record.updatedAt = new Date();
      db.saveToDisk();
    }
    return record;
  };

  LoginOTP.updateMany = async function (filter = {}, update = {}) {
    let count = 0;
    for (const item of db.loginOtps) {
      let match = true;
      if (filter.userId && item.userId.toString() !== filter.userId.toString()) match = false;
      if (filter.attemptId && item.attemptId !== filter.attemptId) match = false;
      if (filter.isUsed !== undefined && item.isUsed !== filter.isUsed) match = false;
      if (match) {
        Object.assign(item, update);
        item.updatedAt = new Date();
        count++;
      }
    }
    db.saveToDisk();
    return { acknowledged: true, modifiedCount: count };
  };

  LoginOTP.deleteMany = async function (filter = {}) {
    if (!filter || Object.keys(filter).length === 0) {
      db.loginOtps = [];
      db.saveToDisk();
      return { acknowledged: true };
    }
    db.loginOtps = db.loginOtps.filter((o) => {
      if (filter.userId && o.userId.toString() === filter.userId.toString()) return false;
      return true;
    });
    db.saveToDisk();
    return { acknowledged: true };
  };

  // Override TrustedDevice methods (Module 6)
  const TrustedDevice = require('../models/TrustedDevice');
  TrustedDevice.create = async function (doc) {
    const record = {
      _id: doc._id || db.generateId(),
      userId: doc.userId,
      deviceFingerprint: doc.deviceFingerprint,
      deviceName: doc.deviceName || 'Unknown Device',
      deviceType: doc.deviceType || 'Desktop',
      browserName: doc.browserName || 'Unknown Browser',
      browserVersion: doc.browserVersion || '',
      osName: doc.osName || 'Unknown OS',
      osVersion: doc.osVersion || '',
      os: doc.os || 'Unknown OS',
      lastIpAddress: doc.lastIpAddress || '',
      lastLocation: doc.lastLocation || 'Unavailable',
      verificationMethod: doc.verificationMethod || 'STANDARD_AUTH',
      isTrusted: doc.isTrusted !== undefined ? doc.isTrusted : true,
      trustedAt: doc.trustedAt ? new Date(doc.trustedAt) : new Date(),
      lastUsedAt: doc.lastUsedAt ? new Date(doc.lastUsedAt) : new Date(),
      revokedAt: doc.revokedAt ? new Date(doc.revokedAt) : null,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    db.attachLanguageOtpMethods(record);
    db.trustedDevices.push(record);
    db.saveToDisk();
    return record;
  };

  TrustedDevice.findOne = function (query = {}) {
    const exec = async () => {
      const found = db.trustedDevices.filter((item) => {
        if (query._id && item._id.toString() !== query._id.toString()) return false;
        if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
        if (query.deviceFingerprint && item.deviceFingerprint !== query.deviceFingerprint) return false;
        if (query.isTrusted !== undefined && item.isTrusted !== query.isTrusted) return false;
        return true;
      });
      return found.length ? found[found.length - 1] : null;
    };
    return {
      exec,
      sort: () => ({ exec, then: (resolve, reject) => exec().then(resolve, reject) }),
      then: (resolve, reject) => exec().then(resolve, reject)
    };
  };

  TrustedDevice.findById = function (id) {
    const exec = async () => {
      if (!id) return null;
      return db.trustedDevices.find((item) => item._id.toString() === id.toString()) || null;
    };
    return {
      exec,
      then: (resolve, reject) => exec().then(resolve, reject)
    };
  };

  TrustedDevice.find = function (query = {}) {
    const getItems = async () => {
      return db.trustedDevices.filter((item) => {
        if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
        if (query.isTrusted !== undefined && item.isTrusted !== query.isTrusted) return false;
        return true;
      });
    };
    return makeChainableQuery(getItems);
  };

  TrustedDevice.findByIdAndUpdate = async function (id, update) {
    const record = db.trustedDevices.find((item) => item._id.toString() === id.toString());
    if (record) {
      Object.assign(record, update);
      record.updatedAt = new Date();
      db.saveToDisk();
    }
    return record;
  };

  TrustedDevice.deleteMany = async function (filter = {}) {
    if (!filter || Object.keys(filter).length === 0) {
      db.trustedDevices = [];
      db.saveToDisk();
      return { acknowledged: true };
    }
    db.trustedDevices = db.trustedDevices.filter((d) => {
      if (filter.userId && d.userId.toString() === filter.userId.toString()) return false;
      return true;
    });
    db.saveToDisk();
    return { acknowledged: true };
  };

  // Override UserSession methods (Module 6)
  const UserSession = require('../models/UserSession');
  UserSession.create = async function (doc) {
    const record = {
      _id: doc._id || db.generateId(),
      userId: doc.userId,
      trustedDeviceId: doc.trustedDeviceId || null,
      deviceFingerprint: doc.deviceFingerprint || '',
      deviceName: doc.deviceName || 'Unknown Device',
      deviceType: doc.deviceType || 'Desktop',
      browserName: doc.browserName || 'Unknown Browser',
      browserVersion: doc.browserVersion || '',
      os: doc.os || 'Unknown OS',
      ipAddress: doc.ipAddress || '',
      location: doc.location || 'Unavailable',
      loginMethod: doc.loginMethod || 'STANDARD',
      isActive: doc.isActive !== undefined ? doc.isActive : true,
      revokedAt: doc.revokedAt ? new Date(doc.revokedAt) : null,
      revokedReason: doc.revokedReason || '',
      lastActiveAt: doc.lastActiveAt ? new Date(doc.lastActiveAt) : new Date(),
      expiresAt: doc.expiresAt ? new Date(doc.expiresAt) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      createdAt: new Date(),
      updatedAt: new Date()
    };
    db.attachLanguageOtpMethods(record);
    db.userSessions.push(record);
    db.saveToDisk();
    return record;
  };

  UserSession.findById = function (id) {
    const exec = async () => {
      if (!id) return null;
      return db.userSessions.find((item) => item._id.toString() === id.toString()) || null;
    };
    return {
      exec,
      then: (resolve, reject) => exec().then(resolve, reject)
    };
  };

  UserSession.find = function (query = {}) {
    const getItems = async () => {
      return db.userSessions.filter((item) => {
        if (query.userId && item.userId.toString() !== query.userId.toString()) return false;
        if (query.isActive !== undefined && item.isActive !== query.isActive) return false;
        return true;
      });
    };
    return makeChainableQuery(getItems);
  };

  UserSession.findByIdAndUpdate = async function (id, update) {
    const record = db.userSessions.find((item) => item._id.toString() === id.toString());
    if (record) {
      Object.assign(record, update);
      record.updatedAt = new Date();
      db.saveToDisk();
    }
    return record;
  };

  UserSession.updateMany = async function (filter = {}, update = {}) {
    let count = 0;
    for (const item of db.userSessions) {
      let match = true;
      if (filter.userId && item.userId.toString() !== filter.userId.toString()) match = false;
      if (filter.isActive !== undefined && item.isActive !== filter.isActive) match = false;
      if (filter.$or && Array.isArray(filter.$or)) {
        const orMatch = filter.$or.some((cond) => {
          if (cond.trustedDeviceId && item.trustedDeviceId && item.trustedDeviceId.toString() === cond.trustedDeviceId.toString()) return true;
          if (cond.deviceFingerprint && item.deviceFingerprint === cond.deviceFingerprint) return true;
          return false;
        });
        if (!orMatch) match = false;
      }
      if (match) {
        Object.assign(item, update);
        item.updatedAt = new Date();
        count++;
      }
    }
    db.saveToDisk();
    return { acknowledged: true, modifiedCount: count };
  };

  UserSession.deleteMany = async function (filter = {}) {
    if (!filter || Object.keys(filter).length === 0) {
      db.userSessions = [];
      db.saveToDisk();
      return { acknowledged: true };
    }
    db.userSessions = db.userSessions.filter((s) => {
      if (filter.userId && s.userId.toString() === filter.userId.toString()) return false;
      return true;
    });
    db.saveToDisk();
    return { acknowledged: true };
  };

  // Override WebhookEvent methods (Payments Webhook Idempotency Ledger)
  const WebhookEvent = require('../models/WebhookEvent');
  WebhookEvent.create = async function (doc) {
    const existing = db.webhookEvents.find((w) => w.eventId === doc.eventId);
    if (existing) {
      const err = new Error('Duplicate webhook eventId');
      err.code = 11000;
      throw err;
    }
    const record = {
      _id: doc._id || db.generateId(),
      provider: doc.provider || 'razorpay',
      eventId: doc.eventId,
      eventType: doc.eventType,
      orderId: doc.orderId || null,
      paymentId: doc.paymentId || null,
      status: doc.status || 'PROCESSED',
      payloadSummary: doc.payloadSummary || {},
      processedAt: doc.processedAt ? new Date(doc.processedAt) : new Date(),
      createdAt: new Date(),
      updatedAt: new Date()
    };
    db.webhookEvents.push(record);
    db.saveToDisk();
    return record;
  };

  WebhookEvent.findOne = function (query = {}) {
    const exec = async () => {
      return db.webhookEvents.find((item) => {
        if (query.eventId && item.eventId !== query.eventId) return false;
        if (query.provider && item.provider !== query.provider) return false;
        return true;
      }) || null;
    };
    return { exec, then: (resolve, reject) => exec().then(resolve, reject) };
  };

  WebhookEvent.deleteMany = async function () {
    db.webhookEvents = [];
    db.saveToDisk();
    return { acknowledged: true };
  };
}

module.exports = {
  db,
  setupMockMongoose
};
