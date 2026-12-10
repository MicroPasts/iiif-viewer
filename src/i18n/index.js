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

export const IIIF_VIEWER_LOCALE_STORAGE_KEY = 'iiif-viewer:locale';
export const IIIF_VIEWER_LOCALE_CHANGE_EVENT = 'iiif-viewer:locale-change';

const localeRegistry = new Map([
  ['en', { info: { code: 'en', label: 'English', nativeLabel: 'English', dir: 'ltr' }, messages: en }],
  ['fr', { info: { code: 'fr', label: 'French', nativeLabel: 'Français', dir: 'ltr' }, messages: fr }],
  ['de', { info: { code: 'de', label: 'German', nativeLabel: 'Deutsch', dir: 'ltr' }, messages: de }],
  ['es', { info: { code: 'es', label: 'Spanish', nativeLabel: 'Español', dir: 'ltr' }, messages: es }],
  ['it', { info: { code: 'it', label: 'Italian', nativeLabel: 'Italiano', dir: 'ltr' }, messages: it }],
  ['cy', { info: { code: 'cy', label: 'Welsh', nativeLabel: 'Cymraeg', dir: 'ltr' }, messages: cy }],
  ['ar', { info: { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', dir: 'rtl' }, messages: ar }],
  ['nl', { info: { code: 'nl', label: 'Dutch', nativeLabel: 'Nederlands', dir: 'ltr' }, messages: nl }],
  ['pt', { info: { code: 'pt', label: 'Portuguese', nativeLabel: 'Português', dir: 'ltr' }, messages: pt }],
  ['el', { info: { code: 'el', label: 'Greek', nativeLabel: 'Ελληνικά', dir: 'ltr' }, messages: el }],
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
]);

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
  return (key, params) => formatMessage(messages[key] ?? en[key] ?? key, params);
}
