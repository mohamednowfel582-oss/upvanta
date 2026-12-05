/**
 * VYLO - Module 5 Frontend i18n Integration Verification Script
 */
import assert from 'node:assert/strict';
import {
  LOCALE_DICTIONARIES,
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
  SUPPORTED_CODES,
  getLanguageMeta,
  translate
} from '../src/i18n/index.js';

function flattenKeys(obj, prefix = '') {
  return Object.entries(obj).flatMap(([key, val]) => {
    const full = prefix ? `${prefix}.${key}` : key;
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      return flattenKeys(val, full);
    }
    return [full];
  });
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  [PASS] Test ${passed}: ${name}`);
}

console.log('\n================================================================');
console.log(' VYLO Module 5: Frontend i18n Integration Test Suite');
console.log('================================================================\n');

test('Default language is English (en) and all 6 supported locales are registered', () => {
  assert.equal(DEFAULT_LANGUAGE, 'en');
  assert.deepEqual(SUPPORTED_CODES, ['en', 'es', 'hi', 'pt', 'zh', 'fr']);
  assert.equal(SUPPORTED_LANGUAGES.length, 6);
});

test('Strictly French (fr) requires OTP verification metadata', () => {
  const fr = getLanguageMeta('fr');
  assert.equal(fr.requiresOTP, true);
  for (const code of ['en', 'es', 'hi', 'pt', 'zh']) {
    assert.equal(getLanguageMeta(code).requiresOTP, false);
  }
});

test('100% translation key parity across en, es, hi, pt, zh, fr', () => {
  const enKeys = flattenKeys(LOCALE_DICTIONARIES.en);
  assert.ok(enKeys.length >= 250);
  for (const code of SUPPORTED_CODES) {
    const keys = flattenKeys(LOCALE_DICTIONARIES[code]);
    const missing = enKeys.filter((k) => !keys.includes(k));
    const extra = keys.filter((k) => !enKeys.includes(k));
    assert.equal(missing.length, 0, `${code} missing keys: ${missing.join(', ')}`);
    assert.equal(extra.length, 0, `${code} extra keys: ${extra.join(', ')}`);
  }
});

test('translate() translates distinct UI strings for all 6 languages and interpolates params', () => {
  assert.equal(translate('en', 'nav.publicSpace'), 'Public Space');
  assert.equal(translate('es', 'nav.publicSpace'), 'Espacio Público');
  assert.equal(translate('hi', 'nav.publicSpace'), 'पब्लिक स्पेस');
  assert.equal(translate('pt', 'nav.publicSpace'), 'Espaço Público');
  assert.equal(translate('zh', 'nav.publicSpace'), '公共空间');
  assert.equal(translate('fr', 'nav.publicSpace'), 'Espace Public');

  assert.equal(
    translate('fr', 'language.switchedToast', { name: 'Français' }),
    'Langue modifiée vers Français.'
  );
  assert.equal(
    translate('es', 'language.attemptsRemaining', { count: 2 }),
    'Intentos: 2 restantes'
  );
});

test('translate() handles missing keys and invalid languages gracefully without crashing', () => {
  assert.equal(translate('xx', 'nav.signIn'), 'Sign In');
  assert.equal(translate('fr', 'non.existent.key'), 'non.existent.key');
});

console.log(`\n ALL ${passed}/${passed} FRONTEND i18n INTEGRATION TESTS PASSED!\n`);
