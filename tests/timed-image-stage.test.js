// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { TimedImageStage } from '../src/timed-image-stage.js';

afterEach(() => vi.restoreAllMocks());

it('plays, seeks, and repeats timed image sequences', () => {
  const host = document.createElement('div');
  const onChange = vi.fn();
  const stage = new TimedImageStage(host, {
    duration: 4,
    repeat: true,
    images: [
      { temporal: { start: 0, end: 2 } },
      { temporal: { start: 2, end: 4 } },
    ],
    onChange,
  });
  expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ temporal: { start: 0, end: 2 } }), 0);
  const range = host.querySelector('input');
  const play = host.querySelector('[data-timed-play]');
  expect(play.getAttribute('aria-label')).toBe('Play timeline');
  expect(play.querySelector('svg')).not.toBeNull();
  play.click();
  expect(play.getAttribute('aria-label')).toBe('Pause timeline');
  play.click();
  expect(play.getAttribute('aria-label')).toBe('Play timeline');
  range.value = '2.5';
  range.dispatchEvent(new Event('input'));
  expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ temporal: { start: 2, end: 4 } }), 1);
  expect(host.textContent).toContain('0:02 / 0:04');
  expect(host.querySelector('.iiif-timed-image-marker').style.left).toBe('50%');
  expect(host.querySelector('.iiif-timed-image-marker').getAttribute('aria-label')).toContain('0:02');
  stage.destroy();
  expect(host.childNodes).toHaveLength(0);
});
