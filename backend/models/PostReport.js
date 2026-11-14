const mongoose = require('mongoose');

const postReportSchema = new mongoose.Schema(
  {
    postId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post',
      required: [true, 'Reported post ID is required'],
      index: true
    },
    reporterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reporter user ID is required'],
      index: true
    },
    reason: {
      type: String,
      enum: ['SPAM', 'HARASSMENT', 'HATE_SPEECH', 'INAPPROPRIATE_MEDIA', 'MISINFORMATION', 'OTHER'],
      required: [true, 'Report reason is required']
    },
    description: {
      type: String,
      maxlength: [500, 'Description cannot exceed 500 characters'],
      trim: true
    },
    status: {
      type: String,
      enum: ['PENDING', 'REVIEWED', 'DISMISSED', 'CONTENT_REMOVED'],
      default: 'PENDING',
      index: true
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    reviewedAt: {
      type: Date
    }
  },
  {
    timestamps: true
  }
);

// Prevent duplicate reports from the same user for the same post
postReportSchema.index({ postId: 1, reporterId: 1 }, { unique: true });
postReportSchema.index({ status: 1, createdAt: -1 });

// Helper: Process new report, update reports count, and trigger moderation flag if threshold reached
postReportSchema.statics.processReport = async function ({ postId, reporterId, reason, description }) {
  const Post = mongoose.model('Post');

  // Check if user already reported this post
  const existing = await this.findOne({ postId, reporterId });
  if (existing) {
    const error = new Error('You have already submitted a report for this post.');
    error.statusCode = 409;
    throw error;
  }

  // Create report
  const report = await this.create({
    postId,
    reporterId,
    reason,
    description
  });

  // Count distinct reports
  const totalReports = await this.countDocuments({ postId });

  // Update Post reports count and check threshold (>= 5 triggers FLAGGED)
  const updateData = { reportsCount: totalReports };
  if (totalReports >= 5) {
    updateData.status = 'FLAGGED';
  }

  await Post.findByIdAndUpdate(postId, updateData);

  return { report, totalReports, isFlagged: totalReports >= 5 };
};

module.exports = mongoose.model('PostReport', postReportSchema);
