import { expect, test } from '@playwright/test';

test('signs in to a protected manifest through an Auth 2 probe and retries', async ({ page, context }) => {
  const origin = 'http://127.0.0.1:46781';
  let authorized = false;
  const probe = {
    id: `${origin}/auth/probe`, type: 'AuthProbeService2', service: [{
      id: `${origin}/auth/login`, type: 'AuthAccessService2', profile: 'active',
      label: { en: ['Sign in to the collection'] },
      service: [{ id: `${origin}/auth/token`, type: 'AuthAccessTokenService2' }],
    }],
  };
  await context.route('**/auth/login', (route) => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><script>window.close()</script>',
  }));
  await page.route('**/auth/token?*', (route) => {
    const url = new URL(route.request().url());
    const message = JSON.stringify({ messageId: url.searchParams.get('messageId'), accessToken: 'test-token', expiresIn: 60 });
    const target = JSON.stringify(url.searchParams.get('origin'));
    return route.fulfill({ contentType: 'text/html', body: `<!doctype html><script>parent.postMessage(${message}, ${target})</script>` });
  });

  await page.route('**/auth/probe', (route) => {
    authorized = route.request().headers().authorization === 'Bearer test-token';
    return route.fulfill({ json: { type: 'AuthProbeResult2', status: authorized ? 200 : 401,
      heading: { en: ['Restricted collection'] }, note: { en: ['Please sign in.'] } } });
  });
  await page.route('**/auth/manifest', (route) => route.fulfill(authorized ? {
    json: { id: `${origin}/auth/manifest`, type: 'Manifest', label: { en: ['Unlocked'] },
      items: [{ id: `${origin}/canvas`, type: 'Canvas', items: [{ items: [{
        motivation: 'painting', body: { type: 'Image', id: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=' },
      }] }] }] },
  } : { status: 401, json: { service: [probe] } }));
  await page.goto('/e2e/fixture.html');
  await page.evaluate(() => {
    window.authEvents = [];
    window.viewer.options.onAuthChange = (event) => window.authEvents.push(event.status);
    window.viewer.loadManifest('/auth/manifest');
  });
  const viewer = page.locator('#viewer');
  await expect(viewer.getByLabel('Resource access')).toContainText('Restricted collection');
  await expect(viewer.getByLabel('Resource access')).toContainText('Please sign in.');
  await viewer.getByRole('button', { name: 'Sign in' }).click();
  await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('Unlocked');
  await expect(viewer.getByLabel('Resource access')).toBeHidden();
  expect(await page.evaluate(() => window.authEvents)).toEqual(['unauthorized', 'authorized']);
  await page.evaluate(() => window.viewer.destroy());
  await expect(page.locator('iframe[title="Authorization token service"]')).toHaveCount(0);
});
