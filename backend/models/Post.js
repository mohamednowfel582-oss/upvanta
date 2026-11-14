const mongoose = require('mongoose');

const postSchema = new mongoose.Schema(
  {
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Post author is required'],
      index: true
    },
    content: {
      type: String,
      required: [true, 'Post content cannot be empty'],
      trim: true,
      maxlength: [2000, 'Post content cannot exceed 2000 characters']
    },
    mediaType: {
      type: String,
      enum: ['NONE', 'IMAGE', 'VIDEO'],
      default: 'NONE',
      index: true
    },
    mediaUrls: [
      {
        type: String,
        trim: true
      }
    ],
    // Optional integration with existing VYLO video library
    linkedVideoId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Video'
    },
    // For reposts / quotes / shares
    originalPostId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post'
    },
    hashtags: [
      {
        type: String,
        lowercase: true,
        trim: true
      }
    ],
    mentions: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    likes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    likesCount: {
      type: Number,
      default: 0,
      min: 0
    },
    commentsCount: {
      type: Number,
      default: 0,
      min: 0
    },
    sharesCount: {
      type: Number,
      default: 0,
      min: 0
    },
    savesCount: {
      type: Number,
      default: 0,
      min: 0
    },
    viewsCount: {
      type: Number,
      default: 0,
      min: 0
    },
    reportsCount: {
      type: Number,
      default: 0,
      min: 0
    },
    privacy: {
      type: String,
      enum: ['PUBLIC', 'FRIENDS_ONLY', 'PRIVATE'],
      default: 'PUBLIC',
      index: true
    },
    // Requirement: Friend count at post creation
    friendCountAtCreation: {
      type: Number,
      default: 0,
      min: 0
    },
    isEdited: {
      type: Boolean,
      default: false
    },
    editedAt: {
      type: Date
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'FLAGGED', 'REMOVED'],
      default: 'ACTIVE',
      index: true
    },
    // Database-backed idempotency / duplicate prevention key
    idempotencyKey: {
      type: String,
      index: true,
      sparse: true
    }
  },
  {
    timestamps: true
  }
);

// Performance & feed discovery compound indexes
postSchema.index({ createdAt: -1, status: 1 });
postSchema.index({ author: 1, createdAt: -1 });
postSchema.index({ hashtags: 1, createdAt: -1 });
postSchema.index({ privacy: 1, createdAt: -1 });
postSchema.index({ author: 1, idempotencyKey: 1 });

module.exports = mongoose.model('Post', postSchema);
