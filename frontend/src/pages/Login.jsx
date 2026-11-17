import React, { useState } from 'react';
import { Mail, Lock, Eye, EyeOff, ArrowRight, Loader2, Play } from 'lucide-react';
import { Link, useNavigate } from '../Router';
import { useAuth } from '../context/AuthContext';
import { authAPI } from '../services/api';
import { Alert } from '../components/Alert';

export const Login = () => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');

    if (!identifier.trim()) {
      setError('Please enter your registered email or mobile number.');
      return;
    }

    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);

    try {
      const result = await login(identifier.trim(), password);

      // REQUIREMENT 11: When login returns mustChangePassword: true, redirect the user to /change-password
      if (result.mustChangePassword) {
        setInfo('Temporary password verified. Mandatory password change is required.');
        setTimeout(() => {
          navigate('/change-password');
        }, 600);
      } else {
        navigate('/');
      }
    } catch (err) {
      setError(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleDevResetMohamed = async () => {
    try {
      setLoading(true);
      await authAPI.devResetPassword('mohamednowfel582@vylo.com', 'Password123');
      setIdentifier('mohamednowfel582@vylo.com');
      setPassword('Password123');
      setInfo("Mohamed's password has been reset to Password123. Click Sign In to continue.");
      setError('');
    } catch (err) {
      setError(err.message || 'Failed to reset development password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <div
            style={{
              width: 50,
              height: 50,
              borderRadius: 12,
              background: 'var(--brand-red)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
              boxShadow: '0 4px 14px rgba(255, 0, 51, 0.4)'
            }}
          >
            <Play size={24} fill="#ffffff" color="#ffffff" />
          </div>
          <h1 className="auth-title">Sign In to VYLO</h1>
          <p className="auth-subtitle">
            Enter your registered email address or mobile number to continue.
          </p>
        </div>

        {error && <Alert type="error" message={error} onClose={() => setError('')} />}
        {info && <Alert type="info" message={info} onClose={() => setInfo('')} />}

        <form onSubmit={handleSubmit}>
          {/* Identifier Field */}
          <div className="form-group">
            <label className="form-label">Email or Mobile Number</label>
            <div className="input-container">
              <Mail className="input-icon" size={18} />
              <input
                type="text"
                placeholder="you@vylo.com or +1234567890"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="form-input"
                autoComplete="username"
                disabled={loading}
                required
              />
            </div>
          </div>

          {/* Password Field */}
          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <label className="form-label" style={{ margin: 0 }}>Password</label>
              {/* REQUIREMENT 1: Add Forgot Password link to existing login page */}
              <Link
                to="/forgot-password"
                style={{
                  fontSize: '0.84rem',
                  color: '#3ea6ff',
                  fontWeight: 500
                }}
              >
                Forgot Password?
              </Link>
            </div>
            <div className="input-container">
              <Lock className="input-icon" size={18} />
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="form-input"
                autoComplete="current-password"
                disabled={loading}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="password-toggle-btn"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn-primary"
            disabled={loading}
            style={{ marginTop: 24 }}
          >
            {loading ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span>Signing in...</span>
              </>
            ) : (
              <>
                <span>Sign In</span>
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>

        <div style={{ marginTop: 24, textAlign: 'center', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
          Don't have an account?{' '}
          <Link to="/register" style={{ color: 'var(--brand-red)', fontWeight: 600 }}>
            Create Account
          </Link>
        </div>

        {/* Development Helper Box */}
        {(import.meta.env.DEV || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') && (
          <div
            style={{
              marginTop: 20,
              padding: '12px 14px',
              borderRadius: 10,
              background: 'var(--bg-elevated)',
              border: '1px dashed var(--border-color)',
              fontSize: '0.8rem',
              color: 'var(--text-muted)',
              textAlign: 'left'
            }}
          >
            <div style={{ fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
              🛠️ Local Development Accounts
            </div>
            <div>• Alex Johnson: <code>alex@vylo.com</code> (Password: <code>Password123</code>)</div>
            <div>• Mohamed Nowfel: <code>mohamednowfel582@vylo.com</code> (Password: <code>Password123</code>)</div>
            <button
              type="button"
              onClick={handleDevResetMohamed}
              disabled={loading}
              style={{
                marginTop: 8,
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                padding: '4px 10px',
                borderRadius: 6,
                fontSize: '0.75rem',
                cursor: 'pointer'
              }}
            >
              Reset Mohamed's Password to Password123
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
