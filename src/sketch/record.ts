// Taking a value: a wall, a gap, a height, worked out another way, or put off for later.
// Part of the room sketch model (src/sketch/sketch.ts). Pure: no DOM, unit-tested under Node.

import { clone } from './clone';
import { type Via, type Opening, type Sketch, type Tolerance, DEFAULT_TOLERANCE, key, parseKey, wallLength, direction, openingsOn } from './room';
import { DETAILS, review } from './review';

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
