import React from 'react';
import {
  FileText,
  Clock,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Plus,
  RefreshCw,
  FolderOpen
} from 'lucide-react';

export const ApplicationsList = ({
  applications = [],
  loading = false,
  onOpenSubmit,
  onRefresh
}) => {
  const getStatusBadge = (status) => {
    switch (status) {
      case 'APPROVED':
        return <span className="app-status-badge status-approved">Approved</span>;
      case 'REJECTED':
        return <span className="app-status-badge status-rejected">Rejected</span>;
      case 'UNDER_REVIEW':
        return <span className="app-status-badge status-review">Under Review</span>;
      case 'SUBMITTED':
      default:
        return <span className="app-status-badge status-submitted">Submitted</span>;
    }
  };

  const formatCategory = (type) => {
    switch (type) {
      case 'CREATOR_VERIFICATION':
        return 'Channel Verification';
      case 'PARTNER_PROGRAM':
        return 'Partner Program';
      case 'EVENT_GRANT':
        return 'Production Grant';
      case 'JOB_APPLICATION':
        return 'Moderator Application';
      case 'GENERAL':
      default:
        return 'General Application';
    }
  };

  return (
    <div className="applications-list-container">
      {/* Header */}
      <div className="apps-header">
        <div>
          <h3 className="apps-title">My Submitted Applications</h3>
          <p className="apps-sub">
            Track evaluation status for your creator grants, partner reviews, and verification requests.
          </p>
        </div>
        <div className="apps-header-actions">
          <button
            onClick={onRefresh}
            disabled={loading}
            className="btn-outline btn-sm"
            title="Refresh applications list"
          >
            <RefreshCw size={14} className={loading ? 'spinning' : ''} />
            <span>Refresh</span>
          </button>
          <button onClick={onOpenSubmit} className="btn-primary btn-sm">
            <Plus size={15} />
            <span>New Application</span>
          </button>
        </div>
      </div>

      {/* List Content */}
      {loading ? (
        <div className="apps-loading-state">
          <RefreshCw size={24} className="spinning" color="var(--brand-red)" />
          <p>Loading submitted applications...</p>
        </div>
      ) : applications.length === 0 ? (
        <div className="apps-empty-state">
          <div className="empty-icon-box">
            <FolderOpen size={36} color="var(--text-muted)" />
          </div>
          <h4>No Applications Yet</h4>
          <p>You haven't submitted any applications under your current monthly quota.</p>
          <button onClick={onOpenSubmit} className="btn-primary" style={{ marginTop: '14px' }}>
            <Plus size={16} />
            <span>Submit Your First Application</span>
          </button>
        </div>
      ) : (
        <div className="apps-cards-list">
          {applications.map((app) => {
            const submittedDate = app.submittedAt || app.createdAt;
            const formattedDate = submittedDate
              ? new Date(submittedDate).toLocaleString('en-IN', {
                  timeZone: 'Asia/Kolkata',
                  dateStyle: 'medium',
                  timeStyle: 'short'
                })
              : 'Recently';

            return (
              <div key={app._id || app.id} className="app-item-card">
                <div className="app-item-header">
                  <div className="app-item-left">
                    <span className="app-category-pill">{formatCategory(app.type)}</span>
                    <h4 className="app-item-title">{app.title}</h4>
                  </div>
                  <div className="app-item-status">
                    {getStatusBadge(app.status)}
                  </div>
                </div>

                {app.content && (
                  <p className="app-item-content-preview">
                    {app.content}
                  </p>
                )}

                <div className="app-item-footer">
                  <div className="app-item-meta">
                    <Clock size={13} color="var(--text-muted)" />
                    <span>Submitted: {formattedDate} IST</span>
                    <span className="app-meta-dot">•</span>
                    <span>Tier: <strong>{app.planAtSubmission || 'FREE'}</strong></span>
                  </div>

                  {app.metadata?.portfolioLink && (
                    <a
                      href={app.metadata.portfolioLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="app-item-link"
                    >
                      <ExternalLink size={13} />
                      <span>Attached Portfolio</span>
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ApplicationsList;
