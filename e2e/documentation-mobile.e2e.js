import { expect, test } from '@playwright/test';

for (const path of ['/documentation.html', '/docs/documentation.html']) {
  for (const width of [320, 375, 768]) {
    test(`documentation fits and navigates at ${width}px on ${path}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 700 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(path);
      const menu = page.locator('#menuToggle');
      const search = page.getByRole('searchbox', { name: 'Filter documentation' });
      const sidebar = page.locator('#sidebar');
      await expect(menu).toBeVisible();
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
      await expect(sidebar).toHaveJSProperty('inert', true);
      await expect(search).toBeVisible();
      await expect(page.getByRole('button', { name: 'Light mode' })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      for (const element of [menu, search, page.getByRole('button', { name: 'Light mode' })]) {
        const box = await element.boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }

      await menu.click();
      await expect(menu).toHaveAttribute('aria-expanded', 'true');
      await expect(sidebar).toHaveJSProperty('inert', false);
      await expect(sidebar.getByRole('link', { name: 'Introduction' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(menu).toBeFocused();
      await expect(sidebar).toHaveJSProperty('inert', true);
      await menu.click();
      await page.mouse.click(width - 5, 120);
      await expect(menu).toBeFocused();
      await expect(menu).toHaveAttribute('aria-expanded', 'false');

      await menu.click();
      await sidebar.locator('a[href="#configuration"]').click();
      await expect(page).toHaveURL(/#configuration$/);
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
      const heading = page.locator('#configuration h2');
      await expect(heading).toBeInViewport();
      const header = await page.locator('.topbar').boundingBox();
      const headingBox = await heading.boundingBox();
      expect(headingBox.y).toBeGreaterThanOrEqual(header.y + header.height);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await search.fill('logo');
      await expect(page.locator('#configuration tbody tr').filter({ hasText: 'logo' })).toBeVisible();
      await search.clear();
    });
  }
}

test('switches navigation correctly between mobile and desktop', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto('/documentation.html');
  const menu = page.locator('#menuToggle');
  const sidebar = page.locator('#sidebar');
  await menu.click();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(sidebar).toHaveJSProperty('inert', false);
  await expect(sidebar.getByRole('link', { name: 'Introduction' })).toBeVisible();
  await expect(page.locator('#navBackdrop')).toBeHidden();
  await page.setViewportSize({ width: 375, height: 700 });
  await expect(sidebar).toHaveJSProperty('inert', true);
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
});
