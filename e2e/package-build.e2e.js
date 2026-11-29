import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test.skip(!process.env.RUN_BUILD_E2E, 'Run npm run build and set RUN_BUILD_E2E=1.');

test('package exports preserve CommonJS, ESM external imports and the compatibility stylesheet', () => {
  const script = `
    const { JSDOM } = require('jsdom');
    const dom = new JSDOM('<!doctype html>', { url: 'https://example.test/' });
    global.window = dom.window;
    global.document = dom.window.document;
    global.self = dom.window;
    dom.window.HTMLCanvasElement.prototype.getContext = () => null;
    const Module = require('node:module');
    const load = Module._load;
    Module._load = function(request, ...args) {
      if (/^(openseadragon|three|maplibre-gl)(\\/|$)/.test(request)) {
        throw new Error('UMD attempted to load an external runtime dependency: ' + request);
      }
      return load.call(this, request, ...args);
    };
    const viewer = require('@micropasts/iiif-viewer');
    if (typeof viewer.IIIFViewer !== 'function') process.exit(1);
    if (!require.resolve('@micropasts/iiif-viewer/style.css').endsWith('iiif-viewer.css')) process.exit(1);
  `;
  execFileSync(process.execPath, ['-e', script], { stdio: 'pipe' });
  const files = readdirSync('dist');
  const scene = readFileSync(`dist/${files.find((name) => name.startsWith('scene-viewer-'))}`, 'utf8');
  const map = readFileSync(`dist/${files.find((name) => name.startsWith('navplace-map-'))}`, 'utf8');
  const main = readFileSync(`dist/${files.find((name) => name.startsWith('index-'))}`, 'utf8');
  expect(scene).toContain('from "three"');
  expect(scene).toContain('from "three/examples/jsm/');
  expect(map).toContain('from "maplibre-gl"');
  expect(main).toContain('from "openseadragon"');
  expect(readFileSync('dist/iiif-viewer.css', 'utf8')).toBe('');
  expect(readFileSync('dist/style.d.ts', 'utf8')).toContain('export');
});
