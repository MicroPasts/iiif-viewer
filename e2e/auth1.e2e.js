import { expect, test } from '@playwright/test';

test('retries an Auth 1 manifest with its token', async ({ page, context }) => {
  const origin = 'http://127.0.0.1:46781';
  const access = { '@id': `${origin}/auth1/login`, profile: 'http://iiif.io/api/auth/1/clickthrough',
    service: [{ '@id': `${origin}/auth1/token`, profile: 'http://iiif.io/api/auth/1/token' }] };
  await context.route('**/auth1/login', (route) => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><script>window.close()</script>',
  }));
  await page.route('**/auth1/token?*', (route) => {
    const url = new URL(route.request().url());
    const message = JSON.stringify({ messageId: url.searchParams.get('messageId'), accessToken: 'auth1-token' });
    const target = JSON.stringify(url.searchParams.get('origin'));
    return route.fulfill({ contentType: 'text/html', body: `<!doctype html><script>parent.postMessage(${message}, ${target})</script>` });
  });
  await page.route('**/auth1/manifest', (route) => route.fulfill(
    route.request().headers().authorization === 'Bearer auth1-token'
      ? { json: { type: 'Manifest', label: { en: ['Auth 1 unlocked'] }, items: [{
        type: 'Canvas', id: 'canvas', items: [{ items: [{
          motivation: 'painting', body: { type: 'Image', id: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=' },
        }] }],
      }] } }
      : { status: 401, json: { service: [access] } },
  ));
  await page.goto('/e2e/fixture.html');
  await page.evaluate(() => window.viewer.loadManifest('/auth1/manifest'));
  await page.locator('#viewer').getByRole('button', { name: 'Accept terms' }).click();
  await expect(page.locator('#viewer [data-el="manifest-title"]')).toHaveText('Auth 1 unlocked');
});
