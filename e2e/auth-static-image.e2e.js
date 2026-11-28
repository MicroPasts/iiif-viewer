import { expect, test } from '@playwright/test';

test('opens a bearer-protected static image and releases its object URL', async ({ page, context }) => {
  const origin = 'http://127.0.0.1:46781';
  const access = { '@id': `${origin}/static-auth/login`, profile: 'http://iiif.io/api/auth/1/login',
    service: [{ '@id': `${origin}/static-auth/token`, profile: 'http://iiif.io/api/auth/1/token' }] };
  await context.route('**/static-auth/login', (route) => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><script>window.close()</script>',
  }));
  await page.route('**/static-auth/token?*', (route) => {
    const url = new URL(route.request().url());
    const message = JSON.stringify({ messageId: url.searchParams.get('messageId'), accessToken: 'static-token' });
    return route.fulfill({ contentType: 'text/html',
      body: `<!doctype html><script>parent.postMessage(${message}, ${JSON.stringify(url.searchParams.get('origin'))})</script>` });
  });
  await page.route('**/static-auth/image.png', (route) => route.fulfill(
    route.request().headers().authorization === 'Bearer static-token'
      ? { contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64') }
      : { status: 401, body: 'Access denied' },
  ));
  await page.goto('/e2e/fixture.html');
  await page.evaluate(({ base, service }) => window.viewer.setManifest({
    type: 'Manifest', items: [{ id: `${base}/canvas`, type: 'Canvas', width: 1, height: 1,
      items: [{ items: [{ motivation: 'painting', body: { type: 'Image',
        id: `${base}/static-auth/image.png`, service: [service] } }] }] }],
  }), { base: origin, service: access });
  const viewer = page.locator('#viewer');
  await expect(viewer.getByLabel('Image access')).toBeVisible();
  await viewer.getByRole('button', { name: 'Sign in' }).click();
  await expect.poll(() => page.evaluate(() => window.viewer.osdController.osd.world.getItemCount())).toBe(1);
  const url = await page.evaluate(() => window.viewer.imageAccess.objectUrl);
  expect(url).toMatch(/^blob:/);
  await page.evaluate(() => window.viewer.destroy());
  expect(await page.evaluate(async (value) => {
    try { await fetch(value); return true; } catch { return false; }
  }, url)).toBe(false);
});
