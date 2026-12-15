import { escapeHtml, getPlainText, sanitizeHtml } from './sanitize.js';
import { activeElement } from './focus.js';
import { formatTime } from './temporal.js';
import { createTranslator } from './i18n/index.js';

const defaultExternalViewers = [
  { label: 'Universal Viewer', url: 'https://www.universalviewer.dev/#?iiifManifestId={manifest}' },
  { label: 'Tify', url: 'https://tify.rocks/?manifest={manifest}' },
];

export function configureExternalViewers(option) {
  if (option === undefined) return defaultExternalViewers;
  if (option === false) return [];
  if (!option || typeof option !== 'object' || Array.isArray(option)) {
    throw new TypeError('externalViewers must be false or an object with mode and viewers.');
  }
  const { mode = 'append', viewers = [] } = option;
  if (!['append', 'replace'].includes(mode) || !Array.isArray(viewers)) {
    throw new TypeError('externalViewers requires an append or replace mode and a viewers array.');
  }
  for (const viewer of viewers) {
    if (!viewer || typeof viewer.label !== 'string' || !viewer.label.trim() ||
        typeof viewer.url !== 'string' || !viewer.url.includes('{manifest}')) {
      throw new TypeError('Each external viewer requires a label and a URL containing {manifest}.');
    }
    let url;
    try {
      url = new URL(viewer.url.replaceAll('{manifest}', encodeURIComponent('https://example.org/manifest')));
    } catch {
      throw new TypeError('External viewer URLs must be valid HTTP or HTTPS URLs.');
    }
    if (!['http:', 'https:'].includes(url.protocol)) {
      throw new TypeError('External viewer URLs must be valid HTTP or HTTPS URLs.');
    }
  }
  const customViewers = viewers.map(({ label, url }) => ({ label, url }));
  return mode === 'append' ? [...defaultExternalViewers, ...customViewers] : customViewers;
}

function getPlainTextLength(htmlOrText) {
  return getPlainText(htmlOrText).trim().length;
}

function isTextRendering(resource) {
  return /^(text\/plain|text\/vtt|application\/x-subrip)(?:\s*;|$)/i.test(resource.format || '') ||
    /\.(txt|vtt|srt)$/i.test(resource.id || '');
}

export class SidebarPanel {
  constructor(wrapper, {
    isOpen = true,
    summaryCollapseLength = 300,
    externalViewers = defaultExternalViewers,
    htmlSanitization = 'medium',
    showManifestThumbnail = false,
    onSelectCollectionItem = () => {},
    translate = null,
    onTabChange = () => {},
    onSelectCanvas = () => {},
    onFocusAnnotation = () => {},
    onToggleAnnotations = () => {},
    onChangeLanguage = () => {},
    onCopyText = () => {},
    resolveUrl = (url) => url,
    onShowBaseLayer = () => {},
    onDownloadTranscript = () => {},
    onSearch = async () => [],
    onSelectSearchHit = () => {},
    onMountMap = () => {},
    onFocusMapFeature = () => {},
    onPanMap = () => {},
    t = createTranslator('en'),
  } = {}) {
    this.wrapper = wrapper;
    this.t = t;
    this.isOpen = Boolean(isOpen);
    this.summaryCollapseLength =
      typeof summaryCollapseLength === 'number' && summaryCollapseLength > 0
        ? summaryCollapseLength
        : null;
    this.externalViewers = externalViewers;
    this.htmlSanitization = htmlSanitization;
    this.showManifestThumbnail = showManifestThumbnail;
    this.onSelectCollectionItem = onSelectCollectionItem;
    this.t = translate || t;
    this.availableTabs = [...wrapper.querySelectorAll('[data-tab]')].map((tab) => tab.dataset.tab);
    this.activeTab = this.availableTabs[0];
    this.annotationsVisible = true;
    this.summaryExpanded = false;
    this.selectedLang = 'en';

    this.searchQuery = '';
    this.searchResults = [];
    this.searching = false;
    this.searchError = '';
    this.searchGeneration = 0;
    this.hasRemoteSearch = false;
    this.currentNavFeatures = [];

    this.onTabChange = onTabChange;
    this.onSelectCanvas = onSelectCanvas;
    this.onFocusAnnotation = onFocusAnnotation;
    this.onToggleAnnotations = onToggleAnnotations;
    this.onChangeLanguage = onChangeLanguage;
    this.onCopyText = onCopyText;
    this.resolveUrl = resolveUrl;
    this.onShowBaseLayer = onShowBaseLayer;
    this.onDownloadTranscript = onDownloadTranscript;
    this.onSearch = onSearch;
    this.onSelectSearchHit = onSelectSearchHit;
    this.onMountMap = onMountMap;
    this.onFocusMapFeature = onFocusMapFeature;
    this.onPanMap = onPanMap;

    this.bindEvents();
    this.syncOpenUI();
    this.updateTabStyles();
  }

  setTranslator(t) {
    this.t = t;
  }

  resetSearch() {
    this.searchGeneration += 1;
    this.searchQuery = '';
    this.searchResults = [];
    this.searching = false;
    this.searchError = '';
  }

  setTranslator(translate) {
    this.t = translate;
  }

  bindEvents() {
    const sidebar = this.wrapper.querySelector('[data-el="sidebar"]');
    if (!sidebar) return;

    sidebar.addEventListener('keydown', (e) => {
      const tab = e.target.closest('[role="tab"]');
      if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      const tabs = [...sidebar.querySelectorAll('[role="tab"]')];
      const index = tabs.indexOf(tab);
      const next = e.key === 'Home' ? 0
        : e.key === 'End' ? tabs.length - 1
          : (index + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      e.preventDefault();
      this.setTab(tabs[next].dataset.tab);
      tabs[next].focus();
    });

    sidebar.addEventListener('click', (e) => {
      const tabEl = e.target.closest('[data-tab]');
      if (tabEl) {
        this.setTab(tabEl.dataset.tab);
        return;
      }

      const summaryToggle = e.target.closest('[data-action="toggle-summary"]');
      if (summaryToggle) {
        this.summaryExpanded = !this.summaryExpanded;
        const body = sidebar.querySelector('[data-el="summary-body"]');
        if (body) {
          body.classList.toggle('line-clamp-4', !this.summaryExpanded);
        }
        summaryToggle.textContent = this.t(this.summaryExpanded ? 'sidebar.showLess' : 'sidebar.showMore');
        summaryToggle.setAttribute('aria-expanded', String(this.summaryExpanded));
        return;
      }

      const mapFeatBtn = e.target.closest('[data-nav-feature-index]');
      if (mapFeatBtn) {
        const idx = parseInt(mapFeatBtn.dataset.navFeatureIndex, 10);
        const feat = this.currentNavFeatures[idx];
        if (feat) this.onFocusMapFeature(feat);
        return;
      }

      const mapPanBtn = e.target.closest('[data-map-pan]');
      if (mapPanBtn) {
        const directions = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
        const direction = directions[mapPanBtn.dataset.mapPan];
        if (direction) this.onPanMap(...direction);
        return;
      }

      const hitBtn = e.target.closest('[data-search-hit-index]');
      if (hitBtn) {
        const idx = parseInt(hitBtn.dataset.searchHitIndex, 10);
        const hit = this.searchResults[idx];
        if (hit) this.onSelectSearchHit(hit);
        return;
      }

      const canvasBtn = e.target.closest('[data-canvas-index]');
      if (canvasBtn) {
        const start = canvasBtn.dataset.timeStart;
        const end = canvasBtn.dataset.timeEnd;
        this.onSelectCanvas(parseInt(canvasBtn.dataset.canvasIndex, 10),
          {
            ...(start === undefined ? {} : {
              temporal: { start: Number(start), end: end === '' ? null : Number(end) },
            }),
            ...(canvasBtn.dataset.xywh ? {
              exactRegion: canvasBtn.dataset.xywh.split(',').map(Number),
            } : {}),
          });
        return;
      }

      const annoBtn = e.target.closest('[data-anno-focus]');
      if (annoBtn) {
        this.onFocusAnnotation(parseInt(annoBtn.dataset.annoFocus, 10));
        return;
      }
      const baseLayerBtn = e.target.closest('[data-action="show-base-layer"]');
      if (baseLayerBtn) {
        this.onShowBaseLayer();
        return;
      }
      const collectionItem = e.target.closest('[data-sidebar-collection-item]');
      if (collectionItem) {
        this.onSelectCollectionItem(Number(collectionItem.dataset.sidebarCollectionItem));
        return;
      }

      const toggleOverlayBtn = e.target.closest('[data-action="toggle-anno-overlays"]');
      if (toggleOverlayBtn) {
        this.annotationsVisible = !this.annotationsVisible;
        this.onToggleAnnotations(this.annotationsVisible);
        toggleOverlayBtn.textContent = this.t(this.annotationsVisible ? 'sidebar.hideBoxes' : 'sidebar.showBoxes');
        return;
      }

      const copyBtn = e.target.closest('[data-copy-value]');
      if (copyBtn) {
        const text = copyBtn.dataset.copyValue;
        this.onCopyText(text, copyBtn);
        return;
      }

      const downloadBtn = e.target.closest('[data-transcript-url]');
      if (downloadBtn) {
        this.onDownloadTranscript(downloadBtn.dataset.transcriptUrl, this.transcriptBaseUrl, downloadBtn);
      }
    });

    sidebar.addEventListener('submit', async (e) => {
      if (e.target.matches('[data-el="manifest-search-form"]')) {
        e.preventDefault();
        const input = sidebar.querySelector('[data-el="manifest-search-input"]');
        const generation = ++this.searchGeneration;
        this.searchQuery = (input?.value || '').trim();
        this.searchResults = [];
        this.searchError = '';
        if (!this.searchQuery) {
          this.searching = false;
          this.renderSearchTab();
          return;
        }
        this.searching = true;
        this.renderSearchTab();
        try {
          const results = await this.onSearch(this.searchQuery);
          if (generation === this.searchGeneration) this.searchResults = results;
        } catch (error) {
          if (error?.name !== 'AbortError') console.error('IIIF search failed:', error);
          if (generation === this.searchGeneration) {
            this.searchError = error?.name === 'AbortError'
              ? this.t('search.cancelled')
              : this.t('search.failed');
          }
        } finally {
          if (generation === this.searchGeneration) {
            this.searching = false;
            this.renderSearchTab();
          }
        }
      }
    });

    sidebar.addEventListener('change', (e) => {
      if (e.target.matches('[data-el="lang-select"]')) {
        this.selectedLang = e.target.value;
        this.onChangeLanguage(this.selectedLang);
      }
    });
  }

  setOpen(open) {
    const sidebar = this.wrapper.querySelector('[data-el="sidebar"]');
    const restoreFocus = !open && sidebar?.contains(activeElement(this.wrapper));
    this.isOpen = Boolean(open);
    this.syncOpenUI();
    if (restoreFocus) this.wrapper.querySelector('button[data-action="toggle-sidebar"]')?.focus();
  }

  toggle() {
    this.setOpen(!this.isOpen);
  }

  syncOpenUI() {
    const sidebar = this.wrapper.querySelector('[data-el="sidebar"]');
    sidebar?.classList.toggle('hidden', !this.isOpen);

    const toggleBtn = this.wrapper.querySelector('button[data-action="toggle-sidebar"]');
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-expanded', String(this.isOpen));
    }
  }

  setTab(tab) {
    if (!this.availableTabs.includes(tab)) return false;
    this.activeTab = tab;
    this.updateTabStyles();
    this.onTabChange(tab);
    return true;
  }

  updateTabStyles() {
    this.wrapper.querySelectorAll('[data-tab]').forEach((btn) => {
      const active = btn.dataset.tab === this.activeTab;
      btn.setAttribute('aria-selected', String(active));
      btn.tabIndex = active ? 0 : -1;
      if (active) {
        this.wrapper.querySelector('[data-el="sidebar-content"]')?.setAttribute('aria-labelledby', btn.id);
      }
      btn.className = active
        ? 'flex-1 py-2.5 text-center border-b-2 border-purple-600 text-purple-700 dark:text-purple-400 font-semibold transition'
        : 'flex-1 py-2.5 text-center border-b-2 border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition';
    });
  }

  render(
    manifest,
    currentCanvas,
    { manifestUrl = '', modelStats = null, hasRemoteSearch = false, navFeatures = [], mapRaster = null,
      georeferenceOverlays = [], temporal = null, collectionPath = [], activeStructureRegion = null } = {}
  ) {
    const container = this.wrapper.querySelector('[data-el="sidebar-content"]');
    if (!container || !manifest) return;
    const currentFocus = activeElement(this.wrapper);
    const focused = container.contains(currentFocus) ? currentFocus : null;
    const focusAttribute = focused && ['data-el', 'data-action', 'data-canvas-index', 'data-search-hit-index', 'data-nav-feature-index', 'data-anno-focus', 'data-copy-value', 'data-transcript-url']
      .find((attr) => focused.hasAttribute(attr));
    const focusValue = focusAttribute && focused.getAttribute(focusAttribute);

    this.hasRemoteSearch = Boolean(hasRemoteSearch);
    this.activeStructureRegion = activeStructureRegion;
    this.transcriptBaseUrl = manifestUrl || manifest.id || document.baseURI;
    this.currentNavFeatures = Array.isArray(navFeatures) ? navFeatures : [];
    this.currentMapRaster = mapRaster;
    this.currentGeoreferenceOverlays = Array.isArray(georeferenceOverlays) ? georeferenceOverlays : [];

    const notesTab = this.wrapper.querySelector('[data-tab="annotations"]');
    const annoCount = currentCanvas?.annotations?.length || 0;
    if (notesTab) {
      notesTab.textContent = `${this.t('sidebar.notes')}${annoCount > 0 ? ` (${annoCount})` : ''}`;
    }

    const mapTab = this.wrapper.querySelector('[data-tab="map"]');
    if (mapTab) {
      mapTab.textContent =
        `${this.t('sidebar.map')}${this.currentNavFeatures.length > 0 ? ` (${this.currentNavFeatures.length})` : ''}`;
    }

    if (this.activeTab === 'metadata') {
      container.innerHTML = this.renderMetadataTab(manifest, currentCanvas, manifestUrl, modelStats, collectionPath);
    } else if (this.activeTab === 'structures') {
      container.innerHTML = this.renderStructuresTab(manifest.structures, currentCanvas?.index ?? 0, temporal,
        this.activeStructureRegion);
    } else if (this.activeTab === 'annotations') {
      container.innerHTML = this.renderAnnotationsTab(currentCanvas, temporal);
    } else if (this.activeTab === 'search') {
      container.innerHTML = this.buildSearchTabHtml();
    } else if (this.activeTab === 'map') {
      const oldHost = container.querySelector('[data-el="navplace-map-container"]');
      const next = document.createElement('div');
      next.innerHTML = this.renderMapTab();
      const nextHost = next.querySelector('[data-el="navplace-map-container"]');
      if (oldHost && nextHost) {
        const oldContent = oldHost.parentElement;
        const newContent = nextHost.parentElement;
        while (oldHost.nextSibling) oldHost.nextSibling.remove();
        while (nextHost.nextSibling) oldContent.append(nextHost.nextSibling);
      } else {
        container.replaceChildren(...next.childNodes);
      }
      const mapHost = container.querySelector('[data-el="navplace-map-container"]');
      if (mapHost) {
        this.onMountMap(mapHost, {
          type: 'FeatureCollection',
          features: this.currentNavFeatures,
        }, mapRaster, this.currentGeoreferenceOverlays);
      }
    }
    if (focused && !focused.isConnected) {
      const replacement = focused === container ? container
        : focusAttribute && [...container.querySelectorAll(`[${focusAttribute}]`)]
          .find((el) => el.getAttribute(focusAttribute) === focusValue);
      (replacement || this.wrapper.querySelector(`[data-tab="${this.activeTab}"]`))?.focus();
    }
  }

  renderMapTab() {
    const t = this.t;
    if (!this.currentNavFeatures.length && !this.currentMapRaster && !this.currentGeoreferenceOverlays.length) {
      return `<p class="text-slate-500 dark:text-slate-400 italic">${escapeHtml(this.t('sidebar.noMapFeatures'))}</p>`;
    }

    return `
      <div class="space-y-3">
        <div
          data-el="navplace-map-container"
          class="w-full h-72 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950"
        ></div>
        <div role="group" aria-label="${escapeHtml(t('map.panGroup'))}" class="flex items-center gap-1">
          <span class="mr-1">${escapeHtml(t('map.panLabel'))}</span>
          <button type="button" data-map-pan="left" aria-label="${escapeHtml(t('map.panLeft'))}" class="px-2 rounded border border-slate-300 dark:border-slate-700">&larr;</button>
          <button type="button" data-map-pan="up" aria-label="${escapeHtml(t('map.panUp'))}" class="px-2 rounded border border-slate-300 dark:border-slate-700">&uarr;</button>
          <button type="button" data-map-pan="down" aria-label="${escapeHtml(t('map.panDown'))}" class="px-2 rounded border border-slate-300 dark:border-slate-700">&darr;</button>
          <button type="button" data-map-pan="right" aria-label="${escapeHtml(t('map.panRight'))}" class="px-2 rounded border border-slate-300 dark:border-slate-700">&rarr;</button>
        </div>
        <div class="space-y-1.5">
          <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 block">
            ${escapeHtml(t('map.locations', { count: this.currentNavFeatures.length }))}
          </span>
          ${this.currentNavFeatures
            .map((feat, idx) => {
              const title = feat.properties?._title || t('map.locationFallback', { index: idx + 1 });
              const geomType = feat.geometry?.type || 'Feature';
              const cIdx = feat.properties?._canvasIndex;
              return `
                <button
                  type="button"
                  data-nav-feature-index="${idx}"
                  class="w-full text-left px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-purple-500/60 transition flex items-center justify-between gap-2"
                >
                  <span class="truncate font-medium text-slate-800 dark:text-slate-200">${escapeHtml(title)}</span>
                  <span class="text-[10px] font-mono text-slate-600 dark:text-slate-400 shrink-0">
                    ${escapeHtml(geomType)}${typeof cIdx === 'number' ? ` • p.${cIdx + 1}` : ''}${feat.properties?._focusUnavailable ? ` • ${escapeHtml(t('map.regionUnavailable'))}` : ''}
                  </span>
                </button>`;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  renderSearchTab() {
    const container = this.wrapper.querySelector('[data-el="sidebar-content"]');
    if (!container || this.activeTab !== 'search') return;
    const updated = document.createElement('div');
    updated.innerHTML = this.buildSearchTabHtml();
    const results = container.querySelector('[data-el="search-results"]');
    const status = container.querySelector('[data-el="search-status"]');
    if (results) results.innerHTML = updated.querySelector('[data-el="search-results"]').innerHTML;
    if (status) status.textContent = updated.querySelector('[data-el="search-status"]').textContent;
  }

  buildSearchTabHtml() {
    const t = this.t;
    const modeBadge = this.hasRemoteSearch
      ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-mono bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">${escapeHtml(t('search.remoteApi'))}</span>`
      : `<span class="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">${escapeHtml(t('search.localManifest'))}</span>`;

    let resultsHtml = '';
    const status = this.searching ? this.t('search.searchingStatus')
      : this.searchError || (!this.searchQuery ? ''
        : this.t(this.searchResults.length === 1 ? 'search.matchOneStatus' : 'search.matchManyStatus', { count: this.searchResults.length }));
    if (this.searching) {
      resultsHtml = `<p class="text-slate-500 dark:text-slate-400 italic">${escapeHtml(this.t('sidebar.searching'))}</p>`;
    } else if (this.searchError) {
      resultsHtml = `<p class="text-red-700 dark:text-red-300">${escapeHtml(this.searchError)}</p>`;
    } else if (!this.searchQuery) {
      resultsHtml = `<p class="text-slate-500 dark:text-slate-400 text-[11px]">${escapeHtml(this.t('sidebar.searchHelp'))}</p>`;
    } else if (!this.searchResults.length) {
      resultsHtml = `<p class="text-slate-500 dark:text-slate-400 italic">${escapeHtml(this.t('sidebar.noMatches', { query: this.searchQuery }))}</p>`;
    } else {
      const matchCount = this.t(
        this.searchResults.length === 1 ? 'sidebar.matchCount' : 'sidebar.matchesCount',
        { count: this.searchResults.length },
      );
      resultsHtml = `
        <div class="space-y-1.5">
          <div class="text-[10px] font-mono text-slate-600 dark:text-slate-400">${escapeHtml(matchCount)}</div>
          ${this.searchResults
            .map(
              (hit, idx) => `
              <button
                type="button"
                data-search-hit-index="${idx}"
                class="w-full text-left p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-purple-500/60 transition space-y-1"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[10px] font-semibold text-purple-700 dark:text-purple-400 truncate">${escapeHtml(hit.canvasLabel)}</span>
                  <span class="text-[10px] font-mono text-slate-600 dark:text-slate-400 shrink-0">p.${hit.canvasIndex + 1}${hit.xywh ? ` • ${escapeHtml(t('search.box'))}` : ''}</span>
                </div>
                <p class="text-slate-700 dark:text-slate-300 leading-snug line-clamp-3">${escapeHtml(hit.text)}</p>
              </button>`
            )
            .join('')}
        </div>
      `;
    }

    return `
      <div class="space-y-3">
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">${escapeHtml(this.t('sidebar.searchWithin'))}</span>
          ${modeBadge}
        </div>
        <form data-el="manifest-search-form" class="flex items-center gap-1.5">
          <input
            type="search"
            data-el="manifest-search-input"
            aria-label="${escapeHtml(this.t('sidebar.searchManifest'))}"
            value="${escapeHtml(this.searchQuery)}"
            placeholder="${escapeHtml(this.t('sidebar.searchPlaceholder'))}"
            class="w-full px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-hidden focus:ring-1 focus:ring-purple-500"
          />
          <button type="submit" class="px-2.5 py-1.5 text-xs font-medium rounded bg-purple-600 hover:bg-purple-700 text-white transition shrink-0">
            ${escapeHtml(this.t('sidebar.find'))}
          </button>
        </form>
        <div data-el="search-status" role="status" class="sr-only">${escapeHtml(status)}</div>
        <div data-el="search-results">${resultsHtml}</div>
      </div>
    `;
  }

  renderSummaryBlock(summary) {
    if (!summary) return '';
    const sanitized = sanitizeHtml(summary, this.htmlSanitization);
    const isCollapsible =
      this.summaryCollapseLength !== null &&
      getPlainTextLength(sanitized) > this.summaryCollapseLength;
    const clampClass = isCollapsible && !this.summaryExpanded ? 'line-clamp-4' : '';

    return `
      <div class="mt-1">
        <div
          data-el="summary-body"
          class="text-slate-600 dark:text-slate-400 leading-relaxed [&_p]:mb-1.5 [&_p:last-child]:mb-0 ${clampClass}"
        >${sanitized}</div>
        ${
          isCollapsible
            ? `<button
                type="button"
                data-action="toggle-summary"
                aria-expanded="${String(this.summaryExpanded)}"
                class="mt-1 text-[11px] font-medium text-purple-600 dark:text-purple-400 hover:underline"
              >${escapeHtml(this.t(this.summaryExpanded ? 'sidebar.showLess' : 'sidebar.showMore'))}</button>`
            : ''
        }
      </div>
    `;
  }

  renderTranscriptDownload(resource) {
    const text = this.t('sidebar.downloadText');
    return `<button type="button" data-transcript-url="${escapeHtml(resource.id)}" data-transcript-format="${escapeHtml(resource.format)}" aria-label="${escapeHtml(`${text}: ${resource.label}`)}" class="block mt-2 px-2.5 py-1 text-xs font-medium rounded bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 transition disabled:opacity-50 disabled:cursor-wait">${escapeHtml(text)}</button>`;
  }

  renderMetadataTab(manifest, currentCanvas, manifestUrl, modelStats, collectionPath = []) {
    const t = this.t;
    const langSelector =
      manifest.availableLanguages?.length > 1
        ? `<label class="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">${escapeHtml(this.t('sidebar.language'))}</span>
            <select data-el="lang-select" class="px-2 py-0.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">
              ${manifest.availableLanguages
                .map(
                  (lang) =>
                    `<option value="${escapeHtml(lang)}" ${lang === this.selectedLang ? 'selected' : ''}>${escapeHtml(lang.toUpperCase())}</option>`
                )
                .join('')}
            </select>
          </label>`
        : '';

    const metaRows = [...manifest.metadata, ...(currentCanvas?.metadata || [])]
      .map(
        (m) => `
        <div class="border-b border-slate-100 dark:border-slate-800/80 pb-2">
          <dt class="text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">${escapeHtml(m.label)}</dt>
          <dd class="text-slate-800 dark:text-slate-200 mt-0.5 break-words whitespace-pre-line [&_p]:mb-1.5 [&_p:last-child]:mb-0 [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4">${sanitizeHtml(m.value, this.htmlSanitization)}</dd>
        </div>`
      )
      .join('');
    const collection = collectionPath.at(-1);
    const collectionHtml = collection?.items?.length ? `
      <details class="rounded-lg border border-slate-200 dark:border-slate-800" open>
        <summary class="cursor-pointer px-2.5 py-2 text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">${escapeHtml(collection.label)}</summary>
        <div class="space-y-1 p-2">
          ${collection.items.map((item, index) => `
            <button type="button" data-sidebar-collection-item="${index}" class="w-full rounded px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800">
              <strong class="block truncate">${escapeHtml(item.label)}</strong>
              <span class="text-[10px] text-slate-500">${item.kind === 'collection' ? 'Collection' : 'Manifest'}</span>
            </button>`).join('')}
        </div>
      </details>` : '';

    const links = [...(manifest.homepage || []), ...(manifest.seeAlso || [])];
    const linksHtml = links.length
      ? `<div class="space-y-1.5">
          <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 block">${escapeHtml(this.t('sidebar.related'))}</span>
          <div class="flex flex-col gap-1">
            ${links
              .map(
                (l) => `
                <a href="${escapeHtml(l.id)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-cyan-700 dark:text-cyan-400 hover:border-cyan-500/50 transition">
                  <span class="truncate font-medium">${escapeHtml(l.label)}</span>
                  <span aria-hidden="true" class="text-[10px] font-mono text-slate-600 dark:text-slate-400 shrink-0">&nearr;</span>
                </a>`
              )
              .join('')}
          </div>
        </div>`
      : '';
    const renderingsHtml = manifest.rendering?.length
      ? `<div class="space-y-1.5">
          <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 block">Alternative representations</span>
          ${manifest.rendering.map((resource) => `
            <a href="${escapeHtml(resource.id)}" target="_blank" rel="noopener noreferrer" class="flex items-center justify-between gap-2 rounded border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-cyan-700 dark:text-cyan-400">
              <span class="truncate">${escapeHtml(resource.label)}</span>
              ${resource.format ? `<span class="text-[10px] font-mono">${escapeHtml(resource.format)}</span>` : ''}
            </a>
            ${isTextRendering(resource) ? this.renderTranscriptDownload(resource) : ''}`).join('')}
        </div>`
      : '';
    const providersHtml = manifest.provider?.length
      ? `<div class="space-y-2">
          <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 block">Provider</span>
          ${manifest.provider.map((provider) => `
            <div class="flex items-center gap-2 rounded border border-slate-200 dark:border-slate-800 p-2.5">
              ${provider.logo ? `<img src="${escapeHtml(provider.logo)}" alt="" class="h-8 w-8 object-contain">` : ''}
              <div class="min-w-0">
                <strong class="block truncate">${escapeHtml(provider.label)}</strong>
                ${provider.homepage.map((link) =>
                  `<a href="${escapeHtml(link.id)}" target="_blank" rel="noopener noreferrer" class="text-cyan-700 dark:text-cyan-400 underline">${escapeHtml(link.label)}</a>`
                ).join(' ')}
              </div>
            </div>`).join('')}
        </div>`
      : '';

    const sourceUri = manifest.id || manifestUrl;
    const externalViewersHtml = sourceUri && this.externalViewers.length
      ? `<div data-el="external-viewers" class="space-y-1.5">
          <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 block">${escapeHtml(this.t('sidebar.otherTools'))}</span>
          <div class="flex flex-wrap gap-1.5">
            ${this.externalViewers.map(({ label, url }) => `
              <a href="${escapeHtml(url.replaceAll('{manifest}', encodeURIComponent(sourceUri)))}" target="_blank" rel="noopener noreferrer" class="px-2 py-1 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[10px] font-medium text-cyan-700 dark:text-cyan-400 hover:border-cyan-500/50 transition">
                ${escapeHtml(label)} &nearr;
              </a>`).join('')}
          </div>
        </div>`
      : '';

    const diagnosticsHtml = `
      <details class="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-2.5 text-[11px]">
        <summary class="cursor-pointer font-semibold text-slate-600 dark:text-slate-300 select-none">
          ${escapeHtml(this.t('sidebar.technicalDetails'))}
        </summary>
        <div class="mt-2 space-y-2 text-slate-600 dark:text-slate-400">
          <div class="flex items-center justify-between">
            <span>${escapeHtml(this.t('sidebar.presentationApi'))}</span>
            <span class="font-mono">v${escapeHtml(manifest.version)}</span>
          </div>
          ${
            currentCanvas?.image?.serviceProfile
              ? `<div class="flex items-center justify-between gap-2">
                  <span>${escapeHtml(this.t('sidebar.imageService'))}</span>
                  <span class="font-mono truncate max-w-[165px]" title="${escapeHtml(String(currentCanvas.image.serviceProfile))}">${escapeHtml(String(currentCanvas.image.serviceProfile).split('/').pop())}</span>
                </div>`
              : ''
          }
          ${
            modelStats
              ? `<div class="flex items-center justify-between">
                  <span>${escapeHtml(this.t('sidebar.geometry'))}</span>
                  <span class="font-mono">${modelStats.meshes} meshes / ${modelStats.triangles.toLocaleString()} tris</span>
                </div>`
              : ''
          }
          ${
            sourceUri
              ? `<div class="pt-1 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <a href="${escapeHtml(sourceUri)}" target="_blank" rel="noopener noreferrer" class="text-cyan-700 dark:text-cyan-400 hover:underline truncate">${escapeHtml(this.t('sidebar.openJson'))} &nearr;</a>
                  <button type="button" data-copy-value="${escapeHtml(sourceUri)}" class="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 hover:bg-purple-600 hover:text-white text-[10px] font-medium transition shrink-0">
                    ${escapeHtml(this.t('sidebar.copyUri'))}
                  </button>
                </div>`
              : ''
          }
        </div>
      </details>
    `;

    return `
      <div class="space-y-3">
        ${langSelector}
        ${this.showManifestThumbnail && manifest.thumbnail ? `<img src="${escapeHtml(this.resolveUrl(manifest.thumbnail, 'thumbnail'))}" alt="" class="max-h-48 w-full rounded object-contain">` : ''}
        <div>
          <h4 class="text-sm font-bold text-slate-900 dark:text-white">${escapeHtml(manifest.label)}</h4>
          ${this.renderSummaryBlock(manifest.summary)}
        </div>

        ${
          currentCanvas
            ? `<div class="p-2.5 rounded-lg bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/50">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[10px] font-semibold uppercase tracking-wider text-purple-700 dark:text-purple-400">
                    ${escapeHtml(this.t(currentCanvas.kind === 'scene' ? 'sidebar.currentScene' : 'sidebar.currentCanvas'))}
                  </span>
                  ${
                    currentCanvas.kind === 'scene'
                      ? `<span class="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-500/20 text-amber-800 dark:text-amber-300">GLB / 3D</span>`
                      : currentCanvas.kind === 'media'
                        ? `<span class="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-500/20 text-amber-800 dark:text-amber-300">${currentCanvas.media.type === 'video' ? 'VIDEO' : 'AUDIO'}${currentCanvas.media.duration !== null ? ` &bull; ${formatTime(currentCanvas.media.duration)}` : ''}</span>`
                      : ''
                  }
                </div>
                <span class="font-medium text-slate-900 dark:text-slate-100 block mt-0.5">${escapeHtml(currentCanvas.label)}</span>
                ${
                  currentCanvas.image.width && currentCanvas.image.height
                    ? `<span class="block text-[10px] font-mono text-slate-700 dark:text-slate-300 mt-0.5">${currentCanvas.image.width} &times; ${currentCanvas.image.height} px</span>`
                    : ''
                }
              </div>`
            : ''
        }

        ${metaRows ? `<dl class="space-y-2.5">${metaRows}</dl>` : ''}
        ${collectionHtml}
        ${(currentCanvas?.media?.renderings || []).some(isTextRendering) ? `
          <div class="space-y-2">
            ${currentCanvas.media.renderings.filter(isTextRendering).map((resource) => {
              const transcript = currentCanvas.transcripts?.find((item) => item.id === resource.id);
              return `<div>
                ${transcript ? `<details class="iiif-sidebar-transcript">
                  <summary>${escapeHtml(transcript.label || 'Transcript')}</summary>
                  <div>${escapeHtml(transcript.text)}</div>
                </details>` : `<span>${escapeHtml(resource.label)}</span>`}
                ${this.renderTranscriptDownload(resource)}
              </div>`;
            }).join('')}
          </div>` : ''}
        ${linksHtml}
        ${renderingsHtml}
        ${providersHtml}
        ${externalViewersHtml}

        ${
          manifest.attribution
            ? `<div class="p-2.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400">
                <strong class="block text-slate-700 dark:text-slate-300 mb-0.5">${escapeHtml(this.t('sidebar.attribution'))}</strong>
                <div>${sanitizeHtml(manifest.attribution, this.htmlSanitization)}</div>
              </div>`
            : ''
        }

        ${
          manifest.rights
            ? `<div>
                <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 block">${escapeHtml(this.t('sidebar.rights'))}</span>
                <a href="${escapeHtml(manifest.rights)}" target="_blank" rel="noopener noreferrer" class="text-cyan-700 dark:text-cyan-400 hover:underline break-all">${escapeHtml(manifest.rights)}</a>
              </div>`
            : ''
        }

        ${diagnosticsHtml}
      </div>
    `;
  }

  renderStructuresTab(structures, activeCanvasIndex, temporal = null, activeStructureRegion = null) {
    if (!structures.length) {
      return `<p class="text-slate-500 dark:text-slate-400 italic">${escapeHtml(this.t('sidebar.noStructures'))}</p>`;
    }

    const renderNodes = (nodes, depth = 0) =>
      nodes
        .map((s) => {
          if (s.noNav) return '';
          const regionMatches = (region) =>
            activeStructureRegion?.canvasIndex === activeCanvasIndex &&
            Array.isArray(region) && Array.isArray(activeStructureRegion.xywh) &&
            region.length === 4 &&
            region.every((value, index) => value === activeStructureRegion.xywh[index]);
          const isCurrent = s.canvasIndex === activeCanvasIndex &&
            (!s.temporal || (temporal?.start === s.temporal.start && temporal?.end === s.temporal.end)) &&
            (!s.xywh || regionMatches(s.xywh));
          const padLeft = 10 + depth * 14;
          const childHtml = s.children?.length ? renderNodes(s.children, depth + 1) : '';
          return `
            <button
              type="button"
              data-canvas-index="${s.canvasIndex}"
              ${s.temporal ? `data-time-start="${s.temporal.start}" data-time-end="${s.temporal.end ?? ''}"` : ''}
              ${s.xywh ? `data-xywh="${s.xywh.join(',')}"` : ''}
              ${isCurrent ? 'aria-current="true"' : ''}
              style="padding-left: ${padLeft}px;"
              class="w-full text-left pr-2.5 py-2 rounded-md transition flex items-center justify-between gap-2 ${
                isCurrent
                  ? `bg-purple-600 text-white font-semibold${regionMatches(s.xywh) ? ' border-2 border-amber-500' : ''}`
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
              }"
            >
              <span class="flex min-w-0 items-center gap-2">
                ${s.thumbnail ? `<img src="${escapeHtml(s.thumbnail)}" alt="" class="h-10 w-16 shrink-0 rounded object-cover">` : ''}
                <span class="truncate">${depth > 0 ? '&rdsh; ' : ''}${escapeHtml(s.label)}</span>
              </span>
              <span class="text-[10px] font-mono shrink-0">${s.thumbnail ? '' : `p.${s.canvasIndex + 1}`}${s.temporal ? ` ${s.thumbnail ? '' : '&bull; '}${formatTime(s.temporal.start)}` : ''}</span>
            </button>
            ${childHtml}
            ${s.targets?.length > 1 ? s.targets.map((target, targetIndex) => `
              <button type="button" data-canvas-index="${target.canvasIndex}"
                ${target.temporal ? `data-time-start="${target.temporal.start}" data-time-end="${target.temporal.end ?? ''}"` : ''}
                ${target.xywh ? `data-xywh="${target.xywh.join(',')}"` : ''}
                ${regionMatches(target.xywh) && target.canvasIndex === activeCanvasIndex ? 'aria-current="true"' : ''}
                style="padding-left: ${padLeft + 14}px"
                class="w-full rounded-md py-1 pr-2.5 text-left text-xs ${
                  regionMatches(target.xywh) && target.canvasIndex === activeCanvasIndex
                    ? 'border-2 border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-300 font-semibold'
                    : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                }">
                ↳ Part ${targetIndex + 1} · p.${target.canvasIndex + 1}
              </button>`).join('') : ''}`;
        })
        .join('');

    return `<div class="space-y-1">${renderNodes(structures)}</div>`;
  }

  renderAnnotationsTab(currentCanvas, temporal = null) {
    const t = this.t;
    const annos = currentCanvas?.annotations || [];
    if (!annos.length) {
      return `<p class="text-slate-500 dark:text-slate-400 italic">${escapeHtml(this.t('sidebar.noNotes'))}</p>`;
    }

    const hasBoxes = annos.some((a) =>
      (Array.isArray(a.xywh) && a.xywh.length === 4) || Array.isArray(a.polygon));
    const toolbar = hasBoxes
      ? `<div class="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
          <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">${escapeHtml(this.t('sidebar.regionOverlays'))}</span>
          <button type="button" data-action="toggle-anno-overlays" class="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 dark:bg-slate-800 hover:bg-purple-600 hover:text-white transition">
            ${escapeHtml(this.t(this.annotationsVisible ? 'sidebar.hideBoxes' : 'sidebar.showBoxes'))}
          </button>
        </div>`
      : '';

    const grouped = new Map();
    for (const annotation of annos) {
      const key = annotation.collectionId || '';
      if (!grouped.has(key)) grouped.set(key, {
        label: annotation.collectionLabel || '',
        annotations: [],
      });
      grouped.get(key).annotations.push(annotation);
    }
    const renderAnnotation = (a) => {
      const idx = annos.indexOf(a);
      return `
        <div class="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5${a.bodyStyleClass ? ` ${escapeHtml(a.bodyStyleClass)}` : ''}">
          <span class="iiif-annotation-flag${a.targetStyleClass ? ` ${escapeHtml(a.targetStyleClass)}` : ''}" aria-hidden="true"></span>
          <div class="flex items-center justify-between gap-2">
            <span class="inline-block px-1.5 py-0.5 rounded text-[10px] font-mono bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/20">${escapeHtml(a.motivation)}</span>
            ${a.temporal ? `<button type="button" data-anno-focus="${idx}" class="text-[10px] font-mono text-purple-600 dark:text-purple-400 hover:underline">${escapeHtml(t('annotations.goToTime', { time: formatTime(a.temporal.start) }))}</button>`
              : a.xywh || a.polygon ? `<button type="button" data-anno-focus="${idx}" class="text-[10px] font-mono text-purple-600 dark:text-purple-400 hover:underline">${escapeHtml(a.layerId ? this.t('curtain.showAnnotationLayer') : this.t('sidebar.zoomRegion'))} &rarr;</button>` : ''}
          </div>
          ${a.imageUrl ? `<img src="${escapeHtml(a.imageUrl)}" alt="${escapeHtml(a.text || 'Annotation image')}" class="max-h-64 w-full rounded object-contain">` : ''}
          ${a.externalLink ? `<a href="${escapeHtml(a.externalLink)}" target="_blank" rel="noopener noreferrer" class="text-[10px] font-semibold text-purple-600 dark:text-purple-400 underline">Open external resource ↗</a>` : ''}
          ${a.manifestLink ? `<a href="${escapeHtml(a.manifestLink)}" target="_blank" rel="noopener noreferrer" class="text-[10px] font-semibold text-purple-600 dark:text-purple-400 underline">Open containing manifest ↗</a>` : ''}
          ${a.text ? `<div class="text-slate-800 dark:text-slate-200 leading-relaxed">${sanitizeHtml(a.text, this.htmlSanitization)}</div>` : ''}
          ${a.layerId ? `<button type="button" data-action="show-base-layer" class="text-[10px] font-semibold text-purple-600 dark:text-purple-400 underline">${escapeHtml(this.t('curtain.showBaseLayer'))}</button>` : ''}
          ${a.geographicRegion ? `<button type="button" data-anno-focus="${idx}" class="text-[10px] font-semibold text-green-700 dark:text-green-400 underline">Show map region on image</button>` : ''}
          ${a.linkTarget ? `<button type="button" data-anno-focus="${idx}" class="text-[10px] font-semibold text-purple-600 dark:text-purple-400 underline">Open linked canvas →</button>` : ''}
        </div>`;
    };

    const groupedHtml = [...grouped.values()].map((group) =>
      group.label
        ? `<details class="rounded-lg border border-slate-200 p-2 dark:border-slate-700" open>
            <summary class="cursor-pointer text-xs font-bold">${escapeHtml(group.label)} <span class="font-normal text-slate-500">(${group.annotations.length})</span></summary>
            <div class="mt-2 space-y-2.5">${group.annotations.map(renderAnnotation).join('')}</div>
          </details>`
        : group.annotations.map(renderAnnotation).join('')
    ).join('');

    return `
      <div class="space-y-2.5">
        ${toolbar}
        ${groupedHtml}
      </div>
    `;
  }
}