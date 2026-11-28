import { expect, test } from '@playwright/test';

test('probes media access, signs in and opens the authorized video', async ({ page, context }) => {
  const origin = 'http://127.0.0.1:46781';
  const access = {
    id: `${origin}/media-auth/login`, type: 'AuthAccessService2', profile: 'active',
    service: [{ id: `${origin}/media-auth/token`, type: 'AuthAccessTokenService2' }],
  };
  await context.route('**/media-auth/login', (route) => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><script>window.close()</script>',
  }));
  await page.route('**/media-auth/token?*', (route) => {
    const url = new URL(route.request().url());
    const message = JSON.stringify({ messageId: url.searchParams.get('messageId'), accessToken: 'media-token' });
    return route.fulfill({ contentType: 'text/html',
      body: `<!doctype html><script>parent.postMessage(${message}, ${JSON.stringify(url.searchParams.get('origin'))})</script>` });
  });
  await page.route('**/media-auth/probe', (route) => route.fulfill({ json: {
    type: 'AuthProbeResult2', status: route.request().headers().authorization === 'Bearer media-token' ? 200 : 401,
    heading: { en: ['Restricted video'] },
  } }));
  await page.goto('/e2e/fixture.html');
  await page.evaluate(({ origin, access }) => window.viewer.setManifest({
    id: `${origin}/media-manifest`, type: 'Manifest', label: { en: ['Media'] },
    items: [{ id: `${origin}/canvas`, type: 'Canvas', items: [{ type: 'AnnotationPage', items: [{
      type: 'Annotation', motivation: 'painting', body: { id: `${origin}/video.mp4`, type: 'Video',
        service: [{ id: `${origin}/media-auth/probe`, type: 'AuthProbeService2', service: [access] }] },
    }] }] }],
  }), { origin, access });
  const viewer = page.locator('#viewer');
  await expect(viewer.getByLabel('Media access')).toContainText('Restricted video');
  await expect(viewer.locator('video')).toHaveCount(0);
  await viewer.getByRole('button', { name: 'Sign in' }).click();
  await expect(viewer.locator('video source')).toHaveAttribute('src', `${origin}/video.mp4`);
});

for (const status of [302, 401]) {
  test(`uses a media ${status === 302 ? 'redirect' : 'substitute'} from an Auth 2 probe`, async ({ page }) => {
    const origin = 'http://127.0.0.1:46781';
    await page.route('**/preview-probe', (route) => route.fulfill({ json: {
      type: 'AuthProbeResult2', status,
      ...(status === 302
        ? { location: { id: `${origin}/preview.mp4`, type: 'Video' } }
        : { substitute: [{ id: `${origin}/preview.mp4`, type: 'Video' }], heading: { en: ['Preview only'] } }),
    } }));
    await page.goto('/e2e/fixture.html');
    await page.evaluate((base) => window.viewer.setManifest({
      type: 'Manifest', label: { en: ['Media preview'] },
      items: [{ id: `${base}/canvas`, type: 'Canvas',
        service: [{ id: `${base}/preview-probe`, type: 'AuthProbeService2' }],
        items: [{ type: 'AnnotationPage', items: [{ type: 'Annotation', motivation: 'painting',
          body: { id: `${base}/restricted.mp4`, type: 'Video' } }] }] }],
    }), origin);
    const viewer = page.locator('#viewer');
    await expect(viewer.locator('video source')).toHaveAttribute('src', `${origin}/preview.mp4`);
    if (status === 401) await expect(viewer.getByLabel('Media access')).toContainText('Preview only');
  });
}
