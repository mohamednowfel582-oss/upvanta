import React, { createContext, useContext, useState, useEffect } from 'react';
import { authAPI } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('vylo_token'));
  const [mustChangePassword, setMustChangePassword] = useState(() => {
    return localStorage.getItem('vylo_must_change_password') === 'true';
  });
  const [loading, setLoading] = useState(true);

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
            logout();
          }
        } catch {
          // Token expired or invalid
          logout();
        }
      }
      setLoading(false);
    };

    initAuth();
  }, []);

  const login = async (identifier, password) => {
    const data = await authAPI.login(identifier, password);
    if (data.success && data.token) {
      localStorage.setItem('vylo_token', data.token);
      setToken(data.token);
      setUser(data.user);

      const requiresPasswordChange = Boolean(data.mustChangePassword || data.user?.mustChangePassword);
      setMustChangePassword(requiresPasswordChange);
      localStorage.setItem('vylo_must_change_password', String(requiresPasswordChange));

      return {
        success: true,
        mustChangePassword: requiresPasswordChange,
        message: data.message,
        user: data.user
      };
    }
    return data;
  };

  const logout = () => {
    localStorage.removeItem('vylo_token');
    localStorage.removeItem('vylo_must_change_password');
    setToken(null);
    setUser(null);
    setMustChangePassword(false);
  };

  const updatePasswordSuccess = () => {
    setMustChangePassword(false);
    localStorage.setItem('vylo_must_change_password', 'false');
    if (user) {
      setUser({ ...user, mustChangePassword: false });
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(token && user),
        mustChangePassword,
        login,
        logout,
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
