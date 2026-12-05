import React, { useState } from 'react';
import { X, CheckCircle, Download, FileText, Calendar, Receipt, Hash } from 'lucide-react';
import { resumeAPI } from '../../services/api';
import { useLanguage } from '../../context/LanguageContext';

export const ResumeInvoiceModal = ({ resume, payment, version, onClose }) => {
  const { t } = useLanguage();
  const [downloading, setDownloading] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [error, setError] = useState(null);

  if (!payment) return null;

  const handleDownload = async () => {
    try {
      setDownloading(true);
      setError(null);
      await resumeAPI.downloadPDF(resume._id, version || payment.version || 1);
      setDownloadSuccess(true);
    } catch (err) {
      setError(err.message || 'Failed to download PDF.');
    } finally {
      setDownloading(false);
    }
  };

  const invoiceNumber = payment.invoiceNumber || `INV-RES-${Date.now()}`;
  const paidAt = payment.paidAt || payment.paymentTime || new Date().toISOString();

  return (
    <div className="resume-modal-overlay">
      <div className="resume-modal-container" style={{ maxWidth: '500px' }}>
        {/* Header */}
        <div className="resume-modal-header" style={{ borderBottomColor: 'rgba(43, 166, 64, 0.3)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="resume-icon-badge" style={{ backgroundColor: 'rgba(43, 166, 64, 0.15)', color: '#2ba640' }}>
              <CheckCircle size={22} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text-primary)' }}>{t('resumes.invoiceTitle')}</h3>
              <p style={{ margin: 0, fontSize: '0.8rem', color: '#15803D' }}>
                Premium ATS PDF is ready for download
              </p>
            </div>
          </div>
          <button className="resume-modal-close-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="resume-modal-body">
          {/* Invoice Card */}
          <div style={{ background: 'var(--bg-elevated)', borderRadius: '10px', border: '1px solid var(--border-color)', padding: '16px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                <Receipt size={15} />
                <span>INVOICE NUMBER</span>
              </div>
              <span style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.9rem' }}>
                {invoiceNumber}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', fontSize: '0.82rem' }}>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Resume:</span>
                <div style={{ fontWeight: 500, color: 'var(--text-primary)', marginTop: '2px' }}>{resume.title}</div>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Unlocked Version:</span>
                <div style={{ fontWeight: 600, color: '#1769E0', marginTop: '2px' }}>Version {version || payment.version || 1}</div>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Amount Paid:</span>
                <div style={{ fontWeight: 600, color: '#15803D', marginTop: '2px' }}>₹{payment.amount || 50}</div>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Payment Date:</span>
                <div style={{ color: 'var(--text-primary)', marginTop: '2px' }}>
                  {new Date(paidAt).toLocaleDateString()}
                </div>
              </div>
            </div>
          </div>

          {error && (
            <div style={{ padding: '10px', background: 'var(--error-bg)', border: '1px solid var(--error-red)', borderRadius: '8px', color: '#fca5a5', fontSize: '0.82rem', marginBottom: '14px' }}>
              {error}
            </div>
          )}

          {downloadSuccess && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px', background: 'rgba(43, 166, 64, 0.12)', border: '1px solid #2ba640', borderRadius: '8px', color: '#4ade80', fontSize: '0.82rem', marginBottom: '14px' }}>
              <CheckCircle size={15} />
              <span>ATS Resume PDF downloaded successfully!</span>
            </div>
          )}

          {/* Download Action */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <button
              className="btn-primary"
              onClick={handleDownload}
              disabled={downloading}
              style={{ padding: '12px', fontSize: '0.95rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', backgroundColor: '#6366f1' }}
            >
              <Download size={18} />
              <span>{downloading ? t('resumes.downloadingPdf') : t('resumes.downloadReceiptPdfBtn')}</span>
            </button>

            <button
              type="button"
              className="btn-outline"
              onClick={onClose}
              style={{ padding: '9px', fontSize: '0.85rem' }}
            >
              Close Receipt
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
