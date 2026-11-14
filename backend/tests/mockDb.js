const bcrypt = require('bcryptjs');

class MockDatabase {
  constructor() {
    this.users = [];
    this.otps = [];
    this.histories = [];
    this.idCounter = 1;
  }

  generateId() {
    return '507f1f77bcf86cd79943901' + this.idCounter++;
  }

  reset() {
    this.users = [];
    this.otps = [];
    this.histories = [];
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
}

module.exports = {
  db,
  setupMockMongoose
};
