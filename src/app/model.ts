// Pure data helpers: measurements, formatting, calculations and export.
// No DOM access here, so everything is unit-tested under Node.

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
  room: string;
  note: string;
  meters: string;
  time: string;
}

/**
 * CSV for spreadsheets. Uses ";" and a decimal comma when the locale writes
 * numbers with a comma (e.g. German Excel), otherwise "," and a dot.
 */
export function toCsv(items: Measurement[], labels: ExportLabels, locale: string): string {
  const comma = new Intl.NumberFormat(locale).format(1.5).includes(',');
  const sep = comma ? ';' : ',';
  const num = (m: number) => (comma ? m.toFixed(4).replace('.', ',') : m.toFixed(4));
  const rows = [[labels.room, labels.note, labels.meters, labels.time].map(csvCell).join(sep)];
  for (const m of items) rows.push([csvCell(m.room), csvCell(m.note), num(m.meters), m.at].join(sep));
  return '﻿' + rows.join('\r\n') + '\r\n';
}

/** Tab-separated text, pastes straight into spreadsheet cells. */
export function toTsv(items: Measurement[], unit: Unit, locale: string): string {
  return items
    .map((m) => [m.room, m.note, formatLength(m.meters, unit, locale)].map((v) => v.replace(/[\t\n]/g, ' ')).join('\t'))
    .join('\n');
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
    }];
  });
}
