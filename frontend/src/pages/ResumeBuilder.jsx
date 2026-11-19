import React, { useState, useEffect } from 'react';
import {
  FileText,
  Plus,
  History,
  LayoutDashboard,
  Sparkles,
  ArrowLeft,
  CheckCircle,
  AlertCircle
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { resumeAPI } from '../services/api';
import { ResumeDashboard } from '../components/resumes/ResumeDashboard';
import { ResumeEditor } from '../components/resumes/ResumeEditor';
import { LiveResumePreview } from '../components/resumes/LiveResumePreview';
import { ResumeOTPModal } from '../components/resumes/ResumeOTPModal';
import { ResumeCheckoutModal } from '../components/resumes/ResumeCheckoutModal';
import { ResumeInvoiceModal } from '../components/resumes/ResumeInvoiceModal';
import { ResumeVersionModal } from '../components/resumes/ResumeVersionModal';
import { ResumeHistory } from '../components/resumes/ResumeHistory';
import './ResumeBuilder.css';

export const ResumeBuilder = () => {
  const { user, isAuthenticated } = useAuth();

  // Navigation mode: 'DASHBOARD' | 'EDITOR' | 'TRANSACTIONS'
  const [viewMode, setViewMode] = useState('DASHBOARD');

  // Resumes list & selected resume for editor/preview
  const [resumes, setResumes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedResume, setSelectedResume] = useState(null);
  const [previewData, setPreviewData] = useState(null);

  // Modals state
  const [activeModal, setActiveModal] = useState(null); // 'OTP' | 'CHECKOUT' | 'INVOICE' | 'VERSION_HISTORY'
  const [modalTargetResume, setModalTargetResume] = useState(null);
  const [modalTargetVersion, setModalTargetVersion] = useState(1);
  const [verificationToken, setVerificationToken] = useState(null);
  const [checkoutOrder, setCheckoutOrder] = useState(null);
  const [verifiedPayment, setVerifiedPayment] = useState(null);

  // Global alerts
  const [alert, setAlert] = useState(null);

  const fetchResumes = async () => {
    try {
      setLoading(true);
      const res = await resumeAPI.getResumes();
      if (res && res.success) {
        setResumes(res.resumes || []);
      }
    } catch (err) {
      console.error('Failed to load resumes:', err);
      showAlert('error', err.message || 'Failed to load resumes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResumes();
  }, []);

  const showAlert = (type, message) => {
    setAlert({ type, message });
    setTimeout(() => setAlert(null), 5000);
  };

  // --- Actions ---

  const handleCreateNew = () => {
    setSelectedResume(null);
    setPreviewData({
      title: 'New Resume',
      targetRole: 'Software Engineer',
      personalInfo: {
        fullName: user?.name || '',
        email: user?.email || '',
        phone: user?.mobile || '',
        location: '',
        linkedin: '',
        github: '',
        portfolio: ''
      },
      summary: '',
      skills: [
        { category: 'Languages', items: ['JavaScript', 'TypeScript'] },
        { category: 'Frameworks', items: ['React', 'Node.js'] }
      ],
      experience: [],
      education: [],
      projects: [],
      certifications: [],
      achievements: [],
      languages: [{ language: 'English', proficiency: 'Fluent' }],
      customSections: []
    });
    setViewMode('EDITOR');
  };

  const handleEdit = (resume) => {
    setSelectedResume(resume);
    setPreviewData(resume);
    setViewMode('EDITOR');
  };

  const handleDuplicate = (resume) => {
    const duplicated = {
      ...resume,
      _id: undefined,
      title: `${resume.title} (Copy)`,
      version: 1,
      isDefault: false,
      paidVersions: [],
      paidDownloadActive: false,
      versionHistory: []
    };
    setSelectedResume(null);
    setPreviewData(duplicated);
    setViewMode('EDITOR');
    showAlert('info', `Duplicating "${resume.title}". Save to store as a new resume.`);
  };

  const handleDelete = async (id, title) => {
    const confirmDelete = window.confirm(`Are you sure you want to delete "${title}"? This cannot be undone.`);
    if (!confirmDelete) return;

    try {
      setLoading(true);
      await resumeAPI.deleteResume(id);
      showAlert('success', `Resume "${title}" deleted successfully.`);
      await fetchResumes();
    } catch (err) {
      showAlert('error', err.message || 'Failed to delete resume.');
    } finally {
      setLoading(false);
    }
  };

  const handleSetDefault = async (id) => {
    try {
      setLoading(true);
      await resumeAPI.setDefaultResume(id);
      showAlert('success', 'Default resume updated.');
      await fetchResumes();
    } catch (err) {
      showAlert('error', err.message || 'Failed to set default resume.');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (formData) => {
    try {
      setSaving(true);
      if (selectedResume?._id) {
        // Update existing resume -> increments version
        const res = await resumeAPI.updateResume(selectedResume._id, formData);
        if (res && res.success) {
          setSelectedResume(res.resume);
          setPreviewData(res.resume);
          showAlert('success', `Resume updated to Version ${res.resume.version}.`);
          await fetchResumes();
        }
      } else {
        // Create new resume
        const res = await resumeAPI.createResume(formData);
        if (res && res.success) {
          setSelectedResume(res.resume);
          setPreviewData(res.resume);
          showAlert('success', 'New resume created successfully.');
          await fetchResumes();
        }
      }
    } catch (err) {
      showAlert('error', err.message || 'Failed to save resume.');
    } finally {
      setSaving(false);
    }
  };

  // --- Payment & PDF Generation Flow ---

  const handleTriggerDownload = async (resume, version) => {
    const targetVersion = version || resume.version || 1;
    const isPaid = Array.isArray(resume.paidVersions) && resume.paidVersions.includes(targetVersion);

    if (isPaid) {
      // Direct download
      try {
        showAlert('info', `Downloading Version ${targetVersion} PDF...`);
        await resumeAPI.downloadPDF(resume._id, targetVersion);
        showAlert('success', 'PDF downloaded successfully!');
      } catch (err) {
        if (err.status === 402) {
          // Fallback if payment state out-of-sync
          startUnlockWorkflow(resume, targetVersion);
        } else {
          showAlert('error', err.message || 'Failed to download PDF.');
        }
      }
    } else {
      // Start 10-step payment workflow
      startUnlockWorkflow(resume, targetVersion);
    }
  };

  const startUnlockWorkflow = (resume, version) => {
    setModalTargetResume(resume);
    setModalTargetVersion(version);
    setActiveModal('OTP');
  };

  const handleOTPVerified = async (token, version) => {
    try {
      setVerificationToken(token);
      setActiveModal(null);
      showAlert('info', `Creating ₹50 Razorpay payment order for Version ${version}...`);

      const res = await resumeAPI.createPaymentOrder(modalTargetResume._id, token, version);

      if (res && res.alreadyPaid) {
        showAlert('success', `Version ${version} was already paid! Starting download...`);
        await resumeAPI.downloadPDF(modalTargetResume._id, version);
        await fetchResumes();
        return;
      }

      if (res && res.success && res.order) {
        setCheckoutOrder(res.order);
        setActiveModal('CHECKOUT');
      } else {
        throw new Error(res.message || 'Failed to create payment order.');
      }
    } catch (err) {
      showAlert('error', err.message || 'Failed to initiate payment.');
    }
  };

  const handlePaymentSuccess = async (res) => {
    setActiveModal(null);
    setVerifiedPayment(res.payment);
    setActiveModal('INVOICE');
    showAlert('success', `Version ${res.payment?.version || modalTargetVersion} unlocked successfully!`);
    await fetchResumes();

    // If currently editing this resume, update its paidVersions
    if (selectedResume && selectedResume._id === modalTargetResume._id) {
      const updated = {
        ...selectedResume,
        paidVersions: [...(selectedResume.paidVersions || []), res.payment?.version || modalTargetVersion]
      };
      setSelectedResume(updated);
      setPreviewData(updated);
    }
  };

  const handleRestoreVersion = (snapshot, version) => {
    setPreviewData({
      ...snapshot,
      changeSummary: `Restored from Version ${version} snapshot`
    });
    showAlert('info', `Loaded Version ${version} snapshot into the editor. Save to commit as a new version.`);
  };

  return (
    <div className="resume-builder-page">
      {/* Top Header */}
      <div className="resume-header-bar">
        <div className="resume-header-title">
          <div className="empty-state-icon" style={{ width: '44px', height: '44px', margin: 0 }}>
            <FileText size={24} color="#6366f1" />
          </div>
          <div>
            <h1>Premium Resume Builder</h1>
            <p>ATS-Optimized Single-Column Formats • Multi-Version Management • ₹50 PDF Downloads</p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="resume-nav-tabs">
          <button
            className={`resume-nav-tab ${viewMode === 'DASHBOARD' ? 'active' : ''}`}
            onClick={() => setViewMode('DASHBOARD')}
          >
            <LayoutDashboard size={15} />
            <span>My Resumes</span>
          </button>

          <button
            className={`resume-nav-tab ${viewMode === 'EDITOR' ? 'active' : ''}`}
            onClick={handleCreateNew}
          >
            <Plus size={15} />
            <span>New Resume</span>
          </button>

          <button
            className={`resume-nav-tab ${viewMode === 'TRANSACTIONS' ? 'active' : ''}`}
            onClick={() => setViewMode('TRANSACTIONS')}
          >
            <History size={15} />
            <span>Orders & Downloads</span>
          </button>
        </div>
      </div>

      {/* Global Alert */}
      {alert && (
        <div
          style={{
            marginBottom: '20px',
            padding: '12px 16px',
            borderRadius: '8px',
            fontSize: '0.85rem',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            background:
              alert.type === 'error'
                ? 'var(--error-bg)'
                : alert.type === 'success'
                ? 'rgba(43, 166, 64, 0.15)'
                : 'rgba(99, 102, 241, 0.15)',
            border: `1px solid ${
              alert.type === 'error'
                ? 'var(--error-red)'
                : alert.type === 'success'
                ? '#2ba640'
                : '#6366f1'
            }`,
            color:
              alert.type === 'error'
                ? '#fca5a5'
                : alert.type === 'success'
                ? '#4ade80'
                : '#818cf8'
          }}
        >
          {alert.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle size={16} />}
          <span>{alert.message}</span>
        </div>
      )}

      {/* View Mode 1: Dashboard */}
      {viewMode === 'DASHBOARD' && (
        <ResumeDashboard
          resumes={resumes}
          loading={loading}
          onCreateNew={handleCreateNew}
          onEdit={handleEdit}
          onDuplicate={handleDuplicate}
          onDelete={handleDelete}
          onSetDefault={handleSetDefault}
          onViewHistory={(resume) => {
            setModalTargetResume(resume);
            setActiveModal('VERSION_HISTORY');
          }}
          onTriggerDownload={handleTriggerDownload}
        />
      )}

      {/* View Mode 2: Editor + Live Preview */}
      {viewMode === 'EDITOR' && (
        <div className="resume-editor-workspace">
          <ResumeEditor
            initialData={previewData || {}}
            isEditing={Boolean(selectedResume?._id)}
            saving={saving}
            onSave={handleSave}
            onCancel={() => setViewMode('DASHBOARD')}
            onChange={(updatedForm) => setPreviewData(updatedForm)}
          />

          <LiveResumePreview
            resumeData={previewData}
            resumeId={selectedResume?._id}
            currentVersion={selectedResume?.version || 1}
            paidVersions={selectedResume?.paidVersions || []}
            onTriggerUnlock={(version) => handleTriggerDownload(selectedResume, version)}
          />
        </div>
      )}

      {/* View Mode 3: Payment & Generation History */}
      {viewMode === 'TRANSACTIONS' && (
        <ResumeHistory
          onDownloadPDF={(resumeId, version) => resumeAPI.downloadPDF(resumeId, version)}
        />
      )}

      {/* Modal 1: Email OTP Verification */}
      {activeModal === 'OTP' && modalTargetResume && (
        <ResumeOTPModal
          resume={modalTargetResume}
          version={modalTargetVersion}
          onVerified={handleOTPVerified}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Modal 2: Razorpay Test Checkout */}
      {activeModal === 'CHECKOUT' && modalTargetResume && checkoutOrder && (
        <ResumeCheckoutModal
          resume={modalTargetResume}
          version={modalTargetVersion}
          order={checkoutOrder}
          onSuccess={handlePaymentSuccess}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Modal 3: Payment Receipt / Invoice */}
      {activeModal === 'INVOICE' && modalTargetResume && verifiedPayment && (
        <ResumeInvoiceModal
          resume={modalTargetResume}
          payment={verifiedPayment}
          version={modalTargetVersion}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Modal 4: Version History */}
      {activeModal === 'VERSION_HISTORY' && modalTargetResume && (
        <ResumeVersionModal
          resume={modalTargetResume}
          onRestoreVersion={handleRestoreVersion}
          onClose={() => setActiveModal(null)}
        />
      )}
    </div>
  );
};

export default ResumeBuilder;
