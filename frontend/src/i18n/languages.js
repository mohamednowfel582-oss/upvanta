export const DEFAULT_LANGUAGE = 'en';

export const SUPPORTED_LANGUAGES = [
  {
    code: 'en',
    badge: 'EN',
    name: 'English',
    nativeName: 'English',
    region: 'International',
    direction: 'ltr',
    requiresOTP: false
  },
  {
    code: 'es',
    badge: 'ES',
    name: 'Spanish',
    nativeName: 'Español',
    region: 'Español',
    direction: 'ltr',
    requiresOTP: false
  },
  {
    code: 'hi',
    badge: 'HI',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    region: 'भारत',
    direction: 'ltr',
    requiresOTP: false
  },
  {
    code: 'pt',
    badge: 'PT',
    name: 'Portuguese',
    nativeName: 'Português',
    region: 'Brasil / Portugal',
    direction: 'ltr',
    requiresOTP: false
  },
  {
    code: 'zh',
    badge: 'ZH',
    name: 'Chinese',
    nativeName: '中文',
    region: '简体中文',
    direction: 'ltr',
    requiresOTP: false
  },
  {
    code: 'fr',
    badge: 'FR',
    name: 'French',
    nativeName: 'Français',
    region: 'OTP Verified',
    direction: 'ltr',
    requiresOTP: true
  }
];

export const SUPPORTED_CODES = SUPPORTED_LANGUAGES.map((l) => l.code);

export function getLanguageMeta(code) {
  const normalized = String(code || DEFAULT_LANGUAGE).trim().toLowerCase();
  return SUPPORTED_LANGUAGES.find((l) => l.code === normalized) || SUPPORTED_LANGUAGES[0];
}
