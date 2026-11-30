export function configureKiosk(option) {
  if (option === undefined || option === false) return null;
  if (option !== true && (!option || typeof option !== 'object' || Array.isArray(option))) {
    throw new TypeError('kiosk must be false, true, or an options object.');
  }
  const { shortcut = 'Ctrl+Alt+K', inactivityMs = 120000 } = option === true ? {} : option;
  if (typeof shortcut !== 'string') throw new TypeError('kiosk shortcut must be a keyboard shortcut.');
  const parts = shortcut.split('+').map((part) => part.trim().toLowerCase());
  const modifiers = parts.slice(0, -1);
  const key = parts.at(-1);
  if (!/^[a-z0-9]$/.test(key) || !modifiers.length ||
      modifiers.some((part) => !['ctrl', 'alt', 'shift', 'meta'].includes(part)) ||
      new Set(modifiers).size !== modifiers.length ||
      !modifiers.some((part) => ['ctrl', 'alt', 'meta'].includes(part))) {
    throw new TypeError('kiosk shortcut must contain Ctrl, Alt or Meta and one letter or digit, e.g. Ctrl+Alt+K.');
  }
  if (!Number.isInteger(inactivityMs) || inactivityMs < 0 || inactivityMs > 2147483647) {
    throw new TypeError('kiosk inactivityMs must be an integer between 0 and 2147483647.');
  }
  return { shortcut, key, modifiers, inactivityMs };
}

export class KioskController {
  constructor(viewer, options) {
    this.viewer = viewer;
    this.options = options;
    this.active = true;
    this.snapshot = null;
    this.timer = null;
    this.destroyed = false;
    this.onActivity = () => this.schedule();
    this.onKeyDown = (event) => {
      if (event.repeat || !event.composedPath().includes(viewer.container)) return;
      const { modifiers, key } = this.options;
      const keyMatches = event.key.toLowerCase() === key ||
        (event.shiftKey && /^[0-9]$/.test(key) && event.code === `Digit${key}`);
      if (!keyMatches ||
          event.ctrlKey !== modifiers.includes('ctrl') ||
          event.altKey !== modifiers.includes('alt') ||
          event.shiftKey !== modifiers.includes('shift') ||
          event.metaKey !== modifiers.includes('meta')) return;
      event.preventDefault();
      event.stopPropagation();
      this.toggle();
    };
    viewer.wrapper.classList.add('iiif-kiosk-capable', 'iiif-kiosk-mode');
    const root = viewer.wrapper.querySelector('[data-el="viewer-root"]');
    const shortcuts = root && viewer.wrapper.querySelector(`#${root.getAttribute('aria-describedby')}`);
    if (shortcuts) shortcuts.textContent = `When the viewer itself has focus, use left and right arrows to change canvas, plus or minus to zoom, zero to reset, I for the information panel, and ${options.shortcut} to toggle kiosk mode.`;
    for (const name of ['pointerdown', 'pointermove', 'wheel', 'keydown']) {
      viewer.wrapper.addEventListener(name, this.onActivity, { passive: true });
    }
    document.addEventListener('keydown', this.onKeyDown, true);
    viewer.fullscreen.enterPageMode();
    root?.focus();
  }

  capture(raw, sourceUrl) {
    if (this.snapshot) return;
    this.snapshot = { raw, sourceUrl };
    this.schedule();
  }

  schedule() {
    clearTimeout(this.timer);
    if (this.active && this.snapshot && this.options.inactivityMs && !this.resetting) {
      this.timer = setTimeout(() => this.reset(), this.options.inactivityMs);
    }
  }

  async reset() {
    if (!this.active || !this.snapshot || this.resetting || this.destroyed) return;
    this.resetting = true;
    clearTimeout(this.timer);
    const viewer = this.viewer;
    try {
      viewer.fetchAbortController?.abort();
      viewer.setLoading(false);
      viewer.osdController.resetFilters();
      viewer.syncFilterUI();
      viewer.wrapper.querySelector('[data-el="filter-bar"]')?.classList.add('hidden');
      viewer.wrapper.querySelector('[data-action="toggle-filters"]')?.setAttribute('aria-expanded', 'false');
      viewer.inspectionTools?.closePanels();
      if (viewer.inspectionTools) {
        viewer.inspectionTools.visible = false;
        viewer.inspectionTools.updateRuler();
      }
      viewer.setTheme(viewer.options.theme);
      viewer.setLanguage(viewer.options.language);
      viewer.sidebar.setOpen(viewer.options.showSidebar);
      viewer.sidebar.setTab(viewer.options.sidebarTabs[0]);
      await viewer.setManifest(this.snapshot.raw, { sourceUrl: this.snapshot.sourceUrl });
    } catch (error) {
      if (!this.destroyed) viewer.setError(`Could not reset kiosk: ${error.message}`);
    } finally {
      this.resetting = false;
      if (!this.destroyed) this.schedule();
    }
  }

  toggle() {
    this.active = !this.active;
    this.viewer.wrapper.classList.toggle('iiif-kiosk-mode', this.active);
    const status = this.viewer.wrapper.querySelector('[data-el="status-message"]');
    status.textContent = this.active ? 'Kiosk mode enabled.' : 'Kiosk mode disabled.';
    if (this.active) {
      this.viewer.wrapper.querySelector('[data-el="viewer-root"]')?.focus();
      this.viewer.fullscreen.enter().then(() => {
        if (this.active && !this.destroyed && this.viewer.fullscreen.fallback) {
          status.textContent = 'Browser fullscreen unavailable; page-filling mode is active.';
        }
      }).catch((error) => {
        if (!this.destroyed) this.viewer.setError(`Could not enter fullscreen: ${error.message}`);
      });
      this.reset();
    } else {
      clearTimeout(this.timer);
      this.viewer.fullscreen.exit();
    }
  }

  destroy() {
    this.destroyed = true;
    clearTimeout(this.timer);
    document.removeEventListener('keydown', this.onKeyDown, true);
    for (const name of ['pointerdown', 'pointermove', 'wheel', 'keydown']) {
      this.viewer.wrapper.removeEventListener(name, this.onActivity);
    }
  }
}
