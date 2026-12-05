import React, { useState, useEffect, useMemo } from 'react';
import { Briefcase, Search, SlidersHorizontal, Info, RotateCcw } from 'lucide-react';
import { useLocation } from '../Router';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  DEMO_OPPORTUNITIES,
  getSavedOpportunityIds,
  toggleSavedOpportunity
} from '../data/demoOpportunities';
import { OpportunityCard } from '../components/OpportunityCard';

export const Internships = () => {
  const { user } = useAuth();
  const { t } = useLanguage();
  const { search } = useLocation();

  const initialParams = useMemo(() => new URLSearchParams(search), [search]);

  const [query, setQuery] = useState(initialParams.get('q') || '');
  const [locationFilter, setLocationFilter] = useState(initialParams.get('location') || '');
  const [categoryFilter, setCategoryFilter] = useState(initialParams.get('category') || '');
  const [modeFilter, setModeFilter] = useState(initialParams.get('mode') || '');
  const [durationFilter, setDurationFilter] = useState('');
  const [minStipend, setMinStipend] = useState('0');
  const [sortBy, setSortBy] = useState('newest');
  const [visibleCount, setVisibleCount] = useState(4);
  const [savedIds, setSavedIds] = useState(() => getSavedOpportunityIds(user?.id));

  useEffect(() => {
    const p = new URLSearchParams(search);
    if (p.has('q')) setQuery(p.get('q') || '');
    if (p.has('location')) setLocationFilter(p.get('location') || '');
    if (p.has('category')) setCategoryFilter(p.get('category') || '');
    if (p.has('mode')) setModeFilter(p.get('mode') || '');
  }, [search]);

  useEffect(() => {
    setSavedIds(getSavedOpportunityIds(user?.id));
  }, [user?.id]);

  const internships = useMemo(() => {
    const q = query.trim().toLowerCase();
    const minVal = parseInt(minStipend || '0', 10);

    const list = DEMO_OPPORTUNITIES.filter((item) => {
      if (item.kind !== 'INTERNSHIP') return false;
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
      if (modeFilter === 'Part-time' && !item.isPartTime) return false;
      if (modeFilter && modeFilter !== 'Part-time' && item.workMode !== modeFilter) return false;
      if (durationFilter && item.durationMonths > parseInt(durationFilter, 10)) return false;
      if (item.stipendMonthly < minVal) return false;
      return true;
    });

    if (sortBy === 'stipend') {
      return [...list].sort((a, b) => b.stipendMonthly - a.stipendMonthly);
    }
    return [...list].sort((a, b) => a.postedOrder - b.postedOrder);
  }, [query, locationFilter, categoryFilter, modeFilter, durationFilter, minStipend, sortBy]);

  const resetFilters = () => {
    setQuery('');
    setLocationFilter('');
    setCategoryFilter('');
    setModeFilter('');
    setDurationFilter('');
    setMinStipend('0');
    setSortBy('newest');
  };

  const handleToggleBookmark = (id) => {
    const { savedIds: next } = toggleSavedOpportunity(user?.id, id);
    setSavedIds(next);
  };

  return (
    <div className="page-wrapper">
      <div className="upvanta-section-header" style={{ marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 10 }}>
            <Briefcase size={26} color="#1769E0" />
            <span>{t('nav.internships')}</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: 4 }}>
            Discover summer, remote, and fresher-friendly internships across India.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <select
            className="upvanta-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort internships"
            style={{ width: 'auto' }}
          >
            <option value="newest">{t('discovery.sortNewest')}</option>
            <option value="stipend">{t('discovery.sortStipend')}</option>
          </select>
        </div>
      </div>

      <div className="upvanta-demo-notice">
        <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>{t('discovery.demoBannerTitle')}:</strong> {t('discovery.demoBannerDesc')}
        </div>
      </div>

      <div className="upvanta-discovery-layout">
        {/* Left Filters */}
        <aside className="upvanta-filter-card" aria-label="Internship Filters">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
              <SlidersHorizontal size={16} color="#1769E0" />
              <span>{t('discovery.filters')}</span>
            </h2>
            <button
              type="button"
              onClick={resetFilters}
              style={{ background: 'none', border: 'none', color: '#1769E0', fontSize: '0.8rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <RotateCcw size={13} /> {t('discovery.clearFilters')}
            </button>
          </div>

          <div className="form-group">
            <label className="form-label">Search Role or Skill</label>
            <div className="input-container">
              <Search className="input-icon" size={15} />
              <input
                type="text"
                className="form-input"
                style={{ padding: '9px 12px 9px 36px', fontSize: '0.86rem' }}
                placeholder="e.g. React, Python, Marketing"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">{t('discovery.categoryLabel')}</label>
            <select className="upvanta-select" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="">All Categories</option>
              <option value="Web Development">Web Development</option>
              <option value="Data Science">Data Science</option>
              <option value="Marketing">Marketing</option>
              <option value="Design">Design</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">{t('discovery.locationLabel')}</label>
            <select className="upvanta-select" value={locationFilter} onChange={(e) => setLocationFilter(e.target.value)}>
              <option value="">All Cities</option>
              <option value="Bengaluru">Bengaluru</option>
              <option value="Mumbai">Mumbai</option>
              <option value="Delhi NCR">Delhi NCR</option>
              <option value="Hyderabad">Hyderabad</option>
              <option value="Pune">Pune</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">{t('discovery.modeLabel')}</label>
            <select className="upvanta-select" value={modeFilter} onChange={(e) => setModeFilter(e.target.value)}>
              <option value="">Any Mode</option>
              <option value="Work From Home">Work From Home</option>
              <option value="Part-time">Part-time</option>
              <option value="In-office">In-office</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Max Duration</label>
            <select className="upvanta-select" value={durationFilter} onChange={(e) => setDurationFilter(e.target.value)}>
              <option value="">Any Duration</option>
              <option value="2">Up to 2 Months</option>
              <option value="3">Up to 3 Months</option>
              <option value="6">Up to 6 Months</option>
            </select>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Minimum Monthly Stipend</label>
            <select className="upvanta-select" value={minStipend} onChange={(e) => setMinStipend(e.target.value)}>
              <option value="0">Any Stipend</option>
              <option value="10000">₹10,000+ /month</option>
              <option value="15000">₹15,000+ /month</option>
              <option value="20000">₹20,000+ /month</option>
            </select>
          </div>
        </aside>

        {/* Results */}
        <div>
          <div style={{ marginBottom: 14, fontSize: '0.88rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
            Showing {Math.min(visibleCount, internships.length)} of {internships.length} preview internships
          </div>

          {internships.length === 0 ? (
            <div className="vylo-sec-card vylo-empty-state">
              <Briefcase size={36} color="#1769E0" style={{ margin: '0 auto 10px' }} />
              <h3>{t('discovery.noResultsTitle')}</h3>
              <p>{t('discovery.noResultsDesc')}</p>
            </div>
          ) : (
            <>
              <div className="upvanta-opp-list">
                {internships.slice(0, visibleCount).map((opp) => (
                  <OpportunityCard
                    key={opp.id}
                    opportunity={opp}
                    isBookmarked={savedIds.includes(opp.id)}
                    onToggleBookmark={handleToggleBookmark}
                  />
                ))}
              </div>

              {visibleCount < internships.length && (
                <div style={{ marginTop: 18, textAlign: 'center' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setVisibleCount((c) => c + 4)}
                  >
                    Load More Internships
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Internships;
