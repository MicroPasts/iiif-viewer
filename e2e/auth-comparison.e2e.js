import { expect, test } from '@playwright/test';

test('shares the token service session with secondary manifest and media', async ({ page, context }) => {
  const origin = 'http://127.0.0.1:46781';
  const access = { id: `${origin}/compare-auth/login`, type: 'AuthAccessService2', profile: 'active',
    service: [{ id: `${origin}/compare-auth/token`, type: 'AuthAccessTokenService2' }] };
  const probe = { id: `${origin}/compare-auth/probe`, type: 'AuthProbeService2', service: [access] };
  let allowed = false;
  await context.route('**/compare-auth/login', (route) => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><script>window.close()</script>',
  }));
  await page.route('**/compare-auth/token?*', (route) => {
    const url = new URL(route.request().url());
    const message = JSON.stringify({ messageId: url.searchParams.get('messageId'), accessToken: 'compare-token' });
    return route.fulfill({ contentType: 'text/html',
      body: `<!doctype html><script>parent.postMessage(${message}, ${JSON.stringify(url.searchParams.get('origin'))})</script>` });
  });
  await page.route('**/compare-auth/probe', (route) => {
    allowed = route.request().headers().authorization === 'Bearer compare-token';
    return route.fulfill({ json: { type: 'AuthProbeResult2', status: allowed ? 200 : 401,
      heading: { en: ['Comparison restricted'] } } });
  });
  await page.route('**/compare-auth/manifest', (route) => route.fulfill(allowed ? { json: {
    type: 'Manifest', label: { en: ['Comparison'] }, items: [{
      id: `${origin}/canvas`, type: 'Canvas', items: [{ items: [{
        motivation: 'painting', body: { type: 'Video', id: `${origin}/video.mp4`, service: [probe] },
      }] }],
    }],
  } } : { status: 401, json: { service: [probe] } }));
  await page.goto('/e2e/fixture.html?sideBySide');
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  await page.evaluate((url) => window.viewer.comparison.loadManifest(url), `${origin}/compare-auth/manifest`);
  const pane = page.getByRole('region', { name: 'Secondary comparison pane' });
  await expect(pane.getByLabel('Comparison manifest access')).toContainText('Comparison restricted');
  await pane.getByRole('button', { name: 'Sign in' }).click();
  await expect(pane.locator('video source')).toHaveAttribute('src', `${origin}/video.mp4`);
});
