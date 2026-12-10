import { describe, expect, it } from 'vitest';
import {
  BUILTIN_VIEWER_LOCALES,
  formatMessage,
  getLocaleDirection,
  getLocaleInfo,
  getRegisteredLocales,
  normalizeLocaleCode,
  registerLocale,
  resolveMessages,
  createTranslator,
} from '../src/i18n/index.js';
import { en } from '../src/locales/en.js';

describe('IIIF viewer internationalisation', () => {
  it('ships the same locale set as the sibling viewers', () => {
    expect(BUILTIN_VIEWER_LOCALES).toEqual([
      'en', 'fr', 'de', 'es', 'it', 'cy', 'ar', 'nl', 'pt', 'el', 'ja',
    ]);
    const registered = getRegisteredLocales();
    for (const code of BUILTIN_VIEWER_LOCALES) {
      expect(registered.some((locale) => locale.code === code)).toBe(true);
    }
  });

  it('normalizes regional locale tags and supplies direction metadata', () => {
    expect(normalizeLocaleCode('fr-CA')).toBe('fr');
    expect(normalizeLocaleCode('cy_GB')).toBe('cy');
    expect(normalizeLocaleCode('AR-eg')).toBe('ar');
    expect(normalizeLocaleCode('xx-YY')).toBeNull();
    expect(getLocaleDirection('ar')).toBe('rtl');
    expect(getLocaleDirection('ja-JP')).toBe('ltr');
    expect(getLocaleInfo('cy').nativeLabel).toBe('Cymraeg');
  });

  it('translates the manifest Load button in every built-in locale', () => {
    const expected = {
      en: 'Load', fr: 'Charger', de: 'Laden', es: 'Cargar', it: 'Carica',
      cy: 'Llwytho', ar: 'تحميل', nl: 'Laden', pt: 'Carregar', el: 'Φόρτωση',
      ja: '読み込み',
    };
    for (const locale of BUILTIN_VIEWER_LOCALES) {
      expect(createTranslator(locale)('viewer.load')).toBe(expected[locale]);
    }
  });

  it('falls back to English and accepts runtime dictionaries and overrides', () => {
    registerLocale('xx', { 'viewer.load': 'Load example' }, {
      label: 'Example', nativeLabel: 'Example',
    });
    expect(resolveMessages('xx', { 'viewer.close': 'Dismiss' })).toMatchObject({
      'viewer.load': 'Load example',
      'viewer.close': 'Dismiss',
      'viewer.reset': en['viewer.reset'],
    });
    expect(normalizeLocaleCode('xx-TEST')).toBe('xx');
  });

  it('interpolates translation parameters without replacing unknown placeholders', () => {
    expect(formatMessage('Found {count} for {query}', { count: 3, query: 'coin' }))
      .toBe('Found 3 for coin');
    expect(formatMessage('{known} {missing}', { known: 'yes' })).toBe('yes {missing}');
  });
});
