import { expect, test } from '@playwright/test';

const image = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000"><rect width="1000" height="1000" fill="white"/></svg>')}`;
const manifest = {
  id: 'https://example.test/manifest.json', type: 'Manifest', label: { en: ['Geographic test'] },
  items: [{
    id: 'https://example.test/canvas', type: 'Canvas', width: 2000, height: 500,
    items: [{ items: [{ motivation: 'painting', body: { type: 'Image', id: image, width: 1000, height: 1000 } }] }],
    annotations: [{ id: 'https://example.test/annotations.json' }],
  }],
};
const pageData = { items: [{
  id: 'geo', target: 'https://example.test/canvas#xywh=200,300,100,100',
  body: { type: 'Feature', properties: { label: { en: ['Test region'] } },
    geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1]]] } },
}] };

for (const width of [1280, 375]) {
  test(`loads and focuses an external geographic annotation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.route('https://tiles.openfreemap.org/styles/liberty', (route) =>
      route.fulfill({ json: { version: 8, sources: {}, layers: [] } }));
    await page.route('https://example.test/annotations.json', (route) => route.fulfill({ json: pageData }));
    await page.goto('/examples.html');
    await page.evaluate(async (data) => {
      const { IIIFViewer } = await import('/src/index.js');
      const host = document.createElement('div');
      host.id = 'geo-test';
      document.body.append(host);
      window.geoTestViewer = new IIIFViewer(host, { showSidebar: true });
      await window.geoTestViewer.setManifest(data);
    }, manifest);
    const viewer = page.locator('#geo-test');
    await expect(viewer).toBeAttached();
    await expect.poll(() => page.evaluate(() =>
      Boolean(window.geoTestViewer?.osdController?.osd))).toBe(true);
    await expect.poll(() => page.evaluate(() => window.geoTestViewer.osdController.osd.world.getItemCount())).toBe(1);
    await page.evaluate(() => window.geoTestViewer.collectionBrowser?.setOpen(false));
    await viewer.getByRole('tab', { name: 'Map (1)' }).click();
    await expect(viewer.locator('.maplibregl-canvas')).toBeVisible();
    await expect.poll(() => page.evaluate(() =>
      window.geoTestViewer.osdController.geographicRegion?.xywh?.join(','))).toBe('200,300,100,100');
    await expect(viewer.locator('[data-geographic-region=\"true\"]')).toBeVisible();
    await viewer.getByRole('button', { name: /Test region/ }).click();
    await expect.poll(async () => page.evaluate(() => {
      if (!window.geoTestViewer?.osdController?.osd) return -1;
      const osd = window.geoTestViewer.osdController.osd;
      const center = osd.world.getItemAt(0).viewportToImageCoordinates(osd.viewport.getCenter(true));
      return Math.round(center.x);
    })).toBe(125);
    await expect.poll(async () => page.evaluate(() => {
      const osd = window.geoTestViewer.osdController.osd;
      const center = osd.world.getItemAt(0).viewportToImageCoordinates(osd.viewport.getCenter(true));
      return Math.round(center.y);
    })).toBe(700);
    await expect(viewer.locator('[data-geographic-region="true"]')).toBeVisible();
    await expect(viewer.locator('[data-geographic-region="true"]')).toHaveCSS('border-top-color', 'rgb(34, 197, 94)');
    await expect(viewer.getByRole('tab', { name: /^Notes/ })).toContainText('(1)');
    await page.screenshot({ path: 'test-results/0139-map-and-image-region.png', fullPage: true });
    await expect(viewer.getByRole('tab', { name: 'Notes' })).toBeVisible();
    await viewer.getByRole('tab', { name: /^Notes/ }).click();
    await expect(viewer.getByText('Test region')).toBeVisible();
    await expect(viewer.getByRole('button', { name: 'Show map region on image' })).toBeVisible();
  });
}

test('selects a polygon directly on the MapLibre map', async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/styles/liberty', (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }));
  await page.route('https://example.test/annotations.json', (route) => route.fulfill({ json: pageData }));
  await page.goto('/examples.html');
  await page.evaluate(async (data) => {
    const { IIIFViewer } = await import('/src/index.js');
    const host = document.createElement('div');
    host.id = 'geo-test';
    document.body.append(host);
    window.geoSelected = null;
    window.geoTestViewer = new IIIFViewer(host, { showSidebar: true, onSelectLocation: (feature) => { window.geoSelected = feature; } });
    await window.geoTestViewer.setManifest(data);
  }, manifest);
  const viewer = page.locator('#geo-test');
  await viewer.getByRole('tab', { name: 'Map (1)' }).click();
  await expect.poll(() => page.evaluate(() => Boolean(window.geoTestViewer.activeNavMap?.map.getLayer('navplace-polygons')))).toBe(true);
  await expect.poll(() => page.evaluate(() => window.geoTestViewer.activeNavMap.map.queryRenderedFeatures({ layers: ['navplace-polygons'] }).length)).toBeGreaterThan(0);
  const point = await page.evaluate(() => {
    const map = window.geoTestViewer.activeNavMap.map;
    const p = map.project([0.5, 0.5]);
    return { x: p.x, y: p.y };
  });
  await viewer.locator('.maplibregl-canvas').click({ position: point });
  await expect.poll(() => page.evaluate(() => window.geoSelected?.properties?._annotationId)).toBe('geo');
  expect(await page.evaluate(() => window.geoSelected.properties._focusRegion)).toEqual([200, 300, 100, 100]);
});

test('geographic cookbook example is reachable from the gallery', async ({ page }) => {
  const base = 'https://iiif.io/api/cookbook/recipe/0139-geolocate-canvas-fragment/';
  const canvas = `${base}canvas.json`;
  const cookbook = {
    id: `${base}manifest.json`, type: 'Manifest', label: { en: ['Recipe Manifest for #139'] },
    items: [{ id: canvas, type: 'Canvas', width: 5212, height: 7072,
      items: [{ items: [{ motivation: 'painting', target: canvas, body: { type: 'Image', id: image, width: 5212, height: 7072 } }] }],
      annotations: [{ id: `${base}supplementingPage.json`, items: [{ id: `${base}geoAnno.json`,
        target: `${canvas}#xywh=920,3600,1510,3000`,
        body: { type: 'Feature', properties: { label: { en: ['Targeted Map from Chesapeake and Ohio Canal Pamphlet'] } },
          geometry: { type: 'Polygon', coordinates: [[[-77.019853, 38.913101], [-77.110013, 38.843254], [-77.284698, 38.997574], [-77.188911, 39.062648]]] } } }] }] }],
  };
  await page.route('https://iiif.io/api/cookbook/recipe/0139-geolocate-canvas-fragment/manifest.json',
    (route) => route.fulfill({ json: cookbook }));
  await page.goto('/examples.html');
  await page.getByRole('button', { name: 'Geographic annotation on a map' }).click();
  await expect(page.locator('#example-geographic-annotation').getByRole('tab', { name: 'Map (1)' })).toBeVisible();
  await page.screenshot({ path: 'test-results/0139-gallery-map-and-image.png', fullPage: true });
});
