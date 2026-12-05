import React from 'react';
import { GraduationCap, Clock, Users, Sparkles, ArrowRight, Info } from 'lucide-react';
import { Link } from '../Router';
import { useLanguage } from '../context/LanguageContext';
import { DEMO_TRAININGS } from '../data/demoOpportunities';

export const OnlineTrainings = () => {
  const { t } = useLanguage();

  return (
    <div className="page-wrapper">
      <div className="upvanta-section-header" style={{ marginBottom: 18 }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 10 }}>
            <GraduationCap size={26} color="#16A36A" />
            <span>{t('nav.onlineTrainings')}</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: 4 }}>
            Structured skill-building tracks designed to prepare students for internships and placement interviews.
          </p>
        </div>

        <Link to="/resumes" className="btn-secondary">
          <span>{t('discovery.updateResumeSkills')}</span>
          <ArrowRight size={15} />
        </Link>
      </div>

      <div className="upvanta-demo-notice">
        <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>{t('discovery.demoBannerTitle')}:</strong> Course catalog and enrollment endpoints are not yet provisioned on the backend. These tracks preview the planned curriculum linked with UPVANTA Resume Builder and Internships.
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
          gap: 18
        }}
      >
        {DEMO_TRAININGS.map((course) => (
          <div key={course.id} className="vylo-sec-card" style={{ marginBottom: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span className="upvanta-pill pill-blue">{course.category}</span>
              <span className="upvanta-pill pill-neutral">{t('discovery.demoPreviewBadge')}</span>
            </div>

            <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              {course.title}
            </h2>

            <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0 }}>
              {course.summary}
            </p>

            <div className="upvanta-opp-meta-grid" style={{ marginBottom: 4 }}>
              <div className="upvanta-opp-meta">
                <Clock size={14} />
                <span>{course.duration}</span>
              </div>
              <div className="upvanta-opp-meta">
                <Users size={14} />
                <span>{course.learners}</span>
              </div>
              <div className="upvanta-opp-meta">
                <Sparkles size={14} />
                <span>{course.level}</span>
              </div>
            </div>

            <div className="upvanta-opp-skills" style={{ marginBottom: 8 }}>
              {course.skills.map((skill) => (
                <span key={skill} className="upvanta-skill-chip">{skill}</span>
              ))}
            </div>

            <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--border-color)', display: 'flex', gap: 8 }}>
              <Link
                to={`/internships?category=${encodeURIComponent(course.category)}`}
                className="btn-primary"
                style={{ padding: '9px 14px', fontSize: '0.84rem' }}
              >
                <span>{t('discovery.exploreInternships')}</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default OnlineTrainings;
