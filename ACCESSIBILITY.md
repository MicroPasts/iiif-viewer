# Accessibility

The `@micropasts/iiif-viewer` aims to make viewing and navigating IIIF Presentation 2.x, 3.0, and 4.0 resources usable across different input methods and assistive technologies[cite: 1, 2]. This statement covers the viewer library (mounted in an open Shadow DOM) and its demo pages, not the accessibility of third-party manifests, external media, map styles, or host applications embedding the viewer[cite: 1, 2].

## Using the viewer

The viewer provides labeled controls, visible keyboard focus, status announcements, and keyboard and non-drag alternatives for 2D image, 3D model, audio/video, and map navigation[cite: 1, 2].

* **Global & Canvas Navigation:** With focus on the viewer container, use `Left`/`Right` arrows to switch canvases, `I` to toggle the sidebar, `F` to toggle fullscreen (or `Escape` to exit the fixed-viewport fallback), `+`/`=` to zoom in, `-` to zoom out, and `0` to reset the view[cite: 1].
* **2D Images:** When the 2D canvas is focused, use arrow keys to pan and `+`/`-` to zoom, or use the non-drag pan buttons inside the **Filters** panel[cite: 1]. Optional inspection tools (such as **Ruler**, **Measure**, and **Curtain**) open over the image; `Escape` cancels active ruler or measurement drawing[cite: 1].
* **3D Models (`.glb`/`.gltf`):** When the 3D scene is focused, use arrow keys to pan, `Shift` + arrow keys to rotate, and `+`/`-` to zoom, or open the **Move view** menu for button-based camera movement without dragging[cite: 1, 2]. On narrow viewports, controls collapse behind the **3D controls** button and return focus on `Escape`[cite: 1].
* **Audio & Video:** Playback controls provide keyboard-operable play/pause, volume, playback speed, and temporal seeking[cite: 1, 2]. Embedded supplementing WebVTT caption tracks can be toggled from the playback options menu[cite: 1, 2].
* **Sidebar & Resizable Panel:** Navigate between enabled tabs (**Metadata**, **Index**, **Notes**, **Search**, and **Map**) using arrow keys, `Home`, and `End`[cite: 1]. When `resizableSidebar: true` is configured on desktop, drag the left-hand divider, use `Left`/`Right` arrows (`Home`/`End` for min/max width), or use the **Panel width** buttons at the bottom of the panel[cite: 1].
* **Maps (`navPlace`):** Use the map's pan buttons or select locations directly from the text list beneath the map as a non-pointer alternative to map markers[cite: 1, 2].
* **Side-by-Side Comparison & Inspector:** In `sideBySide` mode, focus a pane to direct keyboard navigation and sidebar context to that pane[cite: 1]. Non-modal drawers and settings panels (such as **Comparison settings** and the **IIIF JSON Inspector**) can be dismissed via their close button or `Escape`[cite: 1].

See the [Keyboard shortcuts](./README.md#keyboard-shortcuts) section in the README for the full reference[cite: 1, 2].

## Testing and limitations

The project includes automated Vitest component tests and Playwright browser tests in Chromium covering keyboard navigation, focus management, and selected contrast checks against local fixtures[cite: 1, 2].

* **Audit & Conformance Status:** Automated Chromium tests do not replace manual testing with assistive technologies[cite: 1, 2]. The project does not currently claim conformance to a specific WCAG version or level, and this statement does not represent a formal accessibility audit[cite: 2]. Browser, operating system, and screen reader combinations beyond automated Chromium coverage have not been systematically tested[cite: 2].
* **Pointer-Only Inspection Tools:** Drawing point-to-point, polyline, or polygon area measurements (`measurement: true`) and drawing manual calibration lines (`physicalRuler: true`) require a pointer or touchscreen[cite: 1]. Manual numeric scale entry remains available for the ruler[cite: 1].
* **Third-Party Content & Media:**
  * **Alt Text & Descriptions:** The viewer cannot infer descriptions for 2D images or 3D models; integrators should supply meaningful labels, summaries, and context in the surrounding page or manifest metadata[cite: 1, 2].
  * **Captions & Codecs:** WebVTT captions depend on the manifest providing embedded supplementing tracks, as external referenced caption annotation pages and other formats are not loaded[cite: 1]. Playback and caption styling also depend on browser codec support and CORS headers[cite: 1, 2].
  * **External Services & Custom Renderers:** Third-party MapLibre styles (`mapStyle`), custom 3D scene callbacks (`onSelectScene`), and external manifest assets may introduce barriers outside the viewer's controls[cite: 1, 2].
  * **Custom Theme Variables:** Overriding `--iiif-*` CSS custom properties (`themeVars`) can reduce colour contrast; integrators must verify contrast ratios across both `light` and `dark` themes and at responsive breakpoints (such as the 768px sidebar collapse threshold)[cite: 1, 2].

If these built-in alternatives do not work for your task, please report the barrier using the process below[cite: 2].

## Report a barrier

Please [open an accessibility issue](https://github.com/micropasts/iiif-viewer/issues/new) or comment on an existing relevant issue[cite: 2]. A plain-text description is sufficient; you do not need to disclose a disability or provide screenshots or recordings[cite: 2]. When possible, include:

* What you were trying to do, what happened, and what you expected[cite: 2].
* The affected viewer feature, configuration options (e.g., `theme`, `sideBySide`, `resizableSidebar`), or demo page and steps to reproduce[cite: 1, 2].
* Your browser, operating system, and any input method or assistive technology involved[cite: 2].
* A public or sanitized IIIF manifest URL or minimal JSON example, if the issue is tied to a specific resource (please omit private or credential-bearing URLs)[cite: 1, 2].

Maintainers use issues to clarify behavior, suggest workarounds, track fixes, and invite reporters to verify resolutions[cite: 2]. Response and resolution times depend on maintainer availability, with no guaranteed SLA[cite: 2]. Suggestions to improve this statement are also welcome via issues or pull requests[cite: 2].

## Contributing and maintenance

Contributors—including automated coding agents—must preserve keyboard operability, accessible names and ARIA roles, visible focus indicators, `light` and `dark` theme parity, and Shadow DOM style isolation[cite: 1, 2].

* When modifying UI components, test keyboard and non-drag interactions manually and add targeted Playwright assertions (`npm run test:e2e`) where practical[cite: 1, 2].
* Document the accessibility checks performed and any known limitations in your pull request description[cite: 2].
* Consult [CONTRIBUTING.md](./CONTRIBUTING.md) and the [README accessibility guidance](./README.md#accessibility) for further development standards[cite: 1, 2].

Project maintainers review incoming accessibility reports and update this document as viewer capabilities and known limitations evolve[cite: 2].