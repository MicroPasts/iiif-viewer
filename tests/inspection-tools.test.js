// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('openseadragon', () => ({
  default: {
    Rect: class { constructor(x, y, width, height) { Object.assign(this, { x, y, width, height }); } },
    Point: class { constructor(x, y) { Object.assign(this, { x, y }); } },
  },
}));

import { InspectionTools } from '../src/inspection-tools.js';
import { createTranslator } from '../src/i18n/index.js';

describe('inspection tools', () => {
  let wrapper;
  let osd;
  let items;
  let handlers;
  let pending;
  let tools;
  const image = (url) => ({ staticUrl: url });
  const canvas = (id, extra = {}) => ({
    id, kind: 'canvas', label: id, image: image(`${id}.jpg`), imageCoversCanvas: true,
    canvasWidth: 100, canvasHeight: 100, layers: [], ...extra,
  });
  const tiledImage = (width = 100, height = 100) => ({
    getContentSize: () => ({ x: width, y: height }),
    getBounds: () => ({ width: 1, getTopLeft: () => ({ x: 0, y: 0 }) }),
    imageToViewerElementCoordinates: (point) => ({ x: point.x * 2, y: point.y * 2 }),
    setPosition: vi.fn(), setWidth: vi.fn(), setOpacity: vi.fn(), setClip: vi.fn(),
  });

  beforeEach(() => {
    wrapper = document.createElement('div');
    wrapper.innerHTML = '<div data-el="inspection-buttons" hidden></div><div id="test-inspection" data-el="inspection-tools" hidden></div>';
    items = [tiledImage()];
    handlers = new Map();
    pending = [];
    osd = {
      world: {
        getItemAt: (i) => items[i],
        getIndexOfItem: (item) => items.indexOf(item),
        removeItem: vi.fn((item) => items.splice(items.indexOf(item), 1)),
        setItemIndex: vi.fn(),
      },
      addHandler: (name, handler) => handlers.set(name, handler),
      removeHandler: (name) => handlers.delete(name),
      addTiledImage: (options) => pending.push(options),
    };
    tools = new InspectionTools(wrapper, osd, { ruler: true, curtain: true, resolveUrl: (url) => `/proxy/${url}` });
  });

  it('converts manifest canvas units to source-image units and remembers a manual scale', () => {
    const first = canvas('first', { canvasWidth: 200, canvasHeight: 200, millimetersPerPixel: 0.1 });
    const second = canvas('second');
    const manifest = { canvases: [first, second] };
    tools.setCanvas(manifest, 0);
    handlers.get('open')();
    expect(tools.millimetersPerPixel).toBe(0.2);
    tools.applyScale(0.5);
    tools.setCanvas(manifest, 1);
    handlers.get('open')();
    expect(tools.millimetersPerPixel).toBeNull();
    tools.setCanvas(manifest, 0);
    handlers.get('open')();
    expect(tools.millimetersPerPixel).toBe(0.5);
    tools.resetManifest();
    tools.setCanvas(manifest, 0);
    handlers.get('open')();
    expect(tools.millimetersPerPixel).toBe(0.2);
    tools.destroy();
    expect(handlers.size).toBe(0);
  });

  it('activates the owning curtain layer for a layer annotation', () => {
    const canvas = {
      kind: 'canvas', image: { staticUrl: 'base.jpg' }, layers: [
        { id: 'xray-service', label: 'X-ray', image: { infoJsonUrl: 'xray-service/info.json' },
          annotations: [{ id: 'skulls', layerId: 'xray-service', text: 'A group of skulls.' }] },
      ],
      canvasWidth: 100, canvasHeight: 100,
    };
    tools.canvas = canvas;
    tools.host.hidden = false;
    tools.layers = [{
      item: { setOpacity: vi.fn() },
      label: 'X-ray',
      visible: false,
      image: { id: 'xray-service', serviceUrl: 'xray-service' },
      annotations: [{ id: 'skulls', layerId: 'xray-service' }],
    }];
    tools.renderLayers();
    const annotation = { id: 'skulls', layerId: 'xray-service' };
    expect(tools.showLayerForAnnotation(annotation)).toBe(true);
    expect(tools.layers[0].visible).toBe(true);
    expect(tools.layers[0].item.setOpacity).toHaveBeenCalledWith(1);
    expect(tools.showBaseLayer()).toBe(true);
    expect(tools.layers[0].visible).toBe(false);
    expect(tools.layers[0].item.setOpacity).toHaveBeenCalledWith(0);
  });

  it('translates curtain controls when the viewer locale changes', () => {
    tools.setTranslator(createTranslator('fr'));
    expect(wrapper.querySelector('[data-inspect="curtain"]').textContent).toContain('Rideau');
    expect(wrapper.querySelector('[data-inspect="orientation"]').textContent).toContain('Vertical');
    expect(wrapper.querySelector('[data-inspect-panel="curtain"]').textContent).toContain('Comparer les couches d’image');
  });

  it('rejects mismatched geometry and continues loading subsequent layers', () => {
    const first = canvas('first', { layers: [
      { ...image('bad.jpg'), label: 'Wrong size' },
      { ...image('good.jpg'), label: 'Good' },
    ] });
    tools.setCanvas({ canvases: [first] }, 0);
    handlers.get('open')();
    expect(pending[0].tileSource).toEqual({ type: 'image', url: '/proxy/bad.jpg' });
    const bad = tiledImage(80, 100);
    items.push(bad);
    pending[0].success({ item: bad });
    expect(osd.world.removeItem).toHaveBeenCalledWith(bad);
    const good = tiledImage();
    items.push(good);
    pending[1].success({ item: good });
    expect(wrapper.textContent).toContain('Cannot compare Wrong size');
    expect(wrapper.textContent).toContain('Good');
    const slider = wrapper.querySelector('[data-layer-clip="0"]');
    slider.value = '25';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    expect(good.setClip).toHaveBeenCalledWith(expect.objectContaining({ width: 25, height: 100 }));
    tools.destroy();
  });

  it('reports the currently visible image layers', () => {
    const onVisibleLayersChange = vi.fn();
    tools.onVisibleLayersChange = onVisibleLayersChange;
    const layer = {
      ...image('xray.jpg'), id: 'xray-service', label: 'X-ray',
      annotations: [{ text: 'A group of skulls.', xywh: [10, 20, 30, 40] }],
    };
    tools.setCanvas({ canvases: [canvas('first', { layers: [layer] })] }, 0);
    handlers.get('open')();
    const extra = tiledImage();
    items.push(extra);
    pending[0].success({ item: extra });
    const marker = wrapper.querySelector('.iiif-inspection-layer-annotations');
    expect(marker).not.toBeNull();
    expect(marker.getAttribute('aria-label')).toContain('1 annotations');
    wrapper.querySelector('[data-layer-visibility="0"]').click();
    expect(onVisibleLayersChange).toHaveBeenLastCalledWith([layer]);
    wrapper.querySelector('[data-layer-visibility="0"]').click();
    expect(onVisibleLayersChange).toHaveBeenLastCalledWith([]);
    tools.destroy();
  });

  it('removes a layer that finishes loading after changing canvas or destroying the tools', () => {
    const manifest = { canvases: [canvas('first', { layers: [{ ...image('extra.jpg'), label: 'Extra' }] }), canvas('second')] };
    tools.setCanvas(manifest, 0);
    handlers.get('open')();
    tools.setCanvas(manifest, 1);
    const stale = tiledImage();
    items.push(stale);
    pending[0].success({ item: stale });
    expect(osd.world.removeItem).toHaveBeenCalledWith(stale);
    expect(tools.layers).toHaveLength(0);

    tools.setCanvas(manifest, 0);
    handlers.get('open')();
    tools.destroy();
    const afterDestroy = tiledImage();
    items.push(afterDestroy);
    pending[1].success({ item: afterDestroy });
    expect(osd.world.removeItem).toHaveBeenCalledWith(afterDestroy);
  });

  it('does not use a manifest scale for a non-proportional image', () => {
    const first = canvas('first', { canvasWidth: 200, canvasHeight: 100, millimetersPerPixel: 0.1 });
    tools.setCanvas({ canvases: [first] }, 0);
    handlers.get('open')();
    expect(tools.millimetersPerPixel).toBeNull();
    expect(wrapper.textContent).toContain('No physical scale');
    tools.destroy();
  });

  it('reports load failures and still loads later comparison layers', () => {
    const first = canvas('first', { layers: [
      { ...image('missing.jpg'), label: 'Missing' },
      { ...image('good.jpg'), label: 'Good' },
    ] });
    tools.setCanvas({ canvases: [first] }, 0);
    handlers.get('open')();
    pending[0].error();
    const good = tiledImage();
    items.push(good);
    pending[1].success({ item: good });
    expect(wrapper.textContent).toContain('Could not load comparison image: Missing');
    expect(wrapper.textContent).toContain('Good');
    handlers.get('open-failed')();
    expect(wrapper.textContent).toContain('Could not load the current image.');
    tools.destroy();
  });

  it('rejects invalid scales and keeps the previous calibration', () => {
    const first = canvas('first');
    tools.setCanvas({ canvases: [first] }, 0);
    handlers.get('open')();
    tools.applyScale(0.5);
    tools.applyScale(0);
    expect(tools.millimetersPerPixel).toBe(0.5);
    expect(wrapper.textContent).toContain('Enter a positive finite scale.');
    tools.destroy();
  });

  it('scales reference objects with the calibrated image and hides them without a scale', () => {
    Object.defineProperties(tools.host, {
      clientWidth: { value: 500 }, clientHeight: { value: 400 },
    });
    const first = canvas('first', { millimetersPerPixel: 1 });
    const second = canvas('second');
    const manifest = { canvases: [first, second] };
    tools.setCanvas(manifest, 0);
    handlers.get('open')();
    wrapper.querySelector('[data-inspect="ruler"]').click();
    const toggle = wrapper.querySelector('[data-inspect="reference-toggle"]');
    const reference = wrapper.querySelector('[data-inspect="reference-display"]');
    const shape = wrapper.querySelector('[data-inspect="reference-shape"]');
    expect(reference.hidden).toBe(true);
    toggle.click();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(reference.hidden).toBe(false);
    expect(Number(shape.getAttribute('width'))).toBeCloseTo(101);
    expect(Number(shape.getAttribute('height'))).toBeCloseTo(29);
    tools.applyScale(2);
    expect(Number(shape.getAttribute('width'))).toBeCloseTo(50.5);
    wrapper.querySelector('[data-reference-object="a4"]').click();
    expect(wrapper.querySelector('[data-reference-object="a4"]').getAttribute('aria-pressed')).toBe('true');
    expect(wrapper.querySelector('[data-reference-object="battery"]').getAttribute('aria-pressed')).toBe('false');
    expect(shape.hasAttribute('hidden')).toBe(true);
    expect(reference.textContent).toContain('Zoom out');
    toggle.click();
    expect(reference.hidden).toBe(true);
    toggle.click();
    expect(reference.textContent).toContain('A4 sheet');
    tools.applyScale(100);
    expect(reference.textContent).toContain('Zoom in');
    tools.setCanvas(manifest, 1);
    handlers.get('open')();
    expect(wrapper.querySelector('[data-inspect="scale-overlay"]').hidden).toBe(true);
    tools.destroy();
  });

  it('updates comparison and layer labels when the language changes', () => {
    const first = canvas('first', { layers: [{
      ...image('extra.jpg'), label: 'Visible', rawLabel: { en: ['Visible'], fr: ['Visible en français'] },
    }] });
    const second = canvas('second', { label: 'Page two' });
    tools.setCanvas({ canvases: [first, second] }, 0);
    handlers.get('open')();
    const extra = tiledImage();
    items.push(extra);
    pending[0].success({ item: extra });
    second.label = 'Page deux';
    tools.setLanguage('fr');
    expect(wrapper.querySelector('[data-inspect="layers"]').textContent).toContain('Visible en français');
    expect(wrapper.querySelector('[data-inspect="compare"] option[value="1"]').textContent).toBe('Page deux');
    tools.destroy();
  });
});
