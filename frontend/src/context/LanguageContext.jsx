import React, { createContext, useContext, useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { useAuth } from './AuthContext';
import { languageAPI } from '../services/api';
import {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
  SUPPORTED_CODES,
  getLanguageMeta,
  translate
} from '../i18n';

const FrenchOTPModal = lazy(() =>
  import('../components/FrenchOTPModal').then((m) => ({ default: m.FrenchOTPModal || m.default }))
);

const LanguageContext = createContext(null);

const STORAGE_ACTIVE_KEY = 'vylo_language';
const STORAGE_GUEST_KEY = 'vylo_guest_language';

function getInitialLanguage() {
  const hasToken = Boolean(localStorage.getItem('vylo_token'));
  if (hasToken) {
    const saved = localStorage.getItem(STORAGE_ACTIVE_KEY);
    if (saved && SUPPORTED_CODES.includes(saved)) {
      return saved;
    }
  } else {
    const guestSaved = localStorage.getItem(STORAGE_GUEST_KEY);
    if (guestSaved && SUPPORTED_CODES.includes(guestSaved) && guestSaved !== 'fr') {
      return guestSaved;
    }
    const browserLang = (navigator.language || '').split('-')[0].toLowerCase();
    if (SUPPORTED_CODES.includes(browserLang) && browserLang !== 'fr') {
      return browserLang;
    }
  }
  return DEFAULT_LANGUAGE;
}

export const LanguageProvider = ({ children }) => {
  const { user, isAuthenticated, loading: authLoading, setUser } = useAuth();

  const [language, setLanguage] = useState(getInitialLanguage);
  const [updatingLanguage, setUpdatingLanguage] = useState(false);
  const [showFrenchModal, setShowFrenchModal] = useState(false);
  const [frenchAuthMode, setFrenchAuthMode] = useState(false); // true if unauthenticated user tries French
  const [languageError, setLanguageError] = useState('');
  const [languageNotice, setLanguageNotice] = useState('');
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  // Reflect active language on <html> element
  useEffect(() => {
    const meta = getLanguageMeta(language);
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.direction || 'ltr';
  }, [language]);

  // Synchronize with backend user profile on login/mount, or guest storage on logout
  useEffect(() => {
    if (authLoading) return;

    let cancelled = false;

    const syncPreference = async () => {
      if (isAuthenticated) {
        const profileLang = user?.preferredLanguage;
        if (profileLang && SUPPORTED_CODES.includes(profileLang)) {
          setLanguage(profileLang);
          localStorage.setItem(STORAGE_ACTIVE_KEY, profileLang);
        }

        try {
          const res = await languageAPI.getPreference();
          if (!cancelled && res?.success && SUPPORTED_CODES.includes(res.language)) {
            setLanguage(res.language);
            localStorage.setItem(STORAGE_ACTIVE_KEY, res.language);
          }
        } catch {
          // Keep profile/fallback if network offline
        }
      } else {
        const guestLang = localStorage.getItem(STORAGE_GUEST_KEY);
        if (guestLang && SUPPORTED_CODES.includes(guestLang) && guestLang !== 'fr') {
          setLanguage(guestLang);
          localStorage.setItem(STORAGE_ACTIVE_KEY, guestLang);
        } else {
          const browserLang = (navigator.language || '').split('-')[0].toLowerCase();
          const fallback = SUPPORTED_CODES.includes(browserLang) && browserLang !== 'fr'
            ? browserLang
            : DEFAULT_LANGUAGE;
          setLanguage(fallback);
          localStorage.setItem(STORAGE_ACTIVE_KEY, fallback);
        }
      }
    };

    syncPreference();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, authLoading, user?.id]);

  const showTimedNotice = useCallback((msg) => {
    setLanguageNotice(msg);
    setTimeout(() => {
      setLanguageNotice((prev) => (prev === msg ? '' : prev));
    }, 4000);
  }, []);

  const selectLanguage = useCallback(
    async (targetCode) => {
      setLanguageError('');
      const normalized = String(targetCode || '').trim().toLowerCase();
      if (!SUPPORTED_CODES.includes(normalized)) {
        setLanguageError(translate(language, 'common.somethingWentWrong'));
        return { success: false };
      }

      if (normalized === language) {
        return { success: true, unchanged: true };
      }

      // French requires authenticated email OTP verification before switching
      if (normalized === 'fr') {
        if (!isAuthenticated) {
          setFrenchAuthMode(true);
          setShowFrenchModal(true);
          return { success: false, requiresAuth: true };
        }
        setFrenchAuthMode(false);
        setShowFrenchModal(true);
        return { success: false, requiresOTP: true };
      }

      // Other 5 languages switch immediately without OTP
      if (isAuthenticated) {
        try {
          setUpdatingLanguage(true);
          const res = await languageAPI.updatePreference(normalized);
          if (res?.success) {
            setLanguage(normalized);
            localStorage.setItem(STORAGE_ACTIVE_KEY, normalized);
            if (user) {
              setUser((prev) => (prev ? { ...prev, preferredLanguage: normalized } : prev));
            }
            setHistoryRefreshKey((k) => k + 1);
            const meta = getLanguageMeta(normalized);
            showTimedNotice(translate(normalized, 'language.switchedToast', { name: meta.nativeName }));
            return { success: true, language: normalized };
          }
          throw new Error(res?.message || 'Failed to update language.');
        } catch (err) {
          setLanguageError(err.message || translate(language, 'common.somethingWentWrong'));
          return { success: false, error: err.message };
        } finally {
          setUpdatingLanguage(false);
        }
      } else {
        setLanguage(normalized);
        localStorage.setItem(STORAGE_GUEST_KEY, normalized);
        localStorage.setItem(STORAGE_ACTIVE_KEY, normalized);
        const meta = getLanguageMeta(normalized);
        showTimedNotice(translate(normalized, 'language.switchedToast', { name: meta.nativeName }));
        return { success: true, language: normalized };
      }
    },
    [language, isAuthenticated, user, setUser, showTimedNotice]
  );

  const handleFrenchVerified = useCallback(
    (res) => {
      setShowFrenchModal(false);
      setFrenchAuthMode(false);
      setLanguage('fr');
      localStorage.setItem(STORAGE_ACTIVE_KEY, 'fr');
      if (user) {
        setUser((prev) => (prev ? { ...prev, preferredLanguage: 'fr' } : prev));
      }
      setHistoryRefreshKey((k) => k + 1);
      showTimedNotice(translate('fr', 'language.switchedToast', { name: 'Français' }));
      return res;
    },
    [user, setUser, showTimedNotice]
  );

  const t = useCallback(
    (key, params) => translate(language, key, params),
    [language]
  );

  return (
    <LanguageContext.Provider
      value={{
        language,
        languageMeta: getLanguageMeta(language),
        supportedLanguages: SUPPORTED_LANGUAGES,
        updatingLanguage,
        languageError,
        languageNotice,
        historyRefreshKey,
        clearLanguageError: () => setLanguageError(''),
        selectLanguage,
        t
      }}
    >
      {children}

      {showFrenchModal && (
        <Suspense fallback={null}>
          <FrenchOTPModal
            user={user}
            isAuthenticated={isAuthenticated}
            authRequiredOnly={frenchAuthMode}
            onVerified={handleFrenchVerified}
            onClose={() => {
              setShowFrenchModal(false);
              setFrenchAuthMode(false);
            }}
          />
        </Suspense>
      )}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
};
