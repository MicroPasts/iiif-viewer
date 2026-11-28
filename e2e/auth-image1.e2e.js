import { expect, test } from '@playwright/test';

test('uses an Auth 1 bearer token for image information and tiles', async ({ page, context }) => {
  const origin = 'http://127.0.0.1:46781';
  const access = { '@id': `${origin}/image1/login`, profile: 'http://iiif.io/api/auth/1/login',
    service: [{ '@id': `${origin}/image1/token`, profile: 'http://iiif.io/api/auth/1/token' }] };
  await context.route('**/image1/login', (route) => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><script>window.close()</script>',
  }));
  await page.route('**/image1/token?*', (route) => {
    const url = new URL(route.request().url());
    const message = JSON.stringify({ messageId: url.searchParams.get('messageId'), accessToken: 'image1-token' });
    return route.fulfill({ contentType: 'text/html',
      body: `<!doctype html><script>parent.postMessage(${message}, ${JSON.stringify(url.searchParams.get('origin'))})</script>` });
  });
  await page.route('**/image1/image/info.json', (route) => {
    const allowed = route.request().headers().authorization === 'Bearer image1-token';
    return route.fulfill(allowed ? { json: {
      '@context': 'http://iiif.io/api/image/3/context.json', id: `${origin}/image1/image`,
      type: 'ImageService3', protocol: 'http://iiif.io/api/image', profile: 'level0',
      width: 1, height: 1, sizes: [{ width: 1, height: 1 }], service: [access],
    } } : { status: 401, json: { service: [access] } });
  });
  let tileToken = null;
  await page.route('**/image1/image/full/**', (route) => {
    tileToken = route.request().headers().authorization;
    return route.fulfill({ contentType: 'image/png',
      body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64') });
  });
  await page.goto('/e2e/fixture.html');
  await page.evaluate((base) => window.viewer.setManifest({
    type: 'Manifest', items: [{ id: `${base}/canvas`, type: 'Canvas', width: 1, height: 1,
      items: [{ items: [{ motivation: 'painting', body: { type: 'Image', id: `${base}/image1/image/full/max/0/default.jpg`,
        service: [{ id: `${base}/image1/image`, type: 'ImageService3', profile: 'level0' }] } }] }] }],
  }), origin);
  const viewer = page.locator('#viewer');
  await expect(viewer.getByLabel('Image access')).toBeVisible();
  await viewer.getByRole('button', { name: 'Sign in' }).click();
  await expect.poll(() => tileToken).toBe('Bearer image1-token');
  expect(await page.evaluate(() => window.viewer.osdController.osd.ajaxHeaders.Authorization)).toBeUndefined();
});
