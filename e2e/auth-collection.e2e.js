import { expect, test } from '@playwright/test';

test('keeps the collection path through authorization previews and retries', async ({ page }) => {
  const origin = 'http://127.0.0.1:46781';
  let allowed = false;
  let bookAllowed = false;
  const access = { id: `${origin}/collection-auth/access`, type: 'AuthAccessService2', profile: 'kiosk' };
  const probe = { id: `${origin}/collection-auth/probe`, type: 'AuthProbeService2', service: [access] };
  const collection = (label) => ({ type: 'Collection', id: `${origin}/collection-auth/nested`,
    label: { en: [label] }, items: [{ type: 'Manifest', id: `${origin}/collection-auth/book`, label: { en: ['Book'] } }] });
  await page.route('**/collection-auth/nested', (route) => route.fulfill(allowed
    ? { json: collection('Unlocked volumes') }
    : { status: 401, json: { service: [probe] } }));
  await page.route('**/collection-auth/probe', (route) => route.fulfill({ json: allowed
    ? { type: 'AuthProbeResult2', status: 200 }
    : { type: 'AuthProbeResult2', status: 401, heading: { en: ['Access needed'] },
      substitute: [{ type: 'Collection', id: `${origin}/collection-auth/preview` }] } }));
  await page.route('**/collection-auth/preview', (route) => route.fulfill({ json: collection('Preview volumes') }));
  await page.route('**/collection-auth/book-probe', (route) => route.fulfill({ json: {
    type: 'AuthProbeResult2', status: bookAllowed ? 200 : 401, heading: { en: ['Book access needed'] },
  } }));
  await page.route('**/collection-auth/book', (route) => route.fulfill(bookAllowed ? { json: {
    type: 'Manifest', label: { en: ['Selected book'] }, items: [{ type: 'Canvas', id: `${origin}/canvas`,
      items: [{ items: [{ motivation: 'painting', body: { type: 'Image',
        id: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=' } }] }] }],
  } } : { status: 401, json: { service: [
    { type: 'AuthProbeService2', id: `${origin}/collection-auth/book-probe`, service: [access] },
  ] } }));
  await page.goto('/e2e/fixture.html');
  await page.evaluate((base) => window.viewer.setManifest({ type: 'Collection', label: { en: ['Root'] },
    items: [{ type: 'Collection', id: `${base}/collection-auth/nested`, label: { en: ['Volumes'] } }] }), origin);
  const viewer = page.locator('#viewer');
  const browser = viewer.locator('[data-el="collection-browser"]');
  await browser.getByRole('button', { name: /Volumes/ }).click();
  await expect(browser).toContainText('Preview volumes');
  await expect(viewer.getByLabel('Resource access')).toContainText('Access needed');
  allowed = true;
  await viewer.getByLabel('Resource access').getByRole('button', { name: 'Retry' }).click();
  await expect(browser).toContainText('Unlocked volumes');
  await expect(browser.getByRole('navigation', { name: 'Collection breadcrumbs' })).toHaveText('Root / Unlocked volumes');
  await expect(viewer.getByLabel('Resource access')).toBeHidden();
  await browser.getByRole('button', { name: /Book/ }).click();
  await expect(viewer.getByLabel('Resource access')).toContainText('Book access needed');
  bookAllowed = true;
  await viewer.getByLabel('Resource access').getByRole('button', { name: 'Retry' }).click();
  await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('Selected book');
  await viewer.getByRole('button', { name: 'Collections', exact: true }).click();
  await expect(browser.getByRole('navigation', { name: 'Collection breadcrumbs' })).toHaveText('Root / Unlocked volumes');
});

test('opens a collection redirect when the restricted response has no resource type', async ({ page }) => {
  const origin = 'http://127.0.0.1:46781';
  await page.route('**/collection-redirect/root', (route) => route.fulfill({ status: 401, json: {
    service: [{ type: 'AuthProbeService2', id: `${origin}/collection-redirect/probe` }],
  } }));
  await page.route('**/collection-redirect/probe', (route) => route.fulfill({ json: {
    type: 'AuthProbeResult2', status: 302,
    location: { type: 'Collection', id: `${origin}/collection-redirect/preview` },
  } }));
  await page.route('**/collection-redirect/preview', (route) => route.fulfill({ json: {
    type: 'Collection', label: { en: ['Redirected collection'] }, items: [],
  } }));
  await page.goto('/e2e/fixture.html');
  await page.evaluate((url) => window.viewer.loadManifest(url), `${origin}/collection-redirect/root`);
  await expect(page.locator('[data-el="collection-browser"]')).toContainText('Redirected collection');
});
