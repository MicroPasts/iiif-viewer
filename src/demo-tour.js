import { driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import './demo-tour.css';

const viewerRoot = () => document.querySelector('#iiif-viewer')?.shadowRoot;
const viewerElement = (selector) => viewerRoot()?.querySelector(selector);

export function setupDemoTour(button) {
  const tour = driver({
    showProgress: true,
    showButtons: ['previous', 'next', 'close'],
    closeBtnLabel: 'Close tour',
    doneBtnText: 'Finish',
    popoverClass: 'demo-tour-popover',
    disableActiveInteraction: true,
    smoothScroll: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    animate: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    onDestroyed: () => button.focus(),
    steps: [
      {
        element: '[data-preset]',
        popover: {
          title: 'Choose a sample resource',
          description: 'Load a simple image, multilingual metadata, a multi-page book, 3D model, map, annotation example, or image-layer comparison. Switching examples replaces the active manifest.',
        },
      },
      {
        element: () => viewerElement('[data-el="url-form"]'),
        popover: {
          title: 'Load a manifest, collection, or IIIF link',
          description: 'Paste an accessible IIIF Presentation URL and select Load. You can also drop a Manifest or Content State link directly onto the viewer. The URL is resolved through the configured proxy rules.',
        },
      },
      {
        element: () => viewerElement('[data-el="viewer-root"]'),
        popover: {
          title: 'Navigate and zoom the canvas',
          description: 'Drag to pan and use the mouse wheel, pinch, + / − controls, or keyboard shortcuts to zoom. Focus the viewer and use the left/right arrows for canvases; 0 resets the view.',
        },
      },
      {
        element: () => viewerElement('[data-el="zoom-controls"]'),
        popover: {
          title: 'View controls',
          description: 'The + and − buttons change zoom, Reset returns to the home view, and Rotate turns a 2D image by 90 degrees. These controls are hidden for content types where they do not apply.',
        },
      },
      {
        element: () => viewerElement('[data-action="toggle-filters"]'),
        popover: {
          title: 'Image filters and orientation',
          description: 'Open Filters to pan with buttons, flip horizontally or vertically, and adjust brightness, contrast, colour, blur, opacity, gamma, sharpening, grayscale, or inversion. Reset restores the original image.',
        },
      },
      {
        element: () => viewerElement('[data-el="image-choice"]:not(.hidden)') || viewerElement('[data-el="manifest-title"]'),
        popover: {
          title: 'IIIF image Choice',
          description: 'When a Canvas offers registered alternatives, the Image choice selector switches the main image while preserving its annotations and Canvas. Use the curtain tool for more advanced layer reveal and comparison.',
        },
      },
      {
        element: () => viewerElement('[data-el="locale-select"]'),
        popover: {
          title: 'Interface and content language',
          description: 'Choose an interface language from the ISO-code selector. The locale also drives manifest language maps, annotations, captions, dates, messages, and text direction.',
        },
      },
      {
        element: () => viewerElement('[data-el="filmstrip"]:not(.hidden)') || viewerElement('[data-el="pager-controls"]:not(.hidden)') || viewerElement('[data-el="osd-container"]'),
        popover: {
          title: 'Canvas navigation',
          description: 'For books and multi-canvas resources, use the thumbnail filmstrip or Previous/Next controls. Thumbnails show 2D, audio, video, and 3D content; the active Canvas is highlighted.',
        },
      },
      {
        element: () => viewerElement('[data-action="toggle-sidebar"]'),
        popover: {
          title: 'The Info panel',
          description: 'Open or close the panel without changing the current view. On small screens it becomes an overlay; on desktop it sits beside the image and can be resized when configured.',
        },
      },
      {
        element: () => viewerElement('[data-tab="metadata"]'),
        popover: {
          title: 'Metadata and content links',
          description: 'Metadata combines Manifest and Canvas information, summaries, rights, provider details, renderings, thumbnails, technical data, and links to other IIIF viewers. Long summaries can be expanded.',
        },
      },
      {
        element: () => viewerElement('[data-tab="structures"]'),
        popover: {
          title: 'Index and ranges',
          description: 'The Index presents nested Ranges and Table of Contents entries. Selecting an item opens its Canvas, spatial region, or temporal range. Sequence and no-nav behavior are reflected here.',
        },
      },
      {
        element: () => viewerElement('[data-tab="annotations"]'),
        popover: {
          title: 'Notes and annotations',
          description: 'Notes lists embedded and referenced annotations, external links, images, Collection groups, transcripts, and layer-specific notes. Select a region or time cue to focus it; box visibility can be toggled.',
        },
      },
      {
        element: () => viewerElement('[data-tab="search"]'),
        popover: {
          title: 'Search',
          description: 'Search a detected IIIF Search API. When no working service is advertised, the viewer searches available Manifest metadata, labels, and loaded annotations locally.',
        },
      },
      {
        element: () => viewerElement('[data-tab="map"]'),
        popover: {
          title: 'Places and georeferencing',
          description: 'The Map tab displays navPlace features, geographic annotations, and Allmaps georeferences. Select a marker to navigate to its Canvas or region; supported rasters can be toggled or viewed as an overlay.',
        },
      },
      {
        element: () => viewerElement('[data-action="copy-permalink"]'),
        popover: {
          title: 'Share the current view',
          description: 'Copy a permalink containing the Manifest, Canvas, language, viewport region, rotation, and flips. Content State is the interoperable alternative for sharing a Canvas or region with other IIIF viewers.',
        },
      },
      {
        element: () => viewerElement('[data-action="toggle-fullscreen"]'),
        popover: {
          title: 'Fullscreen and viewer theme',
          description: 'Fullscreen expands the viewer. The adjacent theme button changes only this viewer, while the page-level theme control also updates the demo interface.',
        },
      },
      {
        element: '#configuration-examples',
        popover: {
          title: 'Explore focused capabilities',
          description: 'The gallery demonstrates all 76 IIIF Cookbook recipes plus configuration, inspection, comparison, measurement, ruler, curtain, kiosk, and WordPress integration examples.',
        },
      },
      {
        element: 'a[aria-label="View source on GitHub"]',
        popover: {
          title: 'Documentation and source',
          description: 'Use GitHub for source and issues, the documentation for options and methods, or the MicroPasts ecosystem links for companion 3D, timeline, and Linked Art tools.',
        },
      },
    ].map((step) => {
      if (typeof step.element !== 'function') return step;
      const element = step.element();
      return element ? { ...step, element } : null;
    }).filter(Boolean),
  });

  button.addEventListener('click', () => tour.drive());
}
