# IIIF Cookbook compliance audit — 2026-12-10

This audit covers all 76 recipes currently listed by the demo. Every recipe is classified as **Compliant**, **Partial**, or **Missing**. Status is implementation-oriented rather than a claim that every possible conforming manifest variation has been tested.

## Summary

| Status | Recipes |
| --- | ---: |
| Compliant | 76 |
| Partial | 0 |
| Missing | 0 |
| Total | 76 |

## Current recipe-by-recipe assessment

| Recipe | Status | Assessment |
| --- | --- | --- |
| 0001 Simplest Manifest — Single Image File | Compliant | Static image opens without requiring a cross-origin image service. |
| 0002 Simplest Manifest — Audio | Compliant | Audio controls, playback, seeking, and metadata render. |
| 0003 Simplest Manifest — Video | Compliant | Video controls, playback, seeking, and metadata render. |
| 0004 Image and Canvas with Differing Dimensions | Compliant | Canvas/image dimension differences are handled. |
| 0005 Basic Use of an Image Service | Compliant | IIIF Image API services use deep zoom. |
| 0006 Internationalization | Compliant | Language maps follow active content language with locale fallback. |
| 0007 String Formats | Compliant | Descriptive HTML is rendered through the configured sanitization policy. |
| 0008 Rights | Compliant | Rights URIs are displayed as links. |
| 0009 Simple Manifest — Book | Compliant | Multi-canvas books support filmstrip and directional navigation. |
| 0010 Viewing Direction | Compliant | RTL and vertical directions affect navigation. |
| 0011 Book Behavior Variations | Compliant | `continuous` canvases stitch into one directional OpenSeadragon world with navigation/focus support; `individuals` retains one-spread-at-a-time display. The demo exposes both recipe manifests. |
| 0013 Placeholder Canvas | Compliant | Placeholder artwork is used before protected or deferred content. |
| 0014 Accompanying Canvas | Compliant | Audio displays its accompanying image. |
| 0015 AV Start Point | Compliant | Temporal start values seek playback. |
| 0135 Point Annotation | Compliant | Point selectors render point markers and Notes entries. |
| 0017 AV Transcript | Compliant | Referenced plain-text transcripts render in a collapsible Info section. |
| 0019 HTML Annotation | Compliant | Relaxed, safely sanitised semantic HTML and images render. |
| 0021 Tagging | Compliant | Textual tagging bodies are shown in Notes. |
| 0022 Hotspot Linking | Compliant | Hotspots navigate directly to their linked canvas. |
| 0024 Book Table of Contents | Compliant | Nested ranges populate Index navigation. |
| 0025 Newspaper Article Index | Compliant | Ordered range targets, canvas fragments, per-part navigation, and active article borders are rendered. |
| 0026 Opera Table of Contents | Compliant | Timed A/V ranges seek playback. |
| 0027 Alternative Page Order | Compliant | Sequence ranges define navigation order, with all alternate targets exposed in Index. |
| 0029 Metadata Anywhere | Compliant | Manifest, canvas, and resource metadata are exposed. |
| 0030 Multi-volume Work | Compliant | Multi-part collections browse and auto-open their first manifest. |
| 0031 Bound Multivolume | Compliant | Nested volume ranges, chapters, and canvas targets are exposed through the Index hierarchy. |
| 0032 Simple Collection | Compliant | Nested collection members and breadcrumbs are supported. |
| 0033 Image Choice | Compliant | A persistent accessible image-choice control switches registered full-canvas alternatives. |
| 0035 Foldouts, Flaps, and Maps | Compliant | Paged manifests show recto/verso spreads, with `non-paged` foldouts displayed as standalone canvases. |
| 0036 Multi-image Composition | Compliant | Positioned image painting resources compose on the canvas. |
| 0040 Image Rotation Service | Compliant | Image API rotation selectors generate correctly rotated service URLs. |
| 0045 Annotation CSS | Compliant | External stylesheets are scoped and applied to Notes and image targets, with a shadow-root fallback for servers without CORS. |
| 0046 Rendering | Compliant | Alternative representations appear with labels and formats. |
| 0047 Homepage | Compliant | Homepage links are exposed. |
| 0053 seeAlso | Compliant | Structured metadata links are exposed. |
| 0057 Presentation 2 and 3 at One URL | Compliant | The viewer parses Presentation 2 and 3 resources; the server remains responsible only for content negotiation. |
| 0064 Opera, One Canvas | Compliant | Multiple A/V files form a continuous virtual timeline with playback, seeking, and range selection. |
| 0065 Opera, Multiple Canvases | Compliant | Per-canvas A/V ranges navigate and seek. |
| 0068 Newspaper Collection | Compliant | Title/issue hierarchy, navDate browsing, OCR annotations, transcripts, and alternative renderings are supported; dated title collections remain in the collection browser. |
| 0074 Multilingual Captions | Compliant | VTT tracks match and switch with exact/base active locale changes. |
| 0103 Timed Poetry | Compliant | Temporal annotation targets seek the media player. |
| 0117 Manifest Thumbnail | Compliant | Optional manifest thumbnails render in Info when enabled. |
| 0118 Multi-value Language Maps | Compliant | Language arrays are retained and displayed using content-language rules. |
| 0139 Geographic Fragment | Compliant | Geographic annotations render as active map polygons and matching green canvas-region overlays on the image. |
| 0154 Geographic Extension | Compliant | Manifest `navPlace` locations render. |
| 0202 Start Canvas | Compliant | Presentation 3 `start` and Presentation 2 `startCanvas` are honoured. |
| 0219 Caption File | Compliant | Referenced WebVTT captions render and are selectable. |
| 0229 Range Behaviors | Compliant | Thumbnail navigation and `no-nav` ranges are supported. |
| 0230 navDate | Compliant | Dated collections and canvases provide chronological navigation. |
| 0231 Transcript Guidance | Compliant | Caption, subtitle, and transcript resources are handled in the player and collapsible Info sections. |
| 0232 Thumbnail Discussion | Compliant | Manifest, canvas, range, and collection thumbnails are handled where supplied. |
| 0234 Provider | Compliant | Provider names, logos, homepages, and seeAlso data are displayed. |
| 0240 Canvas navPlace | Compliant | Canvas locations and map focus are supported. |
| 0253 Transcript File | Compliant | Transcript files render in the Info panel for the configured recipe. |
| 0257 HLS | Compliant | Native HLS or Hls.js fallback is selected, including Presentation 3/4 variants. |
| 0258 External Resource Tag | Compliant | SpecificResource external tags are displayed as safe resolvable links in Notes. |
| 0261 Non-rectangular Annotation | Compliant | SVG path selectors render polygon overlays. |
| 0266 Full-canvas Annotation | Compliant | Rectangular full-canvas notes render. |
| 0269 Embedded/Referenced Annotations | Compliant | Embedded and referenced Annotation Pages load. |
| 0283 Missing Image | Compliant | Missing-image canvases receive accessible SVG thumbnail placeholders. |
| 0299 Spatial Region | Compliant | Region selectors crop or focus at the specified coordinates. |
| 0306 Linked Annotation Pages | Compliant | External Annotation Pages load and expose their target Canvas's containing Manifest link. |
| 0309 Annotation Collection | Compliant | Paginated collections are loaded and grouped in Notes. |
| 0318 navPlace/navDate | Compliant | The collection opens with place/time navigation and timeline support. |
| 0326 Image-layer Annotation | Compliant | Hidden-layer annotations appear in Notes with marked curtain layers; selecting one activates its owning same-size image layer and top-layer overlay, with a direct base-image reset. |
| 0346 Multilingual Annotation Bodies | Compliant | Annotation Choices follow active locale. |
| 0377 Image in Annotation | Compliant | Image annotation bodies render in Notes. |
| 0434 Audio Choice | Compliant | Unsupported ALAC/FLAC alternatives are disabled and the first browser-playable format is selected. |
| 0466 Viewer Loading Link | Compliant | Manifest URLs and query-based loading links are supported; the gallery example loads the Caryatid manifest. |
| 0485 Content State Region | Compliant | Content State resolves its manifest/canvas and draws the specified region box. |
| 0489 Multimedia Canvas | Compliant | Timed positioned image, video, and text painting share the canvas timeline, show/hide at their targets, and add colored media-change markers to the timeline scrubber. |
| 0540 Multi-canvas Content State | Compliant | Multi-target Content State opens side-by-side canvases. |
| 0560 Timeline Sequencing | Compliant | Timed image paintings use the canvas duration, support play/pause/seeking, switch at `#t` boundaries, and repeat when the manifest declares `repeat`. |
| 0561 Visible Text on Canvas | Compliant | Safely styled painted text renders at canvas coordinates, scaled to image-service dimensions. |
| 0599 Drag and Drop | Compliant | Draggable IIIF Content State loads a manifest when dropped on the viewer. |
| 0608 3D Model | Compliant | Presentation 4 Scene/Model manifests render through Three.js. |

## Known limitations

- Full paged book-spread composition is not implemented, although recipe 0011's continuous and individuals variants are supported.
- Timed image and sequential A/V timelines are supported; separate simultaneous A/V tracks remain a layout choice for publishers rather than a requirement of a recipe currently classified Partial.
- Drag-in is supported; drag-out to arbitrary external applications is not promised.
- IIIF Auth protects supported image/media fetches, not every optional downloaded rendering or externally hosted integration.
