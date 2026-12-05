import React from 'react';
import {
  MapPin,
  Clock,
  Wallet,
  Bookmark,
  ArrowUpRight,
  Briefcase,
  Laptop,
  Calendar
} from 'lucide-react';
import { Link } from '../Router';
import { useLanguage } from '../context/LanguageContext';

export const OpportunityCard = ({ opportunity, isBookmarked = false, onToggleBookmark }) => {
  const { t } = useLanguage();

  return (
    <article className="upvanta-opp-card">
      <div className="upvanta-opp-card-top">
        <div className="upvanta-opp-title-wrap">
          <div
            className="upvanta-company-badge"
            style={{ backgroundColor: opportunity.badgeColor || '#1769E0' }}
            aria-hidden="true"
          >
            {opportunity.companyBadge || opportunity.company.slice(0, 2).toUpperCase()}
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="upvanta-opp-badges">
              <span className={`upvanta-pill ${opportunity.kind === 'JOB' ? 'pill-violet' : 'pill-blue'}`}>
                {opportunity.kind === 'JOB' ? t('discovery.jobBadge') : t('discovery.internshipBadge')}
              </span>
              {opportunity.fresherFriendly && (
                <span className="upvanta-pill pill-green">{t('discovery.fresherFriendly')}</span>
              )}
              <span className="upvanta-pill pill-neutral">{t('discovery.demoPreviewBadge')}</span>
            </div>
            <h3 className="upvanta-opp-title">
              <Link to={`/opportunities/${opportunity.id}`}>{opportunity.title}</Link>
            </h3>
            <div className="upvanta-opp-company">{opportunity.company}</div>
          </div>
        </div>

        <button
          type="button"
          className={`upvanta-bookmark-btn ${isBookmarked ? 'active' : ''}`}
          onClick={() => onToggleBookmark?.(opportunity.id)}
          aria-label={isBookmarked ? t('discovery.removeBookmark') : t('discovery.bookmarkOpp')}
          aria-pressed={isBookmarked}
          title={isBookmarked ? t('discovery.removeBookmark') : t('discovery.bookmarkOpp')}
        >
          <Bookmark size={17} fill={isBookmarked ? '#1769E0' : 'none'} />
        </button>
      </div>

      <div className="upvanta-opp-meta-grid">
        <div className="upvanta-opp-meta">
          <MapPin size={14} />
          <span>{opportunity.location} ({opportunity.workMode})</span>
        </div>
        <div className="upvanta-opp-meta">
          <Clock size={14} />
          <span>{opportunity.duration}</span>
        </div>
        <div className="upvanta-opp-meta">
          <Wallet size={14} />
          <span>{opportunity.stipendText}</span>
        </div>
        <div className="upvanta-opp-meta">
          {opportunity.kind === 'JOB' ? <Briefcase size={14} /> : <Laptop size={14} />}
          <span>{opportunity.isPartTime ? 'Part-time' : opportunity.workMode}</span>
        </div>
      </div>

      <div className="upvanta-opp-skills">
        {opportunity.skills.slice(0, 4).map((skill) => (
          <span key={skill} className="upvanta-skill-chip">
            {skill}
          </span>
        ))}
      </div>

      <div className="upvanta-opp-footer">
        <span className="upvanta-opp-posted">
          <Calendar size={13} /> {opportunity.postedLabel}
        </span>

        <Link to={`/opportunities/${opportunity.id}`} className="btn-primary upvanta-view-btn">
          <span>{t('discovery.viewDetails')}</span>
          <ArrowUpRight size={15} />
        </Link>
      </div>
    </article>
  );
};

export default OpportunityCard;
