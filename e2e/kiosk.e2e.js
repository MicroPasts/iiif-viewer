import { expect, test } from '@playwright/test';

test('locks the interface, resets on inactivity and toggles maintenance mode', async ({ page }) => {
  await page.goto('/e2e/fixture.html');
  await page.evaluate(() => {
    const Viewer = window.viewer.constructor;
    window.viewer.destroy();
    const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
    window.viewer = new Viewer('#viewer', {
      showSidebar: true, sideBySide: true, kiosk: { shortcut: 'Ctrl+Alt+K', inactivityMs: 2000 },
      manifest: {
        type: 'Manifest', id: 'https://example.test/manifest', label: { en: ['Kiosk'] },
        items: [0, 1].map((index) => ({
          type: 'Canvas', id: `https://example.test/canvas/${index}`, width: 1, height: 1,
          items: [{ items: [{ motivation: 'painting', body: { type: 'Image', id: image } }] }],
        })),
      },
    });
  });
  const viewer = page.locator('#viewer');
  const root = viewer.locator('[data-el="viewer-root"]');
  await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('Kiosk');
  await expect(viewer.locator('[data-el="url-form"]')).toBeHidden();
  await expect(viewer.locator('[data-action="toggle-fullscreen"]')).toBeHidden();
  await expect(viewer.locator('[data-el="external-viewers"]')).toBeHidden();
  await expect(root).toHaveCSS('height', '720px');

  await page.evaluate(() => {
    window.droppedManifests = 0;
    const original = window.viewer.loadManifest.bind(window.viewer);
    window.viewer.loadManifest = (...args) => { window.droppedManifests++; return original(...args); };
  });
  await root.dispatchEvent('drop', { dataTransfer: await page.evaluateHandle(() => {
    const transfer = new DataTransfer();
    transfer.setData('text/plain', 'https://example.test/other');
    return transfer;
  }) });
  expect(await page.evaluate(() => window.droppedManifests)).toBe(0);

  await viewer.locator('[data-action="toggle-compare"]').click();
  await viewer.getByRole('button', { name: 'Comparison settings' }).click();
  await expect(viewer.locator('.iiif-compare-manifest')).toBeHidden();
  await viewer.getByRole('button', { name: 'Close Split' }).click();
  await viewer.locator('[data-action="next-canvas"]').click();
  await expect.poll(() => page.evaluate(() => window.viewer.state.canvasIndex)).toBe(1);
  await viewer.locator('[data-action="rotate"]').click();
  await expect.poll(() => page.evaluate(() => window.viewer.osdController.transform.rotation)).toBe(90);
  await expect.poll(() => page.evaluate(() => window.viewer.state.canvasIndex), { timeout: 5000 }).toBe(0);
  expect(await page.evaluate(() => window.viewer.osdController.transform.rotation)).toBe(0);

  await root.focus();
  await page.keyboard.press('Control+Alt+K');
  await expect(viewer.locator('[data-el="url-form"]')).toBeVisible();
  await expect(viewer.locator('[data-el="external-viewers"]')).toBeVisible();
  await expect(viewer.locator('[data-action="toggle-fullscreen"]')).toBeHidden();
  await viewer.locator('[data-el="url-input"]').focus();
  await page.keyboard.press('Control+Alt+K');
  await expect(viewer.locator('[data-el="url-form"]')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.viewer.kiosk.active)).toBe(true);
  await expect(root).toBeFocused();
  await page.keyboard.press('Control+Alt+K');
  await expect(viewer.locator('[data-el="url-form"]')).toBeVisible();
});

for (const path of ['/examples.html', '/docs/examples.html']) {
  test(`kiosk example loads the Rosetta Stone and exits with its shortcut on ${path}`, async ({ page }) => {
    const manifestResponse = page.waitForResponse((response) =>
      response.url().endsWith('/examples/rosetta-stone-manifest.json') && response.status() === 200);
    await page.goto(`${path}?example=example-kiosk`);
    await manifestResponse;
    const viewer = page.locator('#example-kiosk');
    await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('The Rosetta Stone (EA24)');
    await expect(viewer.locator('[data-el="url-form"]')).toBeHidden();
    await viewer.locator('[data-el="viewer-root"]').focus();
    await page.keyboard.press('Control+Alt+K');
    await expect(viewer.locator('[data-el="url-form"]')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Kiosk configuration' })).toBeVisible();
    await page.getByText('Show example code').click();
    await expect(page.locator('code').filter({ hasText: "manifestUrl: './examples/rosetta-stone-manifest.json'" })).toBeVisible();
  });
}

test('uses a custom shortcut and allows inactivity reset to be disabled', async ({ page }) => {
  await page.goto('/e2e/fixture.html');
  await expect(page.locator('#viewer [data-el="manifest-title"]')).toHaveText('Book');
  await page.evaluate(() => {
    const Viewer = window.viewer.constructor;
    const manifest = window.viewer.state.rawManifest;
    window.viewer.destroy();
    window.viewer = new Viewer('#viewer', {
      manifest, kiosk: { shortcut: 'Ctrl+Shift+J', inactivityMs: 0 },
    });
  });
  const viewer = page.locator('#viewer');
  const root = viewer.locator('[data-el="viewer-root"]');
  await viewer.locator('[data-action="next-canvas"]').click();
  await expect.poll(() => page.evaluate(() => window.viewer.state.canvasIndex)).toBe(1);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.viewer.state.canvasIndex)).toBe(1);
  await root.focus();
  await page.keyboard.press('Control+Alt+K');
  await expect(viewer.locator('[data-el="url-form"]')).toBeHidden();
  await page.keyboard.press('Control+Shift+J');
  await expect(viewer.locator('[data-el="url-form"]')).toBeVisible();
});
