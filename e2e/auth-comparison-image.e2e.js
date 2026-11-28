import { expect, test } from '@playwright/test';

test('authorizes image information in the secondary pane', async ({ page, context }) => {
  const origin = 'http://127.0.0.1:46781';
  const probe = { id: `${origin}/comparison-image/probe`, type: 'AuthProbeService2', service: [{
    id: `${origin}/comparison-image/login`, type: 'AuthAccessService2', profile: 'active',
    service: [{ id: `${origin}/comparison-image/token`, type: 'AuthAccessTokenService2' }],
  }] };
  await context.route('**/comparison-image/login', (route) => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><script>window.close()</script>',
  }));
  await page.route('**/comparison-image/token?*', (route) => {
    const url = new URL(route.request().url());
    const message = JSON.stringify({ messageId: url.searchParams.get('messageId'), accessToken: 'secondary-token' });
    return route.fulfill({ contentType: 'text/html',
      body: `<!doctype html><script>parent.postMessage(${message}, ${JSON.stringify(url.searchParams.get('origin'))})</script>` });
  });
  await page.route('**/comparison-image/probe', (route) => route.fulfill({ json: {
    type: 'AuthProbeResult2', status: route.request().headers().authorization === 'Bearer secondary-token' ? 200 : 401,
    heading: { en: ['Secondary image access'] },
  } }));
  await page.route('**/comparison-image/image/info.json', (route) => route.fulfill({ json: {
    '@context': 'http://iiif.io/api/image/3/context.json', id: `${origin}/comparison-image/image`,
    type: 'ImageService3', protocol: 'http://iiif.io/api/image', profile: 'level0',
    width: 1, height: 1, sizes: [{ width: 1, height: 1 }], service: [probe],
  } }));
  await page.route('**/comparison-image/image/full/**', (route) => route.fulfill({
    contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64'),
  }));
  await page.route('**/comparison-image/manifest', (route) => route.fulfill({ json: {
    type: 'Manifest', items: [{ id: `${origin}/canvas`, type: 'Canvas', width: 1, height: 1,
      items: [{ items: [{ motivation: 'painting', body: { type: 'Image',
        id: `${origin}/comparison-image/image/full/max/0/default.jpg`,
        service: [{ id: `${origin}/comparison-image/image`, type: 'ImageService3', profile: 'level0' }] } }] }] }],
  } }));
  await page.goto('/e2e/fixture.html?sideBySide');
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  await page.evaluate((url) => window.viewer.comparison.loadManifest(url), `${origin}/comparison-image/manifest`);
  const pane = page.getByRole('region', { name: 'Secondary comparison pane' });
  await expect(pane.getByLabel('Comparison image access')).toContainText('Secondary image access');
  await pane.getByRole('button', { name: 'Sign in' }).click();
  await expect.poll(() => page.evaluate(() => window.viewer.comparison.osd.osd.world.getItemCount())).toBe(1);
});
