import { extractAuthServices, AuthSession } from './auth-service.js';
import { extractLangValue } from './parser.js';

export class AuthPrompt {
  constructor(viewer, { resourceType = 'manifest', anchor = null, label = null } = {}) {
    this.viewer = viewer;
    this.resourceType = resourceType;
    this.session = new AuthSession({
      fetchOptions: { credentials: viewer.options.fetchOptions.credentials },
      tokens: viewer.authTokens || null,
    });
    this.generation = 0;
    this.element = document.createElement('section');
    this.element.className = 'iiif-auth-prompt';
    this.customLabel = label;
    this.updateAriaLabel();
    this.element.hidden = true;
    (anchor || viewer.wrapper.querySelector('[data-el="toolbar"]')).after(this.element);
  }

  updateAriaLabel() {
    const t = this.viewer.t?.bind(this.viewer) ?? ((k) => k);
    this.element.setAttribute('aria-label', this.customLabel || (this.resourceType === 'media' ? t('auth.mediaAccess') :
      this.resourceType === 'image' ? t('auth.imageAccess') : t('auth.resourceAccess')));
  }

  clear() {
    this.generation++;
    this.session.cancelPending();
    this.element.hidden = true;
    this.element.replaceChildren();
  }

  async inspect(resource, { retry, onAuthorized, onResult, status = 200 }) {
    const auth = extractAuthServices(resource)[0];
    if (!auth) return false;
    const generation = this.generation;
    const access = auth.access.find((entry) => entry.token && this.session.tokenFor(entry.token)) || auth.access[0];
    let result = { status };
    if (auth.probe) result = await this.session.probe(auth, access?.token);
    if (generation !== this.generation) return true;
    if (result.status === 302 && onResult) {
      onResult(result);
      return false;
    }
    if (result.status === 200) {
      this.clear();
      if (access?.logout && access.token && this.session.tokenFor(access.token)) {
        this.showSignOut(access, retry);
      }
      this.notify('authorized', access, null);
      return false;
    }
    if (result.status === 302) throw new Error('Authorization probe redirects are not yet supported for manifests.');
    if (![401, 403].includes(result.status)) throw new Error(`Unsupported access status: ${result.status}.`);
    onResult?.(result);
    this.show(auth, access, result, retry, onAuthorized, generation);
    return true;
  }

  showSignOut(access, retry) {
    const button = document.createElement('button');
    button.type = 'button';
    const t = this.viewer.t?.bind(this.viewer) ?? ((k) => k);
    button.textContent = extractLangValue(access.logout.label, this.viewer.state.language) || t('auth.signOut');
    const error = document.createElement('p');
    error.setAttribute('role', 'alert');
    this.element.replaceChildren(button, error);
    this.element.hidden = false;
    button.addEventListener('click', async () => {
      const buttons = [...this.element.querySelectorAll('button')];
      buttons.forEach((element) => { element.disabled = true; });
      try {
        await this.session.openAccess({ id: access.logout.id || access.logout['@id'] });
        this.session.clearToken(access.token);
        this.clear();
        await retry();
      } catch (err) {
        if (err.name !== 'AbortError') {
          error.textContent = err.message;
          this.notify('error', access, err);
        }
      } finally {
        buttons.forEach((element) => { element.disabled = false; });
      }
    });
  }

  notify(status, access, error) {
    this.viewer.options.onAuthChange?.({ status, resourceType: this.resourceType, service: access?.service || null, error });
  }

  show(auth, access, result, retry, onAuthorized, generation) {
    const lang = this.viewer.state.language;
    const t = this.viewer.t?.bind(this.viewer) ?? ((k) => k);
    const service = access?.service || {};
    const heading = document.createElement('strong');
    heading.textContent = extractLangValue(result.heading || service.heading || service.label || service.confirmLabel, lang) || t('auth.accessRequired');
    const note = document.createElement('p');
    note.textContent = extractLangValue(result.note || service.note || service.description, lang);
    const error = document.createElement('p');
    error.setAttribute('role', 'alert');
    this.element.replaceChildren(heading, note, error);
    this.element.hidden = false;
    this.notify(result.status === 403 ? 'forbidden' : 'unauthorized', access, null);
    for (const choice of auth.access.length ? auth.access : [access]) {
      const choiceService = choice?.service || {};
      const profile = String(choiceService.profile || '');
      const interactive = Boolean(choice?.id && !/kiosk|external/.test(profile));
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = auth.access.length > 1
        ? extractLangValue(choiceService.label || choiceService.confirmLabel, lang) ||
          (interactive ? (/clickthrough/.test(profile) ? t('auth.acceptTerms') : t('auth.signIn')) : t('auth.retry'))
        : interactive ? (/clickthrough/.test(profile) ? t('auth.acceptTerms') : t('auth.signIn')) : t('auth.retry');
      this.element.append(button);
      button.addEventListener('click', async () => {
        const buttons = [...this.element.querySelectorAll('button')];
        buttons.forEach((element) => { element.disabled = true; });
        error.textContent = '';
        try {
          if (interactive) await this.session.openAccess(choice);
          if (generation !== this.generation) return;
          if (choice?.token) await this.session.acquireToken(choice.token);
          if (generation !== this.generation) return;
          if (auth.probe) {
            const next = await this.session.probe(auth, choice?.token);
            if (generation !== this.generation) return;
            if (next.status === 302) {
              await onAuthorized?.(choice);
              await retry();
              return;
            }
            if (next.status !== 200) {
              this.show(auth, choice, next, retry, onAuthorized, generation);
              return;
            }
          }
          this.clear();
          this.notify('authorized', choice, null);
          await onAuthorized?.(choice);
          await retry();
        } catch (err) {
          if (err.name !== 'AbortError' && generation === this.generation) {
            error.textContent = err.message;
            this.notify('error', choice, err);
          }
        } finally {
          buttons.forEach((element) => { element.disabled = false; });
        }
      });
    }
  }

  destroy() {
    this.clear();
    this.session.destroy();
    this.element.remove();
  }
}
