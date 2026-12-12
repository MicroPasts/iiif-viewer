import { parseTemporalFragment } from './temporal.js';

export function extractLangValue(val, preferredLang = 'en') {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'number') return String(val);

  if (Array.isArray(val)) {
    const localized = val.filter(
      (v) => v && typeof v === 'object' && v['@language'] === preferredLang
    );
    const languageEntries = val.filter(
      (v) => v && typeof v === 'object' && Object.hasOwn(v, '@language')
    );
    if (localized.length) return localized.map((v) => extractLangValue(v['@value'], preferredLang)).filter(Boolean).join('; ');
    if (languageEntries.length) {
      const fallback = languageEntries.find((v) => v['@language'] === 'none') || languageEntries[0];
      return extractLangValue(fallback['@value'], preferredLang);
    }
    return val
      .map((v) => extractLangValue(v, preferredLang))
      .filter(Boolean)
      .join('; ');
  }

  if (typeof val === 'object') {
    if (val['@value']) return String(val['@value']);
    const keys = Object.keys(val);
    if (keys.length === 0) return '';
    const langKey = keys.includes(preferredLang)
      ? preferredLang
      : keys.includes('none')
        ? 'none'
        : keys[0];
    const entries = val[langKey];
    return Array.isArray(entries) ? entries.join('; ') : String(entries);
  }

  return String(val);
}

function collectLanguagesFromValue(val, langSet) {
  if (!val || typeof val !== 'object') return;
  if (Array.isArray(val)) {
    val.forEach((v) => {
      if (v && typeof v === 'object' && v['@language'] && v['@language'] !== 'none') {
        langSet.add(v['@language']);
      }
    });
    return;
  }
  Object.keys(val).forEach((k) => {
    if (k !== 'none' && !k.startsWith('@')) {
      langSet.add(k);
    }
  });
}

function extractItemThumbnail(item) {
  const thumbs = Array.isArray(item.thumbnail)
    ? item.thumbnail
    : item.thumbnail
      ? [item.thumbnail]
      : [];
  const first = thumbs[0];
  if (!first) return null;
  return typeof first === 'string' ? first : first.id || first['@id'] || null;
}

export function isIIIFCollection(resource) {
  return resource?.type === 'Collection' || resource?.['@type'] === 'sc:Collection';
}

export function isGeoreferenceAnnotation(resource) {
  const motivations = Array.isArray(resource?.motivation)
    ? resource.motivation : [resource?.motivation];
  if (resource?.type === 'Annotation') return motivations.includes('georeferencing');
  return resource?.type === 'AnnotationPage' &&
    Array.isArray(resource.items) &&
    resource.items.some((item) => isGeoreferenceAnnotation(item));
}

function standaloneGeoreferenceTarget(annotation) {
  const target = annotation?.target;
  const source = target?.type === 'SpecificResource' ? target.source : target;
  return typeof source === 'string' ? source : source || null;
}

export function georeferenceAnnotationToManifest(annotation, { lang = 'en', targetResource = null } = {}) {
  if (!isGeoreferenceAnnotation(annotation)) return null;
  const annotations = annotation.type === 'AnnotationPage'
    ? annotation.items.filter((item) => isGeoreferenceAnnotation(item))
    : [annotation];
  const canvases = [];
  const canvasByTarget = new Map();

  for (const item of annotations) {
    const originalTarget = standaloneGeoreferenceTarget(item);
    const target = targetResource || originalTarget;
    if (!target || typeof target !== 'object') continue;
    const targetId = target.id || target['@id'];
    if (!targetId) continue;
    let canvas = canvasByTarget.get(targetId);
    if (!canvas) {
      if (target.type === 'Canvas') {
        canvas = structuredClone(target);
      } else if (String(target.type || target['@type'] || '').includes('ImageService') ||
          target.protocol?.includes('iiif.io/api/image')) {
        canvas = {
          id: `${targetId}#canvas`,
          type: 'Canvas',
          label: { [lang]: [extractLangValue(item.label, lang) || 'Georeferenced image'] },
          width: target.width || null,
          height: target.height || null,
          items: [{
            id: `${targetId}#painting-page`,
            type: 'AnnotationPage',
            items: [{
              id: `${targetId}#painting`,
              type: 'Annotation',
              motivation: 'painting',
              target: `${targetId}#canvas`,
              body: {
                id: `${targetId}/full/max/0/default.jpg`,
                type: 'Image',
                width: target.width || null,
                height: target.height || null,
                service: [target],
              },
            }],
          }],
        };
      } else {
        continue;
      }
      canvas.annotations = [...(canvas.annotations || [])];
      canvasByTarget.set(targetId, canvas);
      canvases.push(canvas);
    }

    const clonedAnnotation = structuredClone(item);
    if (targetResource) {
      if (clonedAnnotation.target?.type === 'SpecificResource') clonedAnnotation.target.source = structuredClone(targetResource);
      else clonedAnnotation.target = structuredClone(targetResource);
    }
    canvas.annotations.push({
      id: `${item.id || targetId}#georeference-page`,
      type: 'AnnotationPage',
      items: [clonedAnnotation],
    });
  }
  if (!canvases.length) return null;
  const firstTarget = standaloneGeoreferenceTarget(annotations[0]);
  const parent = Array.isArray(firstTarget?.partOf) ? firstTarget.partOf[0] : firstTarget?.partOf;
  return {
    id: parent?.id || annotation.id || canvases[0].id,
    type: 'Manifest',
    label: annotation.label || parent?.label || { [lang]: ['Georeferenced IIIF resource'] },
    items: canvases,
  };
}

export function parseIIIFCollection(collection, preferredLang = 'en', baseUrl = '') {
  if (!isIIIFCollection(collection)) throw new Error('Invalid IIIF Collection JSON.');
  const absolute = (url) => {
    if (!url || typeof url !== 'string') return null;
    try { return baseUrl ? new URL(url, baseUrl).href : url; }
    catch { throw new Error(`Invalid IIIF resource URL: ${url}`); }
  };
  const id = absolute(collection.id || collection['@id']);
  const base = id || baseUrl;
  const resolveMember = (url) => {
    if (!url || typeof url !== 'string') return null;
    try { return base ? new URL(url, base).href : url; }
    catch { throw new Error(`Invalid IIIF resource URL: ${url}`); }
  };
  const entries = Array.isArray(collection.items) ? collection.items : [
    ...(collection.collections || []).map((item) => ({ item, kind: 'collection' })),
    ...(collection.manifests || []).map((item) => ({ item, kind: 'manifest' })),
    ...(collection.members || []).map((item) => ({ item })),
  ];
  const items = entries.map((entry) => {
    const raw = entry.item || entry;
    if (!raw || typeof raw !== 'object') return null;
    const type = raw.type || raw['@type'];
    const kind = isIIIFCollection(raw) || entry.kind === 'collection' ? 'collection'
      : type === 'Manifest' || type === 'sc:Manifest' || entry.kind === 'manifest' ? 'manifest' : null;
    if (!kind) return null;
    return {
      kind,
      id: resolveMember(raw.id || raw['@id']),
      label: extractLangValue(raw.label, preferredLang) || (kind === 'collection' ? 'Untitled collection' : 'Untitled manifest'),
      summary: extractLangValue(raw.summary || raw.description, preferredLang),
      thumbnail: resolveMember(extractItemThumbnail(raw)),
      navDate: typeof raw.navDate === 'string' ? raw.navDate : null,
      raw,
    };
  }).filter(Boolean);
  return {
    id,
    label: extractLangValue(collection.label, preferredLang) || 'Untitled collection',
    summary: extractLangValue(collection.summary || collection.description, preferredLang),
    thumbnail: resolveMember(extractItemThumbnail(collection)),
    metadata: (collection.metadata || []).map((entry) => ({
      rawLabel: entry.label, rawValue: entry.value,
      label: extractLangValue(entry.label, preferredLang),
      value: extractLangValue(entry.value, preferredLang),
    })),
    items,
    raw: collection,
    baseUrl,
  };
}

function extractImageFromPaintingBody(rawBody, fallbackWidth = null, fallbackHeight = null) {
  let serviceUrl = null;
  let serviceProfile = null;
  let serviceDetails = null;
  let staticUrl = null;
  let width = fallbackWidth;
  let height = fallbackHeight;

  if (!rawBody) {
    return { serviceUrl, serviceProfile, serviceDetails, staticUrl, width, height };
  }

  const body =
    rawBody.type === 'SpecificResource' && rawBody.source ? rawBody.source : rawBody;

  staticUrl = body.id || body['@id'] || null;
  width = width || body.width || null;
  height = height || body.height || null;

  const services = Array.isArray(body.service)
    ? body.service
    : body.service
      ? [body.service]
      : [];
  const imgService = services.find(
    (s) =>
      String(s.type || s['@type'] || '').includes('ImageService') ||
      String(s.profile || '').includes('iiif.io/api/image')
  );
  if (imgService) {
    serviceUrl = (imgService.id || imgService['@id'] || '').replace(/\/$/, '');
    serviceProfile = imgService.type || imgService['@type'] || imgService.profile || null;
    serviceDetails = imgService;
  }

  return { serviceUrl, serviceProfile, serviceDetails, staticUrl, width, height };
}

function normalizeSceneSource(scene) {
  let modelUrl = null;
  let format = 'model/gltf-binary';
  let transforms = [];

  for (const page of scene.items || []) {
    const annos = page.items || [];
    for (const anno of annos) {
      const isPainting =
        anno.motivation === 'painting' ||
        (Array.isArray(anno.motivation) && anno.motivation.includes('painting'));
      if (!isPainting || !anno.body) continue;

      const bodies = Array.isArray(anno.body) ? anno.body : [anno.body];
      for (const rawBody of bodies) {
        if (rawBody.type === 'SpecificResource' && rawBody.source) {
          const src = Array.isArray(rawBody.source) ? rawBody.source[0] : rawBody.source;
          if (src?.type === 'Model' || /\.(glb|gltf)(\?|$)/i.test(src?.id || '')) {
            modelUrl = src.id || null;
            format = src.format || format;
            transforms = Array.isArray(rawBody.transform) ? rawBody.transform : [];
            break;
          }
        } else if (rawBody.type === 'Model' || /\.(glb|gltf)(\?|$)/i.test(rawBody.id || '')) {
          modelUrl = rawBody.id || null;
          format = rawBody.format || format;
          transforms = Array.isArray(rawBody.transform) ? rawBody.transform : [];
          break;
        }
      }
      if (modelUrl) break;
    }
    if (modelUrl) break;
  }

  return {
    modelUrl,
    format,
    transforms,
    thumbnail: extractItemThumbnail(scene),
  };
}

function normalizeImageSource(canvas, isV3) {
  let serviceUrl = null;
  let serviceProfile = null;
  let serviceDetails = null;
  let staticUrl = null;
  let width = canvas.width || null;
  let height = canvas.height || null;
  let paintingBody = null;

  if (isV3) {
    const annoPages = canvas.items || [];
    for (const page of annoPages) {
      const painting = (page.items || []).find(
        (a) =>
          a.motivation === 'painting' ||
          (Array.isArray(a.motivation) && a.motivation.includes('painting'))
      );
      if (painting && painting.body) {
        let rawBody = Array.isArray(painting.body) ? painting.body[0] : painting.body;
        if (rawBody?.type === 'Choice') rawBody = rawBody.items?.[0];
        const selector = rawBody?.type === 'SpecificResource' ? rawBody.selector : null;
        paintingBody = rawBody?.type === 'SpecificResource' ? rawBody.source : rawBody;
        ({ serviceUrl, serviceProfile, serviceDetails, staticUrl, width, height } =
          extractImageFromPaintingBody(rawBody, width, height));
        if (selector?.type === 'ImageApiSelector' && selector.region) {
          const [regionX, regionY, regionWidth, regionHeight] = selector.region.split(',').map(Number);
          if ([regionX, regionY, regionWidth, regionHeight].every(Number.isFinite) &&
              regionWidth > 0 && regionHeight > 0 && serviceUrl) {
            staticUrl = `${serviceUrl}/${selector.region}/max/0/default.jpg`;
            serviceUrl = null;
            serviceProfile = null;
            width = regionWidth;
            height = regionHeight;
          }
        }
        if (selector?.type === 'ImageApiSelector' && selector.rotation && serviceUrl) {
          staticUrl = `${serviceUrl}/full/max/${selector.rotation}/default.jpg`;
          serviceUrl = null;
          serviceProfile = null;
        }
        break;
      }
    }
  } else {
    const images = canvas.images || [];
    const painting = images[0];
    if (painting && painting.resource) {
      let res = painting.resource;
      if (res['@type'] === 'oa:Choice') res = res.default || (Array.isArray(res.item) ? res.item[0] : res.item);
      if (!res) return { serviceUrl, serviceProfile, infoJsonUrl: null, staticUrl, thumbnail: null, width, height };
      paintingBody = res;
      staticUrl = res['@id'] || res.id || null;
      width = width || res.width || null;
      height = height || res.height || null;

      const services = Array.isArray(res.service)
        ? res.service
        : res.service
          ? [res.service]
          : [];
      const imgService = services.find((service) =>
        !String(service?.type || service?.['@type'] || '').startsWith('Auth') &&
        !String(service?.profile || '').includes('/api/auth/'));
      if (imgService) {
        serviceUrl = (imgService['@id'] || imgService.id || '').replace(/\/$/, '');
        serviceProfile = imgService.profile || imgService['@type'] || null;
        serviceDetails = imgService;
      }
    }
  }

  const explicitThumb = extractItemThumbnail(canvas);
  const missing = !serviceUrl && !staticUrl;
  const missingLabel = extractLangValue(canvas.label, 'en') || 'Image unavailable';
  const missingSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 90"><rect width="120" height="90" rx="8" fill="#e2e8f0"/><path d="M38 28h44v36H38z" fill="#f8fafc" stroke="#64748b" stroke-width="3"/><path d="m43 57 12-13 8 8 7-7 8 12" fill="none" stroke="#94a3b8" stroke-width="3"/><circle cx="72" cy="38" r="4" fill="#94a3b8"/><path d="M34 20 86 70" stroke="#b91c1c" stroke-width="4"/><title>${missingLabel}</title></svg>`;
  const missingThumbnail = `data:image/svg+xml,${encodeURIComponent(missingSvg)}`;
  const thumbnail =
    explicitThumb || (serviceUrl ? `${serviceUrl}/full/!200,200/0/default.jpg` : staticUrl) ||
    (missing ? missingThumbnail : null);

  return {
    serviceUrl,
    serviceProfile,
    serviceDetails,
    authServices: [canvas, paintingBody, serviceDetails].flatMap((resource) =>
      Array.isArray(resource?.service) ? resource.service : resource?.service ? [resource.service] : []),
    infoJsonUrl: serviceUrl ? `${serviceUrl}/info.json` : null,
    staticUrl,
    thumbnail,
    width,
    height,
  };
}

function paintingCoversCanvas(annotation, canvas) {
  const target = annotation?.target || annotation?.on;
  const source = target?.source || target?.full;
  const targetId = typeof target === 'string' ? target :
    (typeof source === 'string' ? source : source?.id || source?.['@id']) || target?.id || target?.['@id'];
  const canvasId = canvas.id || canvas['@id'];
  let body = annotation?.body || annotation?.resource;
  if (Array.isArray(body)) body = body[0];
  if (body?.type === 'Choice') body = body.items?.[0];
  if (body?.['@type'] === 'oa:Choice') body = body.default || (Array.isArray(body.item) ? body.item[0] : body.item);
  const bodySource = body?.type === 'SpecificResource' ? body.source : null;
  const bodySourceId = typeof bodySource === 'string' ? bodySource : bodySource?.id || bodySource?.['@id'];
  return !target?.selector && !targetId?.includes('#') && !body?.selector && !body?.transform && !bodySourceId?.includes('#') &&
    (!targetId || !canvasId || targetId === canvasId);
}

function canvasPaintingAnnotations(canvas, isV3) {
  return isV3
    ? (canvas.items || []).flatMap((page) => page.items || [])
      .filter((a) => a.motivation === 'painting' || a.motivation?.includes?.('painting'))
    : canvas.images || [];
}

function normalizePaintedContent(canvas, preferredLang) {
  const expand = (body) => {
    if (!body) return [];
    if (Array.isArray(body)) return body.flatMap(expand);
    if (body.type === 'Choice') return (body.items || []).flatMap(expand);
    if (body.type === 'SpecificResource') return expand(body.source);
    return [body];
  };
  return canvasPaintingAnnotations(canvas, true).flatMap((annotation) => {
    const target = typeof annotation.target === 'string' ? annotation.target : annotation.target?.id || '';
    const fragment = annotation.target?.selector?.value || target.split('#')[1] || '';
    const xywhMatch = fragment.match(/xywh=(?:pixel:)?([0-9eE+.,-]+)/);
    const xywh = xywhMatch ? xywhMatch[1].split(',').map(Number) : null;
    const temporal = parseTemporalFragment(fragment);
    return expand(annotation.body).flatMap((entry) => {
      if (entry.type === 'TextualBody') {
        return [{
          type: 'text',
          value: extractLangValue(entry.value, preferredLang),
          language: entry.language || null,
          xywh,
          temporal,
          painted: true,
        }];
      }
      if (entry.type === 'Image' || String(entry.format || '').startsWith('image/')) {
        const image = extractImageFromPaintingBody(entry);
        const url = image.serviceUrl ? `${image.serviceUrl}/full/max/0/default.jpg` : image.staticUrl;
        return (xywh || temporal) && url
          ? [{
            type: 'image',
            url,
            label: extractLangValue(entry.label, preferredLang),
            xywh,
            temporal,
            painted: true,
            image,
          }]
          : [];
      }
      if (entry.type === 'Video' || entry.type === 'Audio' || entry.type === 'Sound' ||
          /^(video|audio)\//i.test(entry.format || '')) {
        return [{
          type: entry.type === 'Audio' || entry.type === 'Sound' || /^audio\//i.test(entry.format || '') ? 'audio' : 'video',
          url: entry.id || entry['@id'] || null,
          format: entry.format || '',
          temporal,
          xywh,
          painted: true,
        }];
      }
      return [];
    });
  });
}

function normalizeMedia(canvas, preferredLang) {
  const expand = (body) => {
    if (!body) return [];
    if (Array.isArray(body)) return body.flatMap(expand);
    if (body.type === 'Choice') return (body.items || []).flatMap(expand);
    if (body.type === 'SpecificResource') return expand(body.source);
    return [body];
  };
  const bodies = canvasPaintingAnnotations(canvas, true).flatMap((annotation) => expand(annotation.body));
  const body = bodies.find((candidate) => candidate.type === 'Video' || candidate.type === 'Audio' || candidate.type === 'Sound' ||
    /^(video|audio)\//i.test(candidate.format || ''));
  if (!body) return null;
  const type = body.type === 'Audio' || body.type === 'Sound' ? 'audio' : body.type === 'Video' ? 'video' :
    /^audio\//i.test(body.format || '') ? 'audio' : 'video';
  const alternatives = bodies
    .filter((candidate) => (candidate.type === 'Video' || candidate.type === 'Audio' || candidate.type === 'Sound' ||
      /^(video|audio)\//i.test(candidate.format || '')) &&
      (candidate.id || candidate['@id']))
    .map((candidate) => ({
      url: candidate.id || candidate['@id'],
      format: candidate.format || '',
      label: extractLangValue(candidate.label, preferredLang) || candidate.format || 'Alternative',
    }));
  const segments = canvasPaintingAnnotations(canvas, true).flatMap((annotation) => {
    const candidate = expand(annotation.body).find((entry) =>
      entry.type === 'Video' || entry.type === 'Audio' || entry.type === 'Sound' ||
      /^(video|audio)\//i.test(entry.format || ''));
    if (!candidate) return [];
    const fragment = typeof annotation.target === 'string' ? annotation.target.split('#')[1] || '' :
      annotation.target?.selector?.value || '';
    const temporal = parseTemporalFragment(fragment);
    const start = temporal?.start ?? 0;
    const end = temporal?.end ?? (start + (Number(candidate.duration) || 0));
    return [{
      url: candidate.id || candidate['@id'],
      format: candidate.format || '',
      label: extractLangValue(candidate.label, preferredLang) || candidate.format || 'Media',
      start,
      end: end || null,
      duration: Number(candidate.duration) || (end > start ? end - start : null),
    }];
  }).sort((a, b) => a.start - b.start);
  const canvasWidth = Number(canvas.width) || null;
  const canvasHeight = Number(canvas.height) || null;
  const paintedContent = normalizePaintedContent(canvas, preferredLang);
  const tracks = parseCaptionTracks(canvas.annotations || [], preferredLang);
  const placeholderCanvas = canvas.placeholderCanvas && typeof canvas.placeholderCanvas === 'object'
    ? canvas.placeholderCanvas : null;
  const accompanyingCanvas = canvas.accompanyingCanvas && typeof canvas.accompanyingCanvas === 'object'
    ? canvas.accompanyingCanvas : null;
  const placeholderImage = placeholderCanvas ? normalizeImageSource(placeholderCanvas, true) : null;
  const accompanyingImage = accompanyingCanvas ? normalizeImageSource(accompanyingCanvas, true) : null;
  const staticImageUrl = (image) => image?.serviceUrl
    ? `${image.serviceUrl}/full/max/0/default.jpg`
    : image?.staticUrl || null;
  const annotationTranscripts = parseTranscriptResources(canvas.annotations || [], preferredLang);
  const canvasRenderings = (Array.isArray(canvas.rendering) ? canvas.rendering : canvas.rendering ? [canvas.rendering] : [])
    .filter((resource) => resource?.id || resource?.['@id'])
    .map((resource) => ({
      id: resource.id || resource['@id'],
      label: extractLangValue(resource.label, preferredLang) || resource.format || 'Related resource',
      format: resource.format || '',
    }));
  const renderings = [...canvasRenderings];
  for (const resource of annotationTranscripts) {
    if (!renderings.some((item) => item.id === resource.id)) renderings.push(resource);
  }
  return {
    type, url: body.id || body['@id'] || null, format: body.format || '',
    alternatives,
    segments: segments.length > 1 ? segments : [],
    renderings,
    paintedContent,
    canvasWidth,
    canvasHeight,
    duration: Number.isFinite(canvas.duration) ? canvas.duration : Number.isFinite(body.duration) ? body.duration : null,
    poster: staticImageUrl(placeholderImage) || extractItemThumbnail(canvas) || extractItemThumbnail(body),
    accompanyingImage: accompanyingImage && (accompanyingImage.serviceUrl || accompanyingImage.staticUrl)
      ? {
          ...accompanyingImage,
          url: staticImageUrl(accompanyingImage),
          label: extractLangValue(accompanyingCanvas.label, preferredLang) || 'Accompanying image',
        }

      : null,
    placeholderLabel: placeholderCanvas
      ? extractLangValue(placeholderCanvas.label, preferredLang) || 'Media preview'
      : null,
    tracks,
    authServices: [...(Array.isArray(canvas.service) ? canvas.service : canvas.service ? [canvas.service] : []),
      ...(Array.isArray(body.service) ? body.service : body.service ? [body.service] : [])],
  };
}

export function parseCaptionTracks(pages = [], preferredLang = 'en') {
  const expand = (body) => {
    if (!body) return [];
    if (Array.isArray(body)) return body.flatMap(expand);
    if (body.type === 'Choice') return (body.items || []).flatMap(expand);
    if (body.type === 'SpecificResource') return expand(body.source);
    return [body];
  };
  return pages.flatMap((page) => page.items || page.resources || [])
    .filter((annotation) => {
      const motivations = Array.isArray(annotation.motivation) ? annotation.motivation : [annotation.motivation];
      return motivations.includes('supplementing');
    })
    .flatMap((annotation) => expand(annotation.body || annotation.resource))
    .filter((track) => (track.id || track['@id']) && /^text\/vtt(?:;|$)/i.test(track.format || ''))
    .map((track) => ({
      url: track.id || track['@id'],
      label: extractLangValue(track.label, preferredLang) || 'Captions',
      language: Array.isArray(track.language) ? track.language[0] : track.language || '',
      format: track.format || 'text/vtt',
    }));
}

export function parseTranscriptResources(pages = [], preferredLang = 'en') {
  const expand = (body) => {
    if (!body) return [];
    if (Array.isArray(body)) return body.flatMap(expand);
    if (body.type === 'Choice') return (body.items || []).flatMap(expand);
    if (body.type === 'SpecificResource') return expand(body.source);
    return [body];
  };
  const providesTranscript = (annotation) => {
    const provides = Array.isArray(annotation.provides) ? annotation.provides : [annotation.provides];
    return provides.some((value) => {
      const name = typeof value === 'string' ? value : value?.id || value?.['@id'] || value?.value;
      return String(name || '').toLowerCase().endsWith('/transcript') ||
        String(name || '').toLowerCase() === 'transcript';
    });
  };
  return (pages || []).flatMap((page) => page.items || page.resources || [])
    .filter((annotation) => {
      const motivations = Array.isArray(annotation.motivation) ? annotation.motivation : [annotation.motivation];
      return motivations.includes('supplementing') && providesTranscript(annotation);
    })
    .flatMap((annotation) => expand(annotation.body || annotation.resource))
    .filter((resource) => resource.id || resource['@id'])
    .map((resource) => ({
      id: resource.id || resource['@id'],
      label: extractLangValue(resource.label, preferredLang) || 'Transcript',
      language: Array.isArray(resource.language) ? resource.language[0] : resource.language || '',
      format: resource.format || '',
    }));
}

function normalizeCanvasLayers(canvas, isV3, preferredLang, positionedOnly = false) {
  const annotations = canvasPaintingAnnotations(canvas, isV3);
  const layers = [];
  for (const annotation of annotations) {
    const target = isV3 ? annotation.target : annotation.on;
    const targetId = typeof target === 'string' ? target : target?.id || target?.full || '';
    const fragment = target?.selector?.value || targetId.split('#')[1] || '';
    const region = fragment.match(/xywh=(?:pixel:)?([0-9eE+.,-]+)/)?.[1]?.split(',').map(Number);
    if (positionedOnly ? !region : region) continue;
    if (!positionedOnly && !paintingCoversCanvas(annotation, canvas)) continue;
    const raw = isV3 ? annotation.body : annotation.resource;
    const bodies = Array.isArray(raw) ? raw : [raw];
    for (const body of bodies) {
      const choices = body?.type === 'Choice' ? body.items || [] :
        body?.['@type'] === 'oa:Choice' ? [body.default, ...(body.item ? (Array.isArray(body.item) ? body.item : [body.item]) : [])] : [body];
      for (const choice of choices) {
        if (!choice || choice.transform) continue;
        const source = extractImageFromPaintingBody(choice);
        if (!isV3 && !source.serviceUrl && choice.service) {
          const candidates = Array.isArray(choice.service) ? choice.service : [choice.service];
          const service = candidates.find((candidate) =>
            !String(candidate?.type || candidate?.['@type'] || '').startsWith('Auth') &&
            !String(candidate?.profile || '').includes('/api/auth/'));
          source.serviceUrl = (service?.id || service?.['@id'] || '').replace(/\/$/, '') || null;
          source.serviceProfile = service?.profile || service?.['@type'] || null;
          source.serviceDetails = service || null;
        }
        if (!source.staticUrl && !source.serviceUrl) continue;
        const annotations = (choice.annotations || []).flatMap((page) => parseAnnotationItems(
          page.items || [], true, preferredLang
        ));
        const sourceId = annotations.find((annotation) => annotation.layerId)?.layerId ||
          choice.id || choice['@id'] || source.serviceUrl || null;
        const layerAnnotations = annotations.map((annotation) => ({
          ...annotation,
          layerId: sourceId,
        }));
        layers.push({
          ...source,
          id: sourceId,
          infoJsonUrl: source.serviceUrl ? `${source.serviceUrl}/info.json` : null,
          rawLabel: choice.label,
          label: extractLangValue(choice.label, preferredLang) || `Image ${layers.length + 1}`,
          position: region?.length === 4 && region.every(Number.isFinite)
            ? { xywh: region }
            : null,
          annotations: layerAnnotations,
        });
      }
    }
  }
  return layers;
}

function normalizePhysicalScale(canvas) {
  const dimension = canvas.physicalDimensions;
  const factor = { mm: 1, cm: 10, in: 25.4 }[dimension?.physicalUnits];
  const scale = Number(dimension?.physicalScale);
  if (!factor || !Number.isFinite(scale) || scale <= 0 ||
      !/^https?:\/\/iiif\.io\/api\/annex\/extensions\/physdim\/?$/.test(dimension?.profile || '')) return null;
  const millimeters = scale * factor;
  return Number.isFinite(millimeters) && millimeters > 0 ? millimeters : null;
}

function canvasesFromAnnotationPage(annoPage, preferredLang) {
  const items = Array.isArray(annoPage.items) ? annoPage.items : [];
  const paintingAnnos = items.filter(
    (a) =>
      a &&
      (a.motivation === 'painting' ||
        (Array.isArray(a.motivation) && a.motivation.includes('painting'))) &&
      a.body
  );

  return paintingAnnos.map((anno, idx) => {
    const rawBody = Array.isArray(anno.body) ? anno.body[0] : anno.body;
    const { serviceUrl, serviceProfile, serviceDetails, staticUrl, width, height } =
      extractImageFromPaintingBody(rawBody);

    const targetId =
      typeof anno.target === 'string'
        ? anno.target.split('#')[0]
        : anno.target?.id?.split('#')[0] || anno.id || `canvas-${idx}`;

    const label =
      extractLangValue(anno.label, preferredLang) ||
      extractLangValue(rawBody?.label, preferredLang) ||
      `Annotation Canvas ${idx + 1}`;

    const thumbnail =
      extractItemThumbnail(anno) ||
      (serviceUrl ? `${serviceUrl}/full/!200,200/0/default.jpg` : staticUrl);

    return {
      index: idx,
      kind: 'canvas',
      id: targetId,
      rawLabel: anno.label || rawBody?.label || label,
      label,
      navDate: null,
      image: {
        serviceUrl,
        serviceProfile,
        serviceDetails,
        infoJsonUrl: serviceUrl ? `${serviceUrl}/info.json` : null,
        staticUrl,
        thumbnail,
        width,
        height,
      },
      scene: null,
      annotations: [],
      geographicAnnotations: [],
      georeferenceAnnotations: [],
      externalAnnotationUrls: [],
      externalAnnotationsLoaded: true,
      navPlace: null,
      navPlaceRefUrl: null,
      navPlaceLoaded: true,
      metadata: [],
    };
  });
}

export function normalizeNavPlace(
  rawNavPlace,
  { scope = 'manifest', canvasIndex = null, canvasLabel = '', lang = 'en' } = {}
) {
  if (!rawNavPlace || typeof rawNavPlace !== 'object') {
    return { featureCollection: null, refUrl: null };
  }

  if (
    rawNavPlace.type === 'FeatureCollection' &&
    !Array.isArray(rawNavPlace.features) &&
    typeof rawNavPlace.id === 'string'
  ) {
    return { featureCollection: null, refUrl: rawNavPlace.id };
  }

  let rawFeatures = [];
  if (rawNavPlace.type === 'FeatureCollection' && Array.isArray(rawNavPlace.features)) {
    rawFeatures = rawNavPlace.features;
  } else if (rawNavPlace.type === 'Feature') {
    rawFeatures = [rawNavPlace];
  } else if (rawNavPlace.type && rawNavPlace.coordinates) {
    rawFeatures = [{ type: 'Feature', geometry: rawNavPlace, properties: {} }];
  } else {
    return { featureCollection: null, refUrl: null };
  }

  const features = rawFeatures
    .filter((f) => f && f.type === 'Feature' && f.geometry)
    .map((f, idx) => {
      const props = { ...(f.properties || {}) };
      const propLabel = props.label
        ? extractLangValue(props.label, lang)
        : canvasLabel || `${scope === 'canvas' ? 'Canvas' : 'Manifest'} Location ${idx + 1}`;
      return {
        type: 'Feature',
        id: f.id || `${scope}-${canvasIndex ?? 'm'}-${idx}`,
        geometry: f.geometry,
        properties: {
          ...props,
          _title: propLabel,
          _scope: scope,
          _canvasIndex: canvasIndex,
        },
      };
    });

  if (!features.length) {
    return { featureCollection: null, refUrl: null };
  }

  return {
    featureCollection: {
      type: 'FeatureCollection',
      features,
    },
    refUrl: null,
  };
}

export function annotationTextForLanguage(rawBody, preferredLang = 'en') {
  const bodies = Array.isArray(rawBody) ? rawBody : rawBody ? [rawBody] : [];
  return bodies.flatMap((body) => {
    const source = body?.type === 'SpecificResource' ? body.source : body;
    if (source?.type !== 'Choice') return [source?.value || source?.label || ''];
    const choices = source.items || [];
    const localized = choices.filter((choice) => choice.language === preferredLang);
    return (localized.length ? localized : choices).map((choice) => choice.value || choice.label || '');
  }).map((value) => extractLangValue(value, preferredLang)).filter(Boolean).join(' ');
}

export function parseAnnotationItems(items = [], isV3 = true, preferredLang = 'en') {
  const results = [];

  if (isV3) {
    items.forEach((anno) => {
      const rawBodies = Array.isArray(anno.body) ? anno.body : anno.body ? [anno.body] : [];
      const bodies = rawBodies.flatMap((body) => {
        if (body?.type !== 'Choice') return [body];
        const choices = body.items || [];
        const matching = choices.filter((choice) => choice.language === preferredLang);
        return matching.length ? matching : choices;
      });
      const text = annotationTextForLanguage(anno.body, preferredLang);
      const imageBody = bodies.find((body) => body?.type === 'Image' ||
        String(body?.format || '').startsWith('image/'));
      const imageUrl = imageBody?.id || imageBody?.['@id'] || null;
      const linkedTarget = Array.isArray(anno.body)
        ? anno.body.find((entry) => entry?.type === 'SpecificResource')
        : anno.body?.type === 'SpecificResource' && anno.body?.source?.type === 'Canvas'
          ? anno.body
          : null;
      const linkTarget = linkedTarget?.source?.id || linkedTarget?.source?.['@id'] || null;
      const externalBody = bodies.find((body) =>
        body?.type === 'SpecificResource' && body?.source &&
          body.source?.type !== 'Canvas');
      const externalLink = typeof externalBody?.source === 'string'
        ? externalBody.source
        : externalBody?.source?.id || externalBody?.source?.['@id'] ||
          (typeof externalBody?.source === 'string' ? externalBody.source : null);
      const sourcePartOf = anno.target?.source?.partOf;
      const manifestLink = (Array.isArray(sourcePartOf) ? sourcePartOf : sourcePartOf ? [sourcePartOf] : [])
        .find((entry) => entry?.type === 'Manifest')?.id || null;
      if (text || imageUrl || externalLink) {
        const source = anno.target?.source;
        const targetStr = typeof anno.target === 'string' ? anno.target :
          anno.target?.id || (typeof source === 'string' ? source : source?.id || source?.['@id']) || '';
        const selectorVal = anno.target?.selector?.value || targetStr;
        const xywhMatch = String(selectorVal).match(/xywh=(?:pixel:)?([0-9,.-]+)/);
        const imageRegion = anno.target?.selector?.type === 'ImageApiSelector'
          ? anno.target.selector.region?.split(',').map(Number)
          : null;
        const point = anno.target?.selector?.type === 'PointSelector'
          ? [Number(anno.target.selector.x), Number(anno.target.selector.y)]
          : null;
        const svg = anno.target?.selector?.type === 'SvgSelector'
          ? parseSvgPath(anno.target.selector.value)
          : null;
        results.push({
          id: anno.id || '',
          motivation: Array.isArray(anno.motivation)
            ? anno.motivation.join(', ')
            : anno.motivation || 'commenting',
          text,
          rawText: anno.body,
          imageUrl,
          linkTarget,
          externalLink,
          manifestLink,
          stylesheet: typeof anno.stylesheet === 'string' ? anno.stylesheet : null,
          bodyStyleClass: anno.body?.styleClass || null,
          targetStyleClass: anno.target?.styleClass || null,
          target: targetStr,
          xywh: xywhMatch ? xywhMatch[1].split(',').map(Number)
            : imageRegion?.every(Number.isFinite) ? imageRegion
            : point?.every(Number.isFinite) ? [...point, 1, 1] : null,
          layerId: typeof anno.target?.source === 'string' ? anno.target.source : null,
          point: point?.every(Number.isFinite) ? true : undefined,
          polygon: svg,
          temporal: parseTemporalFragment(String(selectorVal)),
        });
      }

    });
  } else {
    items.forEach((res) => {
      const chars = res.resource?.chars || '';
      if (chars) {
        const targetStr = typeof res.on === 'string' ? res.on : res.on?.full || '';
        const xywhMatch = String(targetStr).match(/#xywh=([0-9,.-]+)/);
        results.push({
          id: res['@id'] || '',
          motivation: res.motivation || 'sc:painting',
          text: chars,
          target: targetStr,
          xywh: xywhMatch ? xywhMatch[1].split(',').map(Number) : null,
        });
      }
    });
  }

  return results;
}

export function parseSvgPath(value) {
  const match = String(value || '').match(/<path\b[^>]*\bd=['"]([^'"]+)['"]/i);
  if (!match) return null;
  const commands = match[1].matchAll(/([ML])\s*([-+]?[\d.]+(?:e[-+]?\d+)?)\s*[, ]\s*([-+]?[\d.]+(?:e[-+]?\d+)?)/gi);
  const points = [...commands].map((command) => [Number(command[2]), Number(command[3])]);
  if (points.length < 3) return null;
  if (points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))) return points;
  return null;
}

function normalizeGeoGeometry(geometry) {
  if (!geometry || typeof geometry !== 'object') return null;
  const point = (p) => Array.isArray(p) && p.length >= 2 &&
    p.every(Number.isFinite) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
  const line = (points) => Array.isArray(points) && points.length >= 2 && points.every(point);
  const polygon = (rings) => {
    if (!Array.isArray(rings) || !rings.length) return null;
    const result = [];
    for (const ring of rings) {
      if (!Array.isArray(ring) || ring.length < 3 || !ring.every(point)) return null;
      const closed = ring.map((p) => [...p]);
      if (closed[0][0] !== closed.at(-1)[0] || closed[0][1] !== closed.at(-1)[1]) closed.push([...closed[0]]);
      if (closed.length < 4) return null;
      result.push(closed);
    }
    return result;
  };
  const coordinates = geometry.coordinates;
  if (geometry.type === 'Point' && point(coordinates)) return { type: 'Point', coordinates };
  if (geometry.type === 'MultiPoint' && Array.isArray(coordinates) && coordinates.length && coordinates.every(point)) return { type: 'MultiPoint', coordinates };
  if (geometry.type === 'LineString' && line(coordinates)) return { type: 'LineString', coordinates };
  if (geometry.type === 'MultiLineString' && Array.isArray(coordinates) && coordinates.length && coordinates.every(line)) return { type: 'MultiLineString', coordinates };
  if (geometry.type === 'Polygon') {
    const rings = polygon(coordinates);
    return rings ? { type: 'Polygon', coordinates: rings } : null;
  }
  if (geometry.type === 'MultiPolygon' && Array.isArray(coordinates) && coordinates.length) {
    const polygons = coordinates.map(polygon);
    return polygons.every(Boolean) ? { type: 'MultiPolygon', coordinates: polygons } : null;
  }
  return null;
}

export function parseGeographicAnnotations(items = [], isV3 = true, pageId = '') {
  return items.flatMap((annotation) => {
    if (!annotation || typeof annotation !== 'object') return [];
    if (annotation.motivation === 'georeferencing' ||
        annotation.motivation?.includes?.('georeferencing')) return [];
    const rawTarget = isV3 ? annotation.target : annotation.on;
    const rawBody = isV3 ? annotation.body : annotation.resource;
    const targets = Array.isArray(rawTarget) ? rawTarget : [rawTarget];
    const bodies = Array.isArray(rawBody) ? rawBody : [rawBody];
    return targets.flatMap((target) => {
      const source = typeof target === 'string' ? target :
        typeof target?.source === 'string' ? target.source : target?.source?.id || target?.source?.['@id'] || target?.full || target?.id;
      if (typeof source !== 'string' || !source) return [];
      if (target?.selector && (typeof target.selector.value !== 'string' ||
          (target.selector.type && !['FragmentSelector', 'oa:FragmentSelector'].includes(target.selector.type)) ||
          source.includes('#'))) return [];
      const selector = target?.selector ? target.selector.value : source.includes('#') ? source.slice(source.indexOf('#')) : '';
      if (selector && (typeof selector !== 'string' || !/^#?xywh=(?:pixel:)?\d+(?:\.\d+)?,\d+(?:\.\d+)?,\d+(?:\.\d+)?,\d+(?:\.\d+)?$/.test(selector))) return [];
      const xywh = selector ? selector.replace(/^#?xywh=(?:pixel:)?/, '').split(',').map(Number) : null;
      if (xywh && (!xywh.every(Number.isFinite) || xywh[2] <= 0 || xywh[3] <= 0)) return [];
      return bodies.flatMap((body) => {
        const features = body?.type === 'FeatureCollection' && Array.isArray(body.features) ? body.features :
          body?.type === 'Feature' ? [body] : [];
        return features.flatMap((feature) => {
          const geometry = normalizeGeoGeometry(feature?.geometry);
          if (!geometry) return [];
          return [{ id: annotation.id || annotation['@id'] || '', target: source.split('#')[0], pageId, xywh, feature: {
            type: 'Feature', id: feature.id, geometry, properties: { ...(feature.properties || {}) },
          } }];
        });
      });
    });
  });
}

export function parseGeoreferenceAnnotations(items = [], isV3 = true, pageId = '') {
  if (!isV3) return [];
  return items.flatMap((annotation) => {
    const motivations = Array.isArray(annotation?.motivation)
      ? annotation.motivation : [annotation?.motivation];
    if (!motivations.includes('georeferencing')) return [];
    const warnings = [];

    const rawTarget = annotation.target;
    const specific = rawTarget?.type === 'SpecificResource' || rawTarget?.source;
    const source = specific ? rawTarget.source : rawTarget;
    const target = typeof source === 'string' ? source.split('#')[0] :
      source?.id || source?.['@id'] || '';
    if (!target) warnings.push('The georeference target is missing or invalid.');

    const selector = specific ? rawTarget.selector || null : null;
    if (selector) {
      const value = selector.value || '';
      if (selector.type === 'SvgSelector') {
        const polygon = value.match(/<polygon\b[^>]*\bpoints\s*=\s*["']([^"']+)["']/i);
        const rect = value.match(/<rect\b([^>]*)>/i);
        const points = polygon?.[1]?.trim().split(/\s+/).map((pair) =>
          pair.split(',').map(Number)) || [];
        const rectWidth = Number(rect?.[1].match(/\bwidth\s*=\s*["']([\d.]+)["']/i)?.[1]);
        const rectHeight = Number(rect?.[1].match(/\bheight\s*=\s*["']([\d.]+)["']/i)?.[1]);
        const validPolygon = points.length >= 3 && points.every((point) =>
          point.length === 2 && point.every(Number.isFinite));
        const validRect = Boolean(rect) && rectWidth > 0 && rectHeight > 0;
        if ((!validPolygon && !validRect) || /<svg\b[^>]*\bviewBox\b/i.test(value) ||
            /\btransform\s*=/i.test(value) || /\br[xy]\s*=/i.test(rect?.[1] || '')) {
          warnings.push('The SVG selector mask is invalid or uses unsupported SVG attributes.');
        }
      } else if (!['ImageApiSelector', 'iiif:ImageApiSelector'].includes(selector.type)) {
        warnings.push(`The georeference selector type ${selector.type || '(missing)'} is unsupported.`);
      }
    }
    const rawBody = Array.isArray(annotation.body)
      ? annotation.body.find((item) => item?.type === 'FeatureCollection' || typeof item === 'string')
      : annotation.body;
    const body = typeof rawBody === 'string' ? { id: rawBody } : rawBody;
    const bodyRefUrl = body?.id && (!Array.isArray(body.features) || body.type !== 'FeatureCollection')
      ? body.id : '';
    if (!body || (!bodyRefUrl && (body.type !== 'FeatureCollection' || !Array.isArray(body.features)))) {
      warnings.push('The georeference body is missing or is not a GeoJSON Feature Collection.');
    }

    const gcps = (body?.features || []).flatMap((feature) => {
      const resourceCoords = feature?.properties?.resourceCoords;
      const geometry = feature?.geometry;
      if (geometry?.type !== 'Point' || !Array.isArray(resourceCoords) || resourceCoords.length !== 2 ||
          !resourceCoords.every(Number.isFinite) ||
          !Array.isArray(geometry.coordinates) || geometry.coordinates.length < 2 ||
          !geometry.coordinates.every(Number.isFinite) ||
          Math.abs(geometry.coordinates[0]) > 180 || Math.abs(geometry.coordinates[1]) > 90) {
        warnings.push(`A ground control point in ${annotation.id || 'the annotation'} is malformed.`);
        return [];
      }
      return [{
        resourceCoords: [...resourceCoords],
        geoCoords: geometry.coordinates.slice(0, 2),
        featureId: feature.id || '',
      }];
    });
    if (!bodyRefUrl && gcps.length < 3) {
      warnings.push(`Only ${gcps.length} valid ground control point${gcps.length === 1 ? '' : 's'} were found; at least 3 are required.`);
    } else if (!bodyRefUrl) {
      const points = gcps.map((gcp) => gcp.resourceCoords);
      const first = points[0];
      const hasNonCollinear = points.slice(1).some((point) =>
        points.slice(2).some((third) =>
          Math.abs((point[0] - first[0]) * (third[1] - first[1]) -
            (point[1] - first[1]) * (third[0] - first[0])) > 1e-9));
      if (!hasNonCollinear) warnings.push('The ground control points are collinear and cannot define a map placement.');
    }

    return [{
      id: annotation.id || '',
      target,
      pageId,
      selector,
      transformation: body.transformation && typeof body.transformation === 'object'
        ? { ...body.transformation, ...(body.transformation.options
          ? { options: { ...body.transformation.options } } : {}) }
        : null,
      gcps,
      resourceWidth: Number.isFinite(source?.width) ? source.width : null,
      resourceHeight: Number.isFinite(source?.height) ? source.height : null,
      bodyRefUrl,
      bodyLoaded: !bodyRefUrl,
      raw: structuredClone(typeof rawBody === 'string' ? { ...annotation, body } : annotation),
      warnings: [...new Set(warnings)],
      usable: Boolean(target && !warnings.some((warning) =>
        warning.includes('at least 3') || warning.includes('collinear') ||
        warning.includes('selector mask') || warning.includes('selector type'))),
    }];
  });
}

function extractAnnotations(canvas, isV3, preferredLang = 'en') {
  const annotations = [];
  const geographicAnnotations = [];
  const georeferenceAnnotations = [];
  const externalAnnotationUrls = [];
  const externalAnnotationGroups = [];

  if (isV3) {
    (canvas.annotations || []).forEach((page) => {
      if (Array.isArray(page.items) && page.items.length) {
        const parsed = parseAnnotationItems(page.items, true, preferredLang);
        for (const annotation of parsed) {
          if (!annotation.xywh && canvas.width && canvas.height &&
              annotation.target.split('#')[0] === (canvas.id || canvas['@id'])) {
            annotation.xywh = [0, 0, canvas.width, canvas.height];
          }
        }
        annotations.push(...parsed);
        geographicAnnotations.push(...parseGeographicAnnotations(page.items, true, page.id || ''));
        georeferenceAnnotations.push(...parseGeoreferenceAnnotations(page.items, true, page.id || ''));
      } else if (page.id) {
        externalAnnotationUrls.push(page.id);
        const collectionRef = (Array.isArray(page.partOf) ? page.partOf : page.partOf ? [page.partOf] : [])
          .find((entry) => entry?.type === 'AnnotationCollection');
        if (collectionRef) externalAnnotationGroups.push({
          url: page.id,
          id: collectionRef.id || collectionRef['@id'] || '',
          label: extractLangValue(collectionRef.label, preferredLang) || 'Annotation collection',
        });
      }
    });
  } else {
    (canvas.otherContent || []).forEach((list) => {
      if (Array.isArray(list.resources) && list.resources.length) {
        const parsed = parseAnnotationItems(list.resources, false, preferredLang);
        for (const annotation of parsed) {
          if (!annotation.xywh && canvas.width && canvas.height &&
              annotation.target.split('#')[0] === (canvas.id || canvas['@id'])) {
            annotation.xywh = [0, 0, canvas.width, canvas.height];
          }
        }
        annotations.push(...parsed);
        geographicAnnotations.push(...parseGeographicAnnotations(list.resources, false, list['@id'] || ''));
        georeferenceAnnotations.push(...parseGeoreferenceAnnotations(list.resources, false, list['@id'] || ''));
      } else if (list['@id']) {
        externalAnnotationUrls.push(list['@id']);
      }
    });
  }

  return { annotations, geographicAnnotations, georeferenceAnnotations, externalAnnotationUrls, externalAnnotationGroups };
}

function buildStructureTree(rawStructures, isV3, canvasIndexById, preferredLang) {
  if (!Array.isArray(rawStructures) || !rawStructures.length) return [];

  const rangeMap = new Map();
  rawStructures.forEach((r) => {
    const id = r.id || r['@id'];
    if (id) rangeMap.set(id, r);
  });

  const resolveCanvasTarget = (range, ancestors = new Set()) => {
    if (ancestors.has(range)) return null;
    const visited = new Set(ancestors);
    visited.add(range);
    const targets = isV3 ? range.items || [] : range.canvases || [];

    for (const target of targets) {
      const source = target?.source;
      const id = typeof target === 'string' ? target : target?.id || target?.['@id'] || (typeof source === 'string' ? source : source?.id) || '';
      const cleanId = id.split('#')[0];
      if (canvasIndexById.has(cleanId)) {
        return { canvasIndex: canvasIndexById.get(cleanId), temporal: parseTemporalFragment(target?.selector?.value || id) };
      }
      const embeddedRange = target?.type === 'Range' && Array.isArray(target.items) ? target : null;
      const nestedRange = embeddedRange || rangeMap.get(cleanId);
      if (nestedRange) {
        const nestedTarget = resolveCanvasTarget(nestedRange, visited);
        if (nestedTarget !== null) return nestedTarget;
      }
    }
    return null;
  };

  const resolveCanvasTargets = (range) => {
    const targets = isV3 ? range.items || [] : range.canvases || [];
    const resolved = [];
    for (const target of targets) {
      const source = target?.source;
      const id = typeof target === 'string' ? target : target?.id || target?.['@id'] ||
        (typeof source === 'string' ? source : source?.id) || '';
      const canvasIndex = canvasIndexById.get(id.split('#')[0]);
      if (!Number.isInteger(canvasIndex)) continue;
      const fragment = target?.selector?.value || id;
      const xywh = String(fragment).match(/xywh=(?:pixel:)?([0-9eE+.,-]+)/)?.[1]
        ?.split(',').map(Number);
      resolved.push({
        canvasIndex,
        temporal: parseTemporalFragment(fragment),
        xywh: xywh?.length === 4 && xywh.every(Number.isFinite) ? xywh : null,
      });
    }
    return resolved;
  };

  const referencedAsChild = new Set();
  rawStructures.forEach((r) => {
    const children = isV3 ? r.items || [] : r.ranges || [];
    children.forEach((c) => {
      const cid = typeof c === 'string' ? c : c.id || c['@id'];
      if (cid && rangeMap.has(cid)) referencedAsChild.add(cid);
    });
  });

  const convertNode = (range, depth = 0, visited = new Set()) => {
    const id = range.id || range['@id'] || `range-${depth}`;
    if (visited.has(id)) return null;
    visited.add(id);

    const rawChildren = isV3
      ? (range.items || []).filter(
          (i) =>
            (typeof i === 'object' && i.type === 'Range') ||
            rangeMap.has(typeof i === 'string' ? i : i.id)
        )
      : (range.ranges || [])
          .map((rid) => (typeof rid === 'string' ? rangeMap.get(rid) : rid))
          .filter(Boolean);

    const children = rawChildren
      .map((child) => {
        const resolved =
          typeof child === 'string'
            ? rangeMap.get(child)
            : child.items
              ? child
              : rangeMap.get(child.id) || child;
        return resolved ? convertNode(resolved, depth + 1, new Set(visited)) : null;
      })
      .filter(Boolean);

    const target = resolveCanvasTarget(range);
    if (target === null && children.length === 0) return null;
    const behavior = Array.isArray(range.behavior) ? range.behavior : range.behavior ? [range.behavior] : [];
    const thumbnail = extractItemThumbnail(range);
    const targets = resolveCanvasTargets(range);

    return {
      id,
      rawLabel: range.label,
      label: extractLangValue(range.label, preferredLang) || 'Section',
      canvasIndex: target?.canvasIndex ?? children[0]?.canvasIndex ?? 0,
      temporal: target?.temporal ?? children[0]?.temporal ?? null,
      xywh: targets[0]?.xywh || null,
      targets,
      thumbnail,
      noNav: behavior.includes('no-nav'),
      thumbnailNav: behavior.includes('thumbnail-nav'),
      sequence: behavior.includes('sequence'),
      viewingDirection: range.viewingDirection || null,
      children,
    };
  };

  const topNodes = rawStructures.filter((r) => {
    const id = r.id || r['@id'];
    const isTop = (r.behavior || []).includes('top');
    return !isTop && !referencedAsChild.has(id);
  });

  if (topNodes.length === 0) {
    const topWrapper = rawStructures.find((r) => (r.behavior || []).includes('top'));
    if (topWrapper) {
      const node = convertNode(topWrapper);
      return node?.children || [];
    }
  }

  return topNodes.map((r) => convertNode(r)).filter(Boolean);
}

export function parseIIIFManifest(manifest, preferredLang = 'en') {
  if (!manifest || typeof manifest !== 'object') {
    throw new Error('Invalid IIIF Manifest JSON.');
  }
  const standalone = georeferenceAnnotationToManifest(manifest, { lang: preferredLang });
  if (standalone) manifest = standalone;

  const contextStr = JSON.stringify(manifest['@context'] || '');
  const isV4 = contextStr.includes('/presentation/4/');
  const isV3 =
    isV4 ||
    contextStr.includes('/presentation/3/') ||
    manifest.type === 'Manifest' ||
    manifest.type === 'AnnotationPage' ||
    Array.isArray(manifest.items);

  const langSet = new Set();
  collectLanguagesFromValue(manifest.label, langSet);
  collectLanguagesFromValue(manifest.summary || manifest.description, langSet);
  (manifest.metadata || []).forEach((m) => {
    collectLanguagesFromValue(m.label, langSet);
    collectLanguagesFromValue(m.value, langSet);
  });
  const manifestCanvases = isV3 ? manifest.items || [] : manifest.sequences?.[0]?.canvases || [];
  manifestCanvases.forEach((canvas) => {
    collectLanguagesFromValue(canvas.label, langSet);
    collectLanguagesFromValue(canvas.summary, langSet);
    (canvas.metadata || []).forEach((m) => {
      collectLanguagesFromValue(m.label, langSet);
      collectLanguagesFromValue(m.value, langSet);
    });
    (canvas.annotations || []).forEach((page) => {
      (page.items || []).forEach((annotation) => {
        collectLanguagesFromValue(annotation.body?.value, langSet);
        collectLanguagesFromValue(annotation.body?.label, langSet);
      });
    });
  });
  (manifest.structures || []).forEach((range) => collectLanguagesFromValue(range.label, langSet));

  const id = manifest.id || manifest['@id'] || '';
  const rawLabel = manifest.label;
  const rawSummary = manifest.summary || manifest.description || '';
  const rawAttribution = manifest.requiredStatement?.value || manifest.attribution || '';
  const viewingDirection = ['left-to-right', 'right-to-left', 'top-to-bottom', 'bottom-to-top']
    .includes(manifest.viewingDirection) ? manifest.viewingDirection : 'left-to-right';
  const behavior = Array.isArray(manifest.behavior)
    ? manifest.behavior.filter((entry) => typeof entry === 'string')
    : typeof manifest.behavior === 'string' ? [manifest.behavior]
      : [];

  const rights =
    typeof manifest.rights === 'string'
      ? manifest.rights
      : typeof manifest.license === 'string'
        ? manifest.license
        : extractLangValue(manifest.license || '', preferredLang);

  const rawMetadata = (manifest.metadata || []).map((entry) => ({
    rawLabel: entry.label,
    rawValue: entry.value,
    label: extractLangValue(entry.label, preferredLang),
    value: extractLangValue(entry.value, preferredLang),
  }));

  const normalizeLinkedResources = (resources) => (Array.isArray(resources) ? resources : resources ? [resources] : [])
    .filter((resource) => resource && (resource.id || resource['@id']))
    .map((resource) => ({
      id: resource.id || resource['@id'],
      rawLabel: resource.label,
      label: extractLangValue(resource.label, preferredLang) || resource.format || 'Related resource',
      format: resource.format || '',
    }));
  const thumbnail = extractItemThumbnail(manifest);
  const renderings = normalizeLinkedResources(manifest.rendering);
  const providers = (Array.isArray(manifest.provider) ? manifest.provider : manifest.provider ? [manifest.provider] : [])
    .map((provider) => ({
      id: provider.id || provider['@id'] || '',
      rawLabel: provider.label,
      label: extractLangValue(provider.label, preferredLang) || 'Provider',
      homepage: normalizeLinkedResources(provider.homepage),
      logo: (() => {
        const logos = Array.isArray(provider.logo) ? provider.logo : provider.logo ? [provider.logo] : [];
        const logo = logos[0];
        return typeof logo === 'string' ? logo : logo?.id || logo?.['@id'] || null;
      })(),
    }));

  const seeAlso = (
    Array.isArray(manifest.seeAlso)
      ? manifest.seeAlso
      : manifest.seeAlso
        ? [manifest.seeAlso]
        : []
  )
    .map((item) => ({
      id: item.id || item['@id'] || '',
      label: extractLangValue(item.label, preferredLang) || item.format || 'Related Resource',
      format: item.format || '',
    }))
    .filter((s) => s.id);

  const homepage = (
    Array.isArray(manifest.homepage)
      ? manifest.homepage
      : manifest.homepage
        ? [manifest.homepage]
        : []
  )
    .map((item) => ({
      id: item.id || item['@id'] || '',
      label: extractLangValue(item.label, preferredLang) || 'Record Homepage',
    }))
    .filter((h) => h.id);

  const manifestNav = normalizeNavPlace(manifest.navPlace, {
    scope: 'manifest',
    canvasIndex: null,
    canvasLabel: extractLangValue(rawLabel, preferredLang),
    lang: preferredLang,
  });

  const canvases =
    manifest.type === 'AnnotationPage'
      ? canvasesFromAnnotationPage(manifest, preferredLang)
      : (isV3 ? manifest.items || [] : manifest.sequences?.[0]?.canvases || []).map(
          (c, index) => {
            const itemId = c.id || c['@id'] || `canvas-${index}`;
            const isScene = c.type === 'Scene';
            const canvasLabel =
              extractLangValue(c.label, preferredLang) ||
              (isScene ? `3D Scene ${index + 1}` : `Canvas ${index + 1}`);
            const { annotations, geographicAnnotations, georeferenceAnnotations, externalAnnotationUrls, externalAnnotationGroups } = extractAnnotations(c, isV3, preferredLang);
            const canvasNav = normalizeNavPlace(c.navPlace, {
              scope: 'canvas',
              canvasIndex: index,
              canvasLabel,
              lang: preferredLang,
            });

            const canvasMeta = (c.metadata || []).map((m) => ({
              rawLabel: m.label,
              rawValue: m.value,
              label: extractLangValue(m.label, preferredLang),
              value: extractLangValue(m.value, preferredLang),
            }));

            if (isScene) {
              const scene = normalizeSceneSource(c);
              return {
                index,
                kind: 'scene',
                id: itemId,
                rawLabel: c.label,
                label: canvasLabel,
                navDate: typeof c.navDate === 'string' ? c.navDate : null,
                image: {
                  serviceUrl: null,
                  serviceProfile: null,
                  infoJsonUrl: null,
                  staticUrl: null,
                  thumbnail: scene.thumbnail,
                  width: null,
                  height: null,
                },
                scene,
                annotations,
                geographicAnnotations,
                georeferenceAnnotations,
                externalAnnotationUrls,
                externalAnnotationGroups,
                externalAnnotationsLoaded: false,
                navPlace: canvasNav.featureCollection,
                navPlaceRefUrl: canvasNav.refUrl,
                navPlaceLoaded: !canvasNav.refUrl,
                metadata: canvasMeta,
              };
            }

            const media = isV3 ? normalizeMedia(c, preferredLang) : null;
            if (media) {
              return {
                index, kind: 'media', id: itemId, rawLabel: c.label, label: canvasLabel,
                navDate: typeof c.navDate === 'string' ? c.navDate : null, media,
                image: { thumbnail: media.poster, width: c.width || null, height: c.height || null },
                scene: null, annotations, geographicAnnotations, georeferenceAnnotations, externalAnnotationUrls, externalAnnotationsLoaded: false,
                externalAnnotationGroups,
                navPlace: canvasNav.featureCollection, navPlaceRefUrl: canvasNav.refUrl,
                navPlaceLoaded: !canvasNav.refUrl, metadata: canvasMeta,
              };
            }

            const image = normalizeImageSource(c, isV3);
            return {
              index,
              kind: 'canvas',
              id: itemId,
              behavior: Array.isArray(c.behavior) ? c.behavior :
                c.behavior ? [c.behavior] : [],
              rawLabel: c.label,
              label: canvasLabel,
              navDate: typeof c.navDate === 'string' ? c.navDate : null,
              image,
              layers: normalizeCanvasLayers(c, isV3, preferredLang),
              compositeLayers: normalizeCanvasLayers(c, isV3, preferredLang, true),
              paintedContent: normalizePaintedContent(c, preferredLang),
              imageCoversCanvas: paintingCoversCanvas(canvasPaintingAnnotations(c, isV3)[0], c),
              canvasWidth: c.width || null,
              canvasHeight: c.height || null,
              duration: Number.isFinite(c.duration) ? c.duration : null,
              timedImages: normalizePaintedContent(c, preferredLang).filter((content) =>
                content.type === 'image' && content.temporal),
              millimetersPerPixel: normalizePhysicalScale(c),
              scene: null,
              annotations,
              geographicAnnotations,
              georeferenceAnnotations,
              externalAnnotationUrls,
              externalAnnotationGroups,
              externalAnnotationsLoaded: false,
              navPlace: canvasNav.featureCollection,
              navPlaceRefUrl: canvasNav.refUrl,
              navPlaceLoaded: !canvasNav.refUrl,
              metadata: canvasMeta,
            };
          }
        );

  const canvasIndexById = new Map(canvases.map((c) => [c.id.split('#')[0], c.index]));
  const structures = buildStructureTree(manifest.structures || [], isV3, canvasIndexById, preferredLang);
  const sequenceRanges = structures.filter((structure) => structure.sequence);
  const sequence = sequenceRanges[0]?.targets || [];
  const hasScenes = canvases.some((c) => c.kind === 'scene');
  const startResource = manifest.start || manifest.startCanvas || null;
  const startTarget = typeof startResource === 'string'
    ? startResource
    : startResource?.type === 'SpecificResource'
      ? startResource?.source?.id || startResource?.source?.['@id'] || startResource?.source || ''
      : startResource?.id || startResource?.['@id'] || startResource?.source || '';
  const startCanvasId = String(startTarget).split('#')[0];
  const startCanvasIndex = canvases.findIndex((canvas) =>
    canvas.id.split('#')[0] === startCanvasId || canvas.id === startTarget);
  const startSelector = startResource?.selector;
  const startTime = Number(
    startSelector?.t ??
    startSelector?.value?.match?.(/(?:^|[&#])t=([0-9.]+)/)?.[1]
  );
  const startTemporal = Number.isFinite(startTime)
    ? { start: startTime, end: null }
    : null;

  return {
    version: isV4 || hasScenes ? '4.0' : isV3 ? '3.0' : '2.1',
    isV3,
    id,
    availableLanguages: Array.from(langSet),
    rawLabel,
    rawSummary,
    rawAttribution,
    label:
      extractLangValue(rawLabel, preferredLang) ||
      (manifest.type === 'AnnotationPage' ? 'IIIF Annotation Page' : 'Untitled IIIF Manifest'),
    summary: extractLangValue(rawSummary, preferredLang),
    attribution: extractLangValue(rawAttribution, preferredLang),
    rights,
    rawMetadata,
    metadata: rawMetadata,
    seeAlso,
    homepage,
    rendering: renderings,
    provider: providers,
    thumbnail,
    navPlace: manifestNav.featureCollection,
    navPlaceRefUrl: manifestNav.refUrl,
    navPlaceLoaded: !manifestNav.refUrl,
    canvases,
    structures,
    sequenceRanges,
    navigationOrder: sequence.length ? sequence.map((target) => target.canvasIndex) : null,
    viewingDirection,
    behavior,
    startCanvasIndex: startCanvasIndex >= 0 ? startCanvasIndex : null,
    startTemporal,
    start: startResource,
  };
}