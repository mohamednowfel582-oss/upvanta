/**
 * VYLO Module 3: Invoice Generation & Delivery Service
 * Creates audit-ready invoices and dispatches them to the user's registered email.
 */

const crypto = require('crypto');
const { getISTDateTime } = require('../utils/timeWindow');
const { sendInvoiceEmail } = require('./deliveryService');

/**
 * Generate and dispatch invoice for a verified payment
 * @param {object} payment - The verified Payment document
 * @param {object} user - The User document
 * @param {object} plan - SubscriptionPlan configuration object
 * @returns {Promise<object>} The generated invoice details
 */
async function generateAndSendInvoice(payment, user, plan) {
  if (!payment) {
    throw new Error('Payment record is required to generate an invoice');
  }
  if (!user) {
    throw new Error('User record is required to generate an invoice');
  }

  // Prevent duplicate invoices for the same payment
  if (payment.invoiceGenerated && payment.invoiceDetails) {
    return {
      alreadyGenerated: true,
      invoice: payment.invoiceDetails
    };
  }

  const ist = getISTDateTime(new Date());
  const yearMonth = `${ist.year}${String(ist.month).padStart(2, '0')}`;
  const randomSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const invoiceId = `INV-${yearMonth}-${randomSuffix}`;

  const now = new Date();
  const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const invoice = {
    invoiceId,
    invoiceDate: now,
    invoiceDateIST: `${String(ist.day).padStart(2, '0')}/${String(ist.month).padStart(2, '0')}/${ist.year} ${String(ist.hour).padStart(2, '0')}:${String(ist.minute).padStart(2, '0')} IST`,
    user: {
      id: user._id,
      name: user.name || 'Valued User',
      email: user.email,
      mobile: user.mobile || null
    },
    plan: {
      id: plan.id,
      name: plan.name,
      monthlyLimit: plan.isUnlimited ? 'Unlimited' : plan.monthlyLimit
    },
    amount: payment.amount,
    currency: payment.currency || 'INR',
    paymentDetails: {
      orderId: payment.orderId,
      paymentId: payment.paymentId,
      method: payment.method || 'razorpay_test',
      status: 'PAID'
    },
    billingPeriod: {
      start: now,
      end: nextMonth
    },
    notes: 'Thank you for subscribing to VYLO. Your monthly application limit is active.'
  };

  // Dispatch invoice to user's registered email
  if (user.email) {
    await sendInvoiceEmail({
      destination: user.email,
      invoice
    });
  }

  return {
    alreadyGenerated: false,
    invoice
  };
}

module.exports = {
  generateAndSendInvoice
};
