import React, { useState, useEffect } from 'react';
import {
  Save,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle,
  User,
  Briefcase,
  GraduationCap,
  Wrench,
  FolderGit2,
  Award,
  Globe,
  Layers,
  ArrowLeft,
  Info,
  History
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Controlled comma-separated text input that preserves trailing commas/spaces while typing
 * while keeping the parent array clean.
 */
const CommaSeparatedInput = ({ value, onChangeArray, placeholder, style }) => {
  const [text, setText] = useState(() => (Array.isArray(value) ? value.join(', ') : ''));

  useEffect(() => {
    const incoming = Array.isArray(value) ? value.join(', ') : '';
    const parsedLocal = text.split(',').map((s) => s.trim()).filter(Boolean).join(', ');
    if (incoming !== parsedLocal) {
      setText(incoming);
    }
  }, [value]);

  return (
    <input
      type="text"
      value={text}
      style={style}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        onChangeArray(raw.split(',').map((item) => item.trim()).filter(Boolean));
      }}
      placeholder={placeholder}
    />
  );
};

const SECTIONS = [
  { id: 'basics', label: 'Basic Info', icon: User },
  { id: 'summary', label: 'Summary', icon: Info },
  { id: 'skills', label: 'Skills', icon: Wrench },
  { id: 'experience', label: 'Experience', icon: Briefcase },
  { id: 'internships', label: 'Internships', icon: Briefcase },
  { id: 'education', label: 'Education', icon: GraduationCap },
  { id: 'projects', label: 'Projects', icon: FolderGit2 },
  { id: 'certifications', label: 'Certifications', icon: Award },
  { id: 'achievements', label: 'Achievements', icon: Award },
  { id: 'languages', label: 'Languages', icon: Globe },
  { id: 'references', label: 'References', icon: User },
  { id: 'custom', label: 'Custom Sections', icon: Layers }
];

export const ResumeEditor = ({
  initialData = {},
  isEditing = false,
  saving = false,
  onSave,
  onCancel,
  onViewHistory,
  onChange
}) => {
  const { t } = useLanguage();
  const SECTION_LABELS = {
    basics: t('resumes.secBasics'),
    summary: t('resumes.secSummary'),
    skills: t('resumes.secSkills'),
    experience: t('resumes.secExperience'),
    internships: 'Internships',
    education: t('resumes.secEducation'),
    projects: t('resumes.secProjects'),
    certifications: t('resumes.secCertifications'),
    achievements: t('resumes.secAchievements'),
    languages: t('resumes.secLanguages'),
    references: 'References',
    custom: t('resumes.secCustom')
  };
  const [activeTab, setActiveTab] = useState('basics');
  const [formData, setFormData] = useState({
    title: initialData.title || 'My Professional Resume',
    targetRole: initialData.targetRole || 'Software Engineer',
    isDefault: initialData.isDefault || false,
    personalInfo: {
      fullName: initialData.personalInfo?.fullName || '',
      email: initialData.personalInfo?.email || '',
      phone: initialData.personalInfo?.phone || '',
      location: initialData.personalInfo?.location || '',
      linkedin: initialData.personalInfo?.linkedin || '',
      github: initialData.personalInfo?.github || '',
      portfolio: initialData.personalInfo?.portfolio || '',
      profilePhoto: initialData.personalInfo?.profilePhoto || '',
      socialLinks: Array.isArray(initialData.personalInfo?.socialLinks) ? initialData.personalInfo.socialLinks : []
    },
    careerObjective: initialData.careerObjective || '',
    summary: initialData.summary || '',
    skills: Array.isArray(initialData.skills) && initialData.skills.length > 0
      ? initialData.skills.map((s) => typeof s === 'string' ? { category: 'Technical Skills', items: s.split(',').map((i) => i.trim()).filter(Boolean) } : s)
      : [
          { category: 'Programming Languages', items: ['JavaScript', 'TypeScript', 'Python'] },
          { category: 'Frameworks & Libraries', items: ['React', 'Node.js', 'Express'] }
        ],
    experience: initialData.experience || [],
    internships: initialData.internships || [],
    education: initialData.education || [],
    projects: initialData.projects || [],
    certifications: initialData.certifications || [],
    achievements: initialData.achievements || [],
    languages: initialData.languages || [{ language: 'English', proficiency: 'Fluent' }],
    references: initialData.references || [],
    customSections: initialData.customSections || [],
    customization: {
      template: initialData.customization?.template || 'classic',
      font: initialData.customization?.font || 'helvetica',
      accentColor: initialData.customization?.accentColor || '#1769E0'
    },
    changeSummary: initialData.changeSummary || ''
  });

  const [validationError, setValidationError] = useState(null);

  // Notify parent of form changes for live preview
  useEffect(() => {
    if (onChange) {
      onChange(formData);
    }
  }, [formData]);

  const updateField = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const updatePersonalInfo = (field, value) => {
    setFormData((prev) => ({
      ...prev,
      personalInfo: {
        ...prev.personalInfo,
        [field]: value
      }
    }));
  };

  // --- Array Management Helpers ---
  const handleAddExperience = () => {
    setFormData((prev) => ({
      ...prev,
      experience: [
        ...prev.experience,
        {
          company: '',
          role: '',
          startDate: '',
          endDate: '',
          current: false,
          location: '',
          description: '',
          highlights: []
        }
      ]
    }));
  };

  const handleUpdateExperience = (idx, field, value) => {
    setFormData((prev) => {
      const exp = [...prev.experience];
      exp[idx] = { ...exp[idx], [field]: value };
      return { ...prev, experience: exp };
    });
  };

  const handleRemoveExperience = (idx) => {
    setFormData((prev) => ({
      ...prev,
      experience: prev.experience.filter((_, i) => i !== idx)
    }));
  };

  const handleAddEducation = () => {
    setFormData((prev) => ({
      ...prev,
      education: [
        ...prev.education,
        {
          institution: '',
          degree: '',
          fieldOfStudy: '',
          startDate: '',
          endDate: '',
          current: false,
          grade: '',
          location: ''
        }
      ]
    }));
  };

  const handleUpdateEducation = (idx, field, value) => {
    setFormData((prev) => {
      const edu = [...prev.education];
      edu[idx] = { ...edu[idx], [field]: value };
      return { ...prev, education: edu };
    });
  };

  const handleRemoveEducation = (idx) => {
    setFormData((prev) => ({
      ...prev,
      education: prev.education.filter((_, i) => i !== idx)
    }));
  };

  const handleAddProject = () => {
    setFormData((prev) => ({
      ...prev,
      projects: [
        ...prev.projects,
        {
          title: '',
          description: '',
          technologies: [],
          link: '',
          githubLink: ''
        }
      ]
    }));
  };

  const handleUpdateProject = (idx, field, value) => {
    setFormData((prev) => {
      const projs = [...prev.projects];
      projs[idx] = { ...projs[idx], [field]: value };
      return { ...prev, projects: projs };
    });
  };

  const handleRemoveProject = (idx) => {
    setFormData((prev) => ({
      ...prev,
      projects: prev.projects.filter((_, i) => i !== idx)
    }));
  };

  const handleAddSkillCategory = () => {
    setFormData((prev) => ({
      ...prev,
      skills: [...prev.skills, { category: '', items: [] }]
    }));
  };

  const handleUpdateSkillCategory = (idx, category, itemsStr) => {
    setFormData((prev) => {
      const skills = [...prev.skills];
      skills[idx] = {
        category,
        items: typeof itemsStr === 'string'
          ? itemsStr.split(',').map((i) => i.trim()).filter(Boolean)
          : itemsStr
      };
      return { ...prev, skills };
    });
  };

  const handleRemoveSkillCategory = (idx) => {
    setFormData((prev) => ({
      ...prev,
      skills: prev.skills.filter((_, i) => i !== idx)
    }));
  };

  const handleAddCertification = () => {
    setFormData((prev) => ({
      ...prev,
      certifications: [...prev.certifications, { name: '', issuer: '', issueDate: '', credentialUrl: '' }]
    }));
  };

  const handleUpdateCertification = (idx, field, value) => {
    setFormData((prev) => {
      const certs = [...prev.certifications];
      certs[idx] = { ...certs[idx], [field]: value };
      return { ...prev, certifications: certs };
    });
  };

  const handleRemoveCertification = (idx) => {
    setFormData((prev) => ({
      ...prev,
      certifications: prev.certifications.filter((_, i) => i !== idx)
    }));
  };

  const handleAddAchievement = () => {
    setFormData((prev) => ({
      ...prev,
      achievements: [...prev.achievements, { title: '', date: '', description: '' }]
    }));
  };

  const handleUpdateAchievement = (idx, field, value) => {
    setFormData((prev) => {
      const ach = [...prev.achievements];
      ach[idx] = { ...ach[idx], [field]: value };
      return { ...prev, achievements: ach };
    });
  };

  const handleRemoveAchievement = (idx) => {
    setFormData((prev) => ({
      ...prev,
      achievements: prev.achievements.filter((_, i) => i !== idx)
    }));
  };

  const handleAddLanguage = () => {
    setFormData((prev) => ({
      ...prev,
      languages: [...prev.languages, { language: '', proficiency: 'Fluent' }]
    }));
  };

  const handleUpdateLanguage = (idx, field, value) => {
    setFormData((prev) => {
      const langs = [...prev.languages];
      langs[idx] = { ...langs[idx], [field]: value };
      return { ...prev, languages: langs };
    });
  };

  const handleRemoveLanguage = (idx) => {
    setFormData((prev) => ({
      ...prev,
      languages: prev.languages.filter((_, i) => i !== idx)
    }));
  };

  const handleAddCustomSection = () => {
    setFormData((prev) => ({
      ...prev,
      customSections: [...prev.customSections, { heading: '', content: '' }]
    }));
  };

  const handleUpdateCustomSection = (idx, field, value) => {
    setFormData((prev) => {
      const customs = [...prev.customSections];
      customs[idx] = { ...customs[idx], [field]: value };
      return { ...prev, customSections: customs };
    });
  };

  const handleRemoveCustomSection = (idx) => {
    setFormData((prev) => ({
      ...prev,
      customSections: prev.customSections.filter((_, i) => i !== idx)
    }));
  };

  const handleAddInternship = () => {
    setFormData((prev) => ({
      ...prev,
      internships: [
        ...prev.internships,
        { company: '', role: '', startDate: '', endDate: '', current: false, location: '', description: '' }
      ]
    }));
  };
  const handleUpdateInternship = (idx, field, value) => {
    setFormData((prev) => {
      const next = [...prev.internships];
      next[idx] = { ...next[idx], [field]: value };
      return { ...prev, internships: next };
    });
  };
  const handleRemoveInternship = (idx) => {
    setFormData((prev) => ({ ...prev, internships: prev.internships.filter((_, i) => i !== idx) }));
  };

  const handleAddReference = () => {
    setFormData((prev) => ({
      ...prev,
      references: [...prev.references, { name: '', designation: '', organization: '', email: '', phone: '' }]
    }));
  };
  const handleUpdateReference = (idx, field, value) => {
    setFormData((prev) => {
      const next = [...prev.references];
      next[idx] = { ...next[idx], [field]: value };
      return { ...prev, references: next };
    });
  };
  const handleRemoveReference = (idx) => {
    setFormData((prev) => ({ ...prev, references: prev.references.filter((_, i) => i !== idx) }));
  };

  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setValidationError('Profile photo must be smaller than 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => updatePersonalInfo('profilePhoto', reader.result);
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    setValidationError(null);

    // Core validations
    if (!formData.title || !formData.title.trim()) {
      setValidationError('Resume title is required.');
      setActiveTab('basics');
      return;
    }
    if (!formData.personalInfo.fullName || !formData.personalInfo.fullName.trim()) {
      setValidationError('Candidate full name is required.');
      setActiveTab('basics');
      return;
    }
    const emailTrimmed = (formData.personalInfo.email || '').trim();
    if (!emailTrimmed || !EMAIL_REGEX.test(emailTrimmed)) {
      setValidationError('A valid contact email address is required.');
      setActiveTab('basics');
      return;
    }

    // Sub-section validations so required fields never reach MongoDB incomplete
    for (let i = 0; i < formData.experience.length; i++) {
      const exp = formData.experience[i];
      if (!exp.role?.trim() || !exp.company?.trim()) {
        setValidationError(`Experience #${i + 1} requires both a Job Title and Company Name.`);
        setActiveTab('experience');
        return;
      }
    }
    for (let i = 0; i < formData.education.length; i++) {
      const edu = formData.education[i];
      if (!edu.institution?.trim() || !edu.degree?.trim()) {
        setValidationError(`Education #${i + 1} requires both Institution and Degree.`);
        setActiveTab('education');
        return;
      }
    }
    for (let i = 0; i < formData.projects.length; i++) {
      if (!formData.projects[i].title?.trim()) {
        setValidationError(`Project #${i + 1} requires a Project Title.`);
        setActiveTab('projects');
        return;
      }
    }
    for (let i = 0; i < formData.certifications.length; i++) {
      if (!formData.certifications[i].name?.trim()) {
        setValidationError(`Certification #${i + 1} requires a Certification Name.`);
        setActiveTab('certifications');
        return;
      }
    }
    for (let i = 0; i < formData.achievements.length; i++) {
      if (!formData.achievements[i].title?.trim()) {
        setValidationError(`Achievement #${i + 1} requires an Award/Honor Title.`);
        setActiveTab('achievements');
        return;
      }
    }
    for (let i = 0; i < formData.languages.length; i++) {
      if (!formData.languages[i].language?.trim()) {
        setValidationError(`Language #${i + 1} requires a language name.`);
        setActiveTab('languages');
        return;
      }
    }
    for (let i = 0; i < formData.customSections.length; i++) {
      if (!formData.customSections[i].heading?.trim()) {
        setValidationError(`Custom Section #${i + 1} requires a Section Heading.`);
        setActiveTab('custom');
        return;
      }
    }

    if (isEditing) {
      const confirmed = window.confirm(
        'Saving changes will increment this resume to a new version.\n\nNote: In accordance with UPVANTA security policy, every newly created resume version requires a separate ₹50 payment to unlock its ATS PDF.\n\nDo you wish to proceed?'
      );
      if (!confirmed) return;
    }

    onSave(formData);
  };

  return (
    <div className="resume-editor-container">
      {/* Top Bar */}
      <div className="resume-editor-topbar">
        <button type="button" className="btn-outline" onClick={onCancel} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem' }}>
          <ArrowLeft size={16} />
          <span>{t('resumes.backToResumes')}</span>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {isEditing && onViewHistory && (
            <button
              type="button"
              className="btn-outline"
              onClick={onViewHistory}
              style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem' }}
            >
              <History size={15} />
              <span>{t('resumes.versionHistoryBtn')}</span>
            </button>
          )}
          <button
            type="button"
            className="btn-primary"
            onClick={handleSubmit}
            disabled={saving}
            style={{ width: 'auto', display: 'flex', alignItems: 'center', gap: '6px', backgroundColor: '#6366f1', padding: '9px 16px', fontSize: '0.88rem' }}
          >
            <Save size={16} />
            <span>{saving ? t('resumes.savingBtn') : isEditing ? t('resumes.saveNewVersionBtn') : t('resumes.createResumeBtn')}</span>
          </button>
        </div>
      </div>

      {validationError && (
        <div style={{ margin: '14px 20px 0', padding: '10px 14px', background: 'var(--error-bg)', border: '1px solid var(--error-red)', borderRadius: '8px', color: '#fca5a5', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} />
          <span>{validationError}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="resume-section-tabs">
        {SECTIONS.map((sec) => {
          const Icon = sec.icon;
          const isActive = activeTab === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              className={`resume-section-tab ${isActive ? 'active' : ''}`}
              onClick={() => setActiveTab(sec.id)}
            >
              <Icon size={14} />
              <span>{SECTION_LABELS[sec.id] || sec.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Panels */}
      <div className="resume-editor-form">
        {/* 1. Basics & Personal Info */}
        {activeTab === 'basics' && (
          <div className="editor-panel">
            <h3 className="editor-panel-title">Resume Information & Target Role</h3>
            <div className="form-grid-2">
              <div className="form-group">
                <label>Resume Title *</label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => updateField('title', e.target.value)}
                  placeholder="e.g. Senior Backend Engineer"
                  required
                />
              </div>
              <div className="form-group">
                <label>Target Role / Subtitle</label>
                <input
                  type="text"
                  value={formData.targetRole}
                  onChange={(e) => updateField('targetRole', e.target.value)}
                  placeholder="e.g. Lead Software Architect"
                />
              </div>
            </div>

            <div className="form-group" style={{ marginTop: '10px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={formData.isDefault}
                  onChange={(e) => updateField('isDefault', e.target.checked)}
                  style={{ width: '16px', height: '16px', accentColor: '#6366f1' }}
                />
                <span style={{ fontSize: '0.85rem', color: 'var(--text-primary)' }}>Set as my default resume</span>
              </label>
            </div>

            {isEditing && (
              <div className="form-group" style={{ marginTop: '16px', padding: '12px', background: 'var(--bg-elevated)', borderRadius: '8px' }}>
                <label style={{ fontSize: '0.85rem', color: '#818cf8', fontWeight: 600 }}>Change Summary for New Version</label>
                <input
                  type="text"
                  value={formData.changeSummary}
                  onChange={(e) => updateField('changeSummary', e.target.value)}
                  placeholder="e.g. Updated work experience and promoted to Lead"
                  style={{ marginTop: '6px' }}
                />
              </div>
            )}

            <h3 className="editor-panel-title" style={{ marginTop: '24px' }}>Personal Contact Information</h3>
            <div className="form-grid-2">
              <div className="form-group">
                <label>Full Name *</label>
                <input
                  type="text"
                  value={formData.personalInfo.fullName}
                  onChange={(e) => updatePersonalInfo('fullName', e.target.value)}
                  placeholder="John Doe"
                  required
                />
              </div>
              <div className="form-group">
                <label>Email Address *</label>
                <input
                  type="email"
                  value={formData.personalInfo.email}
                  onChange={(e) => updatePersonalInfo('email', e.target.value)}
                  placeholder="johndoe@example.com"
                  required
                />
              </div>
              <div className="form-group">
                <label>Phone Number</label>
                <input
                  type="text"
                  value={formData.personalInfo.phone}
                  onChange={(e) => updatePersonalInfo('phone', e.target.value)}
                  placeholder="+91 9876543210"
                />
              </div>
              <div className="form-group">
                <label>Location</label>
                <input
                  type="text"
                  value={formData.personalInfo.location}
                  onChange={(e) => updatePersonalInfo('location', e.target.value)}
                  placeholder="Bangalore, India"
                />
              </div>
              <div className="form-group">
                <label>LinkedIn URL</label>
                <input
                  type="text"
                  value={formData.personalInfo.linkedin}
                  onChange={(e) => updatePersonalInfo('linkedin', e.target.value)}
                  placeholder="https://linkedin.com/in/username"
                />
              </div>
              <div className="form-group">
                <label>GitHub URL</label>
                <input
                  type="text"
                  value={formData.personalInfo.github}
                  onChange={(e) => updatePersonalInfo('github', e.target.value)}
                  placeholder="https://github.com/username"
                />
              </div>
              <div className="form-group">
                <label>Portfolio / Website</label>
                <input
                  type="text"
                  value={formData.personalInfo.portfolio}
                  onChange={(e) => updatePersonalInfo('portfolio', e.target.value)}
                  placeholder="https://myportfolio.dev"
                />
              </div>
              <div className="form-group">
                <label>Profile Photo (Optional, max 2MB)</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handlePhotoSelect} style={{ flex: 1 }} />
                  {formData.personalInfo.profilePhoto && (
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => updatePersonalInfo('profilePhoto', '')}
                      style={{ fontSize: '0.78rem', padding: '5px 8px' }}
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border-color)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <label style={{ fontWeight: 600, fontSize: '0.88rem' }}>Additional Social Links</label>
                <button
                  type="button"
                  className="btn-outline"
                  style={{ fontSize: '0.76rem', padding: '4px 10px' }}
                  onClick={() =>
                    updatePersonalInfo('socialLinks', [
                      ...(formData.personalInfo.socialLinks || []),
                      { platform: '', url: '' }
                    ])
                  }
                >
                  + Add Social Link
                </button>
              </div>
              {(formData.personalInfo.socialLinks || []).map((sLink, sIdx) => (
                <div key={sIdx} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <input
                    type="text"
                    value={sLink.platform || ''}
                    placeholder="Platform (e.g. LeetCode)"
                    onChange={(e) => {
                      const next = [...formData.personalInfo.socialLinks];
                      next[sIdx] = { ...next[sIdx], platform: e.target.value };
                      updatePersonalInfo('socialLinks', next);
                    }}
                    style={{ flex: 1 }}
                  />
                  <input
                    type="text"
                    value={sLink.url || ''}
                    placeholder="https://..."
                    onChange={(e) => {
                      const next = [...formData.personalInfo.socialLinks];
                      next[sIdx] = { ...next[sIdx], url: e.target.value };
                      updatePersonalInfo('socialLinks', next);
                    }}
                    style={{ flex: 2 }}
                  />
                  <button
                    type="button"
                    className="btn-icon-danger"
                    onClick={() =>
                      updatePersonalInfo(
                        'socialLinks',
                        formData.personalInfo.socialLinks.filter((_, i) => i !== sIdx)
                      )
                    }
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border-color)' }}>
              <h3 className="editor-panel-title" style={{ marginBottom: 10 }}>Template, Font & Color Customization</h3>
              <div className="form-grid-2">
                <div className="form-group">
                  <label>ATS Template Layout</label>
                  <select
                    value={formData.customization?.template || 'classic'}
                    onChange={(e) =>
                      updateField('customization', { ...(formData.customization || {}), template: e.target.value })
                    }
                    style={{ padding: '10px', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-primary)', borderRadius: 6 }}
                  >
                    <option value="classic">Classic Centered ATS</option>
                    <option value="modern">Modern Left-Aligned Accent</option>
                    <option value="minimal">Minimalist Clean Print</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Resume Typography</label>
                  <select
                    value={formData.customization?.font || 'helvetica'}
                    onChange={(e) =>
                      updateField('customization', { ...(formData.customization || {}), font: e.target.value })
                    }
                    style={{ padding: '10px', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-primary)', borderRadius: 6 }}
                  >
                    <option value="helvetica">Helvetica / Sans-Serif (Modern ATS)</option>
                    <option value="times">Times New Roman / Serif (Academic)</option>
                    <option value="courier">Courier / Monospace (Technical)</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Accent Color</label>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
                    {['#1769E0', '#172033', '#0F766E', '#6D28D9', '#B91C1C'].map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() =>
                          updateField('customization', { ...(formData.customization || {}), accentColor: hex })
                        }
                        aria-label={`Select color ${hex}`}
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: '50%',
                          background: hex,
                          border: formData.customization?.accentColor === hex ? '3px solid #172033' : '1px solid var(--border-color)',
                          cursor: 'pointer'
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. Career Objective & Professional Summary */}
        {activeTab === 'summary' && (
          <div className="editor-panel">
            <h3 className="editor-panel-title">Career Objective</h3>
            <p className="editor-panel-sub">
              Optional 1–2 sentence objective stating the exact internship or role you are targeting.
            </p>
            <div className="form-group" style={{ marginBottom: 18 }}>
              <textarea
                rows={3}
                value={formData.careerObjective}
                onChange={(e) => updateField('careerObjective', e.target.value)}
                placeholder="Seeking a software engineering internship to apply full-stack React & Node.js skills..."
                maxLength={2000}
              />
            </div>

            <h3 className="editor-panel-title">Professional Summary</h3>
            <p className="editor-panel-sub">
              A 3–4 sentence executive summary highlighting your core skills, years of experience, and career achievements.
            </p>
            <div className="form-group">
              <textarea
                rows={7}
                value={formData.summary}
                onChange={(e) => updateField('summary', e.target.value)}
                placeholder="Software engineer with 5+ years of experience specializing in high-throughput distributed systems..."
                maxLength={2000}
              />
              <div style={{ textAlign: 'right', fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                {formData.summary.length} / 2000 characters
              </div>
            </div>
          </div>
        )}

        {/* 3. Technical Skills */}
        {activeTab === 'skills' && (
          <div className="editor-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <h3 className="editor-panel-title" style={{ margin: 0 }}>Technical Skills</h3>
                <p className="editor-panel-sub">Group your skills by category (e.g. Languages, Frameworks, Cloud).</p>
              </div>
              <button type="button" className="btn-outline" onClick={handleAddSkillCategory} style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.8rem' }}>
                <Plus size={14} /> Add Category
              </button>
            </div>

            {formData.skills.map((group, idx) => (
              <div key={idx} className="card-item-entry">
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '8px' }}>
                  <input
                    type="text"
                    value={group.category || ''}
                    onChange={(e) => handleUpdateSkillCategory(idx, e.target.value, group.items || [])}
                    placeholder="Category (e.g. Languages)"
                    style={{ flex: 1, fontWeight: 600 }}
                  />
                  <button type="button" className="btn-icon-danger" onClick={() => handleRemoveSkillCategory(idx)}>
                    <Trash2 size={16} />
                  </button>
                </div>
                <CommaSeparatedInput
                  value={group.items}
                  onChangeArray={(arr) => handleUpdateSkillCategory(idx, group.category, arr)}
                  placeholder="Comma-separated items (e.g. JavaScript, Python, Go)"
                />
              </div>
            ))}
          </div>
        )}

        {/* 4. Work Experience */}
        {activeTab === 'experience' && (
          <div className="editor-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <h3 className="editor-panel-title" style={{ margin: 0 }}>Work Experience</h3>
                <p className="editor-panel-sub">Add your professional work history in reverse chronological order.</p>
              </div>
              <button type="button" className="btn-outline" onClick={handleAddExperience} style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.8rem' }}>
                <Plus size={14} /> Add Experience
              </button>
            </div>

            {formData.experience.length === 0 && (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', border: '1px dashed var(--border-color)', borderRadius: '8px' }}>
                No experience entries added yet. Click "+ Add Experience" to begin.
              </div>
            )}

            {formData.experience.map((exp, idx) => (
              <div key={idx} className="card-item-entry">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <strong style={{ color: 'var(--text-primary)', fontSize: '0.95rem' }}>Position #{idx + 1}</strong>
                  <button type="button" className="btn-icon-danger" onClick={() => handleRemoveExperience(idx)}>
                    <Trash2 size={16} />
                  </button>
                </div>
                <div className="form-grid-2">
                  <div className="form-group">
                    <label>Job Title / Role *</label>
                    <input
                      type="text"
                      value={exp.role || ''}
                      onChange={(e) => handleUpdateExperience(idx, 'role', e.target.value)}
                      placeholder="Senior Full Stack Engineer"
                    />
                  </div>
                  <div className="form-group">
                    <label>Company Name *</label>
                    <input
                      type="text"
                      value={exp.company || ''}
                      onChange={(e) => handleUpdateExperience(idx, 'company', e.target.value)}
                      placeholder="Acme Cloud Technologies"
                    />
                  </div>
                  <div className="form-group">
                    <label>Location</label>
                    <input
                      type="text"
                      value={exp.location || ''}
                      onChange={(e) => handleUpdateExperience(idx, 'location', e.target.value)}
                      placeholder="Bangalore, India"
                    />
                  </div>
                  <div className="form-group">
                    <label>Start Date</label>
                    <input
                      type="text"
                      value={exp.startDate || ''}
                      onChange={(e) => handleUpdateExperience(idx, 'startDate', e.target.value)}
                      placeholder="e.g. Jun 2021"
                    />
                  </div>
                  <div className="form-group">
                    <label>End Date</label>
                    <input
                      type="text"
                      value={exp.endDate || ''}
                      disabled={exp.current}
                      onChange={(e) => handleUpdateExperience(idx, 'endDate', e.target.value)}
                      placeholder={exp.current ? 'Present' : 'e.g. May 2023'}
                    />
                  </div>
                  <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '24px' }}>
                    <input
                      type="checkbox"
                      checked={exp.current || false}
                      onChange={(e) => handleUpdateExperience(idx, 'current', e.target.checked)}
                      id={`curr-${idx}`}
                      style={{ accentColor: '#6366f1' }}
                    />
                    <label htmlFor={`curr-${idx}`} style={{ margin: 0, cursor: 'pointer' }}>I currently work here</label>
                  </div>
                </div>
                <div className="form-group" style={{ marginTop: '10px' }}>
                  <label>Description & Achievements</label>
                  <textarea
                    rows={4}
                    value={exp.description || ''}
                    onChange={(e) => handleUpdateExperience(idx, 'description', e.target.value)}
                    placeholder="Led development of scalable microservices, reduced API latency by 45%..."
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 5. Internships */}
        {activeTab === 'internships' && (
          <div className="editor-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <h3 className="editor-panel-title" style={{ margin: 0 }}>Internships</h3>
                <p className="editor-panel-sub">Highlight your internship training, summer fellowships, and industrial projects.</p>
              </div>
              <button type="button" className="btn-outline" onClick={handleAddInternship} style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.8rem' }}>
                <Plus size={14} /> Add Internship
              </button>
            </div>
            {formData.internships.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', border: '1px dashed var(--border-color)', borderRadius: 10, color: 'var(--text-muted)' }}>
                No internships added yet. Click "+ Add Internship" above.
              </div>
            ) : (
              formData.internships.map((intern, idx) => (
                <div key={idx} className="card-item-entry">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <strong style={{ color: 'var(--text-primary)' }}>Internship #{idx + 1}</strong>
                    <button type="button" className="btn-icon-danger" onClick={() => handleRemoveInternship(idx)}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <div className="form-grid-2">
                    <div className="form-group">
                      <label>Role / Track *</label>
                      <input type="text" value={intern.role || ''} onChange={(e) => handleUpdateInternship(idx, 'role', e.target.value)} placeholder="Frontend Intern" />
                    </div>
                    <div className="form-group">
                      <label>Company / Organization *</label>
                      <input type="text" value={intern.company || ''} onChange={(e) => handleUpdateInternship(idx, 'company', e.target.value)} placeholder="Acme Tech" />
                    </div>
                    <div className="form-group">
                      <label>Start Date</label>
                      <input type="text" value={intern.startDate || ''} onChange={(e) => handleUpdateInternship(idx, 'startDate', e.target.value)} placeholder="May 2025" />
                    </div>
                    <div className="form-group">
                      <label>End Date</label>
                      <input type="text" value={intern.endDate || ''} onChange={(e) => handleUpdateInternship(idx, 'endDate', e.target.value)} placeholder="Aug 2025" />
                    </div>
                  </div>
                  <div className="form-group" style={{ marginTop: 10 }}>
                    <label>Work & Outcomes</label>
                    <textarea rows={3} value={intern.description || ''} onChange={(e) => handleUpdateInternship(idx, 'description', e.target.value)} placeholder="Built responsive dashboards and reduced page load latency..." />
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* 5. Education */}
        {activeTab === 'education' && (
          <div className="editor-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <h3 className="editor-panel-title" style={{ margin: 0 }}>Education</h3>
                <p className="editor-panel-sub">List your degrees, universities, and academic accomplishments.</p>
              </div>
              <button type="button" className="btn-outline" onClick={handleAddEducation} style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.8rem' }}>
                <Plus size={14} /> Add Education
              </button>
            </div>

            {formData.education.map((edu, idx) => (
              <div key={idx} className="card-item-entry">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <strong style={{ color: 'var(--text-primary)' }}>Education #{idx + 1}</strong>
                  <button type="button" className="btn-icon-danger" onClick={() => handleRemoveEducation(idx)}>
                    <Trash2 size={16} />
                  </button>
                </div>
                <div className="form-grid-2">
                  <div className="form-group">
                    <label>Institution / University *</label>
                    <input
                      type="text"
                      value={edu.institution || ''}
                      onChange={(e) => handleUpdateEducation(idx, 'institution', e.target.value)}
                      placeholder="e.g. Stanford University"
                    />
                  </div>
                  <div className="form-group">
                    <label>Degree *</label>
                    <input
                      type="text"
                      value={edu.degree || ''}
                      onChange={(e) => handleUpdateEducation(idx, 'degree', e.target.value)}
                      placeholder="e.g. Bachelor of Science"
                    />
                  </div>
                  <div className="form-group">
                    <label>Field of Study</label>
                    <input
                      type="text"
                      value={edu.fieldOfStudy || ''}
                      onChange={(e) => handleUpdateEducation(idx, 'fieldOfStudy', e.target.value)}
                      placeholder="Computer Science"
                    />
                  </div>
                  <div className="form-group">
                    <label>Grade / CGPA</label>
                    <input
                      type="text"
                      value={edu.grade || ''}
                      onChange={(e) => handleUpdateEducation(idx, 'grade', e.target.value)}
                      placeholder="e.g. 3.9 GPA or 8.5 CGPA"
                    />
                  </div>
                  <div className="form-group">
                    <label>Start Date</label>
                    <input
                      type="text"
                      value={edu.startDate || ''}
                      onChange={(e) => handleUpdateEducation(idx, 'startDate', e.target.value)}
                      placeholder="e.g. 2017"
                    />
                  </div>
                  <div className="form-group">
                    <label>End Date (or Expected)</label>
                    <input
                      type="text"
                      value={edu.endDate || ''}
                      onChange={(e) => handleUpdateEducation(idx, 'endDate', e.target.value)}
                      placeholder="e.g. 2021"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 6. Projects */}
        {activeTab === 'projects' && (
          <div className="editor-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <h3 className="editor-panel-title" style={{ margin: 0 }}>Key Projects</h3>
                <p className="editor-panel-sub">Showcase technical projects, open-source repositories, and demos.</p>
              </div>
              <button type="button" className="btn-outline" onClick={handleAddProject} style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.8rem' }}>
                <Plus size={14} /> Add Project
              </button>
            </div>

            {formData.projects.map((proj, idx) => (
              <div key={idx} className="card-item-entry">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <strong style={{ color: 'var(--text-primary)' }}>Project #{idx + 1}</strong>
                  <button type="button" className="btn-icon-danger" onClick={() => handleRemoveProject(idx)}>
                    <Trash2 size={16} />
                  </button>
                </div>
                <div className="form-grid-2">
                  <div className="form-group">
                    <label>Project Title *</label>
                    <input
                      type="text"
                      value={proj.title || ''}
                      onChange={(e) => handleUpdateProject(idx, 'title', e.target.value)}
                      placeholder="e.g. Distributed Consensus Engine"
                    />
                  </div>
                  <div className="form-group">
                    <label>Technologies Used (comma-separated)</label>
                    <CommaSeparatedInput
                      value={proj.technologies}
                      onChangeArray={(arr) => handleUpdateProject(idx, 'technologies', arr)}
                      placeholder="e.g. Go, Raft, Docker, gRPC"
                    />
                  </div>
                  <div className="form-group">
                    <label>Live Demo URL</label>
                    <input
                      type="text"
                      value={proj.link || ''}
                      onChange={(e) => handleUpdateProject(idx, 'link', e.target.value)}
                      placeholder="https://myproject.dev"
                    />
                  </div>
                  <div className="form-group">
                    <label>GitHub Repository URL</label>
                    <input
                      type="text"
                      value={proj.githubLink || ''}
                      onChange={(e) => handleUpdateProject(idx, 'githubLink', e.target.value)}
                      placeholder="https://github.com/user/project"
                    />
                  </div>
                </div>
                <div className="form-group" style={{ marginTop: '10px' }}>
                  <label>Project Description</label>
                  <textarea
                    rows={3}
                    value={proj.description || ''}
                    onChange={(e) => handleUpdateProject(idx, 'description', e.target.value)}
                    placeholder="Engineered a fault-tolerant message streaming pipeline..."
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 7. Certifications */}
        {activeTab === 'certifications' && (
          <div className="editor-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 className="editor-panel-title" style={{ margin: 0 }}>Certifications</h3>
              <button type="button" className="btn-outline" onClick={handleAddCertification} style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.8rem' }}>
                <Plus size={14} /> Add Certification
              </button>
            </div>
            {formData.certifications.map((cert, idx) => (
              <div key={idx} className="card-item-entry">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <strong style={{ color: 'var(--text-primary)' }}>Certification #{idx + 1}</strong>
                  <button type="button" className="btn-icon-danger" onClick={() => handleRemoveCertification(idx)}>
                    <Trash2 size={16} />
                  </button>
                </div>
                <div className="form-grid-2">
                  <div className="form-group">
                    <label>Certification Name *</label>
                    <input
                      type="text"
                      value={cert.name || ''}
                      onChange={(e) => handleUpdateCertification(idx, 'name', e.target.value)}
                      placeholder="AWS Solutions Architect Associate"
                    />
                  </div>
                  <div className="form-group">
                    <label>Issuer</label>
                    <input
                      type="text"
                      value={cert.issuer || ''}
                      onChange={(e) => handleUpdateCertification(idx, 'issuer', e.target.value)}
                      placeholder="Amazon Web Services"
                    />
                  </div>
                  <div className="form-group">
                    <label>Issue Date</label>
                    <input
                      type="text"
                      value={cert.issueDate || ''}
                      onChange={(e) => handleUpdateCertification(idx, 'issueDate', e.target.value)}
                      placeholder="e.g. Jan 2023"
                    />
                  </div>
                  <div className="form-group">
                    <label>Credential URL</label>
                    <input
                      type="text"
                      value={cert.credentialUrl || ''}
                      onChange={(e) => handleUpdateCertification(idx, 'credentialUrl', e.target.value)}
                      placeholder="https://credly.com/..."
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 8. Achievements */}
        {activeTab === 'achievements' && (
          <div className="editor-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 className="editor-panel-title" style={{ margin: 0 }}>Honors & Achievements</h3>
              <button type="button" className="btn-outline" onClick={handleAddAchievement} style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.8rem' }}>
                <Plus size={14} /> Add Achievement
              </button>
            </div>
            {formData.achievements.map((ach, idx) => (
              <div key={idx} className="card-item-entry">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <strong style={{ color: 'var(--text-primary)' }}>Achievement #{idx + 1}</strong>
                  <button type="button" className="btn-icon-danger" onClick={() => handleRemoveAchievement(idx)}>
                    <Trash2 size={16} />
                  </button>
                </div>
                <div className="form-grid-2">
                  <div className="form-group">
                    <label>Award / Honor Title *</label>
                    <input
                      type="text"
                      value={ach.title || ''}
                      onChange={(e) => handleUpdateAchievement(idx, 'title', e.target.value)}
                      placeholder="e.g. National Hackathon Winner"
                    />
                  </div>
                  <div className="form-group">
                    <label>Date</label>
                    <input
                      type="text"
                      value={ach.date || ''}
                      onChange={(e) => handleUpdateAchievement(idx, 'date', e.target.value)}
                      placeholder="e.g. Nov 2022"
                    />
                  </div>
                </div>
                <div className="form-group" style={{ marginTop: '8px' }}>
                  <label>Description</label>
                  <input
                    type="text"
                    value={ach.description || ''}
                    onChange={(e) => handleUpdateAchievement(idx, 'description', e.target.value)}
                    placeholder="Ranked 1st among 500 competing teams"
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 9. Languages */}
        {activeTab === 'languages' && (
          <div className="editor-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 className="editor-panel-title" style={{ margin: 0 }}>Languages</h3>
              <button type="button" className="btn-outline" onClick={handleAddLanguage} style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.8rem' }}>
                <Plus size={14} /> Add Language
              </button>
            </div>
            {formData.languages.map((lang, idx) => (
              <div key={idx} className="card-item-entry" style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                <input
                  type="text"
                  value={lang.language || ''}
                  onChange={(e) => handleUpdateLanguage(idx, 'language', e.target.value)}
                  placeholder="Language (e.g. English)"
                  style={{ flex: 1.5 }}
                />
                <select
                  value={lang.proficiency || 'Fluent'}
                  onChange={(e) => handleUpdateLanguage(idx, 'proficiency', e.target.value)}
                  style={{ flex: 1, padding: '10px', background: 'var(--bg-surface)', border: '1px solid var(--border-color)', color: 'var(--text-primary)', borderRadius: '6px' }}
                >
                  <option value="Native">Native</option>
                  <option value="Fluent">Fluent</option>
                  <option value="Professional">Professional</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Basic">Basic</option>
                </select>
                <button type="button" className="btn-icon-danger" onClick={() => handleRemoveLanguage(idx)}>
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* 10. References */}
        {activeTab === 'references' && (
          <div className="editor-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <h3 className="editor-panel-title" style={{ margin: 0 }}>References</h3>
                <p className="editor-panel-sub">Add academic mentors or professional supervisors.</p>
              </div>
              <button type="button" className="btn-outline" onClick={handleAddReference} style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.8rem' }}>
                <Plus size={14} /> Add Reference
              </button>
            </div>
            {formData.references.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', border: '1px dashed var(--border-color)', borderRadius: 10, color: 'var(--text-muted)' }}>
                No references added yet. Click "+ Add Reference" above.
              </div>
            ) : (
              formData.references.map((ref, idx) => (
                <div key={idx} className="card-item-entry">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <strong style={{ color: 'var(--text-primary)' }}>Reference #{idx + 1}</strong>
                    <button type="button" className="btn-icon-danger" onClick={() => handleRemoveReference(idx)}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <div className="form-grid-2">
                    <div className="form-group">
                      <label>Name *</label>
                      <input type="text" value={ref.name || ''} onChange={(e) => handleUpdateReference(idx, 'name', e.target.value)} placeholder="Dr. Priya Nair" />
                    </div>
                    <div className="form-group">
                      <label>Designation</label>
                      <input type="text" value={ref.designation || ''} onChange={(e) => handleUpdateReference(idx, 'designation', e.target.value)} placeholder="Engineering Manager" />
                    </div>
                    <div className="form-group">
                      <label>Organization</label>
                      <input type="text" value={ref.organization || ''} onChange={(e) => handleUpdateReference(idx, 'organization', e.target.value)} placeholder="IIT / Enterprise Corp" />
                    </div>
                    <div className="form-group">
                      <label>Email or Phone</label>
                      <input type="text" value={ref.email || ''} onChange={(e) => handleUpdateReference(idx, 'email', e.target.value)} placeholder="mentor@university.edu" />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* 11. Custom Sections */}
        {activeTab === 'custom' && (
          <div className="editor-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <h3 className="editor-panel-title" style={{ margin: 0 }}>Custom Sections</h3>
                <p className="editor-panel-sub">Add any additional sections (e.g. Publications, Volunteer Work, Patents).</p>
              </div>
              <button type="button" className="btn-outline" onClick={handleAddCustomSection} style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.8rem' }}>
                <Plus size={14} /> Add Section
              </button>
            </div>
            {formData.customSections.map((sec, idx) => (
              <div key={idx} className="card-item-entry">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <input
                    type="text"
                    value={sec.heading || ''}
                    onChange={(e) => handleUpdateCustomSection(idx, 'heading', e.target.value)}
                    placeholder="Section Heading (e.g. Publications)"
                    style={{ fontWeight: 600, flex: 1 }}
                  />
                  <button type="button" className="btn-icon-danger" onClick={() => handleRemoveCustomSection(idx)} style={{ marginLeft: '10px' }}>
                    <Trash2 size={16} />
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={sec.content || ''}
                  onChange={(e) => handleUpdateCustomSection(idx, 'content', e.target.value)}
                  placeholder="Details and bullet items for this section..."
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
