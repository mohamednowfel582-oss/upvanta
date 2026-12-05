import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  FileText,
  Plus,
  History,
  LayoutDashboard,
  CheckCircle,
  AlertCircle
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { Link, useLocation, useNavigate, useParams } from '../Router';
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

const createEmptyDraft = (user) => ({
  title: 'New Resume',
  targetRole: 'Software Engineer',
  isDefault: false,
  personalInfo: {
    fullName: user?.name || '',
    email: user?.email || '',
    phone: user?.mobile || '',
    location: '',
    linkedin: '',
    github: '',
    portfolio: '',
    profilePhoto: '',
    socialLinks: []
  },
  careerObjective: '',
  summary: '',
  skills: [
    { category: 'Languages', items: ['JavaScript', 'TypeScript'] },
    { category: 'Frameworks', items: ['React', 'Node.js'] }
  ],
  experience: [],
  internships: [],
  education: [],
  projects: [],
  certifications: [],
  achievements: [],
  languages: [{ language: 'English', proficiency: 'Fluent' }],
  references: [],
  customSections: [],
  customization: {
    template: 'classic',
    font: 'helvetica',
    accentColor: '#1769E0'
  },
  changeSummary: ''
});

export const ResumeBuilder = () => {
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const { t } = useLanguage();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { id: routeResumeId } = useParams();

  // Navigation mode: 'DASHBOARD' | 'EDITOR' | 'TRANSACTIONS'
  const [viewMode, setViewMode] = useState(() => {
    if (pathname === '/resumes/new' || routeResumeId) return 'EDITOR';
    return 'DASHBOARD';
  });

  // Resumes list & selected resume for editor/preview
  const [resumes, setResumes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedResume, setSelectedResume] = useState(null);
  const [previewData, setPreviewData] = useState(null);
  const [editorKey, setEditorKey] = useState(1);

  // Modals state
  const pendingRestoredDraftRef = useRef(false);
  const [activeModal, setActiveModal] = useState(null); // 'OTP' | 'CHECKOUT' | 'INVOICE' | 'VERSION_HISTORY'
  const [modalTargetResume, setModalTargetResume] = useState(null);
  const [modalTargetVersion, setModalTargetVersion] = useState(1);
  const [verificationToken, setVerificationToken] = useState(null);
  const [checkoutOrder, setCheckoutOrder] = useState(null);
  const [verifiedPayment, setVerifiedPayment] = useState(null);

  // Global alerts
  const [alert, setAlert] = useState(null);

  const showAlert = useCallback((type, message) => {
    setAlert({ type, message });
    setTimeout(() => {
      setAlert((prev) => (prev?.message === message ? null : prev));
    }, 5000);
  }, []);

  const fetchResumes = useCallback(async () => {
    if (!isAuthenticated) {
      setLoading(false);
      return [];
    }

    try {
      setLoading(true);
      const res = await resumeAPI.getResumes();
      if (res && res.success) {
        const list = res.resumes || [];
        setResumes(list);
        return list;
      }
      return [];
    } catch (err) {
      console.error('Failed to load resumes:', err);
      showAlert('error', err.message || 'Failed to load resumes.');
      return [];
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, showAlert]);

  useEffect(() => {
    if (!authLoading) {
      fetchResumes();
    }
  }, [authLoading, fetchResumes]);

  // Synchronize direct URL navigation (/resumes, /resumes/new, /resumes/:id)
  useEffect(() => {
    if (!isAuthenticated || authLoading) return;

    if (pathname === '/resumes/new') {
      setSelectedResume(null);
      setPreviewData(createEmptyDraft(user));
      setEditorKey((k) => k + 1);
      setViewMode('EDITOR');
    } else if (routeResumeId) {
      if (pendingRestoredDraftRef.current) {
        pendingRestoredDraftRef.current = false;
        return;
      }
      const existing = resumes.find((r) => r._id === routeResumeId);
      if (existing) {
        setSelectedResume(existing);
        setPreviewData(existing);
        setEditorKey((k) => k + 1);
        setViewMode('EDITOR');
      } else if (!loading) {
        resumeAPI
          .getResumeById(routeResumeId)
          .then((res) => {
            if (res && res.success && res.resume) {
              setSelectedResume(res.resume);
              setPreviewData(res.resume);
              setEditorKey((k) => k + 1);
              setViewMode('EDITOR');
            }
          })
          .catch((err) => {
            showAlert('error', err.message || 'Unable to load the requested resume.');
            setViewMode('DASHBOARD');
            navigate('/resumes', { replace: true });
          });
      }
    }
  }, [pathname, routeResumeId, isAuthenticated, authLoading, resumes.length]);

  // --- Actions ---

  const handleGoDashboard = () => {
    setViewMode('DASHBOARD');
    if (pathname !== '/resumes') {
      navigate('/resumes');
    }
  };

  const handleCreateNew = () => {
    setSelectedResume(null);
    setPreviewData(createEmptyDraft(user));
    setEditorKey((k) => k + 1);
    setViewMode('EDITOR');
    if (pathname !== '/resumes/new') {
      navigate('/resumes/new');
    }
  };

  const handleEdit = (resume) => {
    setSelectedResume(resume);
    setPreviewData(resume);
    setEditorKey((k) => k + 1);
    setViewMode('EDITOR');
    if (resume?._id && pathname !== `/resumes/${resume._id}`) {
      navigate(`/resumes/${resume._id}`);
    }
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
      versionHistory: [],
      changeSummary: ''
    };
    setSelectedResume(null);
    setPreviewData(duplicated);
    setEditorKey((k) => k + 1);
    setViewMode('EDITOR');
    showAlert('info', `Duplicating "${resume.title}". Save to store as a new resume.`);
  };

  const handleDelete = async (id, title) => {
    const confirmDelete = window.confirm(`Are you sure you want to delete "${title}"? This cannot be undone.`);
    if (!confirmDelete) return;

    try {
      setLoading(true);
      await resumeAPI.deleteResume(id);
      if (selectedResume?._id === id) {
        setSelectedResume(null);
        setPreviewData(null);
      }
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
          setEditorKey((k) => k + 1);
          showAlert('success', `Resume updated to Version ${res.resume.version}.`);
          await fetchResumes();
        }
      } else {
        // Create new resume
        const res = await resumeAPI.createResume(formData);
        if (res && res.success) {
          setSelectedResume(res.resume);
          setPreviewData(res.resume);
          setEditorKey((k) => k + 1);
          showAlert('success', 'New resume created successfully.');
          await fetchResumes();
          if (res.resume?._id) {
            navigate(`/resumes/${res.resume._id}`, { replace: true });
          }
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
    if (!resume?._id) {
      showAlert('error', 'Please save the resume first before generating the PDF.');
      return;
    }

    const targetVersion = version || resume.version || 1;
    const isPaid = Array.isArray(resume.paidVersions) && resume.paidVersions.includes(targetVersion);

    if (isPaid) {
      try {
        showAlert('info', `Downloading Version ${targetVersion} PDF...`);
        await resumeAPI.downloadPDF(resume._id, targetVersion);
        showAlert('success', 'PDF downloaded successfully!');
      } catch (err) {
        if (err.status === 402 || err.code === 'PAYMENT_REQUIRED') {
          startUnlockWorkflow(resume, targetVersion);
        } else {
          showAlert('error', err.message || 'Failed to download PDF.');
        }
      }
    } else {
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
    setVerificationToken(null);
    setVerifiedPayment(res.payment);
    setActiveModal('INVOICE');
    showAlert('success', `Version ${res.payment?.version || modalTargetVersion} unlocked successfully!`);
    await fetchResumes();

    const paidVer = res.payment?.version || modalTargetVersion;
    if (selectedResume && selectedResume._id === modalTargetResume._id) {
      const nextPaid = Array.isArray(selectedResume.paidVersions)
        ? Array.from(new Set([...selectedResume.paidVersions, paidVer]))
        : [paidVer];
      const updated = {
        ...selectedResume,
        paidVersions: nextPaid,
        paidDownloadActive: selectedResume.version === paidVer ? true : selectedResume.paidDownloadActive
      };
      setSelectedResume(updated);
      setPreviewData((prev) => ({ ...(prev || updated), paidVersions: nextPaid }));
    }
  };

  const handleRestoreVersion = (snapshot, version) => {
    if (!modalTargetResume) return;
    const restoredDraft = {
      ...snapshot,
      isDefault: modalTargetResume.isDefault,
      changeSummary: `Restored from Version ${version} snapshot`
    };
    pendingRestoredDraftRef.current = Boolean(modalTargetResume._id && pathname !== `/resumes/${modalTargetResume._id}`);
    setSelectedResume(modalTargetResume);
    setPreviewData(restoredDraft);
    setEditorKey((k) => k + 1);
    setViewMode('EDITOR');
    if (modalTargetResume._id && pathname !== `/resumes/${modalTargetResume._id}`) {
      navigate(`/resumes/${modalTargetResume._id}`);
    }
    showAlert('info', `Loaded Version ${version} snapshot into the editor. Save to commit as a new version.`);
  };

  if (!isAuthenticated && !authLoading) {
    return (
      <div className="resume-builder-page">
        <div className="resume-empty-state" style={{ maxWidth: '560px', margin: '40px auto' }}>
          <div className="empty-state-icon">
            <FileText size={40} color="#6366f1" />
          </div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '10px' }}>
            {t('resumes.authTitle')}
          </h2>
          <p style={{ color: 'var(--text-secondary)', lineHeight: '1.5', fontSize: '0.92rem', marginBottom: '24px' }}>
            {t('resumes.authDesc')}
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <Link to="/login" className="btn-primary" style={{ width: 'auto', padding: '10px 24px', backgroundColor: '#6366f1' }}>
              {t('common.signInToContinue')}
            </Link>
            <Link to="/register" className="btn-outline" style={{ padding: '10px 20px' }}>
              {t('common.createFreeAccount')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="resume-builder-page">
      {/* Top Header */}
      <div className="resume-header-bar">
        <div className="resume-header-title">
          <div className="empty-state-icon" style={{ width: '44px', height: '44px', margin: 0, flexShrink: 0 }}>
            <FileText size={24} color="#6366f1" />
          </div>
          <div>
            <h1>{t('resumes.pageTitle')}</h1>
            <p>{t('resumes.pageSubtitle')}</p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="resume-nav-tabs">
          <button
            className={`resume-nav-tab ${viewMode === 'DASHBOARD' ? 'active' : ''}`}
            onClick={handleGoDashboard}
          >
            <LayoutDashboard size={15} />
            <span>{t('resumes.tabMyResumes')}</span>
          </button>

          <button
            className={`resume-nav-tab ${viewMode === 'EDITOR' && !selectedResume?._id ? 'active' : ''}`}
            onClick={handleCreateNew}
          >
            <Plus size={15} />
            <span>{t('resumes.tabNewResume')}</span>
          </button>

          <button
            className={`resume-nav-tab ${viewMode === 'TRANSACTIONS' ? 'active' : ''}`}
            onClick={() => {
              setViewMode('TRANSACTIONS');
              if (pathname !== '/resumes') navigate('/resumes');
            }}
          >
            <History size={15} />
            <span>{t('resumes.tabOrders')}</span>
          </button>
        </div>
      </div>

      {/* Global Alert */}
      {alert && (
        <div
          role="alert"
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
            key={editorKey}
            initialData={previewData || {}}
            isEditing={Boolean(selectedResume?._id)}
            saving={saving}
            onSave={handleSave}
            onCancel={handleGoDashboard}
            onViewHistory={
              selectedResume?._id
                ? () => {
                    setModalTargetResume(selectedResume);
                    setActiveModal('VERSION_HISTORY');
                  }
                : null
            }
            onChange={(updatedForm) => setPreviewData(updatedForm)}
          />

          <LiveResumePreview
            resumeData={previewData}
            resumeId={selectedResume?._id}
            currentVersion={selectedResume?.version || 1}
            paidVersions={selectedResume?.paidVersions || []}
            onTriggerUnlock={(version) => handleTriggerDownload(selectedResume, version)}
            onNotify={showAlert}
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
          onDownloadVersion={(ver) => handleTriggerDownload(modalTargetResume, ver)}
          onClose={() => setActiveModal(null)}
        />
      )}
    </div>
  );
};

export default ResumeBuilder;
