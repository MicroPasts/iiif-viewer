import { expect, test } from '@playwright/test';

for (const [width, height] of [[1200, 100], [100, 1200], [1000, 1000]]) {
  test(`constrains a ${width} by ${height} logo without distortion`, async ({ page }) => {
    await page.goto('/e2e/fixture.html');
    await page.evaluate(({ width, height }) => {
      const Viewer = window.viewer.constructor;
      window.viewer.destroy();
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="purple"/></svg>`;
      window.viewer = new Viewer('#viewer', {
        logo: { src: `data:image/svg+xml,${encodeURIComponent(svg)}`, alt: 'Organisation' },
      });
    }, { width, height });
    const logo = page.locator('#viewer [data-el="toolbar-logo"]');
    await expect(logo).toBeVisible();
    await expect(logo).toHaveAttribute('alt', 'Organisation');
    await expect.poll(() => logo.evaluate((image) => image.naturalWidth)).toBe(width);
    const dimensions = await logo.evaluate((image) => {
      const bounds = image.getBoundingClientRect();
      return { width: bounds.width, height: bounds.height };
    });
    expect(dimensions.width).toBeLessThanOrEqual(120);
    expect(dimensions.height).toBeLessThanOrEqual(32);
    expect(dimensions.width / dimensions.height).toBeCloseTo(width / height, 1);
  });
}
