import React, { useState } from 'react';
import {
  Play,
  Search,
  ShieldCheck,
  AlertTriangle,
  User as UserIcon,
  LogOut,
  KeyRound,
  Radio,
  Crown,
  FileText,
  Menu,
  X
} from 'lucide-react';
import { Link, useNavigate } from '../Router';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { LanguageSelector } from './LanguageSelector';

export const Navbar = () => {
  const { user, isAuthenticated, logout, mustChangePassword } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="navbar">
      {/* Brand */}
      <Link to="/" className="navbar-brand">
        <div className="navbar-logo-icon">
          <Play size={18} fill="#ffffff" />
        </div>
        <div>
          VYLO<span>.</span>
        </div>
      </Link>

      {/* Search Bar */}
      <div className="navbar-search">
        <input
          type="text"
          placeholder={t('nav.searchPlaceholder')}
          className="navbar-search-input"
        />
        <button className="navbar-search-btn" aria-label={t('nav.searchAria')}>
          <Search size={18} />
        </button>
      </div>

      {/* Desktop Actions + Global Language Selector */}
      <div className="navbar-actions">
        <Link
          to="/public-space"
          className="btn-outline nav-desktop-link"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            borderColor: 'rgba(255, 0, 51, 0.4)'
          }}
          title={t('nav.publicSpace')}
        >
          <Radio size={16} color="var(--brand-red)" />
          <span>{t('nav.publicSpace')}</span>
        </Link>

        <Link
          to="/subscriptions"
          className="btn-outline nav-desktop-link"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            borderColor: 'rgba(251, 191, 36, 0.4)'
          }}
          title={t('nav.subscriptions')}
        >
          <Crown size={16} color="#fbbf24" />
          <span>{t('nav.subscriptions')}</span>
        </Link>

        <Link
          to="/resumes"
          className="btn-outline nav-desktop-link"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            borderColor: 'rgba(99, 102, 241, 0.4)'
          }}
          title={t('nav.resumeBuilder')}
        >
          <FileText size={16} color="#818cf8" />
          <span>{t('nav.resumeBuilder')}</span>
        </Link>

        {/* Language Selector visible in Navbar across desktop/tablet/mobile */}
        <LanguageSelector variant="navbar" />

        {mustChangePassword && (
          <Link
            to="/change-password"
            className="nav-desktop-link"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: 'rgba(239, 68, 68, 0.2)',
              border: '1px solid #ef4444',
              color: '#fca5a5',
              padding: '6px 12px',
              borderRadius: '20px',
              fontSize: '0.82rem',
              fontWeight: 600
            }}
          >
            <AlertTriangle size={15} color="#ef4444" />
            <span>{t('nav.passwordChangeRequired')}</span>
          </Link>
        )}

        {isAuthenticated ? (
          <div className="nav-desktop-auth" style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', maxWidth: '100%' }}>
            <Link
              to="/account"
              className="btn-outline"
              title={t('nav.security')}
            >
              <ShieldCheck size={16} color="#4ade80" />
              <span>{t('nav.security')}</span>
            </Link>

            <Link
              to="/change-password"
              className="btn-outline"
              title={t('nav.password')}
            >
              <KeyRound size={16} />
              <span>{t('nav.password')}</span>
            </Link>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 12px',
                background: 'var(--bg-elevated)',
                borderRadius: '20px',
                fontSize: '0.88rem'
              }}
            >
              <div
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: '50%',
                  background: 'var(--brand-red)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                  fontSize: '0.8rem'
                }}
              >
                {user?.name ? user.name[0].toUpperCase() : 'U'}
              </div>
              <span style={{ fontWeight: 500 }}>{user?.name || t('nav.creator')}</span>
            </div>

            <button
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="btn-outline"
              style={{ padding: '8px' }}
              title={t('nav.signOut')}
              aria-label={t('nav.signOut')}
            >
              <LogOut size={16} />
            </button>
          </div>
        ) : (
          <div className="nav-desktop-auth" style={{ display: 'flex', gap: '10px' }}>
            <Link
              to="/login"
              className="btn-primary"
              style={{ width: 'auto', padding: '8px 18px', fontSize: '0.9rem' }}
            >
              <UserIcon size={16} />
              <span>{t('nav.signIn')}</span>
            </Link>
          </div>
        )}

        {/* Mobile Menu Trigger (< 640px) */}
        <button
          type="button"
          className="btn-outline nav-mobile-toggle"
          onClick={() => setMobileMenuOpen((o) => !o)}
          aria-label={t('common.menu')}
          aria-expanded={mobileMenuOpen}
        >
          {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav className="nav-mobile-drawer" aria-label={t('common.menu')}>
          <Link to="/public-space" className="btn-outline" onClick={() => setMobileMenuOpen(false)}>
            <Radio size={15} color="var(--brand-red)" />
            <span>{t('nav.publicSpace')}</span>
          </Link>
          <Link to="/subscriptions" className="btn-outline" onClick={() => setMobileMenuOpen(false)}>
            <Crown size={15} color="#fbbf24" />
            <span>{t('nav.subscriptions')}</span>
          </Link>
          <Link to="/resumes" className="btn-outline" onClick={() => setMobileMenuOpen(false)}>
            <FileText size={15} color="#818cf8" />
            <span>{t('nav.resumeBuilder')}</span>
          </Link>

          <div className="nav-mobile-lang-row">
            <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
              {t('nav.language')}:
            </span>
            <LanguageSelector variant="mobile" />
          </div>

          {isAuthenticated ? (
            <>
              <Link to="/account" className="btn-outline" onClick={() => setMobileMenuOpen(false)}>
                <ShieldCheck size={15} color="#4ade80" />
                <span>{t('nav.security')}</span>
              </Link>
              <Link to="/change-password" className="btn-outline" onClick={() => setMobileMenuOpen(false)}>
                <KeyRound size={15} />
                <span>{t('nav.password')}</span>
              </Link>
              <button
                type="button"
                className="btn-outline"
                onClick={() => {
                  setMobileMenuOpen(false);
                  logout();
                  navigate('/login');
                }}
                style={{ color: '#f87171', borderColor: 'rgba(239, 68, 68, 0.35)' }}
              >
                <LogOut size={15} />
                <span>{t('nav.signOut')}</span>
              </button>
            </>
          ) : (
            <Link
              to="/login"
              className="btn-primary"
              style={{ padding: '10px 14px', fontSize: '0.9rem' }}
              onClick={() => setMobileMenuOpen(false)}
            >
              <UserIcon size={15} />
              <span>{t('nav.signIn')}</span>
            </Link>
          )}
        </nav>
      )}
    </header>
  );
};
