// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IIIFViewer } from '../src/index.js';

const mockZoomBy = vi.fn();
const mockSetRotation = vi.fn();

vi.mock('openseadragon', () => {
  class Point {
    constructor(x, y) { this.x = x; this.y = y; }
  }
  class MockOSD {
    constructor() {
      this.viewport = {
        getZoom: () => 1,
        zoomBy: mockZoomBy,
        goHome: vi.fn(),
        getRotation: () => 0,
        setRotation: mockSetRotation,
        getFlip: () => false,
        setFlip: vi.fn(),
        panBy: vi.fn(),
        getBounds: () => ({ x: 0, y: 0, width: 1, height: 1 }),
        fitBounds: vi.fn(),
        imageToViewportRectangle: (r) => r,
        viewportToImageRectangle: (r) => r,
        getContainerSize: () => ({ x: 800, y: 600 }),
        resize: vi.fn(),
        applyConstraints: vi.fn(),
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
  const factory = vi.fn(() => new MockOSD());
  factory.Point = Point;
  return { default: factory };
});

describe('minimalControls option', () => {
  let host;

  beforeEach(() => {
    document.body.innerHTML = '';
    host = document.createElement('div');
    document.body.appendChild(host);
    mockZoomBy.mockClear();
    mockSetRotation.mockClear();
  });

  it('hides toolbar, sidebar, and filmstrip and renders only overlaid zoom and rotate controls', async () => {
    const manifest = {
      '@context': 'http://iiif.io/api/presentation/3/context.json',
      id: 'https://example.org/manifest.json',
      type: 'Manifest',
      label: { en: ['Minimal Demo'] },
      items: [
        {
          id: 'https://example.org/canvas/1',
          type: 'Canvas',
          width: 1000,
          height: 800,
          items: [{ items: [{ motivation: 'painting', body: { id: 'https://example.org/1.jpg', type: 'Image' } }] }],
        },
        {
          id: 'https://example.org/canvas/2',
          type: 'Canvas',
          width: 1000,
          height: 800,
          items: [{ items: [{ motivation: 'painting', body: { id: 'https://example.org/2.jpg', type: 'Image' } }] }],
        },
      ],
    };

    const viewer = new IIIFViewer(host, {
      minimalControls: true,
      showSidebar: true,
      showUrlInput: true,
      manifest,
    });

    const toolbar = viewer.wrapper.querySelector('[data-el="toolbar"]');
    const sidebar = viewer.wrapper.querySelector('[data-el="sidebar"]');
    const filmstrip = viewer.wrapper.querySelector('[data-el="filmstrip"]');
    const overlay = viewer.wrapper.querySelector('[data-el="minimal-overlay-controls"]');

    expect(toolbar.classList.contains('hidden')).toBe(true);
    expect(sidebar.classList.contains('hidden')).toBe(true);
    expect(filmstrip.classList.contains('hidden')).toBe(true);
    expect(overlay).not.toBeNull();
    expect(overlay.classList.contains('hidden')).toBe(false);

    const buttons = [...overlay.querySelectorAll('button')];
    expect(buttons.map((b) => b.dataset.action)).toEqual(['zoom-in', 'zoom-out', 'rotate']);

    buttons[0].click();
    expect(mockZoomBy).toHaveBeenCalledWith(1.4);

    buttons[1].click();
    expect(mockZoomBy).toHaveBeenCalledWith(0.7);

    buttons[2].click();
    expect(mockSetRotation).toHaveBeenCalledWith(90, true);

    viewer.destroy();
  });

  it('hides overlaid controls for 3D scenes and restores them for 2D canvases', async () => {
    const manifest = {
      '@context': 'http://iiif.io/api/presentation/4/context.json',
      id: 'https://example.org/mixed.json',
      type: 'Manifest',
      label: { en: ['Mixed'] },
      items: [
        {
          id: 'https://example.org/scene/1',
          type: 'Scene',
          items: [{ items: [{ motivation: 'painting', body: { id: 'https://example.org/model.glb', type: 'Model', format: 'model/gltf-binary' } }] }],
        },
        {
          id: 'https://example.org/canvas/2',
          type: 'Canvas',
          width: 800,
          height: 600,
          items: [{ items: [{ motivation: 'painting', body: { id: 'https://example.org/2.jpg', type: 'Image' } }] }],
        },
      ],
    };

    const viewer = new IIIFViewer(host, {
      minimalControls: true,
      manifest,
      onSelectScene: () => ({ destroy() {}, setTheme() {}, handleResize() {} }),
    });

    const overlay = viewer.wrapper.querySelector('[data-el="minimal-overlay-controls"]');
    expect(overlay.classList.contains('hidden')).toBe(true);

    await viewer.goToCanvas(1);
    expect(overlay.classList.contains('hidden')).toBe(false);

    viewer.destroy();
  });
});
