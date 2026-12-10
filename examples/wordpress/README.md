# IIIF Viewer for WordPress

This directory contains `iiif-viewer-wp`, a zero-build WordPress plugin for embedding IIIF Viewer in Gutenberg or via a shortcode.

The plugin uses the hosted viewer in a responsive iframe. This keeps WordPress theme CSS, scripts, CSP policy, and the viewer's Shadow DOM isolated while preserving the full IIIF Presentation 2/3/4 feature set.

## Install

Zip the plugin directory and upload it in **Plugins → Add New → Upload Plugin**:

```bash
cd examples/wordpress
zip -r iiif-viewer-wp.zip iiif-viewer-wp
```

Activate **IIIF Viewer for WordPress**, then optionally configure defaults under **Settings → IIIF Viewer**.

## Gutenberg block

Add the **IIIF Viewer** block to a post or page. The Inspector panel provides:

- Manifest URL or IIIF Content State URL
- Light/dark theme
- Viewer height
- UI locale
- Initial Canvas index
- Sidebar visibility
- URL input, manifest drops, and locale selector
- Custom hosted viewer base URL (site-wide)

## Shortcode

```text
[iiif_viewer manifest="https://iiif.io/api/cookbook/recipe/0009-book-1/manifest.json" height="680px" theme="light"]
```

Embed an IIIF Content State:

```text
[iiif_viewer content_state="https://iiif.io/api/cookbook/recipe/0485-contentstate-canvas-region/annotation.json"]
```

Use a self-hosted build:

```text
[iiif_viewer base_url="https://museum.example/iiif-viewer/" manifest="https://museum.example/iiif/manifest.json"]
```

## Attributes

| Attribute | Default | Description |
| --- | --- | --- |
| `manifest` / `url` | `''` | IIIF Manifest, Collection, or Annotation Page URL. Passed as `iiif_manifest`. |
| `content_state` | `''` | IIIF Content State URL. Takes precedence over `manifest`. |
| `base_url` | Site setting | Hosted IIIF Viewer index URL. |
| `height` | `680px` | Iframe CSS height. |
| `theme` | Site setting | `light` or `dark`. |
| `locale` | `auto` | Viewer UI/content locale, e.g. `en`, `fr`, or `ar`. |
| `initial_canvas` | `0` | Zero-based Canvas index for normal manifest loading. |
| `show_sidebar` | `true` | Starts the Info panel open. |
| `show_url_input` | `true` | Shows the hosted viewer's URL input. |
| `allow_manifest_drop` | `true` | Allows IIIF links and Content State to be dropped. |
| `show_locale_toggle` | `true` | Shows the language selector. |
| `title` | `IIIF Viewer` | Accessible iframe title. |
| `class` | `''` | Additional wrapper classes. |

## CORS

The manifest, Annotation Page, image service, A/V, and model URLs must permit browser access from the WordPress site origin. Same-origin WordPress Media Library files avoid cross-origin restrictions. For Content State, both the annotation URL and its referenced Manifest must be browser-accessible.

## Self-hosting

Run `npm run build:docs` in this repository and host the generated `docs/` directory at a stable URL. Set that URL under **Settings → IIIF Viewer → Hosted viewer base URL**.

## Zero-plugin alternative

```html
<iframe
  src="https://micropasts.github.io/iiif-viewer/?iiif_manifest=https%3A%2F%2Fiiif.io%2Fapi%2Fcookbook%2Frecipe%2F0009-book-1%2Fmanifest.json"
  title="IIIF Viewer"
  style="width:100%;height:680px;border:0;border-radius:12px"
  loading="lazy"
  allow="fullscreen"
></iframe>
```
