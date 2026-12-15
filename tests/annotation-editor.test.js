// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  IIIFViewer,
  createW3CAnnotation,
  parseW3CAnnotation,
  createW3CAnnotationPage,
  IIIF_VIEWER_ANNOTATION_CREATE_EVENT,
  IIIF_VIEWER_ANNOTATION_UPDATE_EVENT,
  IIIF_VIEWER_ANNOTATION_DELETE_EVENT,
} from '../src/index.js';
import { configureAnnotate } from '../src/annotation-editor.js';

vi.mock('openseadragon', () => {
  class Point {
    constructor(x, y) { this.x = x; this.y = y; }
  }
  const fakeItem = {
    getContentSize: () => ({ x: 1000, y: 800 }),
    viewportToImageCoordinates: (pt) => pt,
    imageToViewerElementCoordinates: (pt) => pt,
  };
  class MockOSD {
    constructor() {
      this.handlers = new Map();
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
        pointFromPixel: (pt) => pt,
        imageToViewportRectangle: (r) => r,
        viewportToImageRectangle: (r) => r,
        getContainerSize: () => ({ x: 1000, y: 800 }),
        resize: vi.fn(),
        applyConstraints: vi.fn(),
      };
      this.world = { getItemCount: () => 1, getItemAt: () => fakeItem };
      this.drawer = { canvas: document.createElement('canvas') };
      this.canvas = document.createElement('div');
    }
    addHandler(name, fn) {
      const list = this.handlers.get(name) || [];
      list.push(fn);
      this.handlers.set(name, list);
    }
    removeHandler(name, fn) {
      const list = this.handlers.get(name) || [];
      this.handlers.set(name, list.filter((item) => item !== fn));
    }
    open() {
      for (const fn of this.handlers.get('open') || []) fn();
    }
    close() {}
    destroy() {}
    clearOverlays() {}
    addOverlay() {}
  }
  const factory = vi.fn(() => new MockOSD());
  factory.Point = Point;
  return { default: factory };
});

describe('W3C Web Annotation helpers', () => {
  it('creates and parses rectangle, polygon, and point W3C annotations', () => {
    const rect = createW3CAnnotation({
      canvasId: 'https://example.org/canvas/1',
      shape: { type: 'rectangle', x: 10, y: 20, width: 300, height: 150 },
      text: 'Cartouche',
      tags: ['hieroglyph', 'royal'],
    });
    expect(rect['@context']).toBe('http://www.w3.org/ns/anno.jsonld');
    expect(rect.type).toBe('Annotation');
    expect(rect.target.selector).toEqual({
      type: 'FragmentSelector',
      conformsTo: 'http://www.w3.org/TR/media-frags/',
      value: 'xywh=pixel:10,20,300,150',
    });
    const parsedRect = parseW3CAnnotation(rect);
    expect(parsedRect.shape).toEqual({ type: 'rectangle', x: 10, y: 20, width: 300, height: 150 });
    expect(parsedRect.text).toBe('Cartouche');
    expect(parsedRect.tags).toEqual(['hieroglyph', 'royal']);

    const poly = createW3CAnnotation({
      canvasId: 'https://example.org/canvas/1',
      shape: { type: 'polygon', points: [{ x: 10, y: 10 }, { x: 200, y: 15 }, { x: 120, y: 180 }] },
      text: 'Broken edge',
    });
    expect(poly.target.selector).toEqual({
      type: 'SvgSelector',
      value: '<svg><polygon points="10,10 200,15 120,180"></polygon></svg>',
    });
    expect(parseW3CAnnotation(poly).shape).toEqual({
      type: 'polygon',
      points: [{ x: 10, y: 10 }, { x: 200, y: 15 }, { x: 120, y: 180 }],
    });

    const point = createW3CAnnotation({
      canvasId: 'https://example.org/canvas/1',
      shape: { type: 'point', x: 420, y: 310 },
      text: 'Damage mark',
    });
    expect(point.target.selector).toEqual({ type: 'PointSelector', x: 420, y: 310 });
    expect(parseW3CAnnotation(point).shape).toEqual({ type: 'point', x: 420, y: 310 });

    const page = createW3CAnnotationPage([rect, poly, point], { id: 'https://example.org/page/1' });
    expect(page.type).toBe('AnnotationPage');
    expect(page.items).toHaveLength(3);
  });

  it('parses Annotorious-style SvgSelector rect and circle shapes', () => {
    const svgRect = parseW3CAnnotation({
      type: 'Annotation',
      body: [{ type: 'TextualBody', value: 'Seal' }],
      target: {
        source: 'https://example.org/canvas/1',
        selector: { type: 'SvgSelector', value: '<svg><rect x="5" y="15" width="80" height="40" /></svg>' },
      },
    });
    expect(svgRect.shape).toEqual({ type: 'rectangle', x: 5, y: 15, width: 80, height: 40 });

    const svgCircle = parseW3CAnnotation({
      type: 'Annotation',
      body: 'Pin',
      target: {
        source: 'https://example.org/canvas/1',
        selector: { type: 'SvgSelector', value: '<svg><circle cx="55" cy="65" r="2" /></svg>' },
      },
    });
    expect(svgCircle.shape).toEqual({ type: 'point', x: 55, y: 65 });
  });

  it('validates configureAnnotate options', () => {
    expect(configureAnnotate(false)).toBeNull();
    expect(configureAnnotate(true).tools).toEqual(['rectangle', 'polygon', 'point']);
    expect(() => configureAnnotate({ tools: ['circle'] })).toThrow(TypeError);
    expect(() => configureAnnotate({ tools: [] })).toThrow(TypeError);
  });
});

describe('IIIFViewer annotation authoring integration', () => {
  let host;
  const manifest = {
    '@context': 'http://iiif.io/api/presentation/3/context.json',
    id: 'https://example.org/manifest.json',
    type: 'Manifest',
    label: { en: ['Annotatable Manuscript'] },
    items: [
      {
        id: 'https://example.org/canvas/1',
        type: 'Canvas',
        width: 1000,
        height: 800,
        items: [{ items: [{ motivation: 'painting', body: { id: 'https://example.org/1.jpg', type: 'Image' } }] }],
      },
    ],
  };

  beforeEach(() => {
    document.body.innerHTML = '';
    host = document.createElement('div');
    document.body.appendChild(host);
  });

  it('draws point, rectangle, and polygon annotations interactively and emits W3C events', () => {
    const onCreate = vi.fn();
    const onUpdate = vi.fn();
    const onDelete = vi.fn();
    const domCreated = [];
    const domUpdated = [];
    const domDeleted = [];
    host.addEventListener(IIIF_VIEWER_ANNOTATION_CREATE_EVENT, (e) => domCreated.push(e.detail));
    host.addEventListener(IIIF_VIEWER_ANNOTATION_UPDATE_EVENT, (e) => domUpdated.push(e.detail));
    host.addEventListener(IIIF_VIEWER_ANNOTATION_DELETE_EVENT, (e) => domDeleted.push(e.detail));

    const viewer = new IIIFViewer(host, {
      manifest,
      annotate: { onCreate, onUpdate, onDelete },
    });

    const svg = viewer.wrapper.querySelector('[data-el="annotation-drawing"]');
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 800 });

    // 1. Point annotation
    viewer.setAnnotationTool('point');
    svg.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: 250, clientY: 180, bubbles: true }));
    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(domCreated[0].target.selector).toEqual({ type: 'PointSelector', x: 250, y: 180 });

    // Edit comment and tags on the selected point annotation
    const panel = viewer.wrapper.querySelector('[data-el="annotation-panel"]');
    panel.querySelector('[data-annotate-text]').value = 'Ink smudge';
    panel.querySelector('[data-annotate-tags]').value = 'ink, conservation';
    panel.querySelector('[data-annotate-form]').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(domUpdated[0].body).toEqual([
      { type: 'TextualBody', value: 'Ink smudge', format: 'text/plain', purpose: 'commenting' },
      { type: 'TextualBody', value: 'ink', purpose: 'tagging' },
      { type: 'TextualBody', value: 'conservation', purpose: 'tagging' },
    ]);

    // 2. Rectangle annotation
    viewer.setAnnotationTool('rectangle');
    svg.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: 100, clientY: 120, bubbles: true }));
    svg.dispatchEvent(new MouseEvent('pointermove', { button: 0, clientX: 350, clientY: 280, bubbles: true }));
    svg.dispatchEvent(new MouseEvent('pointerup', { button: 0, clientX: 350, clientY: 280, bubbles: true }));
    expect(onCreate).toHaveBeenCalledTimes(2);
    expect(domCreated[1].target.selector).toEqual({
      type: 'FragmentSelector',
      conformsTo: 'http://www.w3.org/TR/media-frags/',
      value: 'xywh=pixel:100,120,250,160',
    });

    // 3. Polygon annotation
    viewer.setAnnotationTool('polygon');
    svg.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: 400, clientY: 100, bubbles: true }));
    svg.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: 550, clientY: 120, bubbles: true }));
    svg.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientX: 480, clientY: 300, bubbles: true }));
    panel.querySelector('[data-annotate-action="finish-polygon"]').click();
    expect(onCreate).toHaveBeenCalledTimes(3);
    expect(domCreated[2].target.selector).toEqual({
      type: 'SvgSelector',
      value: '<svg><polygon points="400,100 550,120 480,300"></polygon></svg>',
    });

    // Verify AnnotationPage export & rendered SVG shapes
    const page = viewer.getAnnotationPage();
    expect(page.type).toBe('AnnotationPage');
    expect(page.items).toHaveLength(3);
    expect(svg.querySelectorAll('[data-annotation-id]')).toHaveLength(3);

    // Delete via programmatic API
    const deleted = viewer.deleteAnnotation(page.items[0].id);
    expect(deleted).toBe(true);
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(domDeleted).toHaveLength(1);
    expect(viewer.getAnnotations()).toHaveLength(2);

    viewer.clearAnnotations();
    expect(viewer.getAnnotations()).toHaveLength(0);
    viewer.destroy();
  });

  it('supports programmatic addAnnotation and updateAnnotation', () => {
    const viewer = new IIIFViewer(host, { manifest, annotate: true });
    const added = viewer.addAnnotation(createW3CAnnotation({
      id: 'https://example.org/anno/1',
      canvasId: 'https://example.org/canvas/1',
      shape: { type: 'rectangle', x: 50, y: 50, width: 100, height: 80 },
      text: 'Initial',
    }));
    expect(added.id).toBe('https://example.org/anno/1');
    const updated = viewer.updateAnnotation('https://example.org/anno/1', { text: 'Updated', tags: ['checked'] });
    expect(updated.body[0].value).toBe('Updated');
    expect(updated.body[1]).toEqual({ type: 'TextualBody', value: 'checked', purpose: 'tagging' });
    viewer.destroy();
  });
});
