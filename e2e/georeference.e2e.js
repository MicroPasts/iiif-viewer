import { expect, test } from '@playwright/test';

const pixel = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
  'base64'
);

const annotation = {
  id: 'https://example.test/map', type: 'Annotation', motivation: 'georeferencing',
  target: {
    type: 'SpecificResource',
    source: { id: 'https://images.test/map', type: 'ImageService3', profile: 'level1', width: 100, height: 100 },
    selector: {
      type: 'SvgSelector',
      value: '<svg width="100" height="100"><polygon points="5,5 95,5 95,95 5,95" /></svg>',
    },
  },
  body: {
    type: 'FeatureCollection', transformation: { type: 'thinPlateSpline' },
    features: [
      { type: 'Feature', properties: { resourceCoords: [0, 0] }, geometry: { type: 'Point', coordinates: [-0.2, 51.55] } },
      { type: 'Feature', properties: { resourceCoords: [100, 0] }, geometry: { type: 'Point', coordinates: [-0.1, 51.55] } },
      { type: 'Feature', properties: { resourceCoords: [0, 100] }, geometry: { type: 'Point', coordinates: [-0.2, 51.45] } },
    ],
  },
};
const manifest = {
  id: 'https://example.test/georeference',
  type: 'AnnotationPage',
  items: [annotation],
};

test.beforeEach(async ({ page }) => {
  await page.route('https://tiles.openfreemap.org/styles/liberty', (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }));
  await page.route('https://tiles.openfreemap.org/styles/positron', (route) =>
    route.fulfill({ json: { version: 8, sources: {}, layers: [] } }));
  await page.route('https://example.test/georeference.json', (route) =>
    route.fulfill({ json: manifest }));
  await page.route('https://images.test/map/info.json', (route) => route.fulfill({
    json: {
      '@context': 'http://iiif.io/api/image/3/context.json',
      id: 'https://images.test/map', type: 'ImageService3', protocol: 'http://iiif.io/api/image',
      profile: 'level1', width: 100, height: 100,
      tiles: [{ width: 100, height: 100, scaleFactors: [1] }],
    },
  }));
  await page.route('https://images.test/map/**/*', (route) =>
    route.fulfill({ body: pixel, contentType: 'image/png' }));
});

test('warps a georeference annotation with the Allmaps layer', async ({ page }) => {
  const workerSourceMapRequests = [];
  const workerSourceMapErrors = [];
  const warpedTileRequests = [];
  page.on('request', (request) => {
    if (request.url().includes('https://images.test/map/')) warpedTileRequests.push(request.url());
  });
  page.on('console', (message) => {
    const text = message.text();
    if (/fetch-and-get-image-data.*\.js\.map|apply-sprites-image-data.*\.js\.map/.test(text)) {
      workerSourceMapErrors.push(text);
    }
  });
  page.on('request', (request) => {
    if (/fetch-and-get-image-data|apply-sprites-image-data/.test(request.url()) &&
        request.url().endsWith('.js.map')) workerSourceMapRequests.push(request.url());
  });
  await page.goto('/e2e/fixture.html');
  await page.evaluate(() => window.viewer.loadManifest('https://example.test/georeference.json'));
  const viewer = page.locator('#viewer');
  await viewer.getByRole('button', { name: 'Map', exact: true }).click();
  await expect(viewer.locator('[data-el="georeference-map-stage"]')).toBeVisible();
  await expect(viewer.locator('[data-el="osd-container"]')).toBeHidden();
  const overlay = viewer.getByRole('checkbox', { name: 'Show georeferenced overlay' });
  await expect(overlay).toBeVisible();
  await expect(overlay).toBeChecked();
  await expect(viewer.getByLabel('Overlay opacity')).toBeVisible();
  await overlay.check();
  await expect(viewer.locator('[data-map-error]')).toBeEmpty();
  await expect.poll(async () => page.evaluate(() => performance.getEntriesByType('resource')
    .some((entry) => entry.name.includes('https://images.test/map')))).toBe(true);
  expect(workerSourceMapRequests).toEqual([]);
  await viewer.getByRole('button', { name: 'Image', exact: true }).click();
  await viewer.locator('[data-el="manifest-title"]').click();
  await page.waitForTimeout(250);
  expect(workerSourceMapErrors).toEqual([]);
  await expect(viewer.locator('[data-el="georeference-map-stage"]')).toBeHidden();
  await expect(viewer.locator('[data-el="osd-container"]')).toBeVisible();
});

test('loads the warped map chunk from the production library build', async ({ page }) => {
  test.skip(!process.env.RUN_BUILD_E2E, 'Run npm run build first and set RUN_BUILD_E2E=1.');
  await page.goto('/e2e/fixture.html');
  await page.evaluate(async (data) => {
    window.viewer.destroy();
    document.querySelector('#viewer').replaceChildren();
    const { IIIFViewer } = await import('/dist/iiif-viewer.js');
    window.viewer = new IIIFViewer('#viewer', {
      manifest: data,
      showSidebar: true,
      baseMaps: [
        { label: 'Liberty', style: 'https://tiles.openfreemap.org/styles/liberty' },
        { label: 'Positron', style: 'https://tiles.openfreemap.org/styles/positron' },
      ],
    });
  }, manifest);
  const viewer = page.locator('#viewer');
  await viewer.getByRole('button', { name: 'Map', exact: true }).click();
  await viewer.getByLabel('Choose basemap').selectOption({ label: 'Positron' });
  await viewer.getByRole('checkbox', { name: 'Show georeferenced overlay' }).check();
  await expect(viewer.locator('[data-map-error]')).toBeEmpty();
  await expect.poll(async () => page.evaluate(() => {
    const shadow = document.querySelector('#viewer').shadowRoot;
    const host = shadow.querySelector('[data-el=\"georeference-map-stage\"] [data-el=\"maplibre-host\"]');
    return Number(host?.dataset.gcpRenderedCount || 0);
  })).toBeGreaterThan(0);
  await viewer.getByLabel('Choose basemap').selectOption({ label: 'Liberty' });
  await expect(viewer.locator('[data-map-error]')).toBeEmpty();
  await expect.poll(async () => viewer.locator('[data-map-error]').textContent()).toBe('');
  const opacity = viewer.getByLabel('Overlay opacity');
  await opacity.fill('0.35');
  await expect(viewer.locator('[data-map-error]')).toBeEmpty();
  await expect(opacity).toHaveValue('0.35');
  await expect.poll(async () => page.evaluate(() => performance.getEntriesByType('resource')
    .some((entry) => entry.name.includes('/@allmaps_maplibre.js')))).toBe(true);
  expect(await page.evaluate(() => performance.getEntriesByType('resource')
    .some((entry) => entry.name.includes('/dist/dist-')))).toBe(false);
});

test('switches examples without repeating the selected description', async ({ page }) => {
  await page.goto('/examples.html');
  const intro = page.locator('#examples-intro');
  const firstDescription = page.locator('#example-collection p').first();
  await expect(intro).not.toHaveText(await firstDescription.textContent());
  await page.locator('[data-example-id="example-georeference-annotation"]').click();
  const preview = page.locator('#examples-gallery details[open]');
  await expect(page.locator('#examples-heading')).toHaveText('IIIF Georeference Annotation and warped map');
  await expect(preview.getByText('This standalone Georeference Annotation URL', { exact: false })).toHaveCount(1);
  await expect(intro).toHaveText('Choose an example from the left to switch the live preview. The code is available below each example.');
});

test('uses a closed example drawer above the fold on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/examples.html?example=example-georeference-annotation');
  const preview = page.locator('#examples-gallery > div > section');
  const navigation = page.locator('#examples-mobile-navigation');
  const previewBox = await preview.boundingBox();
  expect(previewBox.y).toBeLessThan(200);
  await expect(navigation).toHaveCSS('transform', /matrix\(1, 0, 0, 1, -/);
  await page.getByRole('button', { name: 'Browse examples' }).click();
  await expect(navigation).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
  await navigation.locator('[data-example-id="example-map-raster"]').click();
  await expect(page.locator('#examples-heading')).toHaveText('Raster overlay and fullscreen map');
  await expect(page.getByRole('button', { name: 'Browse examples' })).toHaveAttribute('aria-expanded', 'false');
});

test('configures image filter controls in the examples gallery', async ({ page }) => {
  await page.goto('/examples.html?example=example-image-filters');
  const viewer = page.locator('#example-image-filters');
  await viewer.getByRole('button', { name: 'Filters' }).click();
  await expect(viewer.locator('[data-filter]')).toHaveCount(9);
  await page.locator('[data-filter-control="gamma"]').uncheck();
  await expect(viewer.locator('[data-filter="gamma"]')).toHaveCount(0);
  await page.locator('[data-filter-enabled]').uncheck();
  await expect(viewer.getByRole('button', { name: 'Filters' })).toHaveCount(0);
  await expect(page.locator('#example-image-filters').locator('xpath=ancestor::details').locator('pre code'))
    .toContainText('imageFilters: false');
});
