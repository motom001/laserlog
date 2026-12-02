// Rooms put together into a flat (milestone "Room by room"): each room is its own
// survey with its own sketch; a door in one is said to be the same door as a door
// in another. From those pairs alone laserlog works out where every room lies:
// no snapping to walls, only door to door. The first survey of a group stays put,
// every other room is turned and moved until its door faces its partner, with the
// wall thickness between them. Nothing about the placement is stored, so a room
// follows by itself when one of its measures changes. Pure: no DOM.

import { inside, pointInside, type Point } from './geometry';
import { WALL_THICKNESS, corner, direction, outward, area, type Opening, type Sketch } from './sketch';
import { toHandoff, type Handoff } from './openplan';

/** A door in a survey's sketch. */
export interface DoorRef {
  survey: string;
  opening: string;
}

/** Where a room lies in the flat: turned by `angle` (radians), then moved by x, y. */
export interface Placement {
  angle: number;
  x: number;
  y: number;
}
export const IDENTITY: Placement = { angle: 0, x: 0, y: 0 };

export function place(p: Placement, q: Point): Point {
  const c = Math.cos(p.angle);
  const s = Math.sin(p.angle);
  return { x: c * q.x - s * q.y + p.x, y: s * q.x + c * q.y + p.y };
}
const turn = (p: Placement, v: Point): Point => place({ angle: p.angle, x: 0, y: 0 }, v);
/** From the flat back into the room's own drawing. */
export function unplace(p: Placement, q: Point): Point {
  const c = Math.cos(-p.angle);
  const s = Math.sin(-p.angle);
  const x = q.x - p.x;
  const y = q.y - p.y;
  return { x: c * x - s * y, y: s * x + c * y };
}

/** The sketch as it lies in the flat (corners moved; walls and openings unchanged). */
export function placedSketch(s: Sketch, p: Placement): Sketch {
  return { ...s, corners: s.corners.map((q) => place(p, q)) };
}

export function doorCentre(s: Sketch, o: Opening): Point {
  const a = corner(s, o.wall);
  const d = direction(s, o.wall);
  const m = o.at + o.width / 2;
  return { x: a.x + d.x * m, y: a.y + d.y * m };
}

/** The wall between two rooms at a shared door: measured in either door, else the usual. */
export function thicknessAt(a: Opening, b: Opening | undefined): number {
  return a.details.wallThickness ?? b?.details.wallThickness ?? a.known?.wallThickness ?? b?.known?.wallThickness ?? WALL_THICKNESS;
}

/** The partner of a door, when its room has a sketch and the door is still there. */
export function partner(sketches: Readonly<Record<string, Sketch | undefined>>, o: Opening): { survey: string; sketch: Sketch; opening: Opening } | undefined {
  const to = o.leadsTo;
  if (!to || to === 'outside') return undefined;
  const sketch = sketches[to.survey];
  const opening = sketch?.openings.find((q) => q.id === to.opening && q.kind === 'door');
  return sketch && opening ? { survey: to.survey, sketch, opening } : undefined;
}

export interface Flat {
  placements: Record<string, Placement>;
  /** The first survey of each room's group (the one that stays put). */
  root: Record<string, string>;
  /** Doors joined twice over (a ring of rooms) that do not quite meet, metres apart. */
  mismatches: { a: DoorRef; b: DoorRef; apart: number }[];
}

/**
 * Where every sketched room lies. `order` is the order of the surveys in their
 * project: the first of a group stays where it was drawn.
 */
export function layout(sketches: Readonly<Record<string, Sketch | undefined>>, order: readonly string[]): Flat {
  const placements: Record<string, Placement> = {};
  const root: Record<string, string> = {};
  const mismatches: Flat['mismatches'] = [];
  const seen = new Set<string>();
  for (const start of order) {
    if (!sketches[start] || placements[start]) continue;
    placements[start] = IDENTITY;
    root[start] = start;
    const queue = [start];
    while (queue.length) {
      const id = queue.shift()!;
      const s = sketches[id]!;
      const P = placements[id]!;
      for (const o of s.openings) {
        const other = partner(sketches, o);
        if (!other || other.survey === id) continue;
        const pair = [`${id}:${o.id}`, `${other.survey}:${other.opening.id}`].sort().join('|');
        const g = thicknessAt(o, other.opening);
        // Where the partner's door must be: across the wall from this one.
        const c = place(P, doorCentre(s, o));
        const out = turn(P, outward(s, o.wall));
        const target = { x: c.x + out.x * g, y: c.y + out.y * g };
        if (placements[other.survey]) {
          if (seen.has(pair)) continue;
          seen.add(pair);
          const there = place(placements[other.survey]!, doorCentre(other.sketch, other.opening));
          const apart = Math.hypot(there.x - target.x, there.y - target.y);
          if (apart > 0.005) mismatches.push({ a: { survey: id, opening: o.id }, b: { survey: other.survey, opening: other.opening.id }, apart });
          continue;
        }
        seen.add(pair);
        // Turned so the two doors face each other: its wall runs against this wall.
        const d = turn(P, direction(s, o.wall));
        const dq = direction(other.sketch, other.opening.wall);
        let angle = Math.atan2(-d.y, -d.x) - Math.atan2(dq.y, dq.x);
        const quarter = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
        if (Math.abs(quarter - angle) < 1e-6) angle = quarter;
        angle = Math.atan2(Math.sin(angle), Math.cos(angle));
        const turned = place({ angle, x: 0, y: 0 }, doorCentre(other.sketch, other.opening));
        placements[other.survey] = { angle, x: target.x - turned.x, y: target.y - turned.y };
        root[other.survey] = start;
        queue.push(other.survey);
      }
    }
  }
  return { placements, root, mismatches };
}

/** The surveys joined with `id`, in project order (just `id` when it stands alone). */
export function joined(flat: Flat, order: readonly string[], id: string): string[] {
  const r = flat.root[id];
  return r ? order.filter((x) => flat.root[x] === r) : [id];
}

/** Rooms of the group that lie in one another: a measure or a door does not fit yet. */
export function overlaps(sketches: Readonly<Record<string, Sketch | undefined>>, flat: Flat, ids: readonly string[], id: string): string[] {
  const own = sketches[id];
  const P = flat.placements[id];
  if (!own || !P) return [];
  const mine = own.corners.map((q) => place(P, q));
  const deep = (p: Point, poly: Point[]) => {
    if (!inside(p, poly)) return false;
    // Not when it only touches the outline (within 5 cm).
    return poly.every((a, i) => {
      const b = poly[(i + 1) % poly.length]!;
      const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const t = Math.max(0, Math.min(L, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L));
      return Math.hypot(a.x + ((b.x - a.x) * t) / L - p.x, a.y + ((b.y - a.y) * t) / L - p.y) > 0.05;
    });
  };
  return ids.filter((x) => {
    const s = sketches[x];
    const Q = flat.placements[x];
    if (x === id || !s || !Q) return false;
    const theirs = s.corners.map((q) => place(Q, q));
    return mine.some((p) => deep(p, theirs)) || theirs.some((p) => deep(p, mine)) || deep(pointInside(mine), theirs);
  });
}

/** Floor area of the joined rooms, square metres. */
export const flatArea = (sketches: Readonly<Record<string, Sketch | undefined>>, ids: readonly string[]): number =>
  ids.reduce((sum, x) => sum + (sketches[x] ? area(sketches[x]!) : 0), 0);

/**
 * Says door `a` is the same door as `b` (or leads outside, or nowhere yet).
 * Earlier partners of either door are let go. The width, measured in either,
 * goes to both. Returns the sketches that changed.
 */
export function joinDoors(
  sketches: Readonly<Record<string, Sketch | undefined>>,
  a: DoorRef,
  b: DoorRef | 'outside' | undefined,
): Record<string, Sketch> {
  const out: Record<string, Sketch> = {};
  const get = (id: string): Sketch | undefined => out[id] ?? (sketches[id] ? (out[id] = structuredClone(sketches[id]!)) : undefined);
  const door = (r: DoorRef) => get(r.survey)?.openings.find((o) => o.id === r.opening && o.kind === 'door');
  const letGo = (o: Opening) => {
    const to = o.leadsTo;
    delete o.leadsTo;
    if (!to || to === 'outside') return;
    const q = door(to);
    if (q && q.leadsTo && q.leadsTo !== 'outside' && q.leadsTo.opening === o.id) delete q.leadsTo;
  };
  const oa = door(a);
  if (!oa) return {};
  letGo(oa);
  if (b === 'outside') oa.leadsTo = 'outside';
  else if (b && b.survey !== a.survey) {
    const ob = door(b);
    if (!ob) return {};
    letGo(ob);
    oa.leadsTo = { ...b };
    ob.leadsTo = { ...a };
    if (ob.widthMeasured && !oa.widthMeasured) {
      oa.width = ob.width;
      oa.widthMeasured = true;
    } else {
      ob.width = oa.width;
      ob.widthMeasured = oa.widthMeasured;
    }
  }
  return out;
}

/**
 * The joined rooms as one openPlan3D handoff: each room's walls as it lies in the
 * flat, a shared door only once (from the room that comes first).
 */
export function flatHandoff(sketches: Readonly<Record<string, Sketch | undefined>>, flat: Flat, ids: readonly string[], names: Readonly<Record<string, string>>): Handoff | undefined {
  const rooms = ids.filter((x) => sketches[x] && flat.placements[x]);
  if (!rooms.length) return undefined;
  const parts = rooms.map((x, k) => {
    const s = placedSketch(sketches[x]!, flat.placements[x]!);
    const h = toHandoff(s, names[x] ?? '');
    if (rooms.length === 1) return h;
    const pre = `r${k + 1}-`;
    const before = new Set(rooms.slice(0, k));
    const shared = new Set(
      s.openings.filter((o) => o.kind === 'door' && o.leadsTo && o.leadsTo !== 'outside' && before.has(o.leadsTo.survey)).map((o) => `door-${o.number}`),
    );
    const re = <T extends { identifier: string; parentIdentifier?: string }>(b: T): T => ({ ...b, identifier: pre + b.identifier, ...(b.parentIdentifier ? { parentIdentifier: pre + b.parentIdentifier } : {}) });
    return { ...h, walls: h.walls.map(re), doors: h.doors.filter((d) => !shared.has(d.identifier)).map(re), windows: h.windows.map(re) };
  });
  const first = parts[0]!;
  return {
    ...first,
    walls: parts.flatMap((p) => p.walls),
    doors: parts.flatMap((p) => p.doors),
    windows: parts.flatMap((p) => p.windows),
    sections: parts.flatMap((p) => p.sections),
    defaults: { ceilingHeight: Math.max(...rooms.map((x) => sketches[x]!.height.value)) },
  };
}
