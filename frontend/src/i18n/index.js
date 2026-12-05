import en from './locales/en.js';
import es from './locales/es.js';
import hi from './locales/hi.js';
import pt from './locales/pt.js';
import zh from './locales/zh.js';
import fr from './locales/fr.js';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, SUPPORTED_CODES, getLanguageMeta } from './languages.js';

export const LOCALE_DICTIONARIES = {
  en,
  es,
  hi,
  pt,
  zh,
  fr
};

function getNestedValue(obj, keyPath) {
  if (!obj || !keyPath) return undefined;
  const parts = String(keyPath).split('.');
  let current = obj;
  for (const part of parts) {
    if (current && typeof current === 'object' && Object.prototype.hasOwnProperty.call(current, part)) {
      current = current[part];
    } else {
      return undefined;
    }
  }
  return typeof current === 'string' ? current : undefined;
}

/**
 * Translate a key cleanly with fallback to English and graceful missing-key handling.
 * Supports `{{param}}` interpolation.
 */
export function translate(lang, key, params = {}) {
  const normalizedLang = SUPPORTED_CODES.includes(lang) ? lang : DEFAULT_LANGUAGE;
  const targetDict = LOCALE_DICTIONARIES[normalizedLang] || LOCALE_DICTIONARIES[DEFAULT_LANGUAGE];

  let template = getNestedValue(targetDict, key);
  if (template === undefined && normalizedLang !== DEFAULT_LANGUAGE) {
    template = getNestedValue(LOCALE_DICTIONARIES[DEFAULT_LANGUAGE], key);
  }
  if (template === undefined) {
    return key;
  }

  return template.replace(/\{\{(\w+)\}\}/g, (_, paramName) => {
    return params[paramName] !== undefined && params[paramName] !== null ? String(params[paramName]) : '';
  });
}

export { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, SUPPORTED_CODES, getLanguageMeta };
