const AUTH1_PROFILES = new Set([
  'http://iiif.io/api/auth/1/login',
  'http://iiif.io/api/auth/1/clickthrough',
  'http://iiif.io/api/auth/1/kiosk',
  'http://iiif.io/api/auth/1/external',
]);

function services(value) {
  if (!value) return [];
  return Array.isArray(value) ? value.filter(Boolean) : [value];
}

function identifier(service) {
  return service?.id || service?.['@id'] || null;
}

function type(service) {
  return service?.type || service?.['@type'] || '';
}

function isAuth1Access(service) {
  return type(service) === 'AuthCookieService1' || AUTH1_PROFILES.has(service.profile);
}

function nested(service, predicate) {
  return services(service.service).find(predicate) || null;
}

function secureServiceUrl(id) {
  const url = new URL(id, window.location.href);
  const localHttp = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
  if (url.protocol !== 'https:' && !localHttp) {
    throw new Error('Authorization services require HTTPS.');
  }
  if (url.username || url.password) throw new Error('Authorization service URLs must not contain credentials.');
  return url;
}

function accessService(service, version) {
  const token = nested(service, (child) => version === 2
    ? type(child) === 'AuthAccessTokenService2'
    : type(child) === 'AuthTokenService1' || child.profile === 'http://iiif.io/api/auth/1/token');
  const logout = nested(service, (child) => version === 2
    ? type(child) === 'AuthLogoutService2'
    : type(child) === 'AuthLogoutService1' || child.profile === 'http://iiif.io/api/auth/1/logout');
  return { version, service, id: identifier(service), token, logout };
}

/**
 * Extract authorization services from a resource's service tree.
 * The tree may include an Image API service containing authorization services.
 */
export function extractAuthServices(resource) {
  const result = [];
  const visited = new Set();
  function visit(service) {
    if (!service || typeof service !== 'object' || visited.has(service)) return;
    visited.add(service);
    if (type(service) === 'AuthProbeService2') {
      result.push({
        version: 2,
        probe: service,
        access: services(service.service)
          .filter((child) => type(child) === 'AuthAccessService2')
          .map((child) => accessService(child, 2)),
      });
      return;
    }
    if (isAuth1Access(service)) {
      result.push({ version: 1, probe: null, access: [accessService(service, 1)] });
      return;
    }
    if (type(service) === 'AuthAccessService2') {
      result.push({ version: 2, probe: null, access: [accessService(service, 2)] });
      return;
    }
    services(service.service).forEach(visit);
  }
  services(resource?.service).forEach(visit);
  return result;
}

/**
 * Auth 2 probe HTTP responses contain a JSON status describing the resource.
 * Auth 2 bearer tokens are valid for their probe only, not for content requests.
 */
export async function checkAuthProbe(probe, { token = null, fetchOptions = {}, signal } = {}) {
  const id = identifier(probe);
  if (!id) throw new Error('The authorization probe has no URL.');
  const url = secureServiceUrl(id);
  const headers = new Headers(fetchOptions.headers);
  headers.delete('Authorization');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(url.href, { ...fetchOptions, headers, signal, redirect: 'error' });
  if (!response.ok) throw new Error(`Authorization probe failed: HTTP ${response.status}.`);
  const result = await response.json();
  if (result?.type !== 'AuthProbeResult2' || !Number.isInteger(result.status)) {
    throw new Error('Invalid authorization probe response.');
  }
  if (![200, 302, 401, 403].includes(result.status)) {
    throw new Error(`Unsupported authorization probe status: ${result.status}.`);
  }
  if (result.status === 302 && !identifier(result.location)) {
    throw new Error('Authorization probe redirect has no location.');
  }
  return result;
}

export function requestAuthToken(service, { signal, timeout = 30000 } = {}) {
  const id = identifier(service);
  if (!id) return Promise.reject(new Error('The authorization token service has no URL.'));
  let url;
  try {
    url = secureServiceUrl(id);
  } catch (error) {
    return Promise.reject(error);
  }
  if (signal?.aborted) return Promise.reject(new DOMException('Authorization cancelled.', 'AbortError'));
  const messageId = crypto.randomUUID();
  url.searchParams.set('messageId', messageId);
  url.searchParams.set('origin', window.location.origin);
  const frame = document.createElement('iframe');
  frame.hidden = true;
  frame.title = 'Authorization token service';
  return new Promise((resolve, reject) => {
    let timer;
    const cleanup = () => {
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      signal?.removeEventListener('abort', onAbort);
      frame.remove();
    };
    const onAbort = () => {
      cleanup();
      reject(new DOMException('Authorization cancelled.', 'AbortError'));
    };
    const onMessage = (event) => {
      if (event.origin !== url.origin || event.source !== frame.contentWindow ||
          !event.data || typeof event.data !== 'object' || event.data.messageId !== messageId) return;
      cleanup();
      if (typeof event.data.accessToken !== 'string' || !event.data.accessToken) {
        reject(new Error('The authorization provider did not return an access token.'));
        return;
      }
      const expiresIn = event.data.expiresIn;
      if (expiresIn !== undefined && (!Number.isFinite(expiresIn) || expiresIn <= 0)) {
        reject(new Error('The authorization provider returned an invalid token expiry.'));
        return;
      }
      resolve({ token: event.data.accessToken, expiresIn: expiresIn ?? null });
    };
    window.addEventListener('message', onMessage);
    signal?.addEventListener('abort', onAbort, { once: true });
    timer = setTimeout(() => {
      cleanup();
      reject(new Error('The authorization token service did not respond.'));
    }, timeout);
    frame.src = url.href;
    document.body.append(frame);
  });
}

export class AuthSession {
  constructor({ fetchOptions = {}, tokens = null } = {}) {
    this.fetchOptions = fetchOptions;
    this.tokens = tokens || new Map();
    this.ownsTokens = !tokens;
    this.abort = new AbortController();
  }

  tokenFor(service) {
    const id = identifier(service);
    if (!id) return null;
    const entry = this.tokens.get(secureServiceUrl(id).href);
    if (!entry) return null;
    if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
      this.tokens.delete(secureServiceUrl(id).href);
      return null;
    }
    return entry.token;
  }

  async acquireToken(service) {
    const id = identifier(service);
    if (!id) throw new Error('The authorization token service has no URL.');
    const url = secureServiceUrl(id).href;
    const signal = this.abort.signal;
    const result = await requestAuthToken(service, { signal });
    if (signal.aborted) throw new DOMException('Authorization cancelled.', 'AbortError');
    this.tokens.set(url, {
      token: result.token,
      expiresAt: result.expiresIn === null ? null : Date.now() + result.expiresIn * 1000,
    });
  }

  async probe(auth, tokenService) {
    return checkAuthProbe(auth.probe, {
      token: tokenService ? this.tokenFor(tokenService) : null,
      fetchOptions: this.fetchOptions,
      signal: this.abort.signal,
    });
  }

  openAccess(access) {
    const signal = this.abort.signal;
    if (signal.aborted) return Promise.reject(new DOMException('Authorization cancelled.', 'AbortError'));
    if (!access.id) return Promise.reject(new Error('The authorization access service has no URL.'));
    const url = secureServiceUrl(access.id);
    const popup = window.open(url.href, '_blank', 'popup');
    if (!popup) return Promise.reject(new Error('The sign-in window was blocked. Allow popups and retry.'));
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        clearInterval(timer);
        signal.removeEventListener('abort', onAbort);
      };
      const onAbort = () => {
        cleanup();
        popup.close();
        reject(new DOMException('Authorization cancelled.', 'AbortError'));
      };
      const timer = setInterval(() => {
        if (popup.closed) {
          cleanup();
          resolve();
        }
      }, 250);
      signal.addEventListener('abort', onAbort, { once: true });
    });
  }

  clearToken(service) {
    const id = identifier(service);
    if (id) this.tokens.delete(secureServiceUrl(id).href);
  }

  cancelPending() {
    this.abort.abort();
    this.abort = new AbortController();
  }

  destroy() {
    this.abort.abort();
    if (this.ownsTokens) this.tokens.clear();
  }
}
