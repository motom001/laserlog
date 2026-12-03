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

const clone = (s: Sketch): Sketch => structuredClone(s);

/* ---------- details of windows and doors ---------- */

export type DetailGroup = 'width' | 'height' | 'depth';
export interface DetailDef {
  id: string;
  group: DetailGroup;
  /** A typical value, from the opening as drawn. */
  estimate: (o: Opening) => number;
}
export const DETAILS: Record<OpeningKind, DetailDef[]> = {
  window: [
    { id: 'revealWidth', group: 'width', estimate: (o) => o.width },
    { id: 'frameWidth', group: 'width', estimate: (o) => o.width - 0.03 },
    { id: 'glassWidth', group: 'width', estimate: (o) => o.width - 0.23 },
    { id: 'revealHeight', group: 'height', estimate: (o) => o.known?.revealHeight ?? 1.26 },
    { id: 'frameHeight', group: 'height', estimate: () => 1.23 },
    { id: 'glassHeight', group: 'height', estimate: () => 1.03 },
    { id: 'sill', group: 'height', estimate: (o) => o.known?.sill ?? 0.9 },
    { id: 'rise', group: 'height', estimate: (o) => (o.lintel === 'round' ? o.width / 2 : 0.15) },
    { id: 'revealDepth', group: 'depth', estimate: () => 0.24 },
    { id: 'ledgeDepth', group: 'depth', estimate: () => 0.2 },
    { id: 'ledgeLength', group: 'depth', estimate: (o) => o.width + 0.05 },
  ],
  door: [
    { id: 'revealWidth', group: 'width', estimate: (o) => o.width },
    { id: 'frameWidth', group: 'width', estimate: (o) => o.width + 0.1 },
    { id: 'clearWidth', group: 'width', estimate: (o) => o.width - 0.06 },
    { id: 'revealHeight', group: 'height', estimate: (o) => o.known?.revealHeight ?? 2.01 },
    { id: 'frameHeight', group: 'height', estimate: () => 2.06 },
    { id: 'clearHeight', group: 'height', estimate: () => 1.97 },
    { id: 'wallThickness', group: 'depth', estimate: (o) => o.known?.wallThickness ?? WALL_THICKNESS },
  ],
};
/** Inner to outer: each must be smaller than the next. */
const NESTED: Record<OpeningKind, string[][]> = {
  window: [
    ['glassWidth', 'frameWidth', 'revealWidth'],
    ['glassHeight', 'frameHeight', 'revealHeight'],
  ],
  door: [
    ['clearWidth', 'revealWidth', 'frameWidth'],
    ['clearHeight', 'revealHeight', 'frameHeight'],
  ],
};

/* ---------- reading the sketch ---------- */

export interface Measure {
  key: string;
  kind: MeasureKind;
  value: number;
  state: State;
  wall?: number;
  opening?: Opening;
  detail?: DetailDef;
  /** Where along its wall it lies, metres from the start corner (wall, gap, width, rest). */
  from?: number;
  to?: number;
  via?: Via;
}

export type ProblemCode = 'wall' | 'diagonal' | 'height' | 'rest' | 'overfull' | 'nested';
export interface Problem {
  severity: 'tolerance' | 'conflict';
  code: ProblemCode;
  key?: string;
  wall?: number;
  opening?: Opening;
  measured?: number;
  expected?: number;
  deviation?: number;
  allowed?: number;
  /** For 'nested': the inner and outer detail. */
  inner?: string;
  outer?: string;
}

export interface Review {
  measures: Measure[];
  problems: Problem[];
  /** True when every wall is measured or calculated. */
  sure: boolean;
}

export function detailMeasures(o: Opening, problems: Problem[] = []): Measure[] {
  const out: Measure[] = [];
  for (const def of DETAILS[o.kind]) {
    if (def.id === 'rise' && o.lintel === 'straight') continue;
    let value: number;
    let state: State;
    if (def.id === 'revealWidth') {
      value = o.width;
      state = o.widthMeasured ? 'measured' : 'estimated';
    } else if (def.id === 'rise' && o.lintel === 'round') {
      value = o.width / 2;
      state = 'calculated';
    } else if (o.details[def.id] !== undefined) {
      value = o.details[def.id]!;
      state = 'measured';
    } else {
      value = def.estimate(o);
      state = 'estimated';
    }
    out.push({ key: key.detail(o.id, def.id), kind: 'detail', value, state, opening: o, detail: def });
  }
  const by = new Map(out.map((m) => [m.detail!.id, m]));
  for (const chain of NESTED[o.kind]) {
    for (let n = 1; n < chain.length; n++) {
      const a = by.get(chain[n - 1]!)!;
      const b = by.get(chain[n]!)!;
      if (a.state === 'measured' && b.state === 'measured' && a.value >= b.value) {
        a.state = 'conflict';
        problems.push({ severity: 'conflict', code: 'nested', key: a.key, opening: o, inner: a.detail!.id, outer: b.detail!.id, measured: a.value, expected: b.value });
      }
    }
  }
  return out;
}

/** Every measure of the sketch with its state, and what does not fit. */
export function review(s: Sketch, t: Tolerance = DEFAULT_TOLERANCE): Review {
  const n = s.corners.length;
  const problems: Problem[] = [];
  const walls = s.corners.map((_, i) => {
    const length = wallLength(s, i);
    const m = s.walls[i];
    const d = s.derived[i];
    let state: State = m != null ? judge(t, m - length, length) : 'estimated';
    if (m == null && d) state = judge(t, d.value - length, length) === 'conflict' ? 'conflict' : 'calculated';
    return { i, length, state, via: m == null ? d?.via : undefined };
  });
  // In a group of walls along one axis, the last one not measured follows from the others.
  (['h', 'v'] as const).forEach((ax) => {
    const group = walls.filter((w) => axisOf(s, w.i) === ax);
    const open = group.filter((w) => s.walls[w.i] == null && !s.derived[w.i]);
    if (group.length > 1 && open.length === 1) open[0]!.state = 'calculated';
  });

  const chains = s.corners.map((_, i): Measure[] => {
    const list = openingsOn(s, i);
    if (!list.length) return [];
    const segs: Measure[] = [];
    let pos = 0;
    for (const o of list) {
      segs.push({ key: key.gap(o.id), kind: 'gap', wall: i, opening: o, value: o.at - pos, state: o.gapMeasured ? 'measured' : 'estimated', from: pos, to: o.at });
      segs.push({ key: key.width(o.id), kind: 'width', wall: i, opening: o, value: o.width, state: o.widthMeasured ? 'measured' : 'estimated', from: o.at, to: o.at + o.width });
      pos = o.at + o.width;
    }
    const w = walls[i]!;
    const rest = w.length - pos;
    const restMeasured = s.rests[i];
    const segsMeasured = segs.every((m) => m.state === 'measured');
    if (restMeasured !== undefined && s.walls[i] == null && segsMeasured && w.state === 'estimated') w.state = 'calculated';
    const sure = w.state !== 'estimated' && segsMeasured;
    let state: State = restMeasured !== undefined ? judge(t, restMeasured - rest, w.length) : sure ? 'calculated' : 'estimated';
    if (rest < -0.005) {
      state = 'conflict';
      problems.push({ severity: 'conflict', code: 'overfull', key: key.rest(i), wall: i });
    } else if (restMeasured !== undefined && state !== 'measured') {
      problems.push({ severity: state === 'tolerance' ? 'tolerance' : 'conflict', code: 'rest', key: key.rest(i), wall: i, measured: restMeasured, expected: rest, deviation: restMeasured - rest, allowed: allowed(t, w.length) });
    }
    segs.push({ key: key.rest(i), kind: 'rest', wall: i, value: rest, state, from: pos, to: w.length });
    return segs;
  });

  walls.forEach((w) => {
    if (w.state !== 'tolerance' && w.state !== 'conflict') return;
    const m = s.walls[w.i] ?? s.derived[w.i]?.value ?? w.length;
    problems.push({ severity: w.state, code: 'wall', key: key.wall(w.i), wall: w.i, measured: m, expected: w.length, deviation: m - w.length, allowed: allowed(t, w.length) });
  });
  if (s.diagonal && s.diagonal.wall < n) {
    const i = s.diagonal.wall;
    const expected = Math.hypot(wallLength(s, i), wallLength(s, i + 1));
    const st = judge(t, s.diagonal.value - expected, expected);
    if (st !== 'measured') problems.push({ severity: st, code: 'diagonal', wall: i, measured: s.diagonal.value, expected, deviation: s.diagonal.value - expected, allowed: allowed(t, expected) });
  }
  let heightState: State = s.height.via ? 'calculated' : s.height.measured ? 'measured' : 'estimated';
  if (s.height.measured && s.height.reference !== undefined) {
    const st = judge(t, s.height.value - s.height.reference, s.height.value);
    heightState = st;
    if (st !== 'measured') problems.push({ severity: st, code: 'height', key: key.height, measured: s.height.value, expected: s.height.reference, deviation: s.height.value - s.height.reference, allowed: allowed(t, s.height.value) });
  }

  const measures: Measure[] = [];
  walls.forEach((w) => {
    measures.push({ key: key.wall(w.i), kind: 'wall', wall: w.i, value: w.length, state: w.state, from: 0, to: w.length, via: w.via });
    measures.push(...chains[w.i]!);
  });
  measures.push({ key: key.height, kind: 'height', value: s.height.value, state: heightState, via: s.height.via });
  for (const o of s.openings) if (o.detailed) measures.push(...detailMeasures(o, problems));
  problems.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'conflict' ? -1 : 1));
  return { measures, problems, sure: walls.every((w) => w.state !== 'estimated') };
}

/* ---------- changing the sketch ---------- */

/** Moves the two corners after wall i (or before it) so wall i gets `delta` longer. */
function stretch(s: Sketch, i: number, delta: number, forward: boolean): void {
  const n = s.corners.length;
  const d = direction(s, i);
  const v = { x: d.x * delta, y: d.y * delta };
  const idx = forward ? [i + 1, i + 2] : [i, i - 1];
  const sign = forward ? 1 : -1;
  for (const k of idx) {
    const p = s.corners[((k % n) + n) % n]!;
    p.x += sign * v.x;
    p.y += sign * v.y;
  }
}

/** Gives wall i the length v, keeping measured walls where it can. */
function setWallLength(s: Sketch, i: number, v: number): void {
  const n = s.corners.length;
  const delta = v - wallLength(s, i);
  if (Math.abs(delta) < 1e-9) return;
  if (n < 4) {
    const d = direction(s, i);
    const p = s.corners[(i + 1) % n]!;
    p.x += d.x * delta;
    p.y += d.y * delta;
    return;
  }
  const known = (k: number) => s.walls[((k % n) + n) % n] != null || s.derived[((k % n) + n) % n] !== undefined;
  stretch(s, i, delta, !(known(i + 2) && !known(i - 2)));
}

function shiftAfter(s: Sketch, o: Opening, delta: number): void {
  for (const q of openingsOn(s, o.wall)) if (q.at > o.at) q.at += delta;
}

/**
 * Records a measured value. A value that was calculated is a check: it keeps
 * the sketch as it is and only shows how far it deviates.
 */
export function record(s0: Sketch, k: string, value: number, t: Tolerance = DEFAULT_TOLERANCE): Sketch {
  const p = parseKey(k);
  if (!p || !(value > 0) || !Number.isFinite(value)) return s0;
  if ((p.kind === 'wall' || p.kind === 'rest') && p.index! >= s0.corners.length) return s0;
  // Whether it follows from the others: judged without its own earlier value, so measuring a check again stays a check.
  const without = clone(s0);
  if (p.kind === 'wall') without.walls[p.index!] = null;
  if (p.kind === 'rest') delete without.rests[p.index!];
  const was = review(without, t).measures.find((m) => m.key === k)?.state;
  const s = clone(s0);
  s.later = s.later.filter((x) => x !== k);
  if (p.kind === 'wall') {
    const i = p.index!;
    if (was !== 'calculated') setWallLength(s, i, value);
    s.walls[i] = value;
    delete s.derived[i];
  } else if (p.kind === 'height') {
    s.height = s.height.via ? { value, measured: true, reference: s.height.value } : { value, measured: true };
  } else if (p.kind === 'rest') {
    const i = p.index!;
    if (was !== 'calculated' && s.walls[i] == null) {
      const list = openingsOn(s, i);
      const last = list[list.length - 1];
      setWallLength(s, i, (last ? last.at + last.width : 0) + value);
    }
    s.rests[i] = value;
  } else if (p.kind === 'gap' || p.kind === 'width') {
    const o = s.openings.find((q) => q.id === p.id);
    if (!o) return s0;
    const list = openingsOn(s, o.wall);
    const k2 = list.indexOf(o);
    const prevEnd = k2 > 0 ? list[k2 - 1]!.at + list[k2 - 1]!.width : 0;
    if (p.kind === 'gap') {
      const delta = value - (o.at - prevEnd);
      shiftAfter(s, o, delta);
      o.at += delta;
      o.gapMeasured = true;
    } else {
      shiftAfter(s, o, value - o.width);
      o.width = value;
      o.widthMeasured = true;
    }
  } else if (p.kind === 'detail') {
    const o = s.openings.find((q) => q.id === p.id);
    if (!o || !DETAILS[o.kind].some((d) => d.id === p.detail)) return s0;
    if (p.detail === 'revealWidth') return record(s0, key.width(o.id), value, t);
    o.details[p.detail!] = value;
  }
  return s;
}

/** Records a wall or the room height worked out another way; it shows as calculated. */
export function derive(s0: Sketch, k: string, value: number, via: Via): Sketch {
  const p = parseKey(k);
  if (!p || !(value > 0)) return s0;
  const s = clone(s0);
  s.later = s.later.filter((x) => x !== k);
  if (p.kind === 'height') s.height = { value, measured: false, via };
  else if (p.kind === 'wall' && p.index! < s.corners.length) {
    setWallLength(s, p.index!, value);
    s.walls[p.index!] = null;
    s.derived[p.index!] = { via, value };
  } else return s0;
  return s;
}

/** The third side from a slanted and a perpendicular measurement (Pythagoras). */
export function indirect(slanted: number, perpendicular: number): number | undefined {
  return slanted > perpendicular && perpendicular > 0 ? Math.sqrt(slanted ** 2 - perpendicular ** 2) : undefined;
}

export type DiagonalOutcome = 'derived' | 'checked' | 'needNeighbour' | 'tooShort';
/**
 * A diagonal from the start of wall i to the end of the next wall. With the next
 * wall known it gives wall i; with both known it checks the corner between them.
 */
export function recordDiagonal(s: Sketch, i: number, value: number, t: Tolerance = DEFAULT_TOLERANCE): { sketch: Sketch; outcome: DiagonalOutcome } {
  const n = s.corners.length;
  const j = (i + 1) % n;
  const r = review(s, t);
  const known = (w: number) => ['measured', 'tolerance', 'calculated'].includes(r.measures.find((m) => m.key === key.wall(w))!.state);
  if (!known(j)) return { sketch: s, outcome: 'needNeighbour' };
  if (known(i)) {
    const c = clone(s);
    c.diagonal = { wall: i, value };
    return { sketch: c, outcome: 'checked' };
  }
  const v = indirect(value, wallLength(s, j));
  if (v === undefined) return { sketch: s, outcome: 'tooShort' };
  return { sketch: derive(s, key.wall(i), v, 'diagonal'), outcome: 'derived' };
}

/** Puts a measure off: it stays estimated and guidance comes back to it at the end. */
export function later(s: Sketch, k: string): Sketch {
  if (s.later.includes(k)) return s;
  return { ...clone(s), later: [...s.later, k] };
}

export function placeOpening(s0: Sketch, kind: OpeningKind, wall: number, centre: number): { sketch: Sketch; id: string } | undefined {
  if (wall < 0 || wall >= s0.corners.length) return undefined;
  const width = DEFAULT_WIDTH[kind];
  const length = wallLength(s0, wall);
  if (length < width + 0.2) return undefined;
  const at = Math.round(Math.max(0.1, Math.min(length - width - 0.1, centre - width / 2)) * 100) / 100;
  if (openingsOn(s0, wall).some((o) => at < o.at + o.width && o.at < at + width)) return undefined;
  const s = clone(s0);
  const id = `o${s.counter}`;
  s.openings.push({ id, number: s.counter, kind, wall, at, width, gapMeasured: false, widthMeasured: false, lintel: 'straight', detailed: false, details: {} });
  s.counter += 1;
  return { sketch: s, id };
}

/** True while nothing of the sketch is measured or worked out: it is still only a drawing. */
export function untouched(s: Sketch): boolean {
  return (
    s.walls.every((w) => w === null) &&
    !Object.keys(s.derived).length &&
    !Object.keys(s.rests).length &&
    !s.height.measured &&
    !s.diagonal &&
    s.openings.every((o) => !o.gapMeasured && !o.widthMeasured && !o.detailed && !Object.keys(o.details).length)
  );
}

/** The drawing larger by f around its middle; openings keep their place along the walls, their widths stay. */
export function scaleDrawing(s0: Sketch, f: number): Sketch {
  const s = clone(s0);
  const n = s.corners.length;
  const c = s.corners.reduce((m, p) => ({ x: m.x + p.x / n, y: m.y + p.y / n }), { x: 0, y: 0 });
  s.corners = s.corners.map((p) => ({ x: c.x + (p.x - c.x) * f, y: c.y + (p.y - c.y) * f }));
  for (const o of s.openings) o.at = Math.round(o.at * f * 100) / 100;
  return s;
}

/** The free stretch of a wall nearest to centre that takes width with 10 cm on each side, as a centre. */
function freeCentre(s: Sketch, wall: number, width: number, centre: number): number | undefined {
  const length = wallLength(s, wall);
  let from = 0;
  let best: number | undefined;
  for (const o of [...openingsOn(s, wall), undefined]) {
    const to = o ? o.at : length;
    const lo = from + 0.1 + width / 2;
    const hi = to - 0.1 - width / 2;
    if (hi >= lo) {
      const c = Math.max(lo, Math.min(hi, centre));
      if (best === undefined || Math.abs(c - centre) < Math.abs(best - centre)) best = c;
    }
    if (o) from = o.at + o.width;
  }
  return best;
}

/**
 * Places an opening where it is dropped, else in the nearest free stretch of the wall. While
 * the sketch is only a drawing (nothing measured), a wall too short grows with the whole room,
 * so everything can be put down first (feedback from the first test: a small drawing took one
 * window, the second one went round in circles). grown says whether the room grew.
 */
export function placeOpeningAnywhere(
  s0: Sketch,
  kind: OpeningKind,
  wall: number,
  centre: number,
): { sketch: Sketch; id: string; grown: boolean } | undefined {
  if (wall < 0 || wall >= s0.corners.length) return undefined;
  const width = DEFAULT_WIDTH[kind];
  let s = s0;
  let at = centre;
  for (let i = 0; i < 12; i++) {
    const c = freeCentre(s, wall, width, at);
    if (c !== undefined) {
      const r = placeOpening(s, kind, wall, c);
      if (r) return { ...r, grown: s !== s0 };
    }
    if (!untouched(s0)) return undefined;
    const length = wallLength(s, wall);
    const needed = openingsOn(s, wall).reduce((sum, o) => sum + o.width + 0.2, width + 0.3);
    const f = Math.max(1.15, needed / length);
    s = scaleDrawing(s, f);
    at *= f;
  }
  return undefined;
}

/** Slides an opening along its wall (centre in metres from the start corner), between its neighbours. */
export function moveOpening(s0: Sketch, id: string, centre: number): Sketch {
  const o0 = s0.openings.find((q) => q.id === id);
  if (!o0) return s0;
  const list = openingsOn(s0, o0.wall);
  const k = list.indexOf(o0);
  const lo = k > 0 ? list[k - 1]!.at + list[k - 1]!.width : 0;
  const hi = k < list.length - 1 ? list[k + 1]!.at - o0.width : wallLength(s0, o0.wall) - o0.width;
  const at = Math.round(Math.max(lo, Math.min(hi, centre - o0.width / 2)) * 100) / 100;
  if (at === o0.at) return s0;
  const s = clone(s0);
  const o = s.openings.find((q) => q.id === id)!;
  o.at = at;
  o.gapMeasured = false;
  const following = openingsOn(s, o.wall)[k + 1];
  if (following) following.gapMeasured = false;
  return s;
}

export function removeOpening(s: Sketch, id: string): Sketch {
  if (!s.openings.some((o) => o.id === id)) return s;
  const c = clone(s);
  c.openings = c.openings.filter((o) => o.id !== id);
  c.later = c.later.filter((k) => !k.includes(`:${id}`));
  return c;
}

/* ---------- a shaft or projection set into a wall ---------- */

export const SHAFT_WIDTH = 0.6;
export const SHAFT_DEPTH = 0.45;
/** Within this of a corner a shaft goes into the corner. */
export const SHAFT_CORNER = 0.35;

/**
 * Sets a shaft (or any projection into the room) into wall `wall` around
 * `centre` (metres from the start corner). Near a right-angled corner it sits in
 * the corner, else the wall is split in two around it. Doors and windows stay
 * where they are; values of the walls that changed are open again, all others
 * stay. Returns the sketch and the wall to measure first (the shaft's first
 * side), or why it does not fit.
 */
export function placeShaft(s0: Sketch, wall: number, centre: number): { sketch: Sketch; first: number; shaft: number } | 'noSpace' | 'blocked' | undefined {
  const n = s0.corners.length;
  if (wall < 0 || wall >= n) return undefined;
  const L = wallLength(s0, wall);
  const d = direction(s0, wall);
  const o = outward(s0, wall);
  const inn = { x: -o.x, y: -o.y };
  const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
  const w = SHAFT_WIDTH;
  const dep = SHAFT_DEPTH;
  let at = centre - w / 2;
  let kind: 'mid' | 'start' | 'end' = 'mid';
  if (at < SHAFT_CORNER && -dot(direction(s0, wall - 1), inn) > 0.95) kind = 'start';
  else if (L - (at + w) < SHAFT_CORNER && dot(direction(s0, wall + 1), inn) > 0.95) kind = 'end';
  if (kind === 'mid') {
    if (L < w + 0.2) return 'noSpace';
    at = Math.round(Math.max(0.1, Math.min(L - w - 0.1, at)) * 100) / 100;
  }
  const span = kind === 'start' ? [0, w] : kind === 'end' ? [L - w, L] : [at, at + w];
  const prev = (wall - 1 + n) % n;
  const nxt = (wall + 1) % n;
  if (
    openingsOn(s0, wall).some((q) => q.at < span[1]! && span[0]! < q.at + q.width) ||
    (kind === 'start' && openingsOn(s0, prev).some((q) => q.at + q.width > wallLength(s0, prev) - dep)) ||
    (kind === 'end' && openingsOn(s0, nxt).some((q) => q.at < dep))
  ) return 'blocked';

  const s = clone(s0);
  // Walls get stable ids for the move; everything kept by wall index follows them.
  const ids = s.corners.map((_, i) => `w${i}`);
  const label: Record<string, string> = Object.fromEntries(ids.map((id, i) => [id, wallLabel(s0, i)]));
  const byId = <T>(get: (i: number) => T) => Object.fromEntries(ids.map((id, i) => [id, get(i)])) as Record<string, T>;
  const walls = byId((i) => s.walls[i] ?? null);
  const derived = byId((i) => s.derived[i]);
  const rests = byId((i) => s.rests[i]);
  const laterWall = byId((i) => s.later.includes(key.wall(i)));
  const laterRest = byId((i) => s.later.includes(key.rest(i)));
  const onWall = s.openings.map((q) => ({ q, id: ids[q.wall]! }));
  const diag = s.diagonal ? [ids[s.diagonal.wall]!, ids[(s.diagonal.wall + 1) % n]!] : undefined;
  const shaft = (s.shafts ?? 0) + 1;
  const oldId = ids[wall]!;
  const changed = new Set([oldId]);
  const p0 = s.corners[wall]!;
  const at0 = (t: number): Point => ({ x: p0.x + d.x * t, y: p0.y + d.y * t });
  const plus = (p: Point, v: Point, k: number): Point => ({ x: p.x + v.x * k, y: p.y + v.y * k });
  let first: string;
  if (kind === 'mid') {
    const a = at0(at);
    const b = plus(a, inn, dep);
    const c = plus(b, d, w);
    const e = at0(at + w);
    const [s1, s2, s3, pb] = ['n1', 'n2', 'n3', 'n4'];
    s.corners.splice(wall + 1, 0, a, b, c, e);
    ids.splice(wall + 1, 0, s1, s2, s3, pb);
    const base = label[oldId]!;
    label[oldId] = `${base}a`;
    label[pb] = `${base}b`;
    label[s1] = `s${shaft}d`;
    label[s2] = `s${shaft}w`;
    label[s3] = `s${shaft}d2`;
    for (const x of onWall) if (x.id === oldId && x.q.at > at) { x.q.at = Math.round((x.q.at - at - w) * 1000) / 1000; x.id = pb; }
    changed.add(pb);
    first = s1;
  } else if (kind === 'start') {
    const q1 = plus(p0, inn, dep);
    const q2 = plus(q1, d, w);
    const q3 = at0(w);
    s.corners.splice(wall, 1, q1, q2, q3);
    ids.splice(wall, 0, 'n1', 'n2');
    label.n1 = `s${shaft}w`;
    label.n2 = `s${shaft}d`;
    for (const x of onWall) if (x.id === oldId) x.q.at = Math.round((x.q.at - w) * 1000) / 1000;
    changed.add(ids[(wall - 1 + ids.length) % ids.length]!);
    first = 'n1';
  } else {
    const j = nxt;
    const pt = s.corners[j]!;
    const q1 = plus(pt, d, -w);
    const q2 = plus(q1, inn, dep);
    const q3 = plus(pt, inn, dep);
    const nextId = ids[j]!;
    s.corners.splice(j, 1, q1, q2, q3);
    ids.splice(j, 0, 'n1', 'n2');
    label.n1 = `s${shaft}d`;
    label.n2 = `s${shaft}w`;
    for (const x of onWall) if (x.id === nextId) x.q.at = Math.round((x.q.at - dep) * 1000) / 1000;
    changed.add(nextId);
    first = 'n1';
  }
  const index = Object.fromEntries(ids.map((id, i) => [id, i]));
  const keep = (id: string) => !changed.has(id);
  s.walls = ids.map((id) => (keep(id) ? walls[id] ?? null : null));
  s.derived = {};
  s.rests = {};
  const laterKept = s.later.filter((k) => { const p = parseKey(k); return p?.kind !== 'wall' && p?.kind !== 'rest'; });
  ids.forEach((id, i) => {
    if (!keep(id)) return;
    if (derived[id]) s.derived[i] = derived[id]!;
    if (rests[id] !== undefined) s.rests[i] = rests[id]!;
    if (laterWall[id]) laterKept.push(key.wall(i));
    if (laterRest[id]) laterKept.push(key.rest(i));
  });
  s.later = laterKept;
  for (const x of onWall) x.q.wall = index[x.id]!;
  delete s.diagonal;
  if (diag && s0.diagonal && diag.every(keep) && index[diag[1]!] === (index[diag[0]!]! + 1) % ids.length) s.diagonal = { wall: index[diag[0]!]!, value: s0.diagonal.value };
  s.labels = ids.map((id) => label[id]!);
  s.shafts = shaft;
  return { sketch: s, first: index[first]!, shaft };
}

/** Opens a window or door for measuring in detail: its details join the measures. */
export function detail(s: Sketch, id: string): Sketch {
  const o = s.openings.find((q) => q.id === id);
  if (!o || o.detailed) return s;
  const c = clone(s);
  c.openings.find((q) => q.id === id)!.detailed = true;
  return c;
}

export function setLintel(s: Sketch, id: string, lintel: Lintel): Sketch {
  const c = clone(s);
  const o = c.openings.find((q) => q.id === id);
  if (!o) return s;
  o.lintel = lintel;
  if (lintel !== 'segmental') delete o.details.rise;
  return c;
}

/* ---------- guidance ---------- */

export interface GuideOptions {
  /** After the open measures, also the calculated ones as checks. */
  checks: boolean;
}

/** The order to measure in, walking round the room from the wall of `from`. */
export function order(s: Sketch, fromWall = 0): string[] {
  const n = s.corners.length;
  const out: string[] = [];
  for (let k = 0; k < n; k++) {
    const w = (fromWall + k) % n;
    out.push(key.wall(w));
    const list = openingsOn(s, w);
    for (const o of list) out.push(key.gap(o.id), key.width(o.id));
    if (list.length) out.push(key.rest(w));
  }
  out.push(key.height);
  return out;
}

export function wallOfKey(s: Sketch, k: string): number {
  const p = parseKey(k);
  if (!p) return 0;
  if (p.index !== undefined) return p.index;
  return s.openings.find((o) => o.id === p.id)?.wall ?? 0;
}

/**
 * The next measure to take after `from`: first the estimated ones round the room
 * (those put off last), then — with checks on — the calculated ones. Inside a
 * window or door, the next of its details.
 */
export function next(s: Sketch, from: string | undefined, t: Tolerance = DEFAULT_TOLERANCE, opts: GuideOptions = { checks: true }): string | undefined {
  const r = review(s, t);
  const state = new Map(r.measures.map((m) => [m.key, m.state]));
  const p = from ? parseKey(from) : undefined;
  if (p?.kind === 'detail') {
    const o = s.openings.find((q) => q.id === p.id);
    if (!o) return undefined;
    const list = detailMeasures(o);
    const at = list.findIndex((m) => m.key === from);
    return list.slice(at + 1).concat(list.slice(0, Math.max(at, 0))).find((m) => m.state === 'estimated')?.key;
  }
  const seq = order(s, from ? wallOfKey(s, from) : 0);
  const start = from ? seq.indexOf(from) : -1;
  const round = seq.slice(start + 1).concat(seq.slice(0, start + 1)).filter((k) => k !== from);
  return (
    round.find((k) => state.get(k) === 'estimated' && !s.later.includes(k)) ??
    round.find((k) => state.get(k) === 'estimated') ??
    (opts.checks ? round.find((k) => state.get(k) === 'calculated') : undefined)
  );
}

/* ---------- "Can't reach it?" ---------- */

export type Help = 'parts' | 'diagonal' | 'opposite' | 'indirect' | 'later';

/** The ways that fit this measure. */
export function helps(s: Sketch, k: string, t: Tolerance = DEFAULT_TOLERANCE): Help[] {
  const p = parseKey(k);
  if (!p) return [];
  const out: Help[] = ['parts'];
  if (p.kind === 'wall') {
    const i = p.index!;
    const a = axisOf(s, i);
    const b = axisOf(s, i + 1);
    if (a && b && a !== b) out.push('diagonal');
    if (s.corners.length === 4 && s.walls[(i + 2) % 4] == null) out.push('opposite');
  }
  if (p.kind === 'wall' || p.kind === 'height') out.push('indirect');
  if (review(s, t).measures.find((m) => m.key === k)?.state === 'estimated') out.push('later');
  return out;
}

/* ---------- reading back ---------- */

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** A sketch from stored or imported data, or undefined when it is none. */
export function sanitizeSketch(raw: unknown): Sketch | undefined {
  const o = raw as Partial<Sketch> | null;
  if (!o || typeof o !== 'object' || o.version !== SKETCH_VERSION || !Array.isArray(o.corners)) return undefined;
  const corners = o.corners.filter((p): p is Point => !!p && num(p.x) && num(p.y)).map((p) => ({ x: p.x, y: p.y }));
  if (corners.length < 3 || corners.length !== o.corners.length) return undefined;
  const n = corners.length;
  const walls = corners.map((_, i) => (Array.isArray(o.walls) && num(o.walls[i]) && o.walls[i]! > 0 ? o.walls[i]! : null));
  const derived: Sketch['derived'] = {};
  for (const [k, v] of Object.entries(o.derived ?? {})) {
    if (/^\d+$/.test(k) && Number(k) < n && v && num(v.value) && (v.via === 'diagonal' || v.via === 'indirect')) derived[k] = { via: v.via, value: v.value };
  }
  const rests: Sketch['rests'] = {};
  for (const [k, v] of Object.entries(o.rests ?? {})) if (/^\d+$/.test(k) && Number(k) < n && num(v)) rests[k] = v;
  const openings: Opening[] = [];
  for (const q of Array.isArray(o.openings) ? o.openings : []) {
    if (!q || typeof q.id !== 'string' || !/^[\w-]{1,40}$/.test(q.id) || (q.kind !== 'door' && q.kind !== 'window')) continue;
    if (!num(q.wall) || q.wall < 0 || q.wall >= n || !Number.isInteger(q.wall) || !num(q.at) || !num(q.width) || q.width <= 0) continue;
    const details: Record<string, number> = {};
    for (const d of DETAILS[q.kind]) if (num(q.details?.[d.id])) details[d.id] = q.details[d.id]!;
    const known: Record<string, number> = {};
    for (const d of DETAILS[q.kind]) if (num(q.known?.[d.id]) && q.known[d.id]! > 0) known[d.id] = q.known[d.id]!;
    openings.push({
      id: q.id,
      number: num(q.number) ? q.number : openings.length + 1,
      kind: q.kind,
      wall: q.wall,
      at: q.at,
      width: q.width,
      gapMeasured: q.gapMeasured === true,
      widthMeasured: q.widthMeasured === true,
      lintel: q.lintel === 'segmental' || q.lintel === 'round' ? q.lintel : 'straight',
      detailed: q.detailed === true || Object.keys(details).length > 0,
      details,
      ...(Object.keys(known).length ? { known } : {}),
      ...(q.kind === 'door' && q.leadsTo === 'outside'
        ? { leadsTo: 'outside' as const }
        : q.kind === 'door' && q.leadsTo && typeof q.leadsTo === 'object' && typeof q.leadsTo.survey === 'string' && /^[\w-]{1,60}$/.test(q.leadsTo.survey) && typeof q.leadsTo.opening === 'string' && /^[\w-]{1,40}$/.test(q.leadsTo.opening)
          ? { leadsTo: { survey: q.leadsTo.survey, opening: q.leadsTo.opening } }
          : {}),
    });
  }
  const h = o.height;
  const height: Sketch['height'] = h && num(h.value) && h.value > 0 ? { value: h.value, measured: h.measured === true } : { value: DEFAULT_HEIGHT, measured: false };
  if (h && (h.via === 'diagonal' || h.via === 'indirect')) height.via = h.via;
  if (h && num(h.reference)) height.reference = h.reference;
  const sketch: Sketch = {
    version: SKETCH_VERSION,
    corners,
    walls,
    derived,
    rests,
    openings,
    height,
    later: Array.isArray(o.later) ? o.later.filter((k): k is string => typeof k === 'string' && !!parseKey(k)) : [],
    counter: Math.max(num(o.counter) ? o.counter : 1, ...openings.map((q) => q.number + 1)),
  };
  if (o.diagonal && num(o.diagonal.wall) && o.diagonal.wall < n && num(o.diagonal.value)) sketch.diagonal = { wall: o.diagonal.wall, value: o.diagonal.value };
  if (Array.isArray(o.labels) && o.labels.length === n && o.labels.every((l) => typeof l === 'string' && /^(\d{1,3}[a-z]{0,6}|s\d{1,3}(w|d|d2))$/.test(l))) sketch.labels = [...o.labels];
  if (num(o.shafts) && o.shafts > 0) sketch.shafts = Math.floor(o.shafts);
  if (Array.isArray(o.thicknesses) && o.thicknesses.length === n && o.thicknesses.every((v) => num(v) && v > 0 && v < 2)) sketch.thicknesses = [...o.thicknesses];
  return sketch;
}
