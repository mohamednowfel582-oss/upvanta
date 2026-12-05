/**
 * VYLO Module 3: Subscription & Payment Routes
 * Endpoints for plans, quotas, applications, Razorpay payments, and invoices.
 */

const express = require('express');
const router = express.Router();

const { protect } = require('../middleware/authMiddleware');
const { enforcePaymentWindow } = require('../middleware/paymentWindowMiddleware');
const { enforceApplicationQuota } = require('../middleware/quotaMiddleware');

const subscriptionController = require('../controllers/subscriptionController');
const paymentController = require('../controllers/paymentController');

// 1. Subscription & Plan Endpoints
router.get('/plans', subscriptionController.getPlans);
router.get('/my', protect, subscriptionController.getCurrentSubscription);
router.get('/quota', protect, subscriptionController.getQuotaStatus);
router.get('/history', protect, subscriptionController.getSubscriptionHistory);
router.get('/payment-window', subscriptionController.getPaymentWindowStatus);
router.post('/cancel', protect, subscriptionController.cancelSubscription);
router.post('/downgrade', protect, subscriptionController.downgradeSubscription);
router.patch('/auto-renew', protect, subscriptionController.toggleAutoRenew);

// 2. Application Submission (Quota Protected)
router.get('/applications', protect, subscriptionController.getMyApplications);
router.post('/applications', protect, enforceApplicationQuota, subscriptionController.submitApplication);

// 3. Payment Gateway Endpoints (Razorpay Test Mode, Time Window Protected)
router.post('/payments/create-order', protect, enforcePaymentWindow, paymentController.createPaymentOrder);
router.post('/payments/verify', protect, enforcePaymentWindow, paymentController.verifyPayment);
router.post('/payments/fail', protect, paymentController.handlePaymentFailure);
router.post('/payments/failure', protect, paymentController.handlePaymentFailure);
router.get('/payments/invoice/:invoiceId', protect, paymentController.getInvoice);
router.get('/payments/invoice/:invoiceId/download', protect, paymentController.downloadInvoicePDF);

module.exports = router;
