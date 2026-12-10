import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://iiif.vam.ac.uk/collections/O24955/manifest.json', (route) =>
    route.fulfill({ json: { type: 'Manifest', items: [{ type: 'Canvas', id: 'one',
      items: [{ items: [{ motivation: 'painting', body: { type: 'Image', id: 'image.jpg' } }] }] }] } }));
  await page.route('**/examples/caryatid-manifest.json', (route) =>
    route.fulfill({ json: { type: 'Manifest', label: { en: ['Demo'] }, items: [] } }));
  await page.route('https://iiif.library.ucla.edu/**/manifest', (route) =>
    route.fulfill({ json: { type: 'Manifest', label: { en: ['Book'] }, items: [] } }));
  await page.goto('/');
});

for (const viewport of [{ width: 1280, height: 720 }, { width: 375, height: 667 }]) {
  test(`landing page connects visitors to the demo and integration guide at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const brand = page.getByRole('link', { name: 'Visit MicroPasts' });
    await expect(brand).toBeVisible();
    expect(await brand.locator('img').evaluate((image) => image.complete && image.naturalWidth > 0)).toBe(true);

    await page.getByRole('link', { name: 'Try the viewer', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Try the IIIF Viewer' })).toBeInViewport();
    await expect(page.locator('#iiif-viewer [data-el="url-form"]')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);

    await page.locator('#demo-theme').click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    await page.getByRole('link', { name: 'Use it in your project' }).click();
    await expect(page).toHaveURL(/\/documentation\.html#quick-start$/);
    await expect(page.locator('#quick-start')).toBeInViewport();
  });

  test(`walks through the demo and supports dismissal at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const launch = page.getByRole('button', { name: 'Take a tour' });
    await expect(page.locator('.driver-popover')).toHaveCount(0);
    await launch.click();
    const popover = page.locator('.demo-tour-popover');
    const title = popover.locator('.driver-popover-title');
    await expect(title).toHaveText('Choose a manifest');
    await expect(popover).toBeVisible();
    await expect(popover).toHaveCSS('background-color', 'rgb(30, 41, 59)');
    await expect(popover.locator('.driver-popover-progress-text')).toHaveText('1 of 7');
    const steps = [
      ['Load your own manifest', '#iiif-viewer [data-el="url-form"]'],
      ['Explore the viewer', '#iiif-viewer [data-action="toggle-fullscreen"]'],
      ['Information and navigation', '#iiif-viewer [data-action="toggle-sidebar"][aria-expanded]'],
      ['Explore examples', '#configuration-examples'],
      ['Change the theme', '#demo-theme'],
      ['Explore the code', 'a[aria-label="View source on GitHub"]'],
    ];
    for (const [step, selector] of steps) {
      await popover.getByRole('button', { name: /Next/ }).click();
      await expect(title).toHaveText(step);
      await expect(page.locator(selector)).toHaveClass(/driver-active-element/);
      const bounds = await popover.boundingBox();
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
      expect(bounds.y).toBeGreaterThanOrEqual(0);
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
    }
    await popover.getByRole('button', { name: 'Finish' }).click();
    await expect(popover).toHaveCount(0);
    await expect(launch).toBeFocused();
    await launch.click();
    await expect(title).toHaveText('Choose a manifest');
    await page.keyboard.press('Escape');
    await expect(popover).toHaveCount(0);
    await expect(launch).toBeFocused();
  });
}

test('adapts the tour to the light theme and supports keyboard navigation', async ({ page }) => {
  await page.locator('#demo-theme').click();
  const launch = page.getByRole('button', { name: 'Take a tour' });
  await launch.focus();
  await page.keyboard.press('Enter');
  const popover = page.locator('.demo-tour-popover');
  await expect(popover.locator('.driver-popover-title')).toHaveText('Choose a manifest');
  await expect(popover).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await popover.getByRole('button', { name: /Next/ }).focus();
  await page.keyboard.press('Enter');
  await expect(popover.locator('.driver-popover-title')).toHaveText('Load your own manifest');
  await popover.getByRole('button', { name: /Previous/ }).focus();
  await page.keyboard.press('Enter');
  await expect(popover.locator('.driver-popover-title')).toHaveText('Choose a manifest');
  await popover.getByRole('button', { name: 'Close tour' }).click();
  await expect(launch).toBeFocused();
});

test('switches viewer controls and direction with the locale selector', async ({ page }) => {
  const selector = page.locator('#iiif-viewer [data-el="locale-select"]');
  await expect(selector).toHaveAccessibleName('Select interface language');
  await expect(selector).toHaveAccessibleDescription(/ISO language codes/);
  await expect(selector.locator('option[value="fr"]')).toHaveText('FR');
  await expect(selector.locator('option[value="fr"]')).toHaveAccessibleName('FR — French (Français)');
  await selector.selectOption('fr');
  await expect(page.locator('#iiif-viewer [data-el="url-form"] button[type="submit"]')).toHaveText('Charger');
  await expect(page.locator('#iiif-viewer [data-action="zoom-in"]')).toHaveAttribute('aria-label', 'Zoomer');
  await expect(page.locator('#iiif-viewer [data-action="toggle-sidebar"]').first()).toContainText('Infos');
  await expect(page.locator('#iiif-viewer [data-action="copy-permalink"]')).toHaveText('Copier le lien vers la vue actuelle');
  await page.locator('#iiif-viewer [data-action="toggle-filters"]').click();
  await expect(page.locator('#iiif-viewer [data-filter="brightness"]')).toHaveAttribute('aria-label', 'Luminosité');

  await selector.selectOption('ar');
  await expect(page.locator('#iiif-viewer [data-el="viewer-root"]').locator('..')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('#iiif-viewer [data-action="zoom-in"]')).toHaveAttribute('aria-label', 'تكبير');

  await selector.selectOption('ja');
  await expect(page.locator('#iiif-viewer [data-el="url-form"] button[type="submit"]')).toHaveText('読み込み');
  await expect(page.locator('#iiif-viewer [data-action="zoom-in"]')).toHaveAttribute('aria-label', '拡大');
  await expect(page.locator('#iiif-viewer [data-action="copy-permalink"]')).toHaveText('現在の表示へのリンクをコピー');
  await expect(page.locator('#iiif-viewer [data-tab="metadata"]')).toHaveText('メタデータ');
});

test('works when the current example is a 3D scene', async ({ page }) => {
  await page.route('https://iiif.io/api/cookbook/recipe/0608-mvm-3d/v4/manifest.json', (route) =>
    route.fulfill({ json: { type: 'Manifest', items: [{ type: 'Scene', id: 'scene',
      items: [{ items: [{ motivation: 'painting', body: { type: 'Model', id: 'missing.glb' } }] }] }] } }));
  await page.getByRole('button', { name: '3D Model (v4)' }).click();
  await expect(page.locator('#iiif-viewer [data-el="scene-container"]')).toBeVisible();
  await page.getByRole('button', { name: 'Take a tour' }).click();
  const popover = page.locator('.demo-tour-popover');
  await popover.getByRole('button', { name: /Next/ }).click();
  await popover.getByRole('button', { name: /Next/ }).click();
  await expect(popover.locator('.driver-popover-title')).toHaveText('Explore the viewer');
  await popover.getByRole('button', { name: 'Close tour' }).click();
});
