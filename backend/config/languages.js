/**
 * VYLO Module 5: Supported Languages Configuration
 * Defines supported locales, default language, OTP verification rules, and browser Accept-Language negotiation.
 */

const DEFAULT_LANGUAGE = 'en';

const SUPPORTED_LANGUAGES = [
  {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    direction: 'ltr',
    requiresOTP: false,
    isDefault: true
  },
  {
    code: 'es',
    name: 'Spanish',
    nativeName: 'Español',
    direction: 'ltr',
    requiresOTP: false,
    isDefault: false
  },
  {
    code: 'hi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    direction: 'ltr',
    requiresOTP: false,
    isDefault: false
  },
  {
    code: 'pt',
    name: 'Portuguese',
    nativeName: 'Português',
    direction: 'ltr',
    requiresOTP: false,
    isDefault: false
  },
  {
    code: 'zh',
    name: 'Chinese',
    nativeName: '中文',
    direction: 'ltr',
    requiresOTP: false,
    isDefault: false
  },
  {
    code: 'fr',
    name: 'French',
    nativeName: 'Français',
    direction: 'ltr',
    requiresOTP: true,
    isDefault: false
  }
];

const SUPPORTED_LANGUAGE_CODES = SUPPORTED_LANGUAGES.map((l) => l.code);
const LANGUAGE_MAP = Object.fromEntries(SUPPORTED_LANGUAGES.map((l) => [l.code, l]));

/**
 * Checks whether a language code is strictly one of the 6 supported codes
 * @param {string} code
 * @returns {boolean}
 */
function isSupportedLanguage(code) {
  if (!code || typeof code !== 'string') return false;
  return SUPPORTED_LANGUAGE_CODES.includes(code.trim().toLowerCase());
}

/**
 * Retrieve language metadata object for a given code
 * @param {string} code
 * @returns {object|null}
 */
function getLanguageByCode(code) {
  if (!code || typeof code !== 'string') return null;
  return LANGUAGE_MAP[code.trim().toLowerCase()] || null;
}

/**
 * Negotiate best supported language from a browser header (e.g. "fr-FR,fr;q=0.9,es;q=0.8,en;q=0.7")
 * Defaults to English ('en') if no supported language matches.
 * @param {string} headerValue
 * @returns {{ code: string, matched: boolean }}
 */
function resolveBrowserPreferredLanguage(headerValue) {
  if (!headerValue || typeof headerValue !== 'string') {
    return { code: DEFAULT_LANGUAGE, matched: false };
  }

  const candidates = headerValue
    .split(',')
    .map((part) => {
      const [langPart, qPart] = part.trim().split(';');
      const rawLang = (langPart || '').trim().toLowerCase();
      const baseCode = rawLang.split('-')[0];
      let q = 1.0;
      if (qPart && qPart.trim().startsWith('q=')) {
        const parsedQ = parseFloat(qPart.trim().slice(2));
        if (!isNaN(parsedQ)) q = parsedQ;
      }
      return { baseCode, q };
    })
    .filter((c) => c.baseCode && c.q > 0)
    .sort((a, b) => b.q - a.q);

  for (const candidate of candidates) {
    if (isSupportedLanguage(candidate.baseCode)) {
      return { code: candidate.baseCode, matched: true };
    }
  }

  return { code: DEFAULT_LANGUAGE, matched: false };
}

module.exports = {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
  SUPPORTED_LANGUAGE_CODES,
  isSupportedLanguage,
  getLanguageByCode,
  resolveBrowserPreferredLanguage
};
