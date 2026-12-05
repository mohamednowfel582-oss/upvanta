import React, { useState, useEffect, useRef } from 'react';
import {
  Briefcase,
  Building2,
  GraduationCap,
  FileText,
  Radio,
  Crown,
  Bell,
  ShieldCheck,
  Activity,
  MonitorSmartphone,
  Globe,
  User as UserIcon,
  LogOut,
  AlertTriangle,
  ChevronDown,
  Menu,
  X
} from 'lucide-react';
import { Link, useNavigate, useLocation } from '../Router';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { publicSpaceAPI } from '../services/api';
import { UpvantaLogo } from './UpvantaLogo';
import { LanguageSelector } from './LanguageSelector';

export const Navbar = () => {
  const { user, isAuthenticated, logout, mustChangePassword } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const profileRef = useRef(null);

  useEffect(() => {
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setProfileMenuOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setUnreadCount(0);
      return;
    }
    let cancelled = false;
    publicSpaceAPI
      .getUnreadNotificationCount()
      .then((res) => {
        if (!cancelled && typeof res?.unreadCount === 'number') {
          setUnreadCount(res.unreadCount);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, pathname]);

  const navLinks = [
    { to: '/internships', label: t('nav.internships'), icon: Briefcase },
    { to: '/jobs', label: t('nav.jobs'), icon: Building2 },
    { to: '/trainings', label: t('nav.onlineTrainings'), icon: GraduationCap },
    { to: '/resumes', label: t('nav.resumeBuilder'), icon: FileText },
    { to: '/public-space', label: t('nav.publicSpace'), icon: Radio },
    { to: '/subscriptions', label: t('nav.subscriptions'), icon: Crown }
  ];

  const isActivePath = (target) => {
    if (target === '/public-space') return pathname.startsWith('/public-space');
    if (target === '/resumes') return pathname.startsWith('/resumes');
    return pathname === target;
  };

  const handleLogout = async () => {
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
    await logout();
    navigate('/login');
  };

  return (
    <header className="navbar">
      {/* Left: Brand Logo & Wordmark */}
      <Link to="/" className="navbar-brand" aria-label="UPVANTA Home">
        <UpvantaLogo size="md" variant="light" />
      </Link>

      {/* Center: Primary Navigation */}
      <nav className="navbar-nav-links" aria-label="Primary Navigation">
        {navLinks.map((item) => {
          const IconComp = item.icon;
          const active = isActivePath(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`navbar-nav-link ${active ? 'active' : ''}`}
            >
              <IconComp size={15} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Right: Language, Notifications, Profile / Auth Actions */}
      <div className="navbar-actions">
        {mustChangePassword && (
          <Link
            to="/change-password"
            className="nav-desktop-link"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              backgroundColor: '#FEF2F2',
              border: '1px solid rgba(229, 72, 77, 0.4)',
              color: '#B91C1C',
              padding: '6px 10px',
              borderRadius: '999px',
              fontSize: '0.76rem',
              fontWeight: 700
            }}
          >
            <AlertTriangle size={14} color="#E5484D" />
            <span>{t('nav.passwordChangeRequired')}</span>
          </Link>
        )}

        <LanguageSelector variant="navbar" />

        {isAuthenticated && (
          <Link
            to="/public-space?tab=notifications"
            className="nav-icon-btn"
            aria-label={t('nav.notifications')}
            title={t('nav.notifications')}
          >
            <Bell size={17} />
            {unreadCount > 0 && (
              <span className="nav-notif-dot">{unreadCount > 9 ? '9+' : unreadCount}</span>
            )}
          </Link>
        )}

        {isAuthenticated ? (
          <div className="profile-menu-wrap nav-desktop-auth" ref={profileRef}>
            <button
              type="button"
              className="profile-trigger-btn"
              onClick={() => setProfileMenuOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={profileMenuOpen}
            >
              <span className="profile-avatar-circle">
                {user?.name ? user.name[0].toUpperCase() : 'U'}
              </span>
              <span style={{ maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user?.name || t('nav.creator')}
              </span>
              <ChevronDown size={14} />
            </button>

            {profileMenuOpen && (
              <div className="profile-dropdown-menu" role="menu">
                <div className="profile-dropdown-header">
                  <strong>{user?.name || t('nav.creator')}</strong>
                  <span>{user?.email || ''}</span>
                </div>

                <Link
                  to="/profile"
                  className="profile-dropdown-item"
                  role="menuitem"
                  onClick={() => setProfileMenuOpen(false)}
                >
                  <UserIcon size={15} color="#1769E0" />
                  <span>{t('nav.myProfile')}</span>
                </Link>

                <Link
                  to="/account"
                  className="profile-dropdown-item"
                  role="menuitem"
                  onClick={() => setProfileMenuOpen(false)}
                >
                  <ShieldCheck size={15} color="#16A36A" />
                  <span>{t('nav.accountSecurity')}</span>
                </Link>

                <Link
                  to="/login-activity"
                  className="profile-dropdown-item"
                  role="menuitem"
                  onClick={() => setProfileMenuOpen(false)}
                >
                  <Activity size={15} color="#1769E0" />
                  <span>{t('deviceSecurity.viewLoginActivity')}</span>
                </Link>

                <Link
                  to="/account#devices-sessions"
                  className="profile-dropdown-item"
                  role="menuitem"
                  onClick={() => setProfileMenuOpen(false)}
                >
                  <MonitorSmartphone size={15} color="#7656E8" />
                  <span>{t('nav.devicesSessions')}</span>
                </Link>

                <Link
                  to="/account#language-preferences"
                  className="profile-dropdown-item"
                  role="menuitem"
                  onClick={() => setProfileMenuOpen(false)}
                >
                  <Globe size={15} color="#1769E0" />
                  <span>{t('nav.languagePrefs')}</span>
                </Link>

                <Link
                  to="/subscriptions"
                  className="profile-dropdown-item"
                  role="menuitem"
                  onClick={() => setProfileMenuOpen(false)}
                >
                  <Crown size={15} color="#F59E0B" />
                  <span>{t('nav.mySubscriptions')}</span>
                </Link>

                <div className="profile-dropdown-divider" />

                <button
                  type="button"
                  className="profile-dropdown-item danger"
                  role="menuitem"
                  onClick={handleLogout}
                >
                  <LogOut size={15} />
                  <span>{t('nav.signOut')}</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="nav-desktop-auth" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <Link to="/login" className="btn-outline" style={{ padding: '7px 14px' }}>
              <span>{t('nav.signIn')}</span>
            </Link>
            <Link
              to="/register"
              className="btn-primary"
              style={{ width: 'auto', padding: '8px 16px', fontSize: '0.88rem' }}
            >
              <span>{t('nav.register')}</span>
            </Link>
          </div>
        )}

        {/* Mobile / Compact Drawer Trigger */}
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

      {/* Responsive Mobile & Tablet Navigation Drawer */}
      {mobileMenuOpen && (
        <nav className="nav-mobile-drawer" aria-label={t('common.menu')}>
          {navLinks.map((item) => {
            const IconComp = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="btn-outline"
                onClick={() => setMobileMenuOpen(false)}
              >
                <IconComp size={15} color="#1769E0" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className="nav-mobile-lang-row">
            <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
              {t('nav.language')}:
            </span>
            <LanguageSelector variant="mobile" />
          </div>

          {isAuthenticated ? (
            <>
              <Link to="/public-space?tab=notifications" className="btn-outline" onClick={() => setMobileMenuOpen(false)}>
                <Bell size={15} color="#1769E0" />
                <span>{t('nav.notifications')}{unreadNotifCount > 0 ? ` (${unreadNotifCount})` : ''}</span>
              </Link>
              <Link to="/profile" className="btn-outline" onClick={() => setMobileMenuOpen(false)}>
                <UserIcon size={15} color="#1769E0" />
                <span>{t('nav.myProfile')}</span>
              </Link>
              <Link to="/account" className="btn-outline" onClick={() => setMobileMenuOpen(false)}>
                <ShieldCheck size={15} color="#16A36A" />
                <span>{t('nav.accountSecurity')}</span>
              </Link>
              <Link to="/login-activity" className="btn-outline" onClick={() => setMobileMenuOpen(false)}>
                <Activity size={15} color="#1769E0" />
                <span>{t('deviceSecurity.viewLoginActivity')}</span>
              </Link>
              <button
                type="button"
                className="btn-outline vylo-btn-danger-outline"
                onClick={handleLogout}
              >
                <LogOut size={15} />
                <span>{t('nav.signOut')}</span>
              </button>
            </>
          ) : (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <Link
                to="/login"
                className="btn-outline"
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={() => setMobileMenuOpen(false)}
              >
                <span>{t('nav.signIn')}</span>
              </Link>
              <Link
                to="/register"
                className="btn-primary"
                style={{ flex: 1, width: 'auto', padding: '9px 14px', fontSize: '0.9rem' }}
                onClick={() => setMobileMenuOpen(false)}
              >
                <span>{t('nav.register')}</span>
              </Link>
            </div>
          )}
        </nav>
      )}
    </header>
  );
};
