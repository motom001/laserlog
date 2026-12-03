// Doors and windows: setting them in, moving, removing, measuring them in detail.
// Part of the room sketch model (src/sketch/sketch.ts). Pure: no DOM, unit-tested under Node.

import { clone } from './clone';
import { type OpeningKind, type Lintel, type Sketch, DEFAULT_WIDTH, wallLength, openingsOn } from './room';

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
