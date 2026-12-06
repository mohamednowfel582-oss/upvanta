/**
 * VYLO Module 4: Resume Payment Model
 * Tracks ₹50 Razorpay test payments for premium ATS-friendly resume generation and download.
 * Enforces server-side signature verification, idempotency, and audit trails.
 */

const mongoose = require('mongoose');

const resumePaymentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true
    },
    resumeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resume',
      required: [true, 'Resume ID is required'],
      index: true
    },
    resumeVersion: {
      type: Number,
      required: true,
      default: 1
    },
    amount: {
      type: Number,
      required: true,
      default: 50
    },
    amountInPaise: {
      type: Number,
      required: true,
      default: 5000
    },
    currency: {
      type: String,
      default: 'INR'
    },
    orderId: {
      type: String,
      required: [true, 'Order ID is required'],
      unique: true,
      index: true
    },
    paymentId: {
      type: String,
      default: null,
      index: true
    },
    signature: {
      type: String,
      default: null
    },
    status: {
      type: String,
      enum: ['PENDING', 'SUCCESS', 'FAILED', 'CANCELLED', 'REFUNDED'],
      default: 'PENDING',
      index: true
    },
    failureReason: {
      type: String,
      default: null
    },
    refundId: {
      type: String,
      default: null
    },
    refundedAt: {
      type: Date,
      default: null
    },
    invoiceNumber: {
      type: String,
      default: null,
      index: true
    },
    otpVerificationToken: {
      type: String,
      default: null
    },
    paymentTime: {
      type: Date,
      default: null
    },
    pdfGenerated: {
      type: Boolean,
      default: false
    },
    pdfDownloadCount: {
      type: Number,
      default: 0
    },
    downloadHistory: [
      {
        downloadedAt: { type: Date, default: Date.now },
        ip: { type: String, default: '' },
        userAgent: { type: String, default: '' },
        version: { type: Number, default: 1 }
      }
    ]
  },
  {
    timestamps: true
  }
);

resumePaymentSchema.index({ userId: 1, resumeId: 1, resumeVersion: 1, status: 1 });
resumePaymentSchema.index({ userId: 1, resumeId: 1, status: 1 });

module.exports = mongoose.model('ResumePayment', resumePaymentSchema);
