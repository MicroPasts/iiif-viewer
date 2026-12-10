import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  const manifest = {
    type: 'Manifest', id: 'https://example.test/manifest', label: { en: ['Demo'] },
    items: [{ type: 'Canvas', id: 'canvas', items: [{ items: [
      { motivation: 'painting', body: { type: 'Image', id: 'image.jpg' } },
    ] }] }],
  };
  await page.route('https://iiif.vam.ac.uk/collections/O24955/manifest.json', (route) => route.fulfill({ json: manifest }));
  await page.route('**/examples/caryatid-manifest.json', (route) => route.fulfill({ json: manifest }));
});

for (const width of [1280, 375]) {
  test(`navigates the gallery and a focused example at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    const mainLogo = page.locator('#iiif-viewer [data-el="toolbar-logo"]');
    await expect(mainLogo).toBeVisible();
    await expect(mainLogo).toHaveAttribute('alt', 'MicroPasts');
    await expect.poll(() => mainLogo.evaluate((image) => image.naturalWidth)).toBe(122);
    await expect(mainLogo.locator('xpath=following-sibling::*[1]')).toHaveText('IIIF Viewer');
    const logoBox = await mainLogo.boundingBox();
    const badgeBox = await mainLogo.locator('xpath=following-sibling::*[1]').boundingBox();
    expect(logoBox.x + logoBox.width).toBeLessThanOrEqual(badgeBox.x);
    await expect(page.getByRole('group', { name: 'Sample manifests' }).getByRole('button', { name: /V&A/ }))
      .toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Dark mode' }).first().click();
    await page.getByRole('link', { name: 'Browse the examples gallery' }).click();
    for (const title of ['Explore content', 'Inspect and compare', 'Configure the viewer', 'Integrate']) {
      await expect(page.getByRole('heading', { name: title })).toBeVisible();
    }

    await expect(page.locator('[data-el="viewer-root"]')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    await page.getByRole('link', { name: /Measure an image/ }).click();
    await expect(page).toHaveURL(/example=example-measurement/);
    const viewer = page.locator('#example-measurement');
    await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('Demo');
    await expect(page.locator('[data-el="viewer-root"]')).toHaveCount(1);
    await expect(viewer.locator('[data-action="toggle-theme"]')).toHaveAttribute('aria-pressed', 'false');
    await page.getByText('Show example code').click();
    await expect(page.getByRole('button', { name: 'Copy code' })).toBeVisible();
    const summary = page.locator('#example-measurement').locator('..').locator('..').locator(':scope > summary');
    await summary.click();
    await expect(viewer.locator('[data-el="viewer-root"]')).toHaveCount(0);
    await summary.click();
    await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('Demo');
    await page.getByRole('link', { name: 'All examples' }).click();
    await expect(page.getByRole('heading', { name: 'Examples gallery' })).toBeVisible();
  });
}

test('homepage advertises Cookbook compliance coverage', async ({ page }) => {
  await page.goto('/');
  const summary = page.getByLabel('IIIF Cookbook compliance summary');
  await expect(summary).toContainText('Compliant 76');
  await expect(summary).toContainText('Partial 0');
  await expect(summary).toContainText('Missing 0');
  await expect(summary.getByRole('link', { name: /Explore all recipes/ })).toHaveAttribute(
    'href', './examples.html?section=cookbook');
});

test('demo accepts an external iiif_manifest parameter', async ({ page }) => {
  const external = 'https://example.test/external-manifest';
  const manifest = {
    type: 'Manifest', id: external, label: { en: ['External demo manifest'] },
    items: [{ type: 'Canvas', id: 'canvas', items: [{ items: [
      { motivation: 'painting', body: { type: 'Image', id: 'image.jpg' } },
    ] }] }],
  };
  await page.route(external, (route) => route.fulfill({ json: manifest }));
  await page.goto(`/?iiif_manifest=${encodeURIComponent(external)}`);
  await expect(page.locator('#iiif-viewer [data-el="manifest-title"]')).toHaveText('External demo manifest');
  await expect(page.getByRole('heading', { name: 'External IIIF resource' })).toBeVisible();
  await expect(page.locator('[data-preset][aria-pressed="true"]')).toHaveCount(0);
});

test('configuration playground combines options and updates its code', async ({ page }) => {
  await page.goto('/examples.html?example=example-configuration');
  const viewer = page.locator('#example-configuration');
  await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('Demo');
  await page.getByLabel('Show URL bar').uncheck();
  await expect(viewer.locator('[data-el="url-input"]')).toHaveCount(0);
  await page.getByLabel('Allow manifest drops').uncheck();
  await page.getByLabel('Start with Info open').uncheck();
  await expect(viewer.locator('[data-el="sidebar"]')).toBeHidden();
  await page.getByText('Show example code').click();
  await expect(viewer.locator('..').locator('pre')).toContainText('allowManifestDrop: false');
  await expect(page.locator('[data-el="viewer-root"]')).toHaveCount(1);
});

test('cookbook examples use an accessible grouped and filterable menu', async ({ page }) => {
  await page.route('https://iiif.io/api/cookbook/recipe/0561-text-on-image/manifest.json', (route) =>
    route.fulfill({ json: {
      type: 'Manifest', id: 'https://example.test/manifest', label: { en: ['Visible text'] },
      items: [{ type: 'Canvas', id: 'canvas', width: 100, height: 100,
        items: [{ items: [{ motivation: 'painting', body: { type: 'Image', id: 'image.jpg' } }] }] }],
    } }));
  await page.goto('/examples.html?example=example-cookbook-0561-text-on-image&section=cookbook');

  const navigation = page.getByRole('navigation', { name: 'Example selection' });
  await expect(navigation.locator('[data-example-category]')).toHaveCount(7);
  await expect(navigation.locator('[data-example-category][open]')).toHaveCount(1);
  await expect(navigation.locator('summary').filter({ hasText: 'Content State, text & 3D' })).toBeVisible();
  await expect(navigation.getByLabel('Compliance status legend')).toBeVisible();
  await expect(navigation.getByLabel('Compliance status legend')).toContainText('Compliant 76');
  await expect(navigation.getByLabel('Compliance status legend')).toContainText('Partial 0');
  await expect(navigation.getByLabel('Compliance status legend')).toContainText('Missing 0');
  await expect(navigation.getByRole('button', { name: /0561.*Compliant/ })).toContainText('Compliant');
  await navigation.getByLabel('Filter examples').fill('0434');
  await expect(navigation.getByRole('button', { name: /0434/ })).toBeVisible();
  await expect(navigation.getByRole('button', { name: /0561/ })).toBeHidden();
  await expect(navigation.getByRole('status')).toContainText('1 example match 0434');
  await navigation.getByRole('button', { name: /0434/ }).click();
  await expect(page).toHaveURL(/example=example-cookbook-0434-choice-av/);
});

for (const width of [1280, 375]) {
  test(`shows the supplied logo in the configuration playground at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/examples.html?example=example-configuration');
    const viewer = page.locator('#example-configuration');
    const logo = viewer.locator('[data-el="toolbar-logo"]');
    await expect(logo).toHaveCount(0);
    await page.getByLabel('Show example toolbar logo').check();
    await expect(logo).toBeVisible();
    await expect(logo).toHaveAttribute('alt', 'MicroPasts');
    await expect.poll(() => logo.evaluate((image) => image.naturalWidth)).toBe(122);
    const bounds = await logo.boundingBox();
    expect(bounds.width).toBeLessThanOrEqual(120);
    expect(bounds.height).toBeLessThanOrEqual(32);
    expect(bounds.width / bounds.height).toBeCloseTo(122 / 119, 1);
    await page.getByText('Show example code').click();
    await expect(viewer.locator('..').locator('pre')).toContainText('logo: {"src":"./examples/images/MP_SOCIALMEDIA.webp","alt":"MicroPasts"}');
    await page.locator('#demo-theme').click();
    await expect(logo).toBeVisible();
    await page.getByLabel('Show example toolbar logo').uncheck();
    await expect(logo).toHaveCount(0);
    await expect(viewer.locator('..').locator('pre')).not.toContainText('logo:');
  });
}

test('configuration playground applies live tools and colours and restarts for other options', async ({ page }) => {
  let requests = 0;
  await page.route('**/examples/caryatid-manifest.json', (route) => {
    requests++;
    return route.fulfill({ json: {
      id: 'https://example.test/manifest', type: 'Manifest', label: { en: ['Demo'] },
      items: [{ type: 'Canvas', id: 'canvas', width: 1, height: 1,
        physicalDimensions: { profile: 'http://iiif.io/api/annex/extensions/physdim', physicalScale: 1, physicalUnits: 'mm' },
        items: [{ items: [{
        motivation: 'painting', body: { type: 'Image', id: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=' },
      }] }] }],
    } });
  });
  await page.goto('/examples.html?example=example-configuration');
  const viewer = page.locator('#example-configuration');
  await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('Demo');
  const load = viewer.getByRole('button', { name: 'Load', exact: true });
  const defaultColour = await load.evaluate((element) => getComputedStyle(element).backgroundColor);
  const initialRequests = requests;
  await expect(page.getByLabel('Physical ruler and reference objects')).not.toBeChecked();
  await expect(viewer.locator('[data-inspect="ruler"]')).toHaveCount(0);
  await page.getByLabel('Physical ruler and reference objects', { exact: true }).check();
  await expect(viewer.locator('[data-inspect="ruler"]')).toBeVisible();
  await viewer.locator('[data-inspect="ruler"]').click();
  await expect(viewer.locator('[data-inspect="ruler-display"]')).toBeVisible();
  await viewer.locator('[data-inspect="hide-ruler-settings"]').click();
  await viewer.locator('[data-inspect="reference-toggle"]').click();
  await expect(viewer.locator('[data-inspect="reference-display"]')).toBeVisible();
  await page.getByLabel('Measurement', { exact: true }).check();
  await expect(viewer.locator('[data-inspect="measurement"]')).toBeVisible();
  await page.locator('[data-configuration-select="accent"]').selectOption('teal');
  await expect(load).toHaveCSS('background-color', 'rgb(15, 118, 110)');
  expect(requests).toBe(initialRequests);

  await page.getByLabel('JSON inspector').check();
  await expect(viewer.locator('[data-action="toggle-json-inspector"]')).toBeVisible();
  await expect(load).toHaveCSS('background-color', 'rgb(15, 118, 110)');
  await expect(viewer.locator('[data-inspect="measurement"]')).toBeVisible();
  await page.getByLabel('Side-by-side comparison').check();
  await expect(viewer.locator('[data-action="toggle-compare"]')).toBeVisible();
  await page.getByLabel('Image download').check();
  await expect(viewer.getByRole('button', { name: 'Download', exact: true })).toBeVisible();
  await page.getByLabel('Resizable Info panel').check();
  await expect(viewer.getByRole('separator', { name: 'Information panel width' })).toBeVisible();
  await page.getByLabel('Info tabs').selectOption('metadata-search');
  await expect(viewer.getByRole('tab')).toHaveText(['Metadata', 'Search']);
  await page.getByLabel('External viewer links').uncheck();
  await expect(viewer.locator('[data-el="external-viewers"]')).toHaveCount(0);

  await page.getByText('Show example code').click();
  const code = viewer.locator('..').locator('pre');
  await expect(code).toContainText('sidebarTabs: ["metadata","search"]');
  await expect(code).toContainText('"--iiif-accent":"#0f766e"');
  await expect(code).toContainText('inspector: true');
  await expect(code).toContainText('physicalRuler: true');
  await page.locator('[data-configuration-select="accent"]').selectOption('default');
  await expect(load).toHaveCSS('background-color', defaultColour);
  await expect(code).not.toContainText('themeVars');
  await page.getByLabel('Measurement', { exact: true }).uncheck();
  await expect(viewer.locator('[data-inspect="measurement"]')).toHaveCount(0);
  await expect(code).toContainText('measurement: false');
  await page.getByLabel('Physical ruler and reference objects', { exact: true }).uncheck();
  await expect(viewer.locator('[data-inspect="ruler"]')).toHaveCount(0);
  await expect(viewer.locator('[data-inspect="scale-overlay"]')).toHaveCount(0);
  await expect(code).toContainText('physicalRuler: false');
  await expect(page.locator('[data-el="viewer-root"]')).toHaveCount(1);
});

test('configuration controls remain usable on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/examples.html?example=example-configuration');
  await page.getByLabel('JSON inspector').check();
  await expect(page.locator('#example-configuration [data-action="toggle-json-inspector"]')).toBeVisible();
  await page.getByLabel('Info tabs').selectOption('metadata');
  await expect(page.locator('#example-configuration').getByRole('tab')).toHaveText(['Metadata']);
  const widths = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(widths.content).toBeLessThanOrEqual(widths.viewport);
});

test('configuration playground exposes locale and manifest options', async ({ page }) => {
  await page.route('https://iiif.io/api/cookbook/recipe/0006-text-language/manifest.json', (route) =>
    route.fulfill({ json: {
      id: 'https://iiif.io/api/cookbook/recipe/0006-text-language/manifest.json',
      type: 'Manifest',
      label: { en: ["Whistler's Mother"], fr: ['La Mère de Whistler'] },
      summary: { en: ['English summary'], fr: ['Résumé français'] },
      metadata: [],
      items: [{ id: 'canvas', type: 'Canvas', label: { en: ['Portrait'], fr: ['Portrait'] }, items: [] }],
    } }));
  await page.goto('/examples.html?example=example-configuration');
  const viewer = page.locator('#example-configuration');

  await page.getByLabel('Sample manifest').selectOption('multilingual');
  await page.locator('[data-configuration-select="locale"]').selectOption('fr');
  await page.locator('[data-configuration-select="language"]').selectOption('fr');
  await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('La Mère de Whistler');
  await expect(viewer.locator('[data-el="locale-select"]')).toHaveValue('fr');
  await page.locator('[data-option="showLocaleSelector"]').uncheck();
  await expect(viewer.locator('[data-el="locale-select"]')).toHaveCount(0);
  await page.locator('[data-configuration-select="timeline"]').selectOption('drawer');
  await expect(viewer.locator('[data-action="toggle-timeline"]')).toBeAttached();
  await page.locator('[data-configuration-select="height"]').selectOption('80vh');
  await page.locator('[data-configuration-select="htmlSanitization"]').selectOption('relaxed');
  await expect(viewer.locator('[data-el="viewer-root"]')).toHaveCSS('height', `${Math.round((await page.viewportSize()).height * 0.8)}px`);

  await page.getByText('Show example code').click();
  const code = viewer.locator('..').locator('pre');
  await expect(code).toContainText('0006-text-language');
  await expect(code).toContainText('locale: "fr"');
  await expect(code).toContainText('language: "fr"');
  await expect(code).toContainText('timeline: true');
  await expect(code).toContainText('height: "80vh"');
  await expect(code).toContainText('htmlSanitization: "relaxed"');
});

test('exposes an example entry for every IIIF Cookbook recipe', async ({ page }) => {
  await page.route('https://iiif.io/api/cookbook/recipe/0001-mvm-image/manifest.json', (route) =>
    route.fulfill({ json: {
      type: 'Manifest', label: { en: ['Simplest image'] },
      items: [{ type: 'Canvas', id: 'canvas', items: [{ items: [{
        motivation: 'painting',
        body: { type: 'Image', id: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=' },
      }] }] }],
    } }));
  await page.goto('/examples.html?section=cookbook&example=example-cookbook-0001-mvm-image');
  await expect(page.getByRole('heading', { name: /Simplest Manifest — Single Image File/ })).toBeVisible();
  await expect(page.locator('#example-cookbook-0001-mvm-image [data-el="viewer-root"]')).toBeVisible();
  await expect(page.locator('#example-cookbook-0001-mvm-image').locator('..').locator('p', { hasText: 'Compliant' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Read the IIIF Cookbook recipe/ })).toHaveAttribute(
    'href',
    'https://iiif.io/api/cookbook/recipe/0001-mvm-image/',
  );
  expect(await page.locator('[data-example-id^="example-cookbook-"]').count()).toBe(76);
  await expect(page.locator('[data-example-id="example-configuration"]')).toHaveCount(0);
});

test('keeps the basic examples navigation free of configurator and cookbook entries', async ({ page }) => {
  await page.goto('/examples.html');
  await expect(page.locator('[data-example-id="example-configuration"]')).toHaveCount(0);
  await expect(page.locator('[data-example-id^="example-cookbook-"]')).toHaveCount(0);
  await expect(page.locator('[data-example-id="example-collection"]')).toBeVisible();
});

test('renders the inline image in cookbook recipe 0019', async ({ page }) => {
  await page.route('https://iiif.io/api/cookbook/recipe/0019-html-in-annotations/manifest.json', (route) =>
    route.fulfill({ json: {
      type: 'Manifest', items: [{
        type: 'Canvas', id: 'canvas', width: 100, height: 100,
        items: [{ items: [{ motivation: 'painting', body: { id: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', type: 'Image' } }] }],
        annotations: [{ items: [{
          motivation: 'commenting',
          body: { type: 'TextualBody', value: `<p>Example <img src="https://example.test/logo.png" alt="Logo"></p>` },
          target: 'canvas',
        }] }],
      }],
    } }));
  await page.goto('/examples.html?section=cookbook&example=example-cookbook-0019-html-in-annotations');
  await page.getByRole('tab', { name: /Notes/ }).click();
  await expect(page.locator('#example-cookbook-0019-html-in-annotations img[alt="Logo"]')).toBeVisible();
});

test('switches HLS cookbook recipe between Presentation 3 and 4', async ({ page }) => {
  const requested = [];
  await page.route(/0257-serving-hls-files\/.*manifest\.json/, (route) => {
    requested.push(route.request().url());
    return route.fulfill({ json: {
      type: 'Manifest', items: [{ type: 'Canvas', id: 'canvas', duration: 10,
        items: [{ items: [{ motivation: 'painting', body: {
          id: 'stream.m3u8', type: 'Video', format: 'application/x-mpegURL',
        } }] }],
      }],
    } });
  });
  await page.goto('/examples.html?section=cookbook&example=example-cookbook-0257-serving-hls-files');
  await expect(page.locator('[data-hls-version]')).toHaveValue('3');
  await expect.poll(() => requested.some((url) => url.endsWith('/manifest.json') && !url.includes('/v4/'))).toBe(true);
  await page.locator('[data-hls-version]').selectOption('4');
  await expect.poll(() => requested.some((url) => url.endsWith('/v4/manifest.json'))).toBe(true);
});

test('supports old example anchors and reports unknown examples', async ({ page }) => {
  await page.goto('/#example-inspector');
  await expect(page).toHaveURL(/examples\.html\?example=example-inspector/);
  await expect(page.locator('#example-inspector [data-el="viewer-root"]')).toBeVisible();
  await page.goto('/examples.html?example=missing');
  await expect(page.getByRole('alert')).toContainText('not found');
  await expect(page.getByRole('heading', { name: 'Examples gallery' })).toBeVisible();
});

test('tracks the active sample and clears it for a custom manifest', async ({ page }) => {
  const manifest = { type: 'Manifest', label: { en: ['Other'] }, items: [
    { type: 'Canvas', id: 'one', items: [{ items: [{ motivation: 'painting', body: { type: 'Image', id: 'image.jpg' } }] }] },
  ] };
  await page.route('https://media.getty.edu/**', (route) => route.fulfill({ json: manifest }));
  await page.route('https://example.test/other', (route) => route.fulfill({ json: manifest }));
  await page.goto('/');
  const sample = page.getByRole('button', { name: 'Getty Drawing (v3)' });
  await sample.click();
  await expect(sample).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#iiif-viewer [data-el="url-input"]').fill('https://example.test/other');
  await page.locator('#iiif-viewer').getByRole('button', { name: 'Load', exact: true }).click();
  await expect(sample).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('[data-preset][aria-pressed="true"]')).toHaveCount(0);
});

test('copies the focused example code', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/examples.html?example=example-measurement');
  await page.getByText('Show example code').click();
  await page.getByRole('button', { name: 'Copy code' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Copied.' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('measurement: true');
});

for (const width of [1280, 375]) {
  test(`shows the pre-calibrated zebra scale example at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/examples.html');
    await page.getByRole('link', { name: /Zebra scale and reference objects/ }).click();
    await expect(page).toHaveURL(/example=example-scale/);
    const viewer = page.locator('#example-scale');
    await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('Illustrative scaled image');
    await viewer.locator('[data-inspect="ruler"]').click();
    await expect(viewer.locator('[data-inspect="scale-status"]')).toContainText('1 mm per image pixel');
    await expect(viewer.locator('[data-inspect="ruler-display"]')).toBeVisible();
    await viewer.locator('[data-inspect="hide-ruler-settings"]').click();
    await viewer.getByRole('button', { name: 'Compare size' }).click();
    await expect(viewer.getByRole('group', { name: 'Select physical reference object' }).getByRole('button')).toHaveCount(4);
    await viewer.getByRole('button', { name: 'Tennis ball' }).click();
    await expect(viewer.locator('[data-inspect="reference-display"]')).toContainText('Tennis ball');
    await expect(viewer.locator('[data-inspect="reference-shape"]')).toBeVisible();
    const dimensions = await viewer.locator('[data-inspect="reference-shape"]').evaluate((shape) => ({
      width: shape.getBoundingClientRect().width, expected: Number(shape.getAttribute('width')),
    }));
    expect(dimensions.width).toBeCloseTo(dimensions.expected, 1);
  });
}

for (const path of ['/examples.html', '/docs/examples.html']) {
  for (const width of [1280, 375]) {
    test(`calibrates the Rosetta Stone scale example at ${width}px on ${path}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.route('https://media.britishmuseum.org/iiif/**', (route) => {
        if (route.request().url().endsWith('/info.json')) {
          return route.fulfill({
            headers: { 'access-control-allow-origin': '*' },
            json: {
              '@context': 'http://iiif.io/api/image/3/context.json',
              id: route.request().url().replace(/\/info\.json$/, ''),
              type: 'ImageService3', protocol: 'http://iiif.io/api/image',
              profile: 'level2', width: 2460, height: 3508,
              tiles: [{ width: 128, scaleFactors: [1, 2, 4, 8, 16, 32, 64] }],
            },
          });
        }
        return route.fulfill({
          path: 'public/examples/images/overlay-example.png',
          contentType: 'image/png', headers: { 'access-control-allow-origin': '*' },
        });
      });
      await page.goto(path);
      await page.getByRole('link', { name: /Rosetta Stone scale comparison/ }).click();
      await expect(page).toHaveURL(/example=example-rosetta-scale/);
      const viewer = page.locator('#example-rosetta-scale');
      await expect(viewer.locator('[data-el="manifest-title"]')).toHaveText('The Rosetta Stone (EA24)');
      await viewer.locator('[data-inspect="ruler"]').click();
      await expect(viewer.locator('[data-inspect="scale-status"]')).toContainText('No physical scale');
      await viewer.locator('[data-inspect="scale"]').fill('0.36');
      await viewer.locator('[data-inspect="apply-scale"]').click();
      await expect(viewer.locator('[data-inspect="scale-status"]')).toContainText('0.36 mm per image pixel');
      await expect(viewer.locator('[data-inspect="ruler-display"]')).toBeVisible();
      await viewer.locator('[data-inspect="hide-ruler-settings"]').click();
      await viewer.getByRole('button', { name: 'Compare size' }).click();
      await expect(viewer.getByRole('group', { name: 'Select physical reference object' }).getByRole('button')).toHaveCount(4);
      await viewer.getByRole('button', { name: 'Tennis ball' }).click();
      await expect(viewer.locator('[data-inspect="reference-display"]')).toContainText('Tennis ball');
      await expect(viewer.locator('[data-inspect="reference-shape"]')).toBeVisible();
    });
  }
}
