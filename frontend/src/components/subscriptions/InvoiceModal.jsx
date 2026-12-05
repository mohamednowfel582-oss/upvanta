import React from 'react';
import { X, Printer, CheckCircle, ShieldCheck, FileText, Download } from 'lucide-react';
import { subscriptionAPI } from '../../services/api';

export const InvoiceModal = ({ invoice, onClose }) => {
  if (!invoice) return null;

  const handlePrint = () => {
    window.print();
  };

  const issuedDateRaw = invoice.issuedAt || invoice.invoiceDate || invoice.paidAt;
  const formattedDate = invoice.invoiceDateIST
    ? invoice.invoiceDateIST
    : issuedDateRaw
    ? new Date(issuedDateRaw).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'medium',
        timeStyle: 'short'
      })
    : 'N/A';

  const handleDownloadPdf = async () => {
    try {
      await subscriptionAPI.downloadInvoicePDF(invoice.invoiceId);
    } catch (err) {
      window.print();
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className="invoice-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Actions Header */}
        <div className="invoice-modal-actions no-print">
          <div className="invoice-header-title">
            <FileText size={18} color="var(--brand-red)" />
            <span>Tax Invoice / Payment Receipt</span>
          </div>
          <div className="invoice-action-btns">
            <button
              onClick={handleDownloadPdf}
              className="btn-outline btn-sm"
              title="Download official PDF invoice"
            >
              <Download size={15} />
              <span>Download PDF</span>
            </button>
            <button
              onClick={handlePrint}
              className="btn-outline btn-sm"
              title="Print invoice"
            >
              <Printer size={15} />
              <span>Print</span>
            </button>
            <button
              onClick={onClose}
              className="btn-icon"
              aria-label="Close invoice"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Printable Invoice Container */}
        <div className="invoice-printable-sheet" id="invoice-sheet">
          {/* Top Brand Banner */}
          <div className="invoice-sheet-header">
            <div>
              <div className="invoice-brand">
                <span className="brand-logo-box">U</span>
                <span className="brand-name">UPVANTA<span>.</span></span>
              </div>
              <p className="invoice-brand-sub">Career Discovery, Resume & Subscriptions</p>
            </div>
            <div className="invoice-status-badge">
              <CheckCircle size={16} color="#2ba640" />
              <span>PAID IN FULL</span>
            </div>
          </div>

          <div className="invoice-divider" />

          {/* Invoice Meta Grid */}
          <div className="invoice-meta-grid">
            <div className="invoice-meta-col">
              <span className="invoice-meta-label">Billed To</span>
              <p className="invoice-customer-name">{invoice.user?.name || 'Valued Creator'}</p>
              <p className="invoice-customer-email">{invoice.user?.email}</p>
              <p className="invoice-customer-phone">{invoice.user?.mobile || 'Mobile: N/A'}</p>
            </div>

            <div className="invoice-meta-col text-right">
              <div className="invoice-id-badge">
                <span className="invoice-meta-label">Invoice Number</span>
                <p className="invoice-id-number">{invoice.invoiceId}</p>
              </div>
              <div style={{ marginTop: '8px' }}>
                <span className="invoice-meta-label">Payment Date (IST)</span>
                <p className="invoice-date-value">{formattedDate}</p>
              </div>
            </div>
          </div>

          {/* Line Items Table */}
          <table className="invoice-table">
            <thead>
              <tr>
                <th>Description</th>
                <th className="text-center">Monthly Quota</th>
                <th className="text-center">Billing Cycle</th>
                <th className="text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <strong>{invoice.plan?.name || 'Subscription'} Tier Membership</strong>
                  <div className="invoice-item-sub">
                    UPVANTA Career & Applications Monthly Subscription
                  </div>
                </td>
                <td className="text-center">
                  {invoice.plan?.isUnlimited || invoice.plan?.monthlyLimit === Infinity || !invoice.plan?.monthlyLimit
                    ? 'Unlimited'
                    : `${invoice.plan.monthlyLimit} applications/mo`}
                </td>
                <td className="text-center">30 Days</td>
                <td className="text-right font-bold">
                  ₹{Number(invoice.amount).toFixed(2)}
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <td colSpan="3" className="text-right font-medium">Subtotal</td>
                <td className="text-right">₹{Number(invoice.amount).toFixed(2)}</td>
              </tr>
              <tr>
                <td colSpan="3" className="text-right font-medium">Applicable Taxes (Inclusive)</td>
                <td className="text-right">₹0.00</td>
              </tr>
              <tr className="invoice-total-row">
                <td colSpan="3" className="text-right font-bold">Total Paid (INR)</td>
                <td className="text-right font-bold total-price">
                  ₹{Number(invoice.amount).toFixed(2)}
                </td>
              </tr>
            </tfoot>
          </table>

          {/* Transaction Audit Box */}
          <div className="invoice-audit-box">
            <div className="invoice-audit-header">
              <ShieldCheck size={16} color="#4ade80" />
              <span>Razorpay Test Mode Payment Details</span>
            </div>
            <div className="invoice-audit-grid">
              <div>
                <span className="invoice-meta-label">Razorpay Order ID</span>
                <p className="invoice-mono">{invoice.paymentDetails?.orderId || 'N/A'}</p>
              </div>
              <div>
                <span className="invoice-meta-label">Razorpay Payment ID</span>
                <p className="invoice-mono">{invoice.paymentDetails?.paymentId || 'N/A'}</p>
              </div>
              <div>
                <span className="invoice-meta-label">Payment Gateway Status</span>
                <p className="invoice-mono status-success">{invoice.paymentDetails?.status || 'PAID'}</p>
              </div>
              <div>
                <span className="invoice-meta-label">Timezone Enforced</span>
                <p className="invoice-mono">Asia/Kolkata (IST)</p>
              </div>
            </div>
          </div>

          {/* Disclaimer / Environment Notice */}
          <div className="invoice-notice">
            <p>
              <strong>Notice:</strong> This receipt was generated in <strong>Razorpay TEST MODE</strong> for evaluation.
              In development environments, invoice confirmation emails are routed to the test delivery store.
            </p>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="invoice-modal-footer no-print">
          <button onClick={onClose} className="btn-primary">
            Close Invoice
          </button>
        </div>
      </div>
    </div>
  );
};

export default InvoiceModal;
