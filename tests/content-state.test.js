import { describe, expect, it } from 'vitest';
import { normalizeContentState } from '../src/content-state.js';

describe('IIIF Content State', () => {
  it('normalizes a canvas region with its containing manifest', () => {
    const targets = normalizeContentState({
      type: 'Annotation', motivation: ['contentState'],
      target: {
        id: 'https://example.test/canvas/2#xywh=10,20,30,40',
        type: 'Canvas',
        partOf: [{ id: 'https://example.test/manifest.json', type: 'Manifest' }],
      },
    });
    expect(targets).toEqual([{
      manifestUrl: 'https://example.test/manifest.json',
      canvasId: 'https://example.test/canvas/2',
      xywh: [10, 20, 30, 40],
    }]);
  });

  it('accepts percent-encoded base64url annotations with multiple targets', () => {
    const annotation = {
      type: 'Annotation', motivation: ['contentState'],
      target: [
        { id: 'https://one.test/canvas', partOf: [{ id: 'https://one.test/manifest', type: 'Manifest' }] },
        { id: 'https://two.test/canvas', partOf: [{ id: 'https://two.test/manifest', type: 'Manifest' }] },
      ],
    };
    const encodedJson = encodeURIComponent(JSON.stringify(annotation));
    const base64 = Buffer.from(encodedJson).toString('base64url');
    expect(normalizeContentState(base64)).toHaveLength(2);
  });

  it('normalizes a Content State Manifest target', () => {
    expect(normalizeContentState({
      type: 'Annotation',
      motivation: ['contentState'],
      target: {
        id: 'https://example.test/manifest.json',
        type: 'Manifest',
      },
    })).toEqual([{
      manifestUrl: 'https://example.test/manifest.json',
      canvasId: null,
      xywh: null,
    }]);
  });

  it('normalizes a Collection target as a browsable resource', () => {
    expect(normalizeContentState({
      type: 'Collection',
      id: 'https://example.test/newspaper-title.json',
      items: [],
    })).toEqual([{
      manifestUrl: 'https://example.test/newspaper-title.json',
      canvasId: null,
      xywh: null,
    }]);
  });
});
