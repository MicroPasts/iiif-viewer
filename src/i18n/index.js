import { en } from './locales/en.js';
import { fr } from './locales/fr.js';
import { de } from './locales/de.js';
import { es } from './locales/es.js';
import { it } from './locales/it.js';
import { cy } from './locales/cy.js';
import { ar } from './locales/ar.js';
import { nl } from './locales/nl.js';
import { pt } from './locales/pt.js';
import { el } from './locales/el.js';
import { en as extraEn } from '../locales/en.js';
import { fr as extraFr } from '../locales/fr.js';
import { de as extraDe } from '../locales/de.js';
import { es as extraEs } from '../locales/es.js';
import { it as extraIt } from '../locales/it.js';
import { cy as extraCy } from '../locales/cy.js';
import { ar as extraAr } from '../locales/ar.js';
import { nl as extraNl } from '../locales/nl.js';
import { pt as extraPt } from '../locales/pt.js';
import { el as extraEl } from '../locales/el.js';
import { ja } from '../locales/ja.js';

export const IIIF_VIEWER_LOCALE_STORAGE_KEY = 'iiif-viewer:locale';
export const IIIF_VIEWER_LOCALE_CHANGE_EVENT = 'iiif-viewer:locale-change';
export const IIIF_LOCALE_STORAGE_KEY = IIIF_VIEWER_LOCALE_STORAGE_KEY;

const localeRegistry = new Map([
  ['en', { info: { code: 'en', label: 'English', nativeLabel: 'English', dir: 'ltr' }, messages: { ...en, ...extraEn } }],
  ['fr', { info: { code: 'fr', label: 'French', nativeLabel: 'Français', dir: 'ltr' }, messages: { ...fr, ...extraFr } }],
  ['de', { info: { code: 'de', label: 'German', nativeLabel: 'Deutsch', dir: 'ltr' }, messages: { ...de, ...extraDe } }],
  ['es', { info: { code: 'es', label: 'Spanish', nativeLabel: 'Español', dir: 'ltr' }, messages: { ...es, ...extraEs } }],
  ['it', { info: { code: 'it', label: 'Italian', nativeLabel: 'Italiano', dir: 'ltr' }, messages: { ...it, ...extraIt } }],
  ['cy', { info: { code: 'cy', label: 'Welsh', nativeLabel: 'Cymraeg', dir: 'ltr' }, messages: { ...cy, ...extraCy } }],
  ['ar', { info: { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', dir: 'rtl' }, messages: { ...ar, ...extraAr } }],
  ['nl', { info: { code: 'nl', label: 'Dutch', nativeLabel: 'Nederlands', dir: 'ltr' }, messages: { ...nl, ...extraNl } }],
  ['pt', { info: { code: 'pt', label: 'Portuguese', nativeLabel: 'Português', dir: 'ltr' }, messages: { ...pt, ...extraPt } }],
  ['el', { info: { code: 'el', label: 'Greek', nativeLabel: 'Ελληνικά', dir: 'ltr' }, messages: { ...el, ...extraEl } }],
  ['ja', { info: { code: 'ja', label: 'Japanese', nativeLabel: '日本語', dir: 'ltr' }, messages: ja }],
]);

export const BUILTIN_LOCALES = Object.freeze([
  'en',
  'fr',
  'de',
  'es',
  'it',
  'cy',
  'ar',
  'nl',
  'pt',
  'el',
  'ja',
]);
export const BUILTIN_VIEWER_LOCALES = BUILTIN_LOCALES;

/**
 * Registers or updates a custom locale dictionary at runtime.
 * Partial dictionaries automatically fall back to English (`en`) for omitted keys.
 */
export function registerLocale(code, messages, options = {}) {
  const normalized = String(code || '').trim().toLowerCase().replace(/_/g, '-');
  if (!normalized) return;

  const existing = localeRegistry.get(normalized);
  const inferredDir =
    normalized.startsWith('ar') ||
    normalized.startsWith('he') ||
    normalized.startsWith('fa') ||
    normalized.startsWith('ur')
      ? 'rtl'
      : 'ltr';

  const info = {
    code: normalized,
    label: options?.label ?? existing?.info.label ?? normalized.toUpperCase(),
    nativeLabel:
      options?.nativeLabel ??
      existing?.info.nativeLabel ??
      options?.label ??
      normalized.toUpperCase(),
    dir: options?.dir ?? existing?.info.dir ?? inferredDir,
  };

  localeRegistry.set(normalized, {
    info,
    messages: { ...(existing?.messages ?? {}), ...(messages ?? {}) },
  });
}

/**
 * Returns metadata for all registered locales (built-in + custom).
 */
export function getRegisteredLocales() {
  return Array.from(localeRegistry.values()).map((entry) => ({ ...entry.info }));
}

/**
 * Matches a BCP-47 locale tag (e.g. "fr-CA", "cy-GB", "ar-EG") to a registered locale code.
 */
export function normalizeLocaleCode(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase().replace(/_/g, '-');
  if (!cleaned) return null;
  if (localeRegistry.has(cleaned)) return cleaned;
  const base = cleaned.split('-')[0];
  if (base && localeRegistry.has(base)) return base;
  return null;
}

/**
 * Resolves the initial locale from `localStorage` or `navigator.languages` / `navigator.language`,
 * falling back to `'en'`.
 */
export function detectBrowserLocale() {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(IIIF_VIEWER_LOCALE_STORAGE_KEY);
      const normalizedSaved = normalizeLocaleCode(saved);
      if (normalizedSaved) return normalizedSaved;
    } catch {
      // Ignore storage access errors in restricted iframes/sandboxes
    }

    const candidates = [];
    if (Array.isArray(window.navigator?.languages)) {
      candidates.push(...window.navigator.languages);
    }
    if (window.navigator?.language) {
      candidates.push(window.navigator.language);
    }
    for (const candidate of candidates) {
      const match = normalizeLocaleCode(candidate);
      if (match) return match;
    }
  }
  return 'en';
}

export function getLocaleInfo(locale) {
  const code = normalizeLocaleCode(locale) ?? 'en';
  const entry = localeRegistry.get(code) ?? localeRegistry.get('en');
  return { ...entry.info };
}

export function getLocaleDirection(locale) {
  return getLocaleInfo(locale).dir;
}

/**
 * Merges English fallback -> registered locale dictionary -> per-instance `overrides`.
 */
export function resolveMessages(locale, overrides) {
  const code = normalizeLocaleCode(locale) ?? 'en';
  const entry = localeRegistry.get(code);
  return {
    ...en,
    ...extraEn,
    ...(entry?.messages ?? {}),
    ...(overrides ?? {}),
  };
}

/**
 * Interpolates `{key}` placeholders in a translation string.
 */
export function formatMessage(template, params) {
  if (!params || typeof template !== 'string') return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) => {
    const val = params[key];
    return val === undefined ? match : String(val);
  });
}

/**
 * Creates a translator function `t(key, params?)` bound to a resolved message dictionary.
 */
export function createTranslator(locale, overrides) {
  const messages = resolveMessages(locale, overrides);
  const code = normalizeLocaleCode(locale) ?? 'en';
  const localeMessages = localeRegistry.get(code)?.messages ?? {};
  const overrideMessages = overrides ?? {};
  const aliases = {
    'viewer.manifestUrl': 'toolbar.urlInputLabel',
    'viewer.load': 'toolbar.load',
    'viewer.region': 'viewer.label',
    'viewer.zoomIn': 'toolbar.zoomIn',
    'viewer.zoomOut': 'toolbar.zoomOut',
    'viewer.reset': 'toolbar.reset',
    'viewer.rotate': 'toolbar.rotateLabel',
    'viewer.filters': 'toolbar.filters',
    'viewer.image': 'toolbar.imageView',
    'viewer.map': 'toolbar.mapView',
    'viewer.compare': 'toolbar.compare',
    'viewer.copyLink': 'toolbar.copyPermalink',
    'viewer.collections': 'toolbar.collections',
    'viewer.info': 'toolbar.info',
    'viewer.loading': 'stage.loading',
    'viewer.empty': 'stage.emptyTitle',
    'viewer.previous': 'stage.prevCanvas',
    'viewer.next': 'stage.nextCanvas',
    'viewer.previousCanvas': 'stage.prevCanvasTitle',
    'viewer.nextCanvas': 'stage.nextCanvasTitle',
    'viewer.pan': 'filters.pan',
    'viewer.language': 'toolbar.language',
    'viewer.selectLanguage': 'toolbar.selectLanguage',
    'sidebar.metadata': 'tab.metadata',
    'sidebar.index': 'tab.structures',
    'sidebar.notes': 'tab.annotations',
    'sidebar.search': 'tab.search',
    'sidebar.map': 'tab.map',
    'filter.title': 'toolbar.filtersTitle',
    'filter.heading': 'filters.title',
  };
  return (key, params) => {
    const canonicalKey = aliases[key] ?? key;
    const override = overrideMessages[key] ?? overrideMessages[canonicalKey];
    const localized = localeMessages[canonicalKey] ?? localeMessages[key];
    const fallback = messages[canonicalKey] ?? messages[key] ??
      en[canonicalKey] ?? extraEn[canonicalKey] ?? en[key] ?? extraEn[key] ?? key;
    return formatMessage(override ?? localized ?? fallback, params);
  };
}

export function localizeDOM(root, translate) {
  if (!root || !translate) return;
  root.querySelectorAll('[data-i18n]').forEach((element) => {
    element.textContent = translate(element.dataset.i18n);
  });
  root.querySelectorAll('[data-i18n-title]').forEach((element) => {
    element.title = translate(element.dataset.i18nTitle);
  });
  root.querySelectorAll('[data-i18n-label], [data-i18n-aria-label]').forEach((element) => {
    const key = element.dataset.i18nLabel ?? element.dataset.i18nAriaLabel;
    element.setAttribute('aria-label', translate(key));
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((element) => {
    element.placeholder = translate(element.dataset.i18nPlaceholder);
  });
}
