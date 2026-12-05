import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authAPI } from '../services/api';
import { useNavigate } from '../Router';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('vylo_token'));
  const [mustChangePassword, setMustChangePassword] = useState(() => {
    return localStorage.getItem('vylo_must_change_password') === 'true';
  });
  const [loading, setLoading] = useState(true);
  const [sessionNotice, setSessionNotice] = useState('');
  const navigate = useNavigate();

  const clearLocalSession = useCallback(() => {
    localStorage.removeItem('vylo_token');
    localStorage.removeItem('vylo_must_change_password');
    setToken(null);
    setUser(null);
    setMustChangePassword(false);
  }, []);

  // Listen for global SESSION_REVOKED / 401 invalidation events from API calls
  useEffect(() => {
    const handleSessionRevoked = (event) => {
      const noticeMsg =
        event?.detail?.message || 'Your session has been revoked or expired. Please sign in again.';
      clearLocalSession();
      setSessionNotice(noticeMsg);
      navigate('/login');
    };

    window.addEventListener('vylo:session-revoked', handleSessionRevoked);
    return () => window.removeEventListener('vylo:session-revoked', handleSessionRevoked);
  }, [clearLocalSession, navigate]);

  // Initialize and check current user on mount
  useEffect(() => {
    const initAuth = async () => {
      const savedToken = localStorage.getItem('vylo_token');
      if (savedToken) {
        try {
          const res = await authAPI.getMe();
          if (res.success && res.user) {
            setUser(res.user);
            setMustChangePassword(Boolean(res.user.mustChangePassword));
            localStorage.setItem('vylo_must_change_password', String(Boolean(res.user.mustChangePassword)));
          } else {
            clearLocalSession();
          }
        } catch {
          // Token expired or session revoked
          clearLocalSession();
        }
      }
      setLoading(false);
    };

    initAuth();
  }, [clearLocalSession]);

  const establishAuthenticatedSession = useCallback((data) => {
    if (!data?.success || !data?.token) {
      return null;
    }

    localStorage.setItem('vylo_token', data.token);
    setToken(data.token);
    setUser(data.user);
    setSessionNotice('');

    const requiresPasswordChange = Boolean(data.mustChangePassword || data.user?.mustChangePassword);
    setMustChangePassword(requiresPasswordChange);
    localStorage.setItem('vylo_must_change_password', String(requiresPasswordChange));

    return {
      success: true,
      mustChangePassword: requiresPasswordChange,
      message: data.message,
      user: data.user,
      session: data.session,
      trustedDevice: data.trustedDevice
    };
  }, []);

  const login = async (identifier, password) => {
    setSessionNotice('');
    const data = await authAPI.login(identifier, password);

    // Chrome OTP gate: backend returns requiresOTP with NO token. Do NOT store or issue JWT yet.
    if (data?.requiresOTP || data?.otpRequired) {
      return data;
    }

    if (data?.success && data?.token) {
      return establishAuthenticatedSession(data);
    }

    return data;
  };

  const completeChromeLogin = useCallback(
    (verifyData) => {
      return establishAuthenticatedSession(verifyData);
    },
    [establishAuthenticatedSession]
  );

  const logout = useCallback(
    async ({ skipServerCall = false, notice = '' } = {}) => {
      const activeToken = localStorage.getItem('vylo_token');
      clearLocalSession();
      if (notice) {
        setSessionNotice(notice);
      }
      if (activeToken && !skipServerCall) {
        try {
          await fetch('/api/auth/logout', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${activeToken}`
            },
            body: JSON.stringify({})
          });
        } catch {
          // Best-effort server logout
        }
      }
    },
    [clearLocalSession]
  );

  const updatePasswordSuccess = () => {
    setMustChangePassword(false);
    localStorage.setItem('vylo_must_change_password', 'false');
    if (user) {
      setUser({ ...user, mustChangePassword: false });
    }
  };

  const clearSessionNotice = useCallback(() => setSessionNotice(''), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(token && user),
        mustChangePassword,
        sessionNotice,
        clearSessionNotice,
        login,
        completeChromeLogin,
        logout,
        clearLocalSession,
        updatePasswordSuccess,
        setUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
