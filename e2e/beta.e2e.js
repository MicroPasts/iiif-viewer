import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const defaultManifest = 'https://iiif.vam.ac.uk/collections/O24955/manifest.json';
const externalManifest = 'https://example.test/manifest?item=1&format=json';

function manifest(id, label) {
  return {
    type: 'Manifest', id, label: { en: [label] },
    items: [{ type: 'Canvas', id: `${id}/canvas`, width: 100, height: 100, items: [{ items: [
      { motivation: 'painting', body: { type: 'Image', id: 'https://example.test/image.jpg' } },
    ] }] }],
  };
}

test.beforeEach(async ({ page }) => {
  await page.route(defaultManifest, (route) => route.fulfill({ json: manifest(defaultManifest, 'Default manifest') }));
  await page.route(externalManifest, (route) => route.fulfill({ json: manifest(externalManifest, 'External manifest') }));
});

for (const viewport of [{ width: 1280, height: 800 }, { width: 375, height: 500 }]) {
  test(`fills the viewport with a featured viewer at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/beta.html');
    const viewer = page.locator('#iiif-viewer');
    await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('Default manifest');
    const bounds = await viewer.locator('[data-el="viewer-root"]').boundingBox();
    expect(bounds.x).toBe(0);
    expect(bounds.y).toBe(0);
    expect(bounds.width).toBe(viewport.width);
    expect(bounds.height).toBe(viewport.height);
    for (const action of ['toggle-compare', 'toggle-json-inspector', 'toggle-timeline', 'copy-permalink']) {
      await expect(viewer.locator(`[data-action="${action}"]`)).toHaveCount(1);
    }
    for (const tool of ['ruler', 'curtain', 'measurement']) {
      await expect(viewer.locator(`button[data-inspect="${tool}"]`)).toBeVisible();
    }
    await expect(viewer.locator('[data-el="download-button"] button')).toBeVisible();
    await expect(viewer.locator('[data-el="url-input"]')).toBeVisible();
  });
}

test('loads a manifest URL as Content State and reports fetch errors', async ({ page }) => {
  await page.goto(`/beta.html?iiif-content=${encodeURIComponent(externalManifest)}`);
  const viewer = page.locator('#iiif-viewer');
  await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('External manifest');
  await expect(viewer.locator('[data-el="url-input"]')).toHaveValue(externalManifest);

  await page.route('https://example.test/missing', (route) => route.fulfill({ status: 404 }));
  await page.goto('/beta.html?iiif-content=https%3A%2F%2Fexample.test%2Fmissing');
  await expect(viewer.locator('[data-el="error-message"]')).toContainText('404');
});

test('restores shared permalinks when no Content State is supplied', async ({ page }) => {
  const params = new URLSearchParams({ 'iiif-manifest': externalManifest });
  await page.goto(`/beta.html?${params}`);
  await expect(page.locator('#iiif-viewer [data-el="manifest-title"]')).toHaveText('External manifest');
});

test('gives encoded Content State precedence over a permalink', async ({ page }) => {
  const params = new URLSearchParams({
    'iiif-manifest': defaultManifest,
    'iiif-content': JSON.stringify({ type: 'Manifest', id: externalManifest }),
  });
  await page.goto(`/beta.html?${params}`);
  await expect(page.locator('#iiif-viewer [data-el="manifest-title"]')).toHaveText('External manifest');
});

test('previews and downloads a transcript from the loaded manifest', async ({ page }) => {
  await page.route(externalManifest, (route) => route.fulfill({ json: {
    type: 'Manifest', id: externalManifest, label: { en: ['Audio'] },
    items: [{
      type: 'Canvas', id: 'audio', duration: 1,
      items: [{ items: [{ motivation: 'painting', body: { type: 'Audio', id: 'https://example.test/sound.wav' } }] }],
      rendering: [{ id: 'transcript.txt', type: 'Text', format: 'text/plain', label: { en: ['Transcript'] } }],
    }],
  } }));
  const text = 'Transcript: í, opponent’s court';
  await page.route('https://example.test/transcript.txt', (route) => route.fulfill({
    contentType: 'text/plain', body: Buffer.from('Transcript: \xed, opponent\x92s court', 'latin1'),
  }));
  await page.goto(`/beta.html?iiif-content=${encodeURIComponent(externalManifest)}`);
  const transcript = page.locator('.iiif-sidebar-transcript');
  await expect(transcript).toHaveCount(1);
  await transcript.locator('summary').click();
  await expect(transcript).toContainText(text);
  const button = page.getByRole('button', { name: 'Download text: Transcript' });
  const style = await button.evaluate((element) => {
    const css = getComputedStyle(element);
    return { border: css.borderTopWidth, radius: css.borderRadius, padding: css.paddingLeft, decoration: css.textDecorationLine };
  });
  expect(parseFloat(style.border)).toBeGreaterThan(0);
  expect(parseFloat(style.radius)).toBeGreaterThan(0);
  expect(parseFloat(style.padding)).toBeGreaterThan(0);
  expect(style.decoration).toBe('none');
  const downloadPromise = page.waitForEvent('download');
  await button.click();
  const download = await downloadPromise;
  expect(await readFile(await download.path(), 'utf8')).toBe(text);
});

test('Recipe 202 opens p2 immediately and never shows p1 as the first canvas', async ({ page }) => {
  const manifestUrl = 'https://example.test/0202';
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
  await page.route(manifestUrl, (route) => route.fulfill({ json: {
    type: 'Manifest', id: manifestUrl, label: { en: ['Recipe 202'] },
    start: { id: `${manifestUrl}/p2`, type: 'Canvas' },
    items: [
      { type: 'Canvas', id: `${manifestUrl}/p1`, label: { en: ['Blank page'] },
        width: 100, height: 100,
        items: [{ items: [{ motivation: 'painting', body: { id: image, type: 'Image' } }] }] },
      { type: 'Canvas', id: `${manifestUrl}/p2`, label: { en: ['Frontispiece'] },
        width: 100, height: 100,
        items: [{ items: [{ motivation: 'painting', body: { id: image, type: 'Image' } }] }] },
    ],
  } }));
  await page.goto(`/beta.html?iiif-content=${encodeURIComponent(manifestUrl)}`);
  await expect(page.locator('#iiif-viewer [data-el="canvas-counter"]')).toHaveText('2 / 2');
  await expect(page.locator('#iiif-viewer [data-el="manifest-title"]')).toHaveText('Recipe 202');
  await expect.poll(() => page.evaluate(() =>
    document.querySelector('#iiif-viewer').shadowRoot.querySelector('[data-el="canvas-counter"]')?.textContent
  )).toBe('2 / 2');
  await expect.poll(() => page.evaluate(() =>
    document.querySelector('#iiif-viewer').shadowRoot.querySelector('[data-canvas-index][aria-current="true"]')?.dataset.canvasIndex
  )).toBe('1');
});

test('shows 0035 foldouts as one canvas or a paged spread', async ({ page }) => {
  const manifestUrl = 'https://example.test/foldouts';
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
  await page.route(manifestUrl, (route) => route.fulfill({ json: {
    type: 'Manifest', id: manifestUrl, behavior: ['paged'], label: { en: ['Foldouts'] },
    items: ['Front cover', 'Inside front cover', 'Foldout, folded', 'Foldout, unfolded',
      'Foldout, recto', 'Title page', 'Back of title page', 'Inside back cover', 'Back cover']
      .map((label, index) => ({
        type: 'Canvas', id: `${manifestUrl}/canvas/${index + 1}`,
        ...(index === 3 ? { behavior: ['non-paged'] } : {}),
        width: 100, height: 100,
        label: { en: [label] },
        items: [{ items: [{ motivation: 'painting', body: { type: 'Image', id: image } }] }],
      })),
  } }));
  await page.goto(`/beta.html?iiif-content=${encodeURIComponent(manifestUrl)}`);
  const viewer = page.locator('#iiif-viewer');
  await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('Foldouts');
  await viewer.locator('[data-el="filmstrip"] [data-canvas-index="1"]').click();
  await expect.poll(() => viewer.locator('[data-el="osd-container"]').getAttribute('data-paged-spread')).toBe('2');
  await viewer.locator('[data-el="filmstrip"] [data-canvas-index="3"]').click();
  await expect.poll(() => viewer.locator('[data-el="osd-container"]').getAttribute('data-paged-spread')).toBe('1');
});

test('keeps a dated newspaper title collection browsable', async ({ page }) => {
  const titleUrl = 'https://example.test/newspaper-title';
  await page.route(titleUrl, (route) => route.fulfill({ json: {
    type: 'Collection', id: titleUrl, label: { de: ['Berliner Tageblatt'] },
    items: [
      { type: 'Manifest', id: 'https://example.test/issue-1',
        label: { de: ['1925-02-16'] }, navDate: '1925-02-16T00:00:00Z' },
      { type: 'Manifest', id: 'https://example.test/issue-2',
        label: { de: ['1925-03-13'] }, navDate: '1925-03-13T00:00:00Z' },
    ],
  } }));
  await page.goto(`/beta.html?iiif-content=${encodeURIComponent(titleUrl)}`);
  const browser = page.locator('#iiif-viewer [data-el="collection-browser"]');
  await expect(browser).toBeVisible();
  await expect(browser.locator('[data-collection-item="0"]')).toContainText('1925-02-16');
  await expect(browser.locator('[data-collection-item="1"]')).toContainText('1925-03-13');
  await expect(page.locator('#iiif-viewer [data-el="manifest-title"]')).toBeHidden();
});

test('shows Recipe 0117 manifest thumbnails in beta Info', async ({ page }) => {
  const manifestUrl = 'https://example.test/playbill';
  const thumbnailUrl = 'https://example.test/playbill-thumbnail.jpg';
  await page.route(manifestUrl, (route) => route.fulfill({ json: {
    type: 'Manifest', id: manifestUrl, label: { en: ['Playbill'] },
    thumbnail: [{ id: thumbnailUrl, type: 'Image' }],
    items: [{ type: 'Canvas', id: 'canvas', width: 100, height: 100,
      items: [{ items: [{ motivation: 'painting',
        body: { type: 'Image', id: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=' } }] }] }],
  } }));
  await page.route(thumbnailUrl, (route) => route.fulfill({
    contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64'),
  }));
  await page.goto(`/beta.html?iiif-content=${encodeURIComponent(manifestUrl)}`);
  await expect(page.locator('#iiif-viewer [data-el="sidebar-content"] img[src="https://example.test/playbill-thumbnail.jpg"]'))
    .toBeVisible();
});

test('draws an amber boundary for a newspaper article range', async ({ page }) => {
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
  const manifestUrl = 'https://example.test/newspaper';
  await page.route(manifestUrl, (route) => route.fulfill({ json: {
    type: 'Manifest',
    id: manifestUrl,
    label: { en: ['Newspaper'] },
    items: [{
      type: 'Canvas', id: 'https://example.test/canvas-1', width: 1634, height: 2402,
      items: [{ items: [{ motivation: 'painting', body: { type: 'Image', id: image } }] }],
    }],
    structures: [{
      type: 'Range', id: 'article-1', label: { en: ['Tagesneuigkeiten'] },
      items: [{ type: 'SpecificResource', source: 'https://example.test/canvas-1',
        selector: { type: 'FragmentSelector', value: 'xywh=553,1157,470,1103' } }],
    }],
  } }));
  const contentState = JSON.stringify({
    type: 'Canvas',
    id: 'https://example.test/canvas-1',
    partOf: [{ type: 'Manifest', id: manifestUrl }],
  });
  await page.goto(`/beta.html?iiif-content=${encodeURIComponent(contentState)}`);
  const viewer = page.locator('#iiif-viewer');
  await viewer.getByRole('tab', { name: 'Index' }).click();
  await viewer.locator('[data-xywh="553,1157,470,1103"]').first().click();
  const region = viewer.locator('[data-active-region="true"]');
  await expect(region).toBeVisible();
  await expect(region).toHaveCSS('border-top-width', '3px');
  await expect(region).toHaveCSS('border-top-color', 'rgb(245, 158, 11)');
});
