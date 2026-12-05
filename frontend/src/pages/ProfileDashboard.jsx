import React, { useState, useEffect, useMemo } from 'react';
import {
  User,
  GraduationCap,
  Wrench,
  Briefcase,
  FileText,
  Bookmark,
  Crown,
  ClipboardCheck,
  ShieldCheck,
  Globe,
  CheckCircle2,
  Circle,
  ArrowRight,
  RefreshCw
} from 'lucide-react';
import { Link, useNavigate } from '../Router';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { resumeAPI, subscriptionAPI, securityAPI } from '../services/api';
import {
  DEMO_OPPORTUNITIES,
  getSavedOpportunityIds,
  toggleSavedOpportunity
} from '../data/demoOpportunities';
import { OpportunityCard } from '../components/OpportunityCard';

export const ProfileDashboard = () => {
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const { t, language } = useLanguage();
  const navigate = useNavigate();

  const [resumes, setResumes] = useState([]);
  const [applications, setApplications] = useState([]);
  const [subscription, setSubscription] = useState(null);
  const [securitySummary, setSecuritySummary] = useState({
    currentDevice: null,
    sessionsCount: 0,
    trustedCount: 0,
    lastActivity: null
  });
  const [savedIds, setSavedIds] = useState(() => getSavedOpportunityIds(user?.id));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }

    let cancelled = false;
    const loadAll = async () => {
      setLoading(true);
      try {
        const [resumesRes, appsRes, subRes, devRes, sessRes, trustedRes, actRes] = await Promise.all([
          resumeAPI.getResumes().catch(() => ({ resumes: [] })),
          subscriptionAPI.getMyApplications().catch(() => ({ applications: [] })),
          subscriptionAPI.getMySubscription().catch(() => ({ subscription: null })),
          securityAPI.getCurrentDevice().catch(() => null),
          securityAPI.getActiveSessions().catch(() => ({ sessions: [] })),
          securityAPI.getTrustedDevices(false).catch(() => ({ devices: [] })),
          securityAPI.getLoginActivity({ limit: 3 }).catch(() => ({ activities: [] }))
        ]);
        if (cancelled) return;
        setResumes(Array.isArray(resumesRes?.resumes) ? resumesRes.resumes : []);
        setApplications(Array.isArray(appsRes?.applications) ? appsRes.applications : []);
        setSubscription(subRes?.subscription || null);
        setSecuritySummary({
          currentDevice: devRes?.device || null,
          sessionsCount: (sessRes?.sessions || []).length,
          trustedCount: (trustedRes?.devices || []).length,
          lastActivity: (actRes?.activities || [])[0] || null
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadAll();
    return () => {
      cancelled = true;
    };
  }, [authLoading, isAuthenticated, navigate]);

  useEffect(() => {
    setSavedIds(getSavedOpportunityIds(user?.id));
  }, [user?.id]);

  const primaryResume = useMemo(
    () => resumes.find((r) => r.isDefault) || resumes[0] || null,
    [resumes]
  );

  const profileSummary = useMemo(() => {
    const education = Array.isArray(primaryResume?.education) ? primaryResume.education : [];
    const skillsList = Array.isArray(primaryResume?.skills)
      ? primaryResume.skills.flatMap((grp) => (Array.isArray(grp.items) ? grp.items : [grp.name || grp])).filter(Boolean)
      : [];
    const experience = Array.isArray(primaryResume?.experience) ? primaryResume.experience : [];

    const checks = [
      { label: 'Personal Information', done: Boolean(user?.name && user?.email) },
      { label: 'Education', done: education.length > 0 },
      { label: 'Skills', done: skillsList.length > 0 },
      { label: 'Experience / Internships', done: experience.length > 0 || (Array.isArray(primaryResume?.internships) && primaryResume.internships.length > 0) },
      { label: 'ATS Resume Saved', done: resumes.length > 0 },
      { label: 'Trusted Device Verified', done: securitySummary.trustedCount > 0 }
    ];
    const pct = Math.round((checks.filter((c) => c.done).length / checks.length) * 100);
    return { education, skillsList, experience, checks, pct };
  }, [primaryResume, user, resumes.length, securitySummary.trustedCount]);

  const savedOpportunities = useMemo(
    () => DEMO_OPPORTUNITIES.filter((opp) => savedIds.includes(opp.id)),
    [savedIds]
  );

  const recommended = useMemo(() => {
    const skillsLower = profileSummary.skillsList.map((s) => String(s).toLowerCase());
    if (skillsLower.length > 0) {
      const matched = DEMO_OPPORTUNITIES.filter((opp) =>
        opp.skills.some((sk) => skillsLower.some((tok) => tok.includes(sk.toLowerCase())))
      );
      if (matched.length > 0) return matched.slice(0, 2);
    }
    return DEMO_OPPORTUNITIES.slice(0, 2);
  }, [profileSummary.skillsList]);

  if (authLoading || !isAuthenticated) {
    return null;
  }

  return (
    <div className="page-wrapper">
      <div className="upvanta-section-header" style={{ marginBottom: 22 }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 10 }}>
            <User size={26} color="#1769E0" />
            <span>{t('nav.myProfile')} — {t('discovery.careerDashboardTitle')}</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: 4 }}>
            {t('discovery.careerDashboardSub')}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link to="/resumes" className="btn-secondary">
            <FileText size={16} />
            <span>{t('discovery.openResumeBuilder')}</span>
          </Link>
          <Link to="/account" className="btn-outline">
            <ShieldCheck size={16} color="#16A36A" />
            <span>{t('nav.accountSecurity')}</span>
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="vylo-sec-card" style={{ textAlign: 'center', padding: 48 }}>
          <RefreshCw size={24} className="animate-spin" color="#1769E0" style={{ margin: '0 auto 10px' }} />
          <div style={{ color: 'var(--text-secondary)' }}>{t('common.loading')}</div>
        </div>
      ) : (
        <div className="upvanta-dashboard-grid">
          {/* Main Left Column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Profile Details Card (Personal, Education, Skills, Experience) */}
            <div className="vylo-sec-card" style={{ marginBottom: 0 }}>
              <div className="vylo-sec-card-header">
                <div>
                  <h2 className="vylo-sec-title">
                    <User size={20} color="#1769E0" />
                    <span>{t('discovery.studentProfileDetails')}</span>
                  </h2>
                  <p className="vylo-sec-subtitle">
                    {primaryResume
                      ? `Synced from your active resume: "${primaryResume.title}" (v${primaryResume.version || 1})`
                      : 'Create an ATS resume to populate your Education, Skills, and Experience sections.'}
                  </p>
                </div>
                <Link to="/resumes" className="btn-outline" style={{ fontSize: '0.8rem' }}>
                  {t('discovery.editInResumeBuilder')}
                </Link>
              </div>

              <div className="upvanta-device-meta-grid" style={{ marginBottom: 18 }}>
                <div className="upvanta-device-meta-item">
                  <div className="vylo-meta-label">Personal Info</div>
                  <div className="vylo-meta-value">{user?.name}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 3 }}>
                    {user?.email} {user?.mobile ? `• ${user.mobile}` : ''}
                  </div>
                </div>

                <div className="upvanta-device-meta-item">
                  <div className="vylo-meta-label">Education</div>
                  <div className="vylo-meta-value">
                    <GraduationCap size={15} color="#7656E8" />
                    <span>
                      {profileSummary.education.length > 0
                        ? profileSummary.education[0].degree || profileSummary.education[0].institution || 'Added'
                        : 'Not added yet'}
                    </span>
                  </div>
                </div>

                <div className="upvanta-device-meta-item">
                  <div className="vylo-meta-label">Experience</div>
                  <div className="vylo-meta-value">
                    <Briefcase size={15} color="#16A36A" />
                    <span>
                      {profileSummary.experience.length > 0
                        ? `${profileSummary.experience.length} role(s) listed`
                        : 'No work experience added'}
                    </span>
                  </div>
                </div>

                <div className="upvanta-device-meta-item">
                  <div className="vylo-meta-label">Preferences</div>
                  <div className="vylo-meta-value">
                    <Globe size={15} color="#1769E0" />
                    <span>Language: {(language || 'en').toUpperCase()}</span>
                  </div>
                </div>
              </div>

              <div>
                <div className="vylo-meta-label" style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                  <Wrench size={13} /> Skills
                </div>
                {profileSummary.skillsList.length > 0 ? (
                  <div className="upvanta-opp-skills" style={{ marginBottom: 0 }}>
                    {profileSummary.skillsList.map((skill, idx) => (
                      <span key={idx} className="upvanta-skill-chip">{skill}</span>
                    ))}
                  </div>
                ) : (
                  <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: 0 }}>
                    No technical skills saved yet. Add skills in the Resume Builder for personalized matches.
                  </p>
                )}
              </div>
            </div>

            {/* Applied Opportunities (Real Module 3 API) */}
            <div className="vylo-sec-card" style={{ marginBottom: 0 }}>
              <div className="vylo-sec-card-header">
                <div>
                  <h2 className="vylo-sec-title">
                    <ClipboardCheck size={20} color="#7656E8" />
                    <span>{t('discovery.appliedOpportunitiesTitle')}</span>
                  </h2>
                  <p className="vylo-sec-subtitle">Live applications persisted in your Module 3 subscription history.</p>
                </div>
                <Link to="/subscriptions" className="btn-outline" style={{ fontSize: '0.8rem' }}>
                  Manage All
                </Link>
              </div>

              {applications.length === 0 ? (
                <div className="vylo-empty-state" style={{ padding: '24px 12px' }}>
                  <h3>No Applications Submitted Yet</h3>
                  <p>Browse internships or fresher jobs and apply directly using your monthly plan quota.</p>
                </div>
              ) : (
                <div className="vylo-security-list">
                  {applications.slice(0, 5).map((appItem) => (
                    <div key={appItem._id} className="vylo-security-row-card">
                      <div>
                        <strong style={{ color: 'var(--text-primary)', fontSize: '0.94rem' }}>{appItem.title}</strong>
                        <div className="vylo-row-meta">
                          <span>{appItem.type}</span>
                          <span>•</span>
                          <span>Plan: {appItem.planAtSubmission}</span>
                          <span>•</span>
                          <span>{new Date(appItem.submittedAt || appItem.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                      <span
                        className={`badge ${
                          appItem.status === 'REJECTED'
                            ? 'badge-error'
                            : appItem.status === 'APPROVED'
                            ? 'badge-verified'
                            : 'badge-neutral'
                        }`}
                      >
                        {appItem.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Saved Opportunities */}
            <div className="vylo-sec-card" style={{ marginBottom: 0 }}>
              <div className="vylo-sec-card-header">
                <div>
                  <h2 className="vylo-sec-title">
                    <Bookmark size={20} color="#1769E0" />
                    <span>Saved Opportunities ({savedOpportunities.length})</span>
                  </h2>
                  <p className="vylo-sec-subtitle">Bookmarked demo preview roles stored locally on this browser.</p>
                </div>
                <Link to="/internships" className="btn-outline" style={{ fontSize: '0.8rem' }}>
                  Browse More
                </Link>
              </div>

              {savedOpportunities.length === 0 ? (
                <div className="vylo-empty-state" style={{ padding: '24px 12px' }}>
                  <h3>No Saved Opportunities</h3>
                  <p>Click the bookmark button on any internship or job card to save it here.</p>
                </div>
              ) : (
                <div className="upvanta-opp-list">
                  {savedOpportunities.map((opp) => (
                    <OpportunityCard
                      key={opp.id}
                      opportunity={opp}
                      isBookmarked
                      onToggleBookmark={(id) => {
                        const { savedIds: next } = toggleSavedOpportunity(user?.id, id);
                        setSavedIds(next);
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Completion, Resume Shortcut, Subscription Status, Recommended */}
          <aside className="upvanta-sidebar-stack">
            <div className="upvanta-panel">
              <h3 className="upvanta-panel-title">
                <CheckCircle2 size={18} color="#1769E0" />
                <span>{t('discovery.profileCompletionLabel')} ({profileSummary.pct}%)</span>
              </h3>
              <div className="upvanta-progress-track">
                <div className="upvanta-progress-fill" style={{ width: `${profileSummary.pct}%` }} />
              </div>
              <div className="upvanta-checklist">
                {profileSummary.checks.map((c) => (
                  <div key={c.label} className="upvanta-check-item">
                    <span>{c.label}</span>
                    {c.done ? <CheckCircle2 size={15} color="#16A36A" /> : <Circle size={15} color="#94A3B8" />}
                  </div>
                ))}
              </div>
              <Link to="/resumes" className="btn-primary" style={{ padding: '9px 14px', fontSize: '0.86rem' }}>
                Update Resume & Profile
              </Link>
            </div>

            <div className="upvanta-panel">
              <h3 className="upvanta-panel-title">
                <Crown size={18} color="#F59E0B" />
                <span>{t('discovery.subscriptionStatusLabel')}</span>
              </h3>
              {subscription ? (
                <>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    {subscription.planName} Plan
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '6px 0 12px' }}>
                    Used: <strong>{subscription.monthlyApplicationsUsed}</strong> • Remaining:{' '}
                    <strong style={{ color: '#1769E0' }}>
                      {subscription.isUnlimited ? t('common.unlimited') : subscription.remainingApplications}
                    </strong>
                  </div>
                </>
              ) : null}
              <Link to="/subscriptions" className="btn-secondary" style={{ width: '100%', padding: '8px 14px', fontSize: '0.84rem' }}>
                <span>View Plans & Quota</span>
                <ArrowRight size={14} />
              </Link>
            </div>

            <div className="upvanta-panel">
              <h3 className="upvanta-panel-title">
                <FileText size={18} color="#7656E8" />
                <span>{t('discovery.resumeShortcutLabel')}</span>
              </h3>
              <p style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', marginBottom: 12 }}>
                {resumes.length > 0
                  ? `${resumes.length} resume(s) saved. Default: "${primaryResume?.title}"`
                  : 'No ATS resume created yet.'}
              </p>
              <Link to="/resumes" className="btn-outline" style={{ width: '100%', justifyContent: 'center' }}>
                <span>Manage Resumes</span>
              </Link>
            </div>

            <div className="upvanta-panel">
              <h3 className="upvanta-panel-title">
                <ShieldCheck size={18} color="#1769E0" />
                <span>{t('discovery.accountSecurityLabel')}</span>
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 12 }}>
                <div>
                  Current Device: <strong style={{ color: 'var(--text-primary)' }}>{securitySummary.currentDevice?.browserName || 'Browser'} ({securitySummary.currentDevice?.deviceType || 'Desktop'})</strong>
                </div>
                <div>
                  Active Sessions: <strong style={{ color: 'var(--text-primary)' }}>{securitySummary.sessionsCount}</strong> • Trusted Devices: <strong style={{ color: 'var(--text-primary)' }}>{securitySummary.trustedCount}</strong>
                </div>
                {securitySummary.lastActivity && (
                  <div>
                    Last Login: <strong style={{ color: 'var(--text-primary)' }}>{securitySummary.lastActivity.loginStatus}</strong> ({new Date(securitySummary.lastActivity.loginAt).toLocaleDateString()})
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <Link to="/account" className="btn-outline" style={{ flex: 1, justifyContent: 'center', fontSize: '0.8rem' }}>
                  <span>Devices</span>
                </Link>
                <Link to="/login-activity" className="btn-outline" style={{ flex: 1, justifyContent: 'center', fontSize: '0.8rem' }}>
                  <span>Login History</span>
                </Link>
              </div>
            </div>

            <div className="upvanta-panel">
              <h3 className="upvanta-panel-title">
                <Briefcase size={18} color="#16A36A" />
                <span>{t('discovery.recommendedMatchesLabel')}</span>
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {recommended.map((item) => (
                  <Link
                    key={item.id}
                    to={`/opportunities/${item.id}`}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-color)'
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)' }}>{item.title}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                      {item.company} • {item.stipendText}
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};

export default ProfileDashboard;
