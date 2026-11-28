import { expect, test } from '@playwright/test';

test('opens the collection demo, navigates a nested collection and selects a manifest', async ({ page }) => {
  await page.route('https://iiif.vam.ac.uk/collections/O24955/manifest.json', (route) => route.abort());
  await page.route('https://media.britishmuseum.org/**', (route) => route.abort());
  await page.goto('/');
  const viewer = page.locator('#example-collection');
  await expect(viewer.locator('[data-el="viewer-root"]')).toHaveCount(0);
  await page.getByText('Browse a collection', { exact: true }).click();
  const browser = viewer.locator('[data-el="collection-browser"]');
  await expect(browser).toBeVisible();
  await expect(browser).toContainText('Viewer sample collection');
  await browser.getByRole('button', { name: /Sample volumes/ }).click();
  await expect(browser).toContainText('Choose a manifest to display it');
  await browser.getByRole('button', { name: /Caryatid/ }).click();
  await expect(browser).toBeHidden();
  await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('Caryatid (1816,0610.128)');
  await viewer.getByRole('button', { name: 'Collections', exact: true }).click();
  await browser.getByRole('button', { name: 'Viewer sample collection' }).click();
  await expect(browser.getByRole('button', { name: /Audio and video demo/ })).toBeVisible();
});
