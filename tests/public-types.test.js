// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import * as runtime from '../src/index.js';
import * as declarations from '../declarations/iiif-viewer.js';

vi.mock('openseadragon', () => ({ default: {} }));

describe('declaration API', () => {
  it('matches the runtime exports and declared public methods', () => {
    expect(Object.keys(declarations)).toEqual(Object.keys(runtime));
    for (const name of Object.getOwnPropertyNames(declarations.IIIFViewer.prototype)) {
      if (name === 'constructor') continue;
      expect(typeof runtime.IIIFViewer.prototype[name], name).toBe('function');
    }
  });
});
