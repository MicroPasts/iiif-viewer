// Declaration-only public API. The runtime implementation is src/index.js.

/** @typedef {'light' | 'dark'} ViewerTheme */
/** @typedef {'en' | 'fr' | 'de' | 'es' | 'it' | 'cy' | 'ar' | 'nl' | 'pt' | 'el'} BuiltinViewerLocale */
/** @typedef {BuiltinViewerLocale | 'auto' | (string & {})} ViewerLocale */
/** @typedef {'ltr' | 'rtl'} ViewerDirection */
/** @typedef {{code: string, label: string, nativeLabel: string, dir: ViewerDirection}} ViewerLocaleInfo */
/** @typedef {Record<string, string>} ViewerMessages */
/** @typedef {(key: string, params?: Record<string, string | number>) => string} ViewerTranslateFn */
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
/** @typedef {{id: string, motivation: string, text: string, target: string, xywh: number[] | null, temporal?: TemporalFragment | null}} NormalizedAnnotation */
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
 * @property {boolean} externalAnnotationsLoaded
 * @property {IIIFResource | null} navPlace
 * @property {string | null} navPlaceRefUrl
 * @property {boolean} navPlaceLoaded
 * @property {MetadataEntry[]} metadata
 */
/** @typedef {CanvasBase & ({kind: 'canvas', scene: null, layers?: NormalizedImage[], imageCoversCanvas?: boolean, canvasWidth?: number | null, canvasHeight?: number | null, millimetersPerPixel?: number | null} | {kind: 'media', scene: null, media: NormalizedMedia} | {kind: 'scene', scene: NormalizedScene})} NormalizedCanvas */
/** @typedef {{id: string, rawLabel: unknown, label: string, canvasIndex: number, temporal: TemporalFragment | null, children: StructureNode[]}} StructureNode */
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
 * @property {IIIFResource | null} navPlace
 * @property {string | null} navPlaceRefUrl
 * @property {boolean} navPlaceLoaded
 * @property {NormalizedCanvas[]} canvases
 * @property {StructureNode[]} structures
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
/** @typedef {{destroy?: () => void, setTheme?: (theme: ViewerTheme) => void, handleResize?: () => void}} SceneViewer */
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
/**
 * @typedef {object} IIIFViewerOptions
 * @property {string} [manifestUrl]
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
 * @property {ViewerLocale} [locale]
 * @property {Partial<ViewerMessages> | null} [messages]
 * @property {boolean} [showLocaleSelector]
 * @property {string} [language]
 * @property {number} [summaryCollapseLength]
 * @property {boolean} [physicalRuler]
 * @property {boolean} [layersCurtain]
 * @property {boolean} [measurement]
 * @property {boolean} [sideBySide]
 * @property {boolean} [persistCanvasTransform]
 * @property {boolean | PermalinkOptions} [permalink]
 * @property {boolean} [inspector]
 * @property {boolean | 'scrubber'} [timeline]
 * @property {boolean | ImageDownloadOptions} [imageDownload]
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
 * @property {(container: HTMLElement, scene: NormalizedScene, meta: {theme: ViewerTheme, title: string}) => SceneViewer | void} [onSelectScene]
 * @property {(manifest: ParsedManifest, rawManifest: IIIFResource) => void} [onManifestLoad]
 * @property {(canvas: NormalizedCanvas, index: number) => void} [onCanvasChange]
 * @property {(feature: IIIFResource, meta: {canvasIndex?: number | null}) => void} [onSelectLocation]
 * @property {(change: CompareChangeEvent) => void} [onCompareChange]
 * @property {(change: AuthChangeEvent) => void} [onAuthChange]
 * @property {(locale: string, info: ViewerLocaleInfo) => void} [onLocaleChange]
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

/** @type {readonly BuiltinViewerLocale[]} */
export const BUILTIN_LOCALES = /** @type {any} */ (null);
/** @type {string} */
export const IIIF_VIEWER_LOCALE_STORAGE_KEY = /** @type {any} */ (null);
/** @type {string} */
export const IIIF_VIEWER_LOCALE_CHANGE_EVENT = /** @type {any} */ (null);

/**
 * @param {string} code
 * @param {Partial<ViewerMessages>} messages
 * @param {{label?: string, nativeLabel?: string, dir?: ViewerDirection}} [options]
 * @returns {void}
 */
export function registerLocale(code, messages, options) {}
/** @returns {ViewerLocaleInfo[]} */
export function getRegisteredLocales() { return /** @type {any} */ (null); }
/** @param {string | null | undefined} raw @returns {string | null} */
export function normalizeLocaleCode(raw) { return /** @type {any} */ (null); }
/** @returns {string} */
export function detectBrowserLocale() { return /** @type {any} */ (null); }
/** @param {ViewerLocale} locale @returns {ViewerLocaleInfo} */
export function getLocaleInfo(locale) { return /** @type {any} */ (null); }
/** @param {ViewerLocale} locale @returns {ViewerDirection} */
export function getLocaleDirection(locale) { return /** @type {any} */ (null); }
/** @param {ViewerLocale} locale @param {Partial<ViewerMessages> | null} [overrides] @returns {ViewerMessages} */
export function resolveMessages(locale, overrides) { return /** @type {any} */ (null); }
/** @param {string} template @param {Record<string, string | number>} [params] @returns {string} */
export function formatMessage(template, params) { return /** @type {any} */ (null); }
/** @param {ViewerLocale} locale @param {Partial<ViewerMessages> | null} [overrides] @returns {ViewerTranslateFn} */
export function createTranslator(locale, overrides) { return /** @type {any} */ (null); }
