import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  const manifest = {
    type: 'Manifest', id: 'https://example.test/manifest', label: { en: ['Demo'] },
    items: [{ type: 'Canvas', id: 'canvas', items: [{ items: [
      { motivation: 'painting', body: { type: 'Image', id: 'image.jpg' } },
    ] }] }],
  };
  await page.route('https://iiif.vam.ac.uk/collections/O24955/manifest.json', (route) => route.fulfill({ json: manifest }));
  await page.route('**/examples/caryatid-manifest.json', (route) => route.fulfill({ json: manifest }));
});

for (const width of [1280, 375]) {
  test(`navigates the gallery and a focused example at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await expect(page.getByRole('group', { name: 'Sample manifests' }).getByRole('button', { name: /V&A/ }))
      .toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Dark mode' }).first().click();
    await page.getByRole('link', { name: 'Browse the examples gallery' }).click();
    for (const title of ['Explore content', 'Inspect and compare', 'Configure the viewer', 'Integrate']) {
      await expect(page.getByRole('heading', { name: title })).toBeVisible();
    }
    await expect(page.locator('[data-el="viewer-root"]')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    await page.getByRole('link', { name: /Measure an image/ }).click();
    await expect(page).toHaveURL(/example=example-measurement/);
    const viewer = page.locator('#example-measurement');
    await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('Demo');
    await expect(page.locator('[data-el="viewer-root"]')).toHaveCount(1);
    await expect(viewer.locator('[data-action="toggle-theme"]')).toHaveAttribute('aria-pressed', 'false');
    await page.getByText('Show example code').click();
    await expect(page.getByRole('button', { name: 'Copy code' })).toBeVisible();
    const summary = page.locator('#example-measurement').locator('..').locator('..').locator(':scope > summary');
    await summary.click();
    await expect(viewer.locator('[data-el="viewer-root"]')).toHaveCount(0);
    await summary.click();
    await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('Demo');
    await page.getByRole('link', { name: 'All examples' }).click();
    await expect(page.getByRole('heading', { name: 'Examples gallery' })).toBeVisible();
  });
}

test('configuration playground combines options and updates its code', async ({ page }) => {
  await page.goto('/examples.html?example=example-configuration');
  const viewer = page.locator('#example-configuration');
  await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('Demo');
  await page.getByLabel('Show URL bar').uncheck();
  await expect(viewer.locator('[data-el="url-input"]')).toHaveCount(0);
  await page.getByLabel('Allow manifest drops').uncheck();
  await page.getByLabel('Start with Info open').uncheck();
  await expect(viewer.locator('[data-el="sidebar"]')).toBeHidden();
  await page.getByText('Show example code').click();
  await expect(viewer.locator('..').locator('pre')).toContainText('allowManifestDrop: false');
  await expect(page.locator('[data-el="viewer-root"]')).toHaveCount(1);
});

test('supports old example anchors and reports unknown examples', async ({ page }) => {
  await page.goto('/#example-inspector');
  await expect(page).toHaveURL(/examples\.html\?example=example-inspector/);
  await expect(page.locator('#example-inspector [data-el="viewer-root"]')).toBeVisible();
  await page.goto('/examples.html?example=missing');
  await expect(page.getByRole('alert')).toContainText('not found');
  await expect(page.getByRole('heading', { name: 'Examples gallery' })).toBeVisible();
});

test('tracks the active sample and clears it for a custom manifest', async ({ page }) => {
  const manifest = { type: 'Manifest', label: { en: ['Other'] }, items: [
    { type: 'Canvas', id: 'one', items: [{ items: [{ motivation: 'painting', body: { type: 'Image', id: 'image.jpg' } }] }] },
  ] };
  await page.route('https://media.getty.edu/**', (route) => route.fulfill({ json: manifest }));
  await page.route('https://example.test/other', (route) => route.fulfill({ json: manifest }));
  await page.goto('/');
  const sample = page.getByRole('button', { name: 'Getty Drawing (v3)' });
  await sample.click();
  await expect(sample).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#iiif-viewer [data-el="url-input"]').fill('https://example.test/other');
  await page.locator('#iiif-viewer').getByRole('button', { name: 'Load', exact: true }).click();
  await expect(sample).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('[data-preset][aria-pressed="true"]')).toHaveCount(0);
});

test('copies the focused example code', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/examples.html?example=example-measurement');
  await page.getByText('Show example code').click();
  await page.getByRole('button', { name: 'Copy code' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Copied.' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('measurement: true');
});
