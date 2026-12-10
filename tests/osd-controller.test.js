// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ instance: null }));
vi.mock('openseadragon', () => {
  function OpenSeadragon(options) {
    mocks.options = options;
    const handlers = new Map();
    mocks.instance = {
      canvas: document.createElement('canvas'),
      open: vi.fn(),
      forceRedraw: vi.fn(),
      addHandler: vi.fn((event, handler) => {
        if (!handlers.has(event)) handlers.set(event, new Set());
        handlers.get(event).add(handler);
      }),
      addOnceHandler: vi.fn((event, handler) => {
        const once = () => {
          handlers.get(event)?.delete(once);
          handler();
        };
        if (!handlers.has(event)) handlers.set(event, new Set());
        handlers.get(event).add(once);
      }),
      removeHandler: vi.fn((event, handler) => handlers.get(event)?.delete(handler)),
      raiseEvent: (event) => [...(handlers.get(event) || [])].forEach((handler) => handler()),
      addOverlay: vi.fn(), removeOverlay: vi.fn(), destroy: vi.fn(),
      world: { getItemAt: () => ({ getContentSize: () => ({ x: 2000, y: 500 }),
        imageToViewportRectangle: (x, y, width, height) => ({ x, y, width, height }) }) },
      viewport: { fitBounds: vi.fn(), zoomBy: vi.fn(), goHome: vi.fn(), setFlip: vi.fn(), setRotation: vi.fn(),
        resize: vi.fn(),
        getBounds: () => ({ width: 10, height: 5 }), panBy: vi.fn(), applyConstraints: vi.fn() },
    };
    return mocks.instance;
  }
  OpenSeadragon.Rect = class {
    constructor(x, y, width, height) { Object.assign(this, { x, y, width, height }); }
  };
  OpenSeadragon.Point = class {
    constructor(x, y) { Object.assign(this, { x, y }); }
  };
  return { default: OpenSeadragon };
});

import { OsdController } from '../src/osd-controller.js';

describe('OpenSeadragon controller', () => {
  let controller;
  beforeEach(() => { controller = new OsdController(document.createElement('div')); });

  it('fits the complete image within the initial viewer bounds', () => {
    expect(mocks.options).toMatchObject({
      homeFillsViewer: false,
      visibilityRatio: 1,
    });
  });

  it('creates selectable overlays and removes them on destroy', async () => {
    const annotation = { text: '<b>Detail</b>', xywh: [10, 20, 30, 40] };
    controller.open('image/info.json', [annotation]);
    expect(mocks.instance.open).toHaveBeenCalledWith('image/info.json');
    mocks.instance.raiseEvent('open');
    await new Promise((resolve) => requestAnimationFrame(() =>
      requestAnimationFrame(resolve)));
    expect(mocks.instance.viewport.zoomBy).toHaveBeenCalledWith(0.9, true);
    const overlay = controller.overlays[0].element;
    expect(overlay.title).toBe('Detail');
    controller.focusAnnotation(annotation);
    expect(overlay.classList.contains('is-active')).toBe(true);
    expect(mocks.instance.viewport.fitBounds).toHaveBeenCalled();
    controller.setAnnotationsVisible(false);
    expect(overlay.classList.contains('hidden')).toBe(true);
    expect(overlay.style.visibility).toBe('hidden');
    controller.setAnnotationsVisible(true);
    expect(overlay.style.visibility).toBe('');
    controller.destroy();
    expect(mocks.instance.removeOverlay).toHaveBeenCalledWith(overlay);
    expect(mocks.instance.destroy).toHaveBeenCalled();
  });

  it('stitches continuous canvases along the manifest viewing direction', () => {
    const base = { setPosition: vi.fn(), setWidth: vi.fn() };
    const items = [base];
    mocks.instance.world = {
      getItemAt: (index) => items[index],
      getIndexOfItem: (item) => items.indexOf(item),
      removeItem: vi.fn(),
      getHomeBounds: () => ({ x: -2, y: 0, width: 4, height: 1 }),
    };
    mocks.instance.addTiledImage = vi.fn((options) => {
      const item = { setPosition: vi.fn(), setWidth: vi.fn() };
      items.push(item);
      options.success({ item });
    });
    controller.openContinuous([
      { source: 'one/info.json', canvasWidth: 1000, canvasHeight: 500 },
      { source: 'two/info.json', canvasWidth: 500, canvasHeight: 500 },
    ], { viewingDirection: 'right-to-left' });
    mocks.instance.raiseEvent('open');
    expect(base.setPosition).toHaveBeenCalledWith(expect.objectContaining({ x: -1, y: 0 }), true);
    expect(base.setWidth).toHaveBeenCalledWith(1, true);
    expect(items[1].setPosition).toHaveBeenCalledWith(expect.objectContaining({ x: -1.5, y: 0 }), true);
    expect(items[1].setWidth).toHaveBeenCalledWith(0.5, true);
    expect(mocks.instance.viewport.fitBounds).toHaveBeenCalled();
  });

  it('renders visible painted text as a safely styled SVG overlay', () => {
    controller.open('image/info.json', [{
      type: 'text',
      painted: true,
      value: '<p style="font-size:500px;background-color:rgba(0,0,0,.5)">Caption<script>bad()</script></p>',
      xywh: [10, 20, 300, 100],
      language: 'en',
    }]);
    mocks.instance.raiseEvent('open');
    const svg = controller.overlays[0].element;
    expect(svg.localName).toBe('svg');
    expect(svg.classList.contains('iiif-painted-text')).toBe(true);
    expect(svg.textContent).toContain('Caption');
    expect(svg.querySelector('script')).toBeNull();
    expect(svg.querySelector('p').getAttribute('style')).toContain('font-size:500px');
    expect(svg.getAttribute('viewBox')).toBe('0 0 300 100');
    controller.setAnnotationsVisible(false);
    expect(svg.classList.contains('hidden')).toBe(false);
    expect(svg.style.visibility).toBe('');
    controller.renderAnnotationOverlays([{ text: 'Later annotation', xywh: [1, 2, 3, 4] }]);
    expect(controller.overlays[0].element.classList.contains('iiif-painted-text')).toBe(true);
  });

  it('scales canvas-coordinate overlays to a differently sized image service', () => {
    controller.open('image/info.json', [{
      type: 'text', painted: true, value: '<p>Caption</p>',
      xywh: [500, 1000, 2000, 500],
      canvasSize: { width: 10000, height: 5000 },
    }]);
    mocks.instance.raiseEvent('open');
    const overlay = controller.overlays[0];
    expect(overlay.rect).toEqual({ x: 100, y: 100, width: 400, height: 50 });
  });

  it('does not render a pending canvas annotation after opening an unannotated canvas', () => {
    controller.open('a/info.json', [{ text: 'Canvas A', xywh: [1, 2, 3, 4] }]);
    controller.open('b/info.json');
    mocks.instance.raiseEvent('open');
    expect(mocks.instance.addOverlay).not.toHaveBeenCalled();
    expect(controller.overlays).toHaveLength(0);
  });

  it('retains the latest annotations until an image opens, including when none were embedded', () => {
    const embedded = { text: 'Embedded', xywh: [1, 2, 3, 4] };
    const external = { text: 'External', xywh: [5, 6, 7, 8] };
    controller.open('a/info.json', [embedded]);
    controller.renderAnnotationOverlays([embedded, external]);
    expect(mocks.instance.addOverlay).not.toHaveBeenCalled();
    mocks.instance.raiseEvent('open');
    expect(controller.overlays.map(({ element }) => element.title)).toEqual(['Embedded', 'External']);

    controller.open('b/info.json');
    controller.renderAnnotationOverlays([external]);
    mocks.instance.raiseEvent('open');
    expect(controller.overlays.map(({ element }) => element.title)).toEqual(['External']);
  });

  it('discards deferred annotations when another canvas opens', () => {
    controller.open('a/info.json');
    controller.renderAnnotationOverlays([{ text: 'Canvas A', xywh: [1, 2, 3, 4] }]);
    controller.open('b/info.json');
    mocks.instance.raiseEvent('open');
    expect(mocks.instance.addOverlay).not.toHaveBeenCalled();
  });

  it('discards deferred annotations when leaving the image viewer', () => {
    controller.open('a/info.json');
    controller.renderAnnotationOverlays([{ text: 'Canvas A', xywh: [1, 2, 3, 4] }]);
    controller.clearAnnotations();
    mocks.instance.raiseEvent('open');
    expect(mocks.instance.addOverlay).not.toHaveBeenCalled();
  });

  it('updates annotations after the image has opened', () => {
    controller.open('a/info.json');
    mocks.instance.raiseEvent('open');
    controller.renderAnnotationOverlays([{ text: 'External', xywh: [1, 2, 3, 4] }]);
    expect(controller.overlays.map(({ element }) => element.title)).toEqual(['External']);
  });

  it('focuses the latest requested region only after the image opens', () => {
    controller.open('a/info.json', [], { xywh: [1, 2, 3, 4] });
    controller.focusAnnotation({ xywh: [10, 20, 30, 40] });
    expect(mocks.instance.viewport.fitBounds).not.toHaveBeenCalled();
    mocks.instance.raiseEvent('open');
    expect(mocks.instance.viewport.fitBounds).toHaveBeenCalledTimes(1);
    expect(mocks.instance.viewport.fitBounds).toHaveBeenCalledWith(
      expect.objectContaining({ x: 2.5, y: 10, width: 45, height: 60 }), false
    );
  });

  it('scales canvas regions to actual image pixels after a delayed open', () => {
    controller.open('a/info.json', [], { xywh: [100, 200, 300, 400], canvasSize: { width: 1000, height: 1000 } });
    expect(mocks.instance.viewport.fitBounds).not.toHaveBeenCalled();
    mocks.instance.raiseEvent('open');
    expect(mocks.instance.viewport.fitBounds).toHaveBeenCalledWith(
      expect.objectContaining({ x: 50, y: 50, width: 900, height: 300 }), false
    );
    controller.focusAnnotation({ xywh: [50, 100, 100, 200], canvasSize: { width: 1000, height: 1000 } });
    expect(mocks.instance.viewport.fitBounds).toHaveBeenLastCalledWith(
      expect.objectContaining({ x: 50, y: 25, width: 300, height: 150 }), false
    );
  });

  it('discards pending focus when the canvas changes or the viewer is destroyed', () => {
    controller.open('a/info.json', [], { xywh: [1, 2, 3, 4] });
    controller.open('b/info.json');
    mocks.instance.raiseEvent('open');
    expect(mocks.instance.viewport.fitBounds).not.toHaveBeenCalled();

    controller.open('c/info.json', [], { xywh: [1, 2, 3, 4] });
    controller.clearAnnotations();
    mocks.instance.raiseEvent('open');
    expect(mocks.instance.viewport.fitBounds).not.toHaveBeenCalled();

    controller.open('c/info.json', [], { xywh: [1, 2, 3, 4] });
    controller.destroy();
    mocks.instance.raiseEvent('open');
    expect(mocks.instance.viewport.fitBounds).not.toHaveBeenCalled();
  });

  it('does not apply pending focus if overlay rendering starts another image', () => {
    mocks.instance.addOverlay.mockImplementationOnce(() => controller.open('b/info.json'));
    controller.open('a/info.json', [{ text: 'Canvas A', xywh: [1, 2, 3, 4] }], { xywh: [1, 2, 3, 4] });
    mocks.instance.raiseEvent('open');
    mocks.instance.raiseEvent('open');
    expect(mocks.instance.viewport.fitBounds).not.toHaveBeenCalled();
  });

  it('renders only the latest canvas annotations and removes its handler after opening', () => {
    controller.open('a/info.json', [{ text: 'Canvas A', xywh: [1, 2, 3, 4] }]);
    controller.open('b/info.json', [{ text: 'Canvas B', xywh: [5, 6, 7, 8] }]);
    mocks.instance.raiseEvent('open');
    expect(controller.overlays.map(({ element }) => element.title)).toEqual(['Canvas B']);
    mocks.instance.raiseEvent('open');
    expect(mocks.instance.addOverlay).toHaveBeenCalledTimes(1);
  });

  it('sends linked hotspot clicks to navigation without focusing the region', () => {
    const callback = vi.fn();
    controller.onAnnotationClick = callback;
    controller.focusAnnotation = vi.fn();
    controller.renderAnnotationOverlays([{
      text: 'Open detail', xywh: [1, 2, 3, 4], linkTarget: 'canvas-2',
    }]);
    const overlay = mocks.instance.addOverlay.mock.calls[0][0].element;
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    overlay.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(callback).toHaveBeenCalledWith(expect.objectContaining({ linkTarget: 'canvas-2' }), 0);
    expect(controller.focusAnnotation).not.toHaveBeenCalled();
  });

  it('ignores a stale handler already queued when another open starts', () => {
    const switchCanvas = () => {
      mocks.instance.removeHandler('open', switchCanvas);
      controller.open('b/info.json', [{ text: 'Canvas B', xywh: [5, 6, 7, 8] }]);
    };
    mocks.instance.addHandler('open', switchCanvas);
    controller.open('a/info.json', [{ text: 'Canvas A', xywh: [1, 2, 3, 4] }]);
    mocks.instance.raiseEvent('open');
    expect(mocks.instance.addOverlay).not.toHaveBeenCalled();
    mocks.instance.raiseEvent('open');
    expect(controller.overlays.map(({ element }) => element.title)).toEqual(['Canvas B']);
  });

  it('handles synchronous opens and removes pending handlers on destroy', () => {
    mocks.instance.open.mockImplementationOnce(() => mocks.instance.raiseEvent('open'));
    controller.open('a/info.json', [{ text: 'Canvas A', xywh: [1, 2, 3, 4] }]);
    expect(controller.overlays.map(({ element }) => element.title)).toEqual(['Canvas A']);
    controller.open('b/info.json', [{ text: 'Canvas B', xywh: [5, 6, 7, 8] }]);
    controller.destroy();
    mocks.instance.raiseEvent('open');
    expect(mocks.instance.addOverlay).toHaveBeenCalledTimes(1);
  });

  it('updates and resets image filters and rotates the viewport', () => {
    controller.setFilter({ brightness: 70, saturation: 130, hue: -25, sepia: 20, blur: 2, opacity: 80, gamma: 1.2, sharpen: 50, invert: true });
    expect(mocks.instance.canvas.style.filter).toContain('brightness(70%)');
    expect(mocks.instance.canvas.style.filter).toContain('saturate(130%)');
    expect(mocks.instance.canvas.style.filter).toContain('hue-rotate(-25deg)');
    expect(mocks.instance.canvas.style.filter).toContain('blur(2px)');
    expect(mocks.instance.canvas.style.filter).toContain('url(#');
    expect(mocks.instance.canvas.style.filter).toContain('invert(1)');
    expect(controller.svgFilter.querySelector('feFuncR').getAttribute('exponent')).toBe('1.2');
    controller.rotateBy(90);
    expect(mocks.instance.viewport.setRotation).toHaveBeenCalledWith(90, true);
    controller.panBy(1, -1);
    expect(mocks.instance.viewport.panBy).toHaveBeenCalledWith(expect.objectContaining({ x: 2, y: -1 }));
    controller.resetFilters();
    expect(mocks.instance.canvas.style.filter).not.toContain('invert');
    expect(mocks.instance.canvas.style.filter).not.toContain('url(#');
  });

  it('combines image-axis flips with rotation and resets all components', () => {
    controller.rotateBy(90);
    controller.toggleFlip('horizontal');
    expect(mocks.instance.viewport.setFlip).toHaveBeenLastCalledWith(true);
    expect(mocks.instance.viewport.setRotation).toHaveBeenLastCalledWith(270, true);
    controller.toggleFlip('vertical');
    expect(mocks.instance.viewport.setFlip).toHaveBeenLastCalledWith(false);
    expect(mocks.instance.viewport.setRotation).toHaveBeenLastCalledWith(270, true);
    controller.toggleFlip('horizontal');
    expect(mocks.instance.viewport.setFlip).toHaveBeenLastCalledWith(true);
    expect(mocks.instance.viewport.setRotation).toHaveBeenLastCalledWith(90, true);
    controller.resetTransform();
    expect(controller.transform).toEqual({ rotation: 0, flipHorizontal: false, flipVertical: false });
    expect(mocks.instance.viewport.setRotation).toHaveBeenLastCalledWith(0, true);
    expect(mocks.instance.viewport.setFlip).toHaveBeenLastCalledWith(false);
  });

  it('represents every right-angle rotation and flip combination', () => {
    const normalize = (value) => Math.round(value * 1e6) / 1e6 || 0;
    for (const rotation of [0, 90, 180, 270]) {
      for (const flipHorizontal of [false, true]) {
        for (const flipVertical of [false, true]) {
          controller.transform = { rotation, flipHorizontal, flipVertical };
          controller.applyTransform();
          const flip = mocks.instance.viewport.setFlip.mock.lastCall[0];
          const angle = mocks.instance.viewport.setRotation.mock.lastCall[0] * Math.PI / 180;
          const requested = rotation * Math.PI / 180;
          const rotate = (x, y, radians) => [
            x * Math.cos(radians) - y * Math.sin(radians),
            x * Math.sin(radians) + y * Math.cos(radians),
          ];
          for (const [x, y] of [[1, 0], [0, 1]]) {
            const expected = rotate(x * (flipHorizontal ? -1 : 1), y * (flipVertical ? -1 : 1), requested);
            const actual = rotate(x, y, angle);
            actual[0] *= flip ? -1 : 1;
            expect(actual.map(normalize)).toEqual(expected.map(normalize));
          }
        }
      }
    }
  });
});
