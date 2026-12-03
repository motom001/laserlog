// What a sketch's measures say: each value's state, the details of windows and doors, and the problems.
// Part of the room sketch model (src/sketch/sketch.ts). Pure: no DOM, unit-tested under Node.

import { type OpeningKind, type Via, type Opening, type Sketch, type State, type Tolerance, DEFAULT_TOLERANCE, allowed, judge, WALL_THICKNESS, type MeasureKind, key, wallLength, axisOf, openingsOn } from './room';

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
