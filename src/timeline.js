import { parseTimelineItems } from './nav-date.js';

export class Timeline {
  constructor(host, onSelect) {
    this.host = host;
    this.onSelect = onSelect;
    host.addEventListener('click', (event) => {
      const button = event.target.closest('[data-timeline-index]');
      if (button && host.contains(button)) this.onSelect(Number(button.dataset.timelineIndex));
    });
  }

  render(items, activeIndex = null) {
    const entries = parseTimelineItems(items);
    this.host.replaceChildren();
    this.host.hidden = entries.length === 0;
    if (!entries.length) return false;
    const heading = document.createElement('h3');
    heading.textContent = 'Timeline';
    const list = document.createElement('ol');
    list.className = 'iiif-timeline-list';
    for (const entry of entries) {
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.timelineIndex = String(entry.index);
      const time = document.createElement('time');
      time.dateTime = entry.navDate;
      time.textContent = entry.navDate;
      const label = document.createElement('span');
      label.textContent = entry.label;
      button.append(time, label);
      li.append(button);
      list.append(li);
    }
    this.host.append(heading, list);
    this.setActive(activeIndex);
    return true;
  }

  setActive(index) {
    this.host.querySelectorAll('[data-timeline-index]').forEach((button) => {
      if (Number(button.dataset.timelineIndex) === index) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
  }
}
