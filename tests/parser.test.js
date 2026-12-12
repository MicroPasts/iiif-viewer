import { describe, expect, it } from 'vitest';
import { extractLangValue, normalizeNavPlace, parseAnnotationItems, parseGeographicAnnotations, parseGeoreferenceAnnotations, parseIIIFManifest, parseIIIFCollection, isIIIFCollection, georeferenceAnnotationToManifest } from '../src/parser.js';
import {
  affineMapCorners,
  normalizeImageApiGeoreference,
  normalizeSvgGeoreference,
} from '../src/georeference.js';

describe('IIIF parser', () => {
  it('parses reading direction, behavior, and manifest start targets', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest',
      id: 'book',
      viewingDirection: 'right-to-left',
      behavior: ['paged'],
      start: { id: 'canvas-2', type: 'Canvas' },
      items: [
        { type: 'Canvas', id: 'canvas-1', items: [] },
        { type: 'Canvas', id: 'canvas-2', items: [] },
      ],
    });

    expect(parsed).toMatchObject({
      viewingDirection: 'right-to-left',
      behavior: ['paged'],
      startCanvasIndex: 1,
    });

  });

  it('parses a temporal start SpecificResource back to its source canvas', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest', start: {
        id: 'start-selector', type: 'SpecificResource', source: 'video-canvas',
        selector: { type: 'PointSelector', t: 120.5 },
      },
      items: [{ type: 'Canvas', id: 'video-canvas', items: [] }],
    });

    expect(parsed.startCanvasIndex).toBe(0);
    expect(parsed.startTemporal).toEqual({ start: 120.5, end: null });
  });

  it('retains thumbnail-nav metadata and no-nav ranges', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest',
      items: [{ type: 'Canvas', id: 'canvas', items: [] }],
      structures: [{
        id: 'root', type: 'Range', behavior: ['thumbnail-nav'],
        items: [
          { id: 'hidden', type: 'Range', behavior: ['no-nav'], items: [{ id: 'canvas#t=0,5' }] },
          { id: 'thumb', type: 'Range', label: { en: ['Scene'] },
            thumbnail: [{ id: 'scene.png', type: 'Image' }],
            items: [{ id: 'canvas#t=5,10' }] },
        ],
      }],
    });
    expect(parsed.structures[0]).toMatchObject({ thumbnailNav: true });
    expect(parsed.structures[0].children[0]).toMatchObject({ noNav: true });
    expect(parsed.structures[0].children[1]).toMatchObject({ thumbnail: 'scene.png' });
  });

  it('uses placeholder and accompanying canvases for AV companions', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest',
      items: [{
        type: 'Canvas', id: 'media-canvas',
        placeholderCanvas: {
          type: 'Canvas', id: 'placeholder', label: { en: ['Preview'] },
          items: [{ items: [{ motivation: 'painting', body: { id: 'poster.jpg', type: 'Image' } }] }],
        },
        accompanyingCanvas: {
          type: 'Canvas', id: 'score', label: { en: ['Score'] },
          items: [{ items: [{ motivation: 'painting', body: {
            id: 'score.jpg', type: 'Image',
            service: [{ id: 'https://example.test/image', type: 'ImageService3' }],
          } }] }],
        },
        items: [{ items: [{ motivation: 'painting', body: {
          id: 'recording.mp4', type: 'Sound', format: 'video/mp4',
        } }] }],
      }],
    });

    const media = parsed.canvases[0].media;
    expect(media.poster).toBe('poster.jpg');
    expect(media.placeholderLabel).toBe('Preview');
    expect(media.accompanyingImage).toMatchObject({
      label: 'Score',
      url: 'https://example.test/image/full/max/0/default.jpg',
    });

    expect(media.tracks).toEqual([]);
  });

  it('discovers embedded and Choice VTT caption bodies', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest',
      items: [{
        type: 'Canvas', id: 'video', duration: 10,
        items: [{ items: [{ motivation: 'painting', body: { id: 'video.mp4', type: 'Video' } }] }],
        annotations: [{ items: [{
          motivation: 'supplementing',
          body: { type: 'Choice', items: [
            { id: 'en.vtt', type: 'Text', format: 'text/vtt', language: 'en', label: { en: ['English'] } },
            { id: 'it.vtt', type: 'Text', format: 'text/vtt', language: 'it', label: { it: ['Italiano'] } },
          ] },
        }] }],
      }],
    });
    expect(parsed.canvases[0].media.tracks).toEqual([
      { url: 'en.vtt', language: 'en', label: 'English', format: 'text/vtt' },
      { url: 'it.vtt', language: 'it', label: 'Italiano', format: 'text/vtt' },
    ]);
  });

  it('discovers Presentation 4 transcript annotations by provides', () => {
    const parsed = parseIIIFManifest({
      '@context': 'http://iiif.io/api/presentation/4/context.json',
      type: 'Manifest',
      items: [{
        type: 'Canvas', id: 'video', duration: 572,
        items: [{ items: [{ motivation: ['painting'], body: {
          id: 'video.mp4', type: 'Video', format: 'video/mp4',
        }, target: { id: 'video', type: 'Canvas' } }] }],
        annotations: [{ items: [{
          motivation: ['supplementing'],
          provides: ['transcript'],
          body: {
            id: 'transcript.txt', type: 'Text', format: 'text/plain',
            label: { en: ['Transcript in plain text format'] }, language: ['en'],
          },
          target: { id: 'video', type: 'Canvas' },
        }] }],
      }],
    });
    expect(parsed.canvases[0].media.renderings).toEqual([
      expect.objectContaining({
        id: 'transcript.txt',
        label: 'Transcript in plain text format',
        format: 'text/plain',
      }),
    ]);
  });

  it('normalizes manifest thumbnail, rendering, and provider records', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest',
      thumbnail: [{ id: 'thumb.jpg', type: 'Image' }],
      rendering: [{ id: 'transcript.txt', type: 'Text', format: 'text/plain', label: { en: ['Transcript'] } }],
      provider: [{
        id: 'museum', type: 'Agent', label: { en: ['Museum'] },
        homepage: [{ id: 'https://museum.test', type: 'Text', label: { en: ['Website'] } }],
        logo: [{ id: 'logo.png', type: 'Image' }],
      }],
      items: [],
    });

    expect(parsed.thumbnail).toBe('thumb.jpg');
    expect(parsed.rendering[0]).toMatchObject({ id: 'transcript.txt', label: 'Transcript' });
    expect(parsed.provider[0]).toMatchObject({
      label: 'Museum', logo: 'logo.png',
      homepage: [{ id: 'https://museum.test', label: 'Website' }],
    });

  });

  it('applies an ImageApiSelector region from a painting body', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest',
      items: [{
        type: 'Canvas', id: 'canvas', width: 1768, height: 2080,
        items: [{ items: [{ motivation: 'painting', body: {
          type: 'SpecificResource',
          source: {
            id: 'image.jpg', type: 'Image',
            service: [{ id: 'https://example.test/image', type: 'ImageService3' }],
          },
          selector: { type: 'ImageApiSelector', region: '1768,2423,1768,2080' },
        } }] }],
      }],
    });

    expect(parsed.canvases[0].image).toMatchObject({
      staticUrl: 'https://example.test/image/1768,2423,1768,2080/max/0/default.jpg',
      infoJsonUrl: null,
      width: 1768,
      height: 2080,
    });

  });

  it('applies an ImageApiSelector service rotation from cookbook 0040', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest',
      items: [{
        type: 'Canvas', id: 'canvas',
        items: [{ items: [{ motivation: 'painting', body: {
          type: 'SpecificResource',
          source: {
            id: 'image.jpg', type: 'Image',
            service: [{ id: 'https://example.test/image', type: 'ImageService3' }],
          },
          selector: { type: 'ImageApiSelector', rotation: '90' },
        } }] }],
      }],
    });
    expect(parsed.canvases[0].image).toMatchObject({
      staticUrl: 'https://example.test/image/full/max/90/default.jpg',
      infoJsonUrl: null,
    });
  });

  it('normalizes positioned composition layers and AV alternatives', () => {
    const image = parseIIIFManifest({
      type: 'Manifest',
      items: [{
        type: 'Canvas', id: 'canvas', width: 1000, height: 1000,
        items: [{ items: [
          { motivation: 'painting', body: { id: 'base.jpg', type: 'Image' }, target: 'canvas' },
          { motivation: 'painting', body: { id: 'detail.jpg', type: 'Image' }, target: 'canvas#xywh=100,200,300,400' },
        ] }],
      }],
    });

    expect(image.canvases[0].compositeLayers[0]).toMatchObject({
      staticUrl: 'detail.jpg', position: { xywh: [100, 200, 300, 400] },
    });

    const audio = parseIIIFManifest({
      type: 'Manifest',
      items: [{ type: 'Canvas', id: 'audio', items: [{ items: [{
        motivation: 'painting',
        body: { type: 'Choice', items: [
          { id: 'audio.mp3', type: 'Sound', format: 'audio/mpeg', label: { en: ['MP3'] } },
          { id: 'audio.ogg', type: 'Sound', format: 'audio/ogg', label: { en: ['OGG'] } },
        ] },
      }] }] }],
    });

    expect(audio.canvases[0].media.alternatives).toHaveLength(2);
    expect(audio.canvases[0].media.alternatives[1]).toMatchObject({ url: 'audio.ogg', label: 'OGG' });
  });

  it('attaches image-layer annotations to the matching curtain layer', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest',
      items: [{
        type: 'Canvas', id: 'canvas', width: 100, height: 100,
        items: [{ items: [{
          motivation: 'painting',
          body: { type: 'Choice', items: [
            { id: 'natural.jpg', type: 'Image', label: { en: ['Natural'] } },
            { id: 'xray.jpg', type: 'Image', label: { en: ['X-ray'] },
              service: [{ id: 'xray-service', type: 'ImageService3' }],
              annotations: [{
              type: 'AnnotationPage', items: [{
                type: 'Annotation', body: { type: 'TextualBody', value: 'A group of skulls.' },
                target: { source: 'xray-service', selector: { type: 'ImageApiSelector', region: '10,20,30,40' } },
              }],
            }] },
          ] },
        }] }],
      }],
    });
    const xray = parsed.canvases[0].layers.find((layer) => layer.label === 'X-ray');
    expect(xray.id).toBe('xray-service');
    expect(xray.annotations[0]).toMatchObject({
      text: 'A group of skulls.', layerId: 'xray-service', xywh: [10, 20, 30, 40],
    });
  });

  it('preserves timed painted text and images for mixed-media canvases', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest',
      items: [{
        type: 'Canvas', id: 'mixed', width: 1000, height: 500, duration: 30,
        items: [{ items: [
          { motivation: 'painting', target: 'mixed#xywh=0,0,1000,500&t=5,20',
            body: { type: 'Image', id: 'image.jpg', format: 'image/jpeg' } },
          { motivation: 'painting', target: 'mixed#xywh=100,100,400,100&t=0,5',
            body: { type: 'TextualBody', value: '<p>Press Play</p>', format: 'text/html' } },
          { motivation: 'painting', target: 'mixed',
            body: { type: 'Video', id: 'video.mp4', format: 'video/mp4' } },
        ] }],
      }],
    });
    expect(parsed.canvases[0].media.paintedContent).toHaveLength(3);
    expect(parsed.canvases[0].media.paintedContent.find((item) => item.type === 'text')).toMatchObject({
      type: 'text', value: '<p>Press Play</p>', temporal: { start: 0, end: 5 },
    });
  });

  it('preserves visible painted text on an image canvas', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest',
      items: [{
        type: 'Canvas', id: 'canvas', width: 10000, height: 5000,
        items: [{ items: [
          { motivation: 'painting', body: { id: 'image.jpg', type: 'Image' } },
          { motivation: 'painting', target: 'canvas#xywh=100,200,3000,1000',
            body: {
              type: 'TextualBody', language: 'en', format: 'text/html',
              value: '<p style="font-size:500px;background-color:rgba(0,0,0,.5);padding:100px">Caption</p>',
            } },
        ] }],
      }],
    });

    expect(parsed.canvases[0].paintedContent).toContainEqual(expect.objectContaining({
      type: 'text',
      value: expect.stringContaining('font-size:500px'),
      xywh: [100, 200, 3000, 1000],
      painted: true,
    }));
  });

  it('preserves sequential timed images for a duration-based canvas', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest',
      behavior: ['repeat'],
      items: [{
        type: 'Canvas', id: 'canvas', width: 1000, height: 500, duration: 4,
        items: [{ items: [
          { motivation: 'painting', target: 'canvas#t=0,2',
            body: { type: 'Image', id: 'one.jpg', service: [{ id: 'one-service', type: 'ImageService3' }] } },
          { motivation: 'painting', target: 'canvas#t=2,4',
            body: { type: 'Image', id: 'two.jpg', service: [{ id: 'two-service', type: 'ImageService3' }] } },
        ] }],
      }],
    });

    expect(parsed.behavior).toContain('repeat');
    expect(parsed.canvases[0].timedImages).toHaveLength(2);
    expect(parsed.canvases[0].timedImages[1].temporal).toMatchObject({ start: 2, end: 4 });
    expect(parsed.canvases[0].timedImages[1].image.serviceUrl).toBe('two-service');
  });

  it('keeps ordered range fragments and external annotation links', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest',
      items: [{
        type: 'Canvas', id: 'c1', items: [{ items: [{
          motivation: 'painting', body: { type: 'Image', id: 'one.jpg' },
        }] }],
      }, {
        type: 'Canvas', id: 'c2', items: [{ items: [{
          motivation: 'painting', body: { type: 'Image', id: 'two.jpg' },
        }] }],
        annotations: [{ items: [{
          type: 'Annotation', motivation: 'tagging',
          body: [
            { type: 'TextualBody', value: 'Fountain' },
            { type: 'SpecificResource', source: 'https://www.wikidata.org/wiki/Q1' },
          ],
          target: {
            source: { id: 'c2', type: 'Canvas', partOf: [{ id: 'manifest', type: 'Manifest' }] },
            selector: { type: 'FragmentSelector', value: 'xywh=1,2,3,4' },
          },
        }] }],
      }],
      structures: [{
        id: 'article', type: 'Range', label: { en: ['Article'] }, behavior: ['sequence'],
        items: [
          { type: 'Canvas', id: 'c2', selector: { type: 'FragmentSelector', value: 'xywh=10,20,30,40' } },
          { type: 'Canvas', id: 'c1' },
        ],
      }],
    });
    expect(parsed.structures[0]).toMatchObject({ sequence: true });
    expect(parsed.structures[0].targets).toEqual([
      { canvasIndex: 1, temporal: null, xywh: [10, 20, 30, 40] },
      { canvasIndex: 0, temporal: null, xywh: null },
    ]);
    expect(parsed.canvases[1].annotations[0]).toMatchObject({
      externalLink: 'https://www.wikidata.org/wiki/Q1',
      manifestLink: 'manifest',
    });
  });

  it('normalizes sequential A/V files on one canvas timeline', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest',
      items: [{
        type: 'Canvas', id: 'video', duration: 10,
        items: [{ items: [
          { motivation: 'painting', body: { type: 'Video', id: 'one.mp4', duration: 4 }, target: 'video#t=0,4' },
          { motivation: 'painting', body: { type: 'Video', id: 'two.mp4', duration: 6 }, target: 'video#t=4,10' },
        ] }],
      }],
    });
    expect(parsed.canvases[0].media.segments).toEqual([
      expect.objectContaining({ url: 'one.mp4', start: 0, end: 4 }),
      expect.objectContaining({ url: 'two.mp4', start: 4, end: 10 }),
    ]);
  });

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

  it('parses IIIF Georeference Annotation control points without treating them as geographic annotations', () => {
    const georeference = {
      id: 'georef', motivation: 'georeferencing', target: 'canvas',
      body: {
        type: 'FeatureCollection', transformation: { type: 'polynomial', options: { order: 1 } },
        features: [
          { id: 'a', properties: { resourceCoords: [0, 0] }, geometry: { type: 'Point', coordinates: [4, 51] } },
          { id: 'b', properties: { resourceCoords: [100, 0] }, geometry: { type: 'Point', coordinates: [5, 51] } },
          { id: 'c', properties: { resourceCoords: [100, 100] }, geometry: { type: 'Point', coordinates: [5, 52] } },
        ],
      },
    };
    expect(parseGeographicAnnotations([georeference])).toEqual([]);
    expect(parseGeoreferenceAnnotations([georeference], true, 'page')).toMatchObject([{
      id: 'georef', target: 'canvas', pageId: 'page',
      transformation: { type: 'polynomial', options: { order: 1 } },
      gcps: [
        { resourceCoords: [0, 0], geoCoords: [4, 51], featureId: 'a' },
        { resourceCoords: [100, 0], geoCoords: [5, 51], featureId: 'b' },
        { resourceCoords: [100, 100], geoCoords: [5, 52], featureId: 'c' },
      ],
    }]);
    expect(affineMapCorners(parseGeoreferenceAnnotations([georeference])[0].gcps, 100, 100))
      .toEqual([[4, 51], [5, 51], [5, 52], [4, 52]]);
  });

  it('converts standalone Georeference Annotations and reports incomplete GCPs without dropping the image', () => {
    const annotation = {
      id: 'standalone', type: 'Annotation', motivation: 'georeferencing',
      target: {
        type: 'ImageService3', id: 'https://example.test/iiif/map',
        width: 200, height: 100,
      },
      body: {
        type: 'FeatureCollection',
        features: [
          { properties: { resourceCoords: [0, 0] }, geometry: { type: 'Point', coordinates: [0, 0] } },
          { properties: { resourceCoords: [200, 100] }, geometry: { type: 'Point', coordinates: [1, 1] } },
        ],
      },
    };
    const manifest = georeferenceAnnotationToManifest(annotation);
    expect(manifest.items[0]).toMatchObject({
      id: 'https://example.test/iiif/map#canvas',
      items: [{ items: [{ motivation: 'painting' }] }],
    });
    const parsed = parseIIIFManifest(annotation);
    expect(parsed.canvases[0].image.serviceUrl).toBe('https://example.test/iiif/map');
    expect(parsed.canvases[0].georeferenceAnnotations[0]).toMatchObject({ bodyLoaded: true });
    expect(parsed.canvases[0].georeferenceAnnotations[0].warnings.join(' ')).toMatch(/Only 2 valid.*at least 3/);
  });

  it('converts the Allmaps standalone AnnotationPage response shape', () => {
    const annotation = {
      type: 'AnnotationPage', id: 'https://annotations.example/image',
      items: [{
        id: 'map', type: 'Annotation', motivation: 'georeferencing',
        target: { type: 'SpecificResource', source: {
          id: 'https://images.example/iiif/map', type: 'ImageService2', width: 7991, height: 6634,
          partOf: [{ id: 'https://catalog.example/canvas', type: 'Canvas' }],
        }, selector: { type: 'SvgSelector', value: '<svg><polygon points="0,0 10,0 10,10 0,10" /></svg>' } },
        body: { type: 'FeatureCollection', features: [
          { properties: { resourceCoords: [0, 0] }, geometry: { type: 'Point', coordinates: [0, 0] } },
          { properties: { resourceCoords: [10, 0] }, geometry: { type: 'Point', coordinates: [1, 0] } },
          { properties: { resourceCoords: [0, 10] }, geometry: { type: 'Point', coordinates: [0, 1] } },
        ] },
      }],
    };
    const parsed = parseIIIFManifest(annotation);
    expect(parsed.canvases).toHaveLength(1);
    expect(parsed.canvases[0]).toMatchObject({
      kind: 'canvas',
      image: { serviceUrl: 'https://images.example/iiif/map', width: 7991, height: 6634 },
    });
    expect(parsed.canvases[0].georeferenceAnnotations[0]).toMatchObject({
      id: 'map', usable: true,
      selector: { type: 'SvgSelector' },
    });
  });

  it('rejects malformed georeference GCPs and collinear overlays', () => {
    const annotation = (features) => ({
      motivation: 'georeferencing', target: 'canvas',
      body: { type: 'FeatureCollection', features },
    });
    expect(parseGeoreferenceAnnotations([annotation([
      { properties: { resourceCoords: [1, 2, 3] }, geometry: { type: 'Point', coordinates: [4, 5] } },
      { properties: { resourceCoords: [1, 2] }, geometry: { type: 'LineString', coordinates: [[4, 5], [5, 6]] } },
    ])])[0].warnings.join(' ')).toMatch(/malformed.*at least 3/);
    expect(affineMapCorners([
      { resourceCoords: [0, 0], geoCoords: [0, 0] },
      { resourceCoords: [1, 0], geoCoords: [1, 0] },
      { resourceCoords: [2, 0], geoCoords: [2, 0] },
    ], 2, 2)).toBeNull();
  });

  it('defers referenced georeference bodies and converts image API selectors to source coordinates', () => {
    const referenced = parseGeoreferenceAnnotations([{
      motivation: 'georeferencing', target: 'canvas', body: { id: 'gcps.json' },
    }], true, 'annotations/page.json');
    expect(referenced[0]).toMatchObject({
      bodyRefUrl: 'gcps.json', bodyLoaded: false, gcps: [],
    });

    const annotation = normalizeImageApiGeoreference({
      target: { type: 'SpecificResource', selector: {
        type: 'ImageApiSelector', region: '100,200,400,200', size: '200,', rotation: '90',
      } },
      body: { type: 'FeatureCollection', features: [{
        properties: { resourceCoords: [0, 0] }, geometry: { type: 'Point', coordinates: [1, 2] },
      }] },
    }, 1000, 800);
    expect(annotation.body.features[0].properties.resourceCoords).toEqual([100, 400]);
    expect(annotation.target.selector).toMatchObject({ type: 'SvgSelector' });
    expect(annotation.target.selector.value).toContain('100,200 500,200 500,400 100,400');
    expect(normalizeSvgGeoreference({ target: { selector: {
      type: 'SvgSelector', value: '<svg><rect x="10" y="20" width="30" height="40" /></svg>',
    } } }, 100, 100).target.selector.value).toContain('10,20 40,20 40,60 10,60');
    expect(normalizeSvgGeoreference({ target: {} }, 100, 50).target.selector.value)
      .toContain('0,0 100,0 100,50 0,50');
  });

  it('marks malformed georeference masks unusable without rejecting the annotation', () => {
    const parsed = parseGeoreferenceAnnotations([{
      id: 'bad-mask', motivation: 'georeferencing',
      target: {
        type: 'SpecificResource', source: 'canvas',
        selector: { type: 'SvgSelector', value: '<svg viewBox="0 0 100 100"><polygon points="0,0 5,5" /></svg>' },
      },
      body: { type: 'FeatureCollection', features: [
        { properties: { resourceCoords: [0, 0] }, geometry: { type: 'Point', coordinates: [0, 0] } },
        { properties: { resourceCoords: [10, 0] }, geometry: { type: 'Point', coordinates: [1, 0] } },
        { properties: { resourceCoords: [0, 10] }, geometry: { type: 'Point', coordinates: [0, 1] } },
      ] },
    }])[0];
    expect(parsed.usable).toBe(false);
    expect(parsed.gcps).toHaveLength(3);
    expect(parsed.warnings.join(' ')).toMatch(/SVG selector mask/);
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

  it('provides an SVG thumbnail for canvases with no image source', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest',
      items: [{ type: 'Canvas', id: 'missing', label: { en: ['Missing'] }, items: [] }],
    });
    expect(parsed.canvases[0].image.thumbnail).toMatch(/^data:image\/svg\+xml,/);
    expect(decodeURIComponent(parsed.canvases[0].image.thumbnail)).toContain('Missing');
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
    expect(parseAnnotationItems([{
      body: { value: 'Point' }, target: { source: 'canvas', selector: { type: 'PointSelector', x: 12, y: 34 } },
    }])[0]).toMatchObject({ xywh: [12, 34, 1, 1], point: true });
  });

  it('selects annotation Choice text by language and changes at runtime', () => {
    const raw = {
      type: 'Choice', items: [
        { type: 'TextualBody', language: 'en', value: 'Koto carried in a bag' },
        { type: 'TextualBody', language: 'ja', value: '袋に収められた琴' },
      ],
    };
    expect(parseAnnotationItems([{ body: raw, target: 'canvas' }], true, 'en')[0].text)
      .toBe('Koto carried in a bag');
    expect(parseAnnotationItems([{ body: raw, target: 'canvas' }], true, 'ja')[0].text)
      .toBe('袋に収められた琴');
  });

  it('gives full-canvas textual annotations a canvas-sized overlay', () => {
    const parsed = parseIIIFManifest({
      type: 'Manifest',
      items: [{
        type: 'Canvas', id: 'canvas', width: 4032, height: 3024,
        items: [{ items: [{ motivation: 'painting', body: { id: 'base.jpg', type: 'Image' } }] }],
        annotations: [{ items: [{
          motivation: 'commenting', body: { type: 'TextualBody', value: '<p>Note</p>' }, target: 'canvas',
        }] }],
      }],
    });
    expect(parsed.canvases[0].annotations[0].xywh).toEqual([0, 0, 4032, 3024]);
  });

  it('preserves Image annotation bodies for Notes display', () => {
    expect(parseAnnotationItems([{
      body: { id: 'detail.jpg', type: 'Image', format: 'image/jpeg' }, target: 'canvas',
    }])[0]).toMatchObject({ imageUrl: 'detail.jpg', text: '' });
  });

  it('retains hotspot canvas destinations', () => {
    const [note] = parseAnnotationItems([{
      body: [
        { type: 'TextualBody', value: 'Fountain' },
        { type: 'SpecificResource', source: { id: 'canvas-2', type: 'Canvas' } },
      ],
      target: 'canvas-1#xywh=1,2,3,4',
    }]);
    expect(note.linkTarget).toBe('canvas-2');
  });

  it('recognizes SpecificResource annotation text and style metadata', () => {
    const [annotation] = parseAnnotationItems([{
      stylesheet: 'https://example.test/style.css',
      body: {
        type: 'SpecificResource', styleClass: 'author1note',
        source: { type: 'TextualBody', value: '<p>Styled note</p>' },
      },
      target: {
        source: 'canvas',
        styleClass: 'author1highlight',
        selector: { type: 'FragmentSelector', value: 'xywh=1,2,3,4' },
      },
    }]);
    expect(annotation).toMatchObject({
      text: '<p>Styled note</p>',
      stylesheet: 'https://example.test/style.css',
      bodyStyleClass: 'author1note',
      targetStyleClass: 'author1highlight',
      xywh: [1, 2, 3, 4],
    });

  });

  it('parses SVG path selectors as polygon boundaries', () => {
    const [annotation] = parseAnnotationItems([{
      body: { type: 'TextualBody', value: 'Fountain' },
      target: { source: 'canvas', selector: {
        type: 'SvgSelector',
        value: `<svg><path d="M1,2 L10,2 L10,20 L1,2"/></svg>`,
      } },
    }]);
    expect(annotation.polygon).toEqual([[1, 2], [10, 2], [10, 20], [1, 2]]);
  });
});
