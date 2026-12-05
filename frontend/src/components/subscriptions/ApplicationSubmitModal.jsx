import React, { useState } from 'react';
import {
  X,
  Send,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Lock,
  RefreshCw,
  FileText,
  Link as LinkIcon
} from 'lucide-react';
import { subscriptionAPI } from '../../services/api';

const APPLICATION_TYPES = [
  { value: 'GENERAL', label: 'General Creator Application' },
  { value: 'CREATOR_VERIFICATION', label: 'Channel & Profile Verification' },
  { value: 'PARTNER_PROGRAM', label: 'UPVANTA Partner & Career Program' },
  { value: 'EVENT_GRANT', label: 'Creator Event & Production Grant' },
  { value: 'JOB_APPLICATION', label: 'Platform Community Moderator Application' }
];

export const ApplicationSubmitModal = ({
  quota,
  subscription,
  onClose,
  onApplicationSubmitted,
  onOpenUpgrade
}) => {
  const currentPlan = subscription?.plan || quota?.plan || 'FREE';
  const planName = subscription?.planName || quota?.planName || 'Free';
  const remaining = quota?.remaining ?? subscription?.remainingApplications ?? 0;
  const isUnlimited = quota?.isUnlimited || subscription?.isUnlimited;
  const isQuotaExhausted = !isUnlimited && remaining === 0;

  const [formData, setFormData] = useState({
    title: '',
    type: 'GENERAL',
    content: '',
    portfolioLink: ''
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [successResult, setSuccessResult] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.title.trim()) {
      setError('Please provide an application title.');
      return;
    }

    if (isQuotaExhausted) {
      setError('Your monthly application limit has been reached. Please upgrade your plan.');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const payload = {
        title: formData.title.trim(),
        type: formData.type,
        content: formData.content.trim(),
        metadata: {
          portfolioLink: formData.portfolioLink.trim(),
          submittedFromUI: true
        }
      };

      const res = await subscriptionAPI.submitApplication(payload);

      if (res && res.success) {
        setSuccessResult(res);
        if (onApplicationSubmitted) {
          onApplicationSubmitted(res);
        }
      } else {
        throw new Error(res.message || 'Failed to submit application.');
      }
    } catch (err) {
      console.error('Application submit error:', err);
      // Catch quota exhaustion from backend
      if (err.status === 429 || err.code === 'APPLICATION_QUOTA_EXHAUSTED') {
        setError(`Quota Exhausted: ${err.message}`);
      } else {
        setError(err.message || 'Submission failed. Please check required fields.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="apply-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="apply-modal-header">
          <div className="apply-header-left">
            <div className="apply-icon-box">
              <FileText size={20} color="#fff" />
            </div>
            <div>
              <h3>Submit Application</h3>
              <p className="apply-header-sub">
                Tracked under your {planName} tier quota
              </p>
            </div>
          </div>
          <button onClick={onClose} className="btn-icon" aria-label="Close dialog">
            <X size={18} />
          </button>
        </div>

        {/* Quota Indicator Bar */}
        <div className={`apply-quota-banner ${isQuotaExhausted ? 'banner-exhausted' : 'banner-available'}`}>
          <div className="quota-banner-text">
            <strong>Plan Quota:</strong>{' '}
            {isUnlimited
              ? 'Unlimited Submissions Available'
              : `${remaining} application${remaining === 1 ? '' : 's'} remaining this month`}
          </div>
          {isQuotaExhausted && (
            <button
              onClick={() => {
                onClose();
                onOpenUpgrade();
              }}
              className="btn-outline btn-sm btn-upgrade-inline"
            >
              <Sparkles size={14} color="var(--brand-red)" />
              <span>Upgrade Plan</span>
            </button>
          )}
        </div>

        {/* Success State */}
        {successResult ? (
          <div className="apply-success-box">
            <CheckCircle2 size={48} color="#2ba640" />
            <h4>Application Submitted Successfully!</h4>
            <p className="apply-success-msg">
              Your application <strong>"{formData.title}"</strong> has been recorded and submitted for platform review.
            </p>
            <div className="apply-success-quota">
              <span>Remaining Monthly Quota:</span>{' '}
              <strong>{successResult.quota?.remaining ?? 'Updated'}</strong>
            </div>
            <button onClick={onClose} className="btn-primary" style={{ marginTop: '16px' }}>
              Done
            </button>
          </div>
        ) : (
          /* Submission Form */
          <form onSubmit={handleSubmit} className="apply-form">
            {error && (
              <div className="apply-alert-error">
                <AlertTriangle size={18} />
                <span>{error}</span>
              </div>
            )}

            {/* Application Title */}
            <div className="form-group">
              <label htmlFor="app-title" className="form-label">
                Application Title <span className="text-required">*</span>
              </label>
              <input
                id="app-title"
                type="text"
                placeholder="e.g. Creator Growth Grant Application 2026"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                disabled={loading || isQuotaExhausted}
                maxLength={120}
                className="form-input"
                required
              />
            </div>

            {/* Application Category */}
            <div className="form-group">
              <label htmlFor="app-type" className="form-label">
                Application Category
              </label>
              <select
                id="app-type"
                value={formData.type}
                onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                disabled={loading || isQuotaExhausted}
                className="form-select"
              >
                {APPLICATION_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Description / Pitch */}
            <div className="form-group">
              <label htmlFor="app-content" className="form-label">
                Proposal & Pitch
              </label>
              <textarea
                id="app-content"
                rows={4}
                placeholder="Describe your channel, reach, content strategy, or reasons for this application..."
                value={formData.content}
                onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                disabled={loading || isQuotaExhausted}
                className="form-textarea"
              />
            </div>

            {/* Portfolio Link */}
            <div className="form-group">
              <label htmlFor="app-link" className="form-label">
                Portfolio or Channel URL
              </label>
              <div className="input-with-icon">
                <LinkIcon size={16} className="input-icon" />
                <input
                  id="app-link"
                  type="url"
                  placeholder="https://upvanta.com/u/yourprofile or portfolio site"
                  value={formData.portfolioLink}
                  onChange={(e) => setFormData({ ...formData, portfolioLink: e.target.value })}
                  disabled={loading || isQuotaExhausted}
                  className="form-input with-left-icon"
                />
              </div>
            </div>

            {/* Form Actions */}
            <div className="apply-form-actions">
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="btn-outline"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={loading || isQuotaExhausted}
                className="btn-primary"
              >
                {loading ? (
                  <>
                    <RefreshCw size={15} className="spinning" />
                    <span>Submitting...</span>
                  </>
                ) : isQuotaExhausted ? (
                  <>
                    <Lock size={15} />
                    <span>Quota Exhausted</span>
                  </>
                ) : (
                  <>
                    <Send size={15} />
                    <span>Submit Application</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default ApplicationSubmitModal;
