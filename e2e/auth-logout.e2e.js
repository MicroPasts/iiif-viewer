import { expect, test } from '@playwright/test';

test('signs out, clears the token and shows the access prompt again', async ({ page, context }) => {
  const origin = 'http://127.0.0.1:46781';
  let allowed = false;
  const probe = { id: `${origin}/logout-demo/probe`, type: 'AuthProbeService2', service: [{
    id: `${origin}/logout-demo/login`, type: 'AuthAccessService2', profile: 'active',
    service: [
      { id: `${origin}/logout-demo/token`, type: 'AuthAccessTokenService2' },
      { id: `${origin}/logout-demo/logout`, type: 'AuthLogoutService2', label: { en: ['Sign out'] } },
    ],
  }] };
  await context.route('**/logout-demo/login', (route) => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><script>window.close()</script>',
  }));
  await context.route('**/logout-demo/logout', (route) => {
    allowed = false;
    return route.fulfill({ contentType: 'text/html', body: '<!doctype html><script>window.close()</script>' });
  });
  await page.route('**/logout-demo/token?*', (route) => {
    const url = new URL(route.request().url());
    const message = JSON.stringify({ messageId: url.searchParams.get('messageId'), accessToken: 'logout-token' });
    return route.fulfill({ contentType: 'text/html',
      body: `<!doctype html><script>parent.postMessage(${message}, ${JSON.stringify(url.searchParams.get('origin'))})</script>` });
  });
  await page.route('**/logout-demo/probe', (route) => {
    allowed = route.request().headers().authorization === 'Bearer logout-token';
    return route.fulfill({ json: { type: 'AuthProbeResult2', status: allowed ? 200 : 401 } });
  });
  await page.route('**/logout-demo/manifest', (route) => route.fulfill(allowed ? { json: {
    type: 'Manifest', label: { en: ['Signed in'] }, items: [{
      id: `${origin}/canvas`, type: 'Canvas', items: [{ items: [{
        motivation: 'painting', body: { type: 'Image', id: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=' },
      }] }],
    }],
  } } : { status: 401, json: { service: [probe] } }));
  await page.goto('/e2e/fixture.html');
  await page.evaluate((url) => window.viewer.loadManifest(url), `${origin}/logout-demo/manifest`);
  const viewer = page.locator('#viewer');
  await viewer.getByRole('button', { name: 'Sign in' }).click();
  await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('Signed in');
  await viewer.getByRole('button', { name: 'Sign out' }).click();
  await expect(viewer.getByRole('button', { name: 'Sign in' })).toBeVisible();
});
