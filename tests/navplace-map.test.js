// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ map: null, worker: vi.fn() }));
vi.mock('maplibre-gl', () => {
  class Map {
    constructor(options) {
      this.options = options;
      this.events = {};
      this.sources = {};
      this.layers = [];
      this.flyTo = vi.fn();
      this.panBy = vi.fn();
      this.fitBounds = vi.fn();
      this.resize = vi.fn();
      this.remove = vi.fn();
      mocks.map = this;
    }
    addControl() {}
    on(event, layer, handler) {
      this.events[typeof layer === 'string' ? `${event}:${layer}` : event] = handler || layer;
    }
    getSource(id) { return this.sources[id]; }
    addSource(id, source) { this.sources[id] = { ...source, setData: vi.fn() }; }
    addLayer(layer) { this.layers.push(layer); }
    getLayer(id) { return this.layers.find((layer) => layer.id === id); }
    removeLayer(id) { this.layers = this.layers.filter((layer) => layer.id !== id); }
    removeSource(id) { delete this.sources[id]; }
    setLayoutProperty = vi.fn();
    setPaintProperty = vi.fn();
    isStyleLoaded() { return true; }
    getCanvas() { return document.createElement('canvas'); }
  }
  class Popup {
    constructor() { this.element = document.createElement('div'); }
    setLngLat(value) { this.location = value; return this; }
    setHTML(html) { this.element.innerHTML = html; return this; }
    addTo() { return this; }
    getElement() { return this.element; }
    remove() {}
  }
  class LngLatBounds {
    constructor() { this.points = []; }
    extend(point) { this.points.push(point); return this; }
  }
  return { Map, Popup, LngLatBounds, NavigationControl: class {}, setWorkerUrl: mocks.worker };
});

import { NavPlaceMap } from '../src/navplace-map.js';

const feature = {
  type: 'Feature', geometry: { type: 'Point', coordinates: [12.4, 41.9] },
  properties: { _title: 'Rome', _canvasIndex: 2 },
};

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});
afterEach(() => vi.unstubAllGlobals());

describe('navPlace map', () => {
  it('creates point layers, fits the location and navigates from the popup', () => {
    const selectCanvas = vi.fn();
    const selectFeature = vi.fn();
    const map = new NavPlaceMap(document.createElement('div'), {
      featureCollection: { type: 'FeatureCollection', features: [feature] },
      onSelectCanvas: selectCanvas, onSelectFeature: selectFeature,
    });
    expect(mocks.worker).toHaveBeenCalledWith(expect.any(String));
    expect(mocks.map.options.style).toBe('https://tiles.openfreemap.org/styles/liberty');
    mocks.map.events.load();
    expect(mocks.map.layers.map((layer) => layer.id)).toContain('navplace-points');
    map.panBy(1, -1);
    expect(mocks.map.panBy).toHaveBeenCalledWith([100, -100], { duration: 0 });
    expect(mocks.map.flyTo).toHaveBeenCalledWith(expect.objectContaining({ center: [12.4, 41.9] }));
    mocks.map.events['click:navplace-points']({ features: [feature], lngLat: [12.4, 41.9] });
    expect(selectFeature).toHaveBeenCalledWith(feature, { canvasIndex: 2 });
    map.popup.getElement().querySelector('button').click();
    expect(selectCanvas).toHaveBeenCalledWith(2);
    map.destroy();
    expect(mocks.map.remove).toHaveBeenCalled();
  });

  it('uses custom styles and updates an existing GeoJSON source', () => {
    const map = new NavPlaceMap(document.createElement('div'), {
      mapStyle: '/custom.json', featureCollection: { type: 'FeatureCollection', features: [feature] },
    });

    mocks.map.events.load();
    const next = { type: 'FeatureCollection', features: [feature, feature] };
    map.setData(next);
    expect(mocks.map.options.style).toBe('/custom.json');
    expect(mocks.map.getSource('navplace').setData).toHaveBeenCalledWith(next);
    map.destroy();
  });

  it('adds a compact raster at full opacity and removes it', () => {
    const raster = { url: '/overlay.png', coordinates: [[0, 1], [1, 1], [1, 0], [0, 0]], opacity: 0.6, attribution: 'Provider <test>' };
    const map = new NavPlaceMap(document.createElement('div'), {
      featureCollection: { type: 'FeatureCollection', features: [] }, raster,
    });

    mocks.map.events.load();
    expect(mocks.map.getSource('iiif-raster')).toMatchObject({ type: 'image', url: raster.url, coordinates: raster.coordinates });
    expect(mocks.map.fitBounds).toHaveBeenCalledOnce();
    expect(mocks.map.getLayer('iiif-raster')).toMatchObject({ layout: { visibility: 'visible' }, paint: { 'raster-opacity': 1 } });
    const input = map.container.querySelector('[data-map-raster]');
    input.checked = true;
    input.dispatchEvent(new Event('change'));
    expect(mocks.map.setLayoutProperty).toHaveBeenCalledWith('iiif-raster', 'visibility', 'visible');
    expect(map.rasterAttribution.textContent).toBe('Provider <test>');
    expect(map.rasterAttribution.hidden).toBe(false);
    expect(map.rasterAttribution.querySelector('test')).toBeNull();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.map.events.error({ sourceId: 'iiif-raster', error: new Error('CORS') });
    expect(map.container.querySelector('[role="alert"]').textContent).toContain('CORS');
    expect(log).toHaveBeenCalled();
    log.mockRestore();
    map.setRaster(null);
    expect(map.rasterAttribution.hidden).toBe(true);
    expect(mocks.map.getSource('iiif-raster')).toBeUndefined();
    expect(map.container.querySelector('[data-map-raster-control]').hidden).toBe(true);
    map.destroy();
  });

  it('updates opacity before and after the image loads and retains it across fullscreen', () => {
    const raster = { url: '/overlay.png', coordinates: [[0, 1], [1, 1], [1, 0], [0, 0]], opacity: 0.705 };
    const map = new NavPlaceMap(document.createElement('div'), { featureCollection: { type: 'FeatureCollection', features: [] }, raster });
    const checkbox = map.container.querySelector('[data-map-raster]');
    const slider = map.container.querySelector('[data-map-opacity]');
    const control = map.container.querySelector('[data-map-opacity-control]');
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change'));
    expect(control.hidden).toBe(true);
    map.enterPseudoFullscreen();
    expect(control.hidden).toBe(false);
    expect(slider.value).toBe('1');
    expect(slider.getAttribute('aria-valuetext')).toBe('100%');
    slider.value = '0.25';
    slider.dispatchEvent(new Event('input'));
    expect(mocks.map.setPaintProperty).not.toHaveBeenCalled();
    mocks.map.events.load();
    expect(mocks.map.getLayer('iiif-raster').paint['raster-opacity']).toBe(0.25);
    slider.value = '0';
    slider.dispatchEvent(new Event('input'));
    expect(mocks.map.setPaintProperty).toHaveBeenLastCalledWith('iiif-raster', 'raster-opacity', 0);
    expect(slider.getAttribute('aria-valuetext')).toBe('0%');
    map.exitPseudoFullscreen();
    expect(control.hidden).toBe(true);
    expect(map.rasterOpacity).toBe(1);
    expect(map.rasterVisible).toBe(true);
    map.enterPseudoFullscreen();
    expect(slider.value).toBe('1');
    checkbox.checked = false;
    checkbox.dispatchEvent(new Event('change'));
    expect(control.hidden).toBe(true);
    map.setRaster({ ...raster, url: '/other.png', opacity: 1 });
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change'));
    expect(slider.value).toBe('1');
    expect(mocks.map.getLayer('iiif-raster').paint['raster-opacity']).toBe(1);
    map.destroy();
  });

  it('always shows compact overlays at full opacity and hides their controls', () => {
    const raster = { url: '/overlay.png', coordinates: [[0, 1], [1, 1], [1, 0], [0, 0]], opacity: 0.2 };
    const map = new NavPlaceMap(document.createElement('div'), {
      featureCollection: { type: 'FeatureCollection', features: [] },
      raster,
      baseMaps: [{ label: 'One', style: {} }, { label: 'Two', style: {} }],
    });
    expect(map.rasterVisible).toBe(true);
    expect(map.rasterOpacity).toBe(1);
    expect(map.container.querySelector('[data-map-raster-control]').hidden).toBe(true);
    expect(map.container.querySelector('[data-map-opacity-control]').hidden).toBe(true);
    expect(map.container.querySelector('[data-map-base-control]').hidden).toBe(true);
    map.enterPseudoFullscreen();
    expect(map.container.querySelector('[data-map-raster-control]').hidden).toBe(false);
    expect(map.container.querySelector('[data-map-opacity-control]').hidden).toBe(false);
    expect(map.container.querySelector('[data-map-base-control]').hidden).toBe(false);
    map.destroy();
  });

  it('shows overlay controls on a full-size map without requiring fullscreen', () => {
    const map = new NavPlaceMap(document.createElement('div'), {
      featureCollection: { type: 'FeatureCollection', features: [] },
      georeferences: [{}],
      fullSize: true,
      baseMaps: [{ label: 'One', style: {} }, { label: 'Two', style: {} }],
    });
    expect(map.container.querySelector('[data-map-raster-control]').hidden).toBe(false);
    expect(map.container.querySelector('[data-map-opacity-control]').hidden).toBe(true);
    expect(map.container.querySelector('[data-map-base-control]').hidden).toBe(false);
    map.destroy();
  });

  it('expands the map when native fullscreen is unavailable and restores it on Escape', () => {
    const map = new NavPlaceMap(document.createElement('div'), { featureCollection: { type: 'FeatureCollection', features: [feature] } });
    const button = map.container.querySelector('[data-map-fullscreen]');
    expect(button.classList.contains('maplibregl-ctrl-fullscreen')).toBe(true);
    expect(button.getAttribute('aria-label')).toBe('Fullscreen map');
    button.click();
    expect(map.host.classList.contains('iiif-map-expanded')).toBe(true);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.classList.contains('maplibregl-ctrl-shrink')).toBe(true);
    expect(button.getAttribute('aria-label')).toBe('Exit fullscreen map');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(map.host.classList.contains('iiif-map-expanded')).toBe(false);
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.classList.contains('maplibregl-ctrl-fullscreen')).toBe(true);
    map.destroy();
  });

  it('reports a rejected native fullscreen request and expands the map instead', async () => {
    const map = new NavPlaceMap(document.createElement('div'), { featureCollection: { type: 'FeatureCollection', features: [feature] } });
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
    map.host.requestFullscreen = vi.fn().mockRejectedValue(new Error('Permission denied'));
    try {
      await map.toggleFullscreen();
      expect(map.host.classList.contains('iiif-map-expanded')).toBe(true);
      expect(map.container.querySelector('[role="alert"]').textContent).toContain('Permission denied');
    } finally {
      delete document.fullscreenEnabled;
      map.destroy();
    }
  });

  it('resolves serialized map features to their original geographic annotation', () => {
    const original = { ...feature, properties: { _title: 'Region', _scope: 'annotation', _geoKey: 'annotation-0',
      _canvasIndex: 2, _focusRegion: [1, 2, 3, 4] } };
    const selected = vi.fn();
    const map = new NavPlaceMap(document.createElement('div'), {
      featureCollection: { type: 'FeatureCollection', features: [original] }, onSelectFeature: selected,
    });
    mocks.map.events.load();
    mocks.map.events['click:navplace-points']({ features: [{ ...original, properties: {
      ...original.properties, _focusRegion: '[1,2,3,4]', _canvasIndex: '2',
    } }], lngLat: [12.4, 41.9] });
    expect(selected).toHaveBeenCalledWith(original, { canvasIndex: 2 });
    map.destroy();
  });

  it('keeps map styles inside its container and removes them on destroy', () => {
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    const container = document.createElement('div');
    root.append(container);
    const headStyles = document.head.querySelectorAll('style').length;
    const map = new NavPlaceMap(container);
    expect(container.querySelector('style')).not.toBeNull();
    expect(document.head.querySelectorAll('style')).toHaveLength(headStyles);
    map.destroy();
    expect(container.childNodes).toHaveLength(0);
  });
});
