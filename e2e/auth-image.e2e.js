import { expect, test } from '@playwright/test';

test('discovers an Auth 2 service in image information and retries after sign-in', async ({ page, context }) => {
  const origin = 'http://127.0.0.1:46781';
  const login = `${origin}/image-auth/login`;
  const token = `${origin}/image-auth/token`;
  const probe = `${origin}/image-auth/probe`;
  let authorized = false;
  await context.route('**/image-auth/login', (route) => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><script>window.close()</script>',
  }));
  await page.route('**/image-auth/token?*', (route) => {
    const url = new URL(route.request().url());
    const message = JSON.stringify({ messageId: url.searchParams.get('messageId'), accessToken: 'image-token' });
    return route.fulfill({ contentType: 'text/html',
      body: `<!doctype html><script>parent.postMessage(${message}, ${JSON.stringify(url.searchParams.get('origin'))})</script>` });
  });

  await page.route('**/image-auth/probe', (route) => {
    authorized = route.request().headers().authorization === 'Bearer image-token';
    return route.fulfill({ json: { type: 'AuthProbeResult2', status: authorized ? 200 : 401,
      heading: { en: ['Restricted image'] } } });
  });
  await page.route('**/image-auth/image/info.json', (route) => route.fulfill({ json: {
    '@context': 'http://iiif.io/api/image/3/context.json', id: `${origin}/image-auth/image`,
    type: 'ImageService3', protocol: 'http://iiif.io/api/image', profile: 'level0',
    width: 1, height: 1, sizes: [{ width: 1, height: 1 }],
    service: [{ id: probe, type: 'AuthProbeService2', service: [{
      id: login, type: 'AuthAccessService2', profile: 'active',
      service: [{ id: token, type: 'AuthAccessTokenService2' }],
    }] }],
  } }));
  await page.route('**/image-auth/image/full/**', (route) => route.fulfill({
    contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64'),
  }));
  await page.goto('/e2e/fixture.html');
  await page.evaluate((base) => window.viewer.setManifest({
    type: 'Manifest', label: { en: ['Image'] }, items: [{
      id: `${base}/canvas`, type: 'Canvas', width: 1, height: 1, items: [{
        type: 'AnnotationPage', items: [{ type: 'Annotation', motivation: 'painting', body: {
          id: `${base}/image-auth/image/full/max/0/default.jpg`, type: 'Image',
          service: [{ id: `${base}/image-auth/image`, type: 'ImageService3', profile: 'level0' }],
        } }],
      }],
    }],
  }), origin);
  const viewer = page.locator('#viewer');
  await expect(viewer.getByLabel('Image access')).toContainText('Restricted image');
  await viewer.getByRole('button', { name: 'Sign in' }).click();
  await expect(viewer.getByLabel('Image access')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.viewer.osdController.osd.world.getItemCount())).toBe(1);
});
