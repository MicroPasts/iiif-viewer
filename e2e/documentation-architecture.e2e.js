import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const renderer = 'https://cdn.jsdelivr.net/npm/mermaid@11.12.2/dist/mermaid.esm.min.mjs';
const readme = readFileSync('README.md', 'utf8');
const source = readme.match(/^## Architecture\s*$[\s\S]*?^```mermaid\s*\r?\n([\s\S]*?)^```/m)[1].trimEnd();

for (const path of ['/documentation.html', '/docs/documentation.html']) {
  test(`renders the synchronized architecture diagram on ${path}`, async ({ page }) => {
    await page.route(renderer, (route) => route.fulfill({
      contentType: 'application/javascript',
      headers: { 'access-control-allow-origin': '*' },
      body: `export default {
        initialize(options) { window.mermaidOptions = options; },
        async render(id, source) {
          window.renderedMermaidSource = source;
          return { svg: '<svg xmlns="http://www.w3.org/2000/svg"><text>IIIFViewer</text></svg>' };
        }
      };`,
    }));
    await page.setViewportSize({ width: 375, height: 700 });
    await page.goto(path);
    await expect(page.locator('#architecture-diagram svg')).toBeVisible();
    expect(await page.evaluate(() => window.renderedMermaidSource)).toBe(source);
    expect(await page.evaluate(() => window.mermaidOptions.securityLevel)).toBe('strict');
    await expect(page.locator('#architecture-source')).not.toHaveAttribute('open');
    await expect(page.locator('#architecture-status')).toBeEmpty();
    await expect(page.locator('#sidebar a[href="#architecture"]')).toHaveText('Architecture');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });

  test(`shows the Mermaid source if the renderer fails on ${path}`, async ({ page }) => {
    await page.route(renderer, (route) => route.abort());
    await page.goto(path);
    await expect(page.locator('#architecture-status')).toContainText('Unable to render');
    await expect(page.locator('#architecture-source')).toHaveAttribute('open');
    await expect(page.locator('#architecture-mermaid')).toHaveText(source);
    await expect(page.locator('#architecture-diagram')).toBeHidden();
  });
}
