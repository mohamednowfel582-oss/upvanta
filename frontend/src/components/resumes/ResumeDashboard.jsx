import React from 'react';
import {
  FileText,
  Plus,
  Clock,
  CheckCircle,
  Star,
  Copy,
  Trash2,
  Edit3,
  History,
  Download,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';

export const ResumeDashboard = ({
  resumes = [],
  loading = false,
  onCreateNew,
  onEdit,
  onDuplicate,
  onDelete,
  onSetDefault,
  onViewHistory,
  onTriggerDownload
}) => {
  if (loading) {
    return (
      <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-secondary)' }}>
        <div className="spin" style={{ display: 'inline-block', marginBottom: '12px' }}>
          <FileText size={32} color="#6366f1" />
        </div>
        <div>Loading your resumes...</div>
      </div>
    );
  }

  if (resumes.length === 0) {
    return (
      <div className="resume-empty-state">
        <div className="empty-state-icon">
          <FileText size={48} color="#6366f1" />
        </div>
        <h2 style={{ fontSize: '1.4rem', fontWeight: 600, color: '#ffffff', marginBottom: '8px' }}>
          No Resumes Created Yet
        </h2>
        <p style={{ color: 'var(--text-secondary)', maxWidth: '460px', margin: '0 auto 24px', lineHeight: '1.5', fontSize: '0.9rem' }}>
          Create your first Applicant Tracking System (ATS) optimized resume. Single-column, clean typography, multiple versions, and instant PDF generation.
        </p>
        <button
          className="btn-primary"
          onClick={onCreateNew}
          style={{ padding: '12px 24px', fontSize: '0.95rem', display: 'inline-flex', alignItems: 'center', gap: '8px', backgroundColor: '#6366f1' }}
        >
          <Plus size={18} />
          <span>Create Your First Resume</span>
        </button>
      </div>
    );
  }

  return (
    <div className="resume-dashboard-container">
      {/* Resumes Grid */}
      <div className="resume-grid">
        {resumes.map((resume) => {
          const isCurrentPaid = Array.isArray(resume.paidVersions) && resume.paidVersions.includes(resume.version);

          return (
            <div key={resume._id} className="resume-card">
              {/* Card Header */}
              <div className="resume-card-header">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    <h3 className="resume-card-title">{resume.title}</h3>
                    {resume.isDefault && (
                      <span className="badge-default" title="Default resume for job applications">
                        <Star size={11} fill="#fbbf24" color="#fbbf24" />
                        <span>Default</span>
                      </span>
                    )}
                  </div>
                  <div className="resume-card-role">{resume.targetRole || 'Software Engineer'}</div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                  <span className="badge-version">v{resume.version || 1}</span>
                  {isCurrentPaid ? (
                    <span className="badge-paid" title="Version unlocked">
                      <CheckCircle size={11} /> Unlocked
                    </span>
                  ) : (
                    <span className="badge-unpaid" title="Paid generation required">
                      ₹50 to unlock
                    </span>
                  )}
                </div>
              </div>

              {/* Card Meta */}
              <div className="resume-card-meta">
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <Clock size={13} />
                  <span>Updated: {new Date(resume.updatedAt || resume.createdAt).toLocaleDateString()}</span>
                </div>
                <div>
                  {resume.versionHistory ? `${resume.versionHistory.length} version(s)` : '1 version'}
                </div>
              </div>

              {/* Contact Snapshot */}
              <div className="resume-card-candidate">
                <strong>{resume.personalInfo?.fullName || 'Candidate'}</strong>
                <span> • {resume.personalInfo?.email || 'email@example.com'}</span>
              </div>

              {/* Action Buttons */}
              <div className="resume-card-actions">
                <button
                  className="btn-primary resume-action-btn"
                  onClick={() => onEdit(resume)}
                  style={{ backgroundColor: '#6366f1' }}
                  title="Open ATS Resume Editor"
                >
                  <Edit3 size={15} />
                  <span>Edit</span>
                </button>

                <button
                  className="btn-outline resume-action-btn"
                  onClick={() => onTriggerDownload(resume, resume.version)}
                  style={{ color: isCurrentPaid ? '#4ade80' : 'var(--text-primary)', borderColor: isCurrentPaid ? 'rgba(43, 166, 64, 0.4)' : 'var(--border-color)' }}
                  title={isCurrentPaid ? 'Download ATS PDF' : 'Unlock and Download ATS PDF (₹50)'}
                >
                  <Download size={15} />
                  <span>{isCurrentPaid ? 'Download' : 'Unlock PDF'}</span>
                </button>

                <button
                  className="btn-outline resume-action-icon"
                  onClick={() => onViewHistory(resume)}
                  title="View Version History Snapshots"
                >
                  <History size={16} />
                </button>

                <button
                  className="btn-outline resume-action-icon"
                  onClick={() => onDuplicate(resume)}
                  title="Duplicate this resume"
                >
                  <Copy size={16} />
                </button>

                {!resume.isDefault && (
                  <button
                    className="btn-outline resume-action-icon"
                    onClick={() => onSetDefault(resume._id)}
                    title="Set as Default Resume"
                  >
                    <Star size={16} />
                  </button>
                )}

                <button
                  className="btn-outline resume-action-icon danger"
                  onClick={() => onDelete(resume._id, resume.title)}
                  title="Delete Resume"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
