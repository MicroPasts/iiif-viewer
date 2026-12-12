import { expect, it } from 'vitest';
import { readTranscriptText } from '../src/transcript-text.js';

it('preserves UTF-8 accents, punctuation, and non-Latin text', async () => {
  const text = 'í: opponent’s court — 日本語';
  expect(await readTranscriptText(new Response(text))).toBe(text);
});

it('decodes undeclared Windows-1252 accents and curly apostrophes', async () => {
  const bytes = Uint8Array.from([0xed, 0x20, 0x92]);
  expect(await readTranscriptText(new Response(bytes, { headers: { 'content-type': 'text/plain' } })))
    .toBe('í ’');
});

it('honors response charset before manifest format charset', async () => {
  const response = new Response(Uint8Array.from([0xa4]), {
    headers: { 'content-type': 'text/plain; charset="iso-8859-15"' },
  });
  expect(await readTranscriptText(response, 'text/plain; charset=windows-1252')).toBe('€');
});

it('uses a manifest format charset when the response omits it', async () => {
  expect(await readTranscriptText(new Response(Uint8Array.from([0xa4])), 'text/plain; charset=iso-8859-15'))
    .toBe('€');
});

it('reports unsupported or invalid declared encodings rather than substituting characters', async () => {
  await expect(readTranscriptText(new Response('text', {
    headers: { 'content-type': 'text/plain; charset=unknown' },
  }))).rejects.toThrow();
  await expect(readTranscriptText(new Response(Uint8Array.from([0x92]), {
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  }))).rejects.toThrow();
});
