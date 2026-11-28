// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthSession, checkAuthProbe, extractAuthServices, requestAuthToken } from '../src/auth-service.js';

afterEach(() => vi.unstubAllGlobals());

describe('authorization service detection', () => {
  it('finds an Auth 2 probe nested in an image service and its access services', () => {
    const token = { id: 'https://auth.example/token', type: 'AuthAccessTokenService2' };
    const logout = { id: 'https://auth.example/logout', type: 'AuthLogoutService2' };
    const access = { id: 'https://auth.example/login', type: 'AuthAccessService2',
      profile: 'active', service: [token, logout] };
    const probe = { id: 'https://auth.example/probe', type: 'AuthProbeService2', service: [access] };
    const result = extractAuthServices({ service: [{ type: 'ImageService3', service: [probe] }] });
    expect(result).toEqual([{ version: 2, probe, access: [{ version: 2, service: access,
      id: access.id, token, logout }] }]);
  });

  describe('token exchange', () => {
    it('accepts only matching origin, frame and message id, then removes the frame', async () => {
      const promise = requestAuthToken({ id: 'https://auth.example/token' });
      const frame = document.querySelector('iframe[title="Authorization token service"]');
      const url = new URL(frame.src);
      const messageId = url.searchParams.get('messageId');
      expect(url.searchParams.get('origin')).toBe(window.location.origin);
      window.dispatchEvent(new MessageEvent('message', { origin: 'https://attacker.example',
        source: frame.contentWindow, data: { messageId, accessToken: 'invalid' } }));
      window.dispatchEvent(new MessageEvent('message', { origin: url.origin,
        source: window, data: { messageId, accessToken: 'invalid' } }));
      window.dispatchEvent(new MessageEvent('message', { origin: url.origin,
        source: frame.contentWindow, data: { messageId: 'other', accessToken: 'invalid' } }));
      expect(frame.isConnected).toBe(true);
      window.dispatchEvent(new MessageEvent('message', { origin: url.origin,
        source: frame.contentWindow, data: { messageId, accessToken: 'valid', expiresIn: 60 } }));
      await expect(promise).resolves.toEqual({ token: 'valid', expiresIn: 60 });
      expect(frame.isConnected).toBe(false);
    });

    it('cleans up pending requests on abort', async () => {
      const controller = new AbortController();
      const promise = requestAuthToken({ id: 'https://auth.example/token' }, { signal: controller.signal });
      const frame = document.querySelector('iframe[title="Authorization token service"]');
      controller.abort();
      await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
      expect(frame.isConnected).toBe(false);
    });
  });

  it.each(['login', 'clickthrough', 'kiosk', 'external'])('recognizes the Auth 1 %s profile', (profile) => {
    const access = { '@id': 'https://auth.example/access',
      profile: `http://iiif.io/api/auth/1/${profile}`,
      service: [{ '@id': 'https://auth.example/token', profile: 'http://iiif.io/api/auth/1/token' }] };
    expect(extractAuthServices({ service: access })[0].access[0]).toMatchObject({
      version: 1, id: access['@id'], token: access.service[0],
    });
  });

  it('handles cyclic and unrelated service trees', () => {
    const image = { type: 'ImageService3' };
    image.service = [image];
    expect(extractAuthServices({ service: [image] })).toEqual([]);
  });
});

describe('Auth 2 probes', () => {
  it.each([
    { type: 'AuthProbeResult2', status: 200 },
    { type: 'AuthProbeResult2', status: 302, location: { id: 'https://example.org/redirect' } },
    { type: 'AuthProbeResult2', status: 401, substitute: [{ id: 'https://example.org/preview' }] },
    { type: 'AuthProbeResult2', status: 403, heading: { en: ['Access denied'] } },
  ])('returns probe result status $status', async (result) => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => result });
    vi.stubGlobal('fetch', fetch);
    const value = await checkAuthProbe({ id: 'https://auth.example/probe' }, {
      token: 'secret', fetchOptions: { credentials: 'include', headers: { 'X-Test': 'value' } },
    });

    expect(value).toEqual(result);
    expect(fetch.mock.calls[0][1].headers.get('Authorization')).toBe('Bearer secret');
    expect(fetch.mock.calls[0][1].credentials).toBe('include');
  });

  it('does not send unrelated configured authorization headers to the probe', async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ type: 'AuthProbeResult2', status: 200 }) });
    vi.stubGlobal('fetch', fetch);
    await checkAuthProbe({ id: 'https://auth.example/probe' }, { fetchOptions: { headers: { Authorization: 'Bearer unrelated' } } });
    expect(fetch.mock.calls[0][1].headers.has('Authorization')).toBe(false);
  });

  it('rejects invalid redirects and non-HTTPS probe URLs', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ type: 'AuthProbeResult2', status: 302 }),
    }));
    await expect(checkAuthProbe({ id: 'https://auth.example/probe' })).rejects.toThrow('no location');
    await expect(checkAuthProbe({ id: 'http://auth.example/probe' })).rejects.toThrow('require HTTPS');
    await expect(checkAuthProbe({ id: 'ftp://localhost/probe' })).rejects.toThrow('require HTTPS');
    await expect(checkAuthProbe({ id: 'https://user:password@auth.example/probe' })).rejects.toThrow('must not contain credentials');
  });
});
