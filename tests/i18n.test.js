// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  IIIFViewer,
  BUILTIN_LOCALES,
  IIIF_VIEWER_LOCALE_CHANGE_EVENT,
  registerLocale,
  getRegisteredLocales,
  normalizeLocaleCode,
  getLocaleInfo,
  getLocaleDirection,
  resolveMessages,
  formatMessage,
} from '../src/index.js';
import { en } from '../src/i18n/locales/en.js';

vi.mock('openseadragon', () => {
  class MockOSD {
    constructor() {
      this.viewport = {
        getZoom: () => 1,
        zoomBy: vi.fn(),
        goHome: vi.fn(),
        getRotation: () => 0,
        setRotation: vi.fn(),
        getFlip: () => false,
        setFlip: vi.fn(),
        panBy: vi.fn(),
        getBounds: () => ({ x: 0, y: 0, width: 1, height: 1 }),
        fitBounds: vi.fn(),
        imageToViewportRectangle: (r) => r,
        viewportToImageRectangle: (r) => r,
        getContainerSize: () => ({ x: 800, y: 600 }),
        resize: vi.fn(),
      };
      this.world = { getItemCount: () => 0, getItemAt: () => null };
      this.drawer = { canvas: document.createElement('canvas') };
      this.canvas = document.createElement('div');
    }
    addHandler() {}
    removeHandler() {}
    open() {}
    close() {}
    destroy() {}
    clearOverlays() {}
    addOverlay() {}
  }
  return { default: vi.fn(() => new MockOSD()) };
});

describe('i18n core', () => {
  it('ships all 10 built-in locales with complete key parity against English', () => {
    expect(BUILTIN_LOCALES).toEqual(['en', 'fr', 'de', 'es', 'it', 'cy', 'ar', 'nl', 'pt', 'el']);
    const enKeys = Object.keys(en);
    expect(enKeys.length).toBeGreaterThan(80);

    for (const code of BUILTIN_LOCALES) {
      const resolved = resolveMessages(code);
      for (const key of enKeys) {
        expect(typeof resolved[key], `${code}.${key}`).toBe('string');
        expect(resolved[key].trim().length, `${code}.${key}`).toBeGreaterThan(0);
      }
    }
  });

  it('normalizes BCP-47 tags and resolves text direction', () => {
    expect(normalizeLocaleCode('fr-CA')).toBe('fr');
    expect(normalizeLocaleCode('ar_EG')).toBe('ar');
    expect(normalizeLocaleCode('cy-GB')).toBe('cy');
    expect(normalizeLocaleCode('EL-gr')).toBe('el');
    expect(normalizeLocaleCode('xx-ZZ')).toBeNull();

    expect(getLocaleDirection('ar')).toBe('rtl');
    expect(getLocaleDirection('ar-SA')).toBe('rtl');
    expect(getLocaleDirection('en')).toBe('ltr');
    expect(getLocaleDirection('fr')).toBe('ltr');
    expect(getLocaleInfo('cy').nativeLabel).toBe('Cymraeg');
  });

  it('interpolates placeholders via formatMessage', () => {
    expect(formatMessage('Canvas {current} of {total}: {label}', { current: 2, total: 5, label: 'Folio 2r' }))
      .toBe('Canvas 2 of 5: Folio 2r');
    expect(formatMessage('Keep {missing}', { other: 1 })).toBe('Keep {missing}');
  });

  it('supports runtime custom locale registration with English fallback', () => {
    registerLocale('ja', { 'toolbar.info': '情報', 'toolbar.load': '読み込む' }, {
      label: 'Japanese',
      nativeLabel: '日本語',
      dir: 'ltr',
    });
    expect(normalizeLocaleCode('ja-JP')).toBe('ja');
    const ja = resolveMessages('ja');
    expect(ja['toolbar.info']).toBe('情報');
    expect(ja['toolbar.load']).toBe('読み込む');
    expect(ja['tab.metadata']).toBe(en['tab.metadata']);
    expect(getRegisteredLocales().some((l) => l.code === 'ja')).toBe(true);
  });
});

describe('IIIFViewer locale integration', () => {
  let host;

  beforeEach(() => {
    document.body.innerHTML = '';
    host = document.createElement('div');
    document.body.appendChild(host);
  });

  it('mounts in a requested locale and supports per-instance message overrides', () => {
    const viewer = new IIIFViewer(host, {
      locale: 'fr-CA',
      messages: { 'toolbar.info': 'Détails' },
    });

    expect(viewer.getLocale()).toBe('fr');
    expect(viewer.getLocaleDirection()).toBe('ltr');
    expect(viewer.wrapper.getAttribute('lang')).toBe('fr');
    expect(viewer.wrapper.getAttribute('dir')).toBe('ltr');
    expect(viewer.wrapper.querySelector('[data-action="toggle-sidebar"]').textContent.trim()).toBe('Détails');
    expect(viewer.wrapper.querySelector('[data-tab="metadata"]').textContent.trim()).toBe('Métadonnées');
    expect(viewer.wrapper.querySelector('[data-el="url-form"] button[type="submit"]').textContent.trim()).toBe('Charger');
    viewer.destroy();
  });

  it('dynamically switches locale, updates RTL direction, syncs manifest language, and emits events', async () => {
    const onLocaleChange = vi.fn();
    const domEvents = [];
    host.addEventListener(IIIF_VIEWER_LOCALE_CHANGE_EVENT, (e) => domEvents.push(e.detail));

    const manifest = {
      '@context': 'http://iiif.io/api/presentation/3/context.json',
      id: 'https://example.org/manifest.json',
      type: 'Manifest',
      label: { en: ['Rosetta Stone'], fr: ['Pierre de Rosette'], ar: ['حجر رشيد'] },
      items: [
        {
          id: 'https://example.org/canvas/1',
          type: 'Canvas',
          label: { en: ['Front'], fr: ['Recto'], ar: ['الوجه الأمامي'] },
          width: 1000,
          height: 1000,
          items: [],
        },
      ],
    };

    const viewer = new IIIFViewer(host, {
      locale: 'en',
      manifest,
      showSidebar: true,
      onLocaleChange,
    });

    expect(viewer.wrapper.querySelector('[data-el="manifest-title"]').textContent).toBe('Rosetta Stone');
    expect(viewer.wrapper.querySelector('[data-tab="metadata"]').textContent.trim()).toBe('Metadata');

    viewer.setLocale('ar');

    expect(viewer.getLocale()).toBe('ar');
    expect(viewer.getLocaleDirection()).toBe('rtl');
    expect(viewer.wrapper.getAttribute('dir')).toBe('rtl');
    expect(viewer.wrapper.getAttribute('lang')).toBe('ar');
    expect(viewer.wrapper.querySelector('[data-el="viewer-root"]').getAttribute('dir')).toBe('rtl');
    expect(viewer.wrapper.querySelector('[data-tab="metadata"]').textContent.trim()).toBe('البيانات الوصفية');
    expect(viewer.wrapper.querySelector('[data-el="manifest-title"]').textContent).toBe('حجر رشيد');
    expect(onLocaleChange).toHaveBeenCalledWith('ar', expect.objectContaining({ code: 'ar', dir: 'rtl' }));
    expect(domEvents).toHaveLength(1);
    expect(domEvents[0]).toMatchObject({ locale: 'ar', dir: 'rtl' });

    viewer.setLocale('cy');
    expect(viewer.getLocale()).toBe('cy');
    expect(viewer.getLocaleDirection()).toBe('ltr');
    expect(viewer.wrapper.getAttribute('dir')).toBe('ltr');
    expect(viewer.wrapper.querySelector('[data-action="toggle-sidebar"]').textContent.trim()).toBe('Gwybodaeth');
    viewer.destroy();
  });

  it('supports optional built-in toolbar locale selector', () => {
    const viewer = new IIIFViewer(host, {
      locale: 'en',
      showLocaleSelector: true,
    });

    const select = viewer.wrapper.querySelector('[data-el="locale-select"]');
    expect(select).not.toBeNull();
    expect(select.value).toBe('en');

    select.value = 'de';
    select.dispatchEvent(new Event('change', { bubbles: true }));

    expect(viewer.getLocale()).toBe('de');
    expect(viewer.wrapper.querySelector('[data-tab="metadata"]').textContent.trim()).toBe('Metadaten');
    viewer.destroy();
  });
});
