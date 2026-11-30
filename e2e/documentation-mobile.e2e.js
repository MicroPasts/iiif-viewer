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

for (const path of ['/documentation.html', '/docs/documentation.html']) {
  for (const width of [375, 1280]) {
    test(`sidebar navigation clears an active search at ${width}px on ${path}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(path);
      const search = page.getByRole('searchbox', { name: 'Filter documentation' });
      const sidebar = page.locator('#sidebar');
      const navigate = async (target) => {
        if (width < 900) await page.locator('#menuToggle').click();
        await sidebar.locator(`a[href="#${target}"]`).click();
        await expect(page).toHaveURL(new RegExp(`#${target}$`));
        await expect(search).toHaveValue('');
        await expect(page.locator(`#${target} h2`).first()).toBeInViewport();
      };

      await search.fill('physicalRuler');
      await expect(page.locator('#installation')).toBeHidden();
      await navigate('installation');
      await expect(page.locator('#installation')).toBeVisible();
      await expect(page.locator('#configuration tbody tr').filter({ hasText: 'measurement' })).toBeVisible();

      await search.fill('physicalRuler');
      await expect(page.locator('#configuration tbody tr').filter({ hasText: 'measurement' })).toBeHidden();
      await navigate('configuration');
      await expect(page.locator('#configuration tbody tr').filter({ hasText: 'measurement' })).toBeVisible();

      await search.fill('physicalRuler');
      await navigate('configuration');
      await expect(page.locator('#configuration tbody tr').filter({ hasText: 'measurement' })).toBeVisible();
    });
  }
}

for (const width of [320, 375, 768, 1280]) {
  test(`keeps configuration option names readable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/documentation.html#configuration');
    const table = page.locator('#optionsTable');
    const optionCodes = table.locator('tbody td:first-child code');
    expect(await optionCodes.count()).toBeGreaterThan(0);
    const broken = await optionCodes.evaluateAll((codes) => codes
      .filter((code) => {
        const cell = code.closest('td').getBoundingClientRect();
        return code.getClientRects().length !== 1 || code.getBoundingClientRect().right > cell.right;
      })
      .map((code) => code.textContent));
    expect(broken).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const wrapper = table.locator('..');
    const dimensions = await wrapper.evaluate((element) => ({
      width: element.clientWidth, content: element.scrollWidth,
    }));
    if (width === 1280) expect(dimensions.content).toBeLessThanOrEqual(dimensions.width);
    if (width === 320) {
      expect(dimensions.content).toBeGreaterThan(dimensions.width);
      await wrapper.evaluate((element) => { element.scrollLeft = element.scrollWidth; });
      expect(await wrapper.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
    }
  });
}
