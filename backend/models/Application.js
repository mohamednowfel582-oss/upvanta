/**
 * VYLO Module 3: Application Model
 * Represents creator, partner, or grant applications submitted under a user's monthly subscription quota.
 */

const mongoose = require('mongoose');

const applicationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true
    },
    subscriptionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subscription'
    },
    planAtSubmission: {
      type: String,
      enum: ['FREE', 'BRONZE', 'SILVER', 'GOLD'],
      required: true
    },
    title: {
      type: String,
      required: [true, 'Application title is required'],
      trim: true,
      maxlength: 120
    },
    type: {
      type: String,
      enum: ['CREATOR_VERIFICATION', 'PARTNER_PROGRAM', 'EVENT_GRANT', 'JOB_APPLICATION', 'GENERAL'],
      default: 'GENERAL'
    },
    content: {
      type: String,
      trim: true,
      default: ''
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    status: {
      type: String,
      enum: ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED'],
      default: 'SUBMITTED',
      index: true
    },
    calendarMonth: {
      type: String, // "YYYY-MM" in IST
      required: true,
      index: true
    },
    submittedAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model('Application', applicationSchema);
