import { expect, test } from '@playwright/test';
import { installBuildDependencies } from './build-dependencies.js';

test.skip(!process.env.RUN_BUILD_E2E, 'Run npm run build and set RUN_BUILD_E2E=1.');

for (const format of ['ES module', 'UMD']) {
  test(`${format} bundle isolates host styles and supports theming and cleanup`, async ({ page }) => {
    await page.goto('/e2e/shadow-fixture.html');
    if (format === 'ES module') await installBuildDependencies(page);
    const hostStyles = () => page.evaluate(() => ['h1', 'body > button'].map((selector) => {
      const style = getComputedStyle(document.querySelector(selector));
      return [style.fontSize, style.fontWeight, style.margin, style.padding, style.borderStyle];
    }));
    const before = await hostStyles();
    if (format === 'UMD') {
      expect(await page.evaluate(() => [window.OpenSeadragon, window.THREE])).toEqual([undefined, undefined]);
      await page.route('**/dist/iiif-viewer.umd.cjs', async (route) => {
        const response = await route.fetch();
        await route.fulfill({ response, headers: { ...response.headers(), 'content-type': 'text/javascript' } });
      });
      await page.addScriptTag({ url: '/dist/iiif-viewer.umd.cjs' });
      expect(await page.evaluate(() => [window.OpenSeadragon, window.THREE])).toEqual([undefined, undefined]);
    }
    await page.evaluate(async (bundleFormat) => {
      const Viewer = bundleFormat === 'UMD'
        ? window.IIIFViewer.IIIFViewer
        : (await import('/dist/iiif-viewer.js')).IIIFViewer;
      window.viewer = new Viewer('#viewer', {
        themeVars: { '--iiif-accent': '#b45309' },
        logo: { src: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="1000" height="500"%3E%3C/svg%3E', alt: 'Logo' },
      });
    }, format);
    expect(await hostStyles()).toEqual(before);
    const host = page.locator('#viewer');
    const logo = host.locator('[data-el="toolbar-logo"]');
    await expect(logo).toHaveAttribute('alt', 'Logo');
    await expect(logo).toHaveCSS('max-height', '32px');
    const load = host.getByRole('button', { name: 'Load', exact: true });
    await expect(load).toHaveCSS('background-color', 'rgb(180, 83, 9)');
    await page.evaluate(() => window.viewer.setThemeVars({ '--iiif-accent': '#0f766e' }));
    await expect(load).toHaveCSS('background-color', 'rgb(15, 118, 110)');
    await expect(host.locator('[data-el="viewer-root"]')).not.toHaveCSS('box-shadow', 'none');
    const coverage = await host.evaluate((element) => {
      const registered = [];
      let defaults;
      const visit = (rules) => {
        for (const rule of rules) {
          if (rule.constructor.name === 'CSSPropertyRule' && rule.name.startsWith('--tw-')) registered.push(rule.name);
          if (rule.selectorText?.includes('.iiif-theme *') && rule.style?.getPropertyValue('--tw-border-style')) defaults = rule.style;
          if (rule.cssRules) visit(rule.cssRules);
        }
      };
      visit(element.shadowRoot.querySelector('style').sheet.cssRules);
      return { count: registered.length, missing: registered.filter((name) => !defaults?.getPropertyValue(name)) };
    });
    expect(coverage.count).toBeGreaterThan(0);
    expect(coverage.missing).toEqual([]);
    await page.evaluate(async () => {
      const positions = new Float32Array([-1, -1, 0, 1, -1, 0, 0, 1, 0]);
      const buffer = btoa(String.fromCharCode(...new Uint8Array(positions.buffer)));
      const model = {
        asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }],
        nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
        accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [-1, -1, 0], max: [1, 1, 0] }],
        bufferViews: [{ buffer: 0, byteLength: positions.byteLength }],
        buffers: [{ uri: `data:application/octet-stream;base64,${buffer}`, byteLength: positions.byteLength }],
      };
      const modelUrl = `data:application/json;base64,${btoa(JSON.stringify(model))}`;
      await window.viewer.setManifest({ type: 'Manifest', items: [{ type: 'Scene', id: 'scene',
        items: [{ items: [{ motivation: 'painting', body: { id: modelUrl, type: 'Model', format: 'model/gltf+json' } }] }] }] });
    });
    await expect(host.locator('[data-el="scene-container"] [data-el="three-canvas-host"] canvas')).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.viewer.state.modelStats?.meshes)).toBeGreaterThan(0);
    await page.evaluate(() => window.viewer.destroy());
    await expect(host.locator('[data-el="viewer-root"]')).toHaveCount(0);
    expect(await host.evaluate((element) => element.shadowRoot.childNodes.length)).toBe(0);
    expect(await hostStyles()).toEqual(before);
  });
}
