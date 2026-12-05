import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  MapPin,
  Briefcase,
  Building2,
  GraduationCap,
  FileText,
  Crown,
  Sparkles,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Info,
  ArrowRight,
  Compass
} from 'lucide-react';
import { Link, useNavigate } from '../Router';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { resumeAPI, subscriptionAPI } from '../services/api';
import {
  DEMO_OPPORTUNITIES,
  getSavedOpportunityIds,
  toggleSavedOpportunity
} from '../data/demoOpportunities';
import { OpportunityCard } from '../components/OpportunityCard';

const POPULAR_TAGS = [
  'Web Development',
  'Data Science',
  'Marketing',
  'Remote',
  'Part-time'
];

const LOCATIONS = [
  'Bengaluru',
  'Mumbai',
  'Delhi NCR',
  'Hyderabad',
  'Pune',
  'Remote'
];

export const Home = () => {
  const { user, isAuthenticated } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLocation, setSelectedLocation] = useState('');
  const [activeCategoryTab, setActiveCategoryTab] = useState('ALL');
  const [savedIds, setSavedIds] = useState(() => getSavedOpportunityIds(user?.id));
  const [toastMsg, setToastMsg] = useState('');

  // Real API-driven sidebar state
  const [resumes, setResumes] = useState([]);
  const [applications, setApplications] = useState([]);
  const [quota, setQuota] = useState(null);
  const [sidebarLoading, setSidebarLoading] = useState(false);

  useEffect(() => {
    setSavedIds(getSavedOpportunityIds(user?.id));
  }, [user?.id]);

  useEffect(() => {
    if (!isAuthenticated) {
      setResumes([]);
      setApplications([]);
      setQuota(null);
      return;
    }

    let cancelled = false;
    const loadDashboardData = async () => {
      setSidebarLoading(true);
      try {
        const [resumesRes, appsRes, quotaRes] = await Promise.all([
          resumeAPI.getResumes().catch(() => ({ resumes: [] })),
          subscriptionAPI.getMyApplications().catch(() => ({ applications: [] })),
          subscriptionAPI.getQuota().catch(() => ({ quota: null }))
        ]);
        if (cancelled) return;
        setResumes(Array.isArray(resumesRes?.resumes) ? resumesRes.resumes : []);
        setApplications(Array.isArray(appsRes?.applications) ? appsRes.applications : []);
        setQuota(quotaRes?.quota || null);
      } finally {
        if (!cancelled) setSidebarLoading(false);
      }
    };

    loadDashboardData();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const handleHeroSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (selectedLocation) params.set('location', selectedLocation);
    const qs = params.toString();
    navigate(`/internships${qs ? `?${qs}` : ''}`);
  };

  const handlePopularTagClick = (tag) => {
    if (tag === 'Remote') {
      navigate('/internships?mode=Work%20From%20Home');
    } else if (tag === 'Part-time') {
      navigate('/internships?mode=Part-time');
    } else {
      navigate(`/internships?category=${encodeURIComponent(tag)}`);
    }
  };

  const handleToggleBookmark = (oppId) => {
    const { savedIds: nextIds, isSaved } = toggleSavedOpportunity(user?.id, oppId);
    setSavedIds(nextIds);
    const msg = isSaved ? 'Opportunity saved to bookmarks.' : 'Removed from saved opportunities.';
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? '' : prev)), 2600);
  };

  // Filter opportunities by active category tab
  const filteredOpportunities = useMemo(() => {
    return DEMO_OPPORTUNITIES.filter((opp) => {
      if (activeCategoryTab === 'ALL') return opp.kind === 'INTERNSHIP';
      if (activeCategoryTab === 'WFH') return opp.workMode === 'Work From Home';
      if (activeCategoryTab === 'PART_TIME') return opp.isPartTime;
      if (activeCategoryTab === 'IN_OFFICE') return opp.workMode === 'In-office';
      if (activeCategoryTab === 'FRESHER') return opp.fresherFriendly;
      return true;
    });
  }, [activeCategoryTab]);

  // Real profile completion calculation derived from User & Resume records
  const profileChecks = useMemo(() => {
    const primaryResume = resumes.find((r) => r.isDefault) || resumes[0] || null;
    const hasPersonal = Boolean(user?.name && user?.email);
    const hasPhone = Boolean(user?.mobile || primaryResume?.personalInfo?.phone);
    const hasEducation = Boolean(primaryResume?.education && primaryResume.education.length > 0);
    const hasSkills = Boolean(primaryResume?.skills && primaryResume.skills.length > 0);
    const hasExperience = Boolean(
      (primaryResume?.experience && primaryResume.experience.length > 0) ||
        (primaryResume?.projects && primaryResume.projects.length > 0)
    );
    const checks = [
      { key: 'personal', label: 'Account & Contact', done: hasPersonal && hasPhone },
      { key: 'resume', label: 'ATS Resume Created', done: resumes.length > 0 },
      { key: 'education', label: 'Education Details', done: hasEducation },
      { key: 'skills', label: 'Technical Skills', done: hasSkills },
      { key: 'experience', label: 'Experience / Projects', done: hasExperience }
    ];
    const completedCount = checks.filter((c) => c.done).length;
    const percentage = isAuthenticated ? Math.round((completedCount / checks.length) * 100) : 0;
    return { checks, percentage, primaryResume };
  }, [isAuthenticated, user, resumes]);

  // Real application counters from Module 3 GET /api/subscriptions/applications
  const appStats = useMemo(() => {
    const applied = applications.length;
    const shortlisted = applications.filter((a) => a.status === 'UNDER_REVIEW').length;
    const interview = 0; // Distinct INTERVIEW status is not yet modeled in Module 3 backend
    const selected = applications.filter((a) => a.status === 'APPROVED').length;
    return { applied, shortlisted, interview, selected };
  }, [applications]);

  // Recommendations aligned with user's actual Resume skills where present
  const recommendedOpportunities = useMemo(() => {
    const resume = profileChecks.primaryResume;
    if (resume && Array.isArray(resume.skills)) {
      const skillTokens = resume.skills
        .flatMap((grp) => (Array.isArray(grp.items) ? grp.items : [grp.name || grp]))
        .map((s) => String(s || '').toLowerCase());

      if (skillTokens.length > 0) {
        const matched = DEMO_OPPORTUNITIES.filter((opp) =>
          opp.skills.some((sk) => skillTokens.some((tok) => tok.includes(sk.toLowerCase()) || sk.toLowerCase().includes(tok)))
        );
        if (matched.length > 0) return matched.slice(0, 3);
      }
    }
    return DEMO_OPPORTUNITIES.slice(0, 3);
  }, [profileChecks.primaryResume]);

  const quickStrip = [
    {
      to: '/internships',
      title: t('home.quickInternshipsTitle'),
      desc: t('home.quickInternshipsDesc'),
      icon: Briefcase,
      color: '#1769E0',
      bg: '#EAF3FF'
    },
    {
      to: '/jobs',
      title: t('home.quickJobsTitle'),
      desc: t('home.quickJobsDesc'),
      icon: Building2,
      color: '#7656E8',
      bg: 'rgba(118, 86, 232, 0.12)'
    },
    {
      to: '/trainings',
      title: t('home.quickTrainingsTitle'),
      desc: t('home.quickTrainingsDesc'),
      icon: GraduationCap,
      color: '#16A36A',
      bg: 'rgba(22, 163, 106, 0.12)'
    },
    {
      to: '/resumes',
      title: t('home.quickResumesTitle'),
      desc: t('home.quickResumesDesc'),
      icon: FileText,
      color: '#F59E0B',
      bg: 'rgba(245, 158, 11, 0.12)'
    },
    {
      to: '/subscriptions',
      title: t('home.quickSubsTitle'),
      desc: t('home.quickSubsDesc'),
      icon: Crown,
      color: '#124DAA',
      bg: '#EAF3FF'
    }
  ];

  const categoryTabs = [
    { id: 'ALL', label: t('home.tabAllInternships') },
    { id: 'WFH', label: t('home.tabWfh') },
    { id: 'PART_TIME', label: t('home.tabPartTime') },
    { id: 'IN_OFFICE', label: t('home.tabInOffice') },
    { id: 'FRESHER', label: t('home.tabFresher') }
  ];

  return (
    <div>
      {toastMsg && (
        <div className="vylo-lang-toast-wrap" role="status" aria-live="polite">
          <div className="vylo-lang-toast success">{toastMsg}</div>
        </div>
      )}

      {/* B. HERO SECTION */}
      <section className="upvanta-hero-section">
        <div className="upvanta-hero-inner">
          <div>
            <div className="upvanta-hero-badge">
              <Sparkles size={14} />
              <span>{t('home.moduleBadge')}</span>
            </div>

            <h1 className="upvanta-hero-title">
              {t('home.heroTitle')}
            </h1>

            <p className="upvanta-hero-desc">
              {t('home.heroDesc')}
            </p>

            {/* Search Interface */}
            <form className="upvanta-search-bar" onSubmit={handleHeroSearch}>
              <div className="upvanta-search-field">
                <Search size={17} color="#64748B" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('home.searchInputPlaceholder')}
                  aria-label={t('home.searchInputPlaceholder')}
                />
              </div>

              <div className="upvanta-search-select">
                <MapPin size={16} color="#64748B" />
                <select
                  value={selectedLocation}
                  onChange={(e) => setSelectedLocation(e.target.value)}
                  aria-label={t('home.locationAll')}
                >
                  <option value="">{t('home.locationAll')}</option>
                  {LOCATIONS.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>

              <button type="submit" className="btn-primary upvanta-search-submit">
                {t('home.searchBtn')}
              </button>
            </form>

            {/* Popular Search Tags */}
            <div className="upvanta-popular-tags">
              <span style={{ fontWeight: 600 }}>{t('home.popularSearches')}</span>
              {POPULAR_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className="upvanta-tag-btn"
                  onClick={() => handlePopularTagClick(tag)}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          {/* Right Side Collaboration Illustration + Tagline */}
          <div className="upvanta-hero-visual">
            <svg
              viewBox="0 0 420 260"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              style={{ width: '100%', height: 'auto', display: 'block', borderRadius: '12px' }}
              role="img"
              aria-label="Two students collaborating on a laptop"
            >
              <rect width="420" height="260" rx="14" fill="#F7F9FC" />
              <circle cx="64" cy="48" r="28" fill="#EAF3FF" />
              <circle cx="364" cy="60" r="36" fill="rgba(118,86,232,0.12)" />
              <rect x="44" y="198" width="332" height="14" rx="7" fill="#E5EAF2" />

              {/* Left Student */}
              <circle cx="144" cy="96" r="26" fill="#FDBA74" />
              <path d="M118 92C118 76 132 66 146 68C160 70 169 80 168 94C161 84 134 83 118 92Z" fill="#172033" />
              <path d="M98 198C98 156 120 132 146 132C172 132 192 156 192 198H98Z" fill="#1769E0" />

              {/* Right Student */}
              <circle cx="276" cy="92" r="26" fill="#FED7AA" />
              <path d="M250 92C250 72 268 62 284 66C296 70 304 82 302 98C293 84 265 82 250 92Z" fill="#334155" />
              <path d="M228 198C228 154 250 130 276 130C302 130 324 154 324 198H228Z" fill="#7656E8" />

              {/* Shared Laptop */}
              <rect x="164" y="142" width="92" height="52" rx="8" fill="#172033" />
              <rect x="170" y="148" width="80" height="40" rx="4" fill="#EAF3FF" />
              <rect x="178" y="156" width="44" height="6" rx="3" fill="#1769E0" />
              <rect x="178" y="167" width="62" height="5" rx="2.5" fill="#94A3B8" />
              <rect x="178" y="176" width="36" height="5" rx="2.5" fill="#7656E8" />
              <rect x="148" y="194" width="124" height="6" rx="3" fill="#475569" />

              {/* Growth Arrow Badge */}
              <rect x="178" y="30" width="66" height="32" rx="10" fill="#FFFFFF" stroke="#E5EAF2" />
              <path d="M196 50L206 40L212 45L224 34" stroke="#16A36A" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M217 34H224V41" stroke="#16A36A" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div className="upvanta-hero-tagline-pill">
                <Sparkles size={14} />
                <span>{t('brand.tagline')}</span>
              </div>
              <Link to="/resumes" style={{ fontSize: '0.82rem', fontWeight: 700, color: '#1769E0', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <span>Build ATS Resume</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Main Container */}
      <div className="page-wrapper">
        {/* C. QUICK ACCESS FEATURE STRIP (5 Cards) */}
        <div className="upvanta-quick-strip">
          {quickStrip.map((card) => {
            const IconComp = card.icon;
            return (
              <Link key={card.to} to={card.to} className="upvanta-quick-card">
                <div className="upvanta-quick-icon" style={{ backgroundColor: card.bg, color: card.color }}>
                  <IconComp size={20} />
                </div>
                <div>
                  <h3>{card.title}</h3>
                  <p>{card.desc}</p>
                </div>
              </Link>
            );
          })}
        </div>

        {/* D. TWO-COLUMN HOMEPAGE CONTENT */}
        <div className="upvanta-dashboard-grid">
          {/* Left / Center: Latest Opportunities */}
          <section aria-labelledby="latest-opps-heading">
            <div className="upvanta-section-header">
              <h2 id="latest-opps-heading" className="upvanta-section-title">
                {t('home.latestOpportunities')}
              </h2>
              <Link to="/internships" style={{ fontSize: '0.86rem', fontWeight: 700, color: '#1769E0', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <span>View All</span>
                <ArrowRight size={14} />
              </Link>
            </div>

            <div className="upvanta-category-tabs" role="tablist" aria-label={t('home.latestOpportunities')}>
              {categoryTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeCategoryTab === tab.id}
                  className={`upvanta-cat-tab ${activeCategoryTab === tab.id ? 'active' : ''}`}
                  onClick={() => setActiveCategoryTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="upvanta-demo-notice">
              <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>{t('discovery.demoBannerTitle')}:</strong> {t('discovery.demoBannerDesc')}
              </div>
            </div>

            <div className="upvanta-opp-list">
              {filteredOpportunities.map((opp) => (
                <OpportunityCard
                  key={opp.id}
                  opportunity={opp}
                  isBookmarked={savedIds.includes(opp.id)}
                  onToggleBookmark={handleToggleBookmark}
                />
              ))}
            </div>
          </section>

          {/* Right Sidebar: Profile Completion, My Applications, Recommended */}
          <aside className="upvanta-sidebar-stack" aria-label="Student Progress Sidebar">
            {/* Panel 1: Complete Your Profile */}
            <div className="upvanta-panel">
              <h3 className="upvanta-panel-title">
                <CheckCircle2 size={18} color="#1769E0" />
                <span>{t('home.completeProfileTitle')}</span>
              </h3>

              {isAuthenticated ? (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', fontWeight: 700 }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Profile Strength</span>
                    <span style={{ color: '#1769E0' }}>{profileChecks.percentage}%</span>
                  </div>
                  <div className="upvanta-progress-track">
                    <div
                      className="upvanta-progress-fill"
                      style={{ width: `${profileChecks.percentage}%` }}
                    />
                  </div>
                  <div className="upvanta-checklist">
                    {profileChecks.checks.map((item) => (
                      <div key={item.key} className="upvanta-check-item">
                        <span>{item.label}</span>
                        {item.done ? (
                          <CheckCircle2 size={15} color="#16A36A" />
                        ) : (
                          <Circle size={15} color="#94A3B8" />
                        )}
                      </div>
                    ))}
                  </div>
                  <Link to="/profile" className="btn-primary" style={{ padding: '9px 14px', fontSize: '0.86rem' }}>
                    {t('home.completeProfileBtn')}
                  </Link>
                </>
              ) : (
                <>
                  <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: 14, lineHeight: 1.5 }}>
                    Sign in to track your ATS resume readiness, saved opportunities, and monthly application quotas.
                  </p>
                  <Link to="/login" className="btn-primary" style={{ padding: '9px 14px', fontSize: '0.86rem' }}>
                    {t('common.signInToContinue')}
                  </Link>
                </>
              )}
            </div>

            {/* Panel 2: My Applications (Real Module 3 data) */}
            <div className="upvanta-panel">
              <h3 className="upvanta-panel-title">
                <ClipboardCheck size={18} color="#7656E8" />
                <span>{t('home.myApplicationsTitle')}</span>
              </h3>

              {sidebarLoading ? (
                <div className="vylo-skeleton-box" style={{ height: 96 }} />
              ) : isAuthenticated ? (
                <>
                  <div className="upvanta-app-stats-grid">
                    <div className="upvanta-app-stat">
                      <strong>{appStats.applied}</strong>
                      <span>Applied</span>
                    </div>
                    <div className="upvanta-app-stat">
                      <strong>{appStats.shortlisted}</strong>
                      <span>Under Review</span>
                    </div>
                    <div className="upvanta-app-stat">
                      <strong>{appStats.interview}</strong>
                      <span>Interview</span>
                    </div>
                    <div className="upvanta-app-stat">
                      <strong>{appStats.selected}</strong>
                      <span>Selected</span>
                    </div>
                  </div>
                  {quota && (
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: 12 }}>
                      Plan: <strong style={{ color: 'var(--text-primary)' }}>{quota.planName}</strong> • Remaining Quota:{' '}
                      <strong style={{ color: '#1769E0' }}>
                        {quota.isUnlimited ? t('common.unlimited') : quota.remaining}
                      </strong>
                    </div>
                  )}
                  <Link to="/subscriptions" className="btn-secondary" style={{ width: '100%', padding: '8px 14px', fontSize: '0.84rem' }}>
                    Manage Applications & Plan
                  </Link>
                </>
              ) : (
                <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: 0 }}>
                  Sign in to view your live application history and monthly subscription quota.
                </p>
              )}
            </div>

            {/* Panel 3: Recommended for You */}
            <div className="upvanta-panel">
              <h3 className="upvanta-panel-title">
                <Compass size={18} color="#16A36A" />
                <span>{t('home.recommendedTitle')}</span>
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {recommendedOpportunities.map((item) => (
                  <Link
                    key={item.id}
                    to={`/opportunities/${item.id}`}
                    style={{
                      display: 'block',
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-color)'
                    }}
                  >
                    <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {item.title}
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                      {item.company} • {item.stipendText}
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
