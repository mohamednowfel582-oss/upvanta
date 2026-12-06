/**
 * VYLO Payments: Razorpay Webhook Event Ledger Model
 * Persists processed webhook event IDs to guarantee idempotency and prevent replay.
 */

const mongoose = require('mongoose');

const webhookEventSchema = new mongoose.Schema(
  {
    provider: {
      type: String,
      enum: ['razorpay'],
      default: 'razorpay',
      required: true
    },
    eventId: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    eventType: {
      type: String,
      required: true,
      index: true
    },
    orderId: {
      type: String,
      default: null,
      index: true
    },
    paymentId: {
      type: String,
      default: null,
      index: true
    },
    status: {
      type: String,
      enum: ['PROCESSED', 'IGNORED'],
      default: 'PROCESSED'
    },
    payloadSummary: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    processedAt: {
      type: Date,
      default: Date.now
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model('WebhookEvent', webhookEventSchema);
