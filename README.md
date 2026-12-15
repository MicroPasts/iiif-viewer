# IIIF Viewer (`@micropasts/iiif-viewer`)

[![ORCiD](https://img.shields.io/badge/ORCiD-0000--0002--0246--2335-green.svg)](http://orcid.org/0000-0002-0246-2335) [![DOI](https://img.shields.io/badge/DOI-10.6084%2Fm9.figshare.35145877-blue?logo=figshare)](https://doi.org/10.6084/m9.figshare.35145877)

A framework-agnostic **IIIF Presentation API 2.x, 3.0 & 4.0** viewer built with **OpenSeadragon**, **Three.js**, **MapLibre GL JS**, and **Tailwind CSS v4**. Designed for museums, archives, libraries, and digital heritage platforms to display deep-zoom 2D canvases, interactive 3D `.glb`/`.gltf` scenes, audio/video canvases, tables of contents, metadata, annotations, and geographic locations.

* **Live Demo:** https://micropasts.github.io/iiif-viewer/
* **Repository:** https://github.com/micropasts/iiif-viewer
* **Author:** Daniel Pett ([MicroPasts](https://github.com/micropasts))

## Table of contents

- [Screenshot of interface](#screenshot-of-interface)
- [Features](#features)
  - [Current limitations](#current-limitations)
  - [Sidebar & Collections](#sidebar--collections)
  - [Maps & Georeferencing](#maps--georeferencing)
- [Architecture](#architecture)
- [Installation](#installation)
  - [From npm](#from-npm)
  - [From GitHub Packages](#from-github-packages)
- [Quick Start](#quick-start)
  - [Vanilla JS / ES Modules](#vanilla-js--es-modules)
  - [Customising Colours & Styles](#customising-colours--styles)
  - [Load a manifest without the URL bar](#load-a-manifest-without-the-url-bar)
  - [Configure external viewer links](#configure-external-viewer-links)
  - [Demo query parameters and Cookbook gallery](#demo-query-parameters-and-cookbook-gallery)
  - [Internationalisation (i18n)](#internationalisation-i18n)
  - [W3C Web Annotation Authoring & External Integration](#w3c-web-annotation-authoring--external-integration)
  - [Language and selection callbacks](#language-and-selection-callbacks)
  - [Using Custom Proxy Routes (Local Dev / CORS)](#using-custom-proxy-routes-local-dev--cors)
  - [Passing an Inline Manifest Object](#passing-an-inline-manifest-object)
- [Framework Integration Examples](#framework-integration-examples)
  - [TypeScript](#typescript)
  - [UMD Script Tag](#umd-script-tag)
  - [React](#react)
  - [Vue 3](#vue-3)
- [WordPress plugin](#wordpress-plugin)
- [Configuration Options](#configuration-options)
  - [Kiosk configuration](#kiosk-configuration)
  - [Physical ruler, measurement and image curtain](#physical-ruler-measurement-and-image-curtain)
  - [Timed canvases and painted content](#timed-canvases-and-painted-content)
  - [Side-by-side comparison](#side-by-side-comparison)
  - [Persistent canvas orientation](#persistent-canvas-orientation)
  - [Share a view](#share-a-view)
  - [Inspect IIIF JSON](#inspect-iiif-json)
  - [Download an image](#download-an-image)
  - [IIIF authorization](#iiif-authorization)
- [Instance Methods](#instance-methods)
  - [Runtime State & Pane Behavior](#runtime-state--pane-behavior)
  - [Keyboard shortcuts](#keyboard-shortcuts)
  - [Accessibility](#accessibility)
- [Local Development & GitHub Pages Build](#local-development--github-pages-build)
- [Contributing, citation, and security](#contributing-citation-and-security)
- [License](#license)

### Screenshot of interface

![Screenshot of the IIIF Viewer interface](https://raw.githubusercontent.com/MicroPasts/iiif-viewer/main/images/screenshot-iiif.png)

---

## Features

* **IIIF Presentation 2.x, 3.0 & 4.0 Support:** Detects and normalizes common Presentation 2.x (`sequences`/`canvases`), Presentation 3.0 (`items`/`AnnotationPage`), and Presentation 4.0 (`Scene`/`Model`/`SpecificResource`) structures. A Presentation 3 Annotation Page with painting annotations can also be loaded directly.
* **IIIF Cookbook Coverage:** The demo includes all 76 current Cookbook recipes. The implementation supports all recipes in the current audit as Compliant, including continuous and individuals book behavior, timed image/A/V timelines, Content State, visible text painting, drag-and-drop, and layer-specific annotations. See [audits/cookbook-2026-12-10-current.md](./audits/cookbook-2026-12-10-current.md).
* **Collection and Volume Navigation:** Browse Presentation 2.x and 3.0 collections, including nested collections and member manifests, without leaving the viewer. Bound-volume ranges and alternative page sequences are represented in the Index.
* **Book and Layout Behaviors:** Honors `viewingDirection`; stitches `continuous` canvases into one directional OpenSeadragon world; keeps `individuals` canvases one-at-a-time; marks `non-paged` foldouts; and follows `sequence` Ranges for alternative canvas ordering.
* **Optional `navDate` Timeline:** Navigate dated collection members and canvases in chronological order via a drawer list (`timeline: true`) or bottom overlay slider (`timeline: 'scrubber'`).
* **Deep-Zoom 2D & Interactive 3D in One Filmstrip:** Switch between OpenSeadragon tiled/static 2D images and a Three.js WebGL 3D scene viewer (`GLTFLoader` + `DRACOLoader`). The 3D controls include camera presets and reset, auto-rotate, wireframe, raking light, model statistics, a local file picker, and IIIF `RotateTransform` / `ScaleTransform` / `TranslateTransform` support.
* **Presentation 3 Audio and Video:** Play audio/video canvases using themed controls with volume, speed, fullscreen, locale-aware WebVTT captions, codec-aware A/V Choice format selection, HLS.js fallback, and sequential A/V files on a single Canvas timeline. Unsupported formats are excluded and changing the viewer interface language switches the active WebVTT track by exact or base language code. Navigate temporal fragments from Notes, Index, and search results.
* **Timed Canvas Playback:** Duration-based image sequences provide media-style play/pause and seek controls, visible transition markers, `repeat`, and temporal painting behavior. Timed image, text, and video resources can share one Canvas, with colored scrubber markers for image, video, text, and mixed media changes.
* **Image Choice and Inspection:** Switch registered full-canvas `Choice` images from an accessible toolbar selector or compare layers with the curtain tool. Layer-owned annotations remain discoverable in Notes and mark their curtain layer; selecting one activates the owning image layer. Zoom, rotate, flip, and apply brightness, contrast, saturation, hue, sepia, blur, opacity, gamma, sharpen, grayscale, and inversion.
* **Rich Annotations:** Supports rectangular, point, polygon/SVG-path, full-canvas, image-body, multilingual, external-link, external-page, Annotation Collection, and layer-specific annotations. Embedded and referenced annotations can focus a region; Content State regions receive a visible bounding box. Stylesheet classes from annotation `stylesheet`, body `styleClass`, and target `styleClass` resources are applied to Notes and image targets, with a scoped fallback for stylesheet servers that do not allow CORS. Safely styled painted `TextualBody` resources render directly on image canvases.
* **Optional Side-by-Side Comparison:** Compare image, audio/video, or 3D canvases, including across manifests, with synchronized 2D navigation and pane-aware information.
* **Search & Navigation:** Browse thumbnails and nested ranges, or search through a supported IIIF Search API service with a local manifest search fallback. Manifest URLs or IIIF links can also be dropped onto the viewer.
* **Maps & Languages:** Display manifest and current-canvas `navPlace` features, geographic annotations, and Allmaps-warped IIIF Georeference Annotations on a MapLibre map. Selecting a geographic annotation also draws the matching canvas-region boundary on the image. Eleven built-in locales provide translated controls, RTL support, localized captions, and language-aware annotation/manifest content.
* **IIIF Content State:** Load Content State URLs, raw JSON, encoded values, canvas targets, spatial regions, and multi-canvas comparison states through `contentState`, `?iiif-content=`, or drag-and-drop. The demo also accepts `?iiif_manifest=<url>`.
* **Configurable Proxy Routing:** Rewrite manifest, `info.json`, static image, media, model, thumbnail, annotation, search, and `navPlace` URLs through custom prefixes, regex rules, functions, or proxy endpoints via `proxyRoutes`, `proxyUrl`, and `assetProxyUrl`.
* **IIIF Access Prompts:** Supports common Auth 1 and Auth 2 sign-in flows for manifests, image services, and audio/video in both comparison panes, with probe-based redirects and previews where supported.
* **HTML Metadata Rendering:** Sanitizes HTML inside manifest metadata values, summaries, attributions, and annotations, retaining a limited set of formatting and links.
* **Fullscreen & Scoped Dark/Light Themes:** Built-in Fullscreen API support (with a fixed-viewport fallback for sandboxed iframes) and isolated `.dark` class theming.

### Current limitations

* **IIIF Authorization:**
  * IIIF Auth does not protect 3D models, image-curtain layers, downloads, or thumbnails. These require independently accessible URLs or a suitable proxy. The viewer uses the first advertised probe and does not recursively authorize a substitute resource.
  * A bare manifest `401`/`403` or CORS failure cannot identify an authorization service. Auth 2 probes need CORS access, token services need working cross-site iframe cookies, and sign-in requires popups. Providers and embedding pages must use HTTPS (`localhost` is permitted for development). Configure any proxy receiving Auth 1 tokens as a trusted credential recipient.
  * Audio/video authorization depends on the provider making the content playable using browser-supported cookies or a suitable proxy. Native media elements cannot send Auth 1 bearer tokens. Third-party cookie restrictions and media/CORS policies can still prevent playback after a successful probe.
* **Collections & Timelines:**
  * Collection browsing displays supported members present in the collection response. It does not follow paged collection results or automatically expand references; nested collections are fetched when selected. The viewer does not automatically traverse or guard against cyclic collection links.
  * Timelines use dates on the current collection's direct members or the primary manifest's canvases only. They do not recursively fetch members or use Range dates, manifest dates as canvas dates, or comparison-pane canvases.
  * Accepted `navDate` strings include zoned ISO date-times with four to six year digits, and explicit `BC`/`BCE`/`AD`/`CE` year strings as a non-standard convenience. Signed ISO years use astronomical numbering (year `0000` is 1 BCE, `-0001` is 2 BCE). Ambiguous free text, unzoned and date-only values, leap seconds, `24:00`, and years outside `±99999` are omitted from the timeline but remain accessible through normal navigation. Descriptive dates are not inferred from metadata or labels.
* **Annotations, Ranges & Languages:**
  * Referenced annotation pages and `navPlace` collections are fetched when needed; inaccessible references may not appear. Annotation overlays support `xywh`, `ImageApiSelector`, point, polygon, and supported SVG path targets; other selector types remain provider-dependent.
  * Ordered Range navigation supports resolvable Canvas and Canvas-fragment targets. Cyclic or externally unresolved Range references are not fetched automatically.
  * Language maps prefer the selected language, then `none`, then the first available language. For Presentation 2 language-tagged arrays, the selected language is preferred; otherwise available values are combined.
* **3D Models:**
  * The local 3D file picker works best with self-contained `.glb` files; a `.gltf` file that refers to separate buffers or textures also needs those resources to be accessible.
  * Draco-compressed models use decoders hosted by Google by default. Set `dracoDecoderPath` to a directory you host if external decoder requests are undesirable.
* **Audio & Video (AV):**
  * AV playback depends on browser codec support and the media server. Cross-origin WebVTT tracks require appropriate CORS headers on both media and caption responses; seeking generally requires byte-range support. Volume control and caption rendering depend on browser and device capabilities. Video fullscreen requires the browser Fullscreen API and permission from any embedding iframe.
  * AV/media playback still depends on browser codec support and server CORS/range handling. Sequential painting media is composed on the Canvas timeline; arbitrary independently positioned simultaneous media tracks are provider/browser dependent. Embedded and referenced supplementing WebVTT bodies become caption tracks when resolvable; other caption formats require an external transcript/rendering.
  * Temporal navigation accepts `t=start` or `t=start,end` in seconds or `HH:MM:SS`, optionally prefixed `npt:`. It seeks without autoplay or enforcing the fragment end.

### Sidebar & Collections

#### Info Panel Tabs

* **Metadata:** View the manifest summary, metadata, attribution, rights, related links, and technical details. Long summaries can be expanded. The language selector is offered when multiple languages are found in the manifest label, summary, or metadata.
* **Index:** Navigate nested structural ranges, ordered Canvas fragments, alternative `sequence` orders, temporal A/V ranges, newspaper articles, thumbnail navigation, and `no-nav` structures.
* **Notes:** Read textual, image, external-link, collection-grouped, and layer-specific annotations for the current canvas. Select region/time entries to focus Canvas fragments or seek media; use **Hide Boxes** / **Show Boxes** to toggle non-painted annotation overlays.
* **Search:** Search through a detected IIIF Search API service when available. If no service is detected or its request fails, search locally through manifest and canvas labels, metadata, and loaded annotations. Local search matches text without HTML formatting and does not fetch annotation pages from unvisited canvases; an empty response from a working remote service does not trigger a local search.
* **Map:** View and select geographic locations from the manifest and current canvas.

#### Collection Browsing & `navDate` Timelines

* **Collections Browser:** When a Collection is loaded through `manifestUrl` / `url`, `manifest` / `data`, `loadManifest`, or `setManifest`, the **Collections** button opens a separate browser even if the Info sidebar is closed or its tabs are restricted. Choose nested collections, use the breadcrumbs to go back, and select a manifest to open it. Reopening the browser retains the current path. Collection labels, descriptions, metadata, thumbnails, and dates are shown when supplied, and changing language updates collection labels. A selected manifest replaces the primary view and drives the usual filmstrip, Info tabs, inspector, and callbacks; comparison closes when loading a different resource. Try **Browse a collection** in the [demo](https://micropasts.github.io/iiif-viewer/examples.html?example=example-collection).
* **Drawer Timeline (`timeline: true`):** Shows a chronological list of dated direct members in the Collections browser. For manifests with dated canvases, the **Timeline** toolbar button opens a separate canvas timeline; choosing an entry uses normal canvas navigation and marks the active canvas. Dated sub-collections are selectable and their own members appear when opened. Entries with the same instant retain their original order, and dates display as supplied, including their timezone. Undated items remain in the collection list or filmstrip. Try **Browse a navDate timeline** in the demo with the [IIIF Cookbook example](https://iiif.io/api/cookbook/recipe/0230-navdate/).
* **Scrubber Timeline (`timeline: 'scrubber'`):** Opens the first direct manifest (in collection order) at its first canvas (`initialCanvas` does not override collection entry order) when entering a collection. If there are no direct manifests, the collection browser opens instead; sub-collections are not fetched automatically. Use **Timeline** to open a compact overlay at the bottom of the primary pane when the current collection or manifest has dated items:
  * Drag the canvas slider or use arrow keys to navigate; the collection slider opens the selected member at its first canvas when released or navigated with arrow keys.
  * Stops are evenly spaced in chronological order (not proportionally by elapsed time); large timelines show at most 40 decorative dots.
  * Dates are formatted using the viewer language while retaining original local time and timezone (the original string is available on hover). `BC`/`BCE` and `AD`/`CE` year-only strings sort at the start of the named year.
  * If the current canvas is undated, the panel says so and the first dated canvas can be selected with the slider. **Close** or `Escape` dismisses the overlay, while the Collections browser remains available for undated items and nested navigation.
  * Try the **Wellcome collection timeline scrubber** demo with dated issues from [Wellcome Collection](https://iiif.wellcomecollection.org/presentation/b19974760_1) (where canvases themselves have no `navDate`).
* **Collection Networking & Events:** Referenced collections and manifests use the `manifest` proxy route (or `proxyUrl`) and `fetchOptions`; thumbnails use the `thumbnail` route (or `assetProxyUrl`). Relative member IDs resolve against the collection ID or source URL. Inline member resources with full content do not require a fetch. `onManifestLoad` and `onCanvasChange` fire for selected manifests and canvases, not for collections. Remote collection requests use the same authorization prompts as manifests (emitting `resourceType: 'manifest'`); inline collections do not probe services.

See also the [Bootstrap integration example](https://micropasts.github.io/iiif-viewer/examples/bootstrap.html), which maps Bootstrap colours to the viewer's `--iiif-*` tokens.

### Maps & Georeferencing

#### Geographic Features & Annotations

* **Supported Inputs:** The Map tab displays embedded or referenced `navPlace` features from the manifest and current canvas, as well as inline GeoJSON `Feature` and `FeatureCollection` bodies in the current canvas's embedded or referenced annotation pages (Presentation 2 or 3). Points, lines, polygons, and multi-geometry variants are supported. Referenced pages and GeoJSON `FeatureCollection` bodies load when their containing canvas is opened.
* **Canvas & Region Focus:** Selecting a geographic annotation on the map or in the location list navigates to its target canvas and focuses its pixel `xywh` fragment, if present. Whole-canvas targets are also supported; unsupported selectors, percentage regions, and targets outside the manifest are omitted. Region focus requires known canvas dimensions and an untransformed image painted over the whole canvas—otherwise the location remains selectable and navigates to the canvas, displaying `"region unavailable"` in the list rather than zooming to an incorrect area.
* **Coordinates:** GeoJSON coordinates are longitude and latitude; `xywh` coordinates are canvas pixels. A geographic feature describes a location, not a georeferenced raster overlay. Try the [geographic annotation example](https://micropasts.github.io/iiif-viewer/examples.html?example=example-geographic-annotation) (based on IIIF Cookbook recipe 0139).

#### IIIF Georeference Annotations & Allmaps

* **Automatic Warping:** Embedded and referenced IIIF Georeference Annotations on the current canvas have their ground-control points shown as map locations. Georeferenced IIIF `ImageService` resources are rendered using the Allmaps WebGL warper, supporting polynomial and thin-plate-spline transformations, SVG polygon/rectangle masks, and IIIF Image API selectors. Multiple georeference annotations render together and share **Show georeferenced overlays** visibility and opacity controls.
* **Fallbacks & Requirements:** Static-image annotations without an `ImageService` retain an affine four-corner fallback. Automatic rendering requires valid WGS84 control points and known resource dimensions. An explicit `mapRaster` for that canvas takes precedence over automatically discovered georeference annotations.
* **Primary-Pane Map Mode:** When a canvas has a usable Georeference Annotation, the main toolbar exposes **Image** and **Map** buttons. **Image** retains the standard deep-zoom IIIF view; **Map** mounts the warped overlay in the primary viewing area. Both views preserve the underlying canvas and remain available if a georeference is incomplete or invalid.

#### Custom Basemaps & Static `mapRaster` Overlays

* **Basemaps & Fullscreen:** The Map tab includes a fullscreen button. The default basemap is [OpenFreeMap Liberty](https://openfreemap.org/) (no API key required). Supply `mapStyle` for a custom MapLibre style URL/object, or `baseMaps` (`Array<{ label, style }>`) to add a basemap switcher.
* **Manual Four-Corner `mapRaster`:** Configure `mapRaster` to overlay a static image on a specific canvas:

```javascript
new IIIFViewer('#viewer', {
  manifestUrl: 'https://example.org/manifest.json',
  mapRaster: {
    canvasId: 'https://example.org/canvas/1',
    url: 'https://example.org/georeferenced-region.jpg',
    coordinates: [[-0.2, 51.55], [-0.05, 51.55], [-0.05, 51.48], [-0.2, 51.48]],
    opacity: 0.7,
    attribution: 'Imagery provider',
  },
});
```

* **`mapRaster` Notes:**
  * `coordinates` must be `[longitude, latitude]` pairs in image-corner order: **top-left, top-right, bottom-right, bottom-left**. MapLibre performs a four-corner image placement, not a general control-point warp; supply a prewarped raster if needed. The viewer does not derive corners from a geographic annotation polygon.
  * The URL must point to the exact full image or pre-cropped region with CORS enabled, and include plain-text `attribution` when required.
  * The overlay starts hidden; enable **Show raster overlay** and adjust **Overlay opacity** in the Map tab. It displays only on the matching canvas (including in comparison mode). Image proxy rules apply, though IIIF Auth credentials are not attached to MapLibre image requests.
  * Try the [London aerial-imagery example](https://micropasts.github.io/iiif-viewer/examples.html?example=example-georeferenced-london) or the [illustrative `mapRaster` example](https://micropasts.github.io/iiif-viewer/examples.html?example=example-map-raster).

#### Map Worker & Content Security Policy (CSP)

* MapLibre is loaded on demand. Library builds inline the MapLibre worker so consumers do not need to deploy a separate asset, while the static demo serves it as a same-origin file.
* Restrictive CSPs may need to allow `blob:` workers, `data:` module imports, and requests to your map tile/style provider.
* To verify both built worker paths locally, run `npm run build && npm run build:docs`, then `RUN_BUILD_E2E=1 npx playwright test e2e/navplace-build.e2e.js`.

---

## Architecture

The viewer coordinates normalized IIIF resources, rendering components, and optional tools inside a Shadow DOM. MapLibre and the 3D scene viewer are loaded on demand.

```mermaid
flowchart TD
    Host["Host application<br/>configuration and public API"] --> Viewer["IIIFViewer<br/>state and orchestration"]
    Resources["IIIF manifests, collections,<br/>annotations and media"] --> Loader["Resource loading<br/>URL routing and supported auth"]
    Viewer --> Loader
    Loader --> Parser["IIIF parser<br/>normalize resources"]
    Parser --> Viewer

    subgraph UI["Viewer UI - Shadow DOM"]
        Navigation["Sidebar, filmstrip,<br/>collections and timeline"]
        Tools["Optional inspection, search,<br/>comparison and JSON inspector"]
        Image["2D images<br/>OpenSeadragon"]
        Media["Audio and video<br/>media stage"]
        Scene["3D scenes<br/>Three.js"]
        Map["Geographic locations and<br/>raster overlays - MapLibre"]
    end

    Viewer --> Navigation
    Viewer --> Tools
    Viewer --> Image
    Viewer --> Media
    Viewer -. on demand .-> Scene
    Navigation -. Map tab .-> Map
    Tools --> Image
    Loader --> Image
    Loader --> Media
    Loader --> Scene
```

Resources may be inline or fetched, and proxy routing and authorization support vary by resource type. See [Current limitations](#current-limitations) for details.

---

## Installation

### From npm

```bash
npm install @micropasts/iiif-viewer
```

### From GitHub Packages

Add a `.npmrc` file in your project root:

```ini
@micropasts:registry=https://npm.pkg.github.com
```

Then install:

```bash
npm install @micropasts/iiif-viewer
```

---

## Quick Start

### Vanilla JS / ES Modules

Bundlers resolve the declared npm dependencies. Direct browser imports of the ES module require an import map or a CDN that resolves those dependencies.

```javascript
import { IIIFViewer } from '@micropasts/iiif-viewer';
import '@micropasts/iiif-viewer/style.css';

const viewer = new IIIFViewer('#iiif-viewer', {
  manifestUrl: 'https://iiif.vam.ac.uk/collections/O24955/manifest.json',
  theme: 'dark',
  height: '680px',
});
```

Ensure your HTML contains the target mount element:

```html
<div id="iiif-viewer"></div>
```

Instantiate the viewer in a browser with a DOM; 3D models and the map also require WebGL support. Each viewer mounts in an open Shadow DOM and injects its own compiled styles, isolating Tailwind preflight from the host page. The `style.css` import is retained for compatibility but is no longer required.

Tailwind's generated `@property` rules are not reliably registered from a shadow root. The viewer supplies matching scoped defaults for its generated utilities instead of registering `--tw-*` properties globally, which could change a host application's styles. MapLibre styles are installed inside the viewer when its map is opened.

See the [Shadow DOM isolation demo](https://micropasts.github.io/iiif-viewer/shadow-demo.html) for a host page with its own heading and button styles.

Call `viewer.destroy()` when removing the viewer, such as when a framework component unmounts. Multiple viewers can be mounted in separate elements.

### Customising Colours & Styles

Set semantic CSS custom properties on the host element; they are inherited into the Shadow DOM. The viewer supplies light and dark defaults when a property is not set.

```css
#iiif-viewer {
  --iiif-accent: #b45309;
  --iiif-accent-hover: #92400e;
  --iiif-accent-contrast: #fff;
  --iiif-bg: #f8fafc;
  --iiif-surface: #fff;
  --iiif-surface-muted: #f1f5f9;
  --iiif-text: #1e293b;
  --iiif-text-muted: #475569;
  --iiif-border: #cbd5e1;
  --iiif-radius: 0.75rem;
}
```

Alternatively, pass `themeVars: { '--iiif-accent': '#b45309' }` to the constructor or call `viewer.setThemeVars({ '--iiif-accent': '#b45309' })` later. Values must be strings; pass `null` to remove an inline property and return to the CSS cascade. Supply colours with adequate contrast for the chosen theme.

Try the interactive **Customise viewer colours** example in the [demo](https://micropasts.github.io/iiif-viewer/examples.html?example=example-colours).

### Load a manifest without the URL bar

Set `manifestUrl` to load a manifest when the viewer is created, `showUrlInput: false` to hide the URL input and Load button, and `allowManifestDrop: false` to disable loading by dropping a manifest URL:

```html
<div id="iiif-viewer"></div>
```

```javascript
import { IIIFViewer } from '@micropasts/iiif-viewer';

const viewer = new IIIFViewer('#iiif-viewer', {
  manifestUrl: 'https://iiif.io/api/cookbook/recipe/0009-book-1/manifest.json',
  showUrlInput: false,
  allowManifestDrop: false,
  theme: 'light',
  height: '680px',
  language: 'en',
  showSidebar: true,
  initialCanvas: 0,
});
```

The manifest and its resources must be accessible to the browser, including any required CORS permissions. See [Configuration Options](#configuration-options) for all available options.

To start with IIIF Content State instead of a manifest, pass `contentState`:

```javascript
const viewer = new IIIFViewer('#iiif-viewer', {
  contentState: 'https://example.org/content-state/annotation.json',
  showUrlInput: false,
});
```

The state may also be a raw or encoded Annotation object. Canvas and region targets resolve their `partOf` Manifest, open the targeted Canvas, and draw the Content State region box. Multiple targets open comparison panes.

* Drag-and-drop is enabled by default, independently of the URL bar. Disabling it only prevents manifest drops; image and model drag controls still work, and your application can still call `viewer.loadManifest(url)`. These options are not access controls.
* `showSidebar: false` sets the initial state; the Info button can still open the sidebar.
* Explore the [examples gallery](https://micropasts.github.io/iiif-viewer/examples.html) and [configuration playground](https://micropasts.github.io/iiif-viewer/examples.html?example=example-configuration) for interactive demos. In the repository, many examples reference `./public/examples/caryatid-manifest.json` (with British Museum images subject to the manifest's rights statement).

### Demo query parameters and Cookbook gallery

The hosted demo accepts an external resource directly:

```text
https://micropasts.github.io/iiif-viewer/?iiif_manifest=https%3A%2F%2Fexample.org%2Fmanifest.json
```

It also recognizes `?iiif-content=<url-or-encoded-content-state>`; when both parameters are supplied, Content State takes precedence. Example presets and the browser gallery remain available, but no preset is selected while an external resource is active.

The [full-screen beta viewer](https://micropasts.github.io/iiif-viewer/beta.html) enables the optional inspection, comparison, timeline, download and sharing tools. Pass `?iiif-content=<url-or-encoded-content-state>` to open a resource, or omit it to open the default V&A manifest. Resource servers must allow browser cross-origin requests.

The [Cookbook gallery](https://micropasts.github.io/iiif-viewer/examples.html?section=cookbook) provides searchable, keyboard-accessible concertina groups for all 76 IIIF Cookbook recipes. Each item is marked Compliant, Partial, or Missing, with live category counts in the legend. The previous and current audits are retained in [`audits/`](./audits/).

### Configure external viewer links

The Metadata tab links to Universal Viewer and Tify by default. Add other services using URL templates containing `{manifest}`:

```javascript
const viewer = new IIIFViewer('#iiif-viewer', {
  manifestUrl: 'https://example.org/manifest.json',
  externalViewers: {
    mode: 'append', // use 'replace' to omit the default links
    viewers: [
      { label: 'My IIIF tool', url: 'https://example.org/viewer?manifest={manifest}' },
    ],
  },
});
```

Each `{manifest}` is replaced with the URL-encoded manifest ID, or the loaded URL when the manifest has no ID. Templates must be absolute HTTP or HTTPS URLs. `mode` defaults to `'append'`. To hide the entire section, set `externalViewers: false` (or use `'replace'` with an empty `viewers` array). The section is also hidden when neither a manifest ID nor a loaded URL is available.

### Internationalisation (i18n)

The viewer ships with built-in UI translations for 10 languages matching `@micropasts/chrono-manifest`:

| Code | Language | Native Label | Direction |
| :--- | :--- | :--- | :--- |
| `en` | English | English | `ltr` |
| `fr` | French | Français | `ltr` |
| `de` | German | Deutsch | `ltr` |
| `es` | Spanish | Español | `ltr` |
| `it` | Italian | Italiano | `ltr` |
| `cy` | Welsh | Cymraeg | `ltr` |
| `ar` | Arabic | العربية | `rtl` |
| `nl` | Dutch | Nederlands | `ltr` |
| `pt` | Portuguese | Português | `ltr` |
| `el` | Greek | Ελληνικά | `ltr` |

Pass `locale` on construction (supports BCP-47 tags like `'fr-CA'` or `'ar-EG'`, or `'auto'` to detect browser language) and call `viewer.setLocale()` at any time to switch UI language and text direction in place without destroying the active viewport:

```javascript
import {
  IIIFViewer,
  registerLocale,
  IIIF_VIEWER_LOCALE_CHANGE_EVENT,
} from '@micropasts/iiif-viewer';

const viewer = new IIIFViewer('#iiif-viewer', {
  manifestUrl: 'https://example.org/iiif/manifest.json',
  locale: 'fr',
  showLocaleSelector: true, // Optional built-in toolbar dropdown
  messages: {
    'toolbar.info': 'Détails', // Optional per-instance overrides
  },
  onLocaleChange(locale, info) {
    console.log('Locale changed:', locale, info.dir);
  },
});

// Switch dynamically (e.g. from a host app such as chrono-manifest):
viewer.setLocale('ar'); // Switches UI to Arabic and sets dir="rtl"

// Or listen via DOM CustomEvent on the host container:
document.querySelector('#iiif-viewer').addEventListener(
  IIIF_VIEWER_LOCALE_CHANGE_EVENT,
  (event) => console.log(event.detail) // { locale, dir, info }
);

// Register a custom or partial locale (missing keys fall back to English):
registerLocale('ja', { 'toolbar.info': '情報', 'toolbar.load': '読み込む' }, {
  label: 'Japanese',
  nativeLabel: '日本語',
  dir: 'ltr',
});
```

By default, `setLocale(locale)` also synchronises the IIIF manifest content language when the loaded manifest provides labels/metadata in that language. Pass `viewer.setLocale('fr', { syncManifestLanguage: false })` to update only the viewer UI chrome.

### W3C Web Annotation Authoring & External Integration

Enable `annotate: true` (or pass an options object) to let users draw **rectangles** (`FragmentSelector`), **polygons** (`SvgSelector`), and **points** (`PointSelector`) directly on 2D canvases in W3C Web Annotation Data Model JSON-LD format (compatible with Annotorious and IIIF Presentation 3.0).

External systems (databases, CMS backends, React/Vue apps, or `chrono-manifest`) can pick up annotations in **three ways** — and re-hydrate saved annotations back onto the canvas:

#### 1. Push on change via lifecycle callbacks (`onCreate`, `onUpdate`, `onDelete`, `onSelect`)

Ideal for immediate persistence to a backend API:

```javascript
import { IIIFViewer } from '@micropasts/iiif-viewer';

const viewer = new IIIFViewer('#iiif-viewer', {
  manifestUrl: 'https://example.org/iiif/manifest.json',
  annotate: {
    tools: ['rectangle', 'polygon', 'point'],
    defaultMotivation: 'commenting',
    // Preload previously saved W3C annotations from your database:
    annotations: await fetch('/api/annotations?manifest=123').then((r) => r.json()),

    async onCreate(annotation) {
      await fetch('/api/annotations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/ld+json' },
        body: JSON.stringify(annotation),
      });
    },
    async onUpdate(annotation) {
      await fetch(`/api/annotations/${encodeURIComponent(annotation.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/ld+json' },
        body: JSON.stringify(annotation),
      });
    },
    async onDelete(annotation) {
      await fetch(`/api/annotations/${encodeURIComponent(annotation.id)}`, {
        method: 'DELETE',
      });
    },
    onSelect(annotation) {
      console.log('Selected annotation:', annotation?.id ?? null);
    },
  },
});
```

#### 2. Listen to bubbling DOM `CustomEvent`s on the host container

Every create, update, delete, and select action dispatches a bubbling, `composed: true` `CustomEvent` on the host element (`event.detail` is the W3C `Annotation` object, or `null` when deselected):

```javascript
import {
  IIIF_VIEWER_ANNOTATION_CREATE_EVENT,
  IIIF_VIEWER_ANNOTATION_UPDATE_EVENT,
  IIIF_VIEWER_ANNOTATION_DELETE_EVENT,
  IIIF_VIEWER_ANNOTATION_SELECT_EVENT,
} from '@micropasts/iiif-viewer';

const host = document.querySelector('#iiif-viewer');

host.addEventListener(IIIF_VIEWER_ANNOTATION_CREATE_EVENT, (e) => {
  console.log('Created W3C annotation:', e.detail);
});
host.addEventListener(IIIF_VIEWER_ANNOTATION_UPDATE_EVENT, (e) => {
  console.log('Updated W3C annotation:', e.detail);
});
host.addEventListener(IIIF_VIEWER_ANNOTATION_DELETE_EVENT, (e) => {
  console.log('Deleted W3C annotation:', e.detail);
});
host.addEventListener(IIIF_VIEWER_ANNOTATION_SELECT_EVENT, (e) => {
  console.log('Selected W3C annotation:', e.detail);
});
```

#### 3. Pull / export on demand (`getAnnotations()` & `getAnnotationPage()`)

Ideal for form submission, Save buttons, or exporting a complete W3C `AnnotationPage`:

```javascript
// All created annotations across all canvases:
const allAnnotations = viewer.getAnnotations();

// Annotations for a specific canvas only:
const canvasAnnotations = viewer.getAnnotations({
  canvasId: 'https://example.org/canvas/1',
});

// Complete W3C AnnotationPage JSON-LD for the current (or specified) canvas:
const page = viewer.getAnnotationPage();
await fetch('/api/annotation-pages', {
  method: 'POST',
  headers: { 'Content-Type': 'application/ld+json' },
  body: JSON.stringify(page),
});
```

#### 4. Re-hydrating external W3C / Annotorious annotations

Pass saved annotations in `annotate.annotations` on construction, or load them dynamically with `viewer.addAnnotation(w3cAnnotation)`. The parser accepts `FragmentSelector` (`xywh=pixel:...`), `SvgSelector` (`<polygon>`, `<rect>`, `<circle>`), and `PointSelector` (`{ x, y }`).

#### Example W3C Web Annotation output

```json
{
  "@context": "http://www.w3.org/ns/anno.jsonld",
  "id": "https://example.org/canvas/1/annotation/550e8400-e29b-41d4-a716-446655440000",
  "type": "Annotation",
  "motivation": "commenting",
  "created": "2026-12-15T19:40:00.000Z",
  "modified": "2026-12-15T19:41:12.000Z",
  "body": [
    { "type": "TextualBody", "value": "Cartouche detail", "format": "text/plain", "purpose": "commenting" },
    { "type": "TextualBody", "value": "epigraphy", "purpose": "tagging" }
  ],
  "target": {
    "type": "SpecificResource",
    "source": "https://example.org/canvas/1",
    "selector": {
      "type": "SvgSelector",
      "value": "<svg><polygon points=\"100,150 420,150 380,390 120,360\"></polygon></svg>"
    }
  }
}
```

### Language and selection callbacks

```javascript
const viewer = new IIIFViewer('#iiif-viewer', {
  manifestUrl: 'https://example.org/iiif/manifest.json',
  locale: 'fr',
  onLocaleChange(locale) {
    console.log('Viewer locale:', locale);
  },
  onManifestLoad(parsed, raw) {
    console.log('Parsed manifest:', parsed.label);
  },
  onCanvasChange(canvas, index) {
    console.log('Selected:', index, canvas.label);
  },
  onSelectLocation(feature, { canvasIndex }) {
    console.log('Location:', feature.properties, canvasIndex);
  },
});

// Updates both viewer controls and the preferred IIIF content language.
viewer.setLocale('cy-GB');
```

`locale` accepts the built-in `en`, `fr`, `de`, `es`, `it`, `cy`, `ar`, `nl`, `pt`, `el`, and `ja` codes, including regional BCP-47 tags such as `fr-CA`. Arabic sets the viewer direction to RTL. If omitted, the viewer restores its saved locale or detects a supported browser locale. Use `language` separately only when manifest content must use a different preferred language from the controls.

Locales use English fallback and can be extended at runtime:

```javascript
import { registerLocale } from '@micropasts/iiif-viewer';

registerLocale('ga', {
  'viewer.load': 'Luchtaigh',
  'sidebar.metadata': 'Meiteashonraí',
  'sidebar.search': 'Cuardaigh',
}, { label: 'Irish', nativeLabel: 'Gaeilge' });
```

Per-instance `messages` override registered strings. Embedding applications should pass their controlled locale to `IIIFViewer` and call `viewer.setLocale(nextLocale)` when it changes, for example when ChronoManifest's global locale switch is used.

`onManifestLoad` runs after parsing, not after every asset has finished loading. With an inline `manifest`, callbacks can run during construction, before the `viewer` variable is assigned.

### Using Custom Proxy Routes (Local Dev / CORS)

When a manifest contains embedded asset URLs pointing to a local dev server (such as `http://localhost:8000/images/...`) or an origin lacking `Access-Control-Allow-Origin` headers, configure `proxyRoutes`, `proxyUrl`, or `assetProxyUrl`:

```javascript
const viewer = new IIIFViewer('#iiif-viewer', {
  manifestUrl: 'http://localhost:8000/finds/1704/iiif/manifest',
  // Prefix map rewriting both manifest and embedded .glb / image URLs
  proxyRoutes: {
    'http://localhost:8000/images': '/images',
    'http://localhost:8000/finds': '/finds',
  },
});
```

You can also pass an array of `{ match, replace, types }` rules or a resolver function:

```javascript
const viewer = new IIIFViewer('#iiif-viewer', {
  manifestUrl: 'https://example.org/iiif/manifest.json',
  proxyRoutes: (url, resourceType) => {
    if (resourceType === 'model' && url.startsWith('http://localhost:8000/')) {
      return `/api/proxy-glb?url=${encodeURIComponent(url)}`;
    }
    return url;
  },
});
```

* The first matching array or prefix-map rule wins. A resolver can return a falsy value to fall back to `proxyUrl` or `assetProxyUrl`.
* These options only rewrite URLs; the destination must serve or proxy the resource with appropriate CORS headers. `proxyUrl` and `assetProxyUrl` append the URL encoded with `encodeURIComponent`.
* The viewer rewrites the manifest URL, image service `info.json` or static image URL, model URL, thumbnail URL, external annotation and `navPlace` URLs, and search endpoint URL. It does not rewrite subsequent image tile requests, external resources referenced by a `.gltf` file, or map style and tile requests; configure those hosts accordingly.
* `fetchOptions` applies to manifest, collection, and remote search requests, not image, model, annotation, or `navPlace` requests.

### Passing an Inline Manifest Object

```javascript
const viewer = new IIIFViewer('#iiif-viewer', {
  manifest: myManifestJsonObject,
  theme: 'light',
  showUrlInput: false,
});
```

If both `manifest` and `manifestUrl` are supplied, the inline manifest takes precedence.

---

## Framework Integration Examples

### TypeScript

The package ships TypeScript declarations; the viewer itself remains JavaScript. Import the viewer and any needed option or callback types:

```ts
import { IIIFViewer } from '@micropasts/iiif-viewer';
import type { IIIFViewerOptions, NormalizedCanvas } from '@micropasts/iiif-viewer';

const options: IIIFViewerOptions = {
  manifestUrl: 'https://example.org/manifest.json',
  themeVars: { '--iiif-accent': '#7e22ce' },
  onCanvasChange(canvas: NormalizedCanvas, index: number) {
    console.log(index, canvas.label);
  },
};
const viewer = new IIIFViewer('#viewer', options);
// Call viewer.destroy() when the viewer is no longer needed.
```

Declarations are built into `dist/` and resolved through the package's ESM and CommonJS exports. Run `npm run build` followed by `npm run test:types` to check the public types against TypeScript consumer examples.

### UMD Script Tag

The UMD bundle expects the browser globals `OpenSeadragon` and `maplibregl`, so it is smaller than a fully bundled script and can share these dependencies with other code on the page. Three.js and Allmaps remain bundled because their current module structures do not provide compatible drop-in globals.

Copy `dist/iiif-viewer.umd.cjs` and the generated `dist/assets/` directory from the installed package to your server and serve the JavaScript files with a JavaScript MIME type. The assets directory contains the same-origin MapLibre worker required by the package.

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>IIIF viewer</title>
</head>
<body>
  <div id="viewer"></div>
  <link rel="stylesheet" href="/node_modules/maplibre-gl/dist/maplibre-gl.css">
  <script src="/node_modules/openseadragon/build/openseadragon/openseadragon.min.js"></script>
  <script type="module">
    import * as maplibregl from '/node_modules/maplibre-gl/dist/maplibre-gl.mjs';
    window.maplibregl = maplibregl;
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/assets/iiif-viewer.umd.cjs';
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
    const viewer = new window.IIIFViewer.IIIFViewer('#viewer', {
      manifestUrl: 'https://iiif.io/api/cookbook/recipe/0001-mvm-image/manifest.json',
      height: '680px',
    });
    // Call viewer.destroy() when removing the viewer.
  </script>
</body>
</html>
```

The npm/ES-module route requires no script-tag globals: `openseadragon`, `maplibre-gl`, `three`, and `@allmaps/maplibre` are declared dependencies and resolved by the application's package manager and bundler. Pin or otherwise coordinate the OpenSeadragon and MapLibre versions with this package when using the UMD build.

The page and assets must be served over HTTP(S); the manifest and image servers must permit cross-origin requests. No separate viewer stylesheet is required.

### React

```jsx
import { useEffect, useRef } from 'react';
import { IIIFViewer } from '@micropasts/iiif-viewer';
import '@micropasts/iiif-viewer/style.css';

export function MuseumIIIFViewer({ manifestUrl, theme = 'dark', proxyRoutes = null }) {
  const containerRef = useRef(null);
  const instanceRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return;
    instanceRef.current = new IIIFViewer(containerRef.current);

    return () => {
      instanceRef.current?.destroy();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    instanceRef.current?.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    instanceRef.current?.setProxyRoutes(proxyRoutes);
  }, [proxyRoutes]);

  useEffect(() => {
    if (manifestUrl) instanceRef.current?.loadManifest(manifestUrl);
  }, [manifestUrl]);

  return <div ref={containerRef} />;
}
```

### Vue 3

```vue
<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { IIIFViewer } from '@micropasts/iiif-viewer';
import '@micropasts/iiif-viewer/style.css';

const props = defineProps({
  manifestUrl: { type: String, required: true },
  theme: { type: String, default: 'dark' },
  proxyRoutes: { type: [Object, Array, Function], default: null },
});

const container = ref(null);
let viewer = null;

onMounted(() => {
  viewer = new IIIFViewer(container.value, {
    manifestUrl: props.manifestUrl,
    theme: props.theme,
    proxyRoutes: props.proxyRoutes,
  });
});

watch(() => props.manifestUrl, (url) => url && viewer?.loadManifest(url));
watch(() => props.theme, (theme) => viewer?.setTheme(theme));
watch(() => props.proxyRoutes, (routes) => viewer?.setProxyRoutes(routes));

onBeforeUnmount(() => viewer?.destroy());
</script>

<template>
  <div ref="container" />
</template>
```

---

## WordPress plugin

A zero-build WordPress plugin is included at [`examples/wordpress/iiif-viewer-wp/`](./examples/wordpress/iiif-viewer-wp/). It provides:

* An **IIIF Viewer** Gutenberg block with Manifest, Content State, locale, theme, height, initial Canvas, sidebar, URL input, drop, and locale-selector controls.
* An `[iiif_viewer]` shortcode for Classic Editor, Elementor, Divi, and theme templates.
* A responsive iframe embed isolated from WordPress theme CSS.
* Site-wide defaults under **Settings → IIIF Viewer**.

See the [WordPress installation and shortcode guide](./examples/wordpress/README.md), or zip `examples/wordpress/iiif-viewer-wp` for direct upload through **Plugins → Add New → Upload Plugin**.

```text
[iiif_viewer manifest="https://iiif.io/api/cookbook/recipe/0009-book-1/manifest.json" theme="light" height="680px"]
```

## Configuration Options

### Loading, Networking & 3D/Map Assets

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `manifestUrl` (or `url`) | `string` | `''` | URL of a IIIF Presentation manifest or Presentation 2.x/3.0 collection to fetch on mount. |
| `contentState` | `string \| object` | `null` | IIIF Content State URL, encoded value, or annotation to resolve on mount. |
| `manifest` (or `data`) | `object \| string` | `null` | Pre-loaded IIIF manifest or collection JSON object or JSON string. |
| `initialCanvas` | `number` | `0` | Zero-based index of the initial canvas or 3D scene to display. |
| `proxyRoutes` | `object \| array \| function` | `null` | Rewrites URLs of type `'manifest'`, `'image'`, `'media'`, `'model'`, `'thumbnail'`, `'annotation'`, `'search'`, or `'navplace'`. Accepts `{ prefix: replacement }`, `[{ match, replace, types }]` with string or `RegExp` matches, or `(url, resourceType) => string`. Array rule `types` is optional. |
| `proxyUrl` | `string` | `''` | Prefix URL prepended to `encodeURIComponent(url)` when fetching manifests and collections. |
| `assetProxyUrl` | `string` | `''` | Prefix URL prepended to `encodeURIComponent(url)` for downstream resources when no `proxyRoutes` rule matches. |
| `fetchOptions` | `RequestInit` | `{}` | Optional manifest, collection, and search `fetch` options (such as `credentials` or custom `headers`); the viewer supplies its own abort signal. |
| `dracoDecoderPath` | `string` | Google CDN 1.5.7 | Path/URL to Draco WASM/JS decoders for Draco-compressed `.glb` models. |
| `mapStyle` | `string \| object` | OpenFreeMap Liberty | MapLibre style URL or style object for the `navPlace` map. |
| `baseMaps` | `Array<{label, style}>` | `[]` | Optional named basemap styles shown in a Map control; each style is a MapLibre URL or style object. |
| `mapRaster` | `object \| null` | `null` | Optional canvas-scoped raster URL, four image-corner coordinates, opacity, and attribution; shown only when enabled in the Map tab. |

### Appearance, Layout & Sidebar

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `theme` | `'dark' \| 'light'` | `'dark'` | Initial scoped theme for the viewer container. |
| `themeVars` | `object` | `{}` | CSS custom properties (`--iiif-*`) applied inline to the host. See [Customising Colours & Styles](#customising-colours--styles). |
| `height` | `string` | `'680px'` | CSS height of the viewer container when not in fullscreen; the viewer has a `540px` minimum height. |
| `logo` | `{ src: string, alt?: string } \| null` | `null` | Optional toolbar image before the IIIF Viewer badge (aspect ratio preserved within `120 × 32` CSS pixels). Loaded directly by the browser, independent of IIIF proxy settings. Omit `alt` or use `''` for decorative logos. |
| `manifestThumbnail` | `boolean` | `false` | Show the manifest-level `thumbnail` at the top of the Info metadata panel. |
| `locale` | `string` | Saved/browser locale or `'en'` | UI locale for labels, buttons, messages, and direction. `setLocale()` normalizes BCP-47 tags and also updates manifest content language. |
| `language` | `string` | `locale` | Preferred language code for manifest labels and metadata when it differs from the UI locale. |
| `messages` | `object` | `{}` | Per-instance translation overrides; omitted keys fall back to the registered locale and English. |
| `showLocaleToggle` | `boolean` | `true` | Shows the toolbar locale selector when more than one locale is registered. Embedders with a global language control can hide it. |
| `summaryCollapseLength` | `number` | `300` | Plain-text summary length above which a **Show more** control appears; set to `0` or a negative number to disable collapsing. |
| `htmlSanitization` | `'aggressive' \| 'medium' \| 'relaxed'` | `'medium'` | Controls rich HTML in metadata, summaries, attribution, annotations, and painted text. All modes block scripts, events, forms, frames, SVG, styles, and unsafe URLs. `relaxed` additionally permits common semantic HTML and safe `<img>` elements. |
| `showUrlInput` | `boolean` | `true` | Shows or hides the manifest URL input bar in the top toolbar. |
| `minimalControls` | `boolean` | `false` | Hides the top toolbar, sidebar, URL bar, and filmstrip, displaying only floating zoom-in, zoom-out, and rotate buttons overlaid on the image viewport. |
| `allowManifestDrop` | `boolean` | `true` | Allows manifest URLs or IIIF links to be dropped onto the viewer for loading. |
| `showSidebar` | `boolean` | `true` at widths ≥ `768px`; otherwise `false` | Initial visibility of the Metadata / Index / Notes / Search / Map sidebar. |
| `resizableSidebar` | `boolean` | `false` | Enable desktop information-panel resizing; the mobile overlay remains unchanged. |
| `sidebarTabs` | `string[]` | All five tabs | Select one or more Info tabs using `metadata`, `structures` (Index), `annotations` (Notes), `search`, and `map`. Tabs retain their standard order; the first enabled tab is selected initially. Must contain at least one valid, unique tab ID. |
| `externalViewers` | `false \| object` | Universal Viewer and Tify | Hide, append to, or replace links in the Metadata tab. See [Configure external viewer links](#configure-external-viewer-links). |
| `kiosk` | `boolean \| object` | `false` | Enable a page-filling kiosk interface with a keyboard maintenance shortcut and configurable inactivity reset. |

### Inspection, Comparison & Export Tools

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `imageFilters` | `boolean \| {controls: string[]}` | `true` | Enable the image filter toolbar; set `false` to hide it, or choose controls from `brightness`, `contrast`, `saturation`, `hue`, `sepia`, `blur`, `opacity`, `gamma`, `sharpen`, `grayscale`, and `invert`. |
| `physicalRuler` | `boolean` | `false` | Enable the floating zebra scale, reference-object comparison, and manual calibration controls for 2D images. |
| `measurement` | `boolean` | `false` | Enable point-to-point, polyline, and area measurement for 2D images. |
| `annotate` | `boolean \| object` | `false` | Enable interactive W3C Web Annotation authoring for 2D images using rectangles (`FragmentSelector`), polygons (`SvgSelector`), and points (`PointSelector`). Pass `{ tools, defaultMotivation, annotations, readOnly, onCreate, onUpdate, onDelete, onSelect }` to customize. |
| `layersCurtain` | `boolean` | `false` | Enable the image-layer curtain and comparison canvas controls for 2D images. |
| `sideBySide` | `boolean` | `false` | Enable the Compare button and programmatic split-pane comparison. |
| `persistCanvasTransform` | `boolean` | `false` | Keep 2D rotation and horizontal/vertical flips when navigating within a manifest. |
| `permalink` | `boolean \| object` | `false` | Enable copyable view links and URL restoration; use `{ prefix: 'name' }` to isolate multiple viewers. |
| `inspector` | `boolean` | `false` | Enable the IIIF JSON inspector drawer for manifests and the current canvas or scene. |
| `timeline` | `boolean \| 'scrubber'` | `false` | Enable chronological collection-member navigation and a primary-canvas timeline; `true` uses a drawer, `'scrubber'` a bottom pane. |
| `imageDownload` | `boolean \| object` | `false` | Enable full-canvas image downloads; optionally configure sizes, limits, and full-resolution access. |
| `transcripts` | `boolean` | `false` | Fetch plain-text media `rendering` resources and show them as collapsible sections in the Info panel. Plain-text renderings can be downloaded from Info even when this option is disabled. |

Plain-text transcript previews and downloads honor the response charset (or the manifest rendering's `format` charset). Without a declared charset, UTF-8 is tried first, then Windows-1252 for legacy text files. Downloaded transcripts are saved as UTF-8.

### Lifecycle & Event Callbacks

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `onAuthChange` | `function` | `null` | Called with `{ status, resourceType, service, error }` for manifest, image, and media access changes in either pane. `status` is `'unauthorized'`, `'forbidden'`, `'authorized'`, or `'error'`; tokens are not included. |
| `onLocaleChange` | `function` | `null` | Called with the normalized locale after `setLocale()` or a toolbar language selection. |
| `onSelectScene` | `function` | `null` | Optional callback `(container, sceneData, meta) => instance` for custom 3D scene rendering. Receives normalized `sceneData` (`modelUrl` resolved through proxy routing, `format`, `transforms`, `thumbnail`) and `{ theme, title, locale }`. Returned instance may implement `destroy()`, `setTheme(theme)`, `setLocale(locale)`, and `handleResize()`. |
| `onManifestLoad` | `function` | `null` | Called as `(parsedManifest, rawManifest)` after parsing, before all resources necessarily finish loading. |
| `onCanvasChange` | `function` | `null` | Called as `(canvas, index)` when a canvas or scene is selected. |
| `onSelectLocation` | `function` | `null` | Called as `(feature, { canvasIndex })` when a location is selected from the map or list (`canvasIndex` can be absent or `null` for manifest-level locations). Geographic annotations expose `_scope: 'annotation'`, `_annotationId`, and `_focusRegion` on the normalized feature's properties. |
| `onCompareChange` | `function` | `null` | Called with `{ open, activePane, secondaryManifest, secondaryManifestUrl, secondaryCanvasIndex, secondaryCanvas }` when comparison opens, closes, or the secondary canvas/manifest changes (`secondary*` fields are `null` on close). |

---

### Kiosk configuration

```javascript
new IIIFViewer('#viewer', {
  manifestUrl: '/manifest.json',
  kiosk: { shortcut: 'Ctrl+Alt+K', inactivityMs: 120000 },
});
```

* **Behavior:** `kiosk: true` uses the defaults shown above. The viewer starts in page-filling kiosk mode, hides the manifest URL field, disables manifest drops, hides external-viewer links, and removes the fullscreen button. Zoom, pan, rotation, canvas navigation, and the Info panel remain available.
* **Maintenance Mode & Reset:** With focus inside the viewer, the configured shortcut toggles maintenance mode; on re-entry it requests browser fullscreen and restores the starting resource. Shortcuts require a letter or digit with at least one of `Ctrl`, `Alt`, or `Meta`, optionally with `Shift`. `inactivityMs` is in milliseconds (`0` disables inactivity reset). After inactivity, the viewer reloads the first successfully loaded manifest or collection, returns to its configured starting canvas, and resets view, filters, theme, language, inspection state, and Info panel (without clearing browser storage or authentication sessions). Try the [kiosk example](https://micropasts.github.io/iiif-viewer/examples.html?example=example-kiosk).
* **Security Notice:** **Kiosk mode is not a security boundary.** Page-filling mode does not hide browser chrome; browsers require a user gesture for native fullscreen and allow users to exit it. The shortcut is not a password, and browser navigation, developer tools, and the programmatic API remain available. Use browser/OS kiosk controls, network/server access controls, and a dedicated device profile to enforce restrictions.

### Physical ruler, measurement and image curtain

These tools are opt-in. Their buttons appear in the top toolbar for 2D images (not 3D scenes), and controls open over the image:

```javascript
const viewer = new IIIFViewer('#viewer', {
  manifestUrl: 'https://example.org/manifest.json',
  physicalRuler: true,
  measurement: true,
  layersCurtain: true,
});
```

* **Physical Ruler (`physicalRuler: true`):**
  * Enables the floating zebra scale bar, reference-object comparison, and calibration controls together.
  * Choose **Compare size** on the bar to compare silhouettes at the same scale (AA cell, tennis ball, 330 ml can, or A4 sheet); **Hide settings** closes the calibration panel while keeping the scale visible.
  * Automatically reads the canvas `physicalDimensions` extension (`physicalScale` in units per canvas pixel and `physicalUnits` of `mm`, `cm`, or `in`) when image and canvas dimensions are proportional.
  * Otherwise, enter millimetres per **source image pixel**, or select **Draw calibration line**, drag across a known distance, enter its length in millimetres, and select **Calibrate from line** (`Escape` cancels drawing). Manual calibration is kept per canvas until a new manifest is loaded; **Use manifest scale** resets it.
  * The bar and reference objects are hidden without a valid calibration. Measurements assume uniform scale across the image and are only as accurate as the metadata or calibration.
* **Measurement (`measurement: true`):**
  * Open **Measure**, choose a type, and select **Start**: click two points for point-to-point distance, or click vertices and select **Finish** for a polyline or polygon area (`Escape` cancels).
  * Reports source-image pixels, or millimetres and square millimetres when a valid manifest or manual ruler scale is available. Polygon area uses the shoelace formula (use non-self-intersecting polygons).
  * Results update when calibration changes and stay on their canvas until cleared, a new manifest is loaded, or inspection tools are reconfigured. Drawing requires a pointer or touchscreen. Measurements are not exported as annotations or included in image downloads.
* **Image Curtain (`layersCurtain: true`):**
  * Compare full-canvas painting images and IIIF `Choice` alternatives. Additional layers start hidden; select **Show** to reveal a layer from the left or top using the slider, or hide/reorder layers. A persistent image-choice selector is available even without the curtain tool when a Canvas has multiple registered alternatives. Layer annotation counts are indicated in the layer list; showing a layer reveals its annotations and regions in Notes and on the image.
  * A second canvas can also be selected as an overlay when both canvases declare identical dimensions and their source images have identical pixel dimensions.
  * Only full-canvas images without selectors or transforms are supported, and matching dimensions do not guarantee automatic image registration. Layer settings reset when changing the comparison canvas or navigating between canvases. Image URLs use normal proxy routing and require CORS permissions.
* **Runtime Toggle:** Call `viewer.setInspectionTools({ physicalRuler, layersCurtain, measurement })` to toggle tools at runtime; changing inspection tools resets manual calibration, measurements, and layer controls.

### Timed canvases and painted content

* Duration-based image Canvases expose media-style Play/Pause, time display, a seek bar, and visible change markers. They honor `t=start,end`, switch the active image at each boundary, and loop when the Manifest declares `repeat`.
* Sequential audio/video files painted onto one Canvas form one virtual timeline. Seeking across a segment switches sources while retaining Canvas-level time.
* Painting annotations with `TextualBody` HTML are rendered at their Canvas `xywh` target. Safe presentation styles such as font size, padding, colour, and background colour are retained for painted content, while scripts and unsafe CSS remain blocked.
* Positioned video, image, and text resources can share a duration-based Canvas and appear only during their targeted temporal spans.

### Side-by-side comparison

Set `sideBySide: true` and select **Compare** to open a second pane (or call `viewer.enterSideBySide()` once a manifest is loaded).

* **Comparison Settings:** Open **Comparison settings** (non-modal; close with its button or `Escape`) to choose a canvas or scene, swap panes, or—when `showUrlInput` is enabled—load a secondary manifest URL. Select **Use primary manifest** to return to the main resource.
* **Sync View:** Starts enabled for two 2D canvases and synchronizes normalized image centers and zoom relative to each image's home view. It can be unlocked and is unavailable for 3D scenes or audio/video. Different aspect ratios, viewport constraints, and rotations can still produce different visible regions (this is not image registration).
* **Swapping & Cleanup:** **Swap Panes** exchanges canvases; when manifests differ, it promotes the secondary manifest to primary and retains the former primary as secondary. Loading a new primary manifest or closing comparison disposes the secondary pane. Panes stack on narrow screens.

### Persistent canvas orientation

The rotate button turns the 2D image by 90 degrees; horizontal and vertical image-axis flips are available in **Filters**. By default, rotation and flips reset when navigating to a different canvas or 3D scene.

* Set `persistCanvasTransform: true` to carry rotation and flips between canvases in the same manifest, including when passing through a 3D scene.
* Loading a new manifest always resets the orientation. The setting does not affect 3D camera orientation, zoom, pan, or filters, and **Reset view** resets zoom and pan rather than orientation.

### Share a view

Set `permalink: true` to show **Copy link to current view** and restore supported links when the viewer initializes (or call `viewer.getPermalink()`). Copying requires clipboard permission and a secure browser context.

* **Query Parameters:** Links retain unrelated page parameters and the hash, adding `iiif-manifest`, `iiif-canvas` (zero-based), `iiif-xywh` (unrotated viewport rectangle in source-image pixels), `iiif-lang`, `iiif-rotation`, and `iiif-flip`. They remove `iiif-content`, which would otherwise override the shared view. A different viewport aspect ratio may show additional image area.
* **Multi-Viewer Isolation:** Only opted-in viewers consume these parameters. Use a custom prefix such as `permalink: { prefix: 'book' }` (`book-manifest`, `book-canvas`, etc.) when embedding multiple viewers on one page.
* **Limitations & Privacy:** Links require a manifest loaded from an HTTP(S) URL; in-memory manifests and 3D views cannot be shared. Recipients reload the manifest through their own proxy and fetch configuration, and query parameters are exposed in the URL—do not share links containing private or credential-bearing URLs. This format is viewer-specific, not IIIF Content State.

### Inspect IIIF JSON

Set `inspector: true` to add an **Inspector** toolbar button that opens a non-resizing overlay drawer.

* Choose **Manifest** or **Current canvas** to inspect the original loaded JSON as a lazily expandable tree or syntax-highlighted raw JSON, with indented copy/download export (clipboard access requires a secure context and permission).
* The inspector displays the loaded resource rather than normalized viewer data: separately fetched annotation pages or linked resources are not expanded, and standalone `AnnotationPage` inputs only expose the loaded page.

### Download an image

The optional **Download** toolbar control exports a full-canvas PNG, including visible curtain layers, current right-angle rotation, flips, and image filters (excluding zoom, annotations, and the ruler). Set `imageDownload: true` for default width presets (`500`, `1000`, `2000` px) and a 16-million-pixel output limit, or customize:

```javascript
new IIIFViewer('#viewer', {
  manifestUrl: './examples/caryatid-manifest.json',
  imageDownload: {
    widths: [300, 600],
    maxPixels: 4000000,
    maxWidth: 2000,
    maxHeight: 3000,
    excludeSizes: [{ width: 533, height: 698 }],
    allowOriginal: false,
  },
});
```

* **Composite PNG Exports:** Sizes advertised in the manifest and `info.json` are listed alongside supported width presets and a full-resolution composite. Options exceeding service limits, `maxWidth`, `maxHeight`, or `maxPixels` are disabled with a reason, and `excludeSizes` omits exact unrotated dimensions. Width presets appear only for services advertising width resizing, and all visible comparison layers must support the selected size.
* **Separate Full-Resolution Download:** Does not include layers, rotation, flips, or filters. Downloads the manifest image file for static images, or the full-resolution JPEG derivative for IIIF image services (subject to `maxWidth`, `maxHeight`, `excludeSizes`, and service limits, but not `maxPixels`). Set `allowOriginal: false` to hide both full-resolution choices.
* **Limitations & Rights:** Composite exports of partial-canvas painting images and 3D scenes are not supported. Requests use image proxy routing and require browser CORS access across the service and all visible layers. Exporting does not grant permission to reuse an image; consult the provider's rights and terms.

### IIIF authorization

When an access-controlled manifest or image information response advertises IIIF Auth 1 or Auth 2 services, the viewer can show a sign-in or retry prompt.

* **Probes & Tokens:** Auth 2 probes on canvas and audio/video painting bodies are checked before playback. Where a probe provides a compatible `location` or substitute, the viewer displays it; denied access remains visible as a non-blocking prompt when a preview is available. Auth 1 image services can use bearer tokens for information and tile requests (scoped to the image service origin).
* **Sign-In & Sign-Out Flow:** The viewer opens the provider's sign-in page in a separate window and requests a token from its token service in a hidden iframe. Tokens stay in memory and are cleared on destruction. When a logout service is advertised, a sign-out button opens its logout page and clears the token. `onAuthChange` notifies the host about access changes without exposing tokens.
* **Environment Requirements:** Auth services must use HTTPS (`http://localhost` is allowed for development), and cross-origin providers must configure CORS (and credentialed CORS for cookie-based content). Popups and third-party cookies may need to be allowed. Auth 1 bearer requests do not follow redirects for manifests or `info.json`, and an image service's advertised tile base must share the resolved `info.json` origin.
* Try the [authorization demo](https://micropasts.github.io/iiif-viewer/auth-demo.html) (browser simulation, not a real access-control server).

---

## Instance Methods

| Method | Signature | Description |
| :--- | :--- | :--- |
| `loadManifest` | `async loadManifest(url)` | Fetches a IIIF manifest or collection from the given URL (applying `proxyRoutes` / `proxyUrl`). |
| `setManifest` | `async setManifest(jsonOrString)` | Parses a manifest or collection JSON object or string directly. |
| `goToCanvas` | `async goToCanvas(index)` | Navigates to the specified zero-based canvas or 3D scene index (`goToCanvas` ignores out-of-range indices). |
| `setProxyRoutes` | `setProxyRoutes(routes)` | Updates `proxyRoutes` at runtime and reloads the active canvas/scene. |
| `setInspectionTools` | `setInspectionTools({ physicalRuler, layersCurtain, measurement })` | Enables or disables 2D inspection tools at runtime; omitted options retain their current values. |
| `enterSideBySide` | `enterSideBySide()` | Opens comparison when enabled and a manifest is loaded; otherwise throws. |
| `exitSideBySide` | `exitSideBySide()` | Closes comparison and disposes secondary resources. |
| `toggleSideBySide` | `toggleSideBySide()` | Opens or closes comparison. |
| `getPermalink` | `getPermalink()` | Returns a shareable URL for the loaded 2D image view when `permalink` is enabled; throws if the view cannot be shared. |
| `resolveUrl` | `resolveUrl(url, resourceType)` | Resolves a URL through configured `proxyRoutes`, `assetProxyUrl`, or `proxyUrl`. |
| `setTheme` | `setTheme('dark' \| 'light')` | Switches the viewer theme between dark and light mode. |
| `setThemeVars` | `setThemeVars(vars)` | Updates `--iiif-*` host properties; use `null` to remove an inline value. |
| `setLocale` | `setLocale(locale, options?)` | Switches the interface locale and text direction (`ltr`/`rtl`) in place, syncs manifest language when available (`syncManifestLanguage !== false`), and emits `onLocaleChange` and `iiif-viewer:locale-change`. |
| `getLocale` | `getLocale()` | Returns the active normalized interface locale code (e.g. `'en'`, `'fr'`, `'ar'`). |
| `getLocaleDirection` | `getLocaleDirection()` | Returns the active text direction (`'ltr'` or `'rtl'`). |
| `t` | `t(key, params?)` | Translates a UI message key using the viewer's active locale and overrides. |
| `setLanguage` | `setLanguage(language)` | Updates manifest, canvas, and range labels and metadata for the selected language. |
| `getAnnotations` | `getAnnotations(options?)` | Returns W3C Web Annotations created or loaded in the annotation editor (optionally filtered by `{ canvasId }`). |
| `getAnnotationPage` | `getAnnotationPage(canvasId?)` | Returns a W3C `AnnotationPage` wrapping annotations for the active or specified canvas. |
| `addAnnotation` | `addAnnotation(annotation)` | Validates and adds a W3C Web Annotation (rectangle, polygon, or point) to the canvas overlay. |
| `updateAnnotation` | `updateAnnotation(id, updates)` | Updates an annotation's `text`, `tags`, `shape`, or `motivation` and emits `onUpdate`. |
| `deleteAnnotation` | `deleteAnnotation(id)` | Deletes a W3C annotation by ID and emits `onDelete`. |
| `clearAnnotations` | `clearAnnotations(canvasId?)` | Clears annotations for the specified canvas or across all canvases. |
| `setAnnotationTool` | `setAnnotationTool('rectangle' \| 'polygon' \| 'point' \| null)` | Activates or deactivates an interactive W3C annotation drawing tool. |
| `toggleTheme` | `toggleTheme()` | Toggles between dark and light mode. |
| `toggleSidebar` | `toggleSidebar()` | Shows or hides the sidebar. |
| `enterFullscreen` | `async enterFullscreen()` | Expands the viewer to fullscreen (with fixed-viewport fallback). |
| `exitFullscreen` | `async exitFullscreen()` | Exits fullscreen mode. |
| `toggleFullscreen` | `toggleFullscreen()` | Toggles fullscreen mode. |
| `destroy` | `destroy()` | Aborts outstanding manifest/search requests and cleans up the map, OpenSeadragon, Three.js resources, event listeners, and DOM nodes. |

`loadManifest` and `setManifest` display fetch or parsing errors in the viewer instead of propagating them to the caller. Their completion does not guarantee that asynchronously loaded images, models, annotations, or maps have finished rendering.

### Runtime State & Pane Behavior

* **Non-Destructive vs. Resetting Runtime Updates:**
  * *Live / non-destructive:* `setTheme`, `setThemeVars`, `setLanguage`, `setLocale`, `toggleSidebar`, `toggleFullscreen`, and `goToCanvas` preserve active viewer state.
  * *State-resetting / reloading:* `setProxyRoutes` reloads the active canvas/scene; `setInspectionTools` resets manual ruler calibration, measurements, and curtain layer settings; `loadManifest` and `setManifest` reset orientation, comparison panes, and per-canvas tool state.
* **Side-by-Side Comparison Pane Scopes:**
  * *Active 2D pane:* Toolbar zoom, 90° rotation, image filters, and the Info sidebar follow whichever pane you most recently focused or interacted with.
  * *Synchronized (when **Sync View** is active):* Normalized 2D image center and relative zoom.
  * *Primary pane only:* Filmstrip navigation, physical ruler, measurement, image curtain, image downloads, and permalinks.

### Keyboard shortcuts

* **Viewer Container Focus:** `Left` / `Right` arrows change canvas, `I` toggles the sidebar, `F` toggles fullscreen, `+` / `=` zooms in (2D), `-` zooms out (2D), `0` resets the view (2D), and `Escape` exits the fullscreen fallback. Shortcuts do not override keyboard interaction inside nested controls.
* **Sidebar & Resizable Panel:** Arrow keys navigate sidebar tabs (`Home` and `End` select the first and last tab). When `resizableSidebar: true` is set, focus the desktop panel's left divider and use `Left` / `Right` arrows (`Home` / `End` for min/max width), or open **Panel width** at the bottom of the panel for narrower, wider, and reset buttons. Width persists for the viewer's lifetime and stays constrained to leave room for the image.
* **2D, 3D & Map Controls:**
  * *2D image focused:* Arrow keys pan and `+` / `-` zoom (the Filters panel also provides pan buttons).
  * *3D model focused:* Arrow keys pan, `Shift` + arrow keys rotate, and `+` / `-` zoom. The 3D **Move view** menu provides non-drag buttons for these actions. On narrow viewports, 3D controls collapse behind **3D controls** (`Escape` closes and returns focus to the button).
  * *Map:* Includes on-screen pan buttons, and locations can be selected from the list beneath the map.

### Accessibility

The viewer includes labeled controls, visible keyboard focus, status announcements, and keyboard and non-drag alternatives for image, model, and map navigation. These measures do not by themselves establish WCAG conformance: integrators should provide meaningful descriptions of visual content, check contrast and responsive layouts in their host page, and test with keyboard and assistive technologies. External maps, custom 3D renderers, and manifest content may introduce additional accessibility issues.

See the [accessibility statement](./ACCESSIBILITY.md) for known limitations, testing, and how to report a barrier.

---

## Local Development & GitHub Pages Build

The MicroPasts-branded landing page introduces the viewer's multilingual collection content, IIIF services and extensions, with links to the live demo and integration guide.

The demo has an optional **Take a tour** walkthrough covering the viewer, comparison and colour examples, and the Shadow DOM isolation demo. It is powered by [Driver.js](https://driverjs.com/) ([MIT license](./public/driver-js-license.txt)) and is not part of the published viewer library.

Use Node.js 22 and npm for local development (the current project uses Vite 6). Vite 8 requires Node.js 20.19+ or 22.12+ and a change to the docs build's `manualChunks` configuration; it is not currently configured for this project.

```bash
# Install dependencies
npm install

# Start local dev server (includes /images and /finds proxy to http://localhost:8000)
npm run dev

# Build npm library bundle into dist/
npm run build

# Build static demo site into docs/ for GitHub Pages
npm run build:docs

# Run the unit and component tests
npm test

# Install Chromium once, then run browser tests
npx playwright install chromium
npm run test:e2e

# Optionally test the live Fitzwilliam miniature manifest and image service
IIIF_LIVE_TEST=1 npm run test:e2e -- e2e/miniature-live.e2e.js
```

Vitest covers the parser, components, and services. Playwright exercises navigation, annotations, maps, 3D controls, keyboard behavior, and selected contrast checks in Chromium. By default, browser tests use local fixtures and a mocked map style rather than external IIIF or map services; the optional live test requires network access. They do not replace manual accessibility or assistive-technology testing.

## Contributing, citation, and security

See [CONTRIBUTING.md](./CONTRIBUTING.md) for development and pull request guidance, [CITATION.cff](./CITATION.cff) for citation metadata, and [SECURITY.md](./SECURITY.md) for private vulnerability reporting. These files are maintained in the [repository](https://github.com/MicroPasts/iiif-viewer).

## License

This project is licensed under the **Mozilla Public License Version 2.0 (MPL-2.0)** — see the [LICENSE.md](./LICENSE.md) file for details.