/**
 * VYLO Module 3: Subscription Model
 * Tracks user tier, active billing period, and monthly application quota.
 */

const mongoose = require('mongoose');

const subscriptionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required for a subscription'],
      unique: true,
      index: true
    },
    plan: {
      type: String,
      enum: ['FREE', 'BRONZE', 'SILVER', 'GOLD'],
      default: 'FREE',
      required: true
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'EXPIRED', 'CANCELLED', 'UPGRADED'],
      default: 'ACTIVE',
      required: true
    },
    currentPeriodStart: {
      type: Date,
      default: Date.now,
      required: true
    },
    currentPeriodEnd: {
      type: Date,
      required: true
    },
    monthlyApplicationsUsed: {
      type: Number,
      default: 0,
      min: 0
    },
    lastQuotaResetMonth: {
      type: String, // format "YYYY-MM" in IST
      required: true
    },
    autoRenew: {
      type: Boolean,
      default: false
    },
    lastPaymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment'
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model('Subscription', subscriptionSchema);
