const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [50, 'Name cannot exceed 50 characters']
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,})+$/, 'Please provide a valid email']
    },
    mobile: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      match: [/^\+?[1-9]\d{7,14}$/, 'Please provide a valid E.164 mobile number']
    },
    password: {
      type: String,
      required: [
        function () {
          return !this.googleId && (!this.authProvider || this.authProvider === 'local');
        },
        'Password is required'
      ],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false
    },
    googleId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true
    },
    authProvider: {
      type: String,
      enum: ['local', 'google', 'both'],
      default: 'local'
    },
    emailVerified: {
      type: Boolean,
      default: false
    },
    avatar: {
      type: String,
      default: 'https://cdn-icons-png.flaticon.com/512/149/149071.png'
    },
    channelName: {
      type: String,
      trim: true
    },
    subscribers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    subscribedChannels: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    // Module 1 Public Space additions
    savedPosts: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Post'
      }
    ],
    bio: {
      type: String,
      maxlength: [250, 'Bio cannot exceed 250 characters'],
      default: ''
    },
    // Module 2 requirement: Force password change after temporary password login
    mustChangePassword: {
      type: Boolean,
      default: false
    },
    // Module 2 requirement: 24-hour rate limit tracking
    lastPasswordResetRequestAt: {
      type: Date
    },
    // Module 5 requirement: Multi-language preference persisted across sessions/devices
    preferredLanguage: {
      type: String,
      enum: ['en', 'es', 'hi', 'pt', 'zh', 'fr'],
      default: 'en'
    },
    // Module 6 requirement: Server-side cutoff timestamp when logging out of all devices
    tokensValidAfter: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
);

// Hash password before saving
userSchema.pre('save', async function (next) {
  if (!this.password || !this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Compare password helper
userSchema.methods.comparePassword = async function (enteredPassword) {
  if (!this.password || !enteredPassword) return false;
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
