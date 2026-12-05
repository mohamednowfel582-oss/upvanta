import React, { useState } from 'react';
import {
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Receipt,
  RefreshCw,
  Eye,
  Download,
  ShieldCheck,
  Inbox
} from 'lucide-react';
import { subscriptionAPI } from '../../services/api';

export const PaymentHistory = ({
  history = [],
  loading = false,
  onRefresh,
  onViewInvoice
}) => {
  const [fetchingInvoiceId, setFetchingInvoiceId] = useState(null);

  const handleInvoiceClick = async (invoiceId) => {
    if (!invoiceId) return;

    try {
      setFetchingInvoiceId(invoiceId);
      const res = await subscriptionAPI.getInvoice(invoiceId);
      if (res && res.success && res.invoice) {
        onViewInvoice(res.invoice);
      } else {
        throw new Error(res.message || 'Invoice details not found.');
      }
    } catch (err) {
      console.error('Invoice retrieval error:', err);
      alert(`Could not load invoice: ${err.message}`);
    } finally {
      setFetchingInvoiceId(null);
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'SUCCESS':
        return (
          <span className="pay-status-badge status-success">
            <CheckCircle2 size={13} />
            <span>Success</span>
          </span>
        );
      case 'FAILED':
        return (
          <span className="pay-status-badge status-failed">
            <XCircle size={13} />
            <span>Failed</span>
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="pay-status-badge status-cancelled">
            <AlertTriangle size={13} />
            <span>Cancelled</span>
          </span>
        );
      case 'PENDING':
      default:
        return (
          <span className="pay-status-badge status-pending">
            <Clock size={13} />
            <span>Pending</span>
          </span>
        );
    }
  };

  return (
    <div className="payment-history-container">
      {/* Header */}
      <div className="history-header">
        <div>
          <h3 className="history-title">Billing & Payment History</h3>
          <p className="history-sub">
            Review all subscription tier upgrades, transaction statuses, and GST tax invoices.
          </p>
        </div>
        <button
          onClick={onRefresh}
          disabled={loading}
          className="btn-outline btn-sm"
          title="Refresh payment records"
        >
          <RefreshCw size={14} className={loading ? 'spinning' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Environment Advisory Banner */}
      <div className="history-notice-box">
        <ShieldCheck size={16} color="#4ade80" />
        <span>
          <strong>Razorpay Test Mode Archive:</strong> All transactions are simulated for testing. In development mode,
          invoices are stored persistently and dispatched to the platform development inbox.
        </span>
      </div>

      {/* Content */}
      {loading ? (
        <div className="history-loading-state">
          <RefreshCw size={24} className="spinning" color="var(--brand-red)" />
          <p>Loading billing history...</p>
        </div>
      ) : history.length === 0 ? (
        <div className="history-empty-state">
          <div className="empty-icon-box">
            <Receipt size={36} color="var(--text-muted)" />
          </div>
          <h4>No Transactions Yet</h4>
          <p>You haven't initiated any paid subscription upgrades.</p>
        </div>
      ) : (
        <div className="history-table-responsive">
          <table className="history-table">
            <thead>
              <tr>
                <th>Plan & Validity</th>
                <th>Amount (INR)</th>
                <th>Payment Status</th>
                <th>Date (IST)</th>
                <th>Transaction / Order ID</th>
                <th>Invoice</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {history.map((tx) => {
                const txDate = tx.paidAt || tx.createdAt;
                const formattedDate = txDate
                  ? new Date(txDate).toLocaleString('en-IN', {
                      timeZone: 'Asia/Kolkata',
                      dateStyle: 'medium',
                      timeStyle: 'short'
                    })
                  : '—';

                const isSuccess = tx.status === 'SUCCESS';
                const hasInvoice = Boolean(tx.invoiceId);
                const isInvoiceLoading = fetchingInvoiceId === tx.invoiceId;

                return (
                  <tr key={tx.id || tx._id || tx.orderId}>
                    <td>
                      <div className="history-plan-name">
                        <strong>{tx.plan} Tier</strong>
                        {tx.invoiceDetails?.billingPeriod?.start && (
                          <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                            {new Date(tx.invoiceDetails.billingPeriod.start).toLocaleDateString()} –{' '}
                            {new Date(tx.invoiceDetails.billingPeriod.end).toLocaleDateString()}
                          </div>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className="history-amount">₹{Number(tx.amount).toFixed(2)}</span>
                    </td>
                    <td>{getStatusBadge(tx.status)}</td>
                    <td className="history-date">{formattedDate}</td>
                    <td className="history-mono">
                      <div>{tx.paymentId || tx.orderId || '—'}</div>
                      {tx.paymentId && tx.orderId && (
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{tx.orderId}</div>
                      )}
                    </td>
                    <td>
                      {hasInvoice ? (
                        <span className="invoice-chip">{tx.invoiceId}</span>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className="text-right">
                      {hasInvoice && isSuccess ? (
                        <button
                          onClick={() => handleInvoiceClick(tx.invoiceId)}
                          disabled={isInvoiceLoading}
                          className="btn-outline btn-sm btn-invoice"
                          title="View formal tax invoice"
                        >
                          {isInvoiceLoading ? (
                            <RefreshCw size={13} className="spinning" />
                          ) : (
                            <Eye size={13} />
                          )}
                          <span>View Invoice</span>
                        </button>
                      ) : (
                        <span className="text-muted" style={{ fontSize: '0.8rem' }}>
                          N/A
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default PaymentHistory;
