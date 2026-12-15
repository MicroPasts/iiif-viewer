// Declaration-only public API. The runtime implementation is src/index.js.

/** @typedef {'light' | 'dark'} ViewerTheme */
/** @typedef {'ltr' | 'rtl'} ViewerDirection */
/** @typedef {'en' | 'fr' | 'de' | 'es' | 'it' | 'cy' | 'ar' | 'nl' | 'pt' | 'el' | 'ja' | (string & {})} ViewerLocale */
/** @typedef {{code: string, label: string, nativeLabel: string, dir: ViewerDirection}} ViewerLocaleInfo */
/** @typedef {Record<string, string>} ViewerMessages */
/** @typedef {{syncManifestLanguage?: boolean, silent?: boolean}} SetLocaleOptions */
/** @typedef {'brightness' | 'contrast' | 'saturation' | 'hue' | 'sepia' | 'blur' | 'opacity' | 'gamma' | 'sharpen' | 'grayscale' | 'invert'} ImageFilterControl */
/** @typedef {'manifest' | 'image' | 'media' | 'model' | 'thumbnail' | 'annotation' | 'search' | 'navplace' | 'asset'} ResourceType */
/** @typedef {'metadata' | 'structures' | 'annotations' | 'search' | 'map'} SidebarTab */
/** @typedef {{[key: `--iiif-${string}`]: string | null}} ThemeVars */
/** @typedef {Record<string, unknown>} IIIFResource */

/**
 * @typedef {object} ProxyRouteRule
 * @property {string | RegExp} match
 * @property {string} replace
 * @property {ResourceType[]} [types]
 */
/** @typedef {(url: string, resourceType: ResourceType) => string | null | undefined} ProxyRouteResolver */
/** @typedef {Record<string, string> | ProxyRouteRule[] | ProxyRouteResolver} ProxyRoutes */

/**
 * @typedef {object} InspectionToolsOptions
 * @property {boolean} [physicalRuler]
 * @property {boolean} [layersCurtain]
 * @property {boolean} [measurement]
 * @property {boolean | {controls: ImageFilterControl[]}} [imageFilters]
 */
/**
 * @typedef {object} ImageDownloadOptions
 * @property {number[]} [widths]
 * @property {number} [maxPixels]
 * @property {number | null} [maxWidth]
 * @property {number | null} [maxHeight]
 * @property {Array<{width: number, height: number}>} [excludeSizes]
 * @property {boolean} [allowOriginal]
 */
/**
 * @typedef {object} ExternalViewersOptions
 * @property {'append' | 'replace'} [mode]
 * @property {Array<{label: string, url: string}>} [viewers]
 */
/** @typedef {{prefix: string}} PermalinkOptions */
/** @typedef {{shortcut?: string, inactivityMs?: number}} KioskOptions */
/** @typedef {{start: number, end: number | null}} TemporalFragment */
/** @typedef {{rawLabel: unknown, rawValue: unknown, label: string, value: string}} MetadataEntry */
/**
 * @typedef {object} NormalizedCollectionItem
 * @property {'collection' | 'manifest'} kind
 * @property {string | null} id
 * @property {string} label
 * @property {string} summary
 * @property {string | null} thumbnail
 * @property {string | null} navDate
 * @property {IIIFResource} raw
 */
/**
 * @typedef {object} ParsedCollection
 * @property {string | null} id
 * @property {string} label
 * @property {string} summary
 * @property {string | null} thumbnail
 * @property {MetadataEntry[]} metadata
 * @property {NormalizedCollectionItem[]} items
 * @property {IIIFResource} raw
 * @property {string} baseUrl
 */
/**
 * @typedef {object} NormalizedImage
 * @property {string | null} thumbnail
 * @property {number | null} width
 * @property {number | null} height
 * @property {string | null} [serviceUrl]
 * @property {unknown} [serviceProfile]
 * @property {IIIFResource | null} [serviceDetails]
 * @property {IIIFResource[]} [authServices]
 * @property {string | null} [infoJsonUrl]
 * @property {string | null} [staticUrl]
 */
/** @typedef {{id: string, motivation: string, text: string, rawText?: unknown, imageUrl?: string | null, linkTarget?: string | null, collectionId?: string | null, collectionLabel?: string | null, stylesheet?: string | null, bodyStyleClass?: string | null, targetStyleClass?: string | null, target: string, xywh: number[] | null, point?: boolean, polygon?: number[][] | null, temporal?: TemporalFragment | null}} NormalizedAnnotation */
/** @typedef {{id: string, target: string, pageId: string, xywh: number[] | null, feature: IIIFResource}} GeographicAnnotation */
/** @typedef {{resourceCoords: number[], geoCoords: number[], featureId: string}} GroundControlPoint */
/**
 * @typedef {object} GeoreferenceAnnotation
 * @property {string} id
 * @property {string} target
 * @property {string} pageId
 * @property {IIIFResource | null} selector
 * @property {IIIFResource | null} transformation
 * @property {GroundControlPoint[]} gcps
 * @property {number | null} resourceWidth
 * @property {number | null} resourceHeight
 * @property {string} bodyRefUrl
 * @property {boolean} bodyLoaded
 * @property {IIIFResource} raw
 * @property {string[]} warnings
 * @property {boolean} usable
 */
/**
 * @typedef {object} NormalizedScene
 * @property {string | null} modelUrl
 * @property {string} format
 * @property {IIIFResource[]} transforms
 * @property {string | null} thumbnail
 */
/**
 * @typedef {object} NormalizedMedia
 * @property {'video' | 'audio'} type
 * @property {string | null} url
 * @property {string} format
 * @property {number | null} duration
 * @property {string | null} poster
 * @property {{url: string, label: string} & NormalizedImage | null} accompanyingImage
 * @property {string | null} placeholderLabel
 * @property {Array<{url: string, format: string, label: string}>} alternatives
 * @property {Array<{id: string, label: string, format: string}>} renderings
 * @property {Array<{type: 'image' | 'text', url?: string, value?: string, label?: string, xywh: number[] | null, temporal: TemporalFragment | null}>} paintedContent
 * @property {number | null} canvasWidth
 * @property {number | null} canvasHeight
 * @property {Array<{url: string, label: string, language: string}>} tracks
 * @property {IIIFResource[]} authServices
 */
/**
 * @typedef {object} CanvasBase
 * @property {number} index
 * @property {string} id
 * @property {unknown} rawLabel
 * @property {string} label
 * @property {string | null} navDate
 * @property {NormalizedImage} image
 * @property {NormalizedAnnotation[]} annotations
 * @property {GeographicAnnotation[]} geographicAnnotations
 * @property {GeoreferenceAnnotation[]} georeferenceAnnotations
 * @property {string[]} externalAnnotationUrls
 * @property {Array<{url: string, id: string, label: string}>} externalAnnotationGroups
 * @property {Array<{url: string, id: string, label: string}>} externalAnnotationGroups
 * @property {boolean} externalAnnotationsLoaded
 * @property {IIIFResource | null} navPlace
 * @property {string | null} navPlaceRefUrl
 * @property {boolean} navPlaceLoaded
 * @property {MetadataEntry[]} metadata
 */
/** @typedef {CanvasBase & ({kind: 'canvas', scene: null, layers?: NormalizedImage[], compositeLayers?: Array<NormalizedImage & {position: {xywh: number[]}}>, imageCoversCanvas?: boolean, canvasWidth?: number | null, canvasHeight?: number | null, millimetersPerPixel?: number | null} | {kind: 'media', scene: null, media: NormalizedMedia} | {kind: 'scene', scene: NormalizedScene})} NormalizedCanvas */
/** @typedef {{id: string, rawLabel: unknown, label: string, canvasIndex: number, temporal: TemporalFragment | null, thumbnail: string | null, noNav: boolean, thumbnailNav: boolean, children: StructureNode[]}} StructureNode */
/**
 * @typedef {object} ParsedManifest
 * @property {'2.1' | '3.0' | '4.0'} version
 * @property {boolean} isV3
 * @property {string} id
 * @property {string[]} availableLanguages
 * @property {unknown} rawLabel
 * @property {unknown} rawSummary
 * @property {unknown} rawAttribution
 * @property {string} label
 * @property {string} summary
 * @property {string} attribution
 * @property {string} rights
 * @property {MetadataEntry[]} rawMetadata
 * @property {MetadataEntry[]} metadata
 * @property {Array<{id: string, label: string, format: string}>} seeAlso
 * @property {Array<{id: string, label: string}>} homepage
 * @property {Array<{id: string, label: string, format: string}>} rendering
 * @property {Array<{id: string, label: string, homepage: Array<{id: string, label: string, format: string}>, logo: string | null}>} provider
 * @property {string | null} thumbnail
 * @property {IIIFResource | null} navPlace
 * @property {string | null} navPlaceRefUrl
 * @property {boolean} navPlaceLoaded
 * @property {NormalizedCanvas[]} canvases
 * @property {StructureNode[]} structures
 * @property {'left-to-right' | 'right-to-left' | 'top-to-bottom' | 'bottom-to-top'} viewingDirection
 * @property {string[]} behavior
 * @property {number | null} startCanvasIndex
 * @property {TemporalFragment | null} startTemporal
 * @property {unknown} start
 */
/**
 * @typedef {object} CompareChangeEvent
 * @property {boolean} open
 * @property {'primary' | 'secondary'} activePane
 * @property {ParsedManifest | null} secondaryManifest
 * @property {string | null} secondaryManifestUrl
 * @property {number | null} secondaryCanvasIndex
 * @property {NormalizedCanvas | null | undefined} secondaryCanvas
 */
/** @typedef {{destroy?: () => void, setTheme?: (theme: ViewerTheme) => void, setLocale?: (locale: ViewerLocale) => void, handleResize?: () => void}} SceneViewer */
/**
 * @typedef {object} AuthChangeEvent
 * @property {'unauthorized' | 'forbidden' | 'authorized' | 'error'} status
 * @property {'manifest' | 'image' | 'media'} resourceType
 * @property {IIIFResource | null} service
 * @property {Error | null} error
 */
/**
 * @typedef {object} MapRasterOptions
 * @property {string} canvasId
 * @property {string} url
 * @property {[[number, number], [number, number], [number, number], [number, number]]} coordinates Longitude/latitude corners: top-left, top-right, bottom-right, bottom-left.
 * @property {number} [opacity] A value between 0 and 1.
 * @property {string} [attribution] Plain-text imagery attribution shown on the map.
 */
/** @typedef {'rectangle' | 'polygon' | 'point'} AnnotationTool */
/** @typedef {{type: 'rectangle', x: number, y: number, width: number, height: number} | {type: 'polygon', points: Array<{x: number, y: number}>} | {type: 'point', x: number, y: number}} AnnotationShape */
/** @typedef {{type: 'TextualBody', value: string, format?: string, purpose?: string}} W3CTextualBody */
/** @typedef {{type: 'FragmentSelector', conformsTo: string, value: string} | {type: 'SvgSelector', value: string} | {type: 'PointSelector', x: number, y: number}} W3CSelector */
/**
 * @typedef {object} W3CAnnotation
 * @property {string} ['@context']
 * @property {string} id
 * @property {'Annotation'} type
 * @property {string} motivation
 * @property {string} created
 * @property {string} modified
 * @property {W3CTextualBody[]} body
 * @property {{type: 'SpecificResource', source: string, selector: W3CSelector}} target
 */
/**
 * @typedef {object} W3CAnnotationPage
 * @property {string} ['@context']
 * @property {'AnnotationPage'} type
 * @property {string} [id]
 * @property {string} [partOf]
 * @property {W3CAnnotation[]} items
 */
/**
 * @typedef {object} AnnotationEditorOptions
 * @property {AnnotationTool[]} [tools]
 * @property {string} [defaultMotivation]
 * @property {W3CAnnotation[]} [annotations]
 * @property {boolean} [readOnly]
 * @property {(annotation: W3CAnnotation) => void} [onCreate]
 * @property {(annotation: W3CAnnotation) => void} [onUpdate]
 * @property {(annotation: W3CAnnotation) => void} [onDelete]
 * @property {(annotation: W3CAnnotation | null) => void} [onSelect]
 */
/**
 * @typedef {object} IIIFViewerOptions
 * @property {string} [manifestUrl]
 * @property {string | object} [contentState] IIIF Content State URL, encoded value, or annotation to load on mount.
 * @property {string} [url]
 * @property {IIIFResource | string | null} [manifest]
 * @property {IIIFResource | string | null} [data]
 * @property {ProxyRoutes | null} [proxyRoutes]
 * @property {string} [proxyUrl]
 * @property {string} [assetProxyUrl]
 * @property {string} [dracoDecoderPath]
 * @property {string | object} [mapStyle]
 * @property {Array<{label: string, style: string | object}>} [baseMaps]
 * @property {MapRasterOptions | null} [mapRaster]
 * @property {ViewerTheme} [theme]
 * @property {ThemeVars} [themeVars]
 * @property {{src: string, alt?: string} | null} [logo]
 * @property {boolean} [manifestThumbnail] Show the manifest-level thumbnail at the top of the Info panel.
 * @property {ViewerLocale} [locale] Controlled UI locale. Also becomes the content language unless `language` is set.
 * @property {Partial<ViewerMessages> | null} [messages] Per-instance translation overrides.
 * @property {boolean} [showLocaleSelector]
 * @property {boolean} [showLocaleToggle] Legacy alias for `showLocaleSelector`.
 * @property {boolean} [minimalControls] Hide the top toolbar, sidebar, and filmstrip and show only floating zoom-in, zoom-out, and rotate controls overlaid on the image.
 * @property {boolean | AnnotationEditorOptions} [annotate] Enable interactive W3C Web Annotation authoring with rectangle, polygon, and point tools.
 * @property {string} [language]
 * @property {number} [summaryCollapseLength]
 * @property {'aggressive' | 'medium' | 'relaxed'} [htmlSanitization] HTML sanitization policy for metadata, annotations, summaries, attribution, and painted text.
 * @property {boolean} [physicalRuler]
 * @property {boolean} [layersCurtain]
 * @property {boolean} [measurement]
 * @property {boolean} [sideBySide]
 * @property {boolean} [persistCanvasTransform]
 * @property {boolean | PermalinkOptions} [permalink]
 * @property {boolean} [inspector]
 * @property {boolean | 'scrubber'} [timeline]
 * @property {boolean | ImageDownloadOptions} [imageDownload]
 * @property {boolean} [transcripts] Load plain-text media renderings into a collapsible Info-panel section. Text downloads remain available when disabled.
 * @property {string} [height]
 * @property {boolean} [showUrlInput]
 * @property {boolean} [allowManifestDrop]
 * @property {boolean} [showSidebar]
 * @property {boolean} [resizableSidebar]
 * @property {SidebarTab[]} [sidebarTabs]
 * @property {false | ExternalViewersOptions} [externalViewers]
 * @property {number} [initialCanvas]
 * @property {boolean | KioskOptions} [kiosk]
 * @property {RequestInit} [fetchOptions]
 * @property {(container: HTMLElement, scene: NormalizedScene, meta: {theme: ViewerTheme, title: string, locale: ViewerLocale}) => SceneViewer | void} [onSelectScene]
 * @property {(manifest: ParsedManifest, rawManifest: IIIFResource) => void} [onManifestLoad]
 * @property {(canvas: NormalizedCanvas, index: number) => void} [onCanvasChange]
 * @property {(feature: IIIFResource, meta: {canvasIndex?: number | null}) => void} [onSelectLocation]
 * @property {(change: CompareChangeEvent) => void} [onCompareChange]
 * @property {(change: AuthChangeEvent) => void} [onAuthChange]
 * @property {(locale: ViewerLocale, info: ViewerLocaleInfo) => void} [onLocaleChange]
 */

/** Public viewer API. Implementation: {@link ../src/index.js}. */
export class IIIFViewer {
  /** @param {string | HTMLElement} target @param {IIIFViewerOptions} [options] */
  constructor(target, options) {}
  /** @param {string} url @returns {Promise<void>} */
  async loadManifest(url) {}
  /** @param {IIIFResource | string} manifest @returns {Promise<void>} */
  async setManifest(manifest) {}
  /** @param {number} index @param {{focusRegion?: number[], exactRegion?: number[], temporal?: TemporalFragment}} [options] @returns {Promise<void>} */
  async goToCanvas(index, options) {}
  /** @param {ProxyRoutes | null} routes @returns {void} */
  setProxyRoutes(routes) {}
  /** @param {InspectionToolsOptions} [options] @returns {void} */
  setInspectionTools(options) {}
  /** @returns {void} */
  enterSideBySide() {}
  /** @returns {void} */
  exitSideBySide() {}
  /** @returns {void} */
  toggleSideBySide() {}
  /** @returns {string} */
  getPermalink() {}
  /** @returns {Promise<void>} */
  async copyPermalink() {}
  /** @param {string} url @param {ResourceType} [resourceType] @returns {string} */
  resolveUrl(url, resourceType) {}
  /** @param {ViewerTheme} theme @returns {void} */
  setTheme(theme) {}
  /** @param {ThemeVars} vars @returns {void} */
  setThemeVars(vars) {}
  /** @returns {void} */
  toggleTheme() {}
  /** @param {string} key @param {Record<string, string | number>} [params] @returns {string} */
  t(key, params) {}
  /** @returns {string} */
  getLocale() {}
  /** @returns {ViewerDirection} */
  getLocaleDirection() {}
  /** @param {ViewerLocale} locale @param {SetLocaleOptions} [options] @returns {void} */
  setLocale(locale, options) {}
  /** @param {{canvasId?: string | null}} [options] @returns {W3CAnnotation[]} */
  getAnnotations(options) {}
  /** @param {string | null} [canvasId] @returns {W3CAnnotationPage} */
  getAnnotationPage(canvasId) {}
  /** @param {W3CAnnotation | IIIFResource} annotation @returns {W3CAnnotation} */
  addAnnotation(annotation) {}
  /** @param {string} id @param {{shape?: AnnotationShape, text?: string, tags?: string[], motivation?: string, canvasId?: string}} updates @returns {W3CAnnotation | null} */
  updateAnnotation(id, updates) {}
  /** @param {string} id @returns {boolean} */
  deleteAnnotation(id) {}
  /** @param {string | null} [canvasId] @returns {void} */
  clearAnnotations(canvasId) {}
  /** @param {AnnotationTool | null} tool @returns {void} */
  setAnnotationTool(tool) {}
  /** @param {string} language @returns {void} */
  setLanguage(language) {}
  /** @returns {void} */
  toggleSidebar() {}
  /** @returns {Promise<void>} */
  async enterFullscreen() {}
  /** @returns {Promise<void>} */
  async exitFullscreen() {}
  /** @returns {Promise<void>} */
  async toggleFullscreen() {}
  /** @returns {void} */
  destroy() {}
}

/** @type {readonly ViewerLocale[]} */
export const BUILTIN_VIEWER_LOCALES = [];
/** @type {string} */
export const IIIF_LOCALE_STORAGE_KEY = '';
/** @type {readonly ViewerLocale[]} */
export const BUILTIN_LOCALES = [];
/** @type {string} */
export const IIIF_VIEWER_LOCALE_STORAGE_KEY = '';
/** @type {string} */
export const IIIF_VIEWER_LOCALE_CHANGE_EVENT = '';
/** @param {string} code @param {Record<string, string>} [messages] @param {{label?: string, nativeLabel?: string, dir?: ViewerDirection}} [options] */
export function registerLocale(code, messages, options) {}
/** @returns {ViewerLocaleInfo[]} */
export function getRegisteredLocales() {}
/** @param {string | null | undefined} locale @returns {string | null} */
export function normalizeLocaleCode(locale) {}
/** @returns {ViewerLocale} */
export function detectBrowserLocale() {}
/** @param {ViewerLocale} locale @returns {ViewerLocaleInfo} */
export function getLocaleInfo(locale) {}
/** @param {ViewerLocale} locale @returns {ViewerDirection} */
export function getLocaleDirection(locale) {}
/** @param {ViewerLocale} locale @param {Record<string, string>} [overrides] @returns {Record<string, string>} */
export function resolveMessages(locale, overrides) {}
/** @param {string} template @param {Record<string, string | number>} [params] @returns {string} */
export function formatMessage(template, params) {}
/** @param {ViewerLocale} locale @param {Partial<ViewerMessages>} [overrides] @returns {(key: string, params?: Record<string, string | number>) => string} */
export function createTranslator(locale, overrides) {}
/** @param {{id?: string, canvasId: string, shape: AnnotationShape, text?: string, tags?: string[], motivation?: string, created?: string, modified?: string}} input @returns {W3CAnnotation} */
export function createW3CAnnotation(input) {}
/** @param {W3CAnnotation | IIIFResource} annotation @returns {{id: string, canvasId: string, shape: AnnotationShape, text: string, tags: string[], motivation: string, w3c: W3CAnnotation} | null} */
export function parseW3CAnnotation(annotation) {}
/** @param {W3CAnnotation[]} annotations @param {{id?: string, partOf?: string}} [options] @returns {W3CAnnotationPage} */
export function createW3CAnnotationPage(annotations, options) {}
/** @type {string} */
export const IIIF_VIEWER_ANNOTATION_CREATE_EVENT = '';
/** @type {string} */
export const IIIF_VIEWER_ANNOTATION_UPDATE_EVENT = '';
/** @type {string} */
export const IIIF_VIEWER_ANNOTATION_DELETE_EVENT = '';
/** @type {string} */
export const IIIF_VIEWER_ANNOTATION_SELECT_EVENT = '';
