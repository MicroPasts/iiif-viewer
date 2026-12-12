import { Timeline } from './timeline.js';
import { createTranslator } from './i18n/index.js';

export class CollectionBrowser {
  constructor(wrapper, { onSelect, onNavigate, timeline = false, translate = (key) => key }) {
    this.wrapper = wrapper;
    this.host = wrapper.querySelector('[data-el="collection-browser"]');
    this.toggleButton = wrapper.querySelector('[data-action="toggle-collection"]');
    this.onSelect = onSelect;
    this.onNavigate = onNavigate;
    this.timelineEnabled = timeline;
    this.t = translate || createTranslator('en');
    this.toggleButton.title = this.t('viewer.collections');
    this.path = [];
    this.error = '';
    this.host.addEventListener('click', (event) => {
      const item = event.target.closest('[data-collection-item]');
      const crumb = event.target.closest('[data-collection-depth]');
      if (item) this.onSelect(Number(item.dataset.collectionItem));
      if (crumb) this.onNavigate(Number(crumb.dataset.collectionDepth));
      if (event.target.closest('[data-action="close-collection"]')) this.setOpen(false);
    });
    this.host.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        this.setOpen(false);
      }
    });
  }

  setTranslator(t) {
    this.t = t;
    this.toggleButton.title = t('viewer.collections');
  }

  setOpen(open) {
    this.host.hidden = !open;
    this.toggleButton.setAttribute('aria-expanded', String(open));
    this.toggleButton.title = this.t('viewer.collections');
    if (!open && this.host.contains(this.wrapper.getRootNode().activeElement)) this.toggleButton.focus();
  }

  setTranslator(translate) {
    this.t = translate;
  }

  setPath(path, resolveUrl, focus = false) {
    this.path = path;
    this.toggleButton.hidden = !path.length;
    if (!path.length) {
      this.setOpen(false);
      this.host.replaceChildren();
      return;
    }
    const node = (tag, text, className = '') => {
      const el = document.createElement(tag);
      el.textContent = text;
      if (className) el.className = className;
      return el;
    };
    const t = this.t;
    const collection = path[path.length - 1];
    const header = node('div', '', 'iiif-collection-header');
    const title = node('h2', this.t('viewer.collections'));
    title.tabIndex = -1;
    const close = node('button', this.t('collection.close'));
    close.type = 'button';
    close.dataset.action = 'close-collection';
    header.append(title, close);
    const nav = node('nav', '');
    nav.setAttribute('aria-label', this.t('collection.breadcrumbs'));
    path.forEach((part, depth) => {
      if (depth) nav.append(document.createTextNode(' / '));
      if (depth === path.length - 1) {
        const current = node('span', part.label);
        current.setAttribute('aria-current', 'page');
        nav.append(current);
      } else {
        const button = node('button', part.label);
        button.type = 'button';
        button.dataset.collectionDepth = String(depth);
        nav.append(button);
      }
    });
    const content = node('div', '', 'iiif-collection-content');
    if (collection.thumbnail) {
      const image = document.createElement('img');
      image.src = resolveUrl(collection.thumbnail, 'thumbnail');
      image.alt = '';
      image.className = 'iiif-collection-thumbnail';
      content.append(image);
    }
    if (collection.summary) content.append(node('p', collection.summary, 'iiif-collection-summary'));
    if (collection.metadata.length) {
      const dl = document.createElement('dl');
      for (const entry of collection.metadata) {
        dl.append(node('dt', entry.label), node('dd', entry.value));
      }
      content.append(dl);
    }
    if (this.timelineEnabled && this.timelineEnabled !== 'scrubber') {
      const timelineHost = node('section', '', 'iiif-timeline');
      timelineHost.setAttribute('aria-label', 'Collection timeline');
      new Timeline(timelineHost, this.onSelect, { translate: this.t }).render(collection.items);
      content.append(timelineHost);
    }
    const list = document.createElement('ul');
    if (!collection.items.length) content.append(node('p', this.t('collection.none')));
    collection.items.forEach((item, index) => {
      const li = document.createElement('li');
      const button = node('button', '', 'iiif-collection-item');
      button.type = 'button';
      button.dataset.collectionItem = String(index);
      if (item.thumbnail) {
        const image = document.createElement('img');
        image.src = resolveUrl(item.thumbnail, 'thumbnail');
        image.alt = '';
        image.className = 'iiif-collection-thumbnail';
        button.append(image);
      }
      const text = node('span', '');
      text.append(node('strong', item.label), node('small', this.t(`collection.${item.kind}`)));
      if (item.summary) text.append(node('small', item.summary));
      if (item.navDate) text.append(node('small', item.navDate));
      button.append(text);
      li.append(button);
      list.append(li);
    });
    content.append(list);
    const error = node('p', this.error, 'iiif-collection-error');
    error.setAttribute('role', 'alert');
    error.dataset.el = 'collection-error';
    this.host.replaceChildren(header, nav, error, content);
    if (focus) title.focus();
  }

  setError(message) {
    this.error = message || '';
    const error = this.host.querySelector('[data-el="collection-error"]');
    if (error) error.textContent = this.error;
  }
}
