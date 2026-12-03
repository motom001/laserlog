// A shaft or projection set into a wall.
// Part of the room sketch model (src/sketch/sketch.ts). Pure: no DOM, unit-tested under Node.

import type { Point } from './geometry';
import { clone } from './clone';
import { type Sketch, key, parseKey, wallLength, direction, outward, openingsOn, wallLabel } from './room';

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
