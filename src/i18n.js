import { en } from './locales/en.js';
import { ar } from './locales/ar.js';
import { cy } from './locales/cy.js';
import { de } from './locales/de.js';
import { el } from './locales/el.js';
import { es } from './locales/es.js';
import { fr } from './locales/fr.js';
import { it } from './locales/it.js';
import { ja } from './locales/ja.js';
import { nl } from './locales/nl.js';
import { pt } from './locales/pt.js';

export const IIIF_LOCALE_STORAGE_KEY = 'iiif-viewer:locale';
export const BUILTIN_VIEWER_LOCALES = Object.freeze([
  'en', 'fr', 'de', 'es', 'it', 'cy', 'ar', 'nl', 'pt', 'el', 'ja',
]);

const registry = new Map([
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
  ['ja', { info: { code: 'ja', label: 'Japanese', nativeLabel: '日本語', dir: 'ltr' }, messages: ja }],
]);

export function registerLocale(code, messages = {}, options = {}) {
  const normalized = String(code || '').trim().toLowerCase().replace(/_/g, '-');
  if (!normalized) return;
  const existing = registry.get(normalized);
  registry.set(normalized, {
    info: {
      code: normalized,
      label: options.label ?? existing?.info.label ?? normalized.toUpperCase(),
      nativeLabel: options.nativeLabel ?? existing?.info.nativeLabel ?? options.label ?? normalized.toUpperCase(),
      dir: options.dir ?? existing?.info.dir ?? (/^(ar|he|fa|ur)(-|$)/.test(normalized) ? 'rtl' : 'ltr'),
    },
    messages: { ...(existing?.messages ?? {}), ...(messages ?? {}) },
  });
}

export function getRegisteredLocales() {
  return [...registry.values()].map(({ info }) => ({ ...info }));
}

export function normalizeLocaleCode(raw) {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toLowerCase().replace(/_/g, '-');
  if (!normalized) return null;
  if (registry.has(normalized)) return normalized;
  const base = normalized.split('-')[0];
  return registry.has(base) ? base : null;
}

export function detectBrowserLocale() {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = normalizeLocaleCode(window.localStorage.getItem(IIIF_LOCALE_STORAGE_KEY));
    if (saved) return saved;
  } catch {
    // Storage can be unavailable in sandboxed iframes.
  }
  const candidates = [...(window.navigator?.languages ?? []), window.navigator?.language];
  return candidates.map(normalizeLocaleCode).find(Boolean) || 'en';
}

export function getLocaleInfo(locale) {
  const code = normalizeLocaleCode(locale) ?? 'en';
  return { ...(registry.get(code) ?? registry.get('en')).info };
}

export function getLocaleDirection(locale) {
  return getLocaleInfo(locale).dir;
}

export function resolveMessages(locale, overrides = {}) {
  const code = normalizeLocaleCode(locale) ?? 'en';
  return { ...en, ...(registry.get(code)?.messages ?? {}), ...(overrides ?? {}) };
}

export function formatMessage(template, params) {
  if (!params) return String(template);
  return String(template).replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) =>
    params[key] === undefined ? match : String(params[key]));
}

export function createTranslator(locale, overrides) {
  const messages = resolveMessages(locale, overrides);
  return (key, params) => formatMessage(messages[key] ?? en[key] ?? key, params);
}

export function localizeDOM(root, translate) {
  if (!root || !translate) return;
  root.querySelectorAll('[data-i18n]').forEach((element) => {
    element.textContent = translate(element.dataset.i18n);
  });
  root.querySelectorAll('[data-i18n-title]').forEach((element) => {
    element.title = translate(element.dataset.i18nTitle);
  });
  root.querySelectorAll('[data-i18n-label]').forEach((element) => {
    element.setAttribute('aria-label', translate(element.dataset.i18nLabel));
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((element) => {
    element.placeholder = translate(element.dataset.i18nPlaceholder);
  });
}
