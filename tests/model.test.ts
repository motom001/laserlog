import { describe, expect, it } from 'vitest';
import {
  calculate,
  ensureStructure,
  formatLength,
  formatPower,
  groupByRoom,
  isSafeId,
  measuredToday,
  moveItems,
  newId,
  nextName,
  parseLength,
  QUICK,
  recentSurveys,
  roomsOf,
  sanitize,
  sanitizeProjects,
  sanitizeSurveys,
  sanitizeSize,
  roughSize,
  toCsv,
  toTsv,
  type Measurement,
} from '../src/app/model';

const m = (meters: number, room = '', note = ''): Measurement => ({ id: String(meters), meters, room, note, at: '2026-12-02T10:00:00.000Z', source: 'laser', surveyId: 's1' });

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
  const labels = { project: 'Projekt', quick: 'Schnell messen', survey: 'Aufmaß', room: 'Raum', note: 'Notiz', meters: 'Länge (m)', time: 'Zeit' };
  const data = (items: Measurement[]) => ({
    projects: [{ id: 'p1', name: 'Altbau', at: '' }],
    surveys: [{ id: 's1', projectId: 'p1', name: 'EG', at: '' }],
    items,
  });
  it('writes German CSV with semicolons and decimal commas', () => {
    const csv = toCsv(data([m(3.4567, 'Küche', 'Breite; links')]), labels, 'de-DE');
    expect(csv).toBe('﻿Projekt;Aufmaß;Raum;Notiz;Länge (m);Zeit\r\nAltbau;EG;Küche;"Breite; links";3,4567;2026-12-02T10:00:00.000Z\r\n');
  });
  it('writes English CSV and defuses formulas', () => {
    const csv = toCsv(data([m(2, 'Hall', '=SUM(A1)')]), labels, 'en');
    expect(csv.split('\r\n')[1]).toBe("Altbau,EG,Hall,'=SUM(A1),2.0000,2026-12-02T10:00:00.000Z");
  });
  it('names quick measurements in the survey column', () => {
    const csv = toCsv(data([{ ...m(1, 'Flur'), surveyId: QUICK }]), labels, 'de-DE');
    expect(csv.split('\r\n')[1]).toBe(';Schnell messen;Flur;;1,0000;2026-12-02T10:00:00.000Z');
  });
  it('writes tab-separated text for pasting', () => {
    expect(toTsv([m(2, 'Hall', 'a\tb')], 'cm', 'en')).toBe('Hall\ta b\t200.0 cm');
  });
});

describe('isSafeId', () => {
  it('takes the ids laserlog makes and nothing that names the prototype', () => {
    expect(isSafeId(newId())).toBe(true);
    expect(isSafeId('quick')).toBe(true);
    for (const bad of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', '', 'a/b', 'a b', 'x'.repeat(65), 42, null])
      expect(isSafeId(bad)).toBe(false);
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

describe('projects and surveys', () => {
  const names = { project: 'Projekt 1', survey: 'Aufmaß 1' };
  it('puts measurements of the first version into a new project and survey', () => {
    const old = sanitize([{ meters: 2, room: 'A' }]);
    const out = ensureStructure({ projects: [], surveys: [], items: old }, names);
    expect(out.projects.map((p) => p.name)).toEqual(['Projekt 1']);
    expect(out.surveys).toHaveLength(1);
    expect(out.surveys[0]).toMatchObject({ projectId: out.projects[0].id, name: 'Aufmaß 1' });
    expect(out.items[0].surveyId).toBe(out.surveys[0].id);
  });
  it('gives every project a survey, drops orphaned surveys and keeps what fits', () => {
    const out = ensureStructure(
      {
        projects: [{ id: 'p1', name: 'A', at: '' }, { id: 'p2', name: 'B', at: '' }],
        surveys: [{ id: 's1', projectId: 'p1', name: 'EG', at: '' }, { id: 'sx', projectId: 'gone', name: 'X', at: '' }],
        items: [m(1), { ...m(2), surveyId: 'sx' }],
      },
      names,
    );
    expect(out.surveys.map((s) => [s.projectId, s.name])).toEqual([['p1', 'EG'], ['p2', 'Aufmaß 1']]);
    expect(out.items.map((i) => i.surveyId)).toEqual(['s1', 's1']);
  });
  it('keeps quick measurements without a project', () => {
    const out = ensureStructure({ projects: [], surveys: [], items: [{ ...m(1), surveyId: QUICK }] }, names);
    expect(out.items[0].surveyId).toBe(QUICK);
  });
  it('moves measurements into a survey and lists surveys by their latest measurement', () => {
    const items = [{ ...m(1), surveyId: QUICK }, { ...m(2), surveyId: QUICK }];
    expect(moveItems(items, ['1'], 's2').map((i) => i.surveyId)).toEqual(['s2', QUICK]);
    const data = {
      projects: [{ id: 'p1', name: 'A', at: '' }],
      surveys: [
        { id: 'a', projectId: 'p1', name: 'A', at: '2026-11-01T00:00:00.000Z' },
        { id: 'b', projectId: 'p1', name: 'B', at: '2026-11-02T00:00:00.000Z' },
        { id: 'c', projectId: 'p1', name: 'C', at: '2026-11-03T00:00:00.000Z' },
      ],
      items: [{ ...m(1), surveyId: 'a' }],
    };
    expect(recentSurveys(data, 2).map((s) => s.id)).toEqual(['a', 'c']);
  });
  it('counts what was measured today', () => {
    const now = new Date(2026, 11, 2, 15);
    const today = { ...m(1), at: new Date(2026, 11, 2, 9).toISOString() };
    const before = { ...m(2), at: new Date(2026, 11, 1, 9).toISOString() };
    expect(measuredToday([today, before], now)).toEqual([today]);
  });
  it('reads back only well-formed projects and surveys', () => {
    expect(sanitizeProjects([{ id: 'p', name: 'A' }, { name: 'no id' }, null])).toHaveLength(1);
    expect(sanitizeSurveys([{ id: 's', projectId: 'p' }, { id: 't' }, 'x'])).toHaveLength(1);
    expect(sanitizeProjects('nope')).toEqual([]);
  });
  it('finds the next free default name', () => {
    expect(nextName('Aufmaß {n}', [])).toBe('Aufmaß 1');
    expect(nextName('Aufmaß {n}', ['Aufmaß 1', 'Aufmaß 2'])).toBe('Aufmaß 3');
  });
});

describe('rough size and notes (#45)', () => {
  it('reads two values as length × width and one as the longest side', () => {
    expect(roughSize(5, 4)).toEqual({ a: 5, b: 4 });
    expect(roughSize(null, 7)).toEqual({ a: 7, b: null });
    expect(roughSize(8, null)).toEqual({ a: 8, b: null });
    expect(roughSize(null, null)).toBeNull();
  });

  it('keeps only sensible sizes', () => {
    expect(sanitizeSize({ a: 4.5, b: 3 })).toEqual({ a: 4.5, b: 3 });
    expect(sanitizeSize({ a: 4.5, b: -1 })).toEqual({ a: 4.5, b: null });
    expect(sanitizeSize({ a: 0 })).toBeNull();
    expect(sanitizeSize({ a: 'x' })).toBeNull();
    expect(sanitizeSize({ a: 5000 })).toBeNull();
    expect(sanitizeSize(null)).toBeNull();
  });

  it('keeps note and size of projects and surveys', () => {
    const at = '2026-12-02T10:00:00.000Z';
    const [p] = sanitizeProjects([{ id: 'p1', name: 'Haus', at, note: 'Altbau' }]);
    expect(p.note).toBe('Altbau');
    const [s] = sanitizeSurveys([{ id: 's1', projectId: 'p1', name: 'Bad', at, note: 'Fliesen', size: { a: 3, b: 2 } }]);
    expect(s.note).toBe('Fliesen');
    expect(s.size).toEqual({ a: 3, b: 2 });
    const [bare] = sanitizeSurveys([{ id: 's2', projectId: 'p1', name: 'Flur', at, size: { a: 'no' } }]);
    expect(bare.size).toBeUndefined();
    expect(bare.note).toBeUndefined();
  });
});
