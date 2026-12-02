// Pure data helpers: measurements, formatting, calculations and export.
// No DOM access here, so everything is unit-tested under Node.

import { sanitizeLink, type DomusVoxLink } from '../sketch/domusvox';

export interface Measurement {
  id: string;
  /** Distance in metres as reported by the device or typed in. */
  meters: number;
  /** Room or area the measurement belongs to (free text, may be empty). */
  room: string;
  /** Free note, e.g. "width" or "window left". */
  note: string;
  /** Capture time, ISO 8601. */
  at: string;
  /** 'laser' for device readings, 'manual' for typed values. */
  source: 'laser' | 'manual';
  /** The survey it belongs to (see Survey). */
  surveyId: string;
}

/** A project, e.g. one per customer or per flat (left column of Measure). */
export interface Project {
  id: string;
  name: string;
  /** Creation time, ISO 8601. */
  at: string;
  /** Free description, set under "Edit project" (not asked when creating). */
  note?: string;
  /** A floor that came from DomusVox (src/sketch/domusvox.ts), to send it back. */
  domusvox?: DomusVoxLink;
}

/** A room's rough size in metres, asked when it is created: length × width, or only the longest side. */
export interface RoughSize {
  a: number;
  b: number | null;
}

/** A survey of a project, e.g. one per room or floor (middle column of Measure). */
export interface Survey {
  id: string;
  projectId: string;
  name: string;
  /** Creation time, ISO 8601. */
  at: string;
  /** Free description, set under "Edit room". */
  note?: string;
  /** Rough size, so the first drawing has the right proportions (see sketch scaleTo). */
  size?: RoughSize;
  /** The room's id in DomusVox, when the floor came from there. */
  domusvoxRoom?: string;
}

/**
 * Quick measure: measurements without a project, like Ablago's "New post". They
 * carry this survey id until they are assigned to a survey (see moveItems).
 */
export const QUICK = 'quick';

export interface Structure {
  projects: Project[];
  surveys: Survey[];
  items: Measurement[];
}

/**
 * Make sure there is at least one project with one survey, that every survey
 * belongs to a project and every measurement to a survey. Measurements from the
 * first version (before projects) and anything orphaned land in the first
 * survey; quick measurements (QUICK) stay where they are. `names` gives the names for a project or survey created here.
 */
export function ensureStructure(data: Structure, names: { project: string; survey: string }, now = new Date()): Structure {
  const at = now.toISOString();
  const projects = data.projects.slice();
  if (!projects.length) projects.push({ id: newId(), name: names.project, at });
  const projectIds = new Set(projects.map((p) => p.id));
  const surveys = data.surveys.filter((s) => projectIds.has(s.projectId));
  for (const p of projects) {
    if (!surveys.some((s) => s.projectId === p.id)) surveys.push({ id: newId(), projectId: p.id, name: names.survey, at });
  }
  const surveyIds = new Set(surveys.map((s) => s.id));
  const first = surveys.find((s) => s.projectId === projects[0].id)!.id;
  const items = data.items.map((m) => (surveyIds.has(m.surveyId) || m.surveyId === QUICK ? m : { ...m, surveyId: first }));
  return { projects, surveys, items };
}

/** Validate projects read back from storage; drops anything malformed. */
export function sanitizeProjects(raw: unknown): Project[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r): Project[] => {
    const o = (r ?? {}) as Record<string, unknown>;
    if (typeof o.id !== 'string' || !o.id) return [];
    const link = o.domusvox === undefined ? undefined : sanitizeLink(o.domusvox);
    const p: Project = { id: o.id, name: typeof o.name === 'string' ? o.name : '', at: typeof o.at === 'string' ? o.at : new Date().toISOString(), ...(link ? { domusvox: link } : {}) };
    if (typeof o.note === 'string' && o.note) p.note = o.note;
    return [p];
  });
}

/** Validate surveys read back from storage; drops anything malformed. */
export function sanitizeSurveys(raw: unknown): Survey[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r): Survey[] => {
    const o = (r ?? {}) as Record<string, unknown>;
    if (typeof o.id !== 'string' || !o.id || typeof o.projectId !== 'string') return [];
    const s: Survey = {
      id: o.id,
      projectId: o.projectId,
      name: typeof o.name === 'string' ? o.name : '',
      at: typeof o.at === 'string' ? o.at : new Date().toISOString(),
      ...(typeof o.domusvoxRoom === 'string' && o.domusvoxRoom.length <= 100 ? { domusvoxRoom: o.domusvoxRoom } : {}),
    };
    if (typeof o.note === 'string' && o.note) s.note = o.note;
    const size = sanitizeSize(o.size);
    if (size) s.size = size;
    return [s];
  });
}

const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1000;
/** A rough size read back from storage, or null. */
export function sanitizeSize(raw: unknown): RoughSize | null {
  const o = (raw ?? {}) as Record<string, unknown>;
  if (!positive(o.a)) return null;
  return { a: o.a, b: positive(o.b) ? o.b : null };
}

/** A rough size from what was typed: two values are length × width, one is the longest side. */
export function roughSize(a: number | null, b: number | null): RoughSize | null {
  if (a && b) return { a, b };
  if (a || b) return { a: (a || b)!, b: null };
  return null;
}

/** The next free default name: "Survey 1", "Survey 2" … from a pattern with {n}. */
export function nextName(pattern: string, taken: string[]): string {
  for (let n = 1; ; n++) {
    const name = pattern.replace('{n}', String(n));
    if (!taken.includes(name)) return name;
  }
}

export type Unit = 'm' | 'cm' | 'mm';

export const UNITS: Unit[] = ['m', 'cm', 'mm'];

const DIGITS: Record<Unit, number> = { m: 3, cm: 1, mm: 0 };
const FACTOR: Record<Unit, number> = { m: 1, cm: 100, mm: 1000 };

/** Format a length in metres for display in the chosen unit and locale. */
export function formatLength(meters: number, unit: Unit, locale: string): string {
  const n = new Intl.NumberFormat(locale, {
    minimumFractionDigits: DIGITS[unit],
    maximumFractionDigits: DIGITS[unit],
  }).format(meters * FACTOR[unit]);
  return `${n} ${unit}`;
}

/** Format an area (m²) or volume (m³) with two decimals. */
export function formatPower(value: number, power: 2 | 3, locale: string): string {
  const n = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  return `${n} m${power === 2 ? '²' : '³'}`;
}

/**
 * Parse a length typed by a person. Accepts comma or dot as decimal separator
 * and an optional unit suffix (m, cm, mm); a bare number uses `fallback`.
 * Returns metres, or null when the text is not a positive length.
 */
export function parseLength(text: string, fallback: Unit): number | null {
  const match = /^\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?\s*$/i.exec(text);
  if (!match) return null;
  const value = Number(match[1].replace(',', '.'));
  const unit = (match[2]?.toLowerCase() as Unit | undefined) ?? fallback;
  const meters = value / FACTOR[unit];
  return meters > 0 && Number.isFinite(meters) ? meters : null;
}

export interface Calculation {
  count: number;
  sum: number;
  /** Product of two lengths (m²), only for exactly two selected values. */
  area: number | null;
  /** Perimeter of a rectangle from two lengths, only for exactly two values. */
  perimeter: number | null;
  /** Product of three lengths (m³), only for exactly three selected values. */
  volume: number | null;
}

/** Sum, area, perimeter and volume for the selected lengths (in metres). */
export function calculate(values: number[]): Calculation {
  const sum = values.reduce((a, b) => a + b, 0);
  const [a, b, c] = values;
  return {
    count: values.length,
    sum,
    area: values.length === 2 ? a * b : null,
    perimeter: values.length === 2 ? 2 * (a + b) : null,
    volume: values.length === 3 ? a * b * c : null,
  };
}

/** Rooms in first-use order, without blanks or duplicates. */
export function roomsOf(items: Measurement[]): string[] {
  return [...new Set(items.map((m) => m.room.trim()).filter(Boolean))];
}

/** Group measurements by room, keeping the order rooms were first used. */
export function groupByRoom(items: Measurement[]): { room: string; items: Measurement[] }[] {
  const groups = new Map<string, Measurement[]>();
  for (const m of items) {
    const key = m.room.trim();
    const list = groups.get(key) ?? [];
    list.push(m);
    groups.set(key, list);
  }
  return [...groups].map(([room, list]) => ({ room, items: list }));
}

function csvCell(value: string): string {
  // Quote when needed; prefix formula-looking text so spreadsheets do not run it.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",;\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export interface ExportLabels {
  project: string;
  /** Name for quick measurements in the survey column. */
  quick: string;
  survey: string;
  room: string;
  note: string;
  meters: string;
  time: string;
}

/**
 * CSV for spreadsheets. Uses ";" and a decimal comma when the locale writes
 * numbers with a comma (e.g. German Excel), otherwise "," and a dot.
 */
export function toCsv(data: Structure, labels: ExportLabels, locale: string): string {
  const comma = new Intl.NumberFormat(locale).format(1.5).includes(',');
  const sep = comma ? ';' : ',';
  const num = (m: number) => (comma ? m.toFixed(4).replace('.', ',') : m.toFixed(4));
  const survey = new Map(data.surveys.map((s) => [s.id, s]));
  const project = new Map(data.projects.map((p) => [p.id, p]));
  const rows = [[labels.project, labels.survey, labels.room, labels.note, labels.meters, labels.time].map(csvCell).join(sep)];
  for (const m of data.items) {
    const s = survey.get(m.surveyId);
    const p = s && project.get(s.projectId);
    const surveyName = m.surveyId === QUICK ? labels.quick : (s?.name ?? '');
    rows.push([csvCell(p?.name ?? ''), csvCell(surveyName), csvCell(m.room), csvCell(m.note), num(m.meters), m.at].join(sep));
  }
  return '﻿' + rows.join('\r\n') + '\r\n';
}

/** Tab-separated text, pastes straight into spreadsheet cells. */
export function toTsv(items: Measurement[], unit: Unit, locale: string): string {
  return items
    .map((m) => [m.room, m.note, formatLength(m.meters, unit, locale)].map((v) => v.replace(/[\t\n]/g, ' ')).join('\t'))
    .join('\n');
}

/** Move measurements to another survey, e.g. quick measurements into a survey. */
export function moveItems(items: Measurement[], ids: string[], surveyId: string): Measurement[] {
  const move = new Set(ids);
  return items.map((m) => (move.has(m.id) ? { ...m, surveyId } : m));
}

/** Surveys by their latest measurement, newest first; surveys without one count from their creation. */
export function recentSurveys(data: Structure, limit = 6): Survey[] {
  const last = new Map<string, string>();
  for (const m of data.items) if ((last.get(m.surveyId) ?? '') < m.at) last.set(m.surveyId, m.at);
  return data.surveys
    .map((s) => ({ s, at: last.get(s.id) ?? s.at }))
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    .slice(0, limit)
    .map((x) => x.s);
}

/** Measurements taken on the same local day as `now`. */
export function measuredToday(items: Measurement[], now = new Date()): Measurement[] {
  const day = now.toDateString();
  return items.filter((m) => new Date(m.at).toDateString() === day);
}

/**
 * Whether a string may serve as a key of a plain object such as the sketches by survey id.
 * Ids come from newId(), but stored or imported data and the address could carry any text:
 * a name of Object.prototype (__proto__, constructor, toString, …) would reach the prototype.
 */
export function isSafeId(id: unknown): id is string {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id) && !(id in Object.prototype);
}

let counter = 0;
export function newId(): string {
  counter = (counter + 1) % 1e6;
  return Date.now().toString(36) + '-' + counter.toString(36) + '-' + Math.random().toString(36).slice(2, 6);
}

/** Validate data read back from storage; drops anything malformed. */
export function sanitize(raw: unknown): Measurement[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r): Measurement[] => {
    if (!r || typeof r !== 'object') return [];
    const o = r as Record<string, unknown>;
    if (typeof o.meters !== 'number' || !(o.meters > 0) || !Number.isFinite(o.meters)) return [];
    return [{
      id: typeof o.id === 'string' ? o.id : newId(),
      meters: o.meters,
      room: typeof o.room === 'string' ? o.room : '',
      note: typeof o.note === 'string' ? o.note : '',
      at: typeof o.at === 'string' ? o.at : new Date().toISOString(),
      source: o.source === 'manual' ? 'manual' : 'laser',
      surveyId: typeof o.surveyId === 'string' ? o.surveyId : '',
    }];
  });
}
