// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureKiosk, KioskController } from '../src/kiosk-controller.js';

afterEach(() => {
  vi.useRealTimers();
});

describe('kiosk configuration', () => {
  it('uses the default shortcut and timeout and accepts a custom shortcut', () => {
    expect(configureKiosk(false)).toBeNull();
    expect(configureKiosk(true)).toMatchObject({ shortcut: 'Ctrl+Alt+K', inactivityMs: 120000 });
    expect(configureKiosk({ shortcut: 'Meta+Shift+7', inactivityMs: 0 }))
      .toMatchObject({ key: '7', modifiers: ['meta', 'shift'], inactivityMs: 0 });
  });

  it('reschedules the inactivity timer on interaction and removes listeners on destroy', async () => {
    vi.useFakeTimers();
    const container = document.createElement('div');
    container.innerHTML = '<div><div data-el="viewer-root" tabindex="0"></div><div data-el="status-message"></div></div>';
    document.body.append(container);
    const wrapper = container.firstElementChild;
    const viewer = { container, wrapper, fullscreen: { enterPageMode: vi.fn(), enter: vi.fn(), exit: vi.fn() } };
    const kiosk = new KioskController(viewer, configureKiosk({ inactivityMs: 1000 }));
    kiosk.reset = vi.fn();
    kiosk.capture({ type: 'Manifest' }, null);
    await vi.advanceTimersByTimeAsync(900);
    wrapper.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(900);
    expect(kiosk.reset).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(100);
    expect(kiosk.reset).toHaveBeenCalledTimes(1);
    kiosk.destroy();
    wrapper.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, altKey: true, bubbles: true }));
    expect(viewer.fullscreen.exit).not.toHaveBeenCalled();
    container.remove();
  });

  it.each([
    null, 'on', [], { shortcut: 'K' }, { shortcut: 'Shift+K' },
    { shortcut: 'Ctrl+Ctrl+K' }, { shortcut: 'Ctrl+Escape' },
    { inactivityMs: -1 }, { inactivityMs: 1.5 }, { inactivityMs: 2147483648 },
  ])('rejects invalid configuration %j', (option) => {
    expect(() => configureKiosk(option)).toThrow(TypeError);
  });
});
