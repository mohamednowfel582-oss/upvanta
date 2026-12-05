import React from 'react';
import { ShieldCheck, Globe } from 'lucide-react';
import { Link } from '../Router';
import { UpvantaLogo } from './UpvantaLogo';
import { useLanguage } from '../context/LanguageContext';

export const Footer = () => {
  const { t, language } = useLanguage();

  return (
    <footer className="upvanta-footer">
      <div className="upvanta-footer-inner">
        <div className="upvanta-footer-brand">
          <Link to="/" aria-label="UPVANTA Home">
            <UpvantaLogo size="md" variant="light" showTagline />
          </Link>
          <p className="upvanta-footer-desc">
            {t('brand.positioning')}
          </p>
          <div className="upvanta-footer-meta">
            <span>
              <ShieldCheck size={14} color="#16A36A" /> UPVANTA Career Ecosystem
            </span>
            <span>
              <Globe size={14} color="#1769E0" /> {(language || 'en').toUpperCase()}
            </span>
          </div>
        </div>

        <div className="upvanta-footer-cols">
          <div className="upvanta-footer-col">
            <h4>{t('nav.discover')}</h4>
            <Link to="/internships">{t('nav.internships')}</Link>
            <Link to="/jobs">{t('nav.jobs')}</Link>
            <Link to="/trainings">{t('nav.onlineTrainings')}</Link>
            <Link to="/resumes">{t('nav.resumeBuilder')}</Link>
          </div>

          <div className="upvanta-footer-col">
            <h4>{t('nav.communityPlatform')}</h4>
            <Link to="/public-space">{t('nav.publicSpace')}</Link>
            <Link to="/subscriptions">{t('nav.subscriptions')}</Link>
            <Link to="/profile">{t('nav.myProfile')}</Link>
          </div>

          <div className="upvanta-footer-col">
            <h4>{t('nav.security')}</h4>
            <Link to="/account">{t('nav.accountSecurity')}</Link>
            <Link to="/login-activity">{t('deviceSecurity.viewLoginActivity')}</Link>
            <Link to="/forgot-password">{t('auth.forgotPassword')}</Link>
          </div>
        </div>
      </div>

      <div className="upvanta-footer-bottom">
        <span>© {new Date().getFullYear()} UPVANTA. Learn. Intern. Work. Grow.</span>
        <span>All 6 Security, Career & Collaboration Modules Active</span>
      </div>
    </footer>
  );
};

export default Footer;
