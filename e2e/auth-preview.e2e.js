import { expect, test } from '@playwright/test';

test('shows a degraded Auth 1 image alongside the access prompt', async ({ page }) => {
  const origin = 'http://127.0.0.1:46781';
  await page.route('**/preview-image/info.json', (route) => route.fulfill({ json: {
    '@context': 'http://iiif.io/api/image/3/context.json', id: `${origin}/preview-image`,
    type: 'ImageService3', protocol: 'http://iiif.io/api/image', profile: 'level0',
    width: 1, height: 1, maxWidth: 1, sizes: [{ width: 1, height: 1 }],
    service: [{ '@id': `${origin}/sign-in`, profile: 'http://iiif.io/api/auth/1/login' }],
  } }));
  await page.route('**/preview-image/full/**', (route) => route.fulfill({
    contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64'),
  }));
  await page.goto('/e2e/fixture.html');
  await page.evaluate((base) => window.viewer.setManifest({
    type: 'Manifest', items: [{ id: `${base}/canvas`, type: 'Canvas', width: 10, height: 10,
      items: [{ items: [{ motivation: 'painting', body: { type: 'Image',
        id: `${base}/preview-image/full/max/0/default.jpg`,
        service: [{ id: `${base}/preview-image`, type: 'ImageService3', profile: 'level0' }] } }] }] }],
  }), origin);
  const viewer = page.locator('#viewer');
  await expect(viewer.getByLabel('Image access')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.viewer.osdController.osd.world.getItemCount())).toBe(1);
});
