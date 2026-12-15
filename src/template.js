import { escapeHtml } from './sanitize.js';
import { SIDEBAR_TABS } from './sidebar-tabs.js';
let nextViewerId = 0;

const FILTER_SLIDERS = {
  brightness: { labelKey: 'filters.brightness', min: 40, max: 200, value: 100, step: 1, unit: '%' },
  contrast: { labelKey: 'filters.contrast', min: 40, max: 250, value: 100, step: 1, unit: '%' },
  saturation: { labelKey: 'filters.saturation', min: 0, max: 250, value: 100, step: 1, unit: '%' },
  hue: { labelKey: 'filters.hue', min: -180, max: 180, value: 0, step: 1, unit: '°' },
  sepia: { labelKey: 'filters.sepia', min: 0, max: 100, value: 0, step: 1, unit: '%' },
  blur: { labelKey: 'filters.blur', min: 0, max: 10, value: 0, step: 0.1, unit: 'px' },
  opacity: { labelKey: 'filters.opacity', min: 10, max: 100, value: 100, step: 1, unit: '%' },
  gamma: { labelKey: 'filters.gamma', min: 0.3, max: 3, value: 1, step: 0.05, unit: '' },
  sharpen: { labelKey: 'filters.sharpen', min: 0, max: 100, value: 0, step: 1, unit: '%' },
};

function filterControlsHtml(controls, translate) {
  const sliders = controls.filter((control) => FILTER_SLIDERS[control]).map((control) => {
    const { min, max, value, step, unit } = FILTER_SLIDERS[control];
    const label = escapeHtml(translate(`filter.${control}`));
    const formatted = control === 'gamma' ? Number(value).toFixed(2) : `${value}${unit}`;
    return `<label class="block space-y-1">
      <div class="flex justify-between text-[11px] text-slate-600 dark:text-slate-300">
        <span data-i18n="filter.${control}">${label}</span><span data-el="${control}-val" class="font-mono">${formatted}</span>
      </div>
      <input type="range" data-filter="${control}" data-i18n-label="filter.${control}" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${label}" aria-valuetext="${formatted}" class="w-full accent-purple-600" />
    </label>`;
  }).join('');
  const toggles = controls.filter((control) => ['grayscale', 'invert'].includes(control))
    .map((control) => `<button type="button" data-filter-toggle="${control}" data-i18n="filter.${control}" aria-pressed="false" class="flex-1 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 aria-pressed:bg-purple-600 aria-pressed:text-white aria-pressed:border-purple-600 transition"></button>`)
    .join('');
  return `${sliders}${toggles ? `<div class="flex items-center gap-2 pt-1">${toggles}</div>` : ''}`;
}

export function renderShell({ showUrlInput, allowManifestDrop = true, currentUrl, height, logo = null, inspector = false, permalink = false, resizableSidebar = false, sidebarTabs = SIDEBAR_TABS.map(({ id }) => id), sideBySide = false, timeline = false, imageFilters = [], minimalControls = false, annotate = false, locale = 'en', locales = [], showLocaleToggle = true, translate = (key) => key }) {
  const id = `iiif-viewer-${++nextViewerId}`;
  const t = (key) => escapeHtml(translate(key));
  const urlBar = showUrlInput
    ? `
      <form data-el="url-form" class="flex items-center gap-1.5 flex-1 max-w-md mx-2">
        <input
          type="url"
          data-el="url-input"
          aria-label="${t('viewer.manifestUrl')}"
          value="${escapeHtml(currentUrl)}"
          placeholder="https://media.getty.edu/iiif/manifest/3/..."
          class="w-full px-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 placeholder-slate-600 dark:placeholder-slate-400 focus:outline-hidden focus:ring-1 focus:ring-purple-500"
        />
        <button type="submit" data-i18n="viewer.load" class="px-2.5 py-1 text-xs font-medium rounded bg-purple-600 hover:bg-purple-700 text-white transition shrink-0">${t('viewer.load')}</button>
      </form>
    `
    : '';

  return `
    <div data-el="viewer-root" ${minimalControls ? 'data-minimal-controls="true"' : ''} role="region" aria-label="${t('viewer.region')}" aria-describedby="${id}-shortcuts" tabindex="0" style="height: ${escapeHtml(height)}; min-height: ${minimalControls ? '200px' : '540px'};" class="w-full rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shadow-lg flex flex-col overflow-hidden text-slate-800 dark:text-slate-200 focus:outline-hidden">
      <span id="${id}-shortcuts" class="sr-only">When the viewer itself has focus, use left and right arrows to change canvas, plus or minus to zoom, zero to reset, I for the information panel, and F for fullscreen.</span>
      <div data-el="status-message" role="status" class="sr-only"></div>
      <div data-el="error-message" role="alert" class="sr-only"></div>
      <!-- Top Bar -->
      <div data-el="toolbar" class="${minimalControls ? 'hidden ' : ''}shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90">
        <div class="flex items-center gap-2 min-w-0">
          ${logo ? `<img data-el="toolbar-logo" class="iiif-toolbar-logo" src="${escapeHtml(logo.src)}" alt="${escapeHtml(logo.alt)}" />` : ''}
          <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded text-xs font-semibold bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/30 shrink-0">
            ${t('viewer.brand')}
          </span>
          <span data-el="version-badge" class="hidden px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 shrink-0"></span>
          <span data-el="manifest-title" class="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[220px] hidden md:inline"></span>
        </div>

        ${urlBar}

        <div class="flex flex-wrap items-center gap-1.5">
          ${showLocaleToggle && locales.length > 1 ? `<label class="sr-only" for="${id}-locale" data-i18n="toolbar.language">Language</label>
            <span id="${id}-locale-description" class="sr-only" data-i18n="toolbar.localeDescription">Choose the interface language. Options display ISO language codes; each option includes its full language name for assistive technology.</span>
            <select id="${id}-locale" data-el="locale-select" aria-label="${t('viewer.selectLanguage')}" aria-describedby="${id}-locale-description" data-i18n-label="viewer.selectLanguage" class="w-14 px-1.5 py-1 text-xs font-mono font-semibold text-center rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
              ${locales.map((item) => `<option value="${escapeHtml(item.code)}" aria-label="${escapeHtml(`${item.code.toUpperCase()} — ${item.label} (${item.nativeLabel})`)}" title="${escapeHtml(item.nativeLabel)}" ${item.code === locale ? 'selected' : ''}>${escapeHtml(item.code.toUpperCase())}</option>`).join('')}
            </select>` : ''}
          <!-- Zoom & Image Controls (2D Canvas) -->
          <select data-el="image-choice" aria-label="Image choice" class="hidden max-w-40 rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"></select>
          <div data-el="zoom-controls" class="inline-flex rounded-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 divide-x divide-slate-200 dark:divide-slate-700">
            <button type="button" data-action="zoom-in" title="${t('viewer.zoomIn')} (+)" aria-label="${t('viewer.zoomIn')}" data-i18n-label="viewer.zoomIn" class="px-2 py-1 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition">+</button>
            <button type="button" data-action="zoom-out" title="${t('viewer.zoomOut')} (-)" aria-label="${t('viewer.zoomOut')}" data-i18n-label="viewer.zoomOut" class="px-2 py-1 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition">&minus;</button>
            <button type="button" data-action="zoom-home" title="${t('viewer.reset')} (0)" data-i18n="viewer.reset" class="px-2 py-1 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition"></button>
            <button type="button" data-action="rotate" title="${t('viewer.rotate')}" aria-label="${t('viewer.rotate')}" data-i18n-label="viewer.rotate" class="px-2 py-1 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition">&#8635;</button>
            ${imageFilters.length ? `<button type="button" data-action="toggle-filters" title="${t('filter.title')}" data-i18n-title="filter.title" data-i18n="viewer.filters" aria-expanded="false" aria-controls="${id}-filters" class="px-2 py-1 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 aria-expanded:bg-purple-600 aria-expanded:text-white transition"></button>` : ''}
          </div>
          <div data-el="georeference-view-controls" class="hidden inline-flex rounded-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 divide-x divide-slate-200 dark:divide-slate-700" role="group" aria-label="Georeferenced resource view">
            <button type="button" data-action="georeference-image-view" data-i18n="viewer.image" aria-pressed="true" class="px-2 py-1 text-xs aria-pressed:bg-purple-600 aria-pressed:text-white transition"></button>
            <button type="button" data-action="georeference-map-view" data-i18n="viewer.map" aria-pressed="false" class="px-2 py-1 text-xs aria-pressed:bg-purple-600 aria-pressed:text-white transition"></button>
          </div>

          <div data-el="inspection-buttons" class="iiif-inspection-buttons" role="group" data-i18n-aria-label="toolbar.inspectionTools" aria-label="${escapeHtml(t('toolbar.inspectionTools'))}" hidden></div>
          <div data-el="download-button" class="iiif-inspection-buttons" hidden></div>
          ${annotate ? `<button type="button" data-action="toggle-annotate" data-i18n="toolbar.annotate" aria-expanded="false" aria-controls="${id}-annotate" class="px-2.5 py-1 text-xs font-medium rounded bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 aria-expanded:bg-purple-600 aria-expanded:text-white transition" hidden>${t('toolbar.annotate')}</button>` : ''}
          ${sideBySide ? `<button type="button" data-action="toggle-compare" data-i18n="viewer.compare" aria-expanded="false" aria-controls="${id}-compare" class="px-2.5 py-1 text-xs font-medium rounded bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 aria-expanded:bg-purple-600 aria-expanded:text-white"></button>` : ''}

          ${inspector ? `<button type="button" data-action="toggle-json-inspector" aria-expanded="false" aria-controls="${id}-json-inspector" class="px-2.5 py-1 text-xs font-medium rounded bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 aria-expanded:bg-purple-600 aria-expanded:text-white transition">Inspector</button>` : ''}
          ${permalink ? `<button type="button" data-action="copy-permalink" data-i18n="viewer.copyLink" class="px-2.5 py-1 text-xs font-medium rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"></button>` : ''}

          <button type="button" data-action="toggle-collection" data-i18n="viewer.collections" aria-expanded="false" aria-controls="${id}-collections" class="px-2.5 py-1 text-xs font-medium rounded bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700" hidden></button>
          ${timeline ? `<button type="button" data-action="toggle-timeline" aria-expanded="false" aria-controls="${id}-timeline" class="px-2.5 py-1 text-xs font-medium rounded bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700" hidden>Timeline</button>` : ''}
          <button type="button" data-action="toggle-sidebar" title="Toggle Info Panel (I)" aria-expanded="false" aria-controls="${id}-sidebar" class="px-2.5 py-1 text-xs font-medium rounded bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 aria-expanded:bg-purple-600 aria-expanded:hover:bg-purple-700 aria-expanded:border-purple-600 aria-expanded:text-white transition">
            <span data-i18n="viewer.info"></span>
          </button>

          <button type="button" data-action="toggle-fullscreen" data-i18n-title="toolbar.fullscreenTitle" data-i18n-aria-label="toolbar.fullscreen" title="${escapeHtml(t('toolbar.fullscreenTitle'))}" aria-label="${escapeHtml(t('toolbar.fullscreen'))}" aria-pressed="false" class="p-1.5 rounded text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 transition">
            <svg data-icon="enter-fullscreen" aria-hidden="true" class="w-4 h-4 block" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
            </svg>
            <svg data-icon="exit-fullscreen" aria-hidden="true" class="w-4 h-4 hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 9V4H4m0 0l5 5M15 9V4h5m0 0l-5 5M9 15v5H4m0 0l5-5m6 0v5h5m0 0l-5-5" />
            </svg>
          </button>

          <button type="button" data-action="toggle-theme" data-i18n-title="toolbar.themeTitle" data-i18n-aria-label="toolbar.darkMode" title="${escapeHtml(t('toolbar.themeTitle'))}" aria-label="${escapeHtml(t('toolbar.darkMode'))}" aria-pressed="false" class="p-1.5 rounded text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 transition">
            <svg aria-hidden="true" class="w-4 h-4 hidden dark:block text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
            <svg aria-hidden="true" class="w-4 h-4 block dark:hidden text-slate-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
            </svg>
          </button>
        </div>
      </div>

      <!-- Main Workspace -->
      <div data-el="workspace" class="relative flex-1 min-h-0 flex overflow-hidden">
        <section id="${id}-collections" data-el="collection-browser" class="iiif-collection-browser" data-i18n-aria-label="collection.browserLabel" aria-label="${escapeHtml(t('collection.browserLabel'))}" hidden></section>
        ${timeline && timeline !== 'scrubber' ? `<section id="${id}-timeline" data-el="canvas-timeline" class="iiif-canvas-timeline" data-i18n-aria-label="timeline.canvasTimeline" aria-label="${escapeHtml(t('timeline.canvasTimeline'))}" hidden></section>` : ''}
        ${permalink ? `<div data-el="permalink-status" role="status" class="iiif-permalink-status"></div>` : ''}
        <!-- Deep Zoom 2D & 3D Viewport -->
        <div data-el="comparison-stage" class="iiif-comparison-stage flex-1 min-w-0 min-h-0">
        <div data-el="primary-pane" class="relative min-w-0 min-h-0 bg-slate-100 dark:bg-slate-950 flex flex-col">
          <div data-el="osd-container" class="w-full h-full"></div>
          <div data-el="georeference-map-stage" class="hidden w-full h-full" data-i18n-aria-label="stage.georeferencedMap" aria-label="${escapeHtml(t('stage.georeferencedMap'))}"></div>
          <div data-el="scene-container" class="hidden w-full h-full overflow-hidden"></div>
          <div data-el="media-container" class="iiif-media-stage hidden"></div>
          <div id="${id}-inspection" data-el="inspection-tools" class="iiif-inspection-tools" hidden></div>
          <section id="${id}-download" data-el="download-panel" class="iiif-inspection-panel iiif-download-panel" data-i18n-aria-label="stage.downloadImage" aria-label="${escapeHtml(t('stage.downloadImage'))}" hidden></section>
          ${annotate ? `<section id="${id}-annotate" data-el="annotation-panel" class="iiif-annotation-panel" data-i18n-aria-label="annotate.title" aria-label="${t('annotate.title')}" hidden></section>` : ''}
          ${minimalControls ? `<div data-el="minimal-overlay-controls" role="group" aria-label="${t('viewer.region')}" class="iiif-minimal-overlay-controls">
            <button type="button" data-action="zoom-in" title="${t('viewer.zoomIn')} (+)" aria-label="${t('viewer.zoomIn')}" data-i18n-label="viewer.zoomIn">+</button>
            <button type="button" data-action="zoom-out" title="${t('viewer.zoomOut')} (-)" aria-label="${t('viewer.zoomOut')}" data-i18n-label="viewer.zoomOut">&minus;</button>
            <button type="button" data-action="rotate" title="${t('viewer.rotate')}" aria-label="${t('viewer.rotate')}" data-i18n-label="viewer.rotate">&#8635;</button>
          </div>` : ''}

          <!-- 2D Image Filters Bar -->
          ${imageFilters.length ? `<div id="${id}-filters" data-el="filter-bar" class="hidden absolute top-3 right-3 z-20 max-h-[calc(100%-2rem)] overflow-y-auto p-3 rounded-lg bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 shadow-lg backdrop-blur-xs text-xs space-y-2.5 w-64">
            <div class="flex items-center justify-between">
              <span class="font-semibold text-slate-700 dark:text-slate-200" data-i18n="filter.heading"></span>
              <button type="button" data-action="reset-filters" data-i18n="viewer.reset" class="text-[11px] text-purple-600 dark:text-purple-400 hover:underline"></button>
            </div>
            <div role="group" aria-label="${t('filter.moveView')}" data-i18n-label="filter.moveView" class="flex items-center gap-1">
              <span class="mr-1" data-i18n="viewer.pan"></span>
              <button type="button" data-action="pan-left" aria-label="${t('filter.moveLeft')}" data-i18n-label="filter.moveLeft" class="px-2 rounded border border-slate-300 dark:border-slate-700">&larr;</button>
              <button type="button" data-action="pan-up" aria-label="${t('filter.moveUp')}" data-i18n-label="filter.moveUp" class="px-2 rounded border border-slate-300 dark:border-slate-700">&uarr;</button>
              <button type="button" data-action="pan-down" aria-label="${t('filter.moveDown')}" data-i18n-label="filter.moveDown" class="px-2 rounded border border-slate-300 dark:border-slate-700">&darr;</button>
              <button type="button" data-action="pan-right" aria-label="${t('filter.moveRight')}" data-i18n-label="filter.moveRight" class="px-2 rounded border border-slate-300 dark:border-slate-700">&rarr;</button>
            </div>
            <div role="group" aria-label="${t('filter.flipImage')}" data-i18n-label="filter.flipImage" class="flex items-center gap-2">
              <button type="button" data-action="flip-horizontal" data-i18n="filter.flipHorizontal" aria-pressed="false" class="flex-1 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 aria-pressed:bg-purple-600 aria-pressed:text-white"></button>
              <button type="button" data-action="flip-vertical" data-i18n="filter.flipVertical" aria-pressed="false" class="flex-1 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 aria-pressed:bg-purple-600 aria-pressed:text-white"></button>
            </div>
            ${filterControlsHtml(imageFilters, translate)}
          </div>` : ''}

          <!-- Loading Overlay -->
          <div data-el="loading-box" class="hidden absolute inset-0 z-20 flex items-center justify-center bg-white/85 dark:bg-slate-950/85 backdrop-blur-xs text-sm font-medium text-slate-600 dark:text-slate-300">
            <span data-i18n="viewer.loading"></span>
          </div>

          <!-- Error Box -->
          <div data-el="error-box" class="hidden absolute top-4 left-4 right-4 z-20 p-3 rounded-lg bg-red-50 dark:bg-red-950/80 border border-red-300 dark:border-red-800 text-xs text-red-700 dark:text-red-200"></div>
          <div data-el="georeference-warning-box" class="hidden absolute top-4 left-4 right-4 z-20 p-3 rounded-lg bg-amber-50/95 dark:bg-amber-950/90 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-100" role="status"></div>

          <!-- Empty State -->
          <div data-el="empty-state" class="absolute inset-0 flex flex-col items-center justify-center text-center p-6 text-sm text-slate-500 dark:text-slate-400">
            <p class="font-medium" data-i18n="viewer.empty"></p>
            <p class="text-xs mt-1">${showUrlInput ? 'Enter a IIIF Presentation 2.0, 3.0, or 4.0 manifest URL above. ' : ''}${allowManifestDrop ? 'Drag a IIIF link here. ' : ''}${showUrlInput || allowManifestDrop ? 'Or call' : 'Call'} <code class="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800">loadManifest()</code>.</p>
          </div>

          <!-- Prev / Next Canvas Floating Controls -->
          <div data-el="pager-controls" class="hidden absolute bottom-3 left-1/2 -translate-x-1/2 z-10 items-center gap-2 px-3 py-1.5 rounded-full bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 shadow-md backdrop-blur-xs text-xs">
            <button type="button" data-action="prev-canvas" title="${t('viewer.previousCanvas')} (Left Arrow)" class="font-semibold hover:text-purple-600 dark:hover:text-purple-400 px-1">&larr; <span data-i18n="viewer.previous"></span></button>
            <span data-el="canvas-counter" class="font-mono text-[11px] text-slate-500 dark:text-slate-400">1 / 1</span>
            <button type="button" data-action="next-canvas" title="${t('viewer.nextCanvas')} (Right Arrow)" class="font-semibold hover:text-purple-600 dark:hover:text-purple-400 px-1"><span data-i18n="viewer.next"></span> &rarr;</button>
          </div>
          ${timeline === 'scrubber' ? `<section id="${id}-timeline" data-el="timeline-overlay" class="iiif-timeline-overlay" data-i18n-aria-label="timeline.title" aria-label="${escapeHtml(t('timeline.title'))}" hidden>
            <button type="button" data-action="close-timeline" class="iiif-timeline-close" data-i18n="timeline.close" data-i18n-aria-label="timeline.closeLabel" aria-label="${escapeHtml(t('timeline.closeLabel'))}">${escapeHtml(t('timeline.close'))}</button>
            <section data-el="collection-timeline" class="iiif-timeline-scrubber" data-i18n-aria-label="collection.timeline" aria-label="${escapeHtml(t('collection.timeline'))}" hidden></section>
            <section data-el="canvas-timeline" class="iiif-timeline-scrubber" data-i18n-aria-label="timeline.canvasTimeline" aria-label="${escapeHtml(t('timeline.canvasTimeline'))}" hidden></section>
          </section>` : ''}
        </div>
        <section id="${id}-compare" data-el="secondary-pane" class="iiif-secondary-pane" data-i18n-aria-label="stage.secondaryPane" aria-label="${escapeHtml(t('stage.secondaryPane'))}" hidden></section>
        </div>

        <!-- Right Metadata / Index / Notes / Search / Map Sidebar -->
        <aside id="${id}-sidebar" data-el="sidebar" data-i18n-aria-label="sidebar.label" aria-label="${escapeHtml(t('sidebar.label'))}" class="absolute inset-y-0 right-0 z-30 w-80 max-w-[85vw] md:static md:z-auto md:max-w-none shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/95 shadow-2xl md:shadow-none flex flex-col overflow-hidden ${resizableSidebar ? 'iiif-resizable-sidebar' : ''}">
          <div data-el="compare-context" class="iiif-compare-context" role="status" hidden></div>
          ${resizableSidebar ? `<div data-el="sidebar-resizer" class="iiif-sidebar-resizer" role="separator" data-i18n-aria-label="sidebar.panelWidthLabel" aria-label="${escapeHtml(t('sidebar.panelWidthLabel'))}" aria-orientation="vertical" aria-controls="${id}-sidebar" aria-valuemin="0" aria-valuemax="0" aria-valuenow="0" tabindex="0" data-i18n-title="sidebar.resizeTitle" title="${escapeHtml(t('sidebar.resizeTitle'))}"></div>` : ''}
          <div class="shrink-0 flex items-center border-b border-slate-200 dark:border-slate-800 text-xs font-medium">
            <div role="tablist" aria-label="Information sections" class="iiif-sidebar-tabs flex flex-1">
              ${SIDEBAR_TABS.filter((tab) => sidebarTabs.includes(tab.id)).map((tab) => `<button type="button" role="tab" id="${id}-tab-${tab.id}" aria-controls="${id}-panel" data-tab="${tab.id}" data-i18n="sidebar.${tab.id === 'structures' ? 'index' : tab.id === 'annotations' ? 'notes' : tab.id}" class="flex-1 py-2.5 text-center border-b-2 transition"></button>`).join('')}
            </div>
            <button type="button" data-action="toggle-sidebar" data-i18n-title="sidebar.close" data-i18n-aria-label="sidebar.close" title="${escapeHtml(t('sidebar.close'))}" aria-label="${escapeHtml(t('sidebar.close'))}" class="md:hidden px-3 py-2.5 text-slate-600 dark:text-slate-300 hover:text-slate-700 dark:hover:text-slate-200 transition">&times;</button>
          </div>
          <div id="${id}-panel" data-el="sidebar-content" role="tabpanel" tabindex="0" class="iiif-scroll flex-1 overflow-y-auto p-4 text-xs space-y-4"></div>
          ${resizableSidebar ? `<details class="iiif-sidebar-size-settings">
            <summary data-i18n="sidebar.panelWidth">${escapeHtml(t('sidebar.panelWidth'))}</summary>
            <div class="iiif-sidebar-size-controls" role="group" data-i18n-aria-label="sidebar.panelWidthLabel" aria-label="${escapeHtml(t('sidebar.panelWidthLabel'))}">
              <button type="button" data-sidebar-size="narrow" data-i18n-aria-label="sidebar.narrower" data-i18n-title="sidebar.narrower" aria-label="${escapeHtml(t('sidebar.narrower'))}" title="${escapeHtml(t('sidebar.narrower'))}">&minus;</button>
              <button type="button" data-sidebar-size="reset" data-i18n="toolbar.reset" data-i18n-aria-label="sidebar.resetWidth" data-i18n-title="sidebar.resetWidth" aria-label="${escapeHtml(t('sidebar.resetWidth'))}" title="${escapeHtml(t('sidebar.resetWidth'))}">${escapeHtml(t('toolbar.reset'))}</button>
              <button type="button" data-sidebar-size="wide" data-i18n-aria-label="sidebar.wider" data-i18n-title="sidebar.wider" aria-label="${escapeHtml(t('sidebar.wider'))}" title="${escapeHtml(t('sidebar.wider'))}">+</button>
            </div>
          </details>` : ''}
        </aside>
        ${inspector ? `<aside id="${id}-json-inspector" data-el="json-inspector" class="iiif-json-inspector" data-i18n-aria-label="stage.jsonInspector" aria-label="${escapeHtml(t('stage.jsonInspector'))}" hidden></aside>` : ''}
      </div>

      <!-- Bottom Thumbnail Strip -->
      <div data-el="filmstrip" role="group" data-i18n-aria-label="stage.filmstrip" aria-label="${escapeHtml(t('stage.filmstrip'))}" class="hidden iiif-scroll shrink-0 h-24 px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center gap-2.5 overflow-x-auto"></div>
    </div>
  `;
}
