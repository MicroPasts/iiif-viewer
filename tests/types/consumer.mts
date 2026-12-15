import {
  IIIFViewer,
  BUILTIN_LOCALES,
  registerLocale,
  getRegisteredLocales,
  getLocaleDirection,
  createW3CAnnotation,
  parseW3CAnnotation,
  createW3CAnnotationPage,
} from '@micropasts/iiif-viewer';
import '@micropasts/iiif-viewer/style.css';
import type {
  IIIFViewerOptions, ProxyRouteRule, ProxyRouteResolver, InspectionToolsOptions,
  ImageDownloadOptions, ExternalViewersOptions, PermalinkOptions, KioskOptions, CompareChangeEvent,
  ParsedManifest, NormalizedCanvas, ParsedCollection, NormalizedCollectionItem, AuthChangeEvent,
  ViewerLocale, ViewerLocaleInfo, ViewerDirection, W3CAnnotation, W3CAnnotationPage, AnnotationEditorOptions,
} from '@micropasts/iiif-viewer';

const rule: ProxyRouteRule = { match: /^https:/, replace: '/proxy/', types: ['image', 'media'] };
const resolve: ProxyRouteResolver = (url, type) => type === 'image' ? `/proxy/${url}` : null;
const inspection: InspectionToolsOptions = { physicalRuler: true, layersCurtain: true, measurement: true };
const downloads: ImageDownloadOptions = { widths: [500], maxPixels: 1000000, maxWidth: null,
  maxHeight: 1000, excludeSizes: [{ width: 100, height: 100 }], allowOriginal: false };
const external: ExternalViewersOptions = { mode: 'replace', viewers: [{ label: 'Viewer', url: 'https://example.org/{manifest}' }] };
const permalink: PermalinkOptions = { prefix: 'view' };
const kiosk: KioskOptions = { shortcut: 'Ctrl+Alt+K', inactivityMs: 120000 };
const options: IIIFViewerOptions = {
  manifestUrl: 'https://example.org/manifest', url: '', manifest: { type: 'Manifest', items: [] }, data: '{}',
  proxyRoutes: [rule], proxyUrl: '/manifest/', assetProxyUrl: '/assets/', dracoDecoderPath: '/draco/',
  mapStyle: {}, theme: 'dark', themeVars: { '--iiif-accent': '#123456', '--iiif-border': null },
  mapRaster: { canvasId: 'canvas', url: '/overlay.png', coordinates: [[0, 1], [1, 1], [1, 0], [0, 0]], opacity: 0.7, attribution: 'Provider' },
  logo: { src: '/logo.png', alt: 'Example organisation' },
  locale: 'fr', messages: { 'toolbar.info': 'Infos' }, showLocaleSelector: true,
  minimalControls: false,
  annotate: {
    tools: ['rectangle', 'polygon', 'point'],
    onCreate: (anno: W3CAnnotation) => { anno.target.source; },
  } satisfies AnnotationEditorOptions,
  language: 'en', summaryCollapseLength: 300, ...inspection, sideBySide: true,
  persistCanvasTransform: true, permalink, inspector: true, timeline: true, imageDownload: downloads,
  height: '680px', showUrlInput: false, allowManifestDrop: false, showSidebar: true,
  resizableSidebar: true, sidebarTabs: ['metadata', 'map'], externalViewers: external,
  initialCanvas: 0, kiosk, fetchOptions: { credentials: 'include' },
  onSelectScene: (container, scene, meta) => {
    container.style.color = meta.theme;
    scene.modelUrl?.toUpperCase();
    return { destroy() {}, setTheme(theme) { theme.toUpperCase(); }, handleResize() {} };
  },
  onManifestLoad: (manifest: ParsedManifest, raw) => { manifest.canvases.length; raw.type; },
  onCanvasChange: (canvas: NormalizedCanvas, index) => {
    index.toFixed();
    canvas.navDate?.toUpperCase();
    if (canvas.kind === 'media') canvas.media.tracks[0]?.url.toUpperCase();
    if (canvas.kind === 'scene') canvas.scene.format.toUpperCase();
    if (canvas.kind === 'canvas') canvas.image.infoJsonUrl?.toUpperCase();
  },
  onSelectLocation: (feature, meta) => { feature.type; meta.canvasIndex?.toFixed(); },
  onCompareChange: (event: CompareChangeEvent) => { event.secondaryManifest?.label.toUpperCase(); },
  onAuthChange: (event: AuthChangeEvent) => { event.status.toUpperCase(); event.error?.message; event.service?.id; },
  onLocaleChange: (locale: string, info: ViewerLocaleInfo) => { locale.toUpperCase(); info.dir; },
};

const viewer = new IIIFViewer(document.createElement('div'), options);
new IIIFViewer('#viewer', { proxyRoutes: resolve });
new IIIFViewer('#viewer', { timeline: 'scrubber' });
new IIIFViewer('#viewer', { logo: { src: '/logo.png' } });
viewer.loadManifest('https://example.org/manifest').then(() => {});
viewer.setManifest('{}').then(() => {});
viewer.goToCanvas(0, { focusRegion: [0, 0, 1, 1], temporal: { start: 1, end: null } });
viewer.setProxyRoutes({ 'https://example.org/': '/proxy/' });
viewer.setInspectionTools(inspection);
viewer.enterSideBySide(); viewer.exitSideBySide(); viewer.toggleSideBySide();
viewer.getPermalink().toUpperCase(); viewer.resolveUrl('url', 'image').toUpperCase();
viewer.setTheme('light'); viewer.setThemeVars({ '--iiif-accent': null }); viewer.toggleTheme();
viewer.setLocale('ar', { syncManifestLanguage: true });
const currentLocale: ViewerLocale = viewer.getLocale();
const currentDir: ViewerDirection = viewer.getLocaleDirection();
viewer.t('toolbar.info').toUpperCase();
registerLocale('ja', { 'toolbar.info': '情報' }, { label: 'Japanese', nativeLabel: '日本語', dir: 'ltr' });
BUILTIN_LOCALES.includes('cy');
getRegisteredLocales()[0]?.nativeLabel;
getLocaleDirection('ar');
void currentLocale; void currentDir;
viewer.setLanguage('fr'); viewer.toggleSidebar();
viewer.setAnnotationTool('polygon');
const createdAnno: W3CAnnotation = createW3CAnnotation({
  canvasId: 'https://example.org/canvas/1',
  shape: { type: 'point', x: 10, y: 20 },
  text: 'Point note',
});
viewer.addAnnotation(createdAnno);
viewer.updateAnnotation(createdAnno.id, { text: 'Updated' });
const annoPage: W3CAnnotationPage = viewer.getAnnotationPage();
parseW3CAnnotation(createdAnno);
createW3CAnnotationPage([createdAnno]);
viewer.getAnnotations();
viewer.deleteAnnotation(createdAnno.id);
viewer.clearAnnotations();
void annoPage;
viewer.enterFullscreen(); viewer.exitFullscreen(); viewer.toggleFullscreen(); viewer.copyPermalink(); viewer.destroy();

// @ts-expect-error unknown option
new IIIFViewer('#viewer', { imaginaryOption: true });
// @ts-expect-error invalid theme
new IIIFViewer('#viewer', { theme: 'blue' });
// @ts-expect-error invalid timeline mode
new IIIFViewer('#viewer', { timeline: 'slider' });
// @ts-expect-error map raster requires four corners
new IIIFViewer('#viewer', { mapRaster: { canvasId: 'canvas', url: '/image.png', coordinates: [[0, 1]] } });
// @ts-expect-error logo requires an image source
new IIIFViewer('#viewer', { logo: { alt: 'Logo' } });
// @ts-expect-error custom property must be an iiif token
viewer.setThemeVars({ color: 'red' });
// @ts-expect-error canvas index must be numeric
viewer.goToCanvas('1');
// @ts-expect-error method does not exist
viewer.flyToCanvas(1);
// @ts-expect-error widths must contain numbers
const invalid: ImageDownloadOptions = { widths: ['large'] };
void invalid;
const item: NormalizedCollectionItem = { kind: 'manifest', id: 'https://example.org/manifest', label: 'Volume', summary: '', thumbnail: null, navDate: null, raw: {} };
const collection: ParsedCollection = { id: null, label: 'Collection', summary: '', thumbnail: null, metadata: [], items: [item], raw: {}, baseUrl: '' };
collection.items[0]?.kind;
