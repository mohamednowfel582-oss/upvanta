import React, { useState } from 'react';
import { Download, Printer, ShieldCheck, Sparkles, AlertCircle, CheckCircle } from 'lucide-react';
import { resumeAPI } from '../../services/api';
import { useLanguage } from '../../context/LanguageContext';

export const LiveResumePreview = ({
  resumeData,
  resumeId,
  currentVersion = 1,
  paidVersions = [],
  onTriggerUnlock,
  onNotify
}) => {
  const { t } = useLanguage();
  const [downloading, setDownloading] = useState(false);
  const [downloadMsg, setDownloadMsg] = useState(null);

  const pInfo = resumeData?.personalInfo || {};
  const isPaid = Array.isArray(paidVersions) && paidVersions.includes(currentVersion);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadClick = async () => {
    if (!resumeId) {
      if (onNotify) {
        onNotify('error', 'Please save the resume first before generating the PDF.');
      }
      return;
    }

    if (!isPaid) {
      // Trigger OTP verification and payment modal in parent
      onTriggerUnlock(currentVersion);
      return;
    }

    // Already paid! Directly download PDF
    try {
      setDownloading(true);
      setDownloadMsg(null);
      await resumeAPI.downloadPDF(resumeId, currentVersion);
      setDownloadMsg('PDF downloaded successfully!');
      setTimeout(() => setDownloadMsg(null), 3500);
    } catch (err) {
      if (err.status === 402 || err.code === 'PAYMENT_REQUIRED') {
        onTriggerUnlock(currentVersion);
      } else if (onNotify) {
        onNotify('error', err.message || 'Failed to download PDF.');
      }
    } finally {
      setDownloading(false);
    }
  };

  const contactItems = [];
  if (pInfo.email) contactItems.push(pInfo.email);
  if (pInfo.phone) contactItems.push(pInfo.phone);
  if (pInfo.location) contactItems.push(pInfo.location);
  if (pInfo.linkedin) contactItems.push(pInfo.linkedin.replace(/^https?:\/\/(www\.)?/, ''));
  if (pInfo.github) contactItems.push(pInfo.github.replace(/^https?:\/\/(www\.)?/, ''));
  if (pInfo.portfolio) contactItems.push(pInfo.portfolio.replace(/^https?:\/\/(www\.)?/, ''));
  if (Array.isArray(pInfo.socialLinks)) {
    pInfo.socialLinks.forEach((s) => {
      if (s && s.url) contactItems.push(`${s.platform ? s.platform + ': ' : ''}${String(s.url).replace(/^https?:\/\/(www\.)?/, '')}`);
    });
  }

  const custom = resumeData?.customization || {};
  const templateStyle = custom.template || 'classic';
  const accentColor = custom.accentColor || '#1769E0';
  const fontCss =
    custom.font === 'times'
      ? 'Georgia, "Times New Roman", serif'
      : custom.font === 'courier'
      ? '"Courier New", Courier, monospace'
      : "'Helvetica Neue', Helvetica, Arial, sans-serif";

  return (
    <div className="resume-preview-container">
      {/* Top Controls Bar */}
      <div className="resume-preview-toolbar no-print">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#f1f1f1' }}>
            {t('resumes.livePreviewTitle')}
          </span>
          <span style={{ fontSize: '0.75rem', background: 'var(--bg-elevated)', color: 'var(--text-secondary)', padding: '2px 8px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
            v{currentVersion}
          </span>
          {isPaid ? (
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem', background: 'rgba(43, 166, 64, 0.15)', color: '#4ade80', padding: '2px 8px', borderRadius: '12px' }}>
              <CheckCircle size={12} />
              <span>{t('resumes.unlockedBadge')}</span>
            </span>
          ) : (
            <span style={{ fontSize: '0.75rem', background: 'rgba(255, 0, 51, 0.15)', color: '#ff6685', padding: '2px 8px', borderRadius: '12px' }}>
              {t('resumes.payToUnlockBadge')}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className="btn-outline"
            onClick={handlePrint}
            style={{ padding: '6px 12px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '5px' }}
            title={t('resumes.printBtn')}
          >
            <Printer size={14} />
            <span>{t('resumes.printBtn')}</span>
          </button>

          <button
            type="button"
            className="btn-primary"
            onClick={handleDownloadClick}
            disabled={downloading}
            style={{
              padding: '6px 14px',
              fontSize: '0.8rem',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: isPaid ? '#2ba640' : '#6366f1'
            }}
          >
            <Download size={14} />
            <span>
              {downloading
                ? t('resumes.downloadingPdf')
                : isPaid
                ? t('resumes.downloadAtsPdfBtn')
                : t('resumes.unlockPdfPriceBtn')}
            </span>
          </button>
        </div>
      </div>

      {downloadMsg && (
        <div className="no-print" style={{ margin: '8px 16px 0', padding: '8px 12px', background: 'rgba(43, 166, 64, 0.15)', border: '1px solid #2ba640', borderRadius: '6px', color: '#4ade80', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <CheckCircle size={14} />
          <span>{downloadMsg}</span>
        </div>
      )}

      {/* Sheet Simulation (Letter/A4 single column ATS format) */}
      <div
        className={`resume-paper printable-resume template-${templateStyle}`}
        style={{ fontFamily: fontCss, '--resume-accent': accentColor }}
      >
        {/* Candidate Header */}
        <header
          className="ats-header"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: templateStyle === 'modern' ? 'space-between' : 'center',
            gap: 16,
            borderBottom: `2px solid ${accentColor}`,
            paddingBottom: 12,
            textAlign: templateStyle === 'modern' ? 'left' : 'center'
          }}
        >
          <div style={{ flex: 1 }}>
            <h1 className="ats-name" style={{ color: templateStyle === 'minimal' ? '#111111' : accentColor }}>
              {pInfo.fullName || 'Candidate Name'}
            </h1>
            {(resumeData?.targetRole || resumeData?.title) && (
              <div className="ats-target-role">
                {resumeData.targetRole || resumeData.title}
              </div>
            )}
            {contactItems.length > 0 && (
              <div className="ats-contact-line">
                {contactItems.join('  •  ')}
              </div>
            )}
          </div>
          {pInfo.profilePhoto && (
            <img
              src={pInfo.profilePhoto}
              alt={pInfo.fullName || 'Candidate'}
              loading="lazy"
              decoding="async"
              style={{
                width: 68,
                height: 68,
                borderRadius: templateStyle === 'modern' ? 12 : '50%',
                objectFit: 'cover',
                border: `2px solid ${accentColor}`,
                flexShrink: 0
              }}
            />
          )}
        </header>

        {/* Career Objective (Optional) */}
        {resumeData?.careerObjective && (
          <section className="ats-section">
            <h2 className="ats-section-title" style={{ borderBottomColor: accentColor, color: accentColor }}>CAREER OBJECTIVE</h2>
            <p className="ats-summary-text">{resumeData.careerObjective}</p>
          </section>
        )}

        {/* Professional Summary */}
        {resumeData?.summary && (
          <section className="ats-section">
            <h2 className="ats-section-title" style={{ borderBottomColor: accentColor, color: accentColor }}>PROFESSIONAL SUMMARY</h2>
            <p className="ats-summary-text">{resumeData.summary}</p>
          </section>
        )}

        {/* Technical Skills */}
        {resumeData?.skills && (Array.isArray(resumeData.skills) ? resumeData.skills.length > 0 : Object.keys(resumeData.skills).length > 0) && (
          <section className="ats-section">
            <h2 className="ats-section-title">TECHNICAL SKILLS</h2>
            <div className="ats-skills-list">
              {Array.isArray(resumeData.skills)
                ? resumeData.skills.map((skillGroup, idx) => {
                    if (typeof skillGroup === 'string') {
                      return <span key={idx} className="ats-skill-item">{skillGroup}{idx < resumeData.skills.length - 1 ? ', ' : ''}</span>;
                    }
                    const category = skillGroup.category || 'Skills';
                    const items = Array.isArray(skillGroup.items) ? skillGroup.items.join(', ') : '';
                    return (
                      <div key={idx} className="ats-skill-row">
                        <strong>{category}:</strong> <span>{items}</span>
                      </div>
                    );
                  })
                : Object.entries(resumeData.skills).map(([category, items], idx) => (
                    <div key={idx} className="ats-skill-row">
                      <strong>{category}:</strong> <span>{Array.isArray(items) ? items.join(', ') : items}</span>
                    </div>
                  ))}
            </div>
          </section>
        )}

        {/* Work Experience */}
        {Array.isArray(resumeData?.experience) && resumeData.experience.length > 0 && (
          <section className="ats-section">
            <h2 className="ats-section-title">WORK EXPERIENCE</h2>
            {resumeData.experience.map((exp, idx) => (
              <div key={idx} className="ats-entry">
                <div className="ats-entry-header">
                  <div className="ats-entry-role">
                    <strong>{exp.role || 'Role'}</strong>
                    {exp.company && <span> — {exp.company}</span>}
                  </div>
                  <div className="ats-entry-dates">
                    {exp.startDate || ''} {exp.startDate && (exp.endDate || exp.current) ? '–' : ''} {exp.current ? 'Present' : exp.endDate || ''}
                    {exp.location ? ` | ${exp.location}` : ''}
                  </div>
                </div>
                {exp.description && <p className="ats-entry-desc">{exp.description}</p>}
                {Array.isArray(exp.highlights) && exp.highlights.length > 0 && (
                  <ul className="ats-bullet-list">
                    {exp.highlights.map((h, hIdx) => (
                      <li key={hIdx}>{h}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </section>
        )}

        {/* Education */}
        {Array.isArray(resumeData?.education) && resumeData.education.length > 0 && (
          <section className="ats-section">
            <h2 className="ats-section-title">EDUCATION</h2>
            {resumeData.education.map((edu, idx) => (
              <div key={idx} className="ats-entry">
                <div className="ats-entry-header">
                  <div className="ats-entry-role">
                    <strong>{edu.institution || 'University / Institution'}</strong>
                    {edu.degree && <span> — {edu.degree} {edu.fieldOfStudy ? `in ${edu.fieldOfStudy}` : ''}</span>}
                  </div>
                  <div className="ats-entry-dates">
                    {edu.startDate || ''} {edu.startDate && (edu.endDate || edu.current) ? '–' : ''} {edu.current ? 'Present' : edu.endDate || ''}
                    {edu.grade ? ` | ${edu.grade}` : ''}
                  </div>
                </div>
                {Array.isArray(edu.highlights) && edu.highlights.length > 0 && (
                  <ul className="ats-bullet-list">
                    {edu.highlights.map((h, hIdx) => (
                      <li key={hIdx}>{h}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </section>
        )}

        {/* Projects */}
        {Array.isArray(resumeData?.projects) && resumeData.projects.length > 0 && (
          <section className="ats-section">
            <h2 className="ats-section-title">KEY PROJECTS</h2>
            {resumeData.projects.map((proj, idx) => (
              <div key={idx} className="ats-entry">
                <div className="ats-entry-header">
                  <div className="ats-entry-role">
                    <strong>{proj.title || 'Project'}</strong>
                    {Array.isArray(proj.technologies) && proj.technologies.length > 0 && (
                      <span className="ats-tech-stack"> [{proj.technologies.join(', ')}]</span>
                    )}
                  </div>
                  {(proj.link || proj.githubLink) && (
                    <div className="ats-entry-dates">
                      <a href={proj.link || proj.githubLink} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline' }}>
                        {(proj.link || proj.githubLink).replace(/^https?:\/\//, '')}
                      </a>
                    </div>
                  )}
                </div>
                {proj.description && <p className="ats-entry-desc">{proj.description}</p>}
              </div>
            ))}
          </section>
        )}

        {/* Certifications */}
        {Array.isArray(resumeData?.certifications) && resumeData.certifications.length > 0 && (
          <section className="ats-section">
            <h2 className="ats-section-title">CERTIFICATIONS</h2>
            {resumeData.certifications.map((cert, idx) => (
              <div key={idx} className="ats-entry-simple">
                <strong>{cert.name || 'Certification'}</strong>
                {cert.issuer && <span> — {cert.issuer}</span>}
                {cert.issueDate && <span className="ats-dim"> ({cert.issueDate})</span>}
              </div>
            ))}
          </section>
        )}

        {/* Achievements */}
        {Array.isArray(resumeData?.achievements) && resumeData.achievements.length > 0 && (
          <section className="ats-section">
            <h2 className="ats-section-title">HONORS & ACHIEVEMENTS</h2>
            {resumeData.achievements.map((ach, idx) => (
              <div key={idx} className="ats-entry-simple">
                <strong>{ach.title || 'Achievement'}</strong>
                {ach.date && <span className="ats-dim"> ({ach.date})</span>}
                {ach.description && <span>: {ach.description}</span>}
              </div>
            ))}
          </section>
        )}

        {/* Internships */}
        {Array.isArray(resumeData?.internships) && resumeData.internships.length > 0 && (
          <section className="ats-section">
            <h2 className="ats-section-title" style={{ borderBottomColor: accentColor, color: accentColor }}>INTERNSHIPS</h2>
            {resumeData.internships.map((intern, idx) => (
              <div key={idx} className="ats-entry">
                <div className="ats-entry-header">
                  <strong>{intern.role || 'Intern'}{intern.company ? ` — ${intern.company}` : ''}</strong>
                  <span className="ats-entry-dates">
                    {[intern.startDate, intern.current ? 'Present' : intern.endDate].filter(Boolean).join(' – ')}
                  </span>
                </div>
                {intern.location && <div className="ats-dim" style={{ fontSize: '0.78rem' }}>{intern.location}</div>}
                {intern.description && <p className="ats-summary-text" style={{ marginTop: 4 }}>{intern.description}</p>}
              </div>
            ))}
          </section>
        )}

        {/* Languages */}
        {Array.isArray(resumeData?.languages) && resumeData.languages.length > 0 && (
          <section className="ats-section">
            <h2 className="ats-section-title">LANGUAGES</h2>
            <div className="ats-simple-inline">
              {resumeData.languages.map((l, idx) => (
                <span key={idx}>
                  <strong>{l.language}</strong> ({l.proficiency || 'Fluent'}){idx < resumeData.languages.length - 1 ? '  •  ' : ''}
                </span>
              ))}
            </div>
          </section>
        )}

        {/* References */}
        {Array.isArray(resumeData?.references) && resumeData.references.length > 0 && (
          <section className="ats-section">
            <h2 className="ats-section-title" style={{ borderBottomColor: accentColor, color: accentColor }}>REFERENCES</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
              {resumeData.references.map((ref, idx) => (
                <div key={idx} style={{ fontSize: '0.8rem' }}>
                  <strong>{ref.name || 'Reference'}</strong>
                  {(ref.designation || ref.organization) && (
                    <div className="ats-dim">{[ref.designation, ref.organization].filter(Boolean).join(', ')}</div>
                  )}
                  {(ref.email || ref.phone) && (
                    <div>{[ref.email, ref.phone].filter(Boolean).join(' • ')}</div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Custom Sections */}
        {Array.isArray(resumeData?.customSections) && resumeData.customSections.length > 0 && (
          resumeData.customSections.map((sec, idx) => (
            <section key={idx} className="ats-section">
              <h2 className="ats-section-title">{(sec.heading || 'CUSTOM SECTION').toUpperCase()}</h2>
              {sec.content && <p className="ats-summary-text">{sec.content}</p>}
              {Array.isArray(sec.items) && sec.items.length > 0 && (
                <ul className="ats-bullet-list">
                  {sec.items.map((it, itIdx) => (
                    <li key={itIdx}>{it}</li>
                  ))}
                </ul>
              )}
            </section>
          ))
        )}
      </div>
    </div>
  );
};
