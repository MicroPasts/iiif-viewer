# Accessibility

The `@micropasts/iiif-viewer` aims to make viewing and navigating IIIF Presentation 2.x, 3.0, and 4.0 resources usable across different input methods and assistive technologies. This statement covers the viewer library (mounted in an open Shadow DOM) and its demo pages, not the accessibility of third-party manifests, external media, map styles, or host applications embedding the viewer.

## Using the viewer

The viewer provides labeled controls, visible keyboard focus, status announcements, and keyboard and non-drag alternatives for 2D image, 3D model, audio/video, and map navigation.

* **Global & Canvas Navigation:** With focus on the viewer container, use `Left`/`Right` arrows to switch canvases, `I` to toggle the sidebar, `F` to toggle fullscreen (or `Escape` to exit the fixed-viewport fallback), `+`/`=` to zoom in, `-` to zoom out, and `0` to reset the view.
* **2D Images:** When the 2D canvas is focused, use arrow keys to pan and `+`/`-` to zoom, or use the non-drag pan buttons inside the **Filters** panel. Optional inspection tools (such as **Ruler**, **Measure**, and **Curtain**) open over the image; `Escape` cancels active ruler or measurement drawing.
* **3D Models (`.glb`/`.gltf`):** When the 3D scene is focused, use arrow keys to pan, `Shift` + arrow keys to rotate, and `+`/`-` to zoom, or open the **Move view** menu for button-based camera movement without dragging. On narrow viewports, controls collapse behind the **3D controls** button and return focus on `Escape`.
* **Audio & Video:** Playback controls provide keyboard-operable play/pause, volume, playback speed, and temporal seeking. Embedded supplementing WebVTT caption tracks can be toggled from the playback options menu.
* **Sidebar & Resizable Panel:** Navigate between enabled tabs (**Metadata**, **Index**, **Notes**, **Search**, and **Map**) using arrow keys, `Home`, and `End`. When `resizableSidebar: true` is configured on desktop, drag the left-hand divider, use `Left`/`Right` arrows (`Home`/`End` for min/max width), or use the **Panel width** buttons at the bottom of the panel.
* **Maps (`navPlace`):** Use the map's pan buttons or select locations directly from the text list beneath the map as a non-pointer alternative to map markers.
* **Side-by-Side Comparison & Inspector:** In `sideBySide` mode, focus a pane to direct keyboard navigation and sidebar context to that pane. Non-modal drawers and settings panels (such as **Comparison settings** and the **IIIF JSON Inspector**) can be dismissed via their close button or `Escape`.

See the [Keyboard shortcuts](./README.md#keyboard-shortcuts) section in the README for the full reference.

## Testing and limitations

The project includes automated Vitest component tests and Playwright browser tests in Chromium covering keyboard navigation, focus management, and selected contrast checks against local fixtures.

* **Audit & Conformance Status:** Automated Chromium tests do not replace manual testing with assistive technologies. The project does not currently claim conformance to a specific WCAG version or level, and this statement does not represent a formal accessibility audit. Browser, operating system, and screen reader combinations beyond automated Chromium coverage have not been systematically tested.
* **Pointer-Only Inspection Tools:** Drawing point-to-point, polyline, or polygon area measurements (`measurement: true`) and drawing manual calibration lines (`physicalRuler: true`) require a pointer or touchscreen. Manual numeric scale entry remains available for the ruler.
* **Third-Party Content & Media:**
  * **Alt Text & Descriptions:** The viewer cannot infer descriptions for 2D images or 3D models; integrators should supply meaningful labels, summaries, and context in the surrounding page or manifest metadata.
  * **Captions & Codecs:** WebVTT captions depend on the manifest providing embedded supplementing tracks, as external referenced caption annotation pages and other formats are not loaded. Playback and caption styling also depend on browser codec support and CORS headers.
  * **External Services & Custom Renderers:** Third-party MapLibre styles (`mapStyle`), custom 3D scene callbacks (`onSelectScene`), and external manifest assets may introduce barriers outside the viewer's controls.
  * **Custom Theme Variables:** Overriding `--iiif-*` CSS custom properties (`themeVars`) can reduce colour contrast; integrators must verify contrast ratios across both `light` and `dark` themes and at responsive breakpoints (such as the 768px sidebar collapse threshold).

If these built-in alternatives do not work for your task, please report the barrier using the process below.

## Report a barrier

Please [open an accessibility issue](https://github.com/micropasts/iiif-viewer/issues/new) or comment on an existing relevant issue. A plain-text description is sufficient; you do not need to disclose a disability or provide screenshots or recordings. When possible, include:

* What you were trying to do, what happened, and what you expected.
* The affected viewer feature, configuration options (e.g., `theme`, `sideBySide`, `resizableSidebar`), or demo page and steps to reproduce.
* Your browser, operating system, and any input method or assistive technology involved.
* A public or sanitized IIIF manifest URL or minimal JSON example, if the issue is tied to a specific resource (please omit private or credential-bearing URLs).

Maintainers use issues to clarify behavior, suggest workarounds, track fixes, and invite reporters to verify resolutions. Response and resolution times depend on maintainer availability, with no guaranteed SLA. Suggestions to improve this statement are also welcome via issues or pull requests.

## Contributing and maintenance

Contributors—including automated coding agents—must preserve keyboard operability, accessible names and ARIA roles, visible focus indicators, `light` and `dark` theme parity, and Shadow DOM style isolation.

* When modifying UI components, test keyboard and non-drag interactions manually and add targeted Playwright assertions (`npm run test:e2e`) where practical.
* Document the accessibility checks performed and any known limitations in your pull request description.
* Consult [CONTRIBUTING.md](./CONTRIBUTING.md) and the [README accessibility guidance](./README.md#accessibility) for further development standards.

Project maintainers review incoming accessibility reports and update this document as viewer capabilities and known limitations evolve.
