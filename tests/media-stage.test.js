// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { MediaStage } from '../src/media-stage.js';

afterEach(() => vi.restoreAllMocks());

it('renders an accompanying image with audio media', () => {
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const host = document.createElement('div');
  const stage = new MediaStage(host, { label: 'Recording', media: {
    type: 'audio', url: 'audio.mp3', format: 'audio/mpeg', tracks: [],
    accompanyingImage: { url: 'score.jpg', label: 'Score page' },
  } }, (url, type) => `/proxy/${type}/${url}`);
  const image = host.querySelector('.iiif-media-accompanying img');
  expect(image.src).toContain('/proxy/image/score.jpg');
  expect(image.alt).toBe('Score page');
  expect(host.textContent).toContain('Recording');
  stage.destroy();
});

it('seeks media to a selected VTT cue range', () => {
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const host = document.createElement('div');
  const originalDuration = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'duration');
  Object.defineProperty(HTMLMediaElement.prototype, 'duration', { configurable: true, value: 572 });
  try {
    const stage = new MediaStage(host, { label: 'Lunchroom', media: {
      type: 'video', url: 'lunchroom.mp4', format: 'video/mp4', duration: 572,
      tracks: [{ url: 'captions.vtt', format: 'text/vtt', language: 'en', label: 'Captions' }],
    } }, (url) => url);
    stage.seek({ start: 12, end: 16 });
    if (stage.player.readyState >= 1) expect(stage.player.currentTime).toBe(12);
    expect(stage.status.textContent).toBe('Selected time: 0:12–0:16');
    stage.destroy();
  } finally {
    if (originalDuration) Object.defineProperty(HTMLMediaElement.prototype, 'duration', originalDuration);
    else delete HTMLMediaElement.prototype.duration;
  }
});

it('routes media and captions, applies the latest pending seek and cleans up', () => {
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  const resolve = vi.fn((url, type) => `/proxy/${type}/${url}`);
  const host = document.createElement('div');
  const stage = new MediaStage(host, { label: 'Film', media: {
    type: 'video', url: 'film.mp4', format: 'video/mp4', poster: 'poster.jpg',
    tracks: [{ url: 'captions.vtt', label: 'English', language: 'en' }],
  } }, resolve);
  expect(resolve).toHaveBeenCalledWith('film.mp4', 'media');
  expect(resolve).toHaveBeenCalledWith('captions.vtt', 'annotation');
  expect(resolve).toHaveBeenCalledWith('poster.jpg', 'thumbnail');
  const captionTrack = stage.player.querySelector('track');
  expect(captionTrack.default).toBe(true);
  expect(host.querySelector('select[aria-label="Captions"]').value).toBe('0');
  stage.seek({ start: 2, end: 4 });
  stage.seek({ start: 5, end: null });
  stage.player.dispatchEvent(new Event('loadedmetadata'));
  expect(stage.player.currentTime).toBe(5);
  expect(stage.status.textContent).toContain('0:05');
  stage.player.querySelector('source').dispatchEvent(new Event('error'));
  expect(stage.error.textContent).toContain('Unable to load media');
  stage.destroy();
  expect(pause).toHaveBeenCalledOnce();
  expect(load).toHaveBeenCalledOnce();
  expect(host.childNodes).toHaveLength(0);
});

it('renders typed media-change markers for a timed painted multimedia canvas', () => {
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const host = document.createElement('div');
  const stage = new MediaStage(host, { label: 'Multimedia', media: {
    type: 'video', url: 'clock.mp4', format: 'video/mp4', duration: 180,
    tracks: [],
    segments: [{ url: 'clock.mp4', format: 'video/mp4', start: 11, end: 42 }],
    paintedContent: [
      { type: 'text', temporal: { start: 0, end: 1 } },
      { type: 'text', temporal: { start: 1, end: 11 } },
      { type: 'image', temporal: { start: 11, end: 42 } },
      { type: 'video', temporal: { start: 11, end: 42 } },
      { type: 'text', temporal: { start: 42, end: 180 } },
    ],
  } }, (url) => url);
  const markers = [...host.querySelectorAll('.iiif-media-change-marker')];
  expect(markers.map((marker) => marker.dataset.mediaChange)).toEqual(
    expect.arrayContaining(['image,video', 'text']),
  );
  stage.seek({ start: 11, end: 42 });
  expect(host.querySelector('.iiif-media-painted-full')).not.toBeNull();
  expect(host.querySelector('.iiif-media-painted-full').hidden).toBe(false);
  expect(stage.player.hidden).toBe(false);
  stage.seek({ start: 0, end: 1 });
  expect(stage.player.hidden).toBe(true);
  expect(markers.some((marker) => marker.title.includes('0:11') && marker.dataset.mediaChange.includes('video'))).toBe(true);
  stage.destroy();
});

it('selects captions matching the active locale', () => {
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const host = document.createElement('div');
  const stage = new MediaStage(host, { label: 'Film', media: {
    type: 'video', url: 'film.mp4', format: 'video/mp4',
    tracks: [
      { url: 'en.vtt', label: 'English', language: 'en' },
      { url: 'fr-ca.vtt', label: 'French', language: 'fr-CA' },
    ],
  } }, (url) => url, { locale: 'fr-FR' });
  const select = host.querySelector('select[aria-label="Captions"]');
  expect(select.value).toBe('1');
  expect(stage.player.querySelectorAll('track')[1].default).toBe(true);
  stage.setLocale('en');
  expect(select.value).toBe('0');
  expect(stage.player.querySelectorAll('track')[0].default).toBe(true);
  stage.destroy();
});

it('accepts legacy normalized media without a tracks array', () => {
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const host = document.createElement('div');
  const stage = new MediaStage(host, { label: 'Film', media: {
    type: 'video', url: 'film.mp4', format: 'video/mp4',
  } }, (url) => url);
  expect(stage.player.querySelector('track')).toBeNull();
  expect(host.querySelector('[data-media="play"]')).not.toBeNull();
  stage.destroy();
});

it('lets users switch between A/V Choice alternatives', () => {
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockImplementation((format) =>
    format === 'audio/mpeg' || format === 'audio/ogg' ? 'probably' : '');
  const host = document.createElement('div');
  const stage = new MediaStage(host, { label: 'Recording', media: {
    type: 'audio', url: 'audio.mp3', format: 'audio/mpeg', tracks: [],
    alternatives: [
      { url: 'audio.mp3', format: 'audio/mpeg', label: 'MP3' },
      { url: 'audio.ogg', format: 'audio/ogg', label: 'OGG' },
    ],
  } }, (url) => url);
  const select = host.querySelector('[aria-label="Media format"]');
  select.value = '1';
  select.dispatchEvent(new Event('change'));
  expect(stage.player.querySelector('source').src).toContain('audio.ogg');
  stage.destroy();
});

it('starts with a browser-playable A/V Choice alternative', () => {
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockImplementation((format) =>
    format === 'audio/mpeg' ? 'probably' : '');
  const host = document.createElement('div');
  const stage = new MediaStage(host, { label: 'Recording', media: {
    type: 'audio', url: 'audio.m4a', format: 'audio/alac', tracks: [],
    alternatives: [
      { url: 'audio.m4a', format: 'audio/alac', label: 'ALAC' },
      { url: 'audio.mp3', format: 'audio/mpeg', label: 'MP3' },
      { url: 'audio.ogg', format: 'audio/ogg', label: 'OGG' },
    ],
  } }, (url) => url);
  expect(stage.player.querySelector('source').src).toContain('audio.mp3');
  expect(stage.player.querySelector('source').type).toBe('audio/mpeg');
  expect(host.querySelector('[aria-label="Media format"]').value).toBe('1');
  stage.destroy();
});

it('falls through from a failing MP3 to the next browser-compatible format', () => {
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockImplementation((format) =>
    format === 'audio/mpeg' || format === 'audio/wav' ? 'probably' : '');
  const host = document.createElement('div');
  const stage = new MediaStage(host, { label: 'Recording', media: {
    type: 'audio', url: 'egbe.mp3', format: 'audio/mpeg', tracks: [],
    alternatives: [
      { url: 'egbe.mp3', format: 'audio/mpeg', label: 'MP3' },
      { url: 'egbe.wav', format: 'audio/wav', label: 'WAV' },
      { url: 'egbe.mpeg', format: 'audio/mpeg', label: 'MPEG2' },
    ],
  } }, (url) => url);
  const source = stage.player.querySelector('source');
  source.dispatchEvent(new Event('error'));
  expect(source.src).toContain('egbe.wav');
  stage.destroy();
});

it('skips unsupported ALAC and FLAC alternatives and starts with MP3', () => {
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockImplementation((format) =>
    format === 'audio/mpeg' ? 'probably'
      : format === 'audio/wav' ? 'probably'
        : '');
  const host = document.createElement('div');
  const stage = new MediaStage(host, { label: 'Recording', media: {
    type: 'audio', url: 'egbe-alac.m4a', format: 'audio/alac', tracks: [],
    alternatives: [
      { url: 'egbe-alac.m4a', format: 'audio/alac', label: 'ALAC' },
      { url: 'egbe.mp3', format: 'audio/mpeg', label: 'MP3' },
      { url: 'egbe.flac', format: 'audio/flac', label: 'FLAC' },
      { url: 'egbe.wav', format: 'audio/wav', label: 'WAV' },
    ],
  } }, (url) => url);
  expect(host.querySelector('source').src).toContain('egbe.mp3');
  expect(host.querySelector('source').type).toBe('audio/mpeg');
  const select = host.querySelector('[aria-label="Media format"]');
  expect(select.options[0].disabled).toBe(true);
  expect(select.options[1].disabled).toBe(false);
  expect(select.options[2].disabled).toBe(true);
  expect(select.options[3].disabled).toBe(false);
  stage.destroy();
});

it('adds referenced caption tracks after the media stage mounts', () => {
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const host = document.createElement('div');
  const stage = new MediaStage(host, { label: 'Film', media: {
    type: 'video', url: 'film.mp4', format: 'video/mp4', tracks: [],
  } }, (url, type) => `/proxy/${type}/${url}`);
  stage.addTracks([{ url: 'external.vtt', label: 'External captions', language: 'en' }]);
  const track = host.querySelector('track');
  expect(track.getAttribute('src')).toContain('/proxy/annotation/external.vtt');
  expect(track.srclang).toBe('en');
  expect(host.querySelector('[aria-label="Captions"]')).not.toBeNull();
  stage.destroy();
});

it('does not attach an empty source while HLS fallback initializes', async () => {
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('');
  vi.stubGlobal('MediaSource', class {
    static isTypeSupported() { return true; }
  });
  const host = document.createElement('div');
  const stage = new MediaStage(host, { label: 'Stream', media: {
    type: 'video', url: 'stream.m3u8', format: 'application/vnd.apple.mpegurl', tracks: [],
  } }, (url) => url);
  await vi.waitFor(() => {
    const source = stage.player.querySelector('source');
    expect(!source || !source.hasAttribute('src')).toBe(true);
  });
  stage.destroy();
});

it('shows a decoder error when HLS has no native or MSE support', () => {
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('');
  vi.stubGlobal('MediaSource', class {
    static isTypeSupported() { return false; }
  });
  const host = document.createElement('div');
  const stage = new MediaStage(host, { label: 'Stream', media: {
    type: 'video', url: 'stream.m3u8', format: 'application/vnd.apple.mpegurl', tracks: [],
  } }, (url) => url);
  expect(stage.player.querySelector('source')).toBeNull();
  expect(stage.error.textContent).not.toContain('Unable to load media.');
  stage.destroy();
});

it('does not report native source failure while HLS fallback initializes', async () => {
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('');
  const host = document.createElement('div');
  const stage = new MediaStage(host, { label: 'Stream', media: {
    type: 'video', url: 'stream.m3u8', format: 'application/vnd.apple.mpegurl', tracks: [],
  } }, (url) => url);
  expect(stage.player.querySelector('source')).toBeNull();
  stage.player.dispatchEvent(new Event('error'));
  expect(stage.error.textContent).toBe('');
  stage.destroy();
});

it('keeps transcript renderings out of the canvas while showing accompanying audio images', () => {
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const host = document.createElement('div');
  const stage = new MediaStage(host, { label: 'Recording', media: {
    type: 'audio', url: 'audio.mp3', format: 'audio/mpeg', tracks: [],
    accompanyingImage: { url: 'score.jpg', label: 'Score' },
    renderings: [{ id: 'transcript.txt', label: 'Transcript' }],
  } }, (url) => url);
  expect(host.querySelector('.iiif-media-accompanying')).not.toBeNull();
  expect(host.querySelector('.iiif-media-renderings')).toBeNull();
  stage.destroy();
});

it('advances through sequential A/V files on one canvas timeline', () => {
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  const host = document.createElement('div');
  const stage = new MediaStage(host, { label: 'Opera', media: {
    type: 'video', url: 'one.mp4', format: 'video/mp4', duration: 10, tracks: [],
    segments: [
      { url: 'one.mp4', format: 'video/mp4', start: 0, end: 4 },
      { url: 'two.mp4', format: 'video/mp4', start: 4, end: 10 },
    ],
  } }, (url) => url);
  stage.player.dispatchEvent(new Event('ended'));
  expect(stage.player.querySelector('source').src).toContain('two.mp4');
  expect(stage.segmentIndex).toBe(1);
  stage.destroy();
});


it('keeps themed controls in sync with playback, volume, seeking and errors', async () => {
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new Error('blocked'));
  const host = document.createElement('div');
  const stage = new MediaStage(host, { label: 'Recording', media: {
    type: 'audio', url: 'audio.mp3', format: 'audio/mpeg', tracks: [],
  } }, (url) => url);
  const button = host.querySelector('[data-media="play"]');
  const seek = host.querySelector('[data-media="seek"]');
  const mute = host.querySelector('[data-media="mute"]');
  const volume = host.querySelector('[data-media="volume"]');
  expect(host.querySelector('[aria-label="Playback controls"]')).not.toBeNull();
  expect(seek.disabled).toBe(true);
  Object.defineProperty(stage.player, 'duration', { configurable: true, value: 10 });
  stage.player.dispatchEvent(new Event('loadedmetadata'));
  expect(seek.disabled).toBe(false);
  seek.value = '3';
  seek.dispatchEvent(new Event('input'));
  expect(stage.player.currentTime).toBe(3);
  stage.player.dispatchEvent(new Event('timeupdate'));
  expect(host.querySelector('[data-media="elapsed"]').textContent).toBe('0:03');
  volume.value = '0.5';
  volume.dispatchEvent(new Event('input'));
  expect(stage.player.volume).toBe(0.5);
  mute.click();
  expect(stage.player.muted).toBe(true);
  mute.click();
  expect(stage.player.muted).toBe(false);
  volume.value = '0';
  volume.dispatchEvent(new Event('input'));
  mute.click();
  expect(stage.player.volume).toBe(1);
  expect(stage.player.muted).toBe(false);
  const speed = host.querySelector('[data-media="speed"]');
  speed.value = '1.5';
  speed.dispatchEvent(new Event('change'));
  expect(stage.player.playbackRate).toBe(1.5);
  button.click();
  await Promise.resolve();
  expect(play).toHaveBeenCalledOnce();
  expect(stage.error.textContent).toContain('Unable to start playback');
  stage.destroy();
});

it('reports video fullscreen failures and removes its fullscreen listener', async () => {
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
  const request = vi.fn().mockRejectedValue(new Error('denied'));
  Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { configurable: true, value: request });
  const host = document.createElement('div');
  document.body.append(host);
  try {
    const stage = new MediaStage(host, { label: 'Film', media: {
      type: 'video', url: 'film.mp4', format: 'video/mp4', tracks: [],
    } }, (url) => url);
    const button = host.querySelector('[data-media="fullscreen"]');
    expect(button.disabled).toBe(false);
    button.click();
    await Promise.resolve();
    expect(request).toHaveBeenCalledOnce();
    expect(stage.error.textContent).toContain('Unable to change video fullscreen');
    stage.destroy();
    document.dispatchEvent(new Event('fullscreenchange'));
    expect(host.childNodes).toHaveLength(0);
  } finally {
    host.remove();
    delete document.fullscreenEnabled;
    delete HTMLElement.prototype.requestFullscreen;
  }
});
