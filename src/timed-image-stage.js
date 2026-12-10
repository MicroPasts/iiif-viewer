import { formatTime } from './temporal.js';

export class TimedImageStage {
  constructor(host, { duration, images, repeat = false, onChange = () => {} }) {
    this.host = host;
    this.duration = Number(duration) || 0;
    this.images = images;
    this.repeat = repeat;
    this.onChange = onChange;
    this.currentTime = 0;
    this.playing = false;
    this.activeIndex = -1;
    this.startedAt = 0;
    this.frame = null;

    const controls = document.createElement('div');
    controls.className = 'iiif-timed-image-controls';
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'Timed image playback');
    controls.innerHTML = `
      <button type="button" data-timed-play aria-label="Play timeline"></button>
      <input type="range" min="0" max="${this.duration}" step="0.05" value="0" aria-label="Timeline position">
      <span data-timed-time>${formatTime(0)} / ${formatTime(this.duration)}</span>`;
    this.playButton = controls.querySelector('[data-timed-play]');
    this.range = controls.querySelector('input');
    this.time = controls.querySelector('[data-timed-time]');
    const markers = document.createElement('div');
    markers.className = 'iiif-timed-image-markers';
    for (const image of images) {
      if (!(image.temporal?.start > 0) || image.temporal.start >= this.duration) continue;
      const marker = document.createElement('span');
      marker.className = 'iiif-timed-image-marker';
      marker.style.left = `${image.temporal.start / this.duration * 100}%`;
      marker.title = `${formatTime(image.temporal.start)}: image change`;
      marker.setAttribute('aria-label', marker.title);
      markers.append(marker);
    }
    this.range.after(markers);
    this.playButton.addEventListener('click', () => this.playing ? this.pause() : this.play());
    this.range.addEventListener('input', () => {
      this.currentTime = Number(this.range.value);
      this.startedAt = performance.now() - this.currentTime * 1000;
      this.render();
    });
    host.append(controls);
    this.element = controls;
    this.updatePlayButton();
    this.render();
  }

  play() {
    if (!this.duration) return;
    if (this.currentTime >= this.duration) this.currentTime = 0;
    this.playing = true;
    this.startedAt = performance.now() - this.currentTime * 1000;
    this.updatePlayButton();
    this.tick();
  }

  pause() {
    this.playing = false;
    cancelAnimationFrame(this.frame);
    this.updatePlayButton();
  }

  updatePlayButton() {
    const label = this.playing ? 'Pause timeline' : 'Play timeline';
    this.playButton.setAttribute('aria-label', label);
    this.playButton.title = label;
    this.playButton.innerHTML = this.playing
      ? '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z"></path></svg>'
      : '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"></path></svg>';
  }

  tick = () => {
    if (!this.playing) return;
    this.currentTime = (performance.now() - this.startedAt) / 1000;
    if (this.currentTime >= this.duration) {
      if (this.repeat) {
        this.startedAt += this.duration * 1000;
        this.currentTime = 0;
      } else {
        this.currentTime = this.duration;
        this.pause();
      }
    }
    this.render();
    if (this.playing) this.frame = requestAnimationFrame(this.tick);
  };

  render() {
    const atEnd = this.currentTime >= this.duration;
    const index = this.images.findIndex((image) =>
      this.currentTime >= image.temporal.start &&
      (atEnd || image.temporal.end === null || this.currentTime < image.temporal.end));
    this.range.value = String(Math.min(this.currentTime, this.duration));
    this.time.textContent = `${formatTime(this.currentTime)} / ${formatTime(this.duration)}`;
    if (index >= 0 && index !== this.activeIndex) {
      this.activeIndex = index;
      const image = this.images[index];
      if (image.url) {
        const preload = new Image();
        preload.src = image.url;
      }
      this.onChange(image, index);
    }
  }

  destroy() {
    this.pause();
    this.element.remove();
  }
}
