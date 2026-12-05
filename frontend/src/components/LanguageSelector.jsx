import React, { useState, useRef, useEffect } from 'react';
import { Globe, ChevronDown, Check, Lock } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export const LanguageSelector = ({ variant = 'navbar' }) => {
  const {
    language,
    languageMeta,
    supportedLanguages,
    selectLanguage,
    updatingLanguage,
    t
  } = useLanguage();

  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const handleChoose = async (code) => {
    setOpen(false);
    await selectLanguage(code);
  };

  if (variant === 'settings') {
    return (
      <div className="lang-settings-grid" role="radiogroup" aria-label={t('language.selectorLabel')}>
        {supportedLanguages.map((item) => {
          const isSelected = item.code === language;
          return (
            <button
              key={item.code}
              type="button"
              disabled={updatingLanguage}
              onClick={() => selectLanguage(item.code)}
              className={`lang-option-card ${isSelected ? 'active' : ''}`}
              aria-checked={isSelected}
              role="radio"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="lang-code-pill">{item.badge}</span>
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontWeight: 600, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                    {item.nativeName}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    {item.name}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {item.requiresOTP && (
                  <span className="lang-otp-tag" title={t('language.otpProtectedBadge')}>
                    <Lock size={11} />
                    <span>OTP</span>
                  </span>
                )}
                {isSelected && <Check size={16} color="var(--brand-red)" />}
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className={`lang-dropdown-wrap lang-variant-${variant}`} ref={containerRef}>
      <button
        type="button"
        className="btn-outline lang-trigger-btn"
        onClick={() => setOpen((prev) => !prev)}
        disabled={updatingLanguage}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('nav.selectLanguage')}
        title={t('nav.selectLanguage')}
      >
        <Globe size={15} color="#3ea6ff" />
        <span className="lang-trigger-badge">{languageMeta.badge}</span>
        <span className="lang-trigger-label">{languageMeta.nativeName}</span>
        <ChevronDown size={14} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
      </button>

      {open && (
        <div className="lang-dropdown-menu" role="listbox" aria-label={t('nav.selectLanguage')}>
          {supportedLanguages.map((item) => {
            const isSelected = item.code === language;
            return (
              <button
                key={item.code}
                type="button"
                role="option"
                aria-selected={isSelected}
                className={`lang-dropdown-item ${isSelected ? 'active' : ''}`}
                onClick={() => handleChoose(item.code)}
              >
                <span className="lang-code-pill sm">{item.badge}</span>
                <span className="lang-item-names">
                  <strong>{item.nativeName}</strong>
                  <small>{item.name}</small>
                </span>
                {item.requiresOTP && (
                  <span className="lang-otp-mini" title={t('language.otpProtectedBadge')}>
                    <Lock size={11} />
                    <span>OTP</span>
                  </span>
                )}
                {isSelected && <Check size={15} color="var(--brand-red)" style={{ marginLeft: 'auto' }} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default LanguageSelector;
