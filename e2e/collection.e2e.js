import { expect, test } from '@playwright/test';

test('browses nested collections and opens a volume', async ({ page }) => {
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
  const root = { type: 'Collection', id: 'https://example.test/series/', label: { en: ['Series'] }, items: [
    { type: 'Collection', id: 'volumes', label: { en: ['Volumes'] } },
    { type: 'Manifest', id: 'other', label: { en: ['Other book'] } },
  ] };
  const nested = { type: 'Collection', id: 'https://example.test/series/volumes', label: { en: ['Volumes'] }, items: [
    { type: 'Manifest', id: 'book', label: { en: ['Volume one'] } },
  ] };
  const manifest = { type: 'Manifest', id: 'https://example.test/series/book', label: { en: ['Volume one'] },
    items: [{ type: 'Canvas', id: 'https://example.test/canvas', label: { en: ['Page one'] },
      items: [{ items: [{ motivation: 'painting', body: { type: 'Image', id: image } }] }] }] };
  await page.route('https://example.test/series/**', (route) => {
    const url = route.request().url();
    return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' },
      json: url.endsWith('/volumes') ? nested : url.endsWith('/book') ? manifest : root });
  });

  await page.goto('/e2e/fixture.html');
  await page.evaluate(() => window.viewer.loadManifest('https://example.test/series/'));
  const browser = page.locator('[data-el="collection-browser"]');
  await expect(browser).toBeVisible();
  await expect(browser.getByRole('navigation', { name: 'Collection breadcrumbs' })).toContainText('Series');
  await browser.getByRole('button', { name: /Volumes/ }).focus();
  await page.keyboard.press('Enter');
  await expect(browser.getByRole('button', { name: /Volume one/ })).toBeVisible();
  await browser.getByRole('button', { name: 'Series' }).click();
  await expect(browser.getByRole('button', { name: /Other book/ })).toBeVisible();
  await browser.getByRole('button', { name: /Volumes/ }).click();
  await browser.getByRole('button', { name: /Volume one/ }).click();
  await expect(browser).toBeHidden();
  await expect(page.locator('[data-el="manifest-title"]')).toHaveText('Volume one');
  await expect.poll(() => page.evaluate(() => window.viewer.state.manifest?.canvases[0].label)).toBe('Page one');
  await page.getByRole('button', { name: 'Collections', exact: true }).click();
  await expect(browser.getByRole('button', { name: /Volume one/ })).toBeVisible();
});

test('collection browser remains usable on mobile with a closed sidebar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/e2e/fixture.html');
  await page.evaluate(async () => {
    window.viewer.sidebar.setOpen(false);
    await window.viewer.setManifest({ '@type': 'sc:Collection', label: 'Mobile series',
      collections: [{ '@type': 'sc:Collection', label: 'Volume group', manifests: [
        { '@type': 'sc:Manifest', label: 'Embedded book', sequences: [{ canvases: [
          { '@id': 'https://example.test/page', label: 'Page' },
        ] }] },
      ] }] });
  });
  const browser = page.locator('[data-el="collection-browser"]');
  await expect(browser).toBeVisible();
  await expect(page.locator('[data-el="sidebar"]')).toBeHidden();
  await browser.getByRole('button', { name: /Volume group/ }).click();
  await browser.getByRole('button', { name: /Embedded book/ }).click();
  await expect(page.locator('[data-el="manifest-title"]')).toHaveText('Embedded book');
  await page.getByRole('button', { name: 'Collections', exact: true }).click();
  await browser.getByRole('button', { name: 'Mobile series' }).focus();
  await page.keyboard.press('Escape');
  await expect(browser).toBeHidden();
  await expect(page.getByRole('button', { name: 'Collections', exact: true })).toBeFocused();
});
