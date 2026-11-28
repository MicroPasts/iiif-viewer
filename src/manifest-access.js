export function manifestReplacement(result, expectedKind = 'manifest') {
  const candidates = result.status === 302 ? [result.location] :
    Array.isArray(result.substitute) ? result.substitute : [result.substitute];
  const resource = candidates.find((candidate) => {
    const type = candidate?.type || candidate?.['@type'];
    const collection = type === 'Collection' || type === 'sc:Collection';
    const manifest = type === 'Manifest' || type === 'sc:Manifest';
    return !type || (expectedKind === 'collection' ? collection
      : expectedKind === 'manifest' ? manifest : collection || manifest);
  });
  const url = typeof resource === 'string' ? resource : resource?.id || resource?.['@id'] || null;
  if (result.status === 302 && !url) throw new Error(`The authorization redirect does not contain a compatible ${expectedKind || 'manifest or collection'}.`);
  return url;
}

export async function fetchManifestReplacement(viewer, url, signal) {
  const parsed = new URL(url, window.location.href);
  if (parsed.protocol !== 'https:' &&
      !(parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname))) {
    throw new Error('Authorization replacement resources require HTTPS.');
  }
  if (parsed.username || parsed.password) throw new Error('Authorization replacement URLs must not contain credentials.');
  const response = await fetch(viewer.resolveUrl(parsed.href, 'manifest'), {
    signal, credentials: 'omit', redirect: 'error',
  });
  if (!response.ok) throw new Error(`Could not load authorization replacement: HTTP ${response.status}.`);
  return response.json();
}
