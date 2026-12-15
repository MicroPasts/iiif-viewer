import { formatTime } from './temporal.js';
import { escapeHtml, sanitizeHtml } from './sanitize.js';
import { createTranslator } from './i18n/index.js';
import { parseVttCues } from './search-controller.js';

function canPlayMediaFormat(player, format) {
  if (!format) return false;
  const normalized = String(format).toLowerCase().split(';')[0].trim();
  if (normalized === 'audio/alac') {
    return Boolean(
      player.canPlayType('audio/mp4; codecs="alac"'),
    );
  }
  if (normalized === 'audio/flac' || normalized === 'audio/x-flac') {
    return Boolean(
      player.canPlayType('audio/flac') ||
      player.canPlayType('audio/mp4; codecs="flac"') ||
      player.canPlayType('audio/x-flac'),
    );
  }
  return Boolean(player.canPlayType(normalized));
}

function mediaFormatPreference(alternative) {
  const format = String(alternative.format || '').toLowerCase();
  const url = String(alternative.url || '').toLowerCase();
  if (/\.mp3(?:$|\?|#)/i.test(url) || (format === 'audio/mpeg' && /MP3/i.test(alternative.label))) return 100;
  if (/\.wav(?:$|\?|#)/i.test(url) || format === 'audio/wav') return 90;
  if (/\.ogg(?:$|\?|#)/i.test(url) || format === 'audio/ogg') return 80;
  if (/\.mpeg(?:$|\?|#)/i.test(url) || format === 'audio/mpeg') return 70;
  if (/\.flac(?:$|\?|#)/i.test(url) || format.includes('flac')) return 10;
  if (/\.m4a(?:$|\?|#)/i.test(url) || format.includes('alac')) return 10;
  return 60;
}

export class MediaStage {
  constructor(container, item, resolveUrl, { credentials = false, onError = null, translate = createTranslator('en'), htmlSanitization = 'medium', locale = 'en' } = {}) {
    this.container = container;
    this.resolveUrl = resolveUrl;
    this.abort = new AbortController();
    const { media } = item;
    this.fetchOptions = {};
    const captions = Array.isArray(media.tracks) ? media.tracks : [];
    const normalizedLocale = String(locale).toLowerCase().replace(/_/g, '-');
    const preferredCaption = captions.findIndex((caption) =>
      String(caption.language || '').toLowerCase() === normalizedLocale);
    const baseCaption = captions.findIndex((caption) =>
      String(caption.language || '').toLowerCase().split('-')[0] === normalizedLocale.split('-')[0]);
    this.defaultCaptionIndex = preferredCaption >= 0 ? preferredCaption : baseCaption >= 0 ? baseCaption : 0;
    this.isVideo = media.type === 'video';
    this.mediaSegments = media.segments || [];
    this.segmentIndex = 0;
    this.canvasTimelineTime = 0;
    this.paintedTimelineVideos = [];
    this.t = translate;
    this.captionCues = [];
    this.transcriptElement = null;
    this.captionsEnabled = true;
    this.hlsUnsupportedError = false;
    const tHtml = (key) => escapeHtml(this.t(key));
    const player = document.createElement(media.type);
    this.player = player;
    const alternatives = Array.isArray(media.alternatives) ? media.alternatives : [];
    const rankedAlternatives = [...alternatives].sort((a, b) =>
      mediaFormatPreference(b) - mediaFormatPreference(a));
    const hlsMedia = /\.m3u8(?:$|\?)/i.test(media.url || '') ||
      /^(application|audio|video)\/(?:vnd\.apple\.|x-)?mpegurl$/i.test(media.format || '');
    const playableAlternative = hlsMedia ? {
      url: media.url,
      format: media.format,
    } : rankedAlternatives.find((alternative) =>
      alternative.url && alternative.format &&
      canPlayMediaFormat(player, alternative.format));
    const initialMedia = playableAlternative || (
      media.url && (!rankedAlternatives.length || canPlayMediaFormat(player, media.format))
        ? { url: media.url, format: media.format }
        : rankedAlternatives.find((alternative) => alternative.url && alternative.format &&
          canPlayMediaFormat(player, alternative.format)) || {
          url: '',
          format: '',
        }
    );
    player.preload = 'metadata';
    if (media.type === 'video') player.playsInline = true;
    player.setAttribute('aria-label', item.label);
    if (credentials) player.crossOrigin = 'use-credentials';
    else if (/^(https?:)?\/\//i.test(initialMedia.url || '') || captions.length) {
      player.crossOrigin = 'anonymous';
    }
    if (media.type === 'video' && media.poster) player.poster = resolveUrl(media.poster, 'thumbnail');
    const source = document.createElement('source');
    const hlsUrl = /\.m3u8(?:$|\?)/i.test(initialMedia.url || '');
    this.hlsPending = hlsUrl;
    this.hlsUnsupportedError = false;
    if (initialMedia.url && !hlsUrl) source.src = resolveUrl(initialMedia.url, 'media');
    if (initialMedia.format) source.type = initialMedia.format;
    if (!hlsUrl) player.append(source);
    let formatSelect = null;
    let alternativeFallbackInProgress = false;
    let alternativeFailureIndex = rankedAlternatives.findIndex((alternative) =>
      alternative.url === initialMedia.url);
    const tryNextAlternative = (autoplay = false) => {
      if (alternativeFallbackInProgress) return false;
      for (let index = alternativeFailureIndex + 1; index < rankedAlternatives.length; index++) {
        const alternative = rankedAlternatives[index];
        if (!alternative.url || !canPlayMediaFormat(player, alternative.format)) continue;
        alternativeFallbackInProgress = true;
        alternativeFailureIndex = index;
        source.src = resolveUrl(alternative.url, 'media');
        source.type = alternative.format;
        if (formatSelect) formatSelect.value = String(alternatives.indexOf(alternative));
        player.load();
        if (autoplay) {
          player.play().catch(() => {});
        }
        return true;
      }
      alternativeFallbackInProgress = false;
      return false;
    };
    this.hls = null;
    this.hlsReady = !hlsUrl;
    const tracks = [];
    for (const caption of captions) {
      const track = document.createElement('track');
      track.kind = 'captions';
      track.src = resolveUrl(caption.url, 'annotation');
      track.label = caption.label;
      if (caption.language) track.srclang = caption.language;
      if (captions.indexOf(caption) === this.defaultCaptionIndex) track.default = true;
      track.addEventListener('error', () => {
        this.error.textContent = 'Unable to load captions. Check the URL, WebVTT format and CORS permissions.';
      }, { signal: this.abort.signal });
      player.append(track);
      tracks.push(track);
    }

    const presentation = document.createElement('div');
    presentation.className = 'iiif-media-presentation';
    const paintedElements = [];
    for (const painted of media.paintedContent || []) {
      if (painted.type === 'video' || painted.type === 'audio') continue;
      if (painted.type === 'image' && !painted.xywh) {
        const element = document.createElement('img');
        element.className = 'iiif-media-painted iiif-media-painted-full';
        element.src = resolveUrl(painted.url, 'image');
        element.alt = painted.label || '';
        presentation.append(element);
        paintedElements.push({ element, temporal: painted.temporal });
        continue;
      }
      if (!painted.xywh || !media.canvasWidth || !media.canvasHeight) continue;
      const [x, y, width, height] = painted.xywh;
      const element = document.createElement(painted.type === 'image' ? 'img' : 'div');
      element.className = 'iiif-media-painted';
      element.style.cssText = `left:${x / media.canvasWidth * 100}%;top:${y / media.canvasHeight * 100}%;width:${width / media.canvasWidth * 100}%;height:${height / media.canvasHeight * 100}%`;
      if (painted.type === 'image') {
        element.src = resolveUrl(painted.url, 'image');
        element.alt = painted.label || '';
      } else {
        element.innerHTML = sanitizeHtml(painted.value, htmlSanitization);
      }
      presentation.append(element);
      paintedElements.push({ element, temporal: painted.temporal });
    }
    if (media.type === 'audio' && media.accompanyingImage) {
      presentation.classList.add('iiif-media-audio-with-image');
      const figure = document.createElement('figure');
      figure.className = 'iiif-media-accompanying';
      const image = document.createElement('img');
      image.src = resolveUrl(media.accompanyingImage.url, 'image');
      image.alt = media.accompanyingImage.label;
      image.loading = 'eager';
      const caption = document.createElement('figcaption');
      caption.textContent = media.accompanyingImage.label;
      figure.append(image, caption);
      const heading = document.createElement('strong');
      heading.textContent = item.label;
      presentation.append(heading, figure);
    } else if (media.type === 'audio') {
      presentation.classList.add('iiif-media-audio');
      const icon = document.createElement('span');
      icon.className = 'iiif-media-audio-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = '♪';
      const title = document.createElement('strong');
      title.textContent = item.label;
      presentation.append(icon, title);
    }
    const captionOverlay = document.createElement('div');
    captionOverlay.className = 'iiif-media-caption-overlay';
    captionOverlay.setAttribute('aria-live', 'polite');
    captionOverlay.hidden = true;
    this.captionOverlay = captionOverlay;
    presentation.append(player, captionOverlay);
    const controls = document.createElement('div');
    controls.className = 'iiif-media-controls';
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', this.t('media.playback'));
    controls.innerHTML = `
      <div class="iiif-media-bar">
        <button type="button" class="iiif-media-play" data-media="play" aria-label="${tHtml('media.play')}"></button>
        <div class="iiif-media-seek-wrap">
          <input data-media="seek" type="range" min="0" max="0" step="0.1" value="0" aria-label="${tHtml('media.seek')}" disabled>
          <div class="iiif-media-change-markers" aria-hidden="true"></div>
        </div>
        <span class="iiif-media-time"><span data-media="elapsed">0:00</span> / <span data-media="duration">--:--</span></span>
        <button type="button" data-media="mute" aria-label="Mute"></button>
        ${tracks.length ? `<button type="button" data-media="captions" aria-label="${tHtml('media.captions')}" aria-pressed="true" title="${tHtml('media.captions')}">CC</button>` : ''}
        <details class="iiif-media-options">
          <summary aria-label="${tHtml('media.options')}" title="${tHtml('media.options')}">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="3"></circle><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"></path>
            </svg>
          </summary>
          <div class="iiif-media-options-panel">
            <label>${tHtml('media.volume')} <input data-media="volume" type="range" min="0" max="1" step="0.05" value="1" aria-label="${tHtml('media.volume')}"></label>
            <label>${tHtml('media.speed')} <select data-media="speed" aria-label="${tHtml('media.speed')}">
              <option value="0.5">0.5×</option><option value="0.75">0.75×</option>
              <option value="1" selected>1×</option><option value="1.25">1.25×</option>
              <option value="1.5">1.5×</option><option value="2">2×</option>
            </select></label>
          </div>
        </details>
        ${this.isVideo ? `<button type="button" data-media="fullscreen" aria-label="${tHtml('media.fullscreen')}" title="${tHtml('media.fullscreen')}">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5m6 0h5v5M20 15v5h-5M9 20H4v-5"></path></svg>
        </button>` : ''}
      </div>`;
    const options = controls.querySelector('.iiif-media-options-panel');
    if (Array.isArray(media.alternatives) && media.alternatives.length > 1) {
      const label = document.createElement('label');
      label.className = 'iiif-caption-select-label';
      label.append('Format ');
      const select = document.createElement('select');
      formatSelect = select;
      select.setAttribute('aria-label', 'Media format');
      media.alternatives.forEach((alternative, index) => {
        const option = document.createElement('option');
        option.value = String(index);
        option.textContent = alternative.label;
        option.disabled = !canPlayMediaFormat(player, alternative.format);
        option.selected = alternative.url === initialMedia.url;
        select.append(option);
      });
      label.append(select);
      options.append(label);
      select.addEventListener('change', () => {
        const alternative = media.alternatives[Number(select.value)];
        if (!alternative || !canPlayMediaFormat(player, alternative.format)) {
          select.value = String(media.alternatives.indexOf(initialMedia));
          return;
        }
        alternativeFailureIndex = rankedAlternatives.indexOf(alternative);
        alternativeFallbackInProgress = false;
        player.pause();
        source.src = resolveUrl(alternative.url, 'media');
        source.type = alternative.format;
        player.load();
      }, { signal: this.abort.signal });
    }
    if (tracks.length) {
      const captionMenu = document.createElement('div');
      captionMenu.className = 'iiif-media-caption-menu';
      captionMenu.hidden = true;
      const label = document.createElement('label');
      label.className = 'iiif-caption-select-label';
      label.append(`${this.t('media.captions')} `);
      const select = document.createElement('select');
      select.setAttribute('aria-label', this.t('media.captions'));
      const off = document.createElement('option');
      off.value = '';
      off.textContent = this.t('media.off');
      select.append(off);
      tracks.forEach((track, index) => {
        const option = document.createElement('option');
        option.value = String(index);
        option.textContent = captions[index].label;
        select.append(option);
      });
      if (tracks.length) select.value = String(this.defaultCaptionIndex);
      const preferredTrack = tracks[this.defaultCaptionIndex];
      label.append(select);
      captionMenu.append(label);
      controls.append(captionMenu);
      select.addEventListener('change', () => {
        tracks.forEach((track, index) => {
          if (track.track) track.track.mode = 'disabled';
        });
        const index = select.value === '' ? -1 : Number(select.value);
        this.captionsEnabled = index >= 0;
        ccButton?.setAttribute('aria-pressed', String(this.captionsEnabled));
        tracks.forEach((track, trackIndex) => {
          if (track.track) track.track.mode = 'disabled';
        });
        if (index >= 0) this.loadCaptionTranscript(captions[index], captionOverlay);
        else this.clearCaptionTranscript(captionOverlay);
      }, { signal: this.abort.signal });
      const ccButton = controls.querySelector('[data-media="captions"]');
      ccButton?.addEventListener('click', () => {
        captionMenu.hidden = !captionMenu.hidden;
        this.captionsEnabled = !captionMenu.hidden || select.value !== '';
        ccButton.setAttribute('aria-pressed', String(this.captionsEnabled));
        tracks.forEach((track, trackIndex) => {
          if (track.track) track.track.mode = 'disabled';
        });
        if (!this.captionsEnabled) this.clearCaptionTranscript(captionOverlay);
        if (this.captionsEnabled && select.value !== '') this.loadCaptionTranscript(captions[Number(select.value)], captionOverlay);
        if (!captionMenu.hidden) select.focus();
      }, { signal: this.abort.signal });
      tracks.forEach((track) => {
        if (track.track) track.track.mode = 'disabled';
      });
      ccButton?.setAttribute('aria-pressed', 'true');
    }
    this.addedTrackControls = { options, tracks, media };
    const changeMarkers = controls.querySelector('.iiif-media-change-markers');
    const changeByTime = new Map();
    for (const painted of media.paintedContent || []) {
      if (!painted.temporal) continue;
      const type = painted.type === 'image' ? 'image'
        : painted.type === 'video' ? 'video'
          : painted.type === 'text' ? 'text'
            : 'media';
      const start = painted.temporal.start;
      if (Number.isFinite(start) && start > 0 &&
          start < (Number(media.duration) || Infinity)) {
        const key = String(start);
        const kinds = changeByTime.get(key) || new Set();
        kinds.add(type);
        changeByTime.set(key, kinds);
      }
    }
    for (const segment of media.segments || []) {
      if (!Number.isFinite(segment.start)) continue;
      const key = String(segment.start);
      const kinds = changeByTime.get(key) || new Set();
      kinds.add('video');
      changeByTime.set(key, kinds);
    }
    for (const [timeKey, kinds] of changeByTime) {
      const time = Number(timeKey);
      const marker = document.createElement('span');
      const types = [...kinds];
      marker.dataset.mediaChange = types.join(',');
      marker.style.left = `${Math.min(100, Math.max(0, time / (Number(media.duration) || 1) * 100))}%`;
      marker.title = `${formatTime(time)}: ${types.join(', ')} change`;
      marker.setAttribute('aria-label', marker.title);
      marker.className = types.length === 1
        ? `iiif-media-change-marker iiif-media-change-${types[0]}`
        : 'iiif-media-change-marker iiif-media-change-mixed';
      changeMarkers.append(marker);
    }
    const play = controls.querySelector('[data-media="play"]');
    const mute = controls.querySelector('[data-media="mute"]');
    const volume = controls.querySelector('[data-media="volume"]');
    const seek = controls.querySelector('[data-media="seek"]');
    const elapsed = controls.querySelector('[data-media="elapsed"]');
    const duration = controls.querySelector('[data-media="duration"]');
    const speed = controls.querySelector('[data-media="speed"]');
    const { signal } = this.abort;
    const optionsMenu = controls.querySelector('.iiif-media-options');
    const paintedVideos = (media.paintedContent || []).filter((painted) =>
      (painted.type === 'video' || painted.type === 'audio') && painted.temporal);
    let canvasTimelineTime = 0;
    let canvasTimelinePlaying = false;
    let canvasTimelineStartedAt = 0;
    let canvasTimelineFrame = null;
    let activePaintedVideo = null;
    const syncPaintedVideo = (timelineTime = canvasTimelineTime) => {
      canvasTimelineTime = timelineTime;
      this.canvasTimelineTime = timelineTime;
      paintedElements.forEach(({ element, temporal }) => {
        if (!temporal) return;
        element.hidden = !(canvasTimelineTime >= temporal.start &&
          (temporal.end === null || canvasTimelineTime < temporal.end));
      });
      if (!paintedVideos.length) return;
      const active = paintedVideos.find((painted) =>
        canvasTimelineTime >= painted.temporal.start &&
        (painted.temporal.end === null || canvasTimelineTime < painted.temporal.end));
      if (!active) {
        activePaintedVideo = null;
        player.hidden = true;
        player.pause();
        return;
      }
      activePaintedVideo = active;
      player.hidden = false;
      if (active.xywh && media.canvasWidth && media.canvasHeight) {
        const [x, y, width, height] = active.xywh;
        player.style.position = 'absolute';
        player.style.left = `${x / media.canvasWidth * 100}%`;
        player.style.top = `${y / media.canvasHeight * 100}%`;
        player.style.width = `${width / media.canvasWidth * 100}%`;
        player.style.height = `${height / media.canvasHeight * 100}%`;
        player.style.objectFit = 'contain';
      }
      const localTime = Math.max(0, canvasTimelineTime - active.temporal.start);
      if (player.readyState >= 1 && Math.abs(player.currentTime - localTime) > 0.25) {
        player.currentTime = localTime;
      } else if (player.readyState < 1) {
        player.addEventListener('loadedmetadata', () => {
          player.currentTime = localTime;
        }, { once: true, signal });
      }
      if (canvasTimelinePlaying && player.paused) {
        player.play().catch(() => {});
      }
    };
    this.paintedTimelineVideos = paintedVideos;
    this.syncPaintedVideoTimeline = syncPaintedVideo;
    optionsMenu.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && optionsMenu.open) {
        event.preventDefault();
        event.stopPropagation();
        optionsMenu.open = false;
        optionsMenu.querySelector('summary').focus();
      }

    }, { signal });
    const updateTime = () => {
      const segment = this.mediaSegments[this.segmentIndex];
      const localCurrent = Number.isFinite(player.currentTime) ? player.currentTime : 0;
      const current = paintedVideos.length
        ? canvasTimelineTime
        : segment ? segment.start + localCurrent : localCurrent;
      const total = this.mediaSegments.length
        ? this.mediaSegments[this.mediaSegments.length - 1].end || media.duration
        : media.duration || player.duration;
      const canSeek = Number.isFinite(total) && total > 0;
      seek.disabled = !canSeek;
      seek.max = canSeek ? String(total) : '0';
      seek.value = String(canSeek ? Math.min(current, total) : 0);
      seek.setAttribute('aria-valuetext', `${formatTime(current)} of ${canSeek ? formatTime(total) : 'unknown duration'}`);
      elapsed.textContent = formatTime(current);
      duration.textContent = canSeek ? formatTime(total) : '--:--';
      this.updateCaptionOverlay(current);
      paintedElements.forEach(({ element, temporal }) => {
        const visible = !temporal || (current >= temporal.start && (temporal.end === null || current < temporal.end));
        element.hidden = !visible;
      });
      if (paintedVideos.length) syncPaintedVideo();
    };
    const updatePlay = () => {
      const timelinePaused = paintedVideos.length ? !canvasTimelinePlaying : player.paused;
      const label = this.t(timelinePaused ? 'media.play' : 'media.pause');
      play.disabled = this.hlsPending || this.hlsUnsupportedError;
      play.setAttribute('aria-label', label);
      play.title = label;
      play.innerHTML = timelinePaused
        ? '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"></path></svg>'
        : '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z"></path></svg>';
    };
    const updateVolume = () => {
      const label = this.t(player.muted || player.volume === 0 ? 'media.unmute' : 'media.mute');
      mute.setAttribute('aria-label', label);
      mute.title = label;
      mute.innerHTML = label === this.t('media.mute')
        ? '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4zM15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"></path></svg>'
        : '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4zM16 9l5 6m0-6-5 6"></path></svg>';
      volume.value = String(player.muted ? 0 : player.volume);
      volume.setAttribute('aria-valuetext', `${Math.round(Number(volume.value) * 100)}%`);
    };
    play.addEventListener('click', () => {
      if (paintedVideos.length) {
        if (canvasTimelinePlaying) {
          canvasTimelinePlaying = false;
          cancelAnimationFrame(canvasTimelineFrame);
          player.pause();
          updatePlay();
          return;
        }
        if (canvasTimelineTime >= (media.duration || Infinity)) canvasTimelineTime = 0;
        canvasTimelinePlaying = true;
        canvasTimelineStartedAt = performance.now() - canvasTimelineTime * 1000;
        updatePlay();
        const tick = () => {
          if (!canvasTimelinePlaying) return;
          canvasTimelineTime = (performance.now() - canvasTimelineStartedAt) / 1000;
          if (canvasTimelineTime >= (media.duration || Infinity)) {
            canvasTimelineTime = media.duration || canvasTimelineTime;
            canvasTimelinePlaying = false;
            player.pause();
            updateTime();
            updatePlay();
            return;
          }
          updateTime();
          canvasTimelineFrame = requestAnimationFrame(tick);
        };
        tick();
        return;
      }
      if (!player.paused) {
        player.pause();
      } else {
        if (this.error.textContent.startsWith('Unable to start playback.')) this.error.textContent = '';
        const result = player.play();
        result?.catch((error) => {
          if (signal.aborted) return;
          if (error?.name === 'NotAllowedError') {
            this.error.textContent = 'Playback was blocked. Press Play again and allow media playback.';
          } else if (error?.name === 'NotSupportedError') {
            this.error.textContent = 'This browser cannot play the HLS stream. Use Safari or a browser with HLS Media Source support.';
          } else {
            this.error.textContent = 'Unable to start playback. Check the media source and browser permissions.';
          }
        });
      }
    }, { signal });
    mute.addEventListener('click', () => {
      if (player.muted || player.volume === 0) {
        if (player.volume === 0) player.volume = 1;
        player.muted = false;
      } else {
        player.muted = true;
      }
    }, { signal });
    volume.addEventListener('input', () => {
      player.volume = Number(volume.value);
      player.muted = false;
    }, { signal });
    seek.addEventListener('input', () => {
      const requested = Number(seek.value);
      if (paintedVideos.length) {
        canvasTimelineTime = Math.max(0, Math.min(requested, media.duration || requested));
        if (canvasTimelinePlaying) {
          canvasTimelineStartedAt = performance.now() - canvasTimelineTime * 1000;
        }
        syncPaintedVideo();
        updateTime();
        return;
      }
      if (!this.mediaSegments.length) {
        player.currentTime = requested;
        return;
      }
      const index = this.mediaSegments.findIndex((segment, segmentIndex) =>
        requested < (segment.end ?? Infinity) || segmentIndex === this.mediaSegments.length - 1);
      this.loadSegment(Math.max(0, index), true, Math.max(0, requested - this.mediaSegments[index].start));
    }, { signal });
    speed.addEventListener('change', () => { player.playbackRate = Number(speed.value); }, { signal });
    ['loadedmetadata', 'durationchange', 'timeupdate', 'seeked'].forEach((event) =>
      player.addEventListener(event, updateTime, { signal }));
    ['play', 'pause'].forEach((event) => player.addEventListener(event, updatePlay, { signal }));
    player.addEventListener('ended', () => {
      if (this.mediaSegments.length && this.segmentIndex < this.mediaSegments.length - 1) {
        this.loadSegment(this.segmentIndex + 1, true);
      }
      updatePlay();
    }, { signal });
    player.addEventListener('volumechange', updateVolume, { signal });
    player.addEventListener('ratechange', () => { speed.value = String(player.playbackRate); }, { signal });
    updateTime();
    updatePlay();
    updateVolume();
    this.status = document.createElement('p');
    this.status.setAttribute('role', 'status');
    this.error = document.createElement('p');
    this.error.setAttribute('role', 'alert');
    this.error.className = 'iiif-media-error';
    if (this.hlsUnsupportedError) {
      this.error.textContent = 'Unable to play this HLS stream. The browser has no supported Media Source decoder.';
    }
    player.addEventListener('loadeddata', () => {
      alternativeFallbackInProgress = false;
    }, { signal: this.abort.signal });
    let reportedError = false;
    const reportError = () => {
      if (this.hlsPending || this.hls) return;
      if (this.hlsUnsupportedError) return;
      if (/\.m3u8(?:$|\?)/i.test(media.url || '') && !this.hls) return;
      if (alternativeFallbackInProgress) return;
      if (tryNextAlternative(!player.paused)) return;
      this.error.textContent = 'Unable to load media. Check the URL, CORS permissions and browser codec support.';
      if (!reportedError) {
        reportedError = true;
        onError?.();
      }
    };
    player.addEventListener('error', reportError, { signal: this.abort.signal });
    source.addEventListener('error', () => {
      alternativeFallbackInProgress = false;
      reportError();
    }, { signal: this.abort.signal });
    if (!media.url) this.error.textContent = 'This canvas has no media URL.';
    const transcript = document.createElement('section');
    transcript.className = 'iiif-media-vtt-transcript';
    transcript.hidden = true;
    transcript.setAttribute('aria-label', 'Transcript');
    this.transcriptElement = transcript;
    if (tracks.length) {
      this.loadCaptionTranscript(captions[this.defaultCaptionIndex], captionOverlay);
    }
    if (this.isVideo) {
      const surface = document.createElement('div');
      surface.className = 'iiif-video-surface';
      surface.append(presentation, controls, this.status, this.error);
      container.classList.add('iiif-media-video-stage');
      container.replaceChildren(surface, transcript);
      this.surface = surface;
      const root = surface.getRootNode();
      const button = controls.querySelector('[data-media="fullscreen"]');
      const isFullscreen = () => root.fullscreenElement === surface;
      const updateFullscreen = () => {
        const active = isFullscreen();
        const label = active ? this.t('media.fullscreen') : this.t('media.fullscreen');
        button.setAttribute('aria-label', label);
        button.setAttribute('aria-pressed', String(active));
        button.title = button.disabled ? 'Video fullscreen is unavailable in this browser or frame' : label;
      };
      button.disabled = !surface.requestFullscreen || !document.fullscreenEnabled;
      document.addEventListener('fullscreenchange', updateFullscreen, { signal });
      button.addEventListener('click', async () => {
        try {
          if (isFullscreen()) await document.exitFullscreen();
          else {
            await surface.requestFullscreen();
            if (signal.aborted && isFullscreen()) await document.exitFullscreen();
          }
        } catch {
          if (!signal.aborted) this.error.textContent = 'Unable to change video fullscreen. Check browser and frame permissions.';
          else console.error('Unable to exit video fullscreen during cleanup.');
        }
      }, { signal });
      updateFullscreen();
    } else {
      container.replaceChildren(presentation, controls, this.status, this.error, transcript);
    }
    void this.loadHlsIfNeeded(source, initialMedia);
  }

  async loadCaptionTranscript(caption, overlay) {
    if (!caption?.url) {
      this.clearCaptionTranscript(overlay);
      return;
    }
    try {
      const response = await fetch(this.resolveUrl(caption.url, 'annotation'), {
        ...this.fetchOptions,
        signal: this.abort.signal,
      });
      if (!response.ok) throw new Error(`VTT HTTP ${response.status}`);
      this.captionCues = parseVttCues(await response.text());
      this.captionOverlay = overlay;
      overlay.hidden = false;
      const transcript = this.transcriptElement;
      if (transcript) {
        transcript.hidden = this.captionCues.length === 0;
        transcript.innerHTML = `
          <header><strong>Transcript</strong></header>
          <div class="iiif-media-vtt-cues">
            ${this.captionCues.map((cue, index) => `
              <button type="button" data-vtt-cue="${index}" class="iiif-media-vtt-cue">
                <time>${formatTime(cue.start)}</time>
                <span>${escapeHtml(cue.text)}</span>
              </button>`).join('')}
          </div>`;
        transcript.querySelectorAll('[data-vtt-cue]').forEach((button) => {
          button.addEventListener('click', () => {
            const cue = this.captionCues[Number(button.dataset.vttCue)];
            if (cue) this.seek({ start: cue.start, end: cue.end });
          }, { signal: this.abort.signal });
        });
      }
      this.updateCaptionOverlay(this.canvasTimelineTime || this.player.currentTime || 0);
    } catch (error) {
      if (error.name !== 'AbortError') this.clearCaptionTranscript(overlay);
    }
  }

  clearCaptionTranscript(overlay) {
    this.captionCues = [];
    if (overlay) overlay.hidden = true;
    if (this.transcriptElement) this.transcriptElement.hidden = true;
  }

  updateCaptionOverlay(currentTime) {
    if (!this.captionOverlay || !this.captionCues?.length) return;
    if (!this.captionsEnabled) {
      this.captionOverlay.hidden = true;
      return;
    }
    const cue = this.captionCues.find((item) =>
      currentTime >= item.start && currentTime < item.end);
    this.captionOverlay.hidden = !cue;
    this.captionOverlay.textContent = cue?.text || '';
    if (this.transcriptElement) {
      const active = this.transcriptElement.querySelector(`[data-vtt-cue-active="true"]`);
      active?.removeAttribute('data-vtt-cue-active');
      const index = this.captionCues.indexOf(cue);
      const next = index >= 0
        ? this.transcriptElement.querySelector(`[data-vtt-cue="${index}"]`)
        : null;
      if (next) {
        next.setAttribute('data-vtt-cue-active', 'true');
        next.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  }

  addTracks(captions = []) {
    const state = this.addedTrackControls;
    if (!state) return;
    let select = this.container.querySelector('.iiif-media-caption-menu select');
    if (!select) {
      let label = this.container.querySelector('.iiif-caption-select-label');
      if (!label) {
        label = document.createElement('label');
        label.className = 'iiif-caption-select-label';
        label.append(`${this.t('media.captions')} `);
        select = document.createElement('select');
        select.setAttribute('aria-label', this.t('media.captions'));
        const off = document.createElement('option');
        off.value = '';
        off.textContent = this.t('media.off');
        select.append(off);
        label.append(select);
        state.options.append(label);
      } else {
        select = label.querySelector('select');
      }
      select.addEventListener('change', () => {
        state.tracks.forEach((track, index) => {
          if (track.track) track.track.mode = 'disabled';
        });
        const index = select.value === '' ? -1 : Number(select.value);
        this.captionsEnabled = index >= 0;
      }, { signal: this.abort.signal });
    }
    for (const caption of captions) {
      const resolved = this.resolveUrl(caption.url, 'annotation');
      if (state.tracks.some((track) => track.src === resolved)) continue;
      const track = document.createElement('track');
      track.kind = 'captions';
      track.src = resolved;
      track.label = caption.label;
      if (caption.language) track.srclang = caption.language;
      this.player.append(track);
      if (state.tracks.length === 0 && track.track) track.track.mode = 'showing';
      state.tracks.push(track);
      const option = document.createElement('option');
      option.value = String(state.tracks.length - 1);
      option.textContent = caption.label;
      select.append(option);
    }
  }

  setLocale(locale) {
    const normalized = String(locale).toLowerCase().replace(/_/g, '-');
    const captions = this.addedTrackControls?.media.tracks || [];
    const state = this.addedTrackControls;
    if (!state) return;
    const captionSelect = this.container.querySelector('.iiif-media-caption-menu select')
      || this.container.querySelector('.iiif-caption-select-label select');
    const captionLabels = captionSelect?.options || [];
    const exact = captions.findIndex((caption) =>
      String(caption.language || '').toLowerCase() === normalized);
    const base = captions.findIndex((caption) =>
      String(caption.language || '').toLowerCase().split('-')[0] === normalized.split('-')[0]);
    const index = exact >= 0 ? exact : base >= 0 ? base : -1;
    if (index < 0) return;
    captions.forEach((caption, captionIndex) => {
      if (captionLabels[captionIndex + 1]) {
        captionLabels[captionIndex + 1].textContent = caption.label;
      }
    });
    this.addedTrackControls.tracks.forEach((track, trackIndex) => {
      track.default = trackIndex === index;
      if (track.track) track.track.mode = 'disabled';
    });
    const select = this.container.querySelector('.iiif-media-caption-menu select')
      || this.container.querySelector('.iiif-caption-select-label select');
    if (select) select.value = String(index);
  }

  async loadHlsIfNeeded(source, media) {
    const url = media.url || '';
    if (!/\.m3u8(?:$|\?)/i.test(url)) return;
    source.remove();
    try {
      const { default: Hls } = await import('hls.js');
      if (this.abort.signal.aborted) return;
      if (!Hls.isSupported()) {
        this.hlsPending = false;
        this.player.src = this.resolveUrl(url, 'media');
        this.player.load();
        this.player.addEventListener('loadedmetadata', () => {
          this.container.querySelector('[data-media="play"]')?.removeAttribute('disabled');
        }, { once: true, signal: this.abort.signal });
        return;
      }
      source.removeAttribute('src');
      source.remove();
      this.hls = new Hls({
        xhrSetup: (xhr) => {
          xhr.withCredentials = false;
        },
      });
      this.hlsPending = true;
      this.hlsUnsupportedError = false;
      this.hls.loadSource(this.resolveUrl(url, 'media'));
      this.hls.attachMedia(this.player);
      this.hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data?.fatal && !this.abort.signal.aborted) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            this.hls.startLoad();
            this.hls.recoverNetworkError();
            return;
          }
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            this.hls.recoverMediaError();
            return;
          }
          this.error.textContent = 'Unable to play the HLS stream. Check the media URL and CORS permissions.';
        }
      });
      this.hls.on(Hls.Events.MANIFEST_PARSED, () => {
        this.hlsPending = false;
        this.hlsReady = true;
        this.error.textContent = '';
        this.container.querySelector('[data-media="play"]')?.removeAttribute('disabled');
      });
    } catch {
      this.hlsPending = false;
      this.hlsUnsupportedError = true;
      if (!this.abort.signal.aborted) this.error.textContent = 'Unable to initialize HLS playback. The browser has no supported Media Source decoder.';
    }
  }

  seek(fragment) {
    this.fragment = fragment;
    this.status.textContent = `Selected time: ${formatTime(fragment.start)}${fragment.end === null ? '' : `–${formatTime(fragment.end)}`}`;
    if (this.paintedTimelineVideos?.length) {
      this.canvasTimelineTime = Math.max(0, fragment.start);
      this.syncPaintedVideoTimeline?.(this.canvasTimelineTime);
      return;
    }
    this.pendingSeek?.abort();
    const apply = () => {
      if (this.mediaSegments.length) {
        const index = this.mediaSegments.findIndex((segment, segmentIndex) =>
          fragment.start < (segment.end ?? Infinity) || segmentIndex === this.mediaSegments.length - 1);
        const local = Math.max(0, fragment.start - this.mediaSegments[Math.max(0, index)].start);
        try {
          this.player.currentTime = local;
        } catch {
          // Loading the segment may provide metadata before the seek can be applied.
        }
        this.loadSegment(Math.max(0, index), !this.player.paused, local);
        return;
      }
      const duration = this.player.duration;
      if (Number.isFinite(duration) && duration > 0) {
        this.player.currentTime = Math.min(fragment.start, duration);
      } else if (fragment.start >= 0) {
        try {
          this.player.currentTime = fragment.start;
        } catch {
          // The media element can reject an initial seek until metadata is ready.
        }
        this.pendingSeek?.abort();
        const controller = new AbortController();
        this.pendingSeek = controller;
        this.player.addEventListener('loadedmetadata', () => {
          this.player.currentTime = Math.min(fragment.start, this.player.duration || fragment.start);
        }, { once: true, signal: controller.signal });
      }
      if (this.addedTrackControls?.tracks?.length) {
        const active = this.addedTrackControls.tracks.find((track) =>
          Array.from(track.track?.cues || []).some((cue) =>
            fragment.start >= cue.startTime && fragment.start < cue.endTime));
        if (active) {
          this.addedTrackControls.tracks.forEach((track) => {
            if (track.track) track.track.mode = track === active ? 'showing' : 'disabled';
          });
        }
      }
    };
    apply();
    if (this.player.readyState < 1) {
      this.pendingSeek = new AbortController();
      this.player.addEventListener('loadedmetadata', apply, { once: true, signal: this.pendingSeek.signal });
    }
  }

  loadSegment(index, autoplay = false, localTime = 0) {
    const segment = this.mediaSegments[index];
    if (!segment) return;
    const resolvedUrl = this.resolveUrl(segment.url, 'media');
    const source = this.player.querySelector('source');
    if (this.segmentIndex === index && source?.getAttribute('src') === resolvedUrl) {
      try {
        this.player.currentTime = Math.max(0, localTime);
      } catch {
        // Metadata may not be available yet.
      }
      if (autoplay) this.player.play().catch(() => {});
      return;
    }
    this.segmentIndex = index;
    source.src = resolvedUrl;
    source.type = segment.format;
    this.player.load();
    const resume = () => {
      this.player.currentTime = Math.max(0, localTime);
      if (autoplay) this.player.play().catch(() => {});
    };
    if (this.player.readyState >= 1) resume();
    else this.player.addEventListener('loadedmetadata', resume, { once: true, signal: this.abort.signal });
  }

  destroy() {
    if (this.surface && this.surface.getRootNode().fullscreenElement === this.surface) {
      document.exitFullscreen().catch((error) => console.error('Unable to exit video fullscreen during cleanup.', error));
    }
    this.abort.abort();
    this.pendingSeek?.abort();
    this.hls?.destroy();
    this.player.pause();
    this.player.removeAttribute('src');
    this.player.replaceChildren();
    this.player.load();
    this.container.replaceChildren();
    this.container.classList.remove('iiif-media-video-stage');
  }
}
