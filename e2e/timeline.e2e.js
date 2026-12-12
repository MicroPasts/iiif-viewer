import { expect, test } from '@playwright/test';

test('navigates dated collection members and canvases in chronological order', async ({ page }) => {
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
  const root = { type: 'Collection', id: 'https://example.test/series/', items: [
    { type: 'Manifest', id: '1987', label: { en: ['Map 1987'] }, navDate: '1987-01-01T00:00:00Z' },
    { type: 'Manifest', id: '1986', label: { en: ['Map 1986'] }, navDate: '1986-01-01T00:00:00Z' },
    { type: 'Manifest', id: 'undated', label: { en: ['Undated'] } },
  ] };
  const manifest = { type: 'Manifest', label: { en: ['Map 1986'] }, items: [
    { type: 'Canvas', id: 'late', label: { en: ['Later'], fr: ['Plus tard'] }, navDate: '1987-01-01T00:00:00Z' },
    { type: 'Canvas', id: 'early', label: { en: ['Earlier'], fr: ['Plus tot'] }, navDate: '1986-01-01T00:00:00Z' },
    { type: 'Canvas', id: 'none', label: { en: ['Undated page'] } },
  ].map((canvas) => ({ ...canvas, items: [{ items: [{ motivation: 'painting', body: { type: 'Image', id: image } }] }] })) };
  await page.route('https://example.test/series/**', (route) => route.fulfill({
    headers: { 'Access-Control-Allow-Origin': '*' },
    json: route.request().url().endsWith('/1986') ? manifest : root,
  }));
  await page.goto('/e2e/fixture.html?timeline');
  await page.evaluate(() => window.viewer.loadManifest('https://example.test/series/'));
  const browser = page.locator('[data-el="collection-browser"]');
  const timeline = browser.getByRole('region', { name: 'Collection timeline' });
  await expect(timeline.locator('button')).toHaveText(['1986-01-01T00:00:00ZMap 1986', '1987-01-01T00:00:00ZMap 1987']);
  await expect(browser.getByRole('button', { name: /Undated/ })).toBeVisible();
  await timeline.getByRole('button', { name: /Map 1986/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-el="manifest-title"]')).toHaveText('Map 1986');
  const toggle = page.getByRole('button', { name: 'Timeline', exact: true });
  await toggle.click();
  const canvasTimeline = page.getByRole('region', { name: 'Canvas timeline' });
  await expect(canvasTimeline.locator('button')).toHaveText(['1986-01-01T00:00:00ZEarlier', '1987-01-01T00:00:00ZLater']);
  await canvasTimeline.getByRole('button', { name: /Earlier/ }).click();
  await expect.poll(() => page.evaluate(() => window.viewer.state.canvasIndex)).toBe(1);
  await expect(canvasTimeline.getByRole('button', { name: /Earlier/ })).toHaveAttribute('aria-current', 'true');
  await page.evaluate(() => window.viewer.goToCanvas(0));
  await expect(canvasTimeline.getByRole('button', { name: /Later/ })).toHaveAttribute('aria-current', 'true');
  await page.evaluate(() => window.viewer.setLanguage('fr'));
  await expect(canvasTimeline).toContainText('Plus tot');
  await page.getByRole('button', { name: 'Dark mode' }).click();
  await expect(canvasTimeline).toBeVisible();
  await canvasTimeline.getByRole('button', { name: /Plus tot/ }).focus();
  await page.keyboard.press('Escape');
  await expect(canvasTimeline).toBeHidden();
  await expect(toggle).toBeFocused();
});

test('demo opens the cookbook-shaped collection timeline', async ({ page }) => {
  await page.route('https://iiif.io/api/cookbook/recipe/0230-navdate/navdate-collection.json', (route) =>
    route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: {
      type: 'Collection', label: { en: ['Maps'] }, items: [
        { type: 'Manifest', id: 'https://example.test/1987', label: { en: ['1987 map'] }, navDate: '1987-01-01T00:00:00Z' },
        { type: 'Manifest', id: 'https://example.test/1986', label: { en: ['1986 map'] }, navDate: '1986-01-01T00:00:00Z' },
      ],
    } }));
  await page.route('https://example.test/1986', (route) => route.fulfill({
    headers: { 'Access-Control-Allow-Origin': '*' },
    json: { type: 'Manifest', id: 'https://example.test/1986', label: { en: ['1986 map'] }, navDate: '1986-01-01T00:00:00Z', items: [{
      type: 'Canvas', id: 'https://example.test/1986/canvas', label: { en: ['1986 canvas'] },
      width: 1, height: 1,
      items: [{ type: 'AnnotationPage', items: [{ type: 'Annotation', motivation: 'painting',
        target: 'https://example.test/1986/canvas', body: { type: 'Image', id: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=' } }] }],
    }] },
  }));
  await page.route('https://example.test/1987', (route) => route.fulfill({
    headers: { 'Access-Control-Allow-Origin': '*' },
    json: { type: 'Manifest', id: 'https://example.test/1987', label: { en: ['1987 map'] }, navDate: '1987-01-01T00:00:00Z', items: [{
      type: 'Canvas', id: 'https://example.test/1987/canvas', label: { en: ['1987 canvas'] },
      width: 1, height: 1,
      items: [{ type: 'AnnotationPage', items: [{ type: 'Annotation', motivation: 'painting',
        target: 'https://example.test/1987/canvas', body: { type: 'Image', id: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=' } }] }],
    }] },
  }));
  await page.goto('/examples.html?example=example-timeline');
  await expect(page.locator('#example-timeline [data-el="manifest-title"]')).toContainText('1986 map');
  await expect(page.locator('#example-timeline [data-action="toggle-collection"]')).toBeVisible();
  await expect(page.locator('#example-timeline [data-el="collection-browser"]')).toBeVisible();
  const timeline = page.locator('#example-timeline').getByRole('region', { name: 'Collection timeline' });
  await expect(timeline.locator('button')).toHaveText(['1986-01-01T00:00:00Z1986 map', '1987-01-01T00:00:00Z1987 map']);
});

test('scrubber navigates canvases and stays separate from viewport controls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/e2e/fixture.html?scrubber');
  await page.evaluate(async () => {
    const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
    const canvas = (id, label, navDate) => ({ type: 'Canvas', id, label: { en: [label] }, navDate,
      items: [{ items: [{ motivation: 'painting', body: { type: 'Image', id: image } }] }] });
    await window.viewer.setManifest({ type: 'Manifest', items: [
      canvas('later', 'Later', '2000-01-01T00:00:00Z'),
      canvas('early', 'Earlier', '1990-01-01T00:00:00Z'),
      canvas('undated', 'Undated', null),
    ] });
  });
  const toggle = page.getByRole('button', { name: 'Timeline', exact: true });
  await toggle.click();
  const panel = page.getByRole('region', { name: 'Canvas timeline' });
  const slider = panel.getByRole('slider', { name: 'Dated canvas timeline' });
  await expect(slider).toHaveAttribute('aria-valuetext', /Later.*2000/);
  const boxes = await Promise.all([
    panel.boundingBox(),
    page.locator('[data-el="osd-container"]').boundingBox(),
    page.locator('[data-el="pager-controls"]').boundingBox(),
  ]);
  expect(boxes[0].y).toBeGreaterThan(boxes[1].y);
  expect(boxes[0].y + boxes[0].height).toBeLessThanOrEqual(boxes[1].y + boxes[1].height);
  expect(boxes[2].y + boxes[2].height).toBeLessThanOrEqual(boxes[0].y);
  await slider.focus();
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => page.evaluate(() => window.viewer.state.canvasIndex)).toBe(1);
  await expect(slider).toHaveAttribute('aria-valuetext', /Earlier.*1990/);
  await page.evaluate(() => window.viewer.goToCanvas(2));
  await expect(slider).toHaveAttribute('aria-valuetext', /no valid navDate/);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => page.evaluate(() => window.viewer.state.canvasIndex)).toBe(1);
  await page.getByRole('button', { name: 'Dark mode' }).click();
  await expect(panel).toBeVisible();
  await slider.focus();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
});

test('scrubber demo opens a dated canvas timeline', async ({ page }) => {
  await page.goto('/examples.html?example=example-timeline-scrubber');
  const viewer = page.locator('#example-timeline-scrubber');
  await viewer.getByRole('button', { name: 'Timeline', exact: true }).click();
  const slider = viewer.getByRole('slider', { name: 'Dated canvas timeline' });
  await expect(slider).toHaveAttribute('aria-valuetext', /Illustrative date 1987/);
  await slider.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(slider).toHaveAttribute('aria-valuetext', /Illustrative date 1986/);
});

test('scrubber remains below media controls in comparison mode and retains the collection timeline', async ({ page }) => {
  await page.goto('/e2e/fixture.html?scrubber&sideBySide');
  await page.evaluate(async () => {
    await window.viewer.setManifest({ type: 'Collection', label: { en: ['Series'] }, items: [
      { type: 'Manifest', label: { en: ['Volume'] }, navDate: '2000-01-01T00:00:00Z', items: [
        { type: 'Canvas', id: 'video', label: { en: ['Video'] }, navDate: '2000-01-01T00:00:00Z',
          items: [{ items: [{ motivation: 'painting', body: { type: 'Video', id: 'https://example.test/video.mp4', format: 'video/mp4' } }] }] },
        { type: 'Canvas', id: 'page', label: { en: ['Page'] }, navDate: '2001-01-01T00:00:00Z' },
      ] },
    ] });
  });
  await expect(page.locator('[data-el="manifest-title"]')).toHaveText('Volume');
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  await page.getByRole('button', { name: 'Timeline', exact: true }).click();
  const collectionTimeline = page.getByRole('region', { name: 'Collection timeline' });
  await expect(collectionTimeline.getByRole('slider', { name: 'Dated collection timeline' })).toHaveAttribute('aria-valuetext', /Volume/);
  const panel = page.getByRole('region', { name: 'Canvas timeline' });
  const controls = page.locator('[data-el="primary-pane"] .iiif-media-controls');
  await expect(controls).toBeVisible();
  const [panelBox, controlsBox, primaryBox] = await Promise.all([
    page.getByRole('region', { name: 'Timeline', exact: true }).boundingBox(), controls.boundingBox(), page.locator('[data-el="primary-pane"]').boundingBox(),
  ]);
  expect(controlsBox.y + controlsBox.height).toBeLessThanOrEqual(panelBox.y);
  expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(primaryBox.x + primaryBox.width + 1);
  await page.getByRole('button', { name: 'Collections', exact: true }).click();
  await expect(page.getByRole('button', { name: /Volume/ })).toBeVisible();
});

test('Wellcome-style collection scrubber opens the selected issue automatically', async ({ page }) => {
  const collectionUrl = 'https://iiif.wellcomecollection.org/presentation/b19974760_1';
  const collection = { type: 'Collection', id: collectionUrl, label: { en: ['Volume 1, 1859'] }, items: [
    { type: 'Manifest', id: `${collectionUrl}_0004`, label: { en: ['15. September 1859'] }, navDate: '1859-09-15T12:00:00.0000000Z' },
    { type: 'Manifest', id: `${collectionUrl}_0007`, label: { en: ['15. October 1859'] }, navDate: '1859-10-15T12:00:00.0000000Z' },
  ] };
  let memberRequests = 0;
  await page.route('https://iiif.wellcomecollection.org/presentation/**', (route) => {
    const isCollection = route.request().url() === collectionUrl;
    if (!isCollection) memberRequests++;
    return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: isCollection ? collection : {
      type: 'Manifest', label: { en: [route.request().url().endsWith('_0004') ? 'September issue' : 'October issue'] },
      items: [{ type: 'Canvas', id: 'page' }, { type: 'Canvas', id: 'page2' }],
    } });
  });
  await page.goto('/examples.html?example=example-wellcome-timeline');
  const viewer = page.locator('#example-wellcome-timeline');
  await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('September issue');
  await expect(viewer.locator('[data-el="canvas-counter"]')).toHaveText('1 / 2');
  await expect(viewer.locator('[data-el="collection-browser"]')).toBeHidden();
  expect(memberRequests).toBe(1);
  await viewer.getByRole('button', { name: 'Timeline', exact: true }).click();
  const timeline = viewer.getByRole('region', { name: 'Collection timeline' });
  const slider = timeline.getByRole('slider', { name: 'Dated collection timeline' });
  await expect(slider).toHaveAttribute('aria-valuetext', /Sep 15, 1859, 12:00 UTC/);
  await expect(timeline.locator('.iiif-timeline-scrubber-markers span')).toHaveCount(2);
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await expect(slider).toHaveAttribute('aria-valuetext', /Oct 15, 1859, 12:00 UTC/);
  await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('October issue');
  expect(memberRequests).toBe(2);
  await expect(viewer.locator('[data-el="canvas-counter"]')).toHaveText('1 / 2');
  await expect(slider).toHaveAttribute('aria-valuetext', /Oct 15, 1859/);
  await viewer.getByRole('button', { name: 'Close timeline' }).click();
  await expect(timeline).toBeHidden();
  await expect(viewer.getByRole('button', { name: 'Timeline', exact: true })).toBeFocused();
});

test('scrubs historical dates in chronological order with pointer and keyboard', async ({ page }) => {
  await page.goto('/e2e/fixture.html?scrubber');
  await page.evaluate(async () => window.viewer.setManifest({ type: 'Manifest', items: [
    { type: 'Canvas', id: 'modern', label: { en: ['Modern'] }, navDate: '2000-01-01T10:00:00+02:00' },
    { type: 'Canvas', id: 'ancient', label: { en: ['Ancient'] }, navDate: '44 BCE' },
    { type: 'Canvas', id: 'roman', label: { en: ['Roman'] }, navDate: '-0043-03-15T12:30:00Z' },
  ] }));
  await page.getByRole('button', { name: 'Timeline', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Canvas timeline' });
  const slider = panel.getByRole('slider');
  await expect(slider).toHaveAttribute('aria-valuetext', /Modern.*10:00 UTC\+02:00/);
  const bounds = await slider.boundingBox();
  await page.mouse.click(bounds.x + 8, bounds.y + bounds.height / 2);
  await expect(slider).toHaveAttribute('aria-valuetext', /Ancient.*44 BC/);
  await expect.poll(() => page.evaluate(() => window.viewer.state.canvasIndex)).toBe(1);
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await expect(slider).toHaveAttribute('aria-valuetext', /Roman.*44 BC.*12:30 UTC/);
  await expect.poll(() => page.evaluate(() => window.viewer.state.canvasIndex)).toBe(2);
});
