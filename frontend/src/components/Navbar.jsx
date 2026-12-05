import React from 'react';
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
  FileText
} from 'lucide-react';
import { Link, useNavigate } from '../Router';
import { useAuth } from '../context/AuthContext';

export const Navbar = () => {
  const { user, isAuthenticated, logout, mustChangePassword } = useAuth();
  const navigate = useNavigate();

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
          placeholder="Search videos, creators, and streams..."
          className="navbar-search-input"
        />
        <button className="navbar-search-btn" aria-label="Search">
          <Search size={18} />
        </button>
      </div>

      {/* Actions */}
      <div className="navbar-actions">
        {/* Public Space Link */}
        <Link
          to="/public-space"
          className="btn-outline"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            borderColor: 'rgba(255, 0, 51, 0.4)'
          }}
          title="VYLO Public Space"
        >
          <Radio size={16} color="var(--brand-red)" />
          <span>Public Space</span>
        </Link>

        {/* Subscriptions Link */}
        <Link
          to="/subscriptions"
          className="btn-outline"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            borderColor: 'rgba(251, 191, 36, 0.4)'
          }}
          title="VYLO Subscriptions & Applications"
        >
          <Crown size={16} color="#fbbf24" />
          <span>Subscriptions</span>
        </Link>

        {/* Resume Builder Link */}
        <Link
          to="/resumes"
          className="btn-outline"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            borderColor: 'rgba(99, 102, 241, 0.4)'
          }}
          title="VYLO Premium Resume Builder"
        >
          <FileText size={16} color="#818cf8" />
          <span>Resume Builder</span>
        </Link>

        {mustChangePassword && (
          <Link
            to="/change-password"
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
            <span>Password Change Required</span>
          </Link>
        )}

        {isAuthenticated ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', maxWidth: '100%' }}>
            <Link
              to="/account"
              className="btn-outline"
              title="Security & Account Audit"
            >
              <ShieldCheck size={16} color="#4ade80" />
              <span>Security</span>
            </Link>

            <Link
              to="/change-password"
              className="btn-outline"
              title="Change Password"
            >
              <KeyRound size={16} />
              <span>Password</span>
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
              <span style={{ fontWeight: 500 }}>{user?.name || 'Creator'}</span>
            </div>

            <button
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="btn-outline"
              style={{ padding: '8px' }}
              title="Sign Out"
              aria-label="Sign out"
            >
              <LogOut size={16} />
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: '10px' }}>
            <Link
              to="/login"
              className="btn-primary"
              style={{ width: 'auto', padding: '8px 18px', fontSize: '0.9rem' }}
            >
              <UserIcon size={16} />
              <span>Sign In</span>
            </Link>
          </div>
        )}
      </div>
    </header>
  );
};
