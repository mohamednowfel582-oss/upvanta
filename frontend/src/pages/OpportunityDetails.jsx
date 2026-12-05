import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  MapPin,
  Clock,
  Wallet,
  Briefcase,
  Bookmark,
  CheckCircle2,
  Building2,
  Info,
  Send,
  AlertTriangle
} from 'lucide-react';
import { Link, useParams, useNavigate } from '../Router';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { subscriptionAPI } from '../services/api';
import {
  getOpportunityById,
  getSavedOpportunityIds,
  toggleSavedOpportunity
} from '../data/demoOpportunities';
import { Alert } from '../components/Alert';

export const OpportunityDetails = () => {
  const { id } = useParams();
  const { user, isAuthenticated } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const opportunity = getOpportunityById(id);
  const [savedIds, setSavedIds] = useState(() => getSavedOpportunityIds(user?.id));
  const [applying, setApplying] = useState(false);
  const [applySuccess, setApplySuccess] = useState('');
  const [applyError, setApplyError] = useState('');
  const [quotaInfo, setQuotaInfo] = useState(null);

  useEffect(() => {
    setSavedIds(getSavedOpportunityIds(user?.id));
  }, [user?.id]);

  useEffect(() => {
    if (!isAuthenticated) {
      setQuotaInfo(null);
      return;
    }
    subscriptionAPI
      .getQuota()
      .then((res) => {
        if (res?.quota) setQuotaInfo(res.quota);
      })
      .catch(() => {});
  }, [isAuthenticated]);

  if (!opportunity) {
    return (
      <div className="page-wrapper">
        <div className="vylo-sec-card vylo-empty-state">
          <h2>Opportunity Not Found</h2>
          <p style={{ marginBottom: 18 }}>This preview opportunity link does not exist or has expired.</p>
          <Link to="/internships" className="btn-primary" style={{ width: 'auto', padding: '10px 18px' }}>
            {t('discovery.backToDiscovery')}
          </Link>
        </div>
      </div>
    );
  }

  const isBookmarked = savedIds.includes(opportunity.id);

  const handleToggleBookmark = () => {
    const { savedIds: next } = toggleSavedOpportunity(user?.id, opportunity.id);
    setSavedIds(next);
  };

  // Submits through the REAL Module 3 POST /api/subscriptions/applications endpoint
  const handleApply = async () => {
    setApplyError('');
    setApplySuccess('');

    if (!isAuthenticated) {
      navigate('/login');
      return;
    }

    setApplying(true);
    try {
      const res = await subscriptionAPI.submitApplication({
        title: `${opportunity.title} — ${opportunity.company}`,
        type: 'JOB_APPLICATION',
        content: `Application submitted via UPVANTA for ${opportunity.title} (${opportunity.location}, ${opportunity.workMode})`,
        metadata: {
          opportunityId: opportunity.id,
          company: opportunity.company,
          location: opportunity.location,
          kind: opportunity.kind
        }
      });

      if (res?.success) {
        setApplySuccess(res.message || 'Application submitted cleanly against your monthly quota!');
        if (res.quota) setQuotaInfo(res.quota);
      }
    } catch (err) {
      setApplyError(err.message || 'Could not submit application.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="page-wrapper" style={{ maxWidth: 960 }}>
      <div style={{ marginBottom: 18 }}>
        <Link
          to={opportunity.kind === 'JOB' ? '/jobs' : '/internships'}
          className="btn-outline"
        >
          <ArrowLeft size={15} />
          <span>{t('discovery.backToDiscovery')}</span>
        </Link>
      </div>

      <div className="upvanta-demo-notice">
        <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>{t('discovery.demoBannerTitle')}:</strong> Role details belong to the frontend preview catalog; clicking <strong>{t('discovery.applyNow')}</strong> submits a real application record via Module 3 (<code>POST /api/subscriptions/applications</code>) against your monthly plan quota.
        </div>
      </div>

      <div className="vylo-sec-card">
        <div className="upvanta-opp-card-top">
          <div className="upvanta-opp-title-wrap">
            <div
              className="upvanta-company-badge"
              style={{ backgroundColor: opportunity.badgeColor, width: 54, height: 54, fontSize: '1.05rem' }}
            >
              {opportunity.companyBadge}
            </div>
            <div>
              <div className="upvanta-opp-badges">
                <span className={`upvanta-pill ${opportunity.kind === 'JOB' ? 'pill-violet' : 'pill-blue'}`}>
                  {opportunity.kind === 'JOB' ? t('discovery.jobBadge') : t('discovery.internshipBadge')}
                </span>
                <span className="upvanta-pill pill-neutral">{t('discovery.demoPreviewBadge')}</span>
              </div>
              <h1 style={{ fontSize: '1.55rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                {opportunity.title}
              </h1>
              <div style={{ fontSize: '0.96rem', color: 'var(--text-secondary)', fontWeight: 600, marginTop: 4 }}>
                {opportunity.company}
              </div>
            </div>
          </div>

          <button
            type="button"
            className={`upvanta-bookmark-btn ${isBookmarked ? 'active' : ''}`}
            onClick={handleToggleBookmark}
            aria-label={isBookmarked ? t('discovery.removeBookmark') : t('discovery.bookmarkOpp')}
          >
            <Bookmark size={18} fill={isBookmarked ? '#1769E0' : 'none'} />
          </button>
        </div>

        <div className="upvanta-device-meta-grid" style={{ marginBottom: 22 }}>
          <div className="upvanta-device-meta-item">
            <div className="vylo-meta-label">Location & Mode</div>
            <div className="vylo-meta-value">
              <MapPin size={15} color="#1769E0" />
              <span>{opportunity.location} ({opportunity.workMode})</span>
            </div>
          </div>
          <div className="upvanta-device-meta-item">
            <div className="vylo-meta-label">Duration</div>
            <div className="vylo-meta-value">
              <Clock size={15} color="#7656E8" />
              <span>{opportunity.duration}</span>
            </div>
          </div>
          <div className="upvanta-device-meta-item">
            <div className="vylo-meta-label">Compensation</div>
            <div className="vylo-meta-value">
              <Wallet size={15} color="#16A36A" />
              <span>{opportunity.stipendText}</span>
            </div>
          </div>
          <div className="upvanta-device-meta-item">
            <div className="vylo-meta-label">Experience</div>
            <div className="vylo-meta-value">
              <Briefcase size={15} color="#F59E0B" />
              <span>{opportunity.experienceText}</span>
            </div>
          </div>
        </div>

        {applySuccess && <Alert type="success" message={applySuccess} />}
        {applyError && (
          <div className="alert alert-error" role="alert">
            <AlertTriangle size={18} className="alert-icon" />
            <div style={{ flex: 1 }}>
              <div>{applyError}</div>
              <Link to="/subscriptions" style={{ color: '#1769E0', fontWeight: 700, fontSize: '0.84rem', display: 'inline-block', marginTop: 6 }}>
                View Plans & Upgrade Quota →
              </Link>
            </div>
          </div>
        )}

        <div style={{ marginBottom: 22 }}>
          <h2 style={{ fontSize: '1.08rem', fontWeight: 700, marginBottom: 8 }}>{t('discovery.aboutRole')}</h2>
          <p style={{ color: 'var(--text-secondary)', lineHeight: 1.6, fontSize: '0.93rem' }}>
            {opportunity.description}
          </p>
        </div>

        <div style={{ marginBottom: 22 }}>
          <h2 style={{ fontSize: '1.08rem', fontWeight: 700, marginBottom: 8 }}>{t('discovery.responsibilities')}</h2>
          <ul style={{ paddingLeft: 20, color: 'var(--text-secondary)', lineHeight: 1.7, fontSize: '0.92rem' }}>
            {opportunity.responsibilities.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>

        <div style={{ marginBottom: 22 }}>
          <h2 style={{ fontSize: '1.08rem', fontWeight: 700, marginBottom: 8 }}>{t('discovery.skillsRequired')}</h2>
          <div className="upvanta-opp-skills">
            {opportunity.skills.map((skill) => (
              <span key={skill} className="upvanta-skill-chip">{skill}</span>
            ))}
          </div>
        </div>

        <div style={{ marginBottom: 22 }}>
          <h2 style={{ fontSize: '1.08rem', fontWeight: 700, marginBottom: 8 }}>{t('discovery.eligibility')}</h2>
          <p style={{ color: 'var(--text-secondary)', lineHeight: 1.55, fontSize: '0.92rem' }}>
            {opportunity.eligibility}
          </p>
        </div>

        <div style={{ marginBottom: 24, padding: 16, borderRadius: 12, background: 'var(--bg-elevated)', border: '1px solid var(--border-color)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 6 }}>
            <Building2 size={16} color="#1769E0" />
            <span>About {opportunity.company}</span>
          </div>
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            {opportunity.companyInfo}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, paddingTop: 16, borderTop: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            {isAuthenticated && quotaInfo ? (
              <span>
                Active Plan: <strong style={{ color: 'var(--text-primary)' }}>{quotaInfo.planName}</strong> • Remaining Applications:{' '}
                <strong style={{ color: '#1769E0' }}>
                  {quotaInfo.isUnlimited ? t('common.unlimited') : quotaInfo.remaining}
                </strong>
              </span>
            ) : (
              <span>Sign in with your UPVANTA account to apply using your monthly plan quota.</span>
            )}
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link to="/resumes" className="btn-secondary">
              <CheckCircle2 size={15} />
              <span>Attach / Edit Resume</span>
            </Link>
            <button
              type="button"
              className="btn-primary"
              style={{ width: 'auto', padding: '10px 22px' }}
              onClick={handleApply}
              disabled={applying}
            >
              <Send size={15} />
              <span>{applying ? t('discovery.applying') : isAuthenticated ? t('discovery.applyNow') : t('common.signInToContinue')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OpportunityDetails;
