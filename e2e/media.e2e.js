import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

function silentWav(seconds = 8) {
  const rate = 8000;
  const data = Buffer.alloc(rate * seconds * 2);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

test('shows media-change indicators for the 0489 multimedia timeline', async ({ page }) => {
  await page.route('**/lunchroom_manners.vtt', (route) => route.fulfill({
    contentType: 'text/vtt',
    body: `WEBVTT

00:00:12.000 --> 00:00:16.000
Please remain seated
`,
  }));
  await page.goto('/e2e/fixture.html');
  await page.evaluate(async () => {
    await window.viewer.setManifest({
      type: 'Manifest', id: 'https://example.test/multimedia', label: { en: ['Multimedia'] },
      items: [{
        type: 'Canvas', id: 'canvas', width: 100, height: 100, duration: 180,
        items: [{ items: [
          { motivation: 'painting', target: 'canvas#t=0,1',
            body: { type: 'TextualBody', value: 'Start', format: 'text/html' } },
          { motivation: 'painting', target: 'canvas#xywh=10,10,20,20&t=11,42',
            body: { type: 'Video', id: 'data:video/mp4;base64,AAAA', format: 'video/mp4', duration: 31 } },
          { motivation: 'painting', target: 'canvas#t=11,42',
            body: { type: 'Image', id: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=' } },
          { motivation: 'painting', target: 'canvas#xywh=40,40,20,20&t=11,42',
            body: { type: 'Image', id: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=' } },
          { motivation: 'painting', target: 'canvas#xywh=20,20,30,30&t=42,180',
            body: { type: 'TextualBody', value: 'End', format: 'text/html' } },
        ] }],
      }],
    });
  });
  const markers = page.locator('.iiif-media-change-marker');
  await expect(markers).toHaveCount(2);
  await expect(markers.nth(0)).toHaveAttribute('data-media-change', /video/);
  await expect(markers.nth(1)).toHaveAttribute('data-media-change', 'text');
  const seek = page.getByRole('slider', { name: 'Seek' });
  await seek.fill('11');
  await seek.dispatchEvent('input');
  await expect(page.locator('.iiif-media-painted-full')).toBeVisible();
  await expect(page.locator('.iiif-media-presentation video')).not.toHaveAttribute('hidden', '');
  await seek.fill('42');
  await seek.dispatchEvent('input');
  await expect(page.locator('.iiif-media-painted-full')).toBeHidden();
  await expect(page.locator('.iiif-media-presentation video')).toHaveAttribute('hidden', '');
});

test('0219 searches VTT cues and seeks the video to a matching cue', async ({ page }) => {
  await page.route('**/lunchroom_manners.vtt', (route) => route.fulfill({
    contentType: 'text/vtt',
    body: `WEBVTT

00:00:12.000 --> 00:00:16.000
Please remain seated

00:01:02.000 --> 00:01:08.000
Take your tray
`,
  }));
  await page.goto('/e2e/fixture.html');
  await page.evaluate(async () => {
    await window.viewer.setManifest({
      type: 'Manifest', id: 'https://example.test/0219', label: { en: ['Lunchroom Manners'] },
      items: [{
        type: 'Canvas', id: 'video', duration: 572, width: 480, height: 360,
        items: [{ items: [{ motivation: 'painting', body: {
          type: 'Video', id: 'https://example.test/lunchroom.mp4', format: 'video/mp4', duration: 572,
        } }] }],
        annotations: [{ items: [{
          motivation: 'supplementing',
          body: { type: 'Text', id: 'https://example.test/lunchroom_manners.vtt', format: 'text/vtt', language: 'en',
            label: { en: ['Captions'] } },
        }] }],
      }],
    });
  });
  await page.getByRole('tab', { name: 'Search' }).click();
  await page.getByRole('searchbox', { name: 'Search within manifest' }).fill('remain seated');
  await page.getByRole('searchbox', { name: 'Search within manifest' }).press('Enter');
  await expect.poll(() => page.evaluate(() => window.viewer.sidebar.searchResults.length)).toBeGreaterThan(0);
  const searchHit = page.locator('[data-el="search-results"]').getByRole('button', { name: /Please remain seated/ });
  await expect(searchHit).toBeVisible();
  await searchHit.click();
  await expect.poll(() => page.evaluate(() => window.viewer.activeMedia?.player.currentTime)).toBeCloseTo(12, 0);
});

test('0434 skips unsupported ALAC and selects an MP3 Choice alternative', async ({ page }) => {
  await page.route('**/egbe.mp3', (route) => route.fulfill({
    contentType: 'audio/mpeg',
    body: silentWav(16),
  }));
  await page.goto('/e2e/fixture.html');
  await page.evaluate(async () => {
    await window.viewer.setManifest({
      type: 'Manifest', id: 'https://example.test/0434', label: { en: ['Egbe Iyawo'] },
      items: [{
        type: 'Canvas', id: 'canvas', duration: 16,
        items: [{ items: [{
          motivation: 'painting',
          body: { type: 'Choice', items: [
            { type: 'Sound', id: 'https://example.test/egbe-alac.m4a', format: 'audio/alac', label: { en: ['ALAC'] } },
            { type: 'Sound', id: 'https://example.test/egbe.mp3', format: 'audio/mpeg', label: { en: ['MP3'] } },
            { type: 'Sound', id: 'https://example.test/egbe.flac', format: 'audio/flac', label: { en: ['FLAC'] } },
            { type: 'Sound', id: 'https://example.test/egbe.wav', format: 'audio/wav', label: { en: ['WAV'] } },
          ] },
        }] }],
      }],
    });
  });
  await page.getByLabel('Playback options').click();
  const format = page.getByLabel('Media format');
  await expect(format).toBeVisible();
  await expect(format.locator('option').nth(0)).toBeDisabled();
  await expect(format.locator('option').nth(1)).toBeEnabled();
  await expect(format).toHaveValue('1');
  await expect(page.locator('#viewer audio source')).toHaveAttribute('src', 'https://example.test/egbe.mp3');
});

test('switches multilingual VTT closed captions when the interface language changes', async ({ page }) => {
  await page.route('**/en.vtt', (route) => route.fulfill({
    contentType: 'text/vtt',
    body: 'WEBVTT\n\n00:00:00.000 --> 00:00:05.000\nEnglish caption\n',
  }));
  await page.route('**/it.vtt', (route) => route.fulfill({
    contentType: 'text/vtt',
    body: 'WEBVTT\n\n00:00:00.000 --> 00:00:05.000\nDidascalia italiana\n',
  }));
  await page.goto('/e2e/fixture.html');
  await page.evaluate(async () => {
    await window.viewer.setManifest({
      type: 'Manifest',
      id: 'https://example.test/captions',
      label: { en: ['For ladies'], it: ['Per voi signore'] },
      items: [{
        type: 'Canvas', id: 'video', duration: 65,
        items: [{ items: [{ motivation: 'painting', body: {
          type: 'Video', id: 'data:video/mp4;base64,AAAA', format: 'video/mp4',
        } }] }],
        annotations: [{ items: [{
          motivation: 'supplementing',
          body: { type: 'Choice', items: [
            { id: 'https://example.test/en.vtt', type: 'Text', format: 'text/vtt', language: 'en',
              label: { en: ['English captions'] } },
            { id: 'https://example.test/it.vtt', type: 'Text', format: 'text/vtt', language: 'it',
              label: { it: ['Sottotitoli italiani'] } },
          ] },
        }] }],
      }],
    });
  });
  const captions = page.locator('#viewer').getByRole('group', { name: 'Playback controls' }).getByRole('combobox', { name: 'Captions' });
  await page.getByRole('button', { name: 'Captions' }).click();
  await expect(captions).toBeVisible();
  await expect(captions).toHaveValue('0');
  await page.getByLabel('Select interface language').selectOption('it');
  await expect(captions).toHaveValue('1');
  await expect.poll(() => page.evaluate(() => {
    const tracks = [...document.querySelector('#viewer').shadowRoot.querySelectorAll('track')];
    return tracks.map((track) => track.track?.mode);
  })).toEqual(['disabled', 'disabled']);
  await expect(page.locator('#viewer').getByRole('group', { name: 'Playback controls' }).getByRole('combobox', { name: 'Captions' }))
    .toHaveValue('1');
});

test('downloads plain-text renderings through the asset proxy without enabling previews', async ({ page }) => {
  let requests = 0;
  await page.route('**/proxied/*.txt', (route) => {
    requests++;
    const body = route.request().url().endsWith('canvas.txt') ? 'Canvas transcript: café' : 'Manifest transcript';
    return route.fulfill({ contentType: 'text/plain; charset=utf-8', body });
  });
  await page.goto('/e2e/fixture.html');
  await page.evaluate(async () => {
    window.viewer.setProxyRoutes({ 'https://media.example/iiif/': '/proxied/' });
    await window.viewer.setManifest({
      type: 'Manifest', id: 'https://media.example/iiif/manifest.json',
      rendering: [
        { id: 'manifest.txt', format: 'text/plain', label: { en: ['Full transcript'] } },
        { id: 'other.pdf', format: 'application/pdf', label: { en: ['PDF'] } },
      ],
      items: [{
        type: 'Canvas', id: 'audio', duration: 1,
        items: [{ items: [{ motivation: 'painting', body: { type: 'Audio', id: 'https://media.example/sound.wav' } }] }],
        rendering: [{ id: 'canvas.txt', format: 'text/plain; charset=utf-8', label: { en: ['Audio transcript'] } }],
      }],
    }, { sourceUrl: 'https://media.example/iiif/manifest.json' });
  });
  expect(requests).toBe(0);
  await expect(page.locator('.iiif-sidebar-transcript')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Download text:/ })).toHaveCount(2);
  for (const [label, body] of [['Audio transcript', 'Canvas transcript: café'], ['Full transcript', 'Manifest transcript']]) {
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: `Download text: ${label}` }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('transcript.txt');
    expect(await readFile(await download.path(), 'utf8')).toBe(body);
  }
  expect(requests).toBe(2);

  await page.route('**/proxied/canvas.txt', (route) => route.fulfill({ status: 404 }));
  await page.getByRole('button', { name: 'Download text: Audio transcript' }).click();
  await expect(page.locator('[data-el="error-box"]')).toContainText('Unable to download text: HTTP 404');
});

test('plays and seeks temporal media canvases and cleans up on navigation', async ({ page }) => {
  await page.route('**/proxied/sound.wav', (route) => {
    const body = silentWav();
    const range = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range || '');
    if (!range) return route.fulfill({ contentType: 'audio/wav', body, headers: { 'accept-ranges': 'bytes' } });
    const start = Number(range[1]);
    const end = range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
    return route.fulfill({ status: 206, contentType: 'audio/wav', body: body.subarray(start, end + 1),
      headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${body.length}` } });
  });
  await page.route('**/proxied/captions.vtt', (route) => route.fulfill({
    contentType: 'text/vtt', body: 'WEBVTT\n\n00:00:00.000 --> 00:00:05.000\nHello\n',
  }));
  await page.goto('/e2e/fixture.html?sideBySide');
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const context = canvas.getContext('2d');
    context.fillStyle = 'red';
    context.fillRect(0, 0, 32, 32);
    const stream = canvas.captureStream(10);
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    const chunks = [];
    recorder.ondataavailable = (event) => chunks.push(event.data);
    const done = new Promise((resolve) => { recorder.onstop = resolve; });
    recorder.start();
    for (let frame = 0; frame < 10; frame++) {
      context.fillStyle = frame % 2 ? 'red' : 'blue';
      context.fillRect(0, 0, 32, 32);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    recorder.stop();
    await done;
    stream.getTracks().forEach((track) => track.stop());
    window.recordedVideoUrl = URL.createObjectURL(new Blob(chunks, { type: 'video/webm' }));
    window.viewer.setProxyRoutes({ 'https://media.example/': '/proxied/' });
    await window.viewer.setManifest({
      type: 'Manifest', id: 'm', label: { en: ['Media'] },
      items: [{
        type: 'Canvas', id: 'image', items: [{ items: [{ motivation: 'painting',
          body: { type: 'Image', id: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=' } }] }],
      }, {
        type: 'Canvas', id: 'audio', label: { en: ['Audio'] }, duration: 8,
        items: [{ items: [{ motivation: 'painting', body: { type: 'Audio', id: 'https://media.example/sound.wav', format: 'audio/wav' } }] }],
        annotations: [{ items: [
          { motivation: 'supplementing', body: { type: 'Text', id: 'https://media.example/captions.vtt', format: 'text/vtt', language: 'en' } },
          { motivation: 'commenting', target: 'audio#t=3,5', body: { type: 'TextualBody', value: 'Temporal note' } },
        ] }],
      }, {
        type: 'Canvas', id: 'video', label: { en: ['Video'] }, duration: 8,
        items: [{ items: [{ motivation: 'painting', body: { type: 'Video', id: window.recordedVideoUrl, format: 'video/webm' } }] }],
      }],
      structures: [{ id: 'range', type: 'Range', label: { en: ['Audio section'] }, items: ['audio#t=2,6'] }],
    });
  });
  await page.getByRole('tab', { name: 'Index' }).click();
  await page.getByRole('button', { name: /Audio section/ }).click();
  const audio = page.locator('#viewer audio');
  await expect(audio).toHaveCount(1);
  await expect(page.getByRole('group', { name: 'Playback controls' })).toBeVisible();
  await expect.poll(() => audio.evaluate((element) => element.readyState)).toBeGreaterThanOrEqual(1);
  await expect.poll(() => audio.evaluate((element) => element.currentTime)).toBeCloseTo(2, 1);
  await expect(page.locator('[data-el="zoom-controls"]')).toBeHidden();
  await expect(page.locator('[data-el="media-container"] [role="status"]')).toContainText('0:02–0:06');
  await expect(page.getByRole('button', { name: /Audio section/ })).toHaveAttribute('aria-current', 'true');
  await expect(audio.locator('track')).toHaveAttribute('src', '/proxied/captions.vtt');
  await page.getByRole('button', { name: 'Captions' }).click();
  await page.getByLabel('Captions').selectOption('0');
  await expect.poll(() => audio.evaluate((element) => element.textTracks[0].cues?.length)).toBe(1);
  await page.getByLabel('Captions').selectOption('');
  await expect.poll(() => audio.evaluate((element) => element.textTracks[0].mode)).toBe('disabled');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(() => audio.evaluate((element) => element.paused)).toBe(false);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect.poll(() => audio.evaluate((element) => element.paused)).toBe(true);
  const seek = page.getByRole('slider', { name: 'Seek' });
  await seek.focus();
  const beforeSeek = await audio.evaluate((element) => element.currentTime);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => audio.evaluate((element) => element.currentTime)).toBeGreaterThan(beforeSeek);
  await page.getByRole('button', { name: 'Mute', exact: true }).click();
  await expect.poll(() => audio.evaluate((element) => element.muted)).toBe(true);
  await page.getByRole('button', { name: 'Unmute', exact: true }).click();
  await page.getByLabel('Playback speed').selectOption('1.5');
  await expect.poll(() => audio.evaluate((element) => element.playbackRate)).toBe(1.5);
  await page.getByLabel('Playback speed').focus();
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Playback speed')).toBeHidden();
  await expect(page.getByLabel('Playback options')).toBeFocused();
  await page.getByRole('tab', { name: 'Notes (1)' }).click();
  await page.getByRole('button', { name: 'Go to 0:03–0:05' }).click();
  await expect(page.getByRole('button', { name: 'Go to 0:03–0:05' })).toHaveAttribute('aria-current', 'true');
  await expect.poll(() => audio.evaluate((element) => element.currentTime)).toBeGreaterThanOrEqual(3);
  await page.evaluate(() => { window.previousAudio = window.viewer.activeMedia.player; });
  await page.locator('[data-el="filmstrip"] [data-canvas-index="2"]').click();
  const video = page.locator('#viewer video');
  await expect(video).toBeVisible();
  await expect.poll(() => video.evaluate((element) => element.videoWidth)).toBe(32);
  const stage = page.locator('[data-el="media-container"]');
  const sizes = await video.evaluate((element) => {
    const video = element.getBoundingClientRect();
    const stage = element.closest('[data-el="media-container"]').getBoundingClientRect();
    return { videoWidth: video.width, videoHeight: video.height, stageWidth: stage.width, stageHeight: stage.height,
      fit: getComputedStyle(element).objectFit };
  });
  expect(sizes.videoWidth).toBeCloseTo(sizes.stageWidth, 0);
  expect(sizes.videoHeight).toBeCloseTo(sizes.stageHeight, 0);
  expect(sizes.fit).toBe('contain');
  await stage.getByRole('button', { name: 'Video fullscreen' }).click();
  await expect(stage.getByRole('button', { name: 'Exit video fullscreen' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.evaluate(() => window.viewer.fullscreen.isFullscreen)).toBe(false);
  await expect.poll(() => video.evaluate((element) => Math.round(element.clientWidth))).toBe(1280);
  await expect(stage.getByRole('group', { name: 'Playback controls' })).toBeVisible();
  await stage.getByRole('button', { name: 'Exit video fullscreen' }).click();
  await expect(stage.getByRole('button', { name: 'Video fullscreen' })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.viewer.fullscreen.isFullscreen)).toBe(true);
  await stage.getByRole('button', { name: 'Video fullscreen' }).click();
  await expect(stage.getByRole('button', { name: 'Exit video fullscreen' })).toBeVisible();
  await stage.getByRole('button', { name: 'Exit video fullscreen' }).click();
  await expect.poll(() => page.evaluate(() => window.viewer.fullscreen.isFullscreen)).toBe(true);
  await stage.getByRole('button', { name: 'Video fullscreen' }).click();
  await expect(stage.getByRole('button', { name: 'Exit video fullscreen' })).toBeVisible();
  await page.evaluate(() => window.viewer.exitFullscreen());
  await expect.poll(() => page.evaluate(() => window.viewer.fullscreen.isFullscreen)).toBe(false);
  await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull();
  await video.evaluate((element) => element.play());
  await expect.poll(() => video.evaluate((element) => element.currentTime)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.previousAudio.paused && !window.previousAudio.isConnected && !window.previousAudio.querySelector('source'))).toBe(true);
  await page.locator('[data-action="toggle-compare"]').click();
  await expect(page.getByRole('button', { name: 'Sync View' })).toBeDisabled();
  await page.getByRole('button', { name: 'Comparison settings' }).click();
  await page.getByRole('combobox', { name: 'Secondary canvas' }).selectOption('1');
  await expect(page.locator('[data-compare="media"] [aria-label="Playback controls"]')).toBeVisible();
  await page.locator('[data-compare="media"] [data-media="play"]').focus();
  await expect.poll(() => page.evaluate(() => window.viewer.comparison.activePane)).toBe('secondary');
  await page.locator('[data-el="media-container"] [data-media="play"]').focus();
  await expect.poll(() => page.evaluate(() => window.viewer.comparison.activePane)).toBe('primary');
  await page.getByRole('button', { name: 'Close Split' }).click();
  await expect(page.locator('[data-compare="media"] audio')).toHaveCount(0);
  await page.evaluate(() => { window.viewer.destroy(); URL.revokeObjectURL(window.recordedVideoUrl); });
  await expect(page.locator('#viewer video')).toHaveCount(0);
});

test('reports media load failures in the viewer', async ({ page }) => {
  await page.route('**/missing-media.mp4', (route) => route.fulfill({ status: 404 }));
  await page.goto('/e2e/fixture.html');
  await page.evaluate(() => window.viewer.setManifest({
    type: 'Manifest', items: [{ type: 'Canvas', id: 'broken',
      items: [{ items: [{ motivation: 'painting', body: { type: 'Video', id: '/missing-media.mp4', format: 'video/mp4' } }] }] }],
  }));
  await expect(page.locator('[data-el="media-container"] [role="alert"]')).toContainText('Unable to load media');
});

test('exits video fullscreen when a comparison pane closes or the viewer is destroyed', async ({ page }) => {
  await page.goto('/e2e/fixture.html?sideBySide');
  await page.evaluate(() => window.viewer.setManifest({
    type: 'Manifest', items: ['one', 'two'].map((id) => ({
      type: 'Canvas', id,
      items: [{ items: [{ motivation: 'painting', body: { type: 'Video', id: '/missing-video.mp4', format: 'video/mp4' } }] }],
    })),
  }));
  await page.locator('[data-action="toggle-compare"]').click();
  const secondary = page.locator('[data-compare="media"]');
  await secondary.getByRole('button', { name: 'Video fullscreen' }).click();
  await expect(secondary.getByRole('button', { name: 'Exit video fullscreen' })).toBeVisible();
  await page.evaluate(() => window.viewer.exitSideBySide());
  await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull();
  await expect.poll(() => page.evaluate(() => window.viewer.fullscreen.isFullscreen)).toBe(false);
  const primary = page.locator('[data-el="media-container"]');
  await primary.getByRole('button', { name: 'Video fullscreen' }).click();
  await expect(primary.getByRole('button', { name: 'Exit video fullscreen' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(primary.getByRole('button', { name: 'Video fullscreen' })).toBeVisible();
  await primary.getByRole('button', { name: 'Video fullscreen' }).click();
  await expect(primary.getByRole('button', { name: 'Exit video fullscreen' })).toBeVisible();
  await page.evaluate(() => window.viewer.goToCanvas(1));
  await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull();
  await expect.poll(() => page.evaluate(() => window.viewer.fullscreen.isFullscreen)).toBe(false);
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.viewer.fullscreen.isFullscreen)).toBe(true);
  await primary.getByRole('button', { name: 'Video fullscreen' }).click();
  await expect(primary.getByRole('button', { name: 'Exit video fullscreen' })).toBeVisible();
  await page.evaluate(() => window.viewer.destroy());
  await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull();
  await expect(page.locator('#viewer video')).toHaveCount(0);
});
