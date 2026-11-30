import { expect, test } from '@playwright/test';

for (const width of [1280, 375]) {
  test(`toggles the explicit raster and fullscreen map at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.route('https://tiles.openfreemap.org/styles/liberty', (route) =>
      route.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#ffffff' } }] } }));
    await page.goto('/examples.html?example=example-map-raster');
    const viewer = page.locator('#example-map-raster');
    await viewer.getByRole('tab', { name: 'Map', exact: true }).click();
    const overlay = viewer.getByLabel('Show raster overlay');
    const opacity = viewer.getByRole('slider', { name: 'Overlay opacity', includeHidden: true });
    await expect(overlay).toBeVisible();
    await expect(overlay).not.toBeChecked();
    await overlay.check();
    await expect(overlay).toBeChecked();
    await expect(opacity).toBeHidden();
    await expect(viewer.locator('[data-map-error]')).toBeEmpty();
    const map = viewer.locator('.maplibregl-canvas');
    await expect(map).toBeVisible();
    const before = await map.boundingBox();
    const fullscreen = viewer.getByRole('button', { name: 'Fullscreen map' });
    await expect(fullscreen).toHaveClass(/maplibregl-ctrl-fullscreen/);
    await expect(fullscreen).toHaveCSS('width', '29px');
    await expect(fullscreen.locator('.maplibregl-ctrl-icon')).toHaveCSS('background-image', /url/);
    await fullscreen.click();
    const exit = viewer.getByRole('button', { name: 'Exit fullscreen map' });
    await expect(exit).toHaveAttribute('aria-pressed', 'true');
    await expect(exit).toHaveClass(/maplibregl-ctrl-shrink/);
    await expect(exit.locator('.maplibregl-ctrl-icon')).toHaveCSS('background-image', /url/);
    await expect(opacity).toBeVisible();
    await expect(opacity).toHaveValue('0.7');
    await opacity.fill('0.25');
    await expect(opacity).toHaveAttribute('aria-valuetext', '25%');
    await expect.poll(async () => (await map.boundingBox()).width).toBeGreaterThan(before.width);
    await exit.click();
    await expect(viewer.getByRole('button', { name: 'Fullscreen map' })).toHaveAttribute('aria-pressed', 'false');
    await expect(opacity).toBeHidden();
    await expect(overlay).toBeChecked();
    await viewer.getByRole('button', { name: 'Fullscreen map' }).click();
    await expect(opacity).toHaveValue('0.25');
  });
}

test('renders configured raster pixels and preserves fullscreen during sidebar updates', async ({ page }) => {
  await page.goto('/examples.html');
  await page.evaluate(async () => {
    const { IIIFViewer } = await import('/src/index.js');
    const host = document.createElement('div');
    host.id = 'raster-test';
    document.body.append(host);
    const url = '/examples/images/overlay-example.png';
    window.rasterViewer = new IIIFViewer(host, {
      showSidebar: true, mapStyle: { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#ffffff' } }] },
      mapRaster: { canvasId: 'https://example.test/canvas', url,
        coordinates: [[-0.2, 51.55], [-0.05, 51.55], [-0.05, 51.48], [-0.2, 51.48]], opacity: 1 },
    });

    await window.rasterViewer.setManifest({ type: 'Manifest', id: 'https://example.test/manifest',
      items: [{ type: 'Canvas', id: 'https://example.test/canvas', width: 600, height: 400,
        items: [{ items: [{ motivation: 'painting', body: { type: 'Image', id: url } }] }] }] });
  });
  const viewer = page.locator('#raster-test');
  await viewer.getByRole('tab', { name: 'Map', exact: true }).click();
  await expect.poll(() => page.evaluate(() => Boolean(window.rasterViewer.activeNavMap?.map.getLayer('iiif-raster')))).toBe(true);
  await page.evaluate(() => {
    const map = window.rasterViewer.activeNavMap.map;
    map.stop();
    map.jumpTo({ center: [-0.125, 51.515], zoom: 11 });
  });
  const canvas = viewer.locator('.maplibregl-canvas');
  const before = await canvas.screenshot();
  await viewer.getByLabel('Show raster overlay').check();
  await expect.poll(() => page.evaluate(() => window.rasterViewer.activeNavMap.map.isSourceLoaded('iiif-raster'))).toBe(true);
  await expect.poll(async () => before.equals(await canvas.screenshot())).toBe(false);
  await expect(viewer.locator('[data-map-error]')).toBeEmpty();
  await viewer.getByRole('button', { name: 'Fullscreen map' }).click();
  const opacity = viewer.getByRole('slider', { name: 'Overlay opacity' });
  await opacity.fill('0');
  expect(await page.evaluate(() => window.rasterViewer.activeNavMap.map.getPaintProperty('iiif-raster', 'raster-opacity'))).toBe(0);
  const transparent = await canvas.screenshot();
  await opacity.fill('1');
  expect(await page.evaluate(() => window.rasterViewer.activeNavMap.map.getPaintProperty('iiif-raster', 'raster-opacity'))).toBe(1);
  await expect.poll(async () => transparent.equals(await canvas.screenshot())).toBe(false);
  await opacity.focus();
  await opacity.press('ArrowLeft');
  await expect.poll(() => page.evaluate(() => window.rasterViewer.activeNavMap.map.getPaintProperty('iiif-raster', 'raster-opacity'))).toBeLessThan(1);
  await page.evaluate(() => window.rasterViewer.renderSidebar());
  await expect(viewer.getByRole('button', { name: 'Exit fullscreen map' })).toHaveAttribute('aria-pressed', 'true');
  await expect(viewer.getByLabel('Show raster overlay')).toBeChecked();
});

test('published example includes the raster and fullscreen controls', async ({ page }) => {
  test.skip(!process.env.RUN_BUILD_E2E, 'Run npm run build:docs, then set RUN_BUILD_E2E=1.');
  await page.route('https://tiles.openfreemap.org/styles/liberty', (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }));
  await page.goto('/docs/examples.html?example=example-map-raster');
  const viewer = page.locator('#example-map-raster');
  await viewer.getByRole('tab', { name: 'Map', exact: true }).click();
  await viewer.getByLabel('Show raster overlay').check();
  await expect(viewer.locator('[data-map-error]')).toBeEmpty();
  await viewer.getByRole('button', { name: 'Fullscreen map' }).click();
  await expect(viewer.getByRole('button', { name: 'Exit fullscreen map' })).toBeVisible();
  const opacity = viewer.getByRole('slider', { name: 'Overlay opacity' });
  await opacity.fill('0.4');
  await expect(opacity).toHaveAttribute('aria-valuetext', '40%');
});

test('London manifest and raster use the verified Web Mercator image extent', async ({ page }) => {
  const imagery = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export';
  const requests = [];
  await page.route('https://tiles.openfreemap.org/styles/liberty', (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }));
  await page.route(`${imagery}?*`, (route) => {
    requests.push(route.request().url());
    return route.fulfill({ path: 'public/examples/images/overlay-example.png', contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } });
  });
  const response = await page.request.get('/examples/georeferenced-london-manifest.json');
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  const image = new URL(manifest.items[0].items[0].items[0].body.id);
  expect(image.origin + image.pathname).toBe(imagery);
  expect(image.searchParams.get('bbox')).toBe('-20000,6707000,-6000,6717500');
  expect(image.searchParams.get('bboxSR')).toBe('3857');
  expect(image.searchParams.get('imageSR')).toBe('3857');
  expect(image.searchParams.get('size')).toBe('2048,1536');
  expect([manifest.items[0].width, manifest.items[0].height]).toEqual([2048, 1536]);
  expect([manifest.items[0].items[0].items[0].body.width, manifest.items[0].items[0].items[0].body.height]).toEqual([2048, 1536]);
  const corners = manifest.items[0].annotations[0].items[0].body.geometry.coordinates[0];
  const project = ([lon, lat]) => [6378137 * lon * Math.PI / 180,
    6378137 * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360))];
  const expected = [[-20000, 6717500], [-6000, 6717500], [-6000, 6707000], [-20000, 6707000]];
  expected.forEach((point, i) => point.forEach((value, j) => expect(project(corners[i])[j]).toBeCloseTo(value, 3)));
  await page.goto('/examples.html?example=example-georeferenced-london');
  const viewer = page.locator('#example-georeferenced-london');
  await viewer.getByRole('tab', { name: 'Map (1)' }).click();
  const overlay = viewer.getByLabel('Show raster overlay');
  await expect(overlay).toBeVisible();
  await overlay.check();
  await expect.poll(() => requests.length).toBeGreaterThanOrEqual(2);
  expect(requests.every((url) => new URL(url).searchParams.get('size') === '2048,1536')).toBe(true);
  await expect(viewer.locator('.iiif-map-raster-attribution')).toContainText('Esri');
  await expect(viewer.locator('.iiif-map-raster-attribution')).toBeVisible();
  await expect(viewer.locator('[data-map-error]')).toBeEmpty();
});

test('published London example serves its manifest and raster controls', async ({ page }) => {
  test.skip(!process.env.RUN_BUILD_E2E, 'Run npm run build:docs, then set RUN_BUILD_E2E=1.');
  await page.route('https://tiles.openfreemap.org/styles/liberty', (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }));
  await page.route('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?*', (route) =>
    route.fulfill({ path: 'public/examples/images/overlay-example.png', contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }));
  await page.goto('/docs/examples.html?example=example-georeferenced-london');
  const viewer = page.locator('#example-georeferenced-london');
  await viewer.getByRole('tab', { name: 'Map (1)' }).click();
  await viewer.getByLabel('Show raster overlay').check();
  await expect(viewer.locator('.iiif-map-raster-attribution')).toContainText('Esri');
  await expect(viewer.locator('[data-map-error]')).toBeEmpty();
});
