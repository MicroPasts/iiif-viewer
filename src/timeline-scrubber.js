import { formatNavDate, parseTimelineItems } from './nav-date.js';

export class TimelineScrubber {
  constructor(host, onSelect, { collection = false, onPreview = null } = {}) {
    this.host = host;
    this.onSelect = onSelect;
    this.collection = collection;
    this.onPreview = onPreview;
    this.entries = [];
    this.language = 'en';
    const header = document.createElement('div');
    header.className = 'iiif-timeline-scrubber-header';
    const title = document.createElement('strong');
    title.textContent = collection ? 'Collection' : 'Canvases';
    this.count = document.createElement('span');
    this.count.className = 'iiif-timeline-scrubber-count';
    header.append(title, this.count);

    this.label = document.createElement('div');
    this.label.className = 'iiif-timeline-scrubber-label';
    this.date = document.createElement('time');
    this.date.className = 'iiif-timeline-scrubber-date';
    this.input = document.createElement('input');
    this.input.type = 'range';
    this.input.step = '1';
    this.input.setAttribute('aria-label', collection ? 'Dated collection timeline' : 'Dated canvas timeline');
    this.input.addEventListener('input', () => {
      const position = Number(this.input.value);
      const entry = this.entries[position];
      if (!entry) return;
      if (this.collection) {
        this.showPosition(position);
        this.onPreview?.(entry.index);
      }
      else this.onSelect(entry.index);
    });
    if (collection) {
      this.input.addEventListener('change', () => {
        const entry = this.entries[Number(this.input.value)];
        if (entry) this.onSelect(entry.index);
      });
    }

    const track = document.createElement('div');
    track.className = 'iiif-timeline-scrubber-track';
    this.markers = document.createElement('div');
    this.markers.className = 'iiif-timeline-scrubber-markers';
    this.markers.setAttribute('aria-hidden', 'true');
    track.append(this.markers, this.input);
    const endpoints = document.createElement('div');
    endpoints.className = 'iiif-timeline-scrubber-endpoints';
    this.start = document.createElement('span');
    this.end = document.createElement('span');
    endpoints.append(this.start, this.end);
    host.append(header, this.label, this.date, track, endpoints);
  }

  render(items, activeIndex = null, language = 'en') {
    this.language = language;
    this.entries = parseTimelineItems(items);
    if (!this.entries.length) {
      this.host.hidden = true;
      return false;
    }
    this.input.max = String(this.entries.length - 1);
    this.markers.replaceChildren();
    const markerCount = Math.min(this.entries.length, 40);
    for (let i = 0; i < markerCount; i++) {
      const marker = document.createElement('span');
      this.markers.append(marker);
    }
    this.start.textContent = formatNavDate(this.entries[0].navDate, language);
    this.end.textContent = this.entries.length > 1
      ? formatNavDate(this.entries.at(-1).navDate, language) : '';
    this.setActive(activeIndex);
    return true;
  }

  setActive(index) {
    if (!this.entries.length) return;
    const position = this.entries.findIndex((entry) => entry.index === index);
    this.showPosition(position < 0 && this.collection ? 0 : position);
  }

  showPosition(position) {
    const entry = this.entries[position];
    this.input.min = position < 0 ? '-1' : '0';
    this.input.value = String(position);
    this.markers.style.left = position < 0
      ? `calc(${100 / this.entries.length}% + ${0.55 - 1.1 / this.entries.length}rem)`
      : '';
    if (entry) {
      const formatted = formatNavDate(entry.navDate, this.language);
      this.label.textContent = entry.label;
      this.date.textContent = formatted;
      if (/^-?\d{4,6}-/.test(entry.navDate)) this.date.dateTime = entry.navDate;
      else this.date.removeAttribute('datetime');
      this.date.title = entry.navDate;
      this.count.textContent = `${position + 1} / ${this.entries.length}`;
      this.input.setAttribute('aria-valuetext', `${entry.label} — ${formatted} (${position + 1} of ${this.entries.length})`);
    } else {
      this.label.textContent = 'Current canvas has no valid navDate';
      this.date.textContent = 'Move the slider to select a dated canvas.';
      this.date.removeAttribute('datetime');
      this.date.removeAttribute('title');
      this.count.textContent = '';
      this.input.setAttribute('aria-valuetext', 'Current canvas has no valid navDate. Move the slider to select a dated canvas.');
    }
  }
}
