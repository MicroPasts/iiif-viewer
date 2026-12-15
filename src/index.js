import viewerStyles from './style.css?inline';
import './legacy-style.css';
import {
  parseIIIFManifest,
  parseAnnotationItems,
  parseGeographicAnnotations,
  parseGeoreferenceAnnotations,
  georeferenceAnnotationToManifest,
  isGeoreferenceAnnotation,
  normalizeNavPlace,
  extractLangValue,
  isIIIFCollection,
  parseIIIFCollection,
  annotationTextForLanguage,
  parseCaptionTracks,
} from './parser.js';
import {
  affineMapCorners,
  normalizeImageApiGeoreference,
  normalizeSvgGeoreference,
} from './georeference.js';
import { UrlResolver } from './url-resolver.js';
import { parseTimelineItems } from './nav-date.js';
import { FullscreenController } from './fullscreen-controller.js';
import { OsdController } from './osd-controller.js';
import { SidebarPanel, configureExternalViewers } from './sidebar.js';
import { Filmstrip } from './filmstrip.js';
import { ManifestSearchController } from './search-controller.js';
import { renderShell } from './template.js';
import {
  BUILTIN_LOCALES,
  BUILTIN_VIEWER_LOCALES,
  IIIF_VIEWER_LOCALE_STORAGE_KEY,
  IIIF_LOCALE_STORAGE_KEY,
  IIIF_VIEWER_LOCALE_CHANGE_EVENT,
  registerLocale,
  getRegisteredLocales,
  normalizeLocaleCode,
  detectBrowserLocale,
  getLocaleInfo,
  getLocaleDirection,
  resolveMessages,
  formatMessage,
  createTranslator,
  localizeDOM,
} from './i18n/index.js';
import { InspectionTools } from './inspection-tools.js';
import {
  AnnotationEditor,
  configureAnnotate,
  createW3CAnnotation,
  parseW3CAnnotation,
  createW3CAnnotationPage,
  IIIF_VIEWER_ANNOTATION_CREATE_EVENT,
  IIIF_VIEWER_ANNOTATION_UPDATE_EVENT,
  IIIF_VIEWER_ANNOTATION_DELETE_EVENT,
  IIIF_VIEWER_ANNOTATION_SELECT_EVENT,
} from './annotation-editor.js';
import { ImageDownload, configureImageDownload } from './image-download.js';
import { JsonInspector } from './json-inspector.js';
import { configurePermalink, parsePermalink, serializePermalink } from './permalink.js';
import { SidebarResizer } from './sidebar-resizer.js';
import { configureSidebarTabs } from './sidebar-tabs.js';
import { SideBySide } from './side-by-side.js';
import { activeElement } from './focus.js';
import { MediaStage } from './media-stage.js';
import { AuthPrompt } from './auth-prompt.js';
import { ImageAccess } from './image-access.js';
import { inspectMediaAccess, inspectMediaFailure } from './media-access.js';
import { manifestReplacement, fetchManifestReplacement } from './manifest-access.js';
import { CollectionBrowser } from './collection-browser.js';
import { Timeline } from './timeline.js';
import { TimelineScrubber } from './timeline-scrubber.js';
import { configureKiosk, KioskController } from './kiosk-controller.js';
import { sanitizeAnnotationCss } from './sanitize.js';
import { resolveContentState } from './content-state.js';
import { TimedImageStage } from './timed-image-stage.js';
import { readTranscriptText } from './transcript-text.js';

function extractDroppedManifestUrl(dataTransfer) {
  if (!dataTransfer) return null;
  const plain = (dataTransfer.getData('text/plain') || '').trim();
  const uriList = (dataTransfer.getData('text/uri-list') || '').trim();

  if (plain.startsWith('{')) {
    try {
      const parsed = JSON.parse(plain);
      const target = Array.isArray(parsed.target) ? parsed.target[0] : parsed.target;
      const partOf = Array.isArray(target?.partOf) ? target.partOf[0] : target?.partOf;
      if (partOf?.id && /^https?:\/\//i.test(partOf.id)) return partOf.id;
      if (target?.id && /manifest/i.test(target.id)) return target.id;
    } catch {
      // Not JSON
    }

  }

  for (const candidate of [plain, uriList.split('\n')[0]?.trim()]) {
    if (!candidate) continue;
    try {
      const u = new URL(candidate);
      const manifestParam = u.searchParams.get('manifest');
      if (manifestParam && /^https?:\/\//i.test(manifestParam)) return manifestParam;
      if (/^https?:$/i.test(u.protocol)) return candidate;
    } catch {
      // Not a valid URL
    }
  }
  return null;
}

function configureLogo(logo) {
  if (logo == null) return null;
  if (typeof logo !== 'object' || Array.isArray(logo) ||
      typeof logo.src !== 'string' || !logo.src.trim() ||
      (logo.alt !== undefined && typeof logo.alt !== 'string')) {
    throw new TypeError('logo must be an object with a non-empty src and an optional string alt.');
  }
  return { src: logo.src, alt: logo.alt ?? '' };
}

function configureMapRaster(raster) {
  if (raster == null) return null;
  const coordinates = raster.coordinates;
  if (typeof raster !== 'object' || Array.isArray(raster) ||
      typeof raster.canvasId !== 'string' || !raster.canvasId.trim() ||
      typeof raster.url !== 'string' || !raster.url.trim() ||
      !Array.isArray(coordinates) || coordinates.length !== 4 ||
      !coordinates.every((point) => Array.isArray(point) && point.length === 2 &&
        point.every(Number.isFinite) && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 85.051129) ||
      (raster.attribution !== undefined && typeof raster.attribution !== 'string') ||
      (raster.opacity !== undefined && (!Number.isFinite(raster.opacity) || raster.opacity < 0 || raster.opacity > 1))) {
    throw new TypeError('mapRaster requires a canvasId, image url, four [longitude, latitude] corners, optional text attribution and an opacity between 0 and 1.');
  }

  return { canvasId: raster.canvasId, url: raster.url, coordinates: coordinates.map((point) => [...point]),
    opacity: raster.opacity ?? 0.7, attribution: raster.attribution };
}

function configureBaseMaps(baseMaps) {
  if (baseMaps == null) return [];
  if (!Array.isArray(baseMaps) || !baseMaps.length ||
      !baseMaps.every((baseMap) => baseMap && typeof baseMap.label === 'string' &&
        baseMap.label.trim() && (typeof baseMap.style === 'string' || typeof baseMap.style === 'object'))) {
    throw new TypeError('baseMaps must be a non-empty array of { label, style } entries.');
  }
  return baseMaps.map(({ label, style }) => ({ label, style }));
}

const IMAGE_FILTER_CONTROLS = [
  'brightness', 'contrast', 'saturation', 'hue', 'sepia', 'blur',
  'opacity', 'gamma', 'sharpen', 'grayscale', 'invert',
];

function configureImageFilters(option) {
  if (option === undefined || option === true) return [...IMAGE_FILTER_CONTROLS];
  if (option === false) return [];
  if (!option || typeof option !== 'object' || Array.isArray(option) ||
      !Array.isArray(option.controls) || !option.controls.length ||
      option.controls.some((control) => !IMAGE_FILTER_CONTROLS.includes(control)) ||
      new Set(option.controls).size !== option.controls.length) {
    throw new TypeError(`imageFilters must be false, true, or an object with unique controls from: ${IMAGE_FILTER_CONTROLS.join(', ')}.`);
  }

  return [...option.controls];
}

function configureHtmlSanitization(policy) {
  const value = policy ?? 'medium';
  if (!['aggressive', 'medium', 'relaxed'].includes(value)) {
    throw new TypeError('htmlSanitization must be aggressive, medium, or relaxed.');
  }
  return value;
}

/** IIIF viewer. Public API types are maintained in declarations/iiif-viewer.js. */
export class IIIFViewer {
  /**
   * @param {string | HTMLElement} target
   * @param {import('../declarations/iiif-viewer.js').IIIFViewerOptions} [options]
   */
  constructor(target, options = {}) {
    this.container = typeof target === 'string' ? document.querySelector(target) : target;
    if (!this.container) {
      throw new Error('IIIFViewer: Target container element not found.');
    }

    const defaultSidebarOpen =
      typeof window !== 'undefined' ? window.innerWidth >= 768 : true;
    const initialLocale = options.locale === 'auto' || options.locale == null
      ? detectBrowserLocale()
      : (normalizeLocaleCode(options.locale) ?? 'en');
    const initialDir = getLocaleDirection(initialLocale);

    const locale = initialLocale;
    this.options = {
      manifestUrl: options.manifestUrl || options.url || '',
      contentState: options.contentState || null,
      manifest: options.manifest || options.data || null,
      proxyUrl: options.proxyUrl || '',
      assetProxyUrl: options.assetProxyUrl || '',
      proxyRoutes: options.proxyRoutes || null,
      dracoDecoderPath: options.dracoDecoderPath || undefined,
      mapStyle: options.mapStyle || undefined,
      baseMaps: configureBaseMaps(options.baseMaps),
      mapRaster: configureMapRaster(options.mapRaster),
      theme: options.theme || 'dark',
      themeVars: options.themeVars ?? {},
      logo: configureLogo(options.logo),
      manifestThumbnail: options.manifestThumbnail ?? false,
      language: options.language || locale,
      locale,
      messages: options.messages ?? {},
      showLocaleToggle: options.showLocaleSelector ?? options.showLocaleToggle ?? true,
      minimalControls: Boolean(options.minimalControls),
      annotate: configureAnnotate(options.annotate),
      showUrlInput: options.minimalControls ? false : (options.showUrlInput ?? true),
      allowManifestDrop: options.allowManifestDrop ?? true,
      showSidebar: options.minimalControls ? false : (options.showSidebar ?? defaultSidebarOpen),
      resizableSidebar: options.resizableSidebar ?? false,
      sidebarTabs: configureSidebarTabs(options.sidebarTabs),
      summaryCollapseLength: options.summaryCollapseLength ?? 300,
      htmlSanitization: configureHtmlSanitization(options.htmlSanitization),
      physicalRuler: options.physicalRuler ?? false,
      layersCurtain: options.layersCurtain ?? false,
      sideBySide: options.sideBySide ?? false,
      measurement: options.measurement ?? false,
      imageFilters: configureImageFilters(options.imageFilters),
      inspector: options.inspector ?? false,
      timeline: options.timeline ?? false,
      persistCanvasTransform: options.persistCanvasTransform ?? false,
      permalink: configurePermalink(options.permalink),
      imageDownload: configureImageDownload(options.imageDownload),
      transcripts: options.transcripts ?? false,
      externalViewers: configureExternalViewers(options.externalViewers),
      height: options.height || '680px',
      initialCanvas: options.initialCanvas ?? 0,
      hasExplicitInitialCanvas: Object.hasOwn(options, 'initialCanvas'),
      kiosk: configureKiosk(options.kiosk),
      fetchOptions: options.fetchOptions || {},
      onSelectScene: options.onSelectScene || null,
      onManifestLoad: options.onManifestLoad || null,
      onCanvasChange: options.onCanvasChange || null,
      onSelectLocation: options.onSelectLocation || null,
      onCompareChange: options.onCompareChange || null,
      onAuthChange: options.onAuthChange || null,
      onLocaleChange: options.onLocaleChange || null,
    };

    this.messages = resolveMessages(initialLocale, this.options.messages);
    this._translator = createTranslator(initialLocale, this.options.messages);

    this.state = {
      theme: this.options.theme,
      locale: this.options.locale,
      dir: initialDir,
      language: this.options.language,
      currentUrl: this.options.manifestUrl,
      manifest: null,
      rawManifest: null,
      canvasIndex: this.options.initialCanvas,
      modelStats: null,
    };

    this.resolver = new UrlResolver({
      proxyUrl: this.options.proxyUrl,
      assetProxyUrl: this.options.assetProxyUrl,
      proxyRoutes: this.options.proxyRoutes,
    });

    this.searchController = new ManifestSearchController({
      resolveUrl: (u, t) => this.resolveUrl(u, t),
      fetchOptions: this.options.fetchOptions,
    });

    this.fetchAbortController = null;
    this.selectedImageIds = new WeakMap();
    this.collectionPath = [];
    this.activeStructureRegion = null;
    this.collectionTimelineSelections = new WeakMap();
    this.activeModelViewer = null;
    this.activeNavMap = null;

    this.mount();
    if (this.options.kiosk) this.kiosk = new KioskController(this, this.options.kiosk);

    let restored = null;
    const contentState = new URL(window.location.href).searchParams.get('iiif-content') ||
      this.options.contentState;
    try {
      if (this.options.permalink && !this.kiosk?.active) restored = parsePermalink(window.location.href, this.options.permalink.prefix);
    } catch (error) {
      this.setError(`Invalid permalink: ${error.message}`);
      return;
    }
    if (contentState) {
      this.applyContentState(contentState).catch((error) => this.setError(`Invalid Content State: ${error.message}`));
    } else if (restored) {
      this.loadManifest(restored.manifest, { permalinkState: restored });
    } else if (this.options.manifest) {
      this.setManifest(this.options.manifest);
    } else if (this.options.manifestUrl) {
      this.loadManifest(this.options.manifestUrl);
    }
  }

  async applyContentState(value) {
      const targets = await resolveContentState(value, (url, options) => fetch(this.resolveUrl(url, 'annotation'), options));
      if (!targets.length) return;
      const primary = targets[0];
      await this.loadManifest(primary.manifestUrl);
      const primaryIndex = primary.canvasId
        ? this.state.manifest.canvases.findIndex((canvas) => canvas.id.split('#')[0] === primary.canvasId.split('#')[0])
        : -1;
      if (primaryIndex >= 0) await this.goToCanvas(primaryIndex, { exactRegion: primary.xywh });
      if (targets.length > 1) {
        this.options.sideBySide = true;
        if (!this.comparison) this.comparison = new SideBySide(this);
        const secondary = targets[1];
        await this.comparison.loadManifest(secondary.manifestUrl);
        const secondaryIndex = secondary.canvasId
          ? this.comparison.manifest.canvases.findIndex((canvas) => canvas.id.split('#')[0] === secondary.canvasId.split('#')[0])
          : -1;
        if (secondaryIndex >= 0) this.comparison.selectCanvas(secondaryIndex, { exactRegion: secondary.xywh });
        this.comparison.setActivePane('secondary');
    }
  }

  resolveUrl(url, resourceType = 'asset') {
    return this.resolver.resolve(url, resourceType);
  }

  setThemeVars(vars) {
    if (!vars || typeof vars !== 'object' || Array.isArray(vars)) {
      throw new TypeError('themeVars must be an object of --iiif-* CSS custom properties.');
    }
    for (const [name, value] of Object.entries(vars)) {
      if (!/^--iiif-[a-z][a-z0-9-]*$/.test(name) ||
          (value !== null && typeof value !== 'string')) {
        throw new TypeError('themeVars keys must be --iiif-* custom properties with string or null values.');
      }
    }
    for (const [name, value] of Object.entries(vars)) {
      if (value === null) this.container.style.removeProperty(name);
      else this.container.style.setProperty(name, value);
    }
  }

  setProxyRoutes(proxyRoutes) {
    this.options.proxyRoutes = proxyRoutes;
    this.resolver.setProxyRoutes(proxyRoutes);
    this.renderCollection();
    if (this.state.manifest) {
      if (!this.options.minimalControls) this.filmstrip.render(this.state.manifest.canvases, (u, t) => this.resolveUrl(u, t));
      this.goToCanvas(this.state.canvasIndex);
      if (this.comparison) this.comparison.selectCanvas(this.comparison.index);
    }
  }

  mount() {
    this.setThemeVars(this.options.themeVars);
    this.shadowRoot = this.container.shadowRoot ?? this.container.attachShadow({ mode: 'open' });
    this.styleElement = document.createElement('style');
    this.styleElement.textContent = viewerStyles;
    this.wrapper = document.createElement('div');
    this.wrapper.className = this.state.theme === 'dark' ? 'iiif-theme dark' : 'iiif-theme';
    this.wrapper.lang = this.state.locale;
    this.wrapper.dir = getLocaleDirection(this.state.locale);
    this.translate = (key, params) => this.t(key, params);
    this.wrapper.innerHTML = renderShell({
      showUrlInput: this.options.showUrlInput,
      logo: this.options.logo,
      allowManifestDrop: this.options.allowManifestDrop,
      currentUrl: this.state.currentUrl,
      height: this.options.height,
      inspector: this.options.inspector,
      permalink: Boolean(this.options.permalink),
      resizableSidebar: this.options.resizableSidebar,
      sidebarTabs: this.options.sidebarTabs,
      sideBySide: this.options.sideBySide,
      timeline: this.options.timeline,
      imageFilters: this.options.imageFilters,
      minimalControls: this.options.minimalControls,
      annotate: Boolean(this.options.annotate),
      locale: this.state.locale,
      locales: getRegisteredLocales(),
      showLocaleToggle: this.options.showLocaleToggle,
      htmlSanitization: this.options.htmlSanitization,
      resolveUrl: (url, type) => this.resolveUrl(url, type),
      translate: this.translate,
    });
    localizeDOM(this.wrapper, this.translate);

    this.shadowRoot.append(this.styleElement, this.wrapper);
    this.setTheme(this.state.theme);
    this.authTokens = new Map();
    this.georeferenceView = 'image';
    this.georeferenceMapState = null;
    this.authPrompt = new AuthPrompt(this);
    this.mediaAuthPrompt = new AuthPrompt(this, { resourceType: 'media' });
    this.imageAccess = new ImageAccess(this);

    this.osdController = new OsdController(
      this.wrapper.querySelector('[data-el="osd-container"]'),
      {
        onTransformChange: () => this.syncTransformUI(),
        onAnnotationClick: (annotation) => {
          const linkedIndex = annotation?.linkTarget
            ? this.state.manifest?.canvases.findIndex((canvas) =>
              canvas.id.split('#')[0] === annotation.linkTarget.split('#')[0])
            : -1;
          if (linkedIndex >= 0) {
            void this.goToCanvas(linkedIndex);
            return;
          }
          this.comparison?.setActivePane('primary');
          if (!this.sidebar.availableTabs.includes('annotations')) return;
          this.sidebar.setOpen(true);
          this.sidebar.setTab('annotations');
          this.renderSidebar();
        },
      }
    );

    this.createInspectionTools();
    if (this.options.annotate) {
      this.annotationEditor = new AnnotationEditor(this.wrapper, this.osdController.osd, this.options.annotate, {
        container: this.container,
        t: this.translate,
      });
    }
    if (this.options.inspector) this.jsonInspector = new JsonInspector(this.wrapper);
    if (this.options.imageDownload) {
      this.imageDownload = new ImageDownload(this.wrapper, this.osdController, this.options.imageDownload, {
        resolveUrl: (url, type) => this.resolveUrl(url, type),
        getLayers: () => this.inspectionTools?.getVisibleLayers() ?? (this.inspectionTools?.curtainEnabled ? null : []),
        getRights: () => this.state.manifest?.rights,
        closeInspection: () => {
          this.inspectionTools?.closePanels();
          this.wrapper.querySelector('[data-el="filter-bar"]')?.classList.add('hidden');
          this.wrapper.querySelector('[data-action="toggle-filters"]')?.setAttribute('aria-expanded', 'false');
        },
      });
    }

    this.sidebar = new SidebarPanel(this.wrapper, {
      isOpen: this.options.showSidebar,
      summaryCollapseLength: this.options.summaryCollapseLength,
      externalViewers: this.options.externalViewers,
      showManifestThumbnail: this.options.manifestThumbnail,
      translate: this.translate,
      locale: this.state.locale,
      htmlSanitization: this.options.htmlSanitization,
      resolveUrl: (url, type) => this.resolveUrl(url, type),
      onShowBaseLayer: () => this.inspectionTools?.showBaseLayer(),
      onSelectCollectionItem: (index) => this.selectCollectionItem(index),
      onTabChange: () => {
        if (this.sidebar.activeTab !== 'map') {
          this.destroyNavMap();
        }
        this.renderSidebar();
      },
      onSelectCanvas: (idx, options) => this.goToActiveCanvas(idx, options),
      onFocusAnnotation: (annoIdx) => {
        const { manifest, index, controller } = this.getActivePane();
        const current = manifest?.canvases[index];
        const geographicAnnotations = (current?.geographicAnnotations || []).map((annotation) => ({
          id: annotation.id,
          motivation: 'geographic',
          text: extractLangValue(annotation.feature?.properties?.label, this.state.language) || 'Geographic annotation',
          xywh: annotation.xywh,
          canvasSize: { width: current.canvasWidth, height: current.canvasHeight },
          geographicRegion: true,
        }));
        const canvasAnnotations = [
          ...(current?.annotations || []),
          ...geographicAnnotations,
          ...(current?.layers || []).flatMap((layer) => layer.annotations || []),
        ];
        const anno = canvasAnnotations[annoIdx];
        if (anno?.layerId) this.inspectionTools?.showLayerForAnnotation(anno);
        if (anno?.geographicRegion) {
          controller.setGeographicRegion?.({
            xywh: anno.xywh,
            canvasSize: anno.canvasSize,
          });
        }
        if (anno?.linkTarget) {
          const linkedIndex = manifest.canvases.findIndex((canvas) => canvas.id === anno.linkTarget);
          if (linkedIndex >= 0) return this.goToActiveCanvas(linkedIndex);
        }
        if (anno?.temporal) {
          const targetId = typeof anno.target === 'string' ? anno.target.split('#')[0] : '';
          const targetIndex = manifest.canvases.findIndex((canvas) => canvas.id.split('#')[0] === targetId);
          this.goToActiveCanvas(targetIndex < 0 ? index : targetIndex, { temporal: anno.temporal });
        } else if (anno) controller.focusAnnotation(anno);
      },
      onToggleAnnotations: (visible) => this.getActivePane().controller.setAnnotationsVisible(visible),
      onChangeLanguage: (lang) => this.setLanguage(lang),
      onCopyText: (text, btn) => this.copyToClipboard(text, btn),
      onDownloadTranscript: (url, base, button) => this.downloadTranscript(url, base, button),
      onSearch: (q) => {
        const { manifest, search } = this.getActivePane();
        return search.search(q, manifest);
      },
      onSelectSearchHit: (hit) => this.goToActiveCanvas(hit.canvasIndex, { focusRegion: hit.xywh, temporal: hit.temporal }),
      onMountMap: (hostEl, featureCollection, raster, georeferences) =>
        this.mountNavMap(hostEl, featureCollection, raster, georeferences),
      onPanMap: (x, y) => this.activeNavMap?.panBy(x, y),
      onFocusMapFeature: (feat) => {
        this.activeNavMap?.focusFeature?.(feat);
        this.selectLocation(feat, true);
      },
    });

    this.collectionBrowser = new CollectionBrowser(this.wrapper, {
      onSelect: (index) => this.selectCollectionItem(index),
      timeline: this.options.timeline,
      translate: this.translate,
      onNavigate: (depth) => {
        this.fetchAbortController?.abort();
        this.authPrompt.clear();
        this.setLoading(false);
        this.collectionPath = this.collectionPath.slice(0, depth + 1);
        this.setError(null);
        this.renderCollection(true);
      },
    });

    if (this.options.timeline) {
      const TimelineComponent = this.options.timeline === 'scrubber' ? TimelineScrubber : Timeline;
      this.canvasTimeline = new TimelineComponent(this.wrapper.querySelector('[data-el="canvas-timeline"]'),
        (index) => this.goToCanvas(index), { t: (key, params) => this.t(key, params) });
      this.timelineHost = this.options.timeline === 'scrubber'
        ? this.wrapper.querySelector('[data-el="timeline-overlay"]') : this.canvasTimeline.host;
      if (this.options.timeline === 'scrubber') {
        this.collectionTimeline = new TimelineScrubber(this.wrapper.querySelector('[data-el="collection-timeline"]'),
          (index) => this.selectCollectionItem(index), {
            collection: true,
            t: (key, params) => this.t(key, params),
            onPreview: (index) => {
              const collection = this.collectionPath.at(-1);
              if (collection) this.collectionTimelineSelections.set(collection.raw, index);
            },
          });
      }
      this.timelineHost.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        this.setTimelineOpen(false);
        this.wrapper.querySelector('[data-action="toggle-timeline"]').focus();
      });
    }

    if (this.options.resizableSidebar) {
      this.sidebarResizer = new SidebarResizer(this.wrapper, () => this.handleViewportResize());
    }

    this.filmstrip = new Filmstrip(this.wrapper, {
      onSelectCanvas: (idx) => this.goToCanvas(idx),
    });

    this.fullscreen = new FullscreenController(this.wrapper, {
      height: this.options.height,
      host: this.container,
      onResize: () => this.handleViewportResize(),
    });

    this.bindEvents();
  }

  createInspectionTools() {
    if (!this.options.physicalRuler && !this.options.layersCurtain && !this.options.measurement) return;
    this.inspectionTools = new InspectionTools(this.wrapper, this.osdController.osd, {
      ruler: this.options.physicalRuler,
      curtain: this.options.layersCurtain,
      measurement: this.options.measurement,
      resolveUrl: (url, type) => this.resolveUrl(url, type),
      translate: this.translate,
      onVisibleLayersChange: (layers) => {
        this.activeLayerIds = layers.map((layer) => layer.id).filter(Boolean);
        const { manifest, index } = this.getActivePane();
        const currentCanvas = manifest?.canvases[index];
        const layerAnnotations = (currentCanvas?.layers || []).flatMap((layer) =>
          layer.annotations || []);
        if (currentCanvas?.canvasWidth && currentCanvas?.canvasHeight) {
          layerAnnotations.forEach((annotation) => {
            annotation.canvasSize = {
              width: currentCanvas.canvasWidth,
              height: currentCanvas.canvasHeight,
            };
            annotation.layerOverlay = true;
          });
        }
        this.osdController.renderAnnotationOverlays([
          ...(currentCanvas?.annotations || []),
          ...layerAnnotations,
        ]);
        this.renderSidebar();
      },
    });
  }

  getActivePane() {
    if (this.comparison?.activePane === 'secondary') {
      return { manifest: this.comparison.manifest, index: this.comparison.index,
        controller: this.comparison.osd, search: this.comparison.search, sourceUrl: this.comparison.sourceUrl };
    }
    return { manifest: this.state.manifest, index: this.state.canvasIndex,
      controller: this.osdController, search: this.searchController, sourceUrl: this.state.currentUrl };
  }

  goToActiveCanvas(index, options) {
    if (this.comparison?.activePane === 'secondary') return this.comparison.selectCanvas(index, options);
    return this.goToCanvas(index, options);
  }

  navigationStep() {
    return ['right-to-left', 'bottom-to-top'].includes(this.state.manifest?.viewingDirection) ? -1 : 1;
  }

  adjacentCanvas(direction) {
    const manifest = this.state.manifest;
    if (manifest?.behavior?.includes('paged') && manifest.canvases.every((canvas) => canvas.kind === 'canvas')) {
      const spreads = this.pagedSpreads();
      const currentSpread = spreads.findIndex((spread) => spread.includes(this.state.canvasIndex));
      if (currentSpread >= 0) {
        const step = this.navigationStep();
        const nextSpread = Math.max(0, Math.min(spreads.length - 1, currentSpread + direction * step));
        return spreads[nextSpread][0];
      }
    }
    const order = manifest?.navigationOrder;
    if (!order?.length) return this.state.canvasIndex + this.navigationStep() * direction;
    const current = order.indexOf(this.state.canvasIndex);
    const next = (current < 0 ? 0 : current + direction * this.navigationStep());
    return order[Math.max(0, Math.min(next, order.length - 1))];
  }

  pagedSpreads() {
    const canvases = this.state.manifest?.canvases || [];
    if (!canvases.length) return [];
    const spreads = [];
    let cursor = 0;
    if (!canvases[0].behavior?.includes('non-paged')) spreads.push([0]);
    else spreads.push([0]);
    cursor = 1;
    while (cursor < canvases.length) {
      if (canvases[cursor].behavior?.includes('non-paged')) {
        spreads.push([cursor]);
        cursor += 1;
        continue;
      }
      const pair = [cursor];
      cursor += 1;
      if (cursor < canvases.length && !canvases[cursor].behavior?.includes('non-paged')) {
        pair.push(cursor);
        cursor += 1;
      }
      spreads.push(pair);
    }
    return spreads;
  }

  enterSideBySide() {
    if (!this.options.sideBySide) throw new Error('Enable sideBySide to use comparison.');
    if (!this.state.manifest) throw new Error('Load a manifest before opening comparison.');
    if (this.comparison) return;
    this.comparison = new SideBySide(this);
    this.wrapper.querySelector('[data-action="toggle-compare"]')?.setAttribute('aria-expanded', 'true');
    this.comparison.usePrimary();
    this.handleViewportResize();
    this.renderSidebar();
  }

  exitSideBySide() {
    if (!this.comparison) return;
    const comparison = this.comparison;
    const restoreFocus = comparison.host.contains(activeElement(this.wrapper));
    this.comparison = null;
    comparison.destroy();
    this.wrapper.querySelector('[data-action="toggle-compare"]')?.setAttribute('aria-expanded', 'false');
    this.sidebar.resetSearch();
    this.destroyNavMap();
    this.syncFilterUI();
    this.syncTransformUI();
    this.syncActiveControls();
    this.renderSidebar();
    this.handleViewportResize();
    if (restoreFocus) this.wrapper.querySelector('[data-action="toggle-compare"]')?.focus();
    this.options.onCompareChange?.({ open: false, activePane: 'primary', secondaryManifest: null, secondaryManifestUrl: null, secondaryCanvasIndex: null, secondaryCanvas: null });
  }

  toggleSideBySide() {
    if (this.comparison) this.exitSideBySide();
    else this.enterSideBySide();
  }

  setInspectionTools({ physicalRuler = this.options.physicalRuler, layersCurtain = this.options.layersCurtain, measurement = this.options.measurement } = {}) {
    if (physicalRuler === this.options.physicalRuler && layersCurtain === this.options.layersCurtain && measurement === this.options.measurement) return;
    const hadFocus = this.wrapper.querySelector('[data-el="inspection-tools"]')?.contains(activeElement(this.wrapper)) ||
      this.wrapper.querySelector('[data-el="inspection-buttons"]')?.contains(activeElement(this.wrapper));
    this.inspectionTools?.destroy();
    this.annotationEditor?.destroy();
    this.inspectionTools = null;
    this.options.physicalRuler = physicalRuler;
    this.options.layersCurtain = layersCurtain;
    this.options.measurement = measurement;
    this.createInspectionTools();
    if (this.inspectionTools && this.state.manifest) {
      this.inspectionTools.setCanvas(this.state.manifest, this.state.canvasIndex);
      if (!this.osdController.awaitingImage) this.inspectionTools.imageOpened();
    }
    if (hadFocus) this.wrapper.querySelector('[data-el="viewer-root"]')?.focus();
  }

  bindEvents() {
    this.wrapper.querySelector('[data-el="locale-select"]')?.addEventListener('change', (event) => {
      this.setLocale(event.target.value);
    });

    this.wrapper.addEventListener('click', (e) => {
      const actionEl = e.target.closest('[data-action]');
      if (!actionEl) return;

      const action = actionEl.dataset.action;
      const controller = this.getActivePane().controller;
      if (action === 'toggle-collection') this.collectionBrowser.setOpen(this.collectionBrowser.host.hidden);
      if (action === 'toggle-timeline') {
        this.setTimelineOpen(this.timelineHost.hidden);
      }
      if (action === 'close-timeline') {
        this.setTimelineOpen(false);
        this.wrapper.querySelector('[data-action="toggle-timeline"]').focus();
      }
      if (action === 'toggle-compare') {
        try { this.toggleSideBySide(); } catch (error) { this.setError(error.message); }
      }
      if (action === 'copy-permalink') this.copyPermalink();
      if (action === 'toggle-json-inspector') this.jsonInspector?.toggle();
      if (action === 'toggle-annotate') this.annotationEditor?.toggle();
      if (action === 'toggle-theme') this.toggleTheme();
      if (action === 'toggle-sidebar') this.toggleSidebar();
      if (action === 'toggle-fullscreen') this.toggleFullscreen();
      if (action === 'georeference-image-view') this.setGeoreferenceView('image');
      if (action === 'georeference-map-view') this.setGeoreferenceView('map');
      if (action === 'zoom-in') controller.zoomBy(1.4);
      if (action === 'zoom-out') controller.zoomBy(0.7);
      if (action === 'zoom-home') controller.goHome();
      if (action === 'rotate') controller.rotateBy(90);
      if (action === 'flip-horizontal' || action === 'flip-vertical') {
        controller.toggleFlip(action === 'flip-horizontal' ? 'horizontal' : 'vertical');
        this.syncTransformUI();
      }
      if (action === 'pan-left') controller.panBy(-1, 0);
      if (action === 'pan-right') controller.panBy(1, 0);
      if (action === 'pan-up') controller.panBy(0, -1);
      if (action === 'pan-down') controller.panBy(0, 1);
      if (action === 'prev-canvas') this.goToCanvas(this.adjacentCanvas(-1));
      if (action === 'next-canvas') this.goToCanvas(this.adjacentCanvas(1));
      if (action === 'toggle-filters') {
        const bar = this.wrapper.querySelector('[data-el="filter-bar"]');
        const open = bar?.classList.toggle('hidden') === false;
        actionEl.setAttribute('aria-expanded', String(open));
      }
      if (action === 'reset-filters') {
        controller.resetFilters();
        this.syncFilterUI();
      }
    });

    this.wrapper.addEventListener('change', (e) => {
      if (e.target.matches('[data-el="locale-select"]')) {
        this.setLocale(e.target.value);
      }
    });

    this.wrapper.addEventListener('input', (e) => {
      const slider = e.target.closest('[data-filter]');
      if (!slider) return;
      const key = slider.dataset.filter;
      const val = Number(slider.value);
      this.getActivePane().controller.setFilter({ [key]: val });
      const formatted = key === 'hue' ? `${val}°`
        : key === 'blur' ? `${val}px`
          : key === 'gamma' ? val.toFixed(2)
            : `${val}%`;
      slider.setAttribute('aria-valuetext', formatted);
      const label = this.wrapper.querySelector(`[data-el="${key}-val"]`);
      if (label) label.textContent = formatted;
    });

    this.wrapper.addEventListener('click', (e) => {
      const toggleBtn = e.target.closest('[data-filter-toggle]');
      if (!toggleBtn) return;
      const key = toggleBtn.dataset.filterToggle;
      const controller = this.getActivePane().controller;
      const next = !controller.filters[key];
      controller.setFilter({ [key]: next });
      toggleBtn.setAttribute('aria-pressed', String(next));
    });

    const form = this.wrapper.querySelector('[data-el="url-form"]');
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = this.wrapper.querySelector('[data-el="url-input"]');
      if (!this.kiosk?.active && input?.value.trim()) {
        this.loadManifest(input.value.trim());
      }
    });
    this.wrapper.querySelector('[data-el="image-choice"]')?.addEventListener('change', (event) => {
      const canvas = this.state.manifest?.canvases[this.state.canvasIndex];
      const layer = canvas?.layers?.[Number(event.target.value)];
      if (!layer) return;
      this.selectedImageIds.set(canvas, layer.id || layer.staticUrl || layer.infoJsonUrl);
      this.goToCanvas(this.state.canvasIndex);
    });

    const root = this.wrapper.querySelector('[data-el="viewer-root"]');
    root?.addEventListener('dragover', (e) => {
      e.preventDefault();
    });
    root?.addEventListener('drop', (e) => {
      e.preventDefault();
      if (!this.options.allowManifestDrop || this.kiosk?.active) return;
      const plain = (e.dataTransfer?.getData('text/plain') || '').trim();
      if (plain.startsWith('{')) {
        try {
          this.applyContentState(plain).catch((error) => this.setError(`Invalid Content State: ${error.message}`));
          return;
        } catch {
          // Fall through to manifest URL handling.
        }
      }
      const droppedUrl = extractDroppedManifestUrl(e.dataTransfer);
      if (droppedUrl) {
        this.loadManifest(droppedUrl);
      }
    });

    root?.addEventListener('keydown', (e) => {
      if (e.target !== root || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.goToCanvas(this.adjacentCanvas(-1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.goToCanvas(this.adjacentCanvas(1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.goToCanvas(this.adjacentCanvas(-1));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.goToCanvas(this.adjacentCanvas(1));
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        this.osdController.zoomBy(1.4);
      } else if (e.key === '-') {
        e.preventDefault();
        this.osdController.zoomBy(0.7);
      } else if (e.key === '0') {
        e.preventDefault();
        this.osdController.goHome();
      } else if (e.key.toLowerCase() === 'i') {
        e.preventDefault();
        this.toggleSidebar();
      } else if (e.key.toLowerCase() === 'f' && !this.options.kiosk) {
        e.preventDefault();
        this.toggleFullscreen();
      }
    });
  }

  syncFilterUI() {
    const filters = this.getActivePane().controller.filters;
    for (const control of IMAGE_FILTER_CONTROLS) {
      const value = filters[control];
      const slider = this.wrapper.querySelector(`[data-filter="${control}"]`);
      if (slider) {
        if (!Number.isFinite(value)) continue;
        slider.value = String(value);
        const formatted = control === 'hue' ? `${value}°`
          : control === 'blur' ? `${value}px`
            : control === 'gamma' ? Number(value).toFixed(2)
              : `${value}%`;
        slider.setAttribute('aria-valuetext', formatted);
        const label = this.wrapper.querySelector(`[data-el="${control}-val"]`);
        if (label) label.textContent = formatted;
      } else {
        this.wrapper.querySelector(`[data-filter-toggle="${control}"]`)
          ?.setAttribute('aria-pressed', String(Boolean(value)));
      }
    }
  }

  syncTransformUI() {
    for (const [axis, key] of [['horizontal', 'flipHorizontal'], ['vertical', 'flipVertical']]) {
      this.wrapper.querySelector(`[data-action="flip-${axis}"]`)
        ?.setAttribute('aria-pressed', String(this.getActivePane().controller.transform[key]));
    }
  }

  syncActiveControls() {
    const { manifest, index } = this.getActivePane();
    const isScene = manifest?.canvases[index] && manifest.canvases[index].kind !== 'canvas';
    const inspectionToolbar = this.wrapper.querySelector('[data-el="inspection-buttons"]');
    if (inspectionToolbar && this.inspectionTools) {
      inspectionToolbar.hidden = Boolean(isScene) || this.inspectionTools.host.hidden;
    }
    const controls = this.wrapper.querySelector('[data-el="zoom-controls"]');
    const hideZoom = Boolean(isScene) || this.georeferenceView === 'map';
    controls?.classList.toggle('hidden', hideZoom);
    controls?.classList.toggle('inline-flex', !hideZoom);
    const minimalOverlay = this.wrapper.querySelector('[data-el="minimal-overlay-controls"]');
    minimalOverlay?.classList.toggle('hidden', hideZoom);
    if (isScene) {
      this.wrapper.querySelector('[data-el="filter-bar"]')?.classList.add('hidden');
      this.wrapper.querySelector('[data-action="toggle-filters"]')?.setAttribute('aria-expanded', 'false');
    }
    const georeferenceControls = this.wrapper.querySelector('[data-el="georeference-view-controls"]');
    const canvas = manifest?.canvases[index];
    const georeferences = canvas?.georeferenceAnnotations || [];
    if (georeferenceControls) {
      georeferenceControls.classList.toggle('hidden', !georeferences.length);
      const canMap = georeferences.some((annotation) => annotation.usable) &&
        canvas?.kind === 'canvas' &&
        (this.georeferenceOverlays(manifest, canvas).length > 0 || this.georeferenceRaster(manifest, canvas));
      this.wrapper.querySelector('[data-action="georeference-map-view"]').disabled = !canMap;
      this.wrapper.querySelector('[data-action="georeference-image-view"]')
        ?.setAttribute('aria-pressed', String(this.georeferenceView === 'image'));
      this.wrapper.querySelector('[data-action="georeference-map-view"]')
        ?.setAttribute('aria-pressed', String(this.georeferenceView === 'map'));
    }
  }

  handleViewportResize() {
    this.osdController.resize();
    this.activeModelViewer?.handleResize?.();
    this.activeNavMap?.resize?.();
    this.activePrimaryNavMap?.resize?.();
    this.comparison?.osd.resize();
    this.comparison?.model?.handleResize?.();
  }

  setTheme(theme) {
    this.state.theme = theme === 'light' ? 'light' : 'dark';
    this.wrapper.classList.toggle('dark', this.state.theme === 'dark');
    this.wrapper.querySelector('[data-action="toggle-theme"]')?.setAttribute('aria-pressed', String(this.state.theme === 'dark'));
    this.activeModelViewer?.setTheme?.(this.state.theme);
    this.comparison?.model?.setTheme?.(this.state.theme);
  }

  toggleTheme() {
    this.setTheme(this.state.theme === 'dark' ? 'light' : 'dark');
  }

  toggleSidebar() {
    this.sidebar.toggle();
    requestAnimationFrame(() => this.handleViewportResize());
  }

  enterFullscreen() {
    return this.fullscreen.enter();
  }

  exitFullscreen() {
    return this.fullscreen.exit();
  }

  toggleFullscreen() {
    return this.fullscreen.toggle();
  }

  t(key, params) {
    return this._translator(key, params);
  }

  getLocale() {
    return this.state.locale;
  }

  getLocaleDirection() {
    return this.state.dir;
  }

  setLocale(locale, options = {}) {
    const next = locale === 'auto'
      ? detectBrowserLocale()
      : (normalizeLocaleCode(locale) ?? 'en');
    const info = getLocaleInfo(next);
    const dir = info.dir;

    this.state.locale = next;
    this.state.dir = dir;
    this.messages = resolveMessages(next, this.options.messages);
    this._translator = createTranslator(next, this.options.messages);

    const translator = (key, params) => this.t(key, params);
    this.wrapper.lang = next;
    this.wrapper.dir = dir;
    localizeDOM(this.wrapper, translator);
    const localeSelect = this.wrapper.querySelector('[data-el="locale-select"]');
    if (localeSelect) localeSelect.value = next;

    this.sidebar?.setTranslator(translator);
    this.collectionBrowser?.setTranslator(translator);
    this.inspectionTools?.setTranslator(translator);
    this.annotationEditor?.setTranslator(translator);
    this.activeModelViewer?.setLocale?.(next);
    this.comparison?.model?.setLocale?.(next);
    this.activeMedia?.setLocale?.(next);
    this.comparison?.media?.setLocale?.(next);
    this.canvasTimeline?.setTranslator?.(translator);
    this.collectionTimeline?.setTranslator?.(translator);
    this.authPrompt?.updateAriaLabel?.();
    this.mediaAuthPrompt?.updateAriaLabel?.();

    const syncManifestLang = options.syncManifestLanguage !== false;
    const manifest = this.state.manifest;
    if (syncManifestLang) {
      if (!manifest) {
        this.state.language = next;
        if (this.sidebar) this.sidebar.selectedLang = next;
      } else if (
        !manifest.availableLanguages?.length ||
        manifest.availableLanguages.includes(next)
      ) {
        this.setLanguage(next);
      } else {
        this.renderCollection();
        this.renderCanvasTimeline();
        this.renderSidebar();
      }
    } else {
      this.renderCollection();
      this.renderCanvasTimeline();
      this.renderSidebar();
    }

    if (options.silent !== true) {
      this.options.onLocaleChange?.(next, info);
      if (typeof CustomEvent !== 'undefined') {
        this.container.dispatchEvent(new CustomEvent(IIIF_VIEWER_LOCALE_CHANGE_EVENT, {
          detail: { locale: next, dir, info },
          bubbles: true,
          composed: true,
        }));
      }
    }
  }

  getAnnotations(options = {}) {
    if (!this.annotationEditor) return [];
    return this.annotationEditor.getAnnotations(options);
  }

  getAnnotationPage(canvasId = null) {
    if (!this.annotationEditor) return createW3CAnnotationPage([]);
    return this.annotationEditor.getAnnotationPage(canvasId);
  }

  addAnnotation(annotation) {
    if (!this.annotationEditor) throw new Error('Enable annotate to manage W3C annotations.');
    return this.annotationEditor.addAnnotation(annotation);
  }

  updateAnnotation(id, updates) {
    if (!this.annotationEditor) throw new Error('Enable annotate to manage W3C annotations.');
    return this.annotationEditor.updateAnnotation(id, updates);
  }

  deleteAnnotation(id) {
    if (!this.annotationEditor) throw new Error('Enable annotate to manage W3C annotations.');
    return this.annotationEditor.deleteAnnotation(id);
  }

  clearAnnotations(canvasId = null) {
    if (!this.annotationEditor) return;
    this.annotationEditor.clearAnnotations(canvasId);
  }

  setAnnotationTool(tool) {
    if (!this.annotationEditor) throw new Error('Enable annotate to use annotation drawing tools.');
    if (tool && !this.annotationEditor.open) this.annotationEditor.setOpen(true);
    this.annotationEditor.setTool(tool);
  }

  setLanguage(lang) {
    this.state.language = lang;
    this.sidebar.selectedLang = lang;
    this.collectionPath = this.collectionPath.map((collection) =>
      parseIIIFCollection(collection.raw, lang, collection.baseUrl));
    this.renderCollection();
    const manifest = this.state.manifest;
    if (!manifest) return;

    manifest.label = extractLangValue(manifest.rawLabel, lang) || 'Untitled IIIF Manifest';
    manifest.summary = extractLangValue(manifest.rawSummary, lang);
    manifest.attribution = extractLangValue(manifest.rawAttribution, lang);
    manifest.metadata = manifest.rawMetadata.map((m) => ({
      ...m,
      label: extractLangValue(m.rawLabel, lang),
      value: extractLangValue(m.rawValue, lang),
    }));
    manifest.rendering = (manifest.rendering || []).map((resource) => ({
      ...resource,
      label: extractLangValue(resource.rawLabel, lang) || resource.label,
    }));
    manifest.provider = (manifest.provider || []).map((provider) => ({
      ...provider,
      label: extractLangValue(provider.rawLabel, lang) || provider.label,
      homepage: (provider.homepage || []).map((link) => ({
        ...link,
        label: extractLangValue(link.rawLabel, lang) || link.label,
      })),
    }));
    manifest.canvases.forEach((c, idx) => {
      c.label =
        extractLangValue(c.rawLabel, lang) ||
        (c.kind === 'scene' ? `3D Scene ${idx + 1}` : `Canvas ${idx + 1}`);
      c.metadata = (c.metadata || []).map((entry) => ({
        ...entry,
        label: extractLangValue(entry.rawLabel, lang),
        value: extractLangValue(entry.rawValue, lang),
      }));
      (c.layers || []).forEach((layer) => {
        layer.label = extractLangValue(layer.rawLabel, lang) || layer.label;
      });
      (c.annotations || []).forEach((annotation) => {
        if (annotation.rawText) annotation.text = annotationTextForLanguage(annotation.rawText, lang);
      });
    });
    this.inspectionTools?.setLanguage(lang);
    this.jsonInspector?.setLanguage();

    const relabelTree = (nodes) =>
      nodes.forEach((n) => {
        n.label = extractLangValue(n.rawLabel, lang) || 'Section';
        if (n.children?.length) relabelTree(n.children);
      });
    relabelTree(manifest.structures);

    const titleEl = this.wrapper.querySelector('[data-el="manifest-title"]');
    if (titleEl) titleEl.textContent = manifest.label;

    if (!this.options.minimalControls) this.filmstrip.render(manifest.canvases, (u, t) => this.resolveUrl(u, t));
    this.filmstrip.setActive(this.state.canvasIndex);
    this.renderCanvasTimeline();
    this.comparison?.relabel(lang);
    this.activeMedia?.setLocale?.(lang);
    this.comparison?.media?.setLocale?.(lang);
    this.renderSidebar();
  }

  getPermalink() {
    if (!this.options.permalink) throw new Error('Permalinks are not enabled for this viewer.');
    const canvas = this.state.manifest?.canvases[this.state.canvasIndex];
    if (!canvas) throw new Error('Load a manifest before sharing.');
    if (canvas.kind !== 'canvas') throw new Error('Sharing a non-image view is not supported.');
    if (!this.manifestSourceUrl) throw new Error('This manifest was not loaded from a shareable URL.');
    const { rotation, flipHorizontal, flipVertical } = this.osdController.transform;
    if (![0, 90, 180, 270].includes(rotation)) throw new Error('Only right-angle rotations can be shared.');
    return serializePermalink(window.location.href, this.options.permalink.prefix, {
      manifest: this.manifestSourceUrl, canvas: this.state.canvasIndex,
      xywh: this.osdController.getViewRegion(), language: this.state.language, rotation,
      flip: flipHorizontal ? (flipVertical ? 'hv' : 'h') : (flipVertical ? 'v' : 'none'),
    });
  }

  async copyPermalink() {
    const status = this.wrapper.querySelector('[data-el="permalink-status"]');
    try {
      const link = this.getPermalink();
      await navigator.clipboard.writeText(link);
      status.textContent = this.t('permalink.copied');
    } catch (error) {
      status.textContent = this.t('permalink.copyFailed', { error: error.message });
    }
  }

  async loadManifest(url, { permalinkState = null, authAccess = null, collectionNavigation = false, expectedKind = null, collectionParentPath = null, canvasIndex = null } = {}) {
    this.exitSideBySide();
    this.authPrompt.clear();
    const parentPath = collectionParentPath || this.collectionPath;

    this.fetchAbortController?.abort();
    const controller = new AbortController();
    this.fetchAbortController = controller;

    this.setLoading(true);
    this.setError(null);

    try {
      const fetchOpts = {
        ...this.options.fetchOptions,
        signal: controller.signal,
      };
      if (this.options.fetchOptions.headers) {
        fetchOpts.headers = this.options.fetchOptions.headers;
      }

      const targetUrl = this.resolveUrl(url, 'manifest');
      if (authAccess?.version === 1 && authAccess.token) {
        const token = this.authPrompt.session.tokenFor(authAccess.token);
        if (token) {
          const headers = new Headers(fetchOpts.headers);
          headers.set('Authorization', `Bearer ${token}`);
          fetchOpts.headers = headers;
          fetchOpts.redirect = 'error';
        }
      } else if (authAccess?.version === 2) {
        fetchOpts.credentials = 'include';
      }
      const res = await fetch(targetUrl, fetchOpts);
      if (!res.ok && ![401, 403].includes(res.status)) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      let json;
      if (res.ok) json = await res.json();
      else {
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('json')) throw new Error(`HTTP ${res.status}: ${res.statusText || 'Access denied'}`);
        json = await res.json();
      }
      if (controller.signal.aborted) return;
      let accessForRetry = null;
      let replacement = null;
      const restricted = await this.authPrompt.inspect(json, {
        status: res.status,
        onResult: (result) => {
          const type = json.type || json['@type'];
          const kind = expectedKind || (isIIIFCollection(json) ? 'collection'
            : type === 'Manifest' || type === 'sc:Manifest' ? 'manifest' : null);
          replacement = manifestReplacement(result, kind);
        },
        onAuthorized: (access) => { accessForRetry = access; },
        retry: () => this.loadManifest(url, { permalinkState, authAccess: accessForRetry, collectionNavigation, expectedKind, collectionParentPath: parentPath, canvasIndex }),
      });
      if (controller.signal.aborted) return;
      if (replacement) {
        const preview = await fetchManifestReplacement(this, replacement, controller.signal);
        if (controller.signal.aborted) return;
        await this.setManifest(preview, { sourceUrl: url, permalinkState, collectionNavigation, expectedKind, collectionParentPath: parentPath, canvasIndex });
        return;
      }
      if (!res.ok) {
        if (!restricted) throw new Error(`HTTP ${res.status}: ${res.statusText || 'Access denied'}`);
        return;
      }
      await this.setManifest(json, { sourceUrl: url, permalinkState, collectionNavigation, expectedKind, collectionParentPath: parentPath, canvasIndex });
      if (!controller.signal.aborted && authAccess?.logout && authAccess.token &&
          this.authPrompt.session.tokenFor(authAccess.token) && this.authPrompt.element.hidden) {
        this.authPrompt.showSignOut(authAccess, () => this.loadManifest(url, { permalinkState, collectionNavigation, expectedKind, collectionParentPath: parentPath, canvasIndex }));
      }
    } catch (err) {
      if (controller.signal.aborted || err.name === 'AbortError') return;
      const isCorsOrNetwork =
        err instanceof TypeError && /fetch|network/i.test(err.message);
      this.setError(
        isCorsOrNetwork
          ? `Network or CORS error fetching manifest from ${url}. Ensure the server allows cross-origin requests or configure proxyUrl / proxyRoutes.`
          : err.message || 'Failed to load IIIF Manifest.'
      );
    } finally {
      if (this.fetchAbortController === controller) {
        this.setLoading(false);
      }
    }
  }

  async setManifest(jsonOrString, { sourceUrl = null, permalinkState = null, compareSwap = false, canvasIndex = null, collectionNavigation = false, expectedKind = null, collectionBaseUrl = null, collectionParentPath = null } = {}) {
    try {
      if (!compareSwap) this.exitSideBySide();
      if (sourceUrl === null) {
        this.fetchAbortController?.abort();
        this.authPrompt.clear();
      }
      let raw = typeof jsonOrString === 'string' ? JSON.parse(jsonOrString) : jsonOrString;
      const language = permalinkState?.language || this.state.language;
      if (isGeoreferenceAnnotation(raw) && !georeferenceAnnotationToManifest(raw, { lang: language })) {
        const annotation = raw.type === 'AnnotationPage' ? raw.items?.find(isGeoreferenceAnnotation) : raw;
        const target = annotation?.target?.type === 'SpecificResource' ? annotation.target.source : annotation?.target;
        const targetUrl = typeof target === 'string' ? target : target?.id || target?.['@id'];
        if (!targetUrl) throw new Error('This standalone Georeference Annotation has no resolvable target.');
        const resolvedTarget = new URL(targetUrl, sourceUrl || document.baseURI).href;
        const response = await fetch(this.resolveUrl(resolvedTarget, 'manifest'), { ...this.options.fetchOptions });
        if (!response.ok) throw new Error(`Could not load georeference target: HTTP ${response.status}`);
        const targetResource = await response.json();
        raw = georeferenceAnnotationToManifest(raw, { lang: language, targetResource }) ||
          (() => { throw new Error('The referenced target is not a Canvas or IIIF ImageService.'); })();
      }
      const isCollection = isIIIFCollection(raw);
      if (expectedKind && (expectedKind === 'collection') !== isCollection) {
        throw new Error(`The selected resource is not a ${expectedKind}.`);
      }
      if (isCollection) {
        if (permalinkState) throw new Error('A permalink must point to a manifest, not a collection.');
        const baseUrl = new URL(sourceUrl || collectionBaseUrl || document.baseURI, document.baseURI).href;
        const collection = parseIIIFCollection(raw, language, baseUrl);
        if (!collectionNavigation) this.kiosk?.capture(raw, sourceUrl);
        if (collectionNavigation) this.collectionPath = [...(collectionParentPath || this.collectionPath), collection];
        else {
          this.clearManifest();
          this.collectionPath = [collection];
          this.state.currentUrl = sourceUrl || '';
          const input = this.wrapper.querySelector('[data-el="url-input"]');
          if (input) input.value = this.state.currentUrl;
        }
        this.setError(null);
        this.renderCollection(true);
        this.collectionBrowser.setOpen(true);
        this.collectionBrowser.host.querySelector('h2')?.focus();
        const firstManifest = collection.items.findIndex((item) => item.kind === 'manifest');
        const datedFirst = parseTimelineItems(collection.items)[0];
        const initialItemIndex = datedFirst?.index ?? firstManifest;
        const autoOpen = collection.raw?.behavior === 'multi-part' ||
          collection.raw?.behavior?.includes?.('multi-part') ||
          (collection.items.length > 0 &&
            collection.items.every((item) => item.kind === 'manifest' && !item.navDate));
        if (initialItemIndex !== -1 && !collectionNavigation &&
            (autoOpen || Boolean(this.options.timeline) || datedFirst)) {
          await this.selectCollectionItem(initialItemIndex, { canvasIndex: 0 });
          if (datedFirst) {
            this.collectionBrowser.setOpen(true);
            this.collectionBrowser.host.querySelector('h2')?.focus();
          }
        }
        return;
      }
      const parsed = parseIIIFManifest(raw, language);
      if (!parsed.canvases.length) {
        throw new Error('Manifest contains no displayable canvases or 3D scenes.');
      }
      if (permalinkState && (permalinkState.canvas >= parsed.canvases.length ||
          (permalinkState.xywh && parsed.canvases[permalinkState.canvas].kind !== 'canvas'))) {
        throw new Error('The permalink canvas or region is not available in this manifest.');
      }
      if (!collectionNavigation && !compareSwap) this.kiosk?.capture(raw, sourceUrl);

      if (!collectionNavigation && !compareSwap) {
        this.collectionPath = [];
        this.renderCollection();
      }
      if (collectionNavigation) this.collectionBrowser.setOpen(false);
      if (collectionNavigation) queueMicrotask(() => this.renderSidebar());
      this.state.currentUrl = sourceUrl || '';
      const input = this.wrapper.querySelector('[data-el="url-input"]');
      if (input) input.value = this.state.currentUrl;
      this.destroyNavMap();
      this.osdController.resetTransform();
      if (permalinkState) {
        Object.assign(this.osdController.transform, {
          rotation: permalinkState.rotation,
          flipHorizontal: permalinkState.flip.includes('h'),
          flipVertical: permalinkState.flip.includes('v'),
        });
        this.osdController.applyTransform();
      }
      this.syncTransformUI();
      this.transformCanvas = null;
      this.manifestSourceUrl = sourceUrl;
      this.state.language = language;
      this.state.rawManifest = raw;
      this.state.manifest = parsed;
      this.jsonInspector?.setManifest(raw, parsed);
      this.inspectionTools?.resetManifest();
      const requestedCanvas = permalinkState?.canvas ??
        canvasIndex ??
        (this.options.hasExplicitInitialCanvas ? this.options.initialCanvas : parsed.startCanvasIndex) ??
        this.options.initialCanvas;
      this.state.canvasIndex = Math.max(0, Math.min(requestedCanvas, parsed.canvases.length - 1));
      this.setError(null);
      this.sidebar.resetSearch();
      this.searchController.setManifest(raw);

      if (
        !permalinkState?.language && parsed.availableLanguages.length > 0 &&
        !parsed.availableLanguages.includes(this.state.language)
      ) {
        this.state.language = parsed.availableLanguages[0];
        this.sidebar.selectedLang = this.state.language;
        this.collectionPath = this.collectionPath.map((collection) =>
          parseIIIFCollection(collection.raw, this.state.language, collection.baseUrl));
        this.renderCollection();
      }
      this.sidebar.selectedLang = this.state.language;

      this.wrapper.querySelector('[data-el="empty-state"]')?.classList.add('hidden');

      const vBadge = this.wrapper.querySelector('[data-el="version-badge"]');
      if (vBadge) {
        vBadge.textContent = `v${parsed.version}`;
        vBadge.classList.remove('hidden');
      }

      const titleEl = this.wrapper.querySelector('[data-el="manifest-title"]');
      if (titleEl) titleEl.textContent = parsed.label;

      this.options.onManifestLoad?.(parsed, raw);
      if (!this.options.minimalControls) this.filmstrip.render(parsed.canvases, (u, t) => this.resolveUrl(u, t));
      this.renderCanvasTimeline();
      this.state.manifest = parsed;
      this.goToCanvas(this.state.canvasIndex, {
        exactRegion: permalinkState?.xywh,
        temporal: !permalinkState && canvasIndex == null && !this.options.hasExplicitInitialCanvas
          ? parsed.startTemporal
          : null,
      });

      if (parsed.navPlaceRefUrl && !parsed.navPlaceLoaded) {
        await this.loadExternalNavPlace(parsed.navPlaceRefUrl, {
          scope: 'manifest',
          canvasIndex: null,
          canvasLabel: parsed.label,
        });
      }
    } catch (err) {
      this.setError(err.message);
    }
  }

  renderCollection(focus = false) {
    this.collectionBrowser?.setPath(this.collectionPath, (url, type) => this.resolveUrl(url, type), focus);
    this.renderCanvasTimeline();
  }

  setTimelineOpen(open) {
    this.timelineHost.hidden = !open;
    this.wrapper.querySelector('[data-action="toggle-timeline"]').setAttribute('aria-expanded', String(open));
    if (this.options.timeline === 'scrubber') {
      this.wrapper.querySelector('[data-el="primary-pane"]').classList.toggle('iiif-timeline-open', open);
    }
  }

  renderCanvasTimeline() {
    if (!this.canvasTimeline) return;
    const host = this.timelineHost;
    const open = !host.hidden;
    const focused = this.shadowRoot.activeElement;
    const hadFocus = host.contains(focused);
    const canvasAvailable = this.canvasTimeline.render(this.state.manifest?.canvases || [], this.state.canvasIndex, this.state.language);
    let collectionAvailable = false;
    if (this.collectionTimeline) {
      const collection = this.collectionPath.at(-1);
      collectionAvailable = this.collectionTimeline.render(collection?.items || [],
        collection ? this.collectionTimelineSelections.get(collection.raw) ?? null : null, this.state.language);
      this.collectionTimeline.host.hidden = !collectionAvailable;
      this.canvasTimeline.host.hidden = !canvasAvailable;
    }
    const available = canvasAvailable || collectionAvailable;
    const button = this.wrapper.querySelector('[data-action="toggle-timeline"]');
    button.hidden = !available;
    this.setTimelineOpen(available && open);
    if (!available && hadFocus) {
      this.wrapper.querySelector('[data-el="viewer-root"]')?.focus();
    } else if (open && this.collectionTimeline && hadFocus &&
        ((!canvasAvailable && this.canvasTimeline.host.contains(focused)) ||
         (!collectionAvailable && this.collectionTimeline.host.contains(focused)))) {
      host.querySelector('[data-action="close-timeline"]').focus();
    }
  }

  selectCollectionItem(index, { canvasIndex = null } = {}) {
    const item = this.collectionPath.at(-1)?.items[index];
    if (!item) return;
    if (this.options.timeline === 'scrubber' && item.kind === 'manifest' && canvasIndex === null) canvasIndex = 0;
    this.collectionTimelineSelections.set(this.collectionPath.at(-1).raw, index);
    const embedded = item.kind === 'collection'
      ? ['items', 'collections', 'manifests', 'members'].some((key) => Array.isArray(item.raw[key]))
      : Array.isArray(item.raw.items) || Array.isArray(item.raw.sequences);
    if (embedded) {
      this.fetchAbortController?.abort();
      this.authPrompt.clear();
      this.setLoading(false);
      const parent = this.collectionPath.at(-1);
      return this.setManifest(item.raw, { sourceUrl: item.id, collectionNavigation: true, expectedKind: item.kind,
        collectionBaseUrl: parent.id || parent.baseUrl, canvasIndex });
    } else if (item.id) {
      return this.loadManifest(item.id, { collectionNavigation: true, expectedKind: item.kind, canvasIndex });
    } else {
      this.setError('This collection member has no URL or embedded content.');
    }
  }

  clearManifest() {
    this.georeferenceView = 'image';
    this.destroyPrimaryNavMap();
    this.setGeoreferenceWarning(null);
    this.mediaAuthGeneration = (this.mediaAuthGeneration || 0) + 1;
    this.mediaAuthPrompt.clear();
    this.imageAccess.clear();
    this.destroyNavMap();
    this.destroyMedia();
    this.destroySceneViewer();
    this.inspectionTools?.setCanvas(null, 0);
    this.annotationEditor?.setCanvas(null);
    this.osdController.clearAnnotations();
    this.osdController.osd?.close();
    this.inspectionTools?.resetManifest();
    this.imageDownload?.setCanvas(null);
    this.state.manifest = null;
    this.renderCanvasTimeline();
    this.state.rawManifest = null;
    this.state.modelStats = null;
    this.manifestSourceUrl = null;
    this.transformCanvas = null;
    this.searchController.setManifest(null);
    this.sidebar.resetSearch();
    this.jsonInspector?.setManifest(null, null);
    this.filmstrip.render([]);
    this.wrapper.querySelector('[data-el="sidebar-content"]').replaceChildren();
    this.wrapper.querySelector('[data-el="manifest-title"]').textContent = '';
    this.wrapper.querySelector('[data-el="version-badge"]').classList.add('hidden');
    this.wrapper.querySelector('[data-el="pager-controls"]').classList.add('hidden');
    this.wrapper.querySelector('[data-el="scene-container"]').classList.add('hidden');
    this.wrapper.querySelector('[data-el="media-container"]').classList.add('hidden');
    this.wrapper.querySelector('[data-el="osd-container"]').classList.remove('hidden');
    this.wrapper.querySelector('[data-el="georeference-map-stage"]')?.classList.add('hidden');
    this.wrapper.querySelector('[data-el="empty-state"]').classList.remove('hidden');
  }

  async loadExternalNavPlace(refUrl, { scope, canvasIndex, canvasLabel }) {
    const manifest = this.state.manifest;
    if (!manifest) return;
    if (scope === 'manifest') manifest.navPlaceLoaded = true;
    else if (typeof canvasIndex === 'number' && manifest.canvases[canvasIndex]) {
      manifest.canvases[canvasIndex].navPlaceLoaded = true;
    }

    try {
      const res = await fetch(this.resolveUrl(refUrl, 'navplace'));
      if (!res.ok) return;
      const json = await res.json();
      const normalized = normalizeNavPlace(json, {
        scope,
        canvasIndex,
        canvasLabel,
        lang: this.state.language,
      });
      if (!normalized.featureCollection) return;

      if (scope === 'manifest') {
        manifest.navPlace = normalized.featureCollection;
      } else if (typeof canvasIndex === 'number' && manifest.canvases[canvasIndex]) {
        manifest.canvases[canvasIndex].navPlace = normalized.featureCollection;
      }
      this.renderSidebar();
    } catch {
      // Non-fatal if referenced GeoJSON endpoint is unreachable
    }
  }

  collectNavFeatures(manifest, currentCanvas) {
    const seen = new Set();
    const combined = [];
    const pushList = (fc) => {
      for (const f of fc?.features || []) {
        const key = f.id || JSON.stringify(f.geometry);
        if (!seen.has(key)) {
          seen.add(key);
          combined.push(f);
        }

      }
    };
    pushList(manifest?.navPlace);
    pushList(currentCanvas?.navPlace);
    const sourceUrl = this.comparison?.activePane === 'secondary'
      ? this.comparison.sourceUrl || this.state.currentUrl : this.state.currentUrl;
    let base = typeof document !== 'undefined' ? document.baseURI : undefined;
    try {
      if (sourceUrl) base = new URL(sourceUrl, base).href;
      if (manifest?.id) base = new URL(manifest.id, base).href;
    } catch (error) {
      console.warn('Invalid manifest URL for geographic annotation targets:', error);
    }
    for (const [index, annotation] of (currentCanvas?.geographicAnnotations || []).entries()) {
      let target = annotation.target;
      let canvasIds = manifest.canvases.map((canvas) => canvas.id.split('#')[0]);
      try {
        const pageBase = annotation.pageId ? new URL(annotation.pageId, base).href : base;
        target = new URL(target, pageBase).href;
        canvasIds = canvasIds.map((id) => new URL(id, base).href);
      } catch (error) {
        console.warn('Invalid geographic annotation target URL:', error);
        continue;
      }
      const canvasIndex = canvasIds.indexOf(target);
      if (canvasIndex < 0 || manifest.canvases[canvasIndex].kind !== 'canvas') continue;
      const feature = annotation.feature;
      const targetCanvas = manifest.canvases[canvasIndex];
      const focusAvailable = targetCanvas.imageCoversCanvas && (targetCanvas.image.infoJsonUrl || targetCanvas.image.staticUrl) &&
        Number.isFinite(targetCanvas.canvasWidth) && targetCanvas.canvasWidth > 0 &&
        Number.isFinite(targetCanvas.canvasHeight) && targetCanvas.canvasHeight > 0;
      combined.push({
        ...feature,
        properties: {
          ...feature.properties,
          _title: extractLangValue(feature.properties?.label, this.state.language) || currentCanvas.label || 'Location',
          _scope: 'annotation',
          _canvasIndex: canvasIndex,
          _annotationId: annotation.id,
          _geoKey: `annotation-${index}`,
          _focusRegion: annotation.xywh,
          _focusUnavailable: Boolean(annotation.xywh && !focusAvailable),
        },
      });
    }
    for (const [annotationIndex, annotation] of (currentCanvas?.georeferenceAnnotations || []).entries()) {
      for (const [gcpIndex, gcp] of annotation.gcps.entries()) {
        combined.push({
          type: 'Feature',
          id: `${annotation.id || `georeference-${annotationIndex}`}-gcp-${gcpIndex}`,
          geometry: { type: 'Point', coordinates: gcp.geoCoords },
          properties: {
            _title: `Ground control point ${gcpIndex + 1}`,
            _scope: 'georeference',
            _canvasIndex: currentCanvas.index,
            _annotationId: annotation.id,
            _geoKey: `georeference-${annotationIndex}-${gcpIndex}`,
            _resourceCoords: gcp.resourceCoords,
          },
        });
      }
    }
    return combined;
  }

  async loadReferencedGeoreferenceBodies(item, manifest) {
    const baseUrl = this.state.currentUrl || manifest?.id || document.baseURI;
    const updates = await Promise.all((item.georeferenceAnnotations || []).map(async (annotation) => {
      if (annotation.bodyLoaded || !annotation.bodyRefUrl) return null;
      const bodyUrl = new URL(annotation.bodyRefUrl, annotation.pageId
        ? new URL(annotation.pageId, baseUrl).href : new URL(baseUrl, document.baseURI).href).href;
      const response = await fetch(this.resolveUrl(bodyUrl, 'annotation'), { ...this.options.fetchOptions });
      if (!response.ok) throw new Error(`Georeference body HTTP ${response.status}`);
      const body = await response.json();
      const raw = structuredClone(annotation.raw);
      raw.body = body;
      return parseGeoreferenceAnnotations([raw], true, annotation.pageId)[0] || null;
    }));
    updates.forEach((update, index) => {
      if (update) item.georeferenceAnnotations[index] = update;
    });
    if (updates.some(Boolean)) this.renderSidebar();
  }

  georeferenceRaster(manifest, currentCanvas, sourceUrl = this.state.currentUrl) {
    if (currentCanvas?.kind !== 'canvas' || !currentCanvas.imageCoversCanvas ||
        (!currentCanvas.image.staticUrl && !currentCanvas.image.serviceUrl)) return null;
    let base;
    try {
      base = manifest?.id
        ? new URL(manifest.id, sourceUrl || (typeof document !== 'undefined' ? document.baseURI : undefined)).href
        : sourceUrl || (typeof document !== 'undefined' ? document.baseURI : undefined);
    } catch (error) {
      console.warn('Invalid manifest URL for georeference target:', error);
      return null;
    }

    for (const annotation of currentCanvas.georeferenceAnnotations || []) {
      const type = annotation.transformation?.type || 'polynomial';
      const order = annotation.transformation?.options?.order ?? 1;
      if (annotation.selector || type !== 'polynomial' || Number(order) !== 1) continue;
      try {
        const target = new URL(annotation.target, base).href;
        const canvasId = new URL(currentCanvas.id, base).href;
        const serviceId = currentCanvas.image.serviceUrl
          ? new URL(currentCanvas.image.serviceUrl, base).href : null;
        if (target !== canvasId && target !== serviceId) continue;
      } catch {
        continue;
      }
      const width = annotation.resourceWidth || currentCanvas.canvasWidth || currentCanvas.image.width;
      const height = annotation.resourceHeight || currentCanvas.canvasHeight || currentCanvas.image.height;
      const coordinates = affineMapCorners(annotation.gcps, width, height);
      if (!coordinates) continue;
      const source = currentCanvas.image.staticUrl ||
        `${currentCanvas.image.serviceUrl}/full/!2048,2048/0/default.jpg`;
      return {
        canvasId: currentCanvas.id,
        url: this.resolveUrl(source, 'image'),
        coordinates,
        opacity: 0.7,
        attribution: 'Georeferenced from the current IIIF canvas',
        approximation: false,
      };
    }
    return null;
  }

  georeferenceOverlays(manifest, currentCanvas, sourceUrl = this.state.currentUrl) {
    if (currentCanvas?.kind !== 'canvas' || !currentCanvas.image?.serviceUrl) return [];
    const width = currentCanvas.canvasWidth || currentCanvas.image.width;
    const height = currentCanvas.canvasHeight || currentCanvas.image.height;
    if (!(width > 0) || !(height > 0)) return [];
    let base;
    try {
      base = manifest?.id
        ? new URL(manifest.id, sourceUrl || document.baseURI).href
        : sourceUrl || document.baseURI;
    } catch {
      return [];
    }
    const targetIds = new Set([currentCanvas.id, currentCanvas.image.serviceUrl].map((id) => {
      try { return new URL(id, base).href; } catch { return null; }
    }).filter(Boolean));
    const service = currentCanvas.image.serviceDetails;
    const serviceType = service?.type || service?.['@type'] || 'ImageService2';
    return (currentCanvas.georeferenceAnnotations || []).flatMap((annotation) => {
      if (!annotation.bodyLoaded || !annotation.usable || !annotation.raw || !annotation.raw.body) return [];
      let target;
      try { target = new URL(annotation.target, new URL(annotation.pageId || '', base).href).href; }
      catch { return []; }
      if (!targetIds.has(target)) return [];
      let raw = structuredClone(annotation.raw);
      raw.target = {
        type: 'SpecificResource',
        source: {
          id: this.resolveUrl(currentCanvas.image.serviceUrl, 'image'),
          type: String(serviceType).startsWith('ImageService') ? serviceType : 'ImageService2',
          width,
          height,
        },
        ...(raw.target?.selector ? { selector: structuredClone(raw.target.selector) } : {}),
      };
      raw = normalizeImageApiGeoreference(raw, width, height);
      raw = raw && normalizeSvgGeoreference(raw, width, height);
      if (!raw) return [];
      return [{
        id: annotation.id || `georeference-${currentCanvas.index}`,
        annotation: raw,
        title: currentCanvas.label,
      }];
    });
  }

  resolveAnnotationPageUrl(url, manifest, sourceUrl) {
    const source = sourceUrl ? new URL(sourceUrl, document.baseURI).href : document.baseURI;
    const base = manifest.id ? new URL(manifest.id, source).href : source;
    return new URL(url, base).href;
  }

  selectLocation(feature, navigateNavPlace = false) {
    const cIdx = feature?.properties?._canvasIndex;
    const region = feature?.properties?._focusRegion;
    const pane = this.getActivePane();
    if (Number.isInteger(cIdx)) {
      const canvas = pane.manifest?.canvases[cIdx];
      const focus = canvas && feature.properties._scope === 'annotation' && Array.isArray(region) && !feature.properties._focusUnavailable
        ? { xywh: region, canvasSize: { width: canvas.canvasWidth, height: canvas.canvasHeight } } : null;
      if (focus && cIdx === pane.index) {
        pane.controller.setGeographicRegion?.(focus);
      } else if (!focus && cIdx === pane.index) {
        pane.controller.setGeographicRegion?.(null);
      }
      if (focus && cIdx === pane.index && (pane.controller.awaitingImage || pane.controller.osd?.world?.getItemAt(0))) {
        pane.controller.focusAnnotation(focus);
      } else if (focus) {
        this.goToActiveCanvas(cIdx, { geographicFocus: focus });
      } else if (cIdx !== pane.index && (navigateNavPlace || feature.properties._scope === 'annotation')) {
        this.goToActiveCanvas(cIdx);
      }
    }
    this.options.onSelectLocation?.(feature, { canvasIndex: cIdx });
  }

  async mountNavMap(hostEl, featureCollection, raster, georeferences = []) {
    if (this.activeNavMap?.container === hostEl) {
      this.activeNavMap.setData(featureCollection);
      this.activeNavMap.setRaster(raster);
      this.activeNavMap.setGeoreferenceOverlays(georeferences);
      return;
    }

    this.destroyNavMap();
    const generation = this.navMapGeneration;
    const { NavPlaceMap } = await import('./navplace-map.js');
    if (this.navMapGeneration !== generation || this.sidebar.activeTab !== 'map' || !hostEl.isConnected) return;

    this.activeNavMap = new NavPlaceMap(hostEl, {
      featureCollection,
      raster,
      georeferences,
      mapStyle: this.options.mapStyle,
      baseMaps: this.options.baseMaps,
      fullSize: false,
      onSelectCanvas: (idx, feat) => {
        if (feat?.properties?._scope === 'annotation') this.selectLocation(feat, true);
        else this.goToActiveCanvas(idx);
      },
      onSelectFeature: (feat) => this.selectLocation(feat),
      onInitialFeature: (feat) => this.selectLocation(feat, true),
    });
  }

  async setGeoreferenceView(mode) {
    const nextMode = mode === 'map' ? 'map' : 'image';
    const stage = this.wrapper.querySelector('[data-el="georeference-map-stage"]');
    const osd = this.wrapper.querySelector('[data-el="osd-container"]');
    if (nextMode === 'map') {
      await this.mountPrimaryGeoreferenceMap(stage);
      if (!this.activePrimaryNavMap) return;
    } else {
      this.destroyPrimaryNavMap();
    }
    this.georeferenceView = nextMode;
    stage?.classList.toggle('hidden', nextMode !== 'map');
    osd?.classList.toggle('hidden', nextMode === 'map');
    this.wrapper.querySelector('[data-el="filter-bar"]')?.classList.add('hidden');
    this.wrapper.querySelector('[data-el="inspection-tools"]')?.classList.toggle('hidden', nextMode === 'map');
    this.wrapper.querySelector('[data-action="toggle-filters"]')?.setAttribute('aria-expanded', 'false');
    this.syncActiveControls();
    requestAnimationFrame(() => this.handleViewportResize());
  }

  async mountPrimaryGeoreferenceMap(host) {
    const { manifest, index, sourceUrl } = this.getActivePane();
    const canvas = manifest?.canvases[index];
    if (!host || !canvas) return;
    const georeferences = this.georeferenceOverlays(manifest, canvas, sourceUrl);
    const raster = this.options.mapRaster && canvas.id === this.options.mapRaster.canvasId
      ? { ...this.options.mapRaster, url: this.resolveUrl(this.options.mapRaster.url, 'image') }
      : georeferences.length ? null : this.georeferenceRaster(manifest, canvas, sourceUrl);
    if (!georeferences.length && !raster) return;
    this.destroyPrimaryNavMap();
    const generation = (this.primaryNavMapGeneration || 0) + 1;
    this.primaryNavMapGeneration = generation;
    const { NavPlaceMap } = await import('./navplace-map.js');
    if (generation !== this.primaryNavMapGeneration || !host.isConnected) return;
    const saved = this.georeferenceMapState || {};
    const selectedBaseMap = this.options.baseMaps[saved.baseMapIndex];
    this.activePrimaryNavMap = new NavPlaceMap(host, {
      featureCollection: {
        type: 'FeatureCollection',
        features: this.collectNavFeatures(manifest, canvas),
      },
      raster,
      georeferences,
      mapStyle: selectedBaseMap?.style || this.options.mapStyle,
      baseMaps: this.options.baseMaps,
      fullSize: true,
      onSelectCanvas: (idx, feat) => this.selectLocation(feat || null, true),
      onSelectFeature: (feat) => this.selectLocation(feat),
      onInitialFeature: (feat) => this.selectLocation(feat, true),
    });
    this.activePrimaryNavMap.rasterVisible = saved.visible ?? true;
    this.activePrimaryNavMap.rasterOpacity = saved.opacity ?? 0.7;
    if (this.activePrimaryNavMap.baseSelect && Number.isInteger(saved.baseMapIndex)) {
      this.activePrimaryNavMap.baseSelect.value = String(saved.baseMapIndex);
    }
    this.activePrimaryNavMap.updateRasterControl();
  }

  destroyPrimaryNavMap() {
    if (this.activePrimaryNavMap) {
      this.georeferenceMapState = {
        visible: this.activePrimaryNavMap.rasterVisible,
        opacity: this.activePrimaryNavMap.rasterOpacity,
        baseMapIndex: Number(this.activePrimaryNavMap.baseSelect?.value || 0),
      };
    }
    this.primaryNavMapGeneration = (this.primaryNavMapGeneration || 0) + 1;
    this.activePrimaryNavMap?.destroy?.();
    this.activePrimaryNavMap = null;
  }

  destroyNavMap() {
    this.navMapGeneration = (this.navMapGeneration || 0) + 1;
    this.activeNavMap?.destroy?.();
    this.activeNavMap = null;
  }

  async goToCanvas(index, { focusRegion, exactRegion, temporal, geographicFocus } = {}) {
    const manifest = this.state.manifest;
    if (!manifest || index < 0 || index >= manifest.canvases.length) return;

    this.activeStructureRegion = Array.isArray(exactRegion) && exactRegion.length === 4
      ? { canvasIndex: index, xywh: [...exactRegion] }
      : null;
    this.osdController.setStructureRegion?.(
      this.activeStructureRegion?.xywh,
      this.activeStructureRegion ? {
        width: manifest.canvases[index].canvasWidth,
        height: manifest.canvases[index].canvasHeight,
      } : null,
    );
    this.state.canvasIndex = index;
    this.canvasTimeline?.setActive(index);
    this.state.modelStats = null;
    const item = manifest.canvases[index];
    const choiceSelect = this.wrapper.querySelector('[data-el="image-choice"]');
    if (choiceSelect) {
      const selectedId = this.selectedImageIds?.get(item);
      choiceSelect.replaceChildren(...(item.layers || []).map((layer, layerIndex) => {
        const option = document.createElement('option');
        option.value = String(layerIndex);
        option.textContent = layer.label;
        const layerId = layer.id || layer.staticUrl || layer.infoJsonUrl;
        option.selected = selectedId ? layerId === selectedId : layerIndex === 0;
        return option;
      }));
      choiceSelect.hidden = (item.layers?.length || 0) < 2;
    }
    const imageSelection = item.layers?.find((layer) =>
      (layer.id || layer.staticUrl || layer.infoJsonUrl) === this.selectedImageIds?.get(item));
    const displayItem = imageSelection ? { ...item, image: { ...item.image, ...imageSelection } } : item;
    const inlineStylesheets = [...new Set(
      (item.annotations || []).map((annotation) => annotation.stylesheet).filter(Boolean)
    )];
    if (inlineStylesheets.length) {
      this.loadAnnotationStylesheets(inlineStylesheets).catch((error) =>
        console.error('Could not load annotation stylesheet:', error));
    }
    if (this.georeferenceView !== 'image') {
      this.georeferenceView = 'image';
      this.destroyPrimaryNavMap();
      this.wrapper.querySelector('[data-el="georeference-map-stage"]')?.classList.add('hidden');
      this.wrapper.querySelector('[data-el="osd-container"]')?.classList.remove('hidden');
    }
    if (this.transformCanvas && this.transformCanvas !== item && !this.options.persistCanvasTransform) {
      this.osdController.resetTransform();
      this.syncTransformUI();
    }
    this.transformCanvas = item;
    this.jsonInspector?.setCanvas(index);
    this.inspectionTools?.setCanvas(manifest, index);
    this.annotationEditor?.setCanvas(item);
    this.imageDownload?.setCanvas(item);

    const osdEl = this.wrapper.querySelector('[data-el="osd-container"]');
    const sceneEl = this.wrapper.querySelector('[data-el="scene-container"]');
    const mediaEl = this.wrapper.querySelector('[data-el="media-container"]');
    const zoomControls = this.wrapper.querySelector('[data-el="zoom-controls"]');
    const filterBar = this.wrapper.querySelector('[data-el="filter-bar"]');

    if (this.activeMedia && this.mediaCanvas === item && temporal) {
      this.activeMedia.seek(temporal);
      this.renderSidebar();
      return;
    }
    this.mediaAuthPrompt.clear();
    this.imageAccess.clear();
    const mediaGeneration = (this.mediaAuthGeneration || 0) + 1;
    this.mediaAuthGeneration = mediaGeneration;
    this.destroyMedia();
    this.timedImageStage?.destroy();
    this.timedImageStage = null;
    mediaEl.classList.add('hidden');
    if (item.kind === 'media') {
      this.destroySceneViewer();
      this.osdController.clearAnnotations();
      this.osdController.osd?.close();
      osdEl.classList.add('hidden');
      sceneEl.classList.add('hidden');
      mediaEl.classList.remove('hidden');
      const mountMedia = (replacement = null, credentials = false) => {
        if (this.mediaAuthGeneration !== mediaGeneration || !(replacement?.url || item.media.url)) return;
        this.destroyMedia();
        const displayed = replacement ? { ...item, media: { ...item.media, ...replacement } } : item;
        this.activeMedia = new MediaStage(mediaEl, displayed, (url, type) => this.resolveUrl(url, type), {
          credentials,
          translate: this.translate,
          htmlSanitization: this.options.htmlSanitization,
          locale: this.state.language,
          onError: () => {
            if (replacement || this.mediaAuthGeneration !== mediaGeneration) return;
            inspectMediaFailure(this.mediaAuthPrompt, item, () => this.goToCanvas(index, { temporal }))
              .catch((error) => {
                if (error.name !== 'AbortError' && this.mediaAuthGeneration === mediaGeneration) this.setError(`Media authorization failed: ${error.message}`);
              });
          },
        });
        this.mediaCanvas = item;
        if (temporal) this.activeMedia.seek(temporal);
      };
      if (item.media.authServices.length) {
        inspectMediaAccess(this.mediaAuthPrompt, item, () => this.goToCanvas(index, { temporal }))
          .then(({ restricted, replacement }) => {
          if (this.mediaAuthGeneration !== mediaGeneration) return;
          if (!restricted || replacement) mountMedia(replacement, !restricted && !replacement);
        }).catch((error) => {
          if (error.name !== 'AbortError' && this.mediaAuthGeneration === mediaGeneration) this.setError(`Media authorization failed: ${error.message}`);
        });
      } else {
        mountMedia();
      }
      const focusedControl = zoomControls?.contains(activeElement(this.wrapper)) || filterBar?.contains(activeElement(this.wrapper));
      if (focusedControl) this.wrapper.querySelector('[data-el="viewer-root"]')?.focus();
    } else if (item.kind === 'scene' && item.scene?.modelUrl) {
      this.osdController.clearAnnotations();
      const focusedControl = zoomControls?.contains(activeElement(this.wrapper)) ||
        filterBar?.contains(activeElement(this.wrapper));
      osdEl?.classList.add('hidden');
      zoomControls?.classList.add('hidden');
      zoomControls?.classList.remove('inline-flex');
      filterBar?.classList.add('hidden');
      this.wrapper.querySelector('[data-action="toggle-filters"]')?.setAttribute('aria-expanded', 'false');
      if (focusedControl) this.wrapper.querySelector('[data-el="viewer-root"]')?.focus();
      sceneEl?.classList.remove('hidden');
      this.mountSceneViewer(sceneEl, item);
    } else {
      this.destroySceneViewer();
      sceneEl?.classList.add('hidden');
      osdEl?.classList.remove('hidden');
      zoomControls?.classList.remove('hidden');
      zoomControls?.classList.add('inline-flex');

      const openImage = (result) => {
        if (this.mediaAuthGeneration !== mediaGeneration || !result) return;
        const { source: tileSource, protectedResource, bearer } = result;
        const access = protectedResource || bearer ? { protectedResource, bearer } : null;
        const focus = geographicFocus || (Array.isArray(exactRegion) && exactRegion.length === 4
          ? { xywh: exactRegion, exactView: true }
          : Array.isArray(focusRegion) && focusRegion.length === 4 ? { xywh: focusRegion } : null);
        const annotations = Array.isArray(exactRegion) && exactRegion.length === 4
          ? [...item.annotations, {
            id: 'iiif-content-state-region',
            text: 'Content State region',
            xywh: exactRegion,
            canvasSize: { width: item.canvasWidth, height: item.canvasHeight },
          }]
          : [...item.annotations, ...(item.geographicAnnotations || []).map((annotation) => ({
            id: annotation.id,
            motivation: 'geographic',
            text: extractLangValue(annotation.feature?.properties?.label, this.state.language) || 'Geographic annotation',
            xywh: annotation.xywh,
            canvasSize: { width: item.canvasWidth, height: item.canvasHeight },
            geographicRegion: true,
          }))];
        const addComposite = () => this.osdController.addCompositeLayers(
          item.compositeLayers || [], { width: item.canvasWidth, height: item.canvasHeight },
          (url, type) => this.resolveUrl(url, type),
        );
        const displayedAnnotations = [
          ...annotations,
          ...(item.paintedContent || []),
        ].map((annotation) => annotation.canvasSize ? annotation : {
          ...annotation,
          canvasSize: { width: item.canvasWidth, height: item.canvasHeight },
        });
        if (access) this.osdController.open(tileSource, displayedAnnotations, focus, access);
        else if (focus) this.osdController.open(tileSource, displayedAnnotations, focus);
        else this.osdController.open(tileSource, displayedAnnotations);
        if (geographicFocus) {
          this.osdController.setGeographicRegion?.(geographicFocus);
        } else if (exactRegion) {
          this.osdController.setGeographicRegion?.(null);
        }
        if (item.compositeLayers?.length) {
          this.osdController.osd.addOnceHandler?.('open', addComposite);
        }
      };
      if (item.timedImages?.length && item.duration) {
        this.timedImageStage = new TimedImageStage(osdEl, {
          duration: item.duration,
          images: item.timedImages,
          repeat: manifest.behavior?.includes('repeat'),
          onChange: async (timedImage) => {
            const image = timedImage.image;
            const generation = ++this.timedImageGeneration;
            if (!image.authServices?.length) {
              const source = image.serviceUrl
                ? this.resolveUrl(`${image.serviceUrl}/info.json`, 'image')
                : image.staticUrl
                  ? { type: 'image', url: this.resolveUrl(image.staticUrl, 'image') }
                  : null;
              if (source && this.mediaAuthGeneration === mediaGeneration &&
                  this.timedImageGeneration === generation) {
                this.osdController.open(source);
              }
              return;
            }
            const synthetic = {
              image: {
                ...image,
                infoJsonUrl: image.serviceUrl
                  ? `${image.serviceUrl}/info.json`
                  : null,
                authServices: image.authServices,
              },
            };
            try {
              const result = await this.imageAccess.resolve(
                synthetic, () => this.goToCanvas(index));
              if (!result || this.mediaAuthGeneration !== mediaGeneration ||
                  this.timedImageGeneration !== generation) return;
              const access = result.protectedResource || result.bearer
                ? { protectedResource: result.protectedResource, bearer: result.bearer } : null;
              this.osdController.open(result.source, [], null, access);
            } catch (error) {
              if (error.name !== 'AbortError' && this.mediaAuthGeneration === mediaGeneration) {
                this.setError(`Could not load timed image: ${error.message}`);
              }
            }
          },
        });
      }
      const paged = manifest.behavior?.includes('paged') &&
        manifest.canvases.every((canvas) => canvas.kind === 'canvas');
      const continuous = !paged && manifest.behavior?.includes('continuous') &&
        manifest.canvases.every((canvas) => canvas.kind === 'canvas' &&
          (canvas.image.infoJsonUrl || canvas.image.staticUrl));
      if (paged) {
        this.osdController.clearAnnotations();
        this.osdController.osd?.close();
        const openSpread = async () => {
          const spread = this.pagedSpreads().find((indices) => indices.includes(index)) || [index];
          const entries = [];
          for (const canvasIndex of spread) {
            const canvas = manifest.canvases[canvasIndex];
            let result;
            if (!canvas.image.infoJsonUrl && !canvas.image.authServices?.length) {
              result = {
                source: { type: 'image', url: this.resolveUrl(canvas.image.staticUrl, 'image') },
                protectedResource: false,
              };
            } else {
              result = await this.imageAccess.resolve(
                canvas, () => this.goToCanvas(canvasIndex, { focusRegion, exactRegion, geographicFocus }));
            }
            if (!result || this.mediaAuthGeneration !== mediaGeneration) return;
            entries.push({
              source: result.source,
              access: result.protectedResource || result.bearer
                ? { protectedResource: result.protectedResource, bearer: result.bearer } : null,
              canvasWidth: canvas.canvasWidth,
              canvasHeight: canvas.canvasHeight,
            });
          }
          this.osdController.openContinuous(entries, {
            viewingDirection: manifest.viewingDirection,
            activeIndex: 0,
            pagedSpread: true,
          });
        };
        openSpread().catch((error) => {
          if (error.name !== 'AbortError' && this.mediaAuthGeneration === mediaGeneration) {
            this.setError(`Could not compose paged canvas spread: ${error.message}`);
          }
        });
      } else if (continuous) {
        this.osdController.clearAnnotations();
        this.osdController.osd?.close();
        const openSequence = async () => {
          const entries = [];
          for (const canvas of manifest.canvases) {
            let result;
            if (!canvas.image.infoJsonUrl && !canvas.image.authServices?.length) {
              result = {
                source: { type: 'image', url: this.resolveUrl(canvas.image.staticUrl, 'image') },
                protectedResource: false,
              };
            } else {
              result = await this.imageAccess.resolve(
                canvas, () => this.goToCanvas(index, { focusRegion, exactRegion, geographicFocus }));
            }
            if (!result || this.mediaAuthGeneration !== mediaGeneration) return;
            entries.push({
              source: result.source,
              access: result.protectedResource || result.bearer
                ? { protectedResource: result.protectedResource, bearer: result.bearer } : null,
              canvasWidth: canvas.canvasWidth,
              canvasHeight: canvas.canvasHeight,
            });
          }
          this.osdController.openContinuous(entries, {
            viewingDirection: manifest.viewingDirection,
            activeIndex: index,
          });
        };
        openSequence().catch((error) => {
          if (error.name !== 'AbortError' && this.mediaAuthGeneration === mediaGeneration) {
            this.setError(`Could not compose continuous canvas sequence: ${error.message}`);
          }
        });
      } else if (!displayItem.image.infoJsonUrl && !displayItem.image.authServices?.length) {
        if (displayItem.image.staticUrl) {
          openImage({ source: { type: 'image', url: this.resolveUrl(displayItem.image.staticUrl, 'image') }, protectedResource: false });
        } else {
          this.osdController.clearAnnotations();
          this.osdController.osd?.close();
        }
      } else {
        this.osdController.clearAnnotations();
        this.osdController.osd?.close();
        this.imageAccess.resolve(displayItem, () => this.goToCanvas(index, { focusRegion, exactRegion, geographicFocus }))
          .then(openImage).catch((error) => {
            if (error.name !== 'AbortError' && this.mediaAuthGeneration === mediaGeneration) this.setError(`Image authorization failed: ${error.message}`);
          });
      }
    }

    const pager = this.wrapper.querySelector('[data-el="pager-controls"]');
    const counter = this.wrapper.querySelector('[data-el="canvas-counter"]');
    if (pager && counter) {
      const showPager = manifest.canvases.length > 1;
      const focusedControl = !showPager && pager.contains(activeElement(this.wrapper));
      pager.classList.toggle('hidden', !showPager);
      pager.classList.toggle('inline-flex', showPager);
      if (focusedControl) this.wrapper.querySelector('[data-el="viewer-root"]')?.focus();
      counter.textContent = `${index + 1} / ${manifest.canvases.length}`;
      counter.setAttribute('aria-label', `Canvas ${index + 1} of ${manifest.canvases.length}`);
    }
    const status = this.wrapper.querySelector('[data-el="status-message"]');
    if (status) {
      status.textContent = this.t('stage.canvasAnnouncement', {
        current: index + 1,
        total: manifest.canvases.length,
        label: item.label,
      });
    }

    this.filmstrip.setActive(index);
    this.comparison?.updateSync();
    this.syncActiveControls();
    this.renderSidebar();
    this.options.onCanvasChange?.(item, index);

    if (item.navPlaceRefUrl && !item.navPlaceLoaded) {
      await this.loadExternalNavPlace(item.navPlaceRefUrl, {
        scope: 'canvas',
        canvasIndex: item.index,
        canvasLabel: item.label,
      });
    }

    if (item.externalAnnotationUrls?.length && !item.externalAnnotationsLoaded) {
      await this.loadExternalAnnotations(item, manifest);
    }
    this.loadTranscripts(item).catch((error) => this.setError(`Unable to load transcript: ${error.message}`));
    if (item.georeferenceAnnotations?.some((annotation) => !annotation.bodyLoaded)) {
      try {
        await this.loadReferencedGeoreferenceBodies(item, manifest);
      } catch (error) {
        console.error('Could not load georeference body:', error);
      }
    }
  }

  async loadExternalAnnotations(item, manifest) {
    item.externalAnnotationsLoaded = true;
    try {
      const fetched = await Promise.all(
        item.externalAnnotationUrls.map(async (rawUrl) => {
          const pageUrl = this.resolveAnnotationPageUrl(rawUrl, manifest, this.state.currentUrl);
          const { list, pageUrls } = await this.fetchAnnotationCollection(pageUrl);
          const group = item.externalAnnotationGroups?.find((entry) =>
            entry.url.split('#')[0] === rawUrl.split('#')[0]);
          const canvasId = item.id.split('#')[0];
          const canvasAnnotations = list.filter((annotation) => {
            const target = annotation?.target;
            if (typeof target === 'string') return target.split('#')[0] === canvasId;
            const source = target?.source;
            const sourceId = typeof source === 'string'
              ? source
              : source?.id || source?.['@id'] || target?.id || '';
            return !sourceId || sourceId.split('#')[0] === canvasId;
          });
          return {
            annotations: parseAnnotationItems(canvasAnnotations, manifest.isV3, this.state.language)
              .map((annotation) => ({
                ...annotation,
                collectionId: group?.id || null,
                collectionLabel: group?.label || null,
              })),
            captions: parseCaptionTracks([{ items: list, resources: list }], this.state.language),
            geographic: parseGeographicAnnotations(list, manifest.isV3, pageUrls[0] || pageUrl),
            georeferences: parseGeoreferenceAnnotations(list, manifest.isV3, pageUrls[0] || pageUrl),
          };
        })
      );

      const newAnnos = fetched.flatMap((result) => result.annotations);
      const newGeographic = fetched.flatMap((result) => result.geographic);
      const newGeoreferences = fetched.flatMap((result) => result.georeferences);
      const captions = fetched.flatMap((result) => result.captions);
      await this.loadAnnotationStylesheets([...new Set(
        [...item.annotations, ...newAnnos].map((anno) => anno.stylesheet).filter(Boolean)
      )]);
      if (newAnnos.length || newGeographic.length || newGeoreferences.length || captions.length) {
        item.annotations.push(...newAnnos);
        item.geographicAnnotations.push(...newGeographic);
        item.georeferenceAnnotations.push(...newGeoreferences);
        if (item.kind === 'media' && captions.length) {
          const known = new Set(item.media.tracks.map((track) => track.url));
          item.media.tracks.push(...captions.filter((track) => !known.has(track.url)));
        }

        if (this.state.manifest?.canvases[this.state.canvasIndex] === item) {
          if (item.kind === 'media' && captions.length && this.activeMedia) {
            this.activeMedia.addTracks(captions);
          }

          const boxed = item.annotations.filter((a) =>
            (Array.isArray(a.xywh) && a.xywh.length === 4) || Array.isArray(a.polygon));
          if (boxed.length && item.kind === 'canvas' && (item.image.infoJsonUrl || item.image.staticUrl)) {
            this.osdController.renderAnnotationOverlays(boxed);
          }
          this.renderSidebar();
        }
        if (this.comparison?.manifest?.canvases[this.comparison.index] === item) {
          if (item.kind === 'canvas') this.comparison.osd.renderAnnotationOverlays(item.annotations.filter((a) =>
            (Array.isArray(a.xywh) && a.xywh.length === 4) || Array.isArray(a.polygon)));
          this.renderSidebar();
        }
      }
    } catch (error) {
      item.externalAnnotationsLoaded = false;
      console.error('Could not load external annotations:', error);
    }
    try {
      await this.loadReferencedGeoreferenceBodies(item, manifest);
    } catch (error) {
      console.error('Could not load georeference body:', error);
    }
  }

  async loadAnnotationStylesheets(urls) {
    for (const url of urls) {
      const resolved = this.resolveUrl(url, 'annotation');
      const existing = [...this.shadowRoot.querySelectorAll('style[data-annotation-style]')]
        .find((style) => style.dataset.annotationStyle === resolved);
      const existingLink = [...this.shadowRoot.querySelectorAll('link[data-annotation-style]')]
        .find((link) => link.dataset.annotationStyle === resolved);
      if (existing || existingLink) continue;
      try {
        const response = await fetch(resolved, { ...this.options.fetchOptions });
        if (!response.ok) throw new Error(`Stylesheet HTTP ${response.status}`);
        const css = sanitizeAnnotationCss(await response.text());
        const style = document.createElement('style');
        style.dataset.annotationStyle = resolved;
        style.textContent = css;
        this.shadowRoot.append(style);
      } catch (error) {
        if (error?.name === 'AbortError') throw error;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = resolved;
        link.dataset.annotationStyle = resolved;
        this.shadowRoot.append(link);
      }
    }
  }

  async fetchAnnotationCollection(startUrl) {
    const list = [];
    const pageUrls = [];
    const visited = new Set();
    let url = startUrl;
    let followPages = false;
    for (let page = 0; url && page < 100; page += 1) {
      const absolute = new URL(url, startUrl).href;
      if (visited.has(absolute)) break;
      visited.add(absolute);
      const response = await fetch(this.resolveUrl(absolute, 'annotation'));
      if (!response.ok) throw new Error(`Annotation HTTP ${response.status}`);
      const data = await response.json();
      pageUrls.push(absolute);
      if (Array.isArray(data.items)) list.push(...data.items);
      if (Array.isArray(data.resources)) list.push(...data.resources);
      if (data.type === 'AnnotationCollection') {
        followPages = true;
        url = data.first?.id || data.first?.['@id'] || data.first || '';
      } else if (followPages) {
        const next = data.next?.id || data.next?.['@id'] || data.next ||
          data['dcterms:next']?.['@id'];
        url = next || '';
      } else {
        url = '';
      }
    }
    return { list, pageUrls };
  }

  async mountSceneViewer(container, item) {
    this.destroySceneViewer();
    if (!container) return;
    const generation = this.sceneGeneration;

    const resolvedModelUrl = this.resolveUrl(item.scene.modelUrl, 'model');

    if (typeof this.options.onSelectScene === 'function') {
      this.activeModelViewer = this.options.onSelectScene(
        container,
        { ...item.scene, modelUrl: resolvedModelUrl },
        {
          theme: this.state.theme,
          title: item.label,
          locale: this.state.locale,
        }
      );
      return;
    }

    const { BuiltInSceneViewer } = await import('./scene-viewer.js');
    if (this.sceneGeneration !== generation || this.state.manifest?.canvases[this.state.canvasIndex] !== item) return;

    this.activeModelViewer = new BuiltInSceneViewer(container, item.scene, {
      theme: this.state.theme,
      title: item.label,
      resolvedModelUrl,
      translate: this.translate,
      dracoDecoderPath: this.options.dracoDecoderPath,
      onModelLoaded: (stats) => {
        this.state.modelStats = stats;
        this.renderSidebar();
      },
    });
  }

  destroyMedia() {
    this.activeMedia?.destroy();
    this.activeMedia = null;
    this.mediaCanvas = null;
    this.timedImageStage?.destroy();
    this.timedImageStage = null;
    this.timedImageGeneration = (this.timedImageGeneration || 0) + 1;
  }

  destroySceneViewer() {
    this.sceneGeneration = (this.sceneGeneration || 0) + 1;
    this.activeModelViewer?.destroy?.();
    this.activeModelViewer = null;
    const sceneEl = this.wrapper.querySelector('[data-el="scene-container"]');
    if (sceneEl) sceneEl.innerHTML = '';
  }

  renderSidebar() {
    const { manifest, index, search, sourceUrl } = this.getActivePane();
    const context = this.wrapper.querySelector('[data-el="compare-context"]');
    context.hidden = !this.comparison;
    if (this.comparison) {
      context.textContent = this.comparison.activePane === 'primary'
        ? this.t('sidebar.comparePrimary')
        : this.t('sidebar.compareSecondary');
    }

    if (!manifest) return;
    const currentCanvas = manifest.canvases[index];
    const georeferenceWarnings = (currentCanvas?.georeferenceAnnotations || [])
      .flatMap((annotation) => annotation.warnings || []);
    this.setGeoreferenceWarning([...new Set(georeferenceWarnings)].join(' '));
    const configuredRaster = this.options.mapRaster;
    const configuredMapRaster = configuredRaster && currentCanvas?.id === configuredRaster.canvasId
      ? { ...configuredRaster, url: this.resolveUrl(configuredRaster.url, 'image') } : null;
    const georeferenceOverlays = configuredMapRaster ? [] : this.georeferenceOverlays(manifest, currentCanvas, sourceUrl);
    const mapRaster = configuredMapRaster || (georeferenceOverlays.length
      ? null : this.georeferenceRaster(manifest, currentCanvas, sourceUrl));
    const navFeatures = this.collectNavFeatures(manifest, currentCanvas);
    const activeLayerIds = new Set(this.activeLayerIds || []);
    const layerAnnotations = (currentCanvas?.layers || []).flatMap((layer) =>
      (layer.annotations || []).map((annotation) => ({
        ...annotation,
        layerVisible: activeLayerIds.has(layer.id),
      })));
    const geographicAnnotations = (currentCanvas?.geographicAnnotations || []).map((annotation) => ({
      id: annotation.id,
      motivation: 'geographic',
      text: extractLangValue(annotation.feature?.properties?.label, this.state.language) || 'Geographic annotation',
      xywh: annotation.xywh,
      canvasSize: { width: currentCanvas.canvasWidth, height: currentCanvas.canvasHeight },
      geographicRegion: true,
    })).filter((geoAnnotation) =>
      !(currentCanvas?.annotations || []).some((annotation) =>
        Array.isArray(annotation.xywh) && Array.isArray(geoAnnotation.xywh) &&
        annotation.xywh.length === 4 && geoAnnotation.xywh.length === 4 &&
        annotation.xywh.every((value, position) => value === geoAnnotation.xywh[position])));
    const annotationsForPane = [
      ...(currentCanvas?.annotations || []),
      ...geographicAnnotations,
      ...layerAnnotations,
    ];
    const sidebarCanvas = annotationsForPane === currentCanvas?.annotations ? currentCanvas : {
      ...currentCanvas,
      annotations: annotationsForPane,
    };
    if (this.sidebar.activeTab === 'map' && !navFeatures.length && !mapRaster && !georeferenceOverlays.length) this.destroyNavMap();
    this.sidebar.render(manifest, sidebarCanvas, {
      manifestUrl: sourceUrl || '',
      modelStats: this.comparison?.activePane === 'secondary' ? this.comparison.modelStats : this.state.modelStats,
      hasRemoteSearch: search.hasRemoteSearch(),
      navFeatures,
      mapRaster,
      georeferenceOverlays,
      temporal: (this.comparison?.activePane === 'secondary' ? this.comparison.media : this.activeMedia)?.fragment || null,
      collectionPath: this.collectionPath,
      activeStructureRegion: this.activeStructureRegion,
    });
  }

  async loadTranscripts(item) {
    if (!this.options.transcripts || item.kind !== 'media' || item.transcripts) return;
    const resources = (item.media.renderings || []).filter((resource) =>
      /^(text\/plain|text\/vtt|application\/x-subrip)(?:\s*;|$)/i.test(resource.format || '') ||
      /\.(txt|vtt|srt)$/i.test(resource.id || ''));
    const base = new URL(this.manifestSourceUrl || this.state.manifest?.id || document.baseURI, document.baseURI);
    item.transcripts = await Promise.all(resources.map(async (resource) => {
      const response = await fetch(this.resolveUrl(new URL(resource.id, base).href, 'asset'));
      if (!response.ok) throw new Error(`Transcript HTTP ${response.status}`);
      return { ...resource, text: await readTranscriptText(response, resource.format) };
    }));
    if (this.state.manifest?.canvases[this.state.canvasIndex] === item) this.renderSidebar();
  }

  async downloadTranscript(id, base, button) {
    button.disabled = true;
    this.setError(null);
    let objectUrl;
    try {
      const url = new URL(id, new URL(base, document.baseURI));
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Unsupported transcript URL.');
      const response = await fetch(this.resolveUrl(url.href, 'asset'));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const text = await readTranscriptText(response, button.dataset.transcriptFormat);
      objectUrl = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = 'transcript.txt';
      document.body.append(link);
      link.click();
      link.remove();
    } catch (error) {
      this.setError(this.t('sidebar.downloadTextFailed', { error: error.message }));
    } finally {
      button.disabled = false;
      if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    }
  }

  async copyToClipboard(text, btn) {
    try {
      await navigator.clipboard.writeText(text);
      const original = btn.textContent;
      btn.textContent = this.t('metadata.copied');
      setTimeout(() => {
        btn.textContent = original;
      }, 1500);
    } catch {
      // Clipboard API unavailable
    }
  }

  setLoading(loading) {
    this.wrapper.querySelector('[data-el="loading-box"]')?.classList.toggle('hidden', !loading);
    const status = this.wrapper.querySelector('[data-el="status-message"]');
    const loadingText = this.t('stage.loadingAnnouncement');
    if (status && loading) {
      this._lastLoadingStatus = loadingText;
      status.textContent = loadingText;
    } else if (status && this._lastLoadingStatus && status.textContent === this._lastLoadingStatus) {
      status.textContent = '';
    }
  }

  setGeoreferenceWarning(message) {
    const box = this.wrapper.querySelector('[data-el="georeference-warning-box"]');
    if (!box) return;
    box.textContent = message || '';
    box.classList.toggle('hidden', !message);
  }

  setError(message) {
    this.collectionBrowser?.setError(message);
    const box = this.wrapper.querySelector('[data-el="error-box"]');
    if (!box) return;
    box.textContent = message || '';
    box.classList.toggle('hidden', !message);
    const alert = this.wrapper.querySelector('[data-el="error-message"]');
    if (alert) alert.textContent = message || '';
  }

  destroy() {
    this.kiosk?.destroy();
    this.exitSideBySide();
    this.fetchAbortController?.abort();
    this.authPrompt?.destroy();
    this.mediaAuthGeneration = (this.mediaAuthGeneration || 0) + 1;
    this.mediaAuthPrompt?.destroy();
    this.imageAccess?.destroy();
    this.authTokens.clear();
    this.searchController?.destroy();
    this.fullscreen?.destroy();
    this.destroyNavMap();
    this.destroyPrimaryNavMap();
    this.destroyMedia();
    this.destroySceneViewer();
    this.inspectionTools?.destroy();
    this.annotationEditor?.destroy();
    this.jsonInspector?.destroy();
    this.imageDownload?.destroy();
    this.sidebarResizer?.destroy();
    this.osdController?.destroy();
    this.wrapper.remove();
    this.styleElement.remove();
  }
}

export {
  BUILTIN_VIEWER_LOCALES,
  IIIF_LOCALE_STORAGE_KEY,
  BUILTIN_LOCALES,
  IIIF_VIEWER_LOCALE_STORAGE_KEY,
  IIIF_VIEWER_LOCALE_CHANGE_EVENT,
  registerLocale,
  getRegisteredLocales,
  normalizeLocaleCode,
  detectBrowserLocale,
  getLocaleInfo,
  getLocaleDirection,
  resolveMessages,
  formatMessage,
  createTranslator,
  createW3CAnnotation,
  parseW3CAnnotation,
  createW3CAnnotationPage,
  IIIF_VIEWER_ANNOTATION_CREATE_EVENT,
  IIIF_VIEWER_ANNOTATION_UPDATE_EVENT,
  IIIF_VIEWER_ANNOTATION_DELETE_EVENT,
  IIIF_VIEWER_ANNOTATION_SELECT_EVENT,
};