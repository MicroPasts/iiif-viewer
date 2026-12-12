import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/fixture.html');
  await page.evaluate(() => {
    const Viewer = window.viewer.constructor;
    window.viewer.destroy();
    const image = (color, width = 100) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = width;
      canvas.getContext('2d').fillStyle = color;
      canvas.getContext('2d').fillRect(0, 0, width, width);
      return canvas.toDataURL();
    };
    const red = image('red');
    const blue = image('blue');
    const green = image('green');
    window.viewer = new Viewer('#viewer', {
      showSidebar: false,
      physicalRuler: true,
      layersCurtain: true,
      measurement: true,
      manifest: {
        type: 'Manifest', label: { en: ['Inspection'] },
        items: [
          {
            id: 'one', type: 'Canvas', width: 100, height: 100,
            physicalDimensions: { profile: 'http://iiif.io/api/annex/extensions/physdim', physicalScale: 0.1, physicalUnits: 'mm' },
            items: [{ items: [{ motivation: 'painting', target: 'one', body: { type: 'Choice', items: [
              { type: 'Image', id: red, label: { en: ['Red'] } },
              { type: 'Image', id: blue, label: { en: ['Blue'] } },
            ] } }] }],
          },
          {
            id: 'two', type: 'Canvas', width: 100, height: 100, label: { en: ['Green canvas'] },
            items: [{ items: [{ motivation: 'painting', target: 'two', body: { type: 'Image', id: green } }] }],
          },
          {
            id: 'three', type: 'Canvas', width: 80, height: 80, label: { en: ['Wrong size'] },
            items: [{ items: [{ motivation: 'painting', target: 'three', body: { type: 'Image', id: image('black', 80) } }] }],
          },
        ],
      },
    });

  });
  await expect.poll(() => page.evaluate(() => window.viewer.osdController.osd.world.getItemCount())).toBe(2);
});

test('measures image geometry, follows the viewport and retains results per canvas', async ({ page }) => {
  await page.locator('[data-inspect="measurement"]').click();
  const clickImage = async (x, y) => {
    const point = await page.evaluate(({ x, y }) => {
      const osd = window.viewer.osdController.osd;
      const point = osd.world.getItemAt(0).getContentSize().times(0);
      point.x = x;
      point.y = y;
      const screen = osd.world.getItemAt(0).imageToViewerElementCoordinates(point);
      const bounds = osd.element.getBoundingClientRect();
      return { x: bounds.left + screen.x, y: bounds.top + screen.y };
    }, { x, y });
    await page.mouse.click(point.x, point.y);
  };
  await page.locator('[data-inspect="measurement-start"]').click();
  await clickImage(60, 40);
  await clickImage(90, 40);
  await expect(page.locator('[data-inspect="measurement-list"]')).toContainText('Line 1: 3 mm');
  await page.locator('[data-inspect="measurement-type"]').selectOption('polyline');
  await page.locator('[data-inspect="measurement-start"]').click();
  await clickImage(60, 40);
  await clickImage(90, 40);
  await clickImage(90, 80);
  await page.locator('[data-inspect="measurement-finish"]').click();
  await expect(page.locator('[data-inspect="measurement-list"]')).toContainText('Polyline 2: 7 mm');
  await page.locator('[data-inspect="measurement-type"]').selectOption('area');
  await page.locator('[data-inspect="measurement-start"]').click();
  await clickImage(60, 40);
  await clickImage(90, 40);
  await clickImage(90, 80);
  await page.locator('[data-inspect="measurement-finish"]').click();
  await expect(page.locator('[data-inspect="measurement-list"]')).toContainText('Area 3: 6 mm²');
  const path = page.locator('[data-inspect="measurement-drawing"] polygon');
  const before = await path.getAttribute('points');
  await page.locator('[data-action="rotate"]').click();
  await expect.poll(() => path.getAttribute('points')).not.toBe(before);
  await page.locator('[data-inspect="ruler"]').click();
  await page.locator('[data-inspect="scale"]').fill('0.2');
  await page.locator('[data-inspect="apply-scale"]').click();
  await page.locator('[data-inspect="measurement"]').click();
  await expect(page.locator('[data-inspect="measurement-list"]')).toContainText('Area 3: 24 mm²');
  await page.locator('[data-action="next-canvas"]').click();
  await expect(page.locator('[data-inspect="measurement-list"]')).toBeEmpty();
  await page.locator('[data-action="prev-canvas"]').click();
  await expect(page.locator('[data-inspect="measurement-list"]')).toContainText('Area 3: 24 mm²');
  await page.locator('[data-measurement-remove="1"]').click();
  await expect(page.locator('[data-inspect="measurement-list"]')).not.toContainText('Polyline');
  await page.locator('[data-inspect="measurement-clear"]').click();
  await expect(page.locator('[data-inspect="measurement-list"]')).toBeEmpty();
});

test('enables measurement independently for a Presentation 2 canvas without calibration', async ({ page }) => {
  await page.evaluate(async () => {
    const image = window.viewer.state.rawManifest.items[0].items[0].items[0].body.items[0].id;
    window.viewer.setInspectionTools({ physicalRuler: false, layersCurtain: false, measurement: true });
    await window.viewer.setManifest({
      '@context': 'http://iiif.io/api/presentation/2/context.json',
      '@id': 'https://example.test/manifest', '@type': 'sc:Manifest', label: 'V2',
      sequences: [{ '@type': 'sc:Sequence', canvases: [{
        '@id': 'https://example.test/canvas', '@type': 'sc:Canvas', label: 'Page', width: 100, height: 100,
        images: [{ '@type': 'oa:Annotation', motivation: 'sc:painting', on: 'https://example.test/canvas',
          resource: { '@id': image, '@type': 'dctypes:Image', format: 'image/png' } }],
      }] }],
    });
  });
  await expect.poll(() => page.evaluate(() => window.viewer.inspectionTools.base !== null)).toBe(true);
  await expect(page.locator('[data-inspect="ruler"]')).toHaveCount(0);
  await page.locator('[data-inspect="measurement"]').click();
  await page.locator('[data-inspect="measurement-start"]').click();
  for (const x of [60, 90]) {
    const point = await page.evaluate((x) => {
      const osd = window.viewer.osdController.osd;
      const point = osd.world.getItemAt(0).getContentSize().times(0);
      point.x = x;
      point.y = 50;
      const screen = osd.world.getItemAt(0).imageToViewerElementCoordinates(point);
      const bounds = osd.element.getBoundingClientRect();
      return { x: bounds.left + screen.x, y: bounds.top + screen.y };
    }, x);
    await page.mouse.click(point.x, point.y);
  }
  await expect(page.locator('[data-inspect="measurement-list"]')).toContainText('Line 1: 30 px');
  await page.evaluate(() => window.viewer.setInspectionTools({ measurement: false }));
  await expect(page.locator('[data-inspect="measurement"]')).toHaveCount(0);
});

test('0326 shows a layer annotation indicator and activates its hidden X-ray layer', async ({ page }) => {
  await page.goto('/e2e/fixture.html');
  await page.evaluate(async () => {
    window.viewer.setInspectionTools({ physicalRuler: false, layersCurtain: true, measurement: false });
    const makeImage = (color) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 100;
      const context = canvas.getContext('2d');
      context.fillStyle = color;
      context.fillRect(0, 0, 100, 100);
      return canvas.toDataURL();
    };
    const natural = makeImage('#dc2626');
    const xray = makeImage('#2563eb');
    await window.viewer.setManifest({
      type: 'Manifest', id: 'https://example.test/0326', label: { en: ['Layer annotation'] },
      items: [{
        type: 'Canvas', id: 'canvas', width: 100, height: 100,
        items: [{ items: [{
          motivation: 'painting',
          body: { type: 'Choice', items: [
            { type: 'Image', id: natural, label: { en: ['Natural'] } },
            { type: 'Image', id: xray, label: { en: ['X-ray'] },
              annotations: [{ type: 'AnnotationPage', items: [{
                type: 'Annotation', motivation: 'tagging',
                body: { type: 'TextualBody', value: 'A group of skulls.' },
                target: { type: 'SpecificResource', source: 'xray-service',
                  selector: { type: 'ImageApiSelector', region: '10,20,30,40' } },
              }] }] },
          ] },
        }] }],
      }],
    });
  });
  await page.locator('[data-inspect="curtain"]').click();
  await expect(page.locator('[data-layer-visibility="0"]')).toBeVisible();
  await expect(page.locator('.iiif-inspection-layer-annotations')).toHaveAttribute('aria-label', 'This layer has 1 annotations');
  await page.getByRole('tab', { name: 'Notes' }).click();
  await expect(page.getByText('A group of skulls.')).toBeVisible();
  await expect(page.locator('[data-active-layer-annotation="true"]')).toBeVisible();
  await page.getByRole('button', { name: 'Show annotation layer' }).click();
  await expect(page.locator('[data-layer-visibility="0"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-active-layer-annotation="true"]')).toBeVisible();
  await expect(page.locator('[data-active-layer-annotation="true"]')).toHaveCSS('border-top-width', '2px');
  await expect(page.locator('[data-active-layer-annotation="true"]')).toHaveCSS('border-top-color', 'rgb(245, 158, 11)');
  await expect(page.locator('[data-active-layer-annotation="true"]')).toHaveCSS('background-color', 'rgba(245, 158, 11, 0.22)');
  await page.screenshot({ path: 'test-results/0326-xray-annotation.png', fullPage: true });
  await page.getByRole('button', { name: 'Show base image' }).click();
  await expect(page.locator('[data-layer-visibility="0"]')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('[data-active-layer-annotation="true"]')).toBeVisible();
  await page.screenshot({ path: 'test-results/0326-base-restored.png', fullPage: true });
});

test('compares same-canvas layers and matching canvases, clips and resets on navigation', async ({ page }) => {
  await page.locator('[data-inspect="curtain"]').click();
  await expect(page.locator('[data-inspect="compare"] option')).toHaveCount(2);
  await expect(page.locator('[data-inspect="layers"]')).toContainText('Blue');
  await page.locator('[data-layer-visibility="0"]').click();
  await page.locator('[data-layer-clip="0"]').fill('40');
  await expect.poll(() => page.evaluate(() => {
    const clip = window.viewer.osdController.osd.world.getItemAt(1).getClip();
    return [clip.width, clip.height];
  })).toEqual([40, 100]);
  const sampleColors = () => page.evaluate(() => {
    const viewer = window.viewer.osdController.osd;
    const item = viewer.world.getItemAt(0);
    const canvas = viewer.drawer.canvas;
    const context = canvas.getContext('2d');
    if (!context) return null;
    const sample = (x) => {
      const point = item.getContentSize().times(0);
      point.x = x;
      point.y = 50;
      const position = item.imageToViewerElementCoordinates(point);
      return [...context.getImageData(
        Math.round(position.x * canvas.width / canvas.clientWidth),
        Math.round(position.y * canvas.height / canvas.clientHeight), 1, 1).data].slice(0, 3);
    };
    return [sample(25), sample(75)];
  });
  await expect.poll(sampleColors).toEqual([[0, 0, 255], [255, 0, 0]]);
  await page.locator('[data-layer-clip="0"]').fill('0');
  await expect.poll(sampleColors).toEqual([[255, 0, 0], [255, 0, 0]]);
  await page.locator('[data-layer-clip="0"]').fill('100');
  await expect.poll(sampleColors).toEqual([[0, 0, 255], [0, 0, 255]]);
  await page.locator('[data-layer-clip="0"]').fill('40');
  await page.locator('[data-inspect="orientation"]').selectOption('horizontal');
  await expect.poll(() => page.evaluate(() => {
    const clip = window.viewer.osdController.osd.world.getItemAt(1).getClip();
    return [clip.width, clip.height];
  })).toEqual([100, 40]);
  await page.locator('[data-inspect="compare"]').selectOption('1');
  await expect.poll(() => page.evaluate(() => window.viewer.osdController.osd.world.getItemCount())).toBe(3);
  await expect(page.locator('[data-inspect="layers"]')).toContainText('Green canvas');
  await page.locator('[data-layer-visibility="1"]').click();
  expect(await page.evaluate(() => window.viewer.osdController.osd.world.getItemAt(2).getOpacity())).toBe(1);
  await page.locator('[data-layer-visibility="1"]').click();
  expect(await page.evaluate(() => window.viewer.osdController.osd.world.getItemAt(2).getOpacity())).toBe(0);
  await page.locator('[data-action="next-canvas"]').click();
  await expect.poll(() => page.evaluate(() => window.viewer.osdController.osd.world.getItemCount())).toBe(1);
  await expect(page.locator('[data-inspect="compare"]')).toHaveValue('');
});

test('uses metadata, direct calibration and a drawn calibration line', async ({ page }) => {
  await page.locator('[data-inspect="ruler"]').click();
  await expect(page.locator('[data-inspect="scale-status"]')).toContainText('0.1 mm per image pixel');
  const ruler = page.locator('[data-inspect="ruler-display"]');
  await expect(ruler).toBeVisible();
  const assertRulerIsAccurate = async () => {
    const result = await page.evaluate(() => {
      const item = window.viewer.osdController.osd.world.getItemAt(0);
      const zero = item.getContentSize().times(0);
      const one = item.getContentSize().times(0);
      one.x = 1;
      const a = item.imageToViewerElementCoordinates(zero);
      const b = item.imageToViewerElementCoordinates(one);
      const display = window.viewer.shadowRoot.querySelector('[data-inspect="ruler-display"]');
      return {
        screenPixelsPerImagePixel: Math.hypot(b.x - a.x, b.y - a.y),
        width: parseFloat(display.style.width),
        millimeters: parseFloat(display.textContent),
        scale: window.viewer.inspectionTools.millimetersPerPixel,
      };
    });

    expect(result.width, JSON.stringify(result)).toBeGreaterThan(0);
    expect(result.screenPixelsPerImagePixel, JSON.stringify(result)).toBeGreaterThan(0);
    expect(result.width * result.scale / result.screenPixelsPerImagePixel).toBeCloseTo(result.millimeters, 3);
  };
  await assertRulerIsAccurate();
  await page.locator('[data-inspect="curtain"]').click();
  await expect(ruler).toBeVisible();
  await page.locator('[data-inspect="ruler"]').click();
  await page.locator('[data-action="zoom-in"]').click();
  await expect.poll(() => page.evaluate(() => {
    const viewport = window.viewer.osdController.osd.viewport;
    return Math.abs(viewport.getZoom() - viewport.getZoom(true));
  })).toBeLessThan(0.00001);
  await assertRulerIsAccurate();
  await page.locator('[data-inspect="scale"]').fill('0.5');
  await page.locator('[data-inspect="apply-scale"]').click();
  await expect(page.locator('[data-inspect="scale-status"]')).toContainText('0.5 mm');
  await assertRulerIsAccurate();
  await page.locator('[data-inspect="draw"]').click();
  const box = await page.locator('[data-inspect="drawing"]').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 50, box.y + box.height / 2);
  await page.mouse.up();
  await expect(page.locator('[data-inspect="scale-status"]')).toContainText('image pixels');
  const linePixels = await page.evaluate(() => window.viewer.inspectionTools.linePixels);
  const expectedPixels = await page.evaluate(() => {
    const item = window.viewer.osdController.osd.world.getItemAt(0);
    const a = item.getContentSize().times(0);
    const b = item.getContentSize().times(0);
    b.x = 1;
    const first = item.imageToViewerElementCoordinates(a);
    const second = item.imageToViewerElementCoordinates(b);
    return 50 / Math.hypot(second.x - first.x, second.y - first.y);
  });
  expect(linePixels).toBeCloseTo(expectedPixels, 2);
  await page.locator('[data-inspect="line-length"]').fill('20');
  await page.locator('[data-inspect="apply-line"]').click();
  expect(await page.evaluate(() => window.viewer.inspectionTools.millimetersPerPixel)).toBeCloseTo(20 / linePixels);
  await assertRulerIsAccurate();
  await page.locator('[data-inspect="reset-scale"]').click();
  await expect(page.locator('[data-inspect="scale-status"]')).toContainText('0.1 mm per image pixel');
});

test('compares reference objects at the calibrated image scale', async ({ page }) => {
  await page.locator('[data-inspect="ruler"]').click();
  const scale = await page.evaluate(() => {
    const item = window.viewer.osdController.osd.world.getItemAt(0);
    const origin = item.getContentSize().times(0);
    const one = item.getContentSize().times(0);
    one.x = 1;
    const a = item.imageToViewerElementCoordinates(origin);
    const b = item.imageToViewerElementCoordinates(one);
    return Math.hypot(b.x - a.x, b.y - a.y) / 2;
  });
  await page.locator('[data-inspect="scale"]').fill(String(scale));
  await page.locator('[data-inspect="apply-scale"]').click();
  await page.locator('[data-inspect="hide-ruler-settings"]').click();
  await expect(page.locator('[data-inspect-panel="ruler"]')).toBeHidden();
  const toggle = page.locator('[data-inspect="reference-toggle"]');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const reference = page.locator('[data-inspect="reference-display"]');
  const shape = page.locator('[data-inspect="reference-shape"]');
  await expect(reference).toBeVisible();
  await expect(shape).toBeVisible();
  expect(Number(await shape.getAttribute('width'))).toBeCloseTo(101);
  expect(Number(await shape.getAttribute('height'))).toBeCloseTo(29);
  await page.locator('[data-action="zoom-in"]').click();
  await expect.poll(async () => Number(await shape.getAttribute('width'))).toBeGreaterThan(101);
  await page.locator('[data-reference-object="a4"]').click();
  await expect(page.locator('[data-reference-object="a4"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(shape).toBeHidden();
  await expect(reference).toContainText('Zoom out');
  await toggle.click();
  await expect(reference).toBeHidden();
  await expect(page.locator('[data-inspect="ruler-display"]')).toBeVisible();
  await toggle.click();
  await expect(reference).toContainText('A4 sheet');
  await page.locator('[data-action="next-canvas"]').click();
  await expect(reference).toBeHidden();
  await expect(page.locator('[data-inspect="ruler-display"]')).toBeHidden();
});
