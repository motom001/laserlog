import { describe, expect, it } from 'vitest';
import {
  doorCentre,
  flatArea,
  flatHandoff,
  joinDoors,
  joined,
  layout,
  newSketch,
  overlaps,
  place,
  placeOpening,
  sanitizeSketch,
  unplace,
  type Point,
  type Sketch,
} from '../src/sketch';

const room = (w: number, h: number): Sketch =>
  newSketch({
    corners: [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: h },
      { x: 0, y: h },
    ],
    slanted: 0,
  });
const withDoor = (s: Sketch, wall: number, centre: number): { sketch: Sketch; id: string } => placeOpening(s, 'door', wall, centre)!;
const near = (p: Point, q: Point) => {
  expect(p.x).toBeCloseTo(q.x, 6);
  expect(p.y).toBeCloseTo(q.y, 6);
};

/** Room a (4 × 3, door east) and room b (3 × 3, door on `wall`), joined. */
function pair(wall: number) {
  const a = withDoor(room(4, 3), 1, 1.5);
  const b = withDoor(room(3, 3), wall, 1.5);
  const joinedUp = joinDoors({ a: a.sketch, b: b.sketch }, { survey: 'a', opening: a.id }, { survey: 'b', opening: b.id });
  return { sketches: { a: joinedUp.a!, b: joinedUp.b! }, da: a.id, db: b.id };
}

describe('flat', () => {
  it('lays a room so its door faces the partner, the wall thickness between', () => {
    const { sketches } = pair(3);
    const flat = layout(sketches, ['a', 'b']);
    expect(flat.placements.a).toEqual({ angle: 0, x: 0, y: 0 });
    expect(flat.placements.b!.angle).toBe(0);
    const ca = doorCentre(sketches.a, sketches.a.openings[0]!);
    const cb = place(flat.placements.b!, doorCentre(sketches.b, sketches.b.openings[0]!));
    near(cb, { x: ca.x + 0.12, y: ca.y });
    expect(flat.root.b).toBe('a');
    expect(flat.mismatches).toEqual([]);
    expect(joined(flat, ['a', 'b', 'c'], 'b')).toEqual(['a', 'b']);
    expect(joined(flat, ['a', 'b', 'c'], 'c')).toEqual(['c']);
  });

  it('turns a room whose door lies on another side', () => {
    const { sketches, db } = pair(0);
    const flat = layout(sketches, ['a', 'b']);
    const P = flat.placements.b!;
    expect(P.angle).toBeCloseTo(-Math.PI / 2, 9);
    const ca = doorCentre(sketches.a, sketches.a.openings[0]!);
    near(place(P, doorCentre(sketches.b, sketches.b.openings.find((o) => o.id === db)!)), { x: 4.12, y: ca.y });
    const xs = sketches.b.corners.map((q) => place(P, q).x);
    expect(Math.min(...xs)).toBeCloseTo(4.12, 6);
    near(unplace(P, place(P, { x: 1, y: 2 })), { x: 1, y: 2 });
    expect(overlaps(sketches, flat, ['a', 'b'], 'a')).toEqual([]);
  });

  it('uses the measured wall thickness and starts from the first survey', () => {
    const { sketches, da } = pair(3);
    sketches.a.openings.find((o) => o.id === da)!.details.wallThickness = 0.3;
    const flat = layout(sketches, ['b', 'a']);
    expect(flat.placements.b).toEqual({ angle: 0, x: 0, y: 0 });
    expect(flat.placements.a!.x).toBeCloseTo(-4.3, 6);
  });

  it('shares the width and lets go of an earlier partner', () => {
    const a = withDoor(room(4, 3), 1, 1.5);
    const b = withDoor(room(3, 3), 3, 1.5);
    const c = withDoor(room(3, 3), 3, 1.5);
    const sb = { ...b.sketch, openings: b.sketch.openings.map((o) => ({ ...o, width: 0.76, widthMeasured: true })) };
    let all: Record<string, Sketch> = { a: a.sketch, b: sb, c: c.sketch };
    all = { ...all, ...joinDoors(all, { survey: 'a', opening: a.id }, { survey: 'b', opening: b.id }) };
    expect(all.a!.openings[0]!.width).toBe(0.76);
    expect(all.a!.openings[0]!.leadsTo).toEqual({ survey: 'b', opening: b.id });
    expect(all.b!.openings[0]!.leadsTo).toEqual({ survey: 'a', opening: a.id });
    all = { ...all, ...joinDoors(all, { survey: 'a', opening: a.id }, { survey: 'c', opening: c.id }) };
    expect(all.b!.openings[0]!.leadsTo).toBeUndefined();
    expect(all.c!.openings[0]!.leadsTo).toEqual({ survey: 'a', opening: a.id });
    expect(all.c!.openings[0]!.width).toBe(0.76);
    const out = joinDoors(all, { survey: 'a', opening: a.id }, 'outside');
    expect(out.a!.openings[0]!.leadsTo).toBe('outside');
    expect(out.c!.openings[0]!.leadsTo).toBeUndefined();
    expect(joinDoors(all, { survey: 'a', opening: 'nope' }, undefined)).toEqual({});
  });

  it('finds rooms that lie in one another', () => {
    // Hall a with a long room b to the east and a wide room c to the south: b and c cross.
    const a = withDoor(withDoor(room(4, 3), 1, 1.5).sketch, 2, 2).sketch;
    const b = withDoor(room(3, 6), 3, 4.5);
    const c = withDoor(room(6, 3), 0, 3);
    let all: Record<string, Sketch> = { a, b: b.sketch, c: c.sketch };
    all = { ...all, ...joinDoors(all, { survey: 'a', opening: a.openings[0]!.id }, { survey: 'b', opening: b.id }) };
    all = { ...all, ...joinDoors(all, { survey: 'a', opening: a.openings[1]!.id }, { survey: 'c', opening: c.id }) };
    const flat = layout(all, ['a', 'b', 'c']);
    expect(overlaps(all, flat, ['a', 'b', 'c'], 'b')).toEqual(['c']);
    expect(overlaps(all, flat, ['a', 'b', 'c'], 'a')).toEqual([]);
    expect(flatArea(all, ['a', 'b', 'c'])).toBeCloseTo(12 + 18 + 18, 6);
  });

  it('notes doors of a ring that do not meet', () => {
    const a = withDoor(withDoor(room(4, 3), 1, 0.8).sketch, 2, 2).sketch;
    const [a1, a2] = a.openings;
    const b = withDoor(withDoor(room(3, 3), 3, 2.2).sketch, 2, 1.5).sketch;
    const [b1, b2] = b.openings;
    let all: Record<string, Sketch> = { a, b };
    all = { ...all, ...joinDoors(all, { survey: 'a', opening: a1!.id }, { survey: 'b', opening: b1!.id }) };
    all = { ...all, ...joinDoors(all, { survey: 'a', opening: a2!.id }, { survey: 'b', opening: b2!.id }) };
    const flat = layout(all, ['a', 'b']);
    expect(flat.mismatches).toHaveLength(1);
    expect(flat.mismatches[0]!.apart).toBeGreaterThan(1);
  });

  it('exports the joined rooms with a shared door once', () => {
    const { sketches } = pair(3);
    const flat = layout(sketches, ['a', 'b']);
    const h = flatHandoff(sketches, flat, ['a', 'b'], { a: 'Hall', b: 'Bath' })!;
    expect(h.walls).toHaveLength(8);
    expect(h.doors).toHaveLength(1);
    expect(h.doors[0]!.identifier).toBe('r1-door-1');
    expect(h.sections.map((x) => x.displayName)).toEqual(['Hall', 'Bath']);
    expect(new Set(h.walls.map((w) => w.identifier)).size).toBe(8);
    // Room b's first wall centre line lies 0.06 m out of its inner face, in the flat.
    const bWall = h.walls.find((w) => w.identifier === 'r2-wall-1')!;
    expect(bWall.transform[14]).toBeCloseTo(flat.placements.b!.y - 0.06, 5);
    expect(bWall.transform[12]).toBeCloseTo(4.12 + 1.5, 5);
  });

  it('keeps where a door leads when read back', () => {
    const { sketches } = pair(3);
    const back = sanitizeSketch(JSON.parse(JSON.stringify(sketches.a)))!;
    expect(back.openings[0]!.leadsTo).toEqual({ survey: 'b', opening: sketches.b.openings[0]!.id });
    const out = structuredClone(sketches.a);
    out.openings[0]!.leadsTo = 'outside';
    expect(sanitizeSketch(out)!.openings[0]!.leadsTo).toBe('outside');
    const bad = structuredClone(sketches.a) as unknown as { openings: { leadsTo: unknown }[] };
    bad.openings[0]!.leadsTo = { survey: '<x>', opening: 'o1' };
    expect(sanitizeSketch(bad)!.openings[0]!.leadsTo).toBeUndefined();
  });
});
