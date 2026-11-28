import { expect, test } from '@playwright/test';

for (const status of [302, 401]) {
  test(`loads an Auth 2 manifest ${status === 302 ? 'location' : 'substitute'}`, async ({ page }) => {
    const origin = 'http://127.0.0.1:46781';
    const probe = { id: `${origin}/replacement/probe`, type: 'AuthProbeService2' };
    await page.route('**/replacement/manifest', (route) => route.fulfill({ status: 401, json: { service: [probe] } }));
    await page.route('**/replacement/probe', (route) => route.fulfill({ json: {
      type: 'AuthProbeResult2', status, heading: { en: ['Limited access'] },
      ...(status === 302 ? { location: { id: `${origin}/replacement/preview`, type: 'Manifest' } }
        : { substitute: [{ id: `${origin}/replacement/preview`, type: 'Manifest' }] }),
    } }));
    await page.route('**/replacement/preview', (route) => route.fulfill({ json: {
      type: 'Manifest', label: { en: ['Preview manifest'] }, items: [{
        id: `${origin}/canvas`, type: 'Canvas', items: [{ items: [{
          motivation: 'painting', body: { type: 'Image', id: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=' },
        }] }],
      }],
    } }));
    await page.goto('/e2e/fixture.html');
    await page.evaluate((url) => window.viewer.loadManifest(url), `${origin}/replacement/manifest`);
    const viewer = page.locator('#viewer');
    await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('Preview manifest');
    if (status === 401) await expect(viewer.getByLabel('Resource access')).toContainText('Limited access');
  });
}
