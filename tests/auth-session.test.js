// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthSession } from '../src/auth-service.js';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('authorization session lifecycle', () => {
  it('stores tokens per endpoint, expires them and clears them on destroy', async () => {
    const session = new AuthSession();
    const tokenService = { id: 'https://auth.example/token' };
    const acquisition = session.acquireToken(tokenService);
    const frame = document.querySelector('iframe[title="Authorization token service"]');
    const url = new URL(frame.src);
    window.dispatchEvent(new MessageEvent('message', { origin: url.origin, source: frame.contentWindow,
      data: { messageId: url.searchParams.get('messageId'), accessToken: 'value', expiresIn: 1 } }));
    await acquisition;
    expect(session.tokenFor(tokenService)).toBe('value');
    expect(session.tokenFor({ id: 'https://auth.example/other' })).toBeNull();
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 2000);
    expect(session.tokenFor(tokenService)).toBeNull();
    session.destroy();
  });

  it('closes owned sign-in windows on destroy and rejects blocked popups', async () => {
    const popup = { closed: false, close: vi.fn() };
    const open = vi.spyOn(window, 'open').mockReturnValue(popup);
    const session = new AuthSession();
    const pending = session.openAccess({ id: 'https://auth.example/login' });
    session.destroy();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(popup.close).toHaveBeenCalledOnce();
    open.mockReturnValue(null);
    const other = new AuthSession();
    await expect(other.openAccess({ id: 'https://auth.example/login' })).rejects.toThrow('blocked');
    other.destroy();
  });

  it('continues once the sign-in window closes', async () => {
    vi.useFakeTimers();
    const popup = { closed: false, close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue(popup);
    const session = new AuthSession();
    const pending = session.openAccess({ id: 'https://auth.example/login' });
    popup.closed = true;
    await vi.advanceTimersByTimeAsync(250);
    await expect(pending).resolves.toBeUndefined();
    session.destroy();
    expect(popup.close).not.toHaveBeenCalled();
  });

  it('aborts pending token requests and removes their frame on destroy', async () => {
    const session = new AuthSession();
    const pending = session.acquireToken({ id: 'https://auth.example/token' });
    const frame = document.querySelector('iframe[title="Authorization token service"]');
    session.destroy();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(frame.isConnected).toBe(false);
  });

  it('does not store a token when cancellation races with a token response', async () => {
    const session = new AuthSession();
    const service = { id: 'https://auth.example/token' };
    const pending = session.acquireToken(service);
    const frame = document.querySelector('iframe[title="Authorization token service"]');
    const url = new URL(frame.src);
    window.dispatchEvent(new MessageEvent('message', { origin: url.origin, source: frame.contentWindow,
      data: { messageId: url.searchParams.get('messageId'), accessToken: 'value' } }));
    session.cancelPending();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(session.tokenFor(service)).toBeNull();
    session.destroy();
  });

  it('shares tokens without clearing other sessions when one session is destroyed', async () => {
    const tokens = new Map();
    const first = new AuthSession({ tokens });
    const second = new AuthSession({ tokens });
    const service = { id: 'https://auth.example/token' };
    const pending = first.acquireToken(service);
    const frame = document.querySelector('iframe[title="Authorization token service"]');
    const url = new URL(frame.src);
    window.dispatchEvent(new MessageEvent('message', { origin: url.origin, source: frame.contentWindow,
      data: { messageId: url.searchParams.get('messageId'), accessToken: 'value' } }));
    await pending;
    first.destroy();
    expect(second.tokenFor(service)).toBe('value');
    second.clearToken(service);
    expect(second.tokenFor(service)).toBeNull();
    second.destroy();
  });
});
