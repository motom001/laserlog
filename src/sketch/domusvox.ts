// The round trip with DomusVox (motom001/domusvox, docs/concept/14-laserlog.md):
// DomusVox opens laserlog with one floor after the `#` of a link; laserlog makes a
// project of it, one room per DomusVox room, and later sends the measured floor
// back. laserlog works without it; nothing here is needed to measure. Pure: no DOM.

import { add, intersect, scale, signedArea, sub, unit, type Point } from './geometry';
import { WALL_THICKNESS, DEFAULT_HEIGHT, type Opening, type OpeningKind, type Sketch, SKETCH_VERSION } from './sketch';
import type { Handoff, HandoffBlock } from './openplan';
<<<<<<< HEAD
import { flatHandoff, layout } from './flat';
=======
>>>>>>> origin/claude/project-thread-kwiyrh

export const ROUND_TRIP_VERSION = 1;
export const FROM_DOMUSVOX = '#/domusvox/v1/';
export const TO_DOMUSVOX = '#/laserlog/v1/';

/** What travels both ways (DomusVox: packages/domusvox-openplan3d/src/laserlog.ts). */
export interface RoundTrip {
  domusvoxRoundTrip: typeof ROUND_TRIP_VERSION;
  home: { id: string; name: string };
  floor: { level: number; name: string };
  returnTo?: string;
  rooms: { id: string; section: number; outline?: [number, number][] }[];
  turn?: { angle: number; pivot: { x: number; y: number } };
  plan: Partial<Omit<Handoff, 'sections'>> & { sections?: { label?: string; displayName?: string; center?: number[] }[] };
  laserlog?: unknown;
}

/** Where a project came from in DomusVox, kept with the project to send it back. */
export interface DomusVoxLink {
  home: { id: string; name: string };
  floor: { level: number; name: string };
  /** Only http and https. */
  returnTo?: string;
  turn?: { angle: number; pivot: { x: number; y: number } };
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const text = (v: unknown, max = 200): v is string => typeof v === 'string' && v.length <= max;

/** The address DomusVox gave, if it is one a link may go to. */
export function safeReturn(url: unknown): string | undefined {
  if (!text(url, 2000)) return undefined;
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** The project's link to DomusVox, checked; undefined when anything is off. */
export function sanitizeLink(raw: unknown): DomusVoxLink | undefined {
  const o = (raw ?? {}) as Record<string, unknown>;
  const home = (o.home ?? {}) as Record<string, unknown>;
  const floor = (o.floor ?? {}) as Record<string, unknown>;
  if (!text(home.id, 100) || !home.id || !text(home.name) || !num(floor.level) || !text(floor.name)) return undefined;
  const link: DomusVoxLink = { home: { id: home.id, name: home.name }, floor: { level: floor.level, name: floor.name } };
  const back = safeReturn(o.returnTo);
  if (back) link.returnTo = back;
  const turn = (o.turn ?? undefined) as { angle?: unknown; pivot?: { x?: unknown; y?: unknown } } | undefined;
  if (turn && num(turn.angle) && num(turn.pivot?.x) && num(turn.pivot?.y)) link.turn = { angle: turn.angle, pivot: { x: turn.pivot.x, y: turn.pivot.y } };
  return link;
}

/** The trip checked: a floor from DomusVox, or undefined when it is none or newer than laserlog knows. */
export function readTrip(raw: unknown): RoundTrip | undefined {
  const o = (raw ?? {}) as Record<string, unknown>;
  if (o.domusvoxRoundTrip !== ROUND_TRIP_VERSION || !sanitizeLink(o)) return undefined;
  if (!Array.isArray(o.rooms) || !o.plan || typeof o.plan !== 'object') return undefined;
  const rooms = (o.rooms as unknown[]).flatMap((r) => {
    const q = (r ?? {}) as Record<string, unknown>;
    if (!text(q.id, 100) || !num(q.section)) return [];
    const outline = Array.isArray(q.outline) && q.outline.every((p) => Array.isArray(p) && num(p[0]) && num(p[1])) ? (q.outline as [number, number][]) : undefined;
    return [{ id: q.id, section: q.section, ...(outline ? { outline } : {}) }];
  });
  return { ...(o as unknown as RoundTrip), rooms };
}

/* ---------- the link ---------- */

function fromBase64url(t: string): Uint8Array {
  const plain = atob(t.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(plain, (c) => c.charCodeAt(0));
}
function base64url(bytes: Uint8Array): string {
  let t = '';
  for (let i = 0; i < bytes.length; i += 0x8000) t += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function through(bytes: Uint8Array, stream: TransformStream<Uint8Array, Uint8Array>): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream)).arrayBuffer());
}

/** The floor in a link from DomusVox (`#/domusvox/v1/…`); undefined when the link carries none or it cannot be read. */
export async function tripFromLink(link: string): Promise<RoundTrip | undefined> {
  const at = link.indexOf(FROM_DOMUSVOX);
  if (at < 0 || typeof DecompressionStream === 'undefined') return undefined;
  try {
    const bytes = await through(fromBase64url(link.slice(at + FROM_DOMUSVOX.length)), new DecompressionStream('deflate-raw') as unknown as TransformStream<Uint8Array, Uint8Array>);
    return readTrip(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return undefined;
  }
}

/** JSON with keys in order (as DomusVox and openPlan3D write it), compressed and after `marker`. */
export async function tripLink(trip: unknown, origin: string, marker: string): Promise<string | undefined> {
  if (typeof CompressionStream === 'undefined') return undefined;
  const sort = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort((v as Record<string, unknown>)[k])])) : v;
  const bytes = new TextEncoder().encode(JSON.stringify(sort(trip)));
  const payload = base64url(await through(bytes, new CompressionStream('deflate-raw') as unknown as TransformStream<Uint8Array, Uint8Array>));
  return `${origin.replace(/#.*$/, '')}${marker}${payload}`;
}

/* ---------- from the plan to sketches ---------- */

interface Line {
  /** Middle on the plan, direction along it, half its length, thickness. */
  c: Point;
  d: Point;
  half: number;
  thickness: number;
  height: number;
}
const lineOf = (b: HandoffBlock): Line | undefined => {
  const t = b.transform;
  const [len, high, thick] = b.dimensions;
  if (!Array.isArray(t) || t.length < 16 || !num(len) || !(len > 0)) return undefined;
  const d = { x: t[0] ?? 0, y: t[2] ?? 0 };
  if (Math.hypot(d.x, d.y) < 1e-9) return undefined;
  return { c: { x: t[12] ?? 0, y: t[14] ?? 0 }, d: unit(d), half: len / 2, thickness: num(thick) && thick > 0 ? thick : WALL_THICKNESS, height: num(high) && high > 0 ? high : 0 };
};
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x;
const r3 = (v: number) => Math.round(v * 1000) / 1000 + 0;

/** The wall of the plan an edge of the room runs along (parallel, on its line, overlapping). */
function wallAlong(walls: Line[], a: Point, b: Point): Line | undefined {
  const d = unit(sub(b, a));
  const mid = scale(add(a, b), 0.5);
  let best: Line | undefined;
  let bestOff = Infinity;
  for (const w of walls) {
    if (Math.abs(cross(d, w.d)) > 0.02) continue;
    const off = Math.abs(cross(w.d, sub(mid, w.c)));
    const along = Math.abs(dot(w.d, sub(mid, w.c)));
    if (off < 0.05 && along <= w.half + 0.05 && off < bestOff) {
      best = w;
      bestOff = off;
    }
  }
  return best;
}

export interface FloorRoom {
  /** DomusVox's room id. */
  domusvoxId: string;
  name: string;
  sketch: Sketch;
}

/**
 * The floor's rooms as sketches: each room's centre-line outline moved in by half its
 * walls' thickness to the inner faces laserlog measures, doors and windows on the walls
 * they sit in, the room height, every value still estimated. Doors two rooms share are
 * joined door to door; `surveyId(i)` names the survey of room i.
 */
export function roomsFromTrip(trip: RoundTrip, surveyId: (i: number) => string): FloorRoom[] {
  const plan = trip.plan;
  const walls = (plan.walls ?? []).map(lineOf).filter((w): w is Line => !!w);
  const fallbackHeight = num(plan.defaults?.ceilingHeight) && plan.defaults.ceilingHeight > 0 ? plan.defaults.ceilingHeight : DEFAULT_HEIGHT;
  const rooms = trip.rooms.filter((r) => (r.outline?.length ?? 0) >= 3);
  const out: FloorRoom[] = rooms.map((r) => {
    let pts = r.outline!.map(([x, y]) => ({ x, y }));
    if (signedArea(pts) < 0) pts = pts.reverse();
    // Drop corners on a straight line, so each side is one wall.
    pts = pts.filter((p, i) => {
      const a = pts[(i - 1 + pts.length) % pts.length]!;
      const b = pts[(i + 1) % pts.length]!;
      return Math.abs(cross(unit(sub(p, a)), unit(sub(b, p)))) > 1e-3;
    });
    const n = pts.length;
    const edgeWalls = pts.map((a, i) => wallAlong(walls, a, pts[(i + 1) % n]!));
    // In by half the thickness: inward is right of the direction (corners clockwise, y down).
    const shifted = pts.map((a, i) => {
      const d = unit(sub(pts[(i + 1) % n]!, a));
      const t = (edgeWalls[i]?.thickness ?? WALL_THICKNESS) / 2;
      return { p: add(a, scale({ x: -d.y, y: d.x }, t)), d };
    });
    const corners = shifted.map((s, i) => {
      const before = shifted[(i - 1 + n) % n]!;
      const p = intersect(before.p, before.d, s.p, s.d) ?? s.p;
      return { x: r3(p.x), y: r3(p.y) };
    });
    const own = Math.max(0, ...edgeWalls.map((w) => w?.height ?? 0));
    const section = plan.sections?.[r.section];
    return {
      domusvoxId: r.id,
      name: (section?.displayName ?? '').slice(0, 200),
      sketch: {
        version: SKETCH_VERSION,
        corners,
        walls: corners.map(() => null),
        derived: {},
        rests: {},
        openings: [],
        height: { value: r3(own > 0 ? own : fallbackHeight), measured: false },
        later: [],
        counter: 1,
<<<<<<< HEAD
        thicknesses: edgeWalls.map((w) => r3(w?.thickness ?? WALL_THICKNESS)),
=======
>>>>>>> origin/claude/project-thread-kwiyrh
      },
      edgeWalls,
      centre: pts,
    } as FloorRoom & { edgeWalls: (Line | undefined)[]; centre: Point[] };
  });

  // Doors and windows: on every room whose wall they sit in.
  const shared = new Map<string, { room: number; opening: string }[]>();
  const place = (list: HandoffBlock[] | undefined, kind: OpeningKind) => {
    for (const [k, b] of (list ?? []).entries()) {
      const o = lineOf(b);
      if (!o) continue;
      const width = o.half * 2;
      const height = b.dimensions[1];
      const sill = num(b.sillHeight) ? b.sillHeight : num(b.transform[13]) && num(height) ? b.transform[13] - height / 2 : undefined;
      out.forEach((room, ri) => {
        const extra = room as FloorRoom & { edgeWalls: (Line | undefined)[]; centre: Point[] };
        const n = extra.centre.length;
        for (let i = 0; i < n; i++) {
          const a = extra.centre[i]!;
          const e = extra.centre[(i + 1) % n]!;
          const d = unit(sub(e, a));
          const thick = extra.edgeWalls[i]?.thickness ?? WALL_THICKNESS;
          if (Math.abs(cross(d, o.d)) > 0.02 || Math.abs(cross(d, sub(o.c, a))) > thick / 2 + 0.05) continue;
          // Along the inner face, from its start corner.
          const s = room.sketch;
          const start = s.corners[i]!;
          const along = dot(d, sub(o.c, start));
          const length = Math.hypot(s.corners[(i + 1) % n]!.x - start.x, s.corners[(i + 1) % n]!.y - start.y);
          if (along < 0 || along > length) continue;
          const id = `o${s.counter}`;
          const opening: Opening = {
            id,
            number: s.counter,
            kind,
            wall: i,
            at: r3(Math.max(0, Math.min(length - width, along - width / 2))),
            width: r3(Math.min(width, length)),
            gapMeasured: false,
            widthMeasured: false,
            lintel: 'straight',
            detailed: false,
            details: {},
            known: {
              ...(num(height) && height > 0 ? { revealHeight: r3(height) } : {}),
              ...(kind === 'window' && num(sill) ? { sill: r3(Math.max(0, sill)) } : {}),
              ...(kind === 'door' ? { wallThickness: r3(thick) } : {}),
            },
          };
          s.openings.push(opening);
          s.counter += 1;
          if (kind === 'door') {
            const key = `${kind}:${k}`;
            shared.set(key, [...(shared.get(key) ?? []), { room: ri, opening: id }]);
          }
          break;
        }
      });
    }
  };
  place(plan.doors, 'door');
  place(plan.windows, 'window');
  for (const pair of shared.values()) {
    if (pair.length !== 2) continue;
    const [a, b] = pair as [{ room: number; opening: string }, { room: number; opening: string }];
    const oa = out[a.room]!.sketch.openings.find((o) => o.id === a.opening)!;
    const ob = out[b.room]!.sketch.openings.find((o) => o.id === b.opening)!;
    oa.leadsTo = { survey: surveyId(b.room), opening: b.opening };
    ob.leadsTo = { survey: surveyId(a.room), opening: a.opening };
  }
  return out.map((r) => ({ domusvoxId: r.domusvoxId, name: r.name, sketch: r.sketch }));
}
<<<<<<< HEAD

/* ---------- back to DomusVox ---------- */

export interface ProjectRoom {
  id: string;
  name: string;
  sketch: Sketch | undefined;
  /** The room's id in DomusVox, when it came from there. */
  domusvoxRoom?: string;
}

/** How far each value of a room is measured, for DomusVox to show (it does not need it to take the floor). */
export interface MeasureStates {
  room?: string;
  section: number;
  walls: ('measured' | 'calculated' | 'estimated')[];
  height: 'measured' | 'calculated' | 'estimated';
  openings: { kind: OpeningKind; number: number; width: boolean; place: boolean }[];
}

/**
 * The project's rooms as one floor for DomusVox: every sketched room where it lies (the
 * first of each group where it was drawn, which for a floor from DomusVox is where
 * DomusVox had it), DomusVox's room ids by section, and the measure states.
 */
export function floorForDomusVox(link: DomusVoxLink, rooms: readonly ProjectRoom[]): RoundTrip & { laserlog: { rooms: MeasureStates[] } } {
  const sketches = Object.fromEntries(rooms.map((r) => [r.id, r.sketch]));
  const order = rooms.map((r) => r.id);
  const flat = layout(sketches, order);
  const drawn = rooms.filter((r) => r.sketch && flat.placements[r.id]);
  const plan = flatHandoff(sketches, flat, order, Object.fromEntries(rooms.map((r) => [r.id, r.name])));
  const states: MeasureStates[] = drawn.map((r, section) => {
    const s = r.sketch!;
    return {
      ...(r.domusvoxRoom ? { room: r.domusvoxRoom } : {}),
      section,
      walls: s.walls.map((w, i) => (w !== null ? 'measured' : s.derived[String(i)] ? 'calculated' : 'estimated')),
      height: s.height.measured ? (s.height.via ? 'calculated' : 'measured') : 'estimated',
      openings: s.openings.map((o) => ({ kind: o.kind, number: o.number, width: o.widthMeasured, place: o.gapMeasured })),
    };
  });
  return {
    domusvoxRoundTrip: ROUND_TRIP_VERSION,
    home: link.home,
    floor: link.floor,
    rooms: drawn.flatMap((r, section) => (r.domusvoxRoom ? [{ id: r.domusvoxRoom, section }] : [])),
    ...(link.turn ? { turn: link.turn } : {}),
    plan: {
      ...(plan ?? { walls: [], doors: [], windows: [], openings: [], objects: [], sections: [] }),
      // The floor's own level, so DomusVox puts it where it came from.
      walls: (plan?.walls ?? []).map((b) => ({ ...b, story: link.floor.level })),
      doors: (plan?.doors ?? []).map((b) => ({ ...b, story: link.floor.level })),
      windows: (plan?.windows ?? []).map((b) => ({ ...b, story: link.floor.level })),
      sections: (plan?.sections ?? []).map((b) => ({ ...b, story: link.floor.level })),
      stories: [{ index: link.floor.level, name: link.floor.name }],
    },
    laserlog: { rooms: states },
  };
}

/** Rooms of the project that no door joins to the first: they go back where they were drawn. */
export function looseRooms(rooms: readonly ProjectRoom[]): ProjectRoom[] {
  const sketches = Object.fromEntries(rooms.map((r) => [r.id, r.sketch]));
  const order = rooms.map((r) => r.id);
  const flat = layout(sketches, order);
  const first = order.find((id) => sketches[id]);
  return rooms.filter((r) => r.sketch && first && flat.root[r.id] !== flat.root[first]);
}
=======
>>>>>>> origin/claude/project-thread-kwiyrh
