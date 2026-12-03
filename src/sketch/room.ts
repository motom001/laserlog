// A room sketch and its measures: walls, doors and windows, room height, each
// measure estimated from the drawing until it is measured. The approach follows
// DomusVox's "measure a room as it stands" (#270): tap a length, measure it, the
// plan follows. Pure: no DOM, unit-tested under Node.

import { distance, signedArea, sub, unit, type Axis, type Point, type Recognised } from './geometry';

export const SKETCH_VERSION = 1;

export type OpeningKind = 'door' | 'window';
export type Lintel = 'straight' | 'segmental' | 'round';
/** How a value was worked out when it could not be measured directly. */
export type Via = 'diagonal' | 'indirect';

export interface Opening {
  id: string;
  /** Shown as "Window 2"; counts up per sketch and is never reused. */
  number: number;
  kind: OpeningKind;
  /** Index of the wall it sits in. */
  wall: number;
  /** Clear distance from the wall's start corner to the opening, metres. */
  at: number;
  /** Clear width (reveal), metres. */
  width: number;
  gapMeasured: boolean;
  widthMeasured: boolean;
  lintel: Lintel;
  /** Measured in detail (window or door opened for it). */
  detailed: boolean;
  /** Detail measures taken so far (see DETAILS), metres. */
  details: Record<string, number>;
  /**
   * Values known from elsewhere (a plan from DomusVox), by detail id: the estimate
   * until they are measured. Never shown as measured.
   */
  known?: Record<string, number>;
  /** A door: the same door in another survey's sketch, or outside. */
  leadsTo?: { survey: string; opening: string } | 'outside';
}

export interface Sketch {
  version: typeof SKETCH_VERSION;
  /** Inner corners, clockwise on the plan; wall i runs from corner i to corner i + 1. */
  corners: Point[];
  /** Measured clear length per wall (surface to surface), or null. */
  walls: (number | null)[];
  /** Walls worked out another way, by wall index. */
  derived: Record<string, { via: Via; value: number }>;
  /** Measured distance from the last opening to the end corner, by wall index. */
  rests: Record<string, number>;
  openings: Opening[];
  height: { value: number; measured: boolean; via?: Via; reference?: number };
  /** A diagonal measured to check the corner at the end of this wall. */
  diagonal?: { wall: number; value: number };
  /** Keys put off with "estimate for now"; guidance comes back to them at the end. */
  later: string[];
  /** Next opening number. */
  counter: number;
  /**
   * Names of the walls once a shaft split one, by wall index: "2a", "2b" for the
   * pieces of wall 2, "s1w" / "s1d" / "s1d2" for width and depth of shaft 1.
   * Without it, wall i is simply i + 1.
   */
  labels?: string[];
  /** Shafts set so far (their numbers count up). */
  shafts?: number;
  /**
   * Thickness per wall, metres, when known from elsewhere (a plan from DomusVox); only
   * used while it has one value per wall. Without it every wall is WALL_THICKNESS.
   */
  thicknesses?: number[];
}

/** The thickness of wall i: known from elsewhere, else `fallback`. */
export function thicknessOf(s: Sketch, i: number, fallback = WALL_THICKNESS): number {
  const n = s.corners.length;
  return s.thicknesses?.length === n ? (s.thicknesses[((i % n) + n) % n] ?? fallback) : fallback;
}

export type State = 'measured' | 'tolerance' | 'conflict' | 'estimated' | 'calculated';

export interface Tolerance {
  /** Deviation that still counts as measuring inaccuracy, metres. */
  base: number;
  /** Added per metre of length, metres. */
  perMetre: number;
}
export const DEFAULT_TOLERANCE: Tolerance = { base: 0.01, perMetre: 0.001 };
/** Below this a deviation is no deviation (the laser's own accuracy). */
export const EXACT = 0.002;

export const allowed = (t: Tolerance, length: number): number => t.base + t.perMetre * Math.abs(length);
export function judge(t: Tolerance, deviation: number, length: number): 'measured' | 'tolerance' | 'conflict' {
  const d = Math.abs(deviation);
  return d <= EXACT ? 'measured' : d <= allowed(t, length) + 1e-9 ? 'tolerance' : 'conflict';
}

export const WALL_THICKNESS = 0.12;
export const DEFAULT_HEIGHT = 2.5;
/** A door of 88.5 cm clear; a window of 80 cm, a common small window (first hands-on test: 1.135 m was too wide to start from). */
export const DEFAULT_WIDTH: Record<OpeningKind, number> = { door: 0.885, window: 0.8 };

/* ---------- keys ---------- */

export type MeasureKind = 'wall' | 'gap' | 'width' | 'rest' | 'height' | 'detail';
export const key = {
  wall: (i: number) => `wall:${i}`,
  gap: (id: string) => `gap:${id}`,
  width: (id: string) => `width:${id}`,
  rest: (i: number) => `rest:${i}`,
  height: 'height',
  detail: (id: string, d: string) => `detail:${id}:${d}`,
};
export function parseKey(k: string): { kind: MeasureKind; index?: number; id?: string; detail?: string } | undefined {
  const [kind, a, b] = k.split(':');
  if (kind === 'height') return { kind };
  if ((kind === 'wall' || kind === 'rest') && a !== undefined && /^\d+$/.test(a)) return { kind, index: Number(a) };
  if ((kind === 'gap' || kind === 'width') && a) return { kind, id: a };
  if (kind === 'detail' && a && b) return { kind, id: a, detail: b };
  return undefined;
}

/* ---------- shape ---------- */

export const corner = (s: Sketch, i: number): Point => s.corners[((i % s.corners.length) + s.corners.length) % s.corners.length]!;
export const wallLength = (s: Sketch, i: number): number => distance(corner(s, i), corner(s, i + 1));
export const direction = (s: Sketch, i: number): Point => unit(sub(corner(s, i + 1), corner(s, i)));
/** Out of the room (corners run clockwise with y down, so out is left of the direction). */
export function outward(s: Sketch, i: number): Point {
  const d = direction(s, i);
  return { x: d.y, y: -d.x };
}
export function axisOf(s: Sketch, i: number): Axis | undefined {
  const d = direction(s, i);
  return Math.abs(d.y) < 1e-6 ? 'h' : Math.abs(d.x) < 1e-6 ? 'v' : undefined;
}
export const openingsOn = (s: Sketch, wall: number): Opening[] =>
  s.openings.filter((o) => o.wall === wall).sort((a, b) => a.at - b.at);
/** The wall's name token (see Sketch.labels): "3", "2a", "s1w". */
export const wallLabel = (s: Sketch, i: number): string => {
  const n = s.corners.length;
  const k = ((i % n) + n) % n;
  return s.labels?.[k] ?? String(k + 1);
};
/** A shaft wall's token read back: its shaft number and which side it is. */
export function shaftPart(label: string): { shaft: number; part: 'width' | 'depth' | 'depth2' } | undefined {
  const m = /^s(\d+)(w|d|d2)$/.exec(label);
  return m ? { shaft: Number(m[1]), part: m[2] === 'w' ? 'width' : m[2] === 'd' ? 'depth' : 'depth2' } : undefined;
}
export const area = (s: Sketch): number => Math.abs(signedArea(s.corners));
export const perimeter = (s: Sketch): number => s.corners.reduce((sum, _, i) => sum + wallLength(s, i), 0);

export function newSketch(r: Recognised, height = DEFAULT_HEIGHT): Sketch {
  return {
    version: SKETCH_VERSION,
    corners: r.corners.map((p) => ({ ...p })),
    walls: r.corners.map(() => null),
    derived: {},
    rests: {},
    openings: [],
    height: { value: height, measured: false },
    later: [],
    counter: 1,
  };
}
