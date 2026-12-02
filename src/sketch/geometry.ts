// Plane geometry for room sketches. Metres, plan coordinates with y pointing down
// (south), as in openPlan3D and DomusVox. Pure: no DOM, unit-tested under Node.

export interface Point {
  x: number;
  y: number;
}

export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
export const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
export const scale = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k });
export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

export function unit(v: Point): Point {
  const l = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / l, y: v.y / l };
}

/** Shoelace area; positive when the corners run clockwise on the plan (y down). */
export function signedArea(pts: readonly Point[]): number {
  let a = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]!;
    a += p.x * q.y - q.x * p.y;
  });
  return a / 2;
}

/** The area-weighted centre of a polygon. */
export function centroid(pts: readonly Point[]): Point {
  const a = signedArea(pts) * 6;
  if (Math.abs(a) < 1e-12) return scale(pts.reduce(add, { x: 0, y: 0 }), 1 / pts.length);
  let x = 0;
  let y = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]!;
    const c = p.x * q.y - q.x * p.y;
    x += (p.x + q.x) * c;
    y += (p.y + q.y) * c;
  });
  return { x: x / a, y: y / a };
}

export function inside(p: Point, pts: readonly Point[]): boolean {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i]!;
    const b = pts[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** A point inside the polygon: its centre when that lies inside, else just inside its first side. */
export function pointInside(pts: readonly Point[]): Point {
  const c = centroid(pts);
  if (inside(c, pts)) return c;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    const d = unit(sub(b, a));
    const inward = signedArea(pts) > 0 ? { x: -d.y, y: d.x } : { x: d.y, y: -d.x };
    const p = add(scale(add(a, b), 0.5), scale(inward, 0.05));
    if (inside(p, pts)) return p;
  }
  return c;
}

/** Where the lines p1 + t·d1 and p2 + s·d2 cross, or undefined when they run parallel. */
export function intersect(p1: Point, d1: Point, p2: Point, d2: Point): Point | undefined {
  const den = d1.x * d2.y - d1.y * d2.x;
  if (Math.abs(den) < 1e-9) return undefined;
  const t = ((p2.x - p1.x) * d2.y - (p2.y - p1.y) * d2.x) / den;
  return add(p1, scale(d1, t));
}

/** Ramer–Douglas–Peucker: the points that matter on a hand-drawn line. */
export function simplify(pts: readonly Point[], eps: number): Point[] {
  if (pts.length < 3) return [...pts];
  const a = pts[0]!;
  const b = pts[pts.length - 1]!;
  const l = distance(a, b) || 1;
  let best = 0;
  let index = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i]!;
    const d = Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / l;
    if (d > best) {
      best = d;
      index = i;
    }
  }
  if (best <= eps) return [a, b];
  return simplify(pts.slice(0, index + 1), eps).slice(0, -1).concat(simplify(pts.slice(index), eps));
}

export type Axis = 'h' | 'v';

export interface Recognised {
  /** Inner corners of the room, clockwise on the plan, on a 5 cm grid. */
  corners: Point[];
  /** How many walls were left slanted (drawn clearly off 90°). */
  slanted: number;
}

/** Walls drawn within this many degrees of the axes become straight. */
export const SNAP_DEGREES = 20;

/**
 * Turns one rough stroke around a room into its outline: the corners that matter,
 * nearly straight walls made straight (90° by default), neighbouring walls in line
 * joined, the room closed. Undefined when the stroke is no room (too small, too few
 * corners).
 */
export function recognise(stroke: readonly Point[]): Recognised | undefined {
  if (stroke.length < 4) return undefined;
  const xs = stroke.map((p) => p.x);
  const ys = stroke.map((p) => p.y);
  const diag = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  if (diag < 1) return undefined;
  const eps = Math.max(0.12, diag * 0.045);
  // A closed stroke starts and ends at the same spot: split it at the point farthest away.
  let far = 0;
  stroke.forEach((p, i) => {
    if (distance(p, stroke[0]!) > distance(stroke[far]!, stroke[0]!)) far = i;
  });
  let pts = simplify(stroke.slice(0, far + 1), eps).slice(0, -1).concat(simplify(stroke.slice(far), eps));
  if (distance(pts[0]!, pts[pts.length - 1]!) < diag * 0.3) pts.pop();
  pts = pts.filter((p, i) => distance(p, pts[(i + 1) % pts.length]!) > diag * 0.06);
  if (pts.length < 3) return undefined;

  interface Edge {
    a: Point;
    b: Point;
    axis: Axis | undefined;
  }
  let edges: Edge[] = pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length]!;
    const deg = (((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI) % 180 + 180) % 180;
    const axis: Axis | undefined =
      deg < SNAP_DEGREES || deg > 180 - SNAP_DEGREES ? 'h' : Math.abs(deg - 90) < SNAP_DEGREES ? 'v' : undefined;
    return { a, b, axis };
  });
  for (let round = 0; round < 8; round++) {
    const merged: Edge[] = [];
    edges.forEach((e) => {
      const last = merged[merged.length - 1];
      if (last && last.axis && last.axis === e.axis) last.b = e.b;
      else merged.push({ ...e });
    });
    const first = merged[0]!;
    const last = merged[merged.length - 1]!;
    if (merged.length > 1 && first.axis && first.axis === last.axis) {
      first.a = last.a;
      merged.pop();
    }
    if (merged.length === edges.length) break;
    edges = merged;
  }
  if (edges.length < 3) return undefined;
  const line = (e: Edge): { p: Point; d: Point } =>
    e.axis === 'h'
      ? { p: { x: 0, y: (e.a.y + e.b.y) / 2 }, d: { x: 1, y: 0 } }
      : e.axis === 'v'
        ? { p: { x: (e.a.x + e.b.x) / 2, y: 0 }, d: { x: 0, y: 1 } }
        : { p: e.a, d: sub(e.b, e.a) };
  const corners: Point[] = [];
  edges.forEach((e, i) => {
    const before = line(edges[(i - 1 + edges.length) % edges.length]!);
    const here = line(e);
    const c = intersect(before.p, before.d, here.p, here.d);
    if (c) corners.push({ x: round5(c.x), y: round5(c.y) });
  });
  if (corners.length < 3 || Math.abs(signedArea(corners)) < 1) return undefined;
  if (signedArea(corners) < 0) corners.reverse();
  return { corners, slanted: edges.filter((e) => !e.axis).length };
}

const round5 = (v: number): number => Math.round(v * 20) / 20 + 0;

/**
 * The recognised outline at a rough size typed before drawing (second hands-on test, #48):
 * with length and width the longer side of its bounding box takes the larger value and the
 * shorter one the smaller; with one value only that is the longest side and the drawing
 * keeps its proportions. Corners stay on the 5 cm grid, the top left corner where it was.
 */
export function fitToSize(r: Recognised, a: number, b: number | null): Recognised {
  const xs = r.corners.map((p) => p.x);
  const ys = r.corners.map((p) => p.y);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0;
  const h = Math.max(...ys) - y0;
  if (!(w > 0 && h > 0 && a > 0)) return r;
  let sx: number;
  let sy: number;
  if (b && b > 0) {
    const long = Math.max(a, b);
    const short = Math.min(a, b);
    sx = (w >= h ? long : short) / w;
    sy = (w >= h ? short : long) / h;
  } else sx = sy = a / Math.max(w, h);
  return { ...r, corners: r.corners.map((p) => ({ x: round5(x0 + (p.x - x0) * sx), y: round5(y0 + (p.y - y0) * sy) })) };
}
