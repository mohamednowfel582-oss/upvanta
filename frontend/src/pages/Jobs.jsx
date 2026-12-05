import React, { useState, useEffect, useMemo } from 'react';
import { Building2, Search, SlidersHorizontal, Info, RotateCcw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  DEMO_OPPORTUNITIES,
  getSavedOpportunityIds,
  toggleSavedOpportunity
} from '../data/demoOpportunities';
import { OpportunityCard } from '../components/OpportunityCard';

export const Jobs = () => {
  const { user } = useAuth();
  const { t } = useLanguage();

  const [query, setQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [modeFilter, setModeFilter] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [savedIds, setSavedIds] = useState(() => getSavedOpportunityIds(user?.id));

  useEffect(() => {
    setSavedIds(getSavedOpportunityIds(user?.id));
  }, [user?.id]);

  const jobs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = DEMO_OPPORTUNITIES.filter((item) => {
      if (item.kind !== 'JOB') return false;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !item.company.toLowerCase().includes(q) &&
        !item.skills.some((s) => s.toLowerCase().includes(q))
      ) {
        return false;
      }
      if (locationFilter && item.location !== locationFilter) return false;
      if (categoryFilter && item.category !== categoryFilter) return false;
      if (modeFilter && item.workMode !== modeFilter) return false;
      return true;
    });

    if (sortBy === 'salary') {
      return [...list].sort((a, b) => b.stipendMonthly - a.stipendMonthly);
    }
    return [...list].sort((a, b) => a.postedOrder - b.postedOrder);
  }, [query, locationFilter, categoryFilter, modeFilter, sortBy]);

  const handleToggleBookmark = (id) => {
    const { savedIds: next } = toggleSavedOpportunity(user?.id, id);
    setSavedIds(next);
  };

  return (
    <div className="page-wrapper">
      <div className="upvanta-section-header" style={{ marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 10 }}>
            <Building2 size={26} color="#7656E8" />
            <span>{t('nav.jobs')}</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: 4 }}>
            Entry-level and fresher full-time opportunities with transparent compensation details.
          </p>
        </div>

        <select
          className="upvanta-select"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          aria-label="Sort jobs"
          style={{ width: 'auto' }}
        >
          <option value="newest">{t('discovery.sortNewest')}</option>
          <option value="salary">{t('discovery.sortStipend')}</option>
        </select>
      </div>

      <div className="upvanta-demo-notice">
        <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>{t('discovery.demoBannerTitle')}:</strong> {t('discovery.demoBannerDesc')}
        </div>
      </div>

      <div className="upvanta-discovery-layout">
        <aside className="upvanta-filter-card" aria-label="Job Filters">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
              <SlidersHorizontal size={16} color="#7656E8" />
              <span>{t('discovery.filters')}</span>
            </h2>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setLocationFilter('');
                setCategoryFilter('');
                setModeFilter('');
              }}
              style={{ background: 'none', border: 'none', color: '#1769E0', fontSize: '0.8rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <RotateCcw size={13} /> {t('discovery.clearFilters')}
            </button>
          </div>

          <div className="form-group">
            <label className="form-label">Job Title or Skill</label>
            <div className="input-container">
              <Search className="input-icon" size={15} />
              <input
                type="text"
                className="form-input"
                style={{ padding: '9px 12px 9px 36px', fontSize: '0.86rem' }}
                placeholder="e.g. Software Engineer, Analyst"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Category</label>
            <select className="upvanta-select" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="">All Categories</option>
              <option value="Web Development">Web Development</option>
              <option value="Data Science">Data Science</option>
              <option value="Marketing">Marketing</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Location</label>
            <select className="upvanta-select" value={locationFilter} onChange={(e) => setLocationFilter(e.target.value)}>
              <option value="">All Locations</option>
              <option value="Bengaluru">Bengaluru</option>
              <option value="Mumbai">Mumbai</option>
              <option value="Remote">Remote</option>
            </select>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Employment Mode</label>
            <select className="upvanta-select" value={modeFilter} onChange={(e) => setModeFilter(e.target.value)}>
              <option value="">Any Mode</option>
              <option value="In-office">In-office</option>
              <option value="Work From Home">Remote</option>
            </select>
          </div>
        </aside>

        <div>
          <div style={{ marginBottom: 14, fontSize: '0.88rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
            Showing {jobs.length} preview fresher job(s)
          </div>

          {jobs.length === 0 ? (
            <div className="vylo-sec-card vylo-empty-state">
              <Building2 size={36} color="#7656E8" style={{ margin: '0 auto 10px' }} />
              <h3>{t('discovery.noResultsTitle')}</h3>
              <p>{t('discovery.noResultsDesc')}</p>
            </div>
          ) : (
            <div className="upvanta-opp-list">
              {jobs.map((opp) => (
                <OpportunityCard
                  key={opp.id}
                  opportunity={opp}
                  isBookmarked={savedIds.includes(opp.id)}
                  onToggleBookmark={handleToggleBookmark}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Jobs;
