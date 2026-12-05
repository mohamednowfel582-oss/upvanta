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
    issuedAt: now,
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
    notes: 'Thank you for subscribing to UPVANTA. Your monthly application limit is active.'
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

/**
 * Build a minimal, standards-compliant PDF document buffer for an invoice
 */
function buildInvoicePDFBuffer(invoice) {
  const esc = (str) =>
    String(str || '')
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)');

  const fmtDate = (d) => (d ? new Date(d).toISOString().split('T')[0] : 'N/A');
  const limitText =
    invoice.plan?.monthlyLimit === 'Unlimited' || !invoice.plan?.monthlyLimit
      ? 'Unlimited applications/month'
      : `${invoice.plan.monthlyLimit} applications/month`;

  const lines = [
    { text: 'UPVANTA — OFFICIAL SUBSCRIPTION INVOICE', size: 16, bold: true, y: 745 },
    { text: 'Learn. Intern. Work. Grow.', size: 10, bold: false, y: 726 },
    { text: `Invoice ID: ${invoice.invoiceId || 'N/A'}`, size: 11, bold: true, y: 690 },
    { text: `Issued Date (IST): ${invoice.invoiceDateIST || fmtDate(invoice.invoiceDate)}`, size: 10, bold: false, y: 672 },
    { text: `Status: PAID IN FULL (${invoice.currency || 'INR'} ${Number(invoice.amount || 0).toFixed(2)})`, size: 10, bold: true, y: 654 },
    { text: 'Billed To:', size: 11, bold: true, y: 618 },
    { text: `  Name: ${invoice.user?.name || 'Valued Member'}`, size: 10, bold: false, y: 600 },
    { text: `  Email: ${invoice.user?.email || 'N/A'}`, size: 10, bold: false, y: 584 },
    { text: `  Mobile: ${invoice.user?.mobile || 'N/A'}`, size: 10, bold: false, y: 568 },
    { text: 'Subscription & Transaction Details:', size: 11, bold: true, y: 532 },
    { text: `  Plan: ${invoice.plan?.name || invoice.plan?.id || 'Plan'} Tier Membership`, size: 10, bold: false, y: 514 },
    { text: `  Monthly Quota: ${limitText}`, size: 10, bold: false, y: 498 },
    { text: `  Validity Period: ${fmtDate(invoice.billingPeriod?.start)} to ${fmtDate(invoice.billingPeriod?.end)}`, size: 10, bold: false, y: 482 },
    { text: `  Order ID: ${invoice.paymentDetails?.orderId || 'N/A'}`, size: 10, bold: false, y: 466 },
    { text: `  Transaction ID: ${invoice.paymentDetails?.paymentId || 'N/A'}`, size: 10, bold: false, y: 450 },
    { text: `  Payment Method: ${invoice.paymentDetails?.method || 'razorpay_test'}`, size: 10, bold: false, y: 434 },
    { text: `Total Paid: Rs. ${Number(invoice.amount || 0).toFixed(2)} INR`, size: 12, bold: true, y: 396 },
    { text: 'Notes:', size: 10, bold: true, y: 360 },
    { text: `  ${invoice.notes || 'Thank you for subscribing to UPVANTA.'}`, size: 9, bold: false, y: 344 }
  ];

  const streamOps = ['BT'];
  for (const item of lines) {
    streamOps.push(`${item.bold ? '/F2' : '/F1'} ${item.size} Tf`);
    streamOps.push(`1 0 0 1 54 ${item.y} Tm`);
    streamOps.push(`(${esc(item.text)}) Tj`);
  }
  streamOps.push('ET');
  const streamContent = streamOps.join('\n');

  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >> endobj',
    `4 0 obj << /Length ${Buffer.byteLength(streamContent, 'utf8')} >> stream\n${streamContent}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    '6 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj'
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj + '\n';
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

module.exports = {
  generateAndSendInvoice,
  buildInvoicePDFBuffer
};
