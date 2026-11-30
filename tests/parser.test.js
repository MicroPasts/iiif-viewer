import { describe, expect, it } from 'vitest';
import { extractLangValue, normalizeNavPlace, parseAnnotationItems, parseGeographicAnnotations, parseIIIFManifest, parseIIIFCollection, isIIIFCollection } from '../src/parser.js';

describe('IIIF parser', () => {
  it('extracts geographic annotations and closes polygon rings without modifying the source', () => {
    const ring = [[-77.019853, 38.913101], [-77.110013, 38.843254], [-77.284698, 38.997574], [-77.188911, 39.062648]];
    const feature = { type: 'Feature', properties: { label: { en: ['Map'] } }, geometry: { type: 'Polygon', coordinates: [ring] } };
    const anno = { id: 'geo', target: 'canvas.json#xywh=920,3600,1510,3000', body: [feature, {
      type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [1, 2] } }],
    }] };
    const result = parseGeographicAnnotations([anno], true, 'page.json');
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ id: 'geo', target: 'canvas.json', pageId: 'page.json', xywh: [920, 3600, 1510, 3000] });
    expect(result[0].feature.geometry.coordinates[0]).toEqual([...ring, ring[0]]);
    expect(ring).toHaveLength(4);
    expect(parseAnnotationItems([anno])).toEqual([]);
    expect(parseGeographicAnnotations([{ resource: feature, on: 'canvas#xywh=1,2,3,4' }], false)[0].xywh).toEqual([1, 2, 3, 4]);
    expect(parseGeographicAnnotations([{ body: feature, target: { source: 'canvas', selector: { type: 'FragmentSelector', value: 'xywh=pixel:1,2,3,4' } } }])[0].xywh).toEqual([1, 2, 3, 4]);
  });

  it('rejects unsupported geographic selectors and malformed geometry', () => {
    const body = { type: 'Feature', geometry: { type: 'Point', coordinates: [1, 2] } };
    for (const target of ['canvas#xywh=percent:1,2,3,4', 'canvas#xywh=1,2,0,4', 'canvas#xywh=1,2,3', 'canvas#t=1',
      { source: 'canvas', selector: { type: 'SvgSelector', value: 'xywh=1,2,3,4' } },
      { source: 'canvas', selector: {} }]) {
      expect(parseGeographicAnnotations([{ target, body }])).toEqual([]);
    }
    expect(parseGeographicAnnotations([{ target: 'canvas', body: { ...body, geometry: { type: 'Point', coordinates: [181, 2] } } }])).toEqual([]);
  });

  it('does not treat a painting targeting a different canvas or an image fragment as a full-canvas image', () => {
    const make = (target, body) => parseIIIFManifest({ type: 'Manifest', items: [{
      type: 'Canvas', id: 'canvas', width: 100, height: 100,
      items: [{ items: [{ motivation: 'painting', target, body }] }],
    }] }).canvases[0];
    expect(make({ type: 'SpecificResource', source: 'other' }, { type: 'Image', id: 'image.jpg' }).imageCoversCanvas).toBe(false);
    expect(make('canvas', { type: 'SpecificResource', source: { type: 'Image', id: 'image.jpg#xywh=1,2,3,4' } }).imageCoversCanvas).toBe(false);
  });
  it('normalizes Presentation 3 collections and relative nested member URLs', () => {
    const raw = { type: 'Collection', id: '../root', label: { en: ['Series'], fr: ['Serie'] },
      summary: { en: ['Description'] }, metadata: [{ label: { en: ['Shelf'] }, value: { en: ['A'] } }],
      thumbnail: [{ id: 'cover.jpg' }], items: [
        { type: 'Collection', id: 'sub/collection', label: { fr: ['Tomes'] } },
        { type: 'Manifest', id: 'vol1', navDate: '1900-01-01', thumbnail: [{ id: 'v.jpg' }] },
      ] };
    const result = parseIIIFCollection(raw, 'fr', 'https://example.test/series/root.json');
    expect(isIIIFCollection(raw)).toBe(true);
    expect(result).toMatchObject({ id: 'https://example.test/root', label: 'Serie', summary: 'Description',
      thumbnail: 'https://example.test/cover.jpg', metadata: [{ label: 'Shelf', value: 'A' }],
      items: [{ kind: 'collection', label: 'Tomes', id: 'https://example.test/sub/collection' },
        { kind: 'manifest', id: 'https://example.test/vol1', navDate: '1900-01-01', thumbnail: 'https://example.test/v.jpg' }] });
  });

  it('normalizes Presentation 2 collections, manifests and mixed members', () => {
    const raw = { '@type': 'sc:Collection', '@id': 'https://example.test/series/',
      label: [{ '@language': 'en', '@value': 'Books' }],
      collections: [{ '@id': 'sub', label: 'Sub' }],
      manifests: [{ '@id': 'book', label: 'Book' }],
      members: [{ '@type': 'sc:Manifest', '@id': 'other' }] };
    expect(parseIIIFCollection(raw).items).toMatchObject([
      { kind: 'collection', id: 'https://example.test/series/sub' },
      { kind: 'manifest', id: 'https://example.test/series/book' },
      { kind: 'manifest', id: 'https://example.test/series/other' },
    ]);
    expect(() => parseIIIFCollection({ type: 'Manifest' })).toThrow(/Invalid IIIF Collection/);
  });
  it('extracts full-canvas Choice layers and physical dimensions without treating fragments as layers', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest',
      items: [{
        id: 'canvas', type: 'Canvas', width: 100, height: 200,
        physicalDimensions: {
          profile: 'http://iiif.io/api/annex/extensions/physdim',
          physicalScale: 0.02, physicalUnits: 'cm',
        },
        items: [{ items: [
          { motivation: 'painting', target: 'canvas', body: { type: 'Choice', items: [
            { type: 'Image', id: 'one.jpg', label: { en: ['Visible'] } },
            { type: 'Image', id: 'two.jpg', label: { en: ['Infrared'] } },
          ] } },
          { motivation: 'painting', target: 'canvas#xywh=1,2,3,4', body: { type: 'Image', id: 'partial.jpg' } },
        ] }],
      }],
    });
    expect(parsed.canvases[0]).toMatchObject({
      canvasWidth: 100, canvasHeight: 200, imageCoversCanvas: true,
      millimetersPerPixel: 0.2, image: { staticUrl: 'one.jpg' },
      layers: [{ staticUrl: 'one.jpg', label: 'Visible' }, { staticUrl: 'two.jpg', label: 'Infrared' }],
    });
  });

  it('rejects invalid physical scales and marks region-based base images', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest',
      items: [{
        id: 'canvas', type: 'Canvas', width: 100, height: 100,
        physicalDimensions: { profile: 'http://iiif.io/api/annex/extensions/physdim', physicalScale: -1, physicalUnits: 'mm' },
        items: [{ items: [{ motivation: 'painting', target: 'canvas#xywh=1,2,3,4', body: { type: 'Image', id: 'one.jpg' } }] }],
      }],
    });
    expect(parsed.canvases[0]).toMatchObject({ millimetersPerPixel: null, imageCoversCanvas: false, layers: [] });
  });

  it('supports Presentation 2 image Choice layers', () => {
    const parsed = parseIIIFManifest({
      '@context': 'http://iiif.io/api/presentation/2/context.json',
      sequences: [{ canvases: [{
        '@id': 'canvas', width: 100, height: 100,
        images: [{ on: 'canvas', resource: {
          '@type': 'oa:Choice',
          default: { '@id': 'one.jpg', service: { '@id': 'https://example.test/one', profile: 'level2' } },
          item: [{ '@id': 'two.jpg', service: { '@id': 'https://example.test/two', profile: 'level2', sizes: [{ width: 10, height: 10 }] } }],
        } }],
      }] }],
    });
    expect(parsed.canvases[0].image.infoJsonUrl).toBe('https://example.test/one/info.json');
    expect(parsed.canvases[0].layers.map((layer) => layer.infoJsonUrl))
      .toEqual(['https://example.test/one/info.json', 'https://example.test/two/info.json']);
    expect(parsed.canvases[0].layers[1].serviceDetails.sizes).toEqual([{ width: 10, height: 10 }]);
  });

  it('preserves embedded image service metadata for base and choice layers', () => {
    const body = (id, maxWidth) => ({ id: `${id}.jpg`, type: 'Image', service: [{
      id, type: 'ImageService3', maxWidth, sizes: [{ width: 20, height: 10 }],
    }] });
    const parsed = parseIIIFManifest({ type: 'Manifest', items: [{ type: 'Canvas', id: 'canvas', width: 100, height: 50,
      items: [{ items: [{ motivation: 'painting', target: 'canvas', body: { type: 'Choice', items: [
        body('https://example.test/one', 80), body('https://example.test/two', 60),
      ] } }] }] }] });
    expect(parsed.canvases[0].image.serviceDetails).toMatchObject({ maxWidth: 80, sizes: [{ width: 20, height: 10 }] });
    expect(parsed.canvases[0].layers[1].serviceDetails).toMatchObject({ maxWidth: 60 });
  });

  it('normalizes a Presentation 2 image service and embedded annotations', () => {
    const parsed = parseIIIFManifest({
      '@context': 'http://iiif.io/api/presentation/2/context.json',
      label: 'Book',
      sequences: [{ canvases: [{
        '@id': 'https://example.test/c1',
        label: 'Page 1',
        images: [{ resource: {
          '@id': 'https://example.test/image.jpg',
          service: { '@id': 'https://example.test/iiif/image/', profile: 'level2' },
        } }],
        otherContent: [{ resources: [{ '@id': 'note', resource: { chars: 'A note' }, on: 'https://example.test/c1#xywh=1,2,3,4' }] }],
      }] }],
    });

    expect(parsed.version).toBe('2.1');
    expect(parsed.canvases[0].image.infoJsonUrl).toBe('https://example.test/iiif/image/info.json');
    expect(parsed.canvases[0].annotations[0]).toMatchObject({ text: 'A note', xywh: [1, 2, 3, 4] });
  });

  it('normalizes Presentation 3 canvases, references and localized values', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest',
      label: { en: ['Book'], fr: ['Livre'] },
      navPlace: { type: 'FeatureCollection', id: 'https://example.test/places' },
      items: [{
        id: 'canvas-1', type: 'Canvas', label: { fr: ['Premiere'] },
        items: [{ items: [{ motivation: 'painting', body: {
          id: 'image.jpg', type: 'Image', service: [{ id: 'https://example.test/image', type: 'ImageService3' }],
        } }] }],
        annotations: [{ id: 'https://example.test/notes' }],
      }],
    }, 'fr');
    expect(parsed.label).toBe('Livre');
    expect(parsed.navPlaceRefUrl).toBe('https://example.test/places');
    expect(parsed.canvases[0]).toMatchObject({
      label: 'Premiere',
      externalAnnotationUrls: ['https://example.test/notes'],
      image: { infoJsonUrl: 'https://example.test/image/info.json' },
    });
    expect(extractLangValue({ none: ['Unlabelled'] }, 'de')).toBe('Unlabelled');
  });

  it('resolves embedded ranges in item order and localizes every range', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest',
      items: [{ id: 'canvas-1', type: 'Canvas' }, { id: 'canvas-2', type: 'Canvas' }],
      structures: [{
        id: 'parent', type: 'Range', label: { en: ['Parent'], fr: ['Parent français'] },
        items: [
          {
            id: 'child', type: 'Range', label: { en: ['Child'], fr: ['Enfant'] },
            items: [{ type: 'Range', label: { en: ['Inner'], fr: ['Interieur'] }, items: ['canvas-2#xywh=1,2,3,4'] }],
          },
          'canvas-1',
        ],
      }],
    }, 'fr');
    expect(parsed.structures).toMatchObject([{
      label: 'Parent français', canvasIndex: 1,
      children: [{ label: 'Enfant', canvasIndex: 1, children: [{ label: 'Interieur', canvasIndex: 1 }] }],
    }]);
  });

  it('resolves referenced ranges without looping on cyclic references', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest',
      items: [{ id: 'canvas-1', type: 'Canvas' }, { id: 'canvas-2', type: 'Canvas' }],
      structures: [
        { id: 'root', type: 'Range', items: ['first', 'canvas-1'] },
        { id: 'first', type: 'Range', items: ['second'] },
        { id: 'second', type: 'Range', items: ['first', 'canvas-2'] },
      ],
    });
    expect(parsed.structures[0]).toMatchObject({
      id: 'root', canvasIndex: 1,
      children: [{ id: 'first', canvasIndex: 1, children: [{ id: 'second', canvasIndex: 1 }] }],
    });
  });

  it('uses the preferred language for Presentation 2 range labels', () => {
    const parsed = parseIIIFManifest({
      '@context': 'http://iiif.io/api/presentation/2/context.json',
      sequences: [{ canvases: [{ '@id': 'canvas-1' }] }],
      structures: [{
        '@id': 'section',
        label: [{ '@language': 'en', '@value': 'Chapter' }, { '@language': 'fr', '@value': 'Chapitre' }],
        canvases: ['canvas-1'],
      }],
    }, 'fr');
    expect(parsed.structures[0]).toMatchObject({ label: 'Chapitre', canvasIndex: 0 });
  });

  it('normalizes 3D scenes and their transformations', () => {
    const parsed = parseIIIFManifest({
      '@context': 'http://iiif.io/api/presentation/4/context.json', type: 'Manifest',
      items: [{ type: 'Scene', items: [{ items: [{
        motivation: 'painting',
        body: { type: 'SpecificResource', source: { id: 'model.glb', type: 'Model' }, transform: [{ type: 'RotateTransform', y: 90 }] },
      }] }] }],
    });
    expect(parsed.version).toBe('4.0');
    expect(parsed.canvases[0].scene).toMatchObject({
      modelUrl: 'model.glb', transforms: [{ type: 'RotateTransform', y: 90 }],
    });
  });

  it('preserves geographic scope and canvas index for embedded GeoJSON', () => {
    const point = { type: 'Point', coordinates: [-0.12, 51.5] };
    const result = normalizeNavPlace(point, { scope: 'canvas', canvasIndex: 2, canvasLabel: 'London' });
    expect(result.featureCollection.features[0]).toMatchObject({
      geometry: point, properties: { _title: 'London', _scope: 'canvas', _canvasIndex: 2 },
    });
    expect(normalizeNavPlace({ type: 'FeatureCollection', features: [] }).featureCollection).toBeNull();
  });

  it('parses annotation selectors and skips annotations without text', () => {
    const notes = parseAnnotationItems([
      { id: 'a', body: { value: 'Detail' }, target: { source: 'canvas', selector: { value: 'xywh=pixel:4,5,6,7' } } },
      { body: { type: 'Image' }, target: 'canvas' },
    ]);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ text: 'Detail', xywh: [4, 5, 6, 7] });
  });
});
