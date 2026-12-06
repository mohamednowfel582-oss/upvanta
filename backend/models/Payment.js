/**
 * VYLO Module 3: Payment Model
 * Records Razorpay transactions, signature verification audit, and invoice details.
 */

const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required for payment record'],
      index: true
    },
    plan: {
      type: String,
      enum: ['FREE', 'BRONZE', 'SILVER', 'GOLD'],
      required: true
    },
    amount: {
      type: Number, // in INR rupees (e.g. 100, 300, 1000)
      required: true
    },
    amountInPaise: {
      type: Number, // in paise (e.g. 10000, 30000, 100000)
      required: true
    },
    currency: {
      type: String,
      default: 'INR',
      required: true
    },
    orderId: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    paymentId: {
      type: String,
      sparse: true,
      index: true
    },
    signature: {
      type: String
    },
    status: {
      type: String,
      enum: ['PENDING', 'SUCCESS', 'FAILED', 'CANCELLED', 'REFUNDED'],
      default: 'PENDING',
      index: true
    },
    method: {
      type: String,
      default: 'razorpay_test'
    },
    failureReason: {
      type: String
    },
    refundId: {
      type: String,
      default: null
    },
    refundedAt: {
      type: Date,
      default: null
    },
    invoiceId: {
      type: String,
      sparse: true,
      unique: true
    },
    invoiceGenerated: {
      type: Boolean,
      default: false
    },
    invoiceDetails: {
      type: mongoose.Schema.Types.Mixed
    },
    paymentTime: {
      type: Date
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model('Payment', paymentSchema);
