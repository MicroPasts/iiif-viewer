# IIIF Cookbook compliance audit — previous snapshot

Captured from the published compatibility table on 2026-12-10, before the audit refresh. Status labels are normalised to Compliant, Partial, or Missing for comparison; the previous “Meta” and “Not app-level” judgments are represented as Compliant.

## Summary

| Status | Recipes |
| --- | ---: |
| Compliant | 56 |
| Partial | 17 |
| Missing | 3 |
| Total | 76 |

## Previous grouped assessment

| Recipe group | Status | Assessment |
| --- | --- | --- |
| 1–5. Image, audio, video, canvas dimensions, Image API | Compliant | Static images, media, differing canvas/image dimensions, and deep zoom through IIIF Image API are supported. |
| 6–9. Languages, HTML, rights, books | Compliant | Language maps, sanitised descriptive HTML, rights links, filmstrip navigation, and multi-canvas books are supported. |
| 10. Viewing direction | Compliant | Previous/next and horizontal and vertical arrow navigation follow manifest viewing direction. |
| 11. Book behavior | Missing | Manifest behavior is retained, but paged spreads and continuous/individual layouts are not composed. |
| 13–14. Placeholder and accompanying canvases | Compliant | Placeholder and accompanying canvas images are rendered for AV content. |
| 15. AV start point | Compliant | Temporal manifest start points seek to the requested source. |
| 0135. Point annotation | Partial | Annotation text works; point selectors did not yet produce a point marker. |
| 17. A/V transcripts | Compliant | Enabled transcript renderings appear as collapsible Info sections. |
| 19–22. Annotation HTML, tagging, hotspot linking | Compliant | HTML, textual tags, point markers, and direct linking work. |
| 24–27. Ranges and alternative sequences | Partial | Nested and timed ranges work; some multi-span and sequence behavior is incomplete. |
| 29. Metadata on resources | Compliant | Manifest and current-canvas metadata are displayed. |
| 30–32. Volumes and collections | Compliant | Nested collections and volume manifests are browsable. |
| 33–36. Choices, foldouts, and composition | Partial | Curtain layers and compositions work; some foldout and choice UI semantics are incomplete. |
| 40–45. Rotation and annotation CSS | Partial | Rotation service selectors work; the old audit still recorded annotation stylesheet limitations. |
| 46–47. Rendering and homepage | Compliant | Homepage and rendering links are displayed. |
| 53. Structured metadata link | Compliant | `seeAlso` resources are linked. |
| 57. Presentation 2 and 3 at one URL | Compliant | The viewer parsed both formats; format negotiation remained a publishing responsibility. |
| 64–68. A/V tables of contents and newspapers | Partial | Timed ranges work; some multi-media and layout behavior remains incomplete. |
| 74. Multilingual captions | Compliant | Embedded and referenced VTT captions are selectable by locale. |
| 103. Timed poetry annotations | Compliant | Temporal targets seek the player. |
| 117–118. Thumbnails and multi-value language maps | Compliant | Thumbnails and language arrays are supported. |
| 139–154. Geographic resources | Compliant | Geographic annotations and navPlace are displayed. |
| 202. Start canvas | Compliant | Manifest and Presentation 2 start targets are supported. |
| 219. Video captions | Compliant | Referenced VTT files are supported. |
| 229–230. Video navigation and chronology | Compliant | Range thumbnails, no-nav, and navDate timelines are supported. |
| 231–234. Caption guidance, thumbnails, provider | Compliant | Captions, thumbnails, and provider data are exposed. |
| 240. Canvas navPlace | Compliant | Canvas locations are supported. |
| 253–257. Transcript and HLS | Partial | HLS and transcript links work; the old audit still recorded inline transcript limitations. |
| 258–269. Annotation variants | Partial | Rectangular annotations work; the old audit still recorded polygon and image-body limitations. |
| 283. Missing image | Compliant | Missing-image thumbnails use generated SVG placeholders. |
| 299. Spatial region | Compliant | Image API regions are requested and resized. |
| 306–326. External pages, collections, place/time, layers | Partial | Most capabilities work; the old audit still recorded incomplete layer semantics. |
| 346–377. Multilingual and image annotation bodies | Compliant | Annotation languages, points, text, and images are supported. |
| 434. Audio Choice | Compliant | A/V format alternatives are selectable and browser-compatible formats are selected first. |
| 466–485. Links and Content State | Compliant | URL, encoded, canvas, region, and multi-target Content State values are supported. |
| 489–599. Multimedia, visible text, drag/drop | Partial | Several features work; full sequencing and drag-out were still incomplete. |
| 608. Single 3D model | Compliant | Presentation 4 models render through Three.js. |

This snapshot intentionally preserves the status judgments and stale assessments present before the refresh. The current audit corrects those mismatches.
