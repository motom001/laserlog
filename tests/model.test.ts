import { describe, expect, it } from 'vitest';
import { calculate, formatLength, formatPower, groupByRoom, parseLength, roomsOf, sanitize, toCsv, toTsv, type Measurement } from '../src/app/model';

const m = (meters: number, room = '', note = ''): Measurement => ({ id: String(meters), meters, room, note, at: '2026-12-02T10:00:00.000Z', source: 'laser' });

describe('formatting', () => {
  it('formats lengths per unit and locale', () => {
    expect(formatLength(3.4567, 'm', 'de-DE')).toBe('3,457 m');
    expect(formatLength(3.4567, 'cm', 'en')).toBe('345.7 cm');
    expect(formatLength(3.4567, 'mm', 'en')).toBe('3,457 mm');
    expect(formatPower(12.3456, 2, 'de-DE')).toBe('12,35 m²');
    expect(formatPower(1, 3, 'en')).toBe('1.00 m³');
  });
});

describe('parseLength', () => {
  it('accepts comma, dot and units', () => {
    expect(parseLength('3,42', 'm')).toBeCloseTo(3.42);
    expect(parseLength('3.42 m', 'cm')).toBeCloseTo(3.42);
    expect(parseLength('342 cm', 'm')).toBeCloseTo(3.42);
    expect(parseLength('342', 'cm')).toBeCloseTo(3.42);
    expect(parseLength(' 3420mm ', 'm')).toBeCloseTo(3.42);
  });
  it('rejects nonsense', () => {
    for (const s of ['', 'abc', '0', '-1', '1,2,3', '3 km']) expect(parseLength(s, 'm')).toBeNull();
  });
});

describe('calculate', () => {
  it('gives area and perimeter for two values, volume for three', () => {
    expect(calculate([4, 3])).toMatchObject({ count: 2, sum: 7, area: 12, perimeter: 14, volume: null });
    expect(calculate([4, 3, 2.5])).toMatchObject({ count: 3, area: null, volume: 30 });
    expect(calculate([2])).toMatchObject({ count: 1, sum: 2, area: null, volume: null });
  });
});

describe('rooms', () => {
  it('groups by room in first-use order', () => {
    const items = [m(1, 'Kitchen'), m(2, ''), m(3, 'Bath'), m(4, 'Kitchen ')];
    expect(roomsOf(items)).toEqual(['Kitchen', 'Bath']);
    expect(groupByRoom(items).map((g) => [g.room, g.items.length])).toEqual([['Kitchen', 2], ['', 1], ['Bath', 1]]);
  });
});

describe('export', () => {
  const labels = { room: 'Raum', note: 'Notiz', meters: 'Länge (m)', time: 'Zeit' };
  it('writes German CSV with semicolons and decimal commas', () => {
    const csv = toCsv([m(3.4567, 'Küche', 'Breite; links')], labels, 'de-DE');
    expect(csv).toBe('﻿Raum;Notiz;Länge (m);Zeit\r\nKüche;"Breite; links";3,4567;2026-12-02T10:00:00.000Z\r\n');
  });
  it('writes English CSV and defuses formulas', () => {
    const csv = toCsv([m(2, 'Hall', '=SUM(A1)')], labels, 'en');
    expect(csv.split('\r\n')[1]).toBe("Hall,'=SUM(A1),2.0000,2026-12-02T10:00:00.000Z");
  });
  it('writes tab-separated text for pasting', () => {
    expect(toTsv([m(2, 'Hall', 'a\tb')], 'cm', 'en')).toBe('Hall\ta b\t200.0 cm');
  });
});

describe('sanitize', () => {
  it('drops broken entries from storage', () => {
    const out = sanitize([{ meters: 2, room: 'A' }, { meters: -1 }, null, 'x', { meters: 'a' }]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ meters: 2, room: 'A', note: '', source: 'laser' });
    expect(sanitize('nope')).toEqual([]);
  });
});
