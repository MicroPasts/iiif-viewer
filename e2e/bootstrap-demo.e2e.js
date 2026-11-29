import { expect, test } from '@playwright/test';

test('loads v2 and v3 manifests and applies Bootstrap themes inside the viewer', async ({ page }) => {
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
  await page.route('https://esm.sh/@micropasts/iiif-viewer@1.0.13', (route) => route.fulfill({
    contentType: 'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' },
    body: "export { IIIFViewer } from 'http://127.0.0.1:46781/src/index.js';",
  }));
  await page.route('https://iiif.wellcomecollection.org/presentation/b18035723', (route) => route.fulfill({
    headers: { 'Access-Control-Allow-Origin': '*' }, json: {
      '@type': 'sc:Manifest', '@id': 'https://example.test/v2', label: 'V2 book',
      sequences: [{ canvases: [{ '@id': 'https://example.test/page', label: 'Page',
        images: [{ resource: { '@id': image, '@type': 'dctypes:Image' } }] }] }],
    },
  }));
  await page.route('https://example.test/v3', (route) => route.fulfill({
    headers: { 'Access-Control-Allow-Origin': '*' }, json: {
      type: 'Manifest', id: 'https://example.test/v3', label: { en: ['V3 book <img src=x>'] },
      items: [{ type: 'Canvas', id: 'https://example.test/canvas',
        items: [{ items: [{ motivation: 'painting', body: { type: 'Image', id: image } }] }] }],
    },
  }));
  await page.route('https://example.test/invalid', (route) => route.fulfill({
    headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: '{',
  }));
  await page.goto('/examples/bootstrap.html');
  const viewer = page.locator('#iiif-viewer-root');
  await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('V2 book');
  await expect(page.locator('#resourceLabel')).toHaveText('V2 book');
  await expect(page.locator('#canvasCount')).toHaveText('1');
  const toolbar = viewer.locator('[data-el="toolbar"]');
  const sidebar = viewer.locator('[data-el="sidebar"]');
  const selectedTab = viewer.getByRole('tab', { name: 'Metadata' });
  const viewerTheme = viewer.getByRole('button', { name: 'Dark mode' });
  await page.getByRole('button', { name: 'BS Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-bs-theme', 'dark');
  await expect(toolbar).toHaveCSS('background-color', 'rgb(33, 37, 41)');
  await expect(sidebar).toHaveCSS('background-color', 'rgb(22, 25, 29)');
  await expect(selectedTab).toHaveCSS('color', 'rgb(61, 139, 253)');
  await expect(viewer.locator('.iiif-theme')).toHaveClass(/dark/);
  await expect(viewerTheme).toHaveAttribute('aria-pressed', 'true');
  await viewerTheme.click();
  await expect(page.locator('html')).toHaveAttribute('data-bs-theme', 'light');
  await expect(page.getByRole('button', { name: 'BS Light' })).toHaveAttribute('aria-pressed', 'true');
  await expect(toolbar).toHaveCSS('background-color', 'rgb(248, 249, 250)');
  await page.getByRole('button', { name: 'BS Indigo' }).click();
  await expect(toolbar).toHaveCSS('background-color', 'rgb(238, 241, 255)');
  await expect(selectedTab).toHaveCSS('color', 'rgb(79, 70, 229)');
  await expect(viewer.locator('.iiif-theme')).not.toHaveClass(/dark/);
  await viewerTheme.click();
  await expect(page.getByRole('button', { name: 'BS Dark' })).toHaveAttribute('aria-pressed', 'true');
  await expect(toolbar).toHaveCSS('background-color', 'rgb(33, 37, 41)');
  await viewerTheme.click();
  await expect(page.getByRole('button', { name: 'BS Indigo' })).toHaveAttribute('aria-pressed', 'true');
  await expect(toolbar).toHaveCSS('background-color', 'rgb(238, 241, 255)');
  await page.getByRole('button', { name: 'Archival Warm' }).click();
  await expect(toolbar).toHaveCSS('background-color', 'rgb(244, 237, 224)');
  await expect(selectedTab).toHaveCSS('color', 'rgb(124, 77, 33)');
  await page.locator('#manifestUrlInput').fill('https://example.test/v3');
  await page.getByRole('button', { name: 'Load Manifest' }).click();
  await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('V3 book <img src=x>');
  await expect(page.locator('#resourceLabel')).toHaveText('V3 book <img src=x>');
  await expect(page.locator('#resourceLabel img')).toHaveCount(0);
  await page.locator('#manifestUrlInput').fill('https://example.test/invalid');
  await page.getByRole('button', { name: 'Load Manifest' }).click();
  await expect(page.locator('#viewerStatusBadge')).toHaveText('Error');
  await expect(page.locator('#networkAlertMessage')).not.toBeEmpty();
  await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('V3 book <img src=x>');
  await page.getByRole('button', { name: 'BS Light' }).click();
  await expect(toolbar).toHaveCSS('background-color', 'rgb(248, 249, 250)');
  await expect(selectedTab).toHaveCSS('color', 'rgb(13, 110, 253)');
  await page.locator('#manifestUrlInput').fill('https://example.test/v3');
  await page.getByRole('button', { name: 'Load Manifest' }).click();
  await expect(page.locator('#viewerStatusBadge')).toHaveText('Loaded');
});

test('preserves a preset selected before the viewer module finishes loading', async ({ page }) => {
  let releaseModule;
  const moduleReady = new Promise((resolve) => { releaseModule = resolve; });
  await page.route('https://esm.sh/@micropasts/iiif-viewer@1.0.13', async (route) => {
    await moduleReady;
    await route.fulfill({ contentType: 'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' },
      body: "export { IIIFViewer } from 'http://127.0.0.1:46781/src/index.js';" });
  });
  await page.route('https://iiif.wellcomecollection.org/presentation/b18035723', (route) =>
    route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' },
      json: { type: 'Manifest', items: [{ type: 'Canvas', id: 'https://example.test/canvas' }] } }));
  await page.goto('/examples/bootstrap.html', { waitUntil: 'commit' });
  await page.getByRole('button', { name: 'BS Dark' }).click();
  releaseModule();
  const viewer = page.locator('#iiif-viewer-root');
  await expect(viewer.locator('.iiif-theme')).toHaveClass(/dark/);
  await expect(viewer.getByRole('button', { name: 'Dark mode' })).toHaveAttribute('aria-pressed', 'true');
  await expect(viewer.locator('[data-el="toolbar"]')).toHaveCSS('background-color', 'rgb(33, 37, 41)');
});

for (const index of ['/', '/docs/index.html']) {
  test(`links the Bootstrap example from ${index}`, async ({ page }) => {
    await page.route('https://iiif.vam.ac.uk/collections/O24955/manifest.json', (route) => route.abort());
    await page.route('https://esm.sh/@micropasts/iiif-viewer@1.0.13', (route) => route.abort());
    await page.goto(index);
    await page.getByRole('link', { name: 'Bootstrap demo' }).click();
    await expect(page).toHaveURL(/\/examples\/bootstrap\.html$/);
    await expect(page.getByRole('group', { name: 'Viewer Bootstrap theme' })).toBeVisible();
  });
}

test('reports a viewer module loading failure without pretending to load a manifest', async ({ page }) => {
  await page.route('https://esm.sh/@micropasts/iiif-viewer@1.0.13', (route) => route.abort());
  await page.goto('/examples/bootstrap.html');
  await expect(page.locator('#viewerStatusBadge')).toHaveText('Error');
  await expect(page.locator('#networkAlertTitle')).toHaveText('Unable to initialize the viewer');
  await expect(page.locator('#networkAlertMessage')).not.toBeEmpty();
  await expect(page.locator('#loadManifestBtn')).toBeDisabled();
  await expect(page.locator('#iiif-viewer-root [data-el="viewer-root"]')).toHaveCount(0);
});
