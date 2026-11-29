import { describe, expect, it } from 'vitest';
import { formatNavDate, parseNavDate, parseTimelineItems } from '../src/nav-date.js';
import { parseIIIFCollection, parseIIIFManifest } from '../src/parser.js';

describe('navDate timeline parsing', () => {
  it('validates zoned dates, calendar days and offsets', () => {
    expect(parseNavDate('1986-01-01T00:00:00Z')).toBe(Date.parse('1986-01-01T00:00:00Z'));
    expect(parseNavDate('2020-02-29T15:00:00.25+02:00')).toBe(Date.parse('2020-02-29T13:00:00.25Z'));
    for (const invalid of [null, 1, '', '1900', '1900-01-01', '2020-01-01T00:00:00',
      '2019-02-29T00:00:00Z', '2020-04-31T00:00:00Z', '2020-01-01T25:00:00Z',
      '2020-01-01T00:00:00+14:01', '2020-01-01T00:00:00+01:60']) {
      expect(parseNavDate(invalid)).toBeNull();
    }
  });

  it('orders dated collection members by instant, preserving original indices and ties', () => {
    const collection = parseIIIFCollection({ type: 'Collection', items: [
      { type: 'Manifest', label: 'Later', navDate: '1987-01-01T00:00:00Z' },
      { type: 'Collection', label: 'Earlier', navDate: '1986-01-01T01:00:00+01:00' },
      { type: 'Manifest', label: 'Tie', navDate: '1986-01-01T00:00:00Z' },
      { type: 'Manifest', label: 'Undated' },
      { type: 'Manifest', label: 'Invalid', navDate: 'bad' },
    ] });
    expect(parseTimelineItems(collection.items).map(({ label, index }) => [label, index]))
      .toEqual([['Earlier', 1], ['Tie', 2], ['Later', 0]]);
  });

  it('retains canvas navDate in Presentation 2 and 3 manifests', () => {
    const date = '1986-01-01T00:00:00Z';
    const v2 = parseIIIFManifest({ '@type': 'sc:Manifest', sequences: [{ canvases: [
      { '@id': 'first', navDate: date }, { '@id': 'second' },
    ] }] });
    const v3 = parseIIIFManifest({ type: 'Manifest', items: [
      { type: 'Canvas', id: 'first', navDate: date }, { type: 'Canvas', id: 'second', navDate: 42 },
    ] });
    for (const manifest of [v2, v3]) expect(manifest.canvases.map((canvas) => canvas.navDate)).toEqual([date, null]);
  });

  it('orders sub-millisecond fractions without losing stable ties', () => {
    const items = ['.0009', '.0001', '.00010'].map((fraction, index) => ({
      label: String(index), navDate: `2020-01-01T00:00:00${fraction}Z`,
    }));
    expect(parseTimelineItems(items).map((entry) => entry.index)).toEqual([1, 2, 0]);
  });

  it('orders and formats astronomical BCE dates and explicit historical year strings', () => {
    const values = ['1 AD', '44 BC', '0000-01-01T00:00:00Z', '-0043-01-01T00:00:00Z',
      'AD 42', '1 BCE', '5000 BCE'];
    const entries = parseTimelineItems(values.map((navDate) => ({ label: navDate, navDate })));
    expect(entries.map((entry) => entry.navDate)).toEqual([
      '5000 BCE', '44 BC', '-0043-01-01T00:00:00Z', '0000-01-01T00:00:00Z', '1 BCE', '1 AD', 'AD 42',
    ]);
    expect(formatNavDate('44 BC', 'en')).toMatch(/44 BC/);
    expect(formatNavDate('-0043-03-15T12:30:45.1234+02:00', 'en')).toMatch(/44 BC.*12:30:45\.1234 UTC\+02:00/);
    expect(formatNavDate('0000-01-01T00:00:00Z', 'en')).toMatch(/1 BC/);
    expect(formatNavDate('AD 42', 'en')).toMatch(/42 AD/);
    for (const invalid of ['0 BC', '0 AD', 'circa 44 BC', '44 BC–42 BC', '-0000-01-01T00:00:00Z', '-100000-01-01T00:00:00Z']) {
      expect(parseNavDate(invalid)).toBeNull();
    }
    expect(parseNavDate('0000-02-29T00:00:00Z')).not.toBeNull();
    expect(parseNavDate('-0043-02-29T00:00:00Z')).toBeNull();
  });

  it('formats the original wall time and timezone in the selected language', () => {
    expect(formatNavDate('1859-09-15T12:00:00.0000000Z', 'en')).toBe('Sep 15, 1859, 12:00 UTC');
    expect(formatNavDate('1859-09-15T12:00:00+02:00', 'fr')).toMatch(/15 sept.*1859.*12:00 UTC\+02:00/);
    expect(formatNavDate('1859-09-15T12:00:00Z', 'invalid_locale_')).toBe('Sep 15, 1859, 12:00 UTC');
  });
});
