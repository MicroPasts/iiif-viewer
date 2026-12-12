function decodeContentState(value) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Content State is empty.');
  const raw = value.trim();
  if (raw.startsWith('{') || raw.startsWith('[')) return JSON.parse(raw);
  try {
    return JSON.parse(decodeURIComponent(raw));
  } catch {
    const normalized = raw.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(raw.length / 4) * 4, '=');
    let decoded;
    if (typeof atob === 'function') decoded = atob(normalized);
    else decoded = Buffer.from(normalized, 'base64').toString('utf8');
    try { return JSON.parse(decodeURIComponent(decoded)); }
    catch { return JSON.parse(decoded); }
  }
}

function parseTarget(target) {
  const id = typeof target === 'string'
    ? target
    : target?.id || target?.['@id'] || (typeof target?.source === 'string' ? target.source : target?.source?.id) || '';
  if (!id) return null;
  const [canvasId, fragment = ''] = id.split('#', 2);
  if (target?.type === 'Manifest' || target?.['@type'] === 'sc:Manifest') {
    return { canvasId: null, manifestUrl: canvasId, xywh: null };
  }
  const selector = target?.selector;
  const xywh = selector?.type === 'FragmentSelector'
    ? selector.value?.match(/xywh=(?:pixel:)?([0-9eE+.,-]+)/)?.[1]
    : fragment.match(/xywh=(?:pixel:)?([0-9eE+.,-]+)/)?.[1];
  const partOf = [target?.partOf].flat().flatMap((entry) => entry ? [entry] : []);
  const parent = partOf.find((entry) => entry?.type === 'Manifest' || /manifest/i.test(entry?.id || entry?.['@id'] || '')) || partOf[0];
  return {
    canvasId,
    manifestUrl: parent?.id || parent?.['@id'] || null,
    xywh: xywh ? xywh.split(',').map(Number) : null,
  };
}

export function normalizeContentState(state) {
  const source = typeof state === 'string' ? decodeContentState(state) : state;
  if (!source || typeof source !== 'object') throw new Error('Invalid Content State.');
  if (source.type === 'Collection' || source['@type'] === 'sc:Collection') {
    const manifestUrl = source.id || source['@id'];
    if (!manifestUrl) throw new Error('A Collection target is missing its id.');
    return [{ manifestUrl, canvasId: null, xywh: null }];
  }
  const annotation = source.type === 'Annotation' || source['@type'] === 'oa:Annotation' ? source : null;
  const targets = annotation
    ? (Array.isArray(annotation.target) ? annotation.target : [annotation.target])
    : (source.type === 'Canvas' || source['@type'] === 'sc:Canvas' ? [source] : []);
  const normalized = targets.map(parseTarget).filter(Boolean);
  if (!normalized.length) {
    const manifestId = source.id || source['@id'];
    if (manifestId && (source.type === 'Manifest' || source['@type'] === 'sc:Manifest')) {
      return [{ manifestUrl: manifestId, canvasId: null, xywh: null }];
    }
    throw new Error('Content State does not contain a Manifest or Canvas target.');
  }
  if (normalized.some((target) => !target.manifestUrl)) {
    throw new Error('A Content State canvas target is missing its containing Manifest.');
  }
  return normalized;
}

export async function resolveContentState(value, fetchImpl = fetch) {
  if (/^https?:\/\//i.test(value)) {
    const response = await fetchImpl(value, { headers: { Accept: 'application/json, application/ld+json' } });
    if (!response.ok) throw new Error(`Content State HTTP ${response.status}: ${response.statusText}`);
    return normalizeContentState(await response.json());
  }
  return normalizeContentState(value);
}
