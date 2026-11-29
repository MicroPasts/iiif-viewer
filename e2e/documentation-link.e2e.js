import { expect, test } from '@playwright/test';

for (const path of ['/', '/docs/']) {
  test(`opens documentation from ${path}`, async ({ page }) => {
    await page.route('https://iiif.vam.ac.uk/collections/O24955/manifest.json', (route) => route.abort());
    await page.goto(path);
    await page.getByRole('link', { name: 'Documentation', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}documentation\\.html$`));
    await expect(page).toHaveTitle(/Documentation/);
  });
}
