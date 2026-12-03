// Guidance: the order to measure in, the next value, and the help when one cannot be reached.
// Part of the room sketch model (src/sketch/sketch.ts). Pure: no DOM, unit-tested under Node.

import { type Sketch, type Tolerance, DEFAULT_TOLERANCE, key, parseKey, axisOf, openingsOn } from './room';
import { detailMeasures, review } from './review';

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
