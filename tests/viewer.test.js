// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ osd: null }));
vi.mock('openseadragon', () => ({ default: {} }));
vi.mock('../src/osd-controller.js', () => ({
  OsdController: class {
    constructor(element, options) {
      this.onAnnotationClick = options.onAnnotationClick;
      this.open = vi.fn(); this.destroy = vi.fn(); this.resize = vi.fn();
      this.clearAnnotations = vi.fn(); this.renderAnnotationOverlays = vi.fn();
      this.focusAnnotation = vi.fn();
      this.zoomBy = vi.fn(); this.goHome = vi.fn(); this.rotateBy = vi.fn(); this.panBy = vi.fn();
      this.transform = { rotation: 0, flipHorizontal: false, flipVertical: false };
      this.resetTransform = vi.fn(() => { this.transform = { rotation: 0, flipHorizontal: false, flipVertical: false }; });
      this.toggleFlip = vi.fn((axis) => {
        const key = axis === 'horizontal' ? 'flipHorizontal' : 'flipVertical';
        this.transform[key] = !this.transform[key];
      });
      this.applyTransform = vi.fn();
      this.getViewRegion = vi.fn(() => [10, 20, 30, 40]);
      this.filters = { brightness: 100, contrast: 100, invert: false, grayscale: false };
      this.setFilter = vi.fn(); this.resetFilters = vi.fn();
      mocks.osd = this;
    }
  },
}));

import { IIIFViewer } from '../src/index.js';

const manifest = {
  type: 'Manifest', id: 'https://example.test/manifest',
  label: { en: ['Book'], fr: ['Livre'] },
  items: [0, 1].map((index) => ({
    type: 'Canvas', id: `https://example.test/canvas/${index}`,
    label: { en: [`Page ${index + 1}`], fr: [`Feuille ${index + 1}`] },
    items: [{ items: [{ motivation: 'painting', body: { id: `https://example.test/image/${index}.jpg`, type: 'Image' } }] }],
  })),
};

let container;
let viewer;
beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  vi.stubGlobal('requestAnimationFrame', (callback) => { callback(); return 1; });
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  viewer?.destroy();
  viewer = null;
  container.remove();
  window.localStorage.removeItem('iiif-viewer:locale');
  vi.unstubAllGlobals();
});

describe('IIIF viewer', () => {
  it('controls UI and manifest language through the locale API', async () => {
    const onLocaleChange = vi.fn();
    viewer = new IIIFViewer(container, {
      locale: 'fr', onLocaleChange, permalink: true,
    });
    await viewer.setManifest(manifest);

    expect(viewer.wrapper.lang).toBe('fr');
    expect(viewer.wrapper.querySelector('[data-action="toggle-collection"]').textContent).toBe('Collections');
    expect(viewer.wrapper.querySelector('[data-el="locale-select"]').value).toBe('fr');
    expect(viewer.wrapper.querySelector('[data-action="zoom-in"]').getAttribute('aria-label')).toBe('Zoomer');
    expect(viewer.wrapper.querySelector('[data-action="copy-permalink"]').textContent).toBe('Copier le lien vers la vue actuelle');
    expect(viewer.wrapper.querySelector('[data-filter="brightness"]').getAttribute('aria-label')).toBe('Luminosité');
    expect(viewer.state.manifest.label).toBe('Livre');

    viewer.setLocale('ar-EG');
    expect(viewer.wrapper.lang).toBe('ar');
    expect(viewer.wrapper.dir).toBe('rtl');
    expect(viewer.wrapper.querySelector('[data-action="zoom-in"]').getAttribute('aria-label')).toBe('تكبير');
    expect(viewer.wrapper.querySelector('[data-action="copy-permalink"]').textContent).toBe('نسخ رابط العرض الحالي');
    expect(viewer.wrapper.querySelector('[data-filter="brightness"]').getAttribute('aria-label')).toBe('السطوع');
    expect(viewer.wrapper.querySelector('[data-el="locale-select"]').value).toBe('ar');
    expect(onLocaleChange).toHaveBeenCalledWith('ar', expect.objectContaining({ code: 'ar', dir: 'rtl' }));

    viewer.wrapper.querySelector('[data-el="locale-select"]').value = 'de';
    viewer.wrapper.querySelector('[data-el="locale-select"]').dispatchEvent(new Event('change', { bubbles: true }));
    expect(viewer.wrapper.querySelector('[data-action="zoom-in"]').getAttribute('aria-label')).toBe('Vergrößern');

    viewer.setLocale('ja');
    expect(viewer.wrapper.querySelector('[data-action="zoom-in"]').getAttribute('aria-label')).toBe('拡大');
    expect(viewer.wrapper.querySelector('[data-action="copy-permalink"]').textContent).toBe('現在の表示へのリンクをコピー');
    expect(viewer.wrapper.querySelector('[data-filter="brightness"]').getAttribute('aria-label')).toBe('明るさ');
    expect(viewer.wrapper.querySelector('[data-tab="metadata"]').textContent).toBe('メタデータ');
  });

  it('switches multilingual IIIF manifest labels, summaries and metadata', async () => {
    viewer = new IIIFViewer(container, { locale: 'en' });
    await viewer.setManifest({
      type: 'Manifest',
      id: 'https://example.test/multilingual',
      label: { en: ['Whistler’s Mother'], fr: ['La Mère de Whistler'] },
      summary: { en: ['Portrait of the artist’s mother.'], fr: ['Portrait de la mère de l’artiste.'] },
      metadata: [{
        label: { en: ['Subject'], fr: ['Sujet'] },
        value: { en: ['Mother of Whistler'], fr: ['Mère de Whistler'] },
      }],
      items: [{ type: 'Canvas', id: 'canvas-1', label: { en: ['Portrait'], fr: ['Portrait'] },
        items: [] }],
    });

    expect(viewer.state.manifest.availableLanguages).toEqual(expect.arrayContaining(['en', 'fr']));
    expect(viewer.state.manifest.label).toBe('Whistler’s Mother');
    expect(viewer.state.manifest.metadata[0]).toMatchObject({ label: 'Subject', value: 'Mother of Whistler' });

    viewer.setLocale('fr-CA');
    expect(viewer.state.manifest.label).toBe('La Mère de Whistler');
    expect(viewer.state.manifest.summary).toBe('Portrait de la mère de l’artiste.');
    expect(viewer.state.manifest.metadata[0]).toMatchObject({ label: 'Sujet', value: 'Mère de Whistler' });
  });

  it('builds paged spreads and keeps non-paged canvases alone', async () => {
    viewer = new IIIFViewer(container);
    await viewer.setManifest({
      type: 'Manifest', id: 'foldouts', behavior: ['paged'], viewingDirection: 'left-to-right',
      items: [
        { type: 'Canvas', id: 'cover', label: { en: ['Front cover'] }, items: [] },
        { type: 'Canvas', id: 'inside', label: { en: ['Inside front cover'] }, items: [] },
        { type: 'Canvas', id: 'folded', label: { en: ['Foldout, folded'] }, items: [] },
        { type: 'Canvas', id: 'unfolded', behavior: ['non-paged'], label: { en: ['Foldout, unfolded'] }, items: [] },
        { type: 'Canvas', id: 'recto', label: { en: ['Foldout, recto'] }, items: [] },
        { type: 'Canvas', id: 'title', label: { en: ['Title page'] }, items: [] },
        { type: 'Canvas', id: 'back-title', label: { en: ['Back of title page'] }, items: [] },
        { type: 'Canvas', id: 'inside-back', label: { en: ['Inside back cover'] }, items: [] },
        { type: 'Canvas', id: 'back', label: { en: ['Back cover'] }, items: [] },
      ],
    });

    expect(viewer.pagedSpreads()).toEqual([
      [0], [1, 2], [3], [4, 5], [6, 7], [8],
    ]);
    expect(viewer.adjacentCanvas(1)).toBe(1);
    await viewer.goToCanvas(1);
    expect(viewer.adjacentCanvas(1)).toBe(3);
  });

  it('honors manifest start unless an explicit canvas is configured and reverses RTL navigation', async () => {
    viewer = new IIIFViewer(container);
    await viewer.setManifest({
      type: 'Manifest', id: 'rtl', viewingDirection: 'right-to-left',
      start: { id: 'canvas-2', type: 'Canvas' },
      items: [
        { type: 'Canvas', id: 'canvas-1', items: [] },
        { type: 'Canvas', id: 'canvas-2', items: [] },
        { type: 'Canvas', id: 'canvas-3', items: [] },
      ],
    });

    expect(viewer.state.canvasIndex).toBe(1);
    viewer.wrapper.querySelector('[data-action="next-canvas"]').click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(viewer.state.canvasIndex).toBe(0);
    viewer.destroy();

    viewer = new IIIFViewer(container, { initialCanvas: 2 });
    await viewer.setManifest({
      type: 'Manifest', id: 'explicit-start',
      start: { id: 'canvas-1', type: 'Canvas' },
      items: [
        { type: 'Canvas', id: 'canvas-1', items: [] },
        { type: 'Canvas', id: 'canvas-2', items: [] },
        { type: 'Canvas', id: 'canvas-3', items: [] },
      ],
    });
    expect(viewer.state.canvasIndex).toBe(2);
  });

  it('exposes alternative renderings and providers in metadata', async () => {
    viewer = new IIIFViewer(container);
    await viewer.setManifest({
      type: 'Manifest',
      rendering: [{ id: 'transcript.txt', label: { en: ['Transcript'] }, format: 'text/plain' }],
      provider: [{ label: { en: ['Museum'] }, homepage: [{ id: 'https://museum.test', label: { en: ['Website'] } }] }],
      items: [{ type: 'Canvas', id: 'canvas', items: [] }],
    });

    const sidebar = viewer.wrapper.querySelector('[data-el="sidebar-content"]');
    expect(sidebar.textContent).toContain('Alternative representations');
    expect(sidebar.textContent).toContain('Transcript');
    expect(sidebar.textContent).toContain('Museum');
  });

  it('optionally shows the manifest thumbnail in Info', async () => {
    viewer = new IIIFViewer(container, { manifestThumbnail: true, showSidebar: true });
    await viewer.setManifest({
      type: 'Manifest', thumbnail: [{ id: 'thumb.jpg', type: 'Image' }],
      items: [{ type: 'Canvas', id: 'canvas', items: [] }],
    });
    const image = viewer.wrapper.querySelector('[data-el="sidebar-content"] img[src="thumb.jpg"]');
    expect(image).not.toBeNull();
  });

  it('resolves manifest thumbnail URLs through assetProxyUrl', async () => {
    viewer = new IIIFViewer(container, {
      manifestThumbnail: true,
      showSidebar: true,
      assetProxyUrl: '/asset/',
    });
    await viewer.setManifest({
      type: 'Manifest',
      thumbnail: [{ id: 'https://example.test/thumb.jpg', type: 'Image' }],
      items: [{ type: 'Canvas', id: 'canvas', items: [] }],
    });
    const image = viewer.wrapper.querySelector(
      `[data-el="sidebar-content"] img[src="/asset/${encodeURIComponent('https://example.test/thumb.jpg')}"]`);
    expect(image).not.toBeNull();
  });

  it('follows Annotation Collection first and next pages', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ type: 'AnnotationCollection', first: 'page-1' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ type: 'AnnotationPage', items: [
        { id: 'a1', body: { value: 'First' } },
      ], next: 'page-2' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ type: 'AnnotationPage', items: [
        { id: 'a2', body: { value: 'Second' } },
      ] }) }));
    viewer = new IIIFViewer(container);
    const result = await viewer.fetchAnnotationCollection('https://example.test/collection.json');
    expect(result.list).toHaveLength(2);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('loads only the referenced Annotation Page for each canvas', async () => {
    const fetch = vi.fn(async (url) => ({
      ok: true,
      json: async () => url.includes('p1')
        ? { type: 'AnnotationPage', items: [
            { id: 'p1-note', body: { value: 'Page one' }, target: 'https://example.test/canvas/p1#xywh=1,2,3,4',
              motivation: 'tagging' },
          ], next: 'p2.json' }
        : { type: 'AnnotationPage', items: [
            { id: 'p2-note', body: { value: 'Page two' }, target: 'https://example.test/canvas/p2#xywh=5,6,7,8',
              motivation: 'tagging' },
          ] },
    }));
    vi.stubGlobal('fetch', fetch);
    viewer = new IIIFViewer(container);
    const manifest = {
      type: 'Manifest',
      items: [
        { type: 'Canvas', id: 'https://example.test/canvas/p1', width: 100, height: 100,
          items: [{ items: [{ motivation: 'painting', body: { type: 'Image', id: 'p1.jpg' } }] }],
          annotations: [{ id: 'p1.json', type: 'AnnotationPage',
            partOf: [{ id: 'collection.json', type: 'AnnotationCollection', label: { en: ['Layout'] } }] }] },
        { type: 'Canvas', id: 'https://example.test/canvas/p2', width: 100, height: 100,
          items: [{ items: [{ motivation: 'painting', body: { type: 'Image', id: 'p2.jpg' } }] }],
          annotations: [{ id: 'p2.json', type: 'AnnotationPage',
            partOf: [{ id: 'collection.json', type: 'AnnotationCollection', label: { en: ['Layout'] } }] }] },
      ],
    };
    await viewer.setManifest(manifest);
    await vi.waitFor(() => expect(viewer.state.manifest.canvases[0].annotations).toHaveLength(1));
    expect(viewer.state.manifest.canvases[0].annotations[0].text).toBe('Page one');
    await viewer.goToCanvas(1);
    await vi.waitFor(() => expect(viewer.state.manifest.canvases[1].annotations).toHaveLength(1));
    expect(viewer.state.manifest.canvases[1].annotations[0].text).toBe('Page two');
  });

  it('opens the first manifest in a collection and exposes collection members in metadata', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url) => ({
      ok: true,
      json: async () => String(url).includes('volume-1')
        ? { type: 'Manifest', id: 'volume-1', label: { en: ['Volume 1'] }, items: [
            { type: 'Canvas', id: 'canvas-1', items: [] },
          ] }
        : {
            type: 'Collection', id: 'collection', label: { en: ['Volumes'] }, behavior: ['multi-part'],
            items: [
              { id: 'https://example.test/volume-1', type: 'Manifest', label: { en: ['Volume 1'] } },
              { id: 'https://example.test/volume-2', type: 'Manifest', label: { en: ['Volume 2'] } },
            ],
          },
    })));
    viewer = new IIIFViewer(container, { showSidebar: true });
    await viewer.loadManifest('https://example.test/collection.json');
    await vi.waitFor(() => expect(viewer.state.manifest?.label).toBe('Volume 1'));
    viewer.renderSidebar();
    expect(viewer.wrapper.querySelectorAll('[data-sidebar-collection-item]')).toHaveLength(2);
  });

  it('loads media transcripts into the Info panel only when enabled', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true, headers: new Headers({ 'content-type': 'text/plain' }),
      arrayBuffer: async () => new TextEncoder().encode('Transcript body').buffer,
    }));
    viewer = new IIIFViewer(container, { transcripts: true, showSidebar: true });
    await viewer.setManifest({
      type: 'Manifest',
      items: [{
        type: 'Canvas', id: 'media', duration: 10,
        items: [{ items: [{ motivation: 'painting', body: { id: 'video.mp4', type: 'Video' } }] }],
        rendering: [{ id: 'transcript.txt', label: { en: ['Transcript'] }, format: 'text/plain' }],
      }],
    });

    await vi.waitFor(() => expect(viewer.wrapper.querySelector('.iiif-sidebar-transcript')).not.toBeNull());
    expect(viewer.wrapper.querySelector('.iiif-sidebar-transcript').textContent).toContain('Transcript body');
    expect(viewer.wrapper.querySelector('[data-transcript-url="transcript.txt"]').textContent).toBe('Download text');
  });

  it('keeps linking annotations off the image overlay while retaining direct navigation', async () => {
    viewer = new IIIFViewer(container);
    await viewer.setManifest({
      type: 'Manifest',
      items: [
        {
          type: 'Canvas', id: 'canvas-1', items: [{ items: [{
            motivation: 'painting', body: { id: 'base.jpg', type: 'Image' },
          }] }],
          annotations: [{ items: [{
            motivation: 'linking',
            body: [
              { type: 'TextualBody', value: 'Close-up' },
              { type: 'SpecificResource', source: { id: 'canvas-2', type: 'Canvas' } },
            ],
            target: 'canvas-1#xywh=1,2,3,4',
          }] }],
        },
        { type: 'Canvas', id: 'canvas-2', items: [{ items: [{
          motivation: 'painting', body: { id: 'detail.jpg', type: 'Image' },
        }] }] },
      ],
    });

    const link = viewer.state.manifest.canvases[0].annotations[0];
    expect(link.linkTarget).toBe('canvas-2');
    expect(link.xywh).toEqual([1, 2, 3, 4]);
    viewer.osdController.onAnnotationClick(link, 0);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(viewer.state.canvasIndex).toBe(1);
  });

  it('groups Notes by referenced Annotation Collection', async () => {
    viewer = new IIIFViewer(container);
    await viewer.setManifest({
      type: 'Manifest',
      items: [{
        type: 'Canvas', id: 'canvas',
        items: [{ items: [{ motivation: 'painting', body: { id: 'base.jpg', type: 'Image' } }] }],
        annotations: [{
          id: 'page.json', type: 'AnnotationPage',
          partOf: [{ id: 'collection.json', type: 'AnnotationCollection', label: { en: ['Layout markup'] } }],
        }],
      }],
    });
    viewer.state.manifest.canvases[0].annotations.push({
      text: 'Column heading', motivation: 'tagging', collectionId: 'collection.json',
      collectionLabel: 'Layout markup',
    });
    viewer.sidebar.setTab('annotations');
    viewer.renderSidebar();
    expect(viewer.wrapper.querySelector('[data-el="sidebar-content"] summary').textContent).toContain('Layout markup');
  });

  it('validates raster corner configuration and scopes it to the active canvas', async () => {
    expect(() => new IIIFViewer(container, { baseMaps: [{ label: 'Broken' }] })).toThrow(/baseMaps/);
    expect(() => new IIIFViewer(container, { imageFilters: { controls: ['brightness', 'unknown'] } })).toThrow(/imageFilters/);
    expect(() => new IIIFViewer(container, { htmlSanitization: 'unsafe' })).toThrow(/htmlSanitization/);
    expect(() => new IIIFViewer(container, { mapRaster: { canvasId: 'canvas', url: 'image', coordinates: [[0, 1]] } })).toThrow(/mapRaster/);
    expect(() => new IIIFViewer(container, { mapRaster: { canvasId: 'canvas', url: 'image',
      coordinates: [[0, 1], [1, 1], [1, 0], [0, 0]], opacity: 2 } })).toThrow(/mapRaster/);
    const raster = { canvasId: 'https://example.test/canvas/0', url: 'https://images.test/overlay.jpg',
      coordinates: [[0, 1], [1, 1], [1, 0], [0, 0]] };
    viewer = new IIIFViewer(container, { mapRaster: raster, assetProxyUrl: '/proxy?url=' });
    await viewer.setManifest(manifest);
    viewer.sidebar.setTab('map');
    expect(viewer.sidebar.currentMapRaster.url).toBe(`/proxy?url=${encodeURIComponent(raster.url)}`);
    await viewer.goToCanvas(1);
    expect(viewer.sidebar.currentMapRaster).toBeNull();
  });
  it('configures or disables the image filter toolbar', async () => {
    viewer = new IIIFViewer(container, { imageFilters: { controls: ['saturation', 'hue', 'gamma', 'sharpen'] } });
    expect(viewer.wrapper.querySelector('[data-action="toggle-filters"]')).not.toBeNull();
    expect(viewer.wrapper.querySelectorAll('[data-filter]')).toHaveLength(4);
    expect(viewer.wrapper.querySelector('[data-filter="brightness"]')).toBeNull();
    viewer.destroy();
    viewer = new IIIFViewer(container, { imageFilters: false });
    expect(viewer.wrapper.querySelector('[data-action="toggle-filters"]')).toBeNull();
    expect(viewer.wrapper.querySelector('[data-el="filter-bar"]')).toBeNull();
  });
  it('falls back to the image with a warning for an incomplete georeference', async () => {
    viewer = new IIIFViewer(container);
    await viewer.setManifest({
      type: 'Annotation', motivation: 'georeferencing',
      target: { id: 'https://images.test/map', type: 'ImageService3', width: 100, height: 100 },
      body: {
        type: 'FeatureCollection',
        features: [
          { properties: { resourceCoords: [0, 0] }, geometry: { type: 'Point', coordinates: [0, 0] } },
          { properties: { resourceCoords: [100, 0] }, geometry: { type: 'Point', coordinates: [1, 0] } },
        ],
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const warning = viewer.wrapper.querySelector('[data-el="georeference-warning-box"]');
    expect(warning.classList.contains('hidden')).toBe(false);
    expect(warning.textContent).toMatch(/at least 3/);
    expect(viewer.wrapper.querySelector('[data-action="georeference-image-view"]').getAttribute('aria-pressed')).toBe('true');
    expect(viewer.wrapper.querySelector('[data-action="georeference-map-view"]').disabled).toBe(true);
    expect(viewer.wrapper.querySelector('[data-el="osd-container"]').classList.contains('hidden')).toBe(false);
  });
  it('derives a map raster and locations from a canvas georeference annotation', async () => {
    const georeference = {
      id: 'georef', type: 'Annotation', motivation: 'georeferencing',
      target: 'https://example.test/canvas/0',
      body: {
        type: 'FeatureCollection',
        features: [
          { properties: { resourceCoords: [0, 0] }, geometry: { type: 'Point', coordinates: [-1, 52] } },
          { properties: { resourceCoords: [100, 0] }, geometry: { type: 'Point', coordinates: [0, 52] } },
          { properties: { resourceCoords: [0, 100] }, geometry: { type: 'Point', coordinates: [-1, 51] } },
        ],
      },
    };
    const input = { ...manifest, items: manifest.items.map((item, index) => index
      ? item
      : { ...item, width: 100, height: 100, annotations: [{ items: [georeference] }] }) };
    viewer = new IIIFViewer(container);
    await viewer.setManifest(input);
    await viewer.goToCanvas(0);
    const canvas = viewer.state.manifest.canvases[0];
    expect(canvas.georeferenceAnnotations).toHaveLength(1);
    expect(viewer.collectNavFeatures(viewer.state.manifest, canvas)).toMatchObject([
      { properties: { _scope: 'georeference', _resourceCoords: [0, 0] } },
      { properties: { _scope: 'georeference', _resourceCoords: [100, 0] } },
      { properties: { _scope: 'georeference', _resourceCoords: [0, 100] } },
    ]);
    const raster = viewer.georeferenceRaster(viewer.state.manifest, canvas);
    expect(raster.coordinates).toEqual([[-1, 52], [0, 52], [0, 51], [-1, 51]]);
    expect(raster.url).toBe('https://example.test/image/0.jpg');
  });
  it('loads referenced georeference bodies and prepares all transformations for the warped renderer', async () => {
    const body = {
      type: 'FeatureCollection', transformation: { type: 'thinPlateSpline' },
      features: [
        { properties: { resourceCoords: [0, 0] }, geometry: { type: 'Point', coordinates: [0, 0] } },
        { properties: { resourceCoords: [50, 0] }, geometry: { type: 'Point', coordinates: [1, 0] } },
        { properties: { resourceCoords: [0, 50] }, geometry: { type: 'Point', coordinates: [0, 1] } },
      ],
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: vi.fn().mockResolvedValue(body) }));
    const input = {
      type: 'Manifest', id: 'https://example.test/manifest',
      items: [{
        id: 'https://example.test/canvas', type: 'Canvas', width: 100, height: 100,
        items: [{ items: [{
          motivation: 'painting', body: { id: 'https://images.test/map.jpg', service: {
            id: 'https://images.test/map', type: 'ImageService3',
          } },
        }] }],
        annotations: [{ id: 'https://example.test/annotations/page', items: [{
          id: 'georef', motivation: 'georeferencing', target: 'https://example.test/canvas',
          body: { id: 'https://example.test/gcps.json' },
        }] }],
      }],
    };
    viewer = new IIIFViewer(container);
    await viewer.setManifest(input);
    const canvas = viewer.state.manifest.canvases[0];
    await viewer.loadReferencedGeoreferenceBodies(canvas, viewer.state.manifest);
    const overlays = viewer.georeferenceOverlays(viewer.state.manifest, canvas);
    expect(fetch).toHaveBeenCalledWith('https://example.test/gcps.json', expect.any(Object));
    expect(canvas.georeferenceAnnotations[0].bodyLoaded).toBe(true);
    expect(overlays).toHaveLength(1);
    expect(overlays[0].annotation).toMatchObject({
      body: { transformation: { type: 'thinPlateSpline' } },
      target: {
        source: { id: 'https://images.test/map', width: 100, height: 100 },
        selector: { type: 'SvgSelector' },
      },
    });
  });
  it('shows geographic annotations with navPlace and focuses current or other canvases', async () => {
    const geo = { id: 'geo', target: 'canvas/0#xywh=920,3600,1510,3000', body: {
      type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1]]] },
      properties: { label: { en: ['Region'], fr: ['Region FR'] } },
    } };
    const input = { ...manifest, navPlace: { type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] } },
      items: manifest.items.map((item, index) => ({ ...item, width: 5212, height: 7072, ...(index ? {} : { annotations: [{ id: 'page', items: [geo, {
        ...geo, id: 'other', target: { source: 'canvas/1', selector: { type: 'FragmentSelector', value: 'xywh=1,2,3,4' } },
      }, { ...geo, id: 'foreign', target: 'https://other.test/canvas#xywh=1,2,3,4' }] }] }) })) };
    const selected = vi.fn();
    viewer = new IIIFViewer(container, { onSelectLocation: selected });
    await viewer.setManifest(input);
    const getFeatures = () => viewer.collectNavFeatures(viewer.state.manifest, viewer.state.manifest.canvases[0]);
    const features = getFeatures();
    expect(features).toHaveLength(3);
    expect(viewer.state.manifest.canvases[0].annotations).toEqual([]);
    viewer.sidebar.setTab('annotations');
    expect(viewer.wrapper.querySelector('[data-tab="annotations"]').textContent).toMatch(/^Notes \(\d+\)$/);
    expect(features[1].properties).toMatchObject({ _scope: 'annotation', _annotationId: 'geo', _canvasIndex: 0, _focusRegion: [920, 3600, 1510, 3000] });
    mocks.osd.awaitingImage = true;
    viewer.selectLocation(features[1], true);
    expect(mocks.osd.focusAnnotation).toHaveBeenCalledWith({ xywh: [920, 3600, 1510, 3000], canvasSize: { width: 5212, height: 7072 } });
    expect(selected).toHaveBeenCalledWith(features[1], { canvasIndex: 0 });
    viewer.setLanguage('fr');
    expect(getFeatures()[1].properties._title).toBe('Region FR');
    viewer.selectLocation(features[2], true);
    expect(viewer.state.canvasIndex).toBe(1);
    expect(mocks.osd.open).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), { xywh: [1, 2, 3, 4], canvasSize: { width: 5212, height: 7072 } });
  });

  it('shows a geographic location without incorrectly focusing an unsupported image mapping', async () => {
    const input = { ...manifest, items: [{ ...manifest.items[0], annotations: [{ items: [{
      target: 'canvas/0#xywh=1,2,3,4',
      body: { type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] } },
    }] }] }] };
    viewer = new IIIFViewer(container, { showSidebar: true });
    await viewer.setManifest(input);
    const feature = viewer.collectNavFeatures(viewer.state.manifest, viewer.state.manifest.canvases[0])[0];
    expect(feature.properties._focusUnavailable).toBe(true);
    viewer.selectLocation(feature, true);
    expect(mocks.osd.focusAnnotation).not.toHaveBeenCalled();
    viewer.sidebar.setTab('map');
    expect(container.shadowRoot.textContent).toContain('region unavailable');
  });

  it('loads referenced geographic annotations relative to the manifest and refreshes the map', async () => {
    const input = { ...manifest, items: [{ ...manifest.items[0], annotations: [{ id: 'pages/geo.json' }] }] };
    const fetch = vi.fn(async () => ({ ok: true, json: async () => ({ items: [
      {
        id: 'external', target: '../canvas/0#xywh=1,2,3,4',
        body: { type: 'Feature', geometry: { type: 'Point', coordinates: [1, 2] }, properties: { label: 'External' } },
      },
      {
        id: 'external-georef', motivation: 'georeferencing', target: '../canvas/0',
        body: { type: 'FeatureCollection', features: [
          { properties: { resourceCoords: [0, 0] }, geometry: { type: 'Point', coordinates: [0, 0] } },
          { properties: { resourceCoords: [1, 0] }, geometry: { type: 'Point', coordinates: [1, 0] } },
          { properties: { resourceCoords: [0, 1] }, geometry: { type: 'Point', coordinates: [0, 1] } },
        ] },
      },
    ] }) }));
    vi.stubGlobal('fetch', fetch);
    viewer = new IIIFViewer(container, { showSidebar: true });
    await viewer.setManifest(input);
    await vi.waitFor(() => expect(viewer.state.manifest.canvases[0].geographicAnnotations).toHaveLength(1));
    expect(viewer.state.manifest.canvases[0].georeferenceAnnotations).toHaveLength(1);
    expect(fetch).toHaveBeenCalledWith('https://example.test/pages/geo.json');
    const features = viewer.collectNavFeatures(viewer.state.manifest, viewer.state.manifest.canvases[0]);
    expect(features).toHaveLength(4);
    expect(features[0].properties).toMatchObject({ _canvasIndex: 0, _focusRegion: [1, 2, 3, 4], _title: 'External' });
  });

  it('resolves geographic targets and referenced pages with a relative manifest source URL', async () => {
    const input = { ...manifest, items: [{ ...manifest.items[0], annotations: [{ items: [{
      target: 'https://example.test/canvas/0', body: { type: 'Feature', geometry: { type: 'Point', coordinates: [1, 2] } },
    }] }] }] };
    viewer = new IIIFViewer(container);
    await viewer.setManifest(input, { sourceUrl: './examples/manifest.json' });
    expect(viewer.collectNavFeatures(viewer.state.manifest, viewer.state.manifest.canvases[0])).toHaveLength(1);
    expect(viewer.resolveAnnotationPageUrl('pages/geo.json', viewer.state.manifest, './examples/manifest.json'))
      .toBe('https://example.test/pages/geo.json');
  });

  it('does not refresh the map with stale geographic data after navigating away', async () => {
    let respond;
    vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => { respond = resolve; })));
    const input = { ...manifest, items: [{ ...manifest.items[0], annotations: [{ id: 'pages/geo.json' }] }, manifest.items[1]] };
    viewer = new IIIFViewer(container, { showSidebar: true });
    await viewer.setManifest(input);
    const original = viewer.state.manifest.canvases[0];
    await viewer.goToCanvas(1);
    respond({ ok: true, json: async () => ({ items: [{
      target: '../canvas/0', body: { type: 'Feature', geometry: { type: 'Point', coordinates: [1, 2] } },
    }] }) });
    await vi.waitFor(() => expect(original.geographicAnnotations).toHaveLength(1));
    expect(viewer.collectNavFeatures(viewer.state.manifest, viewer.state.manifest.canvases[1])).toHaveLength(0);
  });

  it('reports an external annotation failure and permits a retry', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetch = vi.fn().mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ items: [{
        target: '../canvas/0', body: { type: 'Feature', geometry: { type: 'Point', coordinates: [1, 2] } },
      }] }) });
    vi.stubGlobal('fetch', fetch);
    viewer = new IIIFViewer(container);
    await viewer.setManifest({ ...manifest, items: [{ ...manifest.items[0], annotations: [{ id: 'pages/geo.json' }] }] });
    const canvas = viewer.state.manifest.canvases[0];
    await vi.waitFor(() => expect(canvas.externalAnnotationsLoaded).toBe(false));
    expect(error).toHaveBeenCalledWith('Could not load external annotations:', expect.any(Error));
    await viewer.goToCanvas(0);
    expect(canvas.geographicAnnotations).toHaveLength(1);
    error.mockRestore();
  });
  it('renders an optional, escaped logo alongside the viewer badge', () => {
    viewer = new IIIFViewer(container, { logo: { src: '/logo.png?name="example"', alt: 'Archive "logo"' } });
    const logo = container.shadowRoot.querySelector('[data-el="toolbar-logo"]');
    expect(logo.getAttribute('src')).toBe('/logo.png?name="example"');
    expect(logo.getAttribute('alt')).toBe('Archive "logo"');
    expect(logo.nextElementSibling.textContent).toContain('IIIF Viewer');
    expect(logo.attributes).toHaveLength(4);
    viewer.destroy();
    viewer = new IIIFViewer(container, { logo: { src: '/decorative.svg' } });
    expect(container.shadowRoot.querySelector('[data-el="toolbar-logo"]').getAttribute('alt')).toBe('');
    viewer.destroy();
    viewer = new IIIFViewer(container);
    expect(container.shadowRoot.querySelector('[data-el="toolbar-logo"]')).toBeNull();
  });

  it.each(['logo.png', {}, { src: '' }, { src: '  ' }, { src: '/logo.png', alt: 1 }, []])(
    'rejects invalid logo configuration %j', (logo) => {
      expect(() => new IIIFViewer(container, { logo })).toThrow(/logo/);
      expect(container.shadowRoot).toBeNull();
    },
  );

  it('auto-opens the first direct manifest in scrubber mode and keeps collection navigation', async () => {
    const fetch = vi.fn(async () => ({ ok: true, json: async () => manifest }));
    vi.stubGlobal('fetch', fetch);
    const onManifestLoad = vi.fn();
    const onCanvasChange = vi.fn();
    viewer = new IIIFViewer(container, { timeline: 'scrubber', initialCanvas: 1, onManifestLoad,
      onCanvasChange, proxyUrl: '/proxy?url=', fetchOptions: { credentials: 'include' } });
    await viewer.setManifest({ type: 'Collection', id: 'https://example.test/series/', items: [
      { type: 'Collection', id: 'nested', label: { en: ['Nested'] } },
      { type: 'Manifest', id: 'first', label: { en: ['First'] }, navDate: '2000-01-01T00:00:00Z' },
      { type: 'Manifest', id: 'second', label: { en: ['Second'] }, navDate: '1990-01-01T00:00:00Z' },
    ] });
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0][0]).toBe('/proxy?url=https%3A%2F%2Fexample.test%2Fseries%2Fsecond');
    expect(fetch.mock.calls[0][1].credentials).toBe('include');
    expect(viewer.state.canvasIndex).toBe(0);
    expect(onManifestLoad).toHaveBeenCalledOnce();
    expect(onCanvasChange).toHaveBeenCalledWith(expect.objectContaining({ id: manifest.items[0].id }), 0);
    const root = container.shadowRoot;
    expect(root.querySelector('[data-el="collection-browser"]').hidden).toBe(false);
    const toggle = root.querySelector('[data-action="toggle-timeline"]');
    expect(toggle.hidden).toBe(false);
    expect(root.querySelector('[data-el="timeline-overlay"]').hidden).toBe(true);
    toggle.click();
    const slider = root.querySelector('[data-el="collection-timeline"] input');
    expect(slider.getAttribute('aria-valuetext')).toContain('Second');
    slider.value = '0';
    slider.dispatchEvent(new Event('input'));
    expect(fetch).toHaveBeenCalledOnce();
    slider.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(fetch.mock.calls[1][0]).toBe('/proxy?url=https%3A%2F%2Fexample.test%2Fseries%2Fsecond');
    await vi.waitFor(() => expect(onManifestLoad).toHaveBeenCalledTimes(2));
    expect(viewer.state.canvasIndex).toBe(0);
  });

  it('does not auto-traverse collections and leaves load failures visible', async () => {
    const fetch = vi.fn(async () => ({ ok: false, status: 500, statusText: 'Server error' }));
    vi.stubGlobal('fetch', fetch);
    viewer = new IIIFViewer(container, { timeline: 'scrubber' });
    await viewer.setManifest({ type: 'Collection', items: [{ type: 'Collection', id: 'https://example.test/nested' }] });
    expect(fetch).not.toHaveBeenCalled();
    expect(viewer.collectionBrowser.host.hidden).toBe(false);
    await viewer.setManifest({ type: 'Collection', items: [{ type: 'Manifest', id: 'https://example.test/first' }] });
    expect(fetch).toHaveBeenCalledOnce();
    expect(viewer.state.manifest).toBeNull();
    expect(viewer.collectionBrowser.host.hidden).toBe(false);
    expect(viewer.collectionBrowser.host.querySelector('[role="alert"]').textContent).toContain('HTTP 500');
  });

  it('cancels a pending automatic member load when another resource is selected', async () => {
    let finish;
    const fetch = vi.fn(() => new Promise((resolve) => { finish = resolve; }));
    vi.stubGlobal('fetch', fetch);
    viewer = new IIIFViewer(container, { timeline: 'scrubber' });
    const pending = viewer.setManifest({ type: 'Collection', items: [
      { type: 'Manifest', id: 'https://example.test/first', navDate: '2000-01-01T00:00:00Z' },
    ] });
    await viewer.setManifest({ ...manifest, label: { en: ['Replacement'] } });
    finish({ ok: true, json: async () => manifest });
    await pending;
    expect(viewer.state.manifest.label).toBe('Replacement');
    expect(viewer.collectionPath).toHaveLength(0);
    expect(container.shadowRoot.querySelector('[data-action="toggle-timeline"]').hidden).toBe(true);
  });

  it('synchronizes the scrubber with dated and undated canvases', async () => {
    const dated = { ...manifest, items: [
      { ...manifest.items[0], navDate: '2000-01-01T00:00:00Z' },
      { ...manifest.items[1], navDate: '1990-01-01T00:00:00Z' },
      { ...manifest.items[0], id: 'undated', navDate: 'invalid' },
    ] };
    const onCanvasChange = vi.fn();
    viewer = new IIIFViewer(container, { manifest: dated, timeline: 'scrubber', onCanvasChange });
    const root = container.shadowRoot;
    const toggle = root.querySelector('[data-action="toggle-timeline"]');
    const host = root.querySelector('[data-el="canvas-timeline"]');
    const slider = host.querySelector('input');
    expect(toggle.hidden).toBe(false);
    toggle.click();
    expect(host.hidden).toBe(false);
    expect(slider.value).toBe('1');
    expect(slider.getAttribute('aria-valuetext')).toContain('Page 1');
    slider.value = '0';
    slider.dispatchEvent(new Event('input'));
    expect(viewer.state.canvasIndex).toBe(1);
    expect(onCanvasChange).toHaveBeenLastCalledWith(expect.objectContaining({ id: dated.items[1].id }), 1);
    await viewer.goToCanvas(2);
    expect(slider.value).toBe('-1');
    expect(slider.getAttribute('aria-valuetext')).toContain('no valid navDate');
    slider.value = '0';
    slider.dispatchEvent(new Event('input'));
    expect(viewer.state.canvasIndex).toBe(1);
    viewer.setLanguage('fr');
    expect(slider.getAttribute('aria-valuetext')).toContain('Feuille 2');
    slider.focus();
    await viewer.setManifest(manifest);
    expect(toggle.hidden).toBe(true);
    expect(host.hidden).toBe(true);
    expect(root.activeElement).toBe(root.querySelector('[data-el="viewer-root"]'));
  });

  it('only exposes a canvas timeline when enabled and valid dates are available', async () => {
    viewer = new IIIFViewer(container, { manifest });
    expect(container.shadowRoot.querySelector('[data-action="toggle-timeline"]')).toBeNull();
    viewer.destroy();
    viewer = new IIIFViewer(container, { timeline: true });
    const dated = { ...manifest, items: manifest.items.map((canvas, index) => ({
      ...canvas, navDate: index ? '1986-01-01T00:00:00Z' : 'invalid',
    })) };
    await viewer.setManifest(dated);
    const button = container.shadowRoot.querySelector('[data-action="toggle-timeline"]');
    expect(button.hidden).toBe(false);
    button.click();
    const host = container.shadowRoot.querySelector('[data-el="canvas-timeline"]');
    expect(host.hidden).toBe(false);
    host.querySelector('button').click();
    expect(viewer.state.canvasIndex).toBe(1);
    await viewer.setManifest(manifest);
    expect(button.hidden).toBe(true);
    expect(host.hidden).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('cancels pending image authorization when replacing a manifest with a collection', async () => {
    viewer = new IIIFViewer(container, { manifest });
    let finish;
    vi.spyOn(viewer.imageAccess, 'resolve').mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    viewer.state.manifest.canvases[0].image.infoJsonUrl = 'https://example.test/image/info.json';
    await viewer.goToCanvas(0);
    mocks.osd.open.mockClear();
    await viewer.setManifest({ type: 'Collection', label: 'New collection', items: [] });
    finish({ source: 'https://example.test/image/info.json', protectedResource: false });
    await Promise.resolve();
    expect(mocks.osd.open).not.toHaveBeenCalled();
    expect(viewer.state.manifest).toBeNull();
  });

  it('closes the previous image when the selected canvas has no image source', async () => {
    viewer = new IIIFViewer(container, { manifest });
    const close = vi.fn();
    mocks.osd.osd = { close };
    await viewer.setManifest({ type: 'Manifest', items: [{ type: 'Canvas', id: 'empty' }] });
    expect(close).toHaveBeenCalledOnce();
  });

  it('auto-opens the first manifest while retaining collection members in Info', async () => {
    const root = { type: 'Collection', id: 'https://example.test/root/', label: { en: ['Series'] }, items: [
      { type: 'Collection', id: 'sub', label: { en: ['Volumes'] } },
      { type: 'Manifest', id: 'embedded', label: { en: ['Embedded'] }, items: manifest.items },
    ] };
    const sub = { type: 'Collection', id: 'https://example.test/root/sub', label: { en: ['Volumes'] }, items: [
      { type: 'Manifest', id: 'book', label: { en: ['Volume one'] } },
    ] };
    const fetch = vi.fn(async (url) => ({ ok: true, json: async () => {
      if (url === '/proxy/https%3A%2F%2Fexample.test%2Froot%2F') return root;
      if (url === '/proxy/https%3A%2F%2Fexample.test%2Froot%2Fsub') return sub;
      return manifest;
    } }));
    vi.stubGlobal('fetch', fetch);
    const onManifestLoad = vi.fn();
    const onCanvasChange = vi.fn();
    viewer = new IIIFViewer(container, { showSidebar: false, sidebarTabs: ['search'], inspector: true,
      proxyUrl: '/proxy/', assetProxyUrl: '/assets/', fetchOptions: { credentials: 'include' }, onManifestLoad, onCanvasChange });
    await viewer.loadManifest('https://example.test/root/');
    const browser = viewer.shadowRoot.querySelector('[data-el="collection-browser"]');
    expect(browser.hidden).toBe(false);
    expect(viewer.state.manifest).toBeNull();
    expect(viewer.sidebar.isOpen).toBe(false);
    browser.querySelector('[data-collection-item="0"]').click();
    await vi.waitFor(() => expect(browser.textContent).toContain('Volume one'));
    expect(fetch).toHaveBeenCalledWith('/proxy/https%3A%2F%2Fexample.test%2Froot%2Fsub',
      expect.objectContaining({ credentials: 'include', signal: expect.any(AbortSignal) }));
    browser.querySelector('[data-collection-item="0"]').click();
    await vi.waitFor(() => expect(viewer.state.manifest?.label).toBe('Book'));
    expect(fetch).toHaveBeenCalledWith('/proxy/https%3A%2F%2Fexample.test%2Froot%2Fbook', expect.any(Object));
    expect(browser.hidden).toBe(true);
    expect(onManifestLoad).toHaveBeenCalledOnce();
    expect(onCanvasChange).toHaveBeenCalledOnce();
    expect(viewer.jsonInspector.raw).toBe(manifest);
    viewer.shadowRoot.querySelector('[data-action="toggle-collection"]').click();
    browser.querySelector('[data-collection-depth="0"]').click();
    browser.querySelector('[data-collection-item="1"]').click();
    await vi.waitFor(() => expect(onManifestLoad).toHaveBeenCalledTimes(2));
    expect(viewer.manifestSourceUrl).toBe('https://example.test/root/embedded');
    await viewer.setManifest(manifest);
    expect(viewer.shadowRoot.querySelector('[data-action="toggle-collection"]').hidden).toBe(true);
  });

  it('keeps dated newspaper title collections in the browser instead of auto-opening an issue', async () => {
    const title = {
      type: 'Collection',
      id: 'https://example.test/newspaper_title-collection.json',
      label: { de: ['Berliner Tageblatt'] },
      items: [
        { type: 'Manifest', id: 'https://example.test/issue-1.json',
          label: { de: ['1925-02-16'] }, navDate: '1925-02-16T00:00:00Z' },
        { type: 'Manifest', id: 'https://example.test/issue-2.json',
          label: { de: ['1925-03-13'] }, navDate: '1925-03-13T00:00:00Z' },
      ],
    };
    vi.stubGlobal('fetch', vi.fn());
    viewer = new IIIFViewer(container, { manifest: title, timeline: true });

    const browser = viewer.shadowRoot.querySelector('[data-el="collection-browser"]');
    expect(browser.hidden).toBe(false);
    expect(viewer.state.manifest).toBeNull();
    expect([...browser.querySelectorAll('[data-collection-item]')]).toHaveLength(2);
    expect(browser.textContent).toContain('1925-02-16');
    expect(browser.textContent).toContain('1925-03-13');
  });

  it('reports member errors in the browser and leaves the path intact', async () => {
    viewer = new IIIFViewer(container, { manifest: { type: 'Collection', label: 'Root',
      items: [{ type: 'Manifest', label: 'Missing' }] } });
    const browser = viewer.shadowRoot.querySelector('[data-el="collection-browser"]');
    browser.querySelector('[data-collection-item]').click();
    expect(browser.querySelector('[data-el="collection-error"]').textContent).toMatch(/no URL/);
    expect(viewer.collectionPath).toHaveLength(1);
  });

  it('resolves relative collection URLs, updates language and cancels stale navigation', async () => {
    let reject;
    const fetch = vi.fn(() => new Promise((resolve, fail) => { reject = fail; }));
    vi.stubGlobal('fetch', fetch);
    viewer = new IIIFViewer(container, { assetProxyUrl: '/asset/', manifest: {
      type: 'Collection', id: '/series/', label: { en: ['Series'], fr: ['Serie'] },
      items: [{ type: 'Collection', id: 'sub', label: { en: ['Volumes'], fr: ['Tomes'] },
        thumbnail: [{ id: 'thumb.jpg' }] }],
    } });
    const browser = viewer.shadowRoot.querySelector('[data-el="collection-browser"]');
    const thumb = browser.querySelector('img');
    expect(thumb.getAttribute('src')).toBe(`/asset/${encodeURIComponent(new URL('/series/thumb.jpg', document.baseURI).href)}`);
    viewer.setLanguage('fr');
    expect(browser.textContent).toContain('Tomes');
    browser.querySelector('[data-collection-item]').click();
    expect(fetch).toHaveBeenCalledWith(new URL('/series/sub', document.baseURI).href, expect.any(Object));
    await viewer.setManifest(manifest);
    reject(new Error('late network failure'));
    await vi.waitFor(() => expect(viewer.state.manifest?.label).toBe('Livre'));
    await Promise.resolve();
    expect(viewer.shadowRoot.querySelector('[data-el="error-box"]').textContent).toBe('');
  });

  it('falls back to a shadow-root stylesheet link when annotation CSS cannot be fetched', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    viewer = new IIIFViewer(container, { manifest: {
      type: 'Manifest',
      items: [{
        type: 'Canvas', id: 'canvas', items: [],
        annotations: [{ items: [{
          id: 'annotation',
          motivation: 'commenting',
          stylesheet: 'https://iiif.io/api/cookbook/recipe/0045-css/style.css',
          body: { type: 'SpecificResource', styleClass: 'author1note',
            source: { type: 'TextualBody', value: 'Styled note' } },
          target: { type: 'SpecificResource', source: 'canvas',
            styleClass: 'author1highlight',
            selector: { type: 'FragmentSelector', value: 'xywh=1,2,3,4' } },
        }] }],
      }],
    } });
    await vi.waitFor(() => expect(viewer.shadowRoot.querySelector(
      'link[data-annotation-style="https://iiif.io/api/cookbook/recipe/0045-css/style.css"]'
    )).not.toBeNull());
  });

  it('encapsulates styles and supports host theme variables without adding global styles', () => {
    const existing = document.createElement('span');
    container.attachShadow({ mode: 'open' }).append(existing);
    const styles = [...document.head.querySelectorAll('style, link[rel="stylesheet"]')];
    viewer = new IIIFViewer(container, { themeVars: { '--iiif-accent': '#b45309' } });
    expect(container.shadowRoot).toBe(viewer.shadowRoot);
    expect(viewer.shadowRoot.querySelector('[data-el="viewer-root"]')).not.toBeNull();
    expect(container.style.getPropertyValue('--iiif-accent')).toBe('#b45309');
    expect([...document.head.querySelectorAll('style, link[rel="stylesheet"]')]).toEqual(styles);
    viewer.setThemeVars({ '--iiif-accent': '#123456', '--iiif-border': '#111111' });
    expect(container.style.getPropertyValue('--iiif-accent')).toBe('#123456');
    viewer.setThemeVars({ '--iiif-accent': null });
    expect(container.style.getPropertyValue('--iiif-accent')).toBe('');
    expect(() => viewer.setThemeVars({ color: 'red' })).toThrow(TypeError);
    viewer.destroy();
    expect(container.shadowRoot.contains(existing)).toBe(true);
    expect(container.shadowRoot.querySelector('[data-el="viewer-root"]')).toBeNull();
    viewer = null;
  });

  it('cancels a pending map mount even if the host remains connected', async () => {
    viewer = new IIIFViewer(container, { manifest });
    const host = document.createElement('div');
    viewer.wrapper.append(host);
    viewer.sidebar.activeTab = 'map';
    const pending = viewer.mountNavMap(host, { type: 'FeatureCollection', features: [] });
    viewer.destroyNavMap();
    await pending;
    expect(viewer.activeNavMap).toBeNull();
    expect(host.childNodes).toHaveLength(0);
  });

  it('keeps comparison opt-in and rejects opening it when disabled', () => {
    viewer = new IIIFViewer(container, { manifest });
    expect(viewer.shadowRoot.querySelector('[data-action="toggle-compare"]')).toBeNull();
    expect(() => viewer.enterSideBySide()).toThrow('Enable sideBySide');
  });

  it('requires a loaded manifest before opening comparison', () => {
    viewer = new IIIFViewer(container, { sideBySide: true });
    expect(viewer.shadowRoot.querySelector('[data-action="toggle-compare"]')).not.toBeNull();
    expect(() => viewer.enterSideBySide()).toThrow('Load a manifest');
  });

  it.each(['metadata', 'structures', 'annotations', 'search', 'map'])('allows %s as the only tab', (tab) => {
    viewer = new IIIFViewer(container, { manifest, sidebarTabs: [tab] });
    const tabs = viewer.shadowRoot.querySelectorAll('[role="tab"]');
    expect(tabs).toHaveLength(1);
    expect(tabs[0].dataset.tab).toBe(tab);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[0].tabIndex).toBe(0);
    expect(viewer.shadowRoot.querySelector('[role="tabpanel"]').getAttribute('aria-labelledby')).toBe(tabs[0].id);
  });

  it('selects only configured tabs and does not open disabled Notes on annotation click', async () => {
    viewer = new IIIFViewer(container, { manifest, showSidebar: false, sidebarTabs: ['map', 'search'] });
    const tabs = [...viewer.shadowRoot.querySelectorAll('[role="tab"]')];
    expect(tabs.map((tab) => tab.dataset.tab)).toEqual(['search', 'map']);
    expect(viewer.sidebar.activeTab).toBe('search');
    expect(viewer.shadowRoot.querySelector('[role="tabpanel"]').getAttribute('aria-labelledby')).toBe(tabs[0].id);
    expect(viewer.shadowRoot.querySelector('[data-el="manifest-search-form"]')).not.toBeNull();
    expect(viewer.sidebar.setTab('annotations')).toBe(false);
    mocks.osd.onAnnotationClick();
    expect(viewer.sidebar.isOpen).toBe(false);
    expect(viewer.sidebar.activeTab).toBe('search');
    await viewer.setManifest(manifest);
    expect(viewer.sidebar.activeTab).toBe('search');
  });

  it.each([[], ['metadata', 'metadata'], ['invalid'], 'metadata', null])('rejects invalid sidebarTabs %j', (sidebarTabs) => {
    expect(() => new IIIFViewer(container, { sidebarTabs })).toThrow(/sidebarTabs/);
  });

  it('opens Notes when an annotation is clicked and Notes is enabled', () => {
    viewer = new IIIFViewer(container, { manifest, showSidebar: false, sidebarTabs: ['annotations'] });
    mocks.osd.onAnnotationClick();
    expect(viewer.sidebar.isOpen).toBe(true);
    expect(viewer.sidebar.activeTab).toBe('annotations');
  });

  it('only shares the URL of the successfully loaded manifest', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => manifest })
      .mockResolvedValueOnce({ ok: false, status: 404, statusText: 'Not Found' });
    vi.stubGlobal('fetch', fetch);
    viewer = new IIIFViewer(container, { permalink: { prefix: 'book' } });
    await viewer.loadManifest('https://example.test/manifest');
    let url = new URL(viewer.getPermalink());
    expect(url.searchParams.get('book-manifest')).toBe('https://example.test/manifest');
    expect(url.searchParams.get('book-xywh')).toBe('10,20,30,40');
    await viewer.loadManifest('https://example.test/missing');
    url = new URL(viewer.getPermalink());
    expect(url.searchParams.get('book-manifest')).toBe('https://example.test/manifest');
    await viewer.setManifest(manifest);
    expect(() => viewer.getPermalink()).toThrow('not loaded from a shareable URL');
  });

  it.each([false, true])('handles transform navigation with persistence %s', async (persistCanvasTransform) => {
    viewer = new IIIFViewer(container, { manifest, persistCanvasTransform });
    const controller = mocks.osd;
    controller.resetTransform.mockClear();
    viewer.shadowRoot.querySelector('[data-action="flip-horizontal"]').click();
    expect(viewer.shadowRoot.querySelector('[data-action="flip-horizontal"]').getAttribute('aria-pressed')).toBe('true');
    await viewer.goToCanvas(0);
    expect(controller.resetTransform).not.toHaveBeenCalled();
    await viewer.goToCanvas(1);
    expect(controller.resetTransform).toHaveBeenCalledTimes(persistCanvasTransform ? 0 : 1);
    expect(viewer.shadowRoot.querySelector('[data-action="flip-horizontal"]').getAttribute('aria-pressed')).toBe(String(persistCanvasTransform));
    await viewer.setManifest(manifest);
    expect(controller.resetTransform).toHaveBeenCalledTimes(persistCanvasTransform ? 1 : 2);
    expect(viewer.shadowRoot.querySelector('[data-action="flip-horizontal"]').getAttribute('aria-pressed')).toBe('false');
  });

  it('only shows the canvas pager for multiple navigable items', async () => {
    viewer = new IIIFViewer(container);
    const pager = viewer.shadowRoot.querySelector('[data-el="pager-controls"]');
    expect(pager.classList.contains('hidden')).toBe(true);
    expect(pager.classList.contains('inline-flex')).toBe(false);
    await viewer.setManifest(manifest);
    expect(pager.classList.contains('hidden')).toBe(false);
    expect(pager.classList.contains('inline-flex')).toBe(true);
    viewer.shadowRoot.querySelector('[data-action="next-canvas"]').click();
    expect(viewer.shadowRoot.querySelector('[data-el="canvas-counter"]').textContent).toBe('2 / 2');
    viewer.shadowRoot.querySelector('[data-action="prev-canvas"]').focus();
    await viewer.setManifest({ ...manifest, items: manifest.items.slice(0, 1) });
    expect(pager.classList.contains('hidden')).toBe(true);
    expect(pager.classList.contains('inline-flex')).toBe(false);
    expect(viewer.shadowRoot.activeElement).toBe(viewer.shadowRoot.querySelector('[data-el="viewer-root"]'));
    await viewer.setManifest(manifest);
    expect(pager.classList.contains('hidden')).toBe(false);
    expect(pager.classList.contains('inline-flex')).toBe(true);
  });

  it('renders a manifest, navigates canvases, changes language and cleans up', async () => {
    const onCanvasChange = vi.fn();
    viewer = new IIIFViewer(container, { manifest, showSidebar: true, onCanvasChange });
    expect(viewer.shadowRoot.querySelector('[data-action="copy-permalink"]')).toBeNull();
    expect(viewer.shadowRoot.querySelector('[data-inspect="ruler"]')).toBeNull();
    expect(viewer.shadowRoot.querySelector('[data-inspect="curtain"]')).toBeNull();
    expect(viewer.shadowRoot.querySelector('[data-action="toggle-json-inspector"]')).toBeNull();
    expect(viewer.shadowRoot.querySelector('[data-el="manifest-title"]').textContent).toBe('Book');
    expect(mocks.osd.open).toHaveBeenCalledWith(
      { type: 'image', url: 'https://example.test/image/0.jpg' }, []
    );
    viewer.shadowRoot.querySelector('[data-canvas-index="1"]').click();
    expect(viewer.state.canvasIndex).toBe(1);
    expect(onCanvasChange).toHaveBeenLastCalledWith(expect.objectContaining({ label: 'Page 2' }), 1);
    viewer.setLanguage('fr');
    expect(viewer.shadowRoot.querySelector('[data-el="manifest-title"]').textContent).toBe('Livre');
    expect(viewer.shadowRoot.querySelector('[data-el="sidebar-content"]').textContent).toContain('Feuille 2');
    viewer.shadowRoot.querySelector('[data-action="toggle-theme"]').click();
    expect(viewer.state.theme).toBe('light');
    expect(viewer.shadowRoot.querySelector('[data-action="toggle-theme"]').getAttribute('aria-pressed')).toBe('false');
    const osd = mocks.osd;
    viewer.destroy();
    viewer = null;
    expect(osd.destroy).toHaveBeenCalled();
    expect(container.children).toHaveLength(0);
  });

  it('synchronizes the optional inspector with navigation and new manifests', async () => {
    viewer = new IIIFViewer(container, { manifest, inspector: true });
    viewer.shadowRoot.querySelector('[data-action="toggle-json-inspector"]').click();
    const scope = viewer.shadowRoot.querySelector('[data-json-scope]');
    scope.value = 'canvas';
    scope.dispatchEvent(new Event('change', { bubbles: true }));
    viewer.shadowRoot.querySelector('[data-json-view="raw"]').click();
    expect(viewer.shadowRoot.querySelector('[data-json-content]').textContent).toContain('canvas/0');
    viewer.goToCanvas(1);
    expect(viewer.shadowRoot.querySelector('[data-json-content]').textContent).toContain('canvas/1');
    expect(viewer.shadowRoot.querySelector('[data-json-context]').textContent).toContain('Page 2');
    await viewer.setManifest({ ...manifest, items: manifest.items.slice(0, 1) });
    expect(viewer.shadowRoot.querySelector('[data-json-content]').textContent).toContain('canvas/0');
    viewer.shadowRoot.querySelector('[data-json-action="close"]').click();
    expect(viewer.shadowRoot.querySelector('[data-el="json-inspector"]').hidden).toBe(true);
    expect(viewer.shadowRoot.activeElement).toBe(viewer.shadowRoot.querySelector('[data-action="toggle-json-inspector"]'));
  });

  it('initially renders index range labels in the selected language', () => {
    viewer = new IIIFViewer(container, {
      manifest: {
        ...manifest,
        structures: [{ id: 'chapter', type: 'Range', label: { en: ['Chapter'], fr: ['Chapitre'] }, items: ['https://example.test/canvas/0'] }],
      },
      language: 'fr',
      showSidebar: true,
    });
    viewer.shadowRoot.querySelector('[data-tab="structures"]').click();
    expect(viewer.shadowRoot.querySelector('[data-el="sidebar-content"]').textContent).toContain('Chapitre');
  });

  it('highlights the selected newspaper article region in Index and on the image', async () => {
    viewer = new IIIFViewer(container, {
      manifest: {
        ...manifest,
        structures: [{
          id: 'article', type: 'Range', label: { en: ['Front page article'] },
          items: [
            { type: 'Canvas', id: 'https://example.test/canvas/0', type: 'SpecificResource',
              source: 'https://example.test/canvas/0',
              selector: { type: 'FragmentSelector', value: 'xywh=10,20,300,400' } },
            { type: 'Canvas', id: 'https://example.test/canvas/1', type: 'SpecificResource',
              source: 'https://example.test/canvas/1',
              selector: { type: 'FragmentSelector', value: 'xywh=50,60,200,250' } },
          ],
        }],
      },
      showSidebar: true,
    });

    viewer.shadowRoot.querySelector('[data-tab="structures"]').click();
    const target = [...viewer.shadowRoot.querySelectorAll('[data-xywh="10,20,300,400"]')]
      .find((button) => button.textContent.includes('Front page article'));
    if (target) target.click();
    else viewer.shadowRoot.querySelector('[data-xywh="10,20,300,400"]').click();
    await Promise.resolve();

    expect(viewer.activeStructureRegion).toEqual({ canvasIndex: 0, xywh: [10, 20, 300, 400] });
    const selected = viewer.shadowRoot.querySelector('[data-xywh="10,20,300,400"][aria-current="true"]');
    expect(selected).not.toBeNull();
    expect(selected.className).toContain('amber');
  });

  it.each([
    { externalViewers: undefined, labels: ['Universal Viewer', 'Tify'] },
    { externalViewers: { mode: 'append', viewers: [{ label: 'Custom <viewer>', url: 'https://tools.example/view?iiif={manifest}&other=1' }] }, labels: ['Universal Viewer', 'Tify', 'Custom <viewer>'] },
    { externalViewers: { mode: 'replace', viewers: [{ label: 'Custom <viewer>', url: 'https://tools.example/view?iiif={manifest}&other=1' }] }, labels: ['Custom <viewer>'] },
    { externalViewers: false, labels: [] },
    { externalViewers: { mode: 'replace', viewers: [] }, labels: [] },
  ])('configures external viewer links: $externalViewers', ({ externalViewers, labels }) => {
    const manifestId = 'https://example.test/manifest?a=1&b=two';
    viewer = new IIIFViewer(container, { manifest: { ...manifest, id: manifestId }, externalViewers });
    const content = viewer.shadowRoot.querySelector('[data-el="sidebar-content"]');
    const links = [...content.querySelectorAll('[data-el="external-viewers"] a')];
    expect(links.map((link) => link.textContent.trim().slice(0, -2))).toEqual(labels);
    expect(content.textContent.includes('Open in Other IIIF Tools')).toBe(labels.length > 0);
    if (externalViewers?.mode === 'replace') expect(content.textContent).not.toContain('Universal Viewer');
    const custom = links.find((link) => link.textContent.includes('Custom'));
    if (custom) {
      expect(custom.getAttribute('href')).toBe(`https://tools.example/view?iiif=${encodeURIComponent(manifestId)}&other=1`);
      expect(custom.querySelector('viewer')).toBeNull();
      expect(custom.getAttribute('rel')).toBe('noopener noreferrer');
    }
    if (externalViewers === undefined) {
      expect(links[0].getAttribute('href')).toBe(`https://www.universalviewer.dev/#?iiifManifestId=${encodeURIComponent(manifestId)}`);
      expect(links[1].getAttribute('href')).toBe(`https://tify.rocks/?manifest=${encodeURIComponent(manifestId)}`);
    }
  });

  it.each([
    { mode: 'unknown', viewers: [] },
    { mode: 'append', viewers: 'invalid' },
    { viewers: [{ label: 'Unsafe', url: 'javascript:alert({manifest})' }] },
    { viewers: [{ label: 'Missing placeholder', url: 'https://example.test/' }] },
  ])('rejects invalid external viewer configuration', (externalViewers) => {
    expect(() => new IIIFViewer(container, { externalViewers })).toThrow(/external ?viewer/i);
    expect(container.children).toHaveLength(0);
  });

  it('fetches through the resolver and displays HTTP errors', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => manifest })
      .mockResolvedValueOnce({ ok: false, status: 404, statusText: 'Not Found' });
    vi.stubGlobal('fetch', fetch);
    viewer = new IIIFViewer(container, { proxyUrl: '/proxy?url=' });
    await viewer.loadManifest('https://example.test/manifest');
    expect(fetch.mock.calls[0][0]).toBe('/proxy?url=https%3A%2F%2Fexample.test%2Fmanifest');
    expect(viewer.state.manifest.label).toBe('Book');
    await viewer.loadManifest('https://example.test/missing');
    expect(viewer.shadowRoot.querySelector('[data-el="error-box"]').textContent).toContain('HTTP 404');
    expect(viewer.shadowRoot.querySelector('[role="alert"]').textContent).toContain('HTTP 404');
  });

  it.each(['current canvas', 'different canvas', 'different manifest'])(
    'applies external annotations only to the current canvas: %s',
    async (destination) => {
      let resolveFetch;
      vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => { resolveFetch = resolve; })));
      viewer = new IIIFViewer(container, { manifest });
      const item = viewer.state.manifest.canvases[0];
      item.externalAnnotationUrls = ['https://example.test/annotations'];
      const request = viewer.loadExternalAnnotations(item, viewer.state.manifest);

      if (destination === 'different canvas') await viewer.goToCanvas(1);
      if (destination === 'different manifest') await viewer.setManifest(manifest);

      resolveFetch({
        ok: true,
        json: async () => ({
          items: [{ body: { value: 'External note' }, target: 'https://example.test/canvas/0#xywh=1,2,3,4' }],
        }),
      });
      await request;
      expect(item.annotations).toEqual([expect.objectContaining({ text: 'External note', xywh: [1, 2, 3, 4] })]);
      if (destination === 'current canvas') {
        expect(mocks.osd.renderAnnotationOverlays).toHaveBeenCalledWith(item.annotations);
      } else {
        expect(mocks.osd.renderAnnotationOverlays).not.toHaveBeenCalled();
      }
    }
  );

  it('binds search-hit focus to its canvas before waiting for external annotations', async () => {
    let resolveFetch;
    vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => { resolveFetch = resolve; })));
    viewer = new IIIFViewer(container, { manifest });
    viewer.state.manifest.canvases[1].externalAnnotationUrls = ['https://example.test/annotations'];

    const navigation = viewer.sidebar.onSelectSearchHit({ canvasIndex: 1, xywh: [1, 2, 3, 4] });
    expect(mocks.osd.open).toHaveBeenLastCalledWith(
      { type: 'image', url: 'https://example.test/image/1.jpg' }, [], { xywh: [1, 2, 3, 4] }
    );
    await viewer.goToCanvas(0);
    resolveFetch({ ok: true, json: async () => ({ items: [] }) });
    await navigation;
    expect(mocks.osd.focusAnnotation).not.toHaveBeenCalled();
  });

  it('draws a bounding box for an exact Content State region', async () => {
    viewer = new IIIFViewer(container, { manifest });
    await viewer.goToCanvas(1, { exactRegion: [10, 20, 30, 40] });
    expect(mocks.osd.open).toHaveBeenLastCalledWith(
      { type: 'image', url: 'https://example.test/image/1.jpg' },
      [expect.objectContaining({
        id: 'iiif-content-state-region',
        text: 'Content State region',
        xywh: [10, 20, 30, 40],
      })],
      { xywh: [10, 20, 30, 40], exactView: true },
    );
  });

  it.each([
    { allowManifestDrop: undefined, enabled: true },
    { allowManifestDrop: false, enabled: false },
  ])('controls manifest drops (enabled: $enabled)', ({ allowManifestDrop, enabled }) => {
    viewer = new IIIFViewer(container, { showUrlInput: false, allowManifestDrop });
    const loadManifest = vi.spyOn(viewer, 'loadManifest').mockResolvedValue();
    const root = viewer.shadowRoot.querySelector('[data-el="viewer-root"]');
    const dragover = new Event('dragover', { bubbles: true, cancelable: true });
    const drop = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(drop, 'dataTransfer', {
      value: { getData: (type) => type === 'text/plain' ? 'https://example.test/manifest' : '' },
    });

    root.dispatchEvent(dragover);
    root.dispatchEvent(drop);

    expect(dragover.defaultPrevented).toBe(true);
    expect(drop.defaultPrevented).toBe(true);
    if (enabled) {
      expect(loadManifest).toHaveBeenCalledWith('https://example.test/manifest');
      expect(viewer.shadowRoot.textContent).toContain('Drag a IIIF link here');
    } else {
      expect(loadManifest).not.toHaveBeenCalled();
      expect(viewer.shadowRoot.textContent).not.toContain('Drag a IIIF link here');
      expect(viewer.shadowRoot.textContent).toContain('Call loadManifest()');
    }
  });

  it('limits shortcuts to viewer focus and exposes image pan buttons', () => {
    viewer = new IIIFViewer(container, { manifest, showSidebar: true });
    const root = viewer.shadowRoot.querySelector('[data-el="viewer-root"]');
    const button = viewer.shadowRoot.querySelector('[data-action="zoom-in"]');
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(viewer.state.canvasIndex).toBe(0);
    root.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(viewer.state.canvasIndex).toBe(1);
    viewer.shadowRoot.querySelector('[data-action="pan-left"]').click();
    expect(mocks.osd.panBy).toHaveBeenCalledWith(-1, 0);
  });

  it('hides image controls for 3D scenes and restores them for images', async () => {
    const sceneManifest = {
      ...manifest,
      items: [
        manifest.items[0],
        {
          type: 'Scene', id: 'https://example.test/scene',
          items: [{ items: [{ motivation: 'painting', body: { id: 'https://example.test/model.glb', type: 'Model' } }] }],
        },
      ],
    };
    viewer = new IIIFViewer(container, { manifest: sceneManifest, onSelectScene: () => ({}) });
    const controls = viewer.shadowRoot.querySelector('[data-el="zoom-controls"]');
    const toggle = viewer.shadowRoot.querySelector('[data-action="toggle-filters"]');
    const bar = viewer.shadowRoot.querySelector('[data-el="filter-bar"]');
    toggle.click();
    bar.querySelector('[data-filter="brightness"]').focus();
    await viewer.goToCanvas(1);
    expect(mocks.osd.clearAnnotations).toHaveBeenCalled();
    expect(controls.classList.contains('hidden')).toBe(true);
    expect(controls.classList.contains('inline-flex')).toBe(false);
    expect(bar.classList.contains('hidden')).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(viewer.shadowRoot.activeElement).toBe(viewer.shadowRoot.querySelector('[data-el="viewer-root"]'));
    await viewer.goToCanvas(0);
    expect(controls.classList.contains('hidden')).toBe(false);
    expect(controls.classList.contains('inline-flex')).toBe(true);
    expect(bar.classList.contains('hidden')).toBe(true);
  });
});
