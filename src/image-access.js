import { extractAuthServices } from './auth-service.js';
import { AuthPrompt } from './auth-prompt.js';

function replacementSource(result, viewer) {
  const candidates = result.status === 302 ? [result.location] : result.substitute || [];
  for (const resource of Array.isArray(candidates) ? candidates : [candidates]) {
    const id = typeof resource === 'string' ? resource : resource?.id || resource?.['@id'];
    if (!id) continue;
    const type = resource?.type || resource?.['@type'] || '';
    if (type.includes('ImageService') || /\/info\.json(?:\?|$)/.test(id)) {
      const info = /\/info\.json(?:\?|$)/.test(id) ? id : `${id.replace(/\/$/, '')}/info.json`;
      return viewer.resolveUrl(info, 'image');
    }
    if (!type || type === 'Image' || type === 'dctypes:Image') {
      return { type: 'image', url: viewer.resolveUrl(id, 'image') };
    }
  }
  return null;
}

export class ImageAccess {
  constructor(viewer, { anchor, label } = {}) {
    this.viewer = viewer;
    this.prompt = new AuthPrompt(viewer, { resourceType: 'image', anchor, label });
    this.generation = 0;
  }

  clear() {
    this.generation++;
    this.controller?.abort();
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
    this.prompt.clear();
  }

  async resolve(item, retry) {
    this.clear();
    const generation = this.generation;
    const controller = new AbortController();
    this.controller = controller;
    const image = item.image;
    const original = image.infoJsonUrl ? this.viewer.resolveUrl(image.infoJsonUrl, 'image') :
      image.staticUrl ? { type: 'image', url: this.viewer.resolveUrl(image.staticUrl, 'image') } : null;
    if (!original) return null;
    let source = original;
    let protectedResource = false;
    const savedAccess = this.lastItem === item ? this.lastAccess : null;
    const bearer = savedAccess?.version === 1 && savedAccess.token
      ? this.prompt.session.tokenFor(savedAccess.token) : null;
    const check = async (resource, status) => {
      if (!extractAuthServices(resource).length) return false;
      protectedResource = true;
      let replacement = null;
      const restricted = await this.prompt.inspect(resource, {
        status,
        retry,
        onAuthorized: (access) => {
          this.lastItem = item;
          this.lastAccess = access;
        },
        onResult: (result) => {
          replacement = replacementSource(result, this.viewer);
          if (result.status === 302 && !replacement) throw new Error('The image authorization redirect has no compatible resource.');
        },
      });
      if (generation !== this.generation) return true;
      if (replacement) {
        source = replacement;
        protectedResource = false;
      }
      return restricted && !replacement;
    };

    if (await check({ service: image.authServices }, 200)) return null;
    if (generation !== this.generation) return null;
    if (typeof source !== 'string' && source === original && protectedResource) {
      const requestUrl = new URL(source.url, window.location.href);
      if (bearer && (requestUrl.protocol !== 'https:' &&
          !(requestUrl.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(requestUrl.hostname)))) {
        throw new Error('Authenticated image requests require HTTPS.');
      }
      const response = await fetch(requestUrl.href, {
        signal: controller.signal,
        credentials: 'include',
        ...(bearer ? { headers: { Authorization: `Bearer ${bearer}` }, redirect: 'error' } : {}),
      });
      if (generation !== this.generation) return null;
      if (!response.ok) {
        if ([401, 403].includes(response.status) && await check({ service: image.authServices }, response.status)) return null;
        throw new Error(`Image access denied (HTTP ${response.status}).`);
      }
      if (bearer) {
        const blob = await response.blob();
        if (!blob.type.startsWith('image/')) throw new Error('The authenticated image response is not an image.');
        if (generation !== this.generation) return null;
        this.objectUrl = URL.createObjectURL(blob);
        return { source: { type: 'image', url: this.objectUrl }, protectedResource: false };
      }
      await response.body?.cancel();
      return { source, protectedResource };
    }
    if (typeof source !== 'string' || source !== original) {
      return { source, protectedResource };
    }
    let response;
    try {
      const requestUrl = new URL(source, window.location.href);
      if (bearer && (requestUrl.protocol !== 'https:' &&
          !(requestUrl.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(requestUrl.hostname)))) {
        throw new Error('Authenticated image requests require HTTPS.');
      }
      response = await fetch(source, {
        signal: controller.signal,
        credentials: protectedResource ? 'include' : 'same-origin',
        ...(bearer ? { headers: { Authorization: `Bearer ${bearer}` }, redirect: 'error' } : {}),
      });
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      if (protectedResource || bearer) throw error;
      return { source, protectedResource };
    }
    if (generation !== this.generation) return null;
    if (!response.ok && ![401, 403].includes(response.status)) return { source, protectedResource };
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('json')) {
      if (!response.ok) throw new Error(`Image information access denied (HTTP ${response.status}); no authorization services were provided.`);
      return { source, protectedResource };
    }
    const info = await response.json();
    if (bearer && response.ok) {
      const id = info.id || info['@id'];
      const requestUrl = new URL(source, window.location.href);
      if (!id || new URL(id, requestUrl.href).origin !== requestUrl.origin) {
        throw new Error('Authenticated image tiles must use the same origin as the image information URL.');
      }
    }
    const restrictedSize = response.ok && extractAuthServices(info).some((auth) => auth.version === 1) &&
      ((Number.isFinite(info.maxWidth) && image.width && info.maxWidth < image.width) ||
       (Number.isFinite(info.width) && image.width && info.width < image.width));
    if (await check(info, restrictedSize ? 401 : response.status)) {
      if (restrictedSize && generation === this.generation) return { source, protectedResource: false };
      return null;
    }
    if (generation !== this.generation) return null;
    if (!response.ok && source === original) throw new Error(`Image information access denied (HTTP ${response.status}).`);
    return { source: bearer && response.ok ? info : source, protectedResource, bearer };
  }

  destroy() {
    this.clear();
    this.prompt.destroy();
  }
}
