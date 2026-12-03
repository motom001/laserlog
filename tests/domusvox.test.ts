import { describe, expect, it } from 'vitest';
import {
  FROM_DOMUSVOX,
  floorForDomusVox,
  looseRooms,
  layout,
  openingHeight,
  place,
  readTrip,
  roomsFromTrip,
  safeReturn,
  sanitizeLink,
  sanitizeSketch,
  sillHeight,
  tripFromLink,
  tripLink,
  wallLength,
  type HandoffBlock,
  type RoundTrip,
} from '../src/sketch';

/** A block of the plan: middle (x, y), along (dx, dy), size [length, height, thickness]. */
function block(id: string, [x, y]: [number, number], [dx, dy]: [number, number], size: [number, number, number], extra: Partial<HandoffBlock> = {}): HandoffBlock {
  return { identifier: id, dimensions: size, transform: [dx, 0, dy, 0, 0, 1, 0, 0, -dy, 0, dx, 0, x, size[1] / 2, y, 1], story: 0, category: {}, ...extra };
}

/**
 * As DomusVox sends it (made up): kitchen 4 × 3 and bath 2.5 × 3 inside, side by side,
 * walls 12 cm on their centre lines, a door between them, a window in the kitchen.
 */
function trip(): RoundTrip {
  const H = 2.6;
  return {
    domusvoxRoundTrip: 1,
    home: { id: 'h-test', name: 'Test home' },
    floor: { level: 0, name: 'Ground floor' },
    returnTo: 'http://nas.local:8080/plan-editor.html',
    rooms: [
      { id: 'kitchen', section: 0, outline: [[0, 0], [4.12, 0], [4.12, 3.12], [0, 3.12]] },
      { id: 'bath', section: 1, outline: [[4.12, 0], [6.74, 0], [6.74, 3.12], [4.12, 3.12]] },
    ],
    plan: {
      walls: [
        block('w1', [3.37, 0], [1, 0], [6.74, H, 0.12]),
        block('w2', [6.74, 1.56], [0, 1], [3.12, H, 0.12]),
        block('w3', [3.37, 3.12], [-1, 0], [6.74, H, 0.12]),
        block('w4', [0, 1.56], [0, -1], [3.12, H, 0.12]),
        block('w5', [4.12, 1.56], [0, 1], [3.12, H, 0.12]),
      ],
      doors: [block('d1', [4.12, 1.5], [0, 1], [0.885, 2.01, 0.12], { parentIdentifier: 'w5' })],
      windows: [block('win1', [2, 0], [1, 0], [1.2, 1.3, 0.12], { parentIdentifier: 'w1', sillHeight: 0.85 })],
      sections: [{ displayName: 'Kitchen' }, { displayName: 'Bath' }],
      defaults: { ceilingHeight: H },
    },
  };
}

describe('a floor from DomusVox (#51)', () => {
  it('makes one room per DomusVox room, on the inner faces, with doors joined', () => {
    const rooms = roomsFromTrip(trip(), (i) => `s${i}`);
    expect(rooms.map((r) => [r.domusvoxId, r.name])).toEqual([
      ['kitchen', 'Kitchen'],
      ['bath', 'Bath'],
    ]);
    const [kitchen, bath] = rooms.map((r) => r.sketch) as [NonNullable<(typeof rooms)[0]>['sketch'], NonNullable<(typeof rooms)[0]>['sketch']];
    expect(kitchen.corners).toEqual([
      { x: 0.06, y: 0.06 },
      { x: 4.06, y: 0.06 },
      { x: 4.06, y: 3.06 },
      { x: 0.06, y: 3.06 },
    ]);
    expect(wallLength(bath, 0)).toBeCloseTo(2.5, 6);
    expect(kitchen.height).toEqual({ value: 2.6, measured: false });
    expect(kitchen.walls.every((w) => w === null)).toBe(true);

    const window = kitchen.openings.find((o) => o.kind === 'window')!;
    expect(window).toMatchObject({ wall: 0, width: 1.2, widthMeasured: false, details: {} });
    expect(window.at).toBeCloseTo(1.34, 6);
    expect(openingHeight(window)).toBe(1.3);
    expect(sillHeight(window)).toBe(0.85);

    const door = kitchen.openings.find((o) => o.kind === 'door')!;
    const other = bath.openings.find((o) => o.kind === 'door')!;
    expect(door.wall).toBe(1);
    expect(other.wall).toBe(3);
    expect(door.leadsTo).toEqual({ survey: 's1', opening: other.id });
    expect(other.leadsTo).toEqual({ survey: 's0', opening: door.id });
    expect(openingHeight(door)).toBe(2.01);
  });

  it('lays the rooms door to door where DomusVox had them', () => {
    const [kitchen, bath] = roomsFromTrip(trip(), (i) => `s${i}`).map((r) => r.sketch);
    const flat = layout({ s0: kitchen, s1: bath }, ['s0', 's1']);
    expect(flat.mismatches).toEqual([]);
    const corner = place(flat.placements.s1!, bath!.corners[0]!);
    expect(corner.x).toBeCloseTo(4.18, 3);
    expect(corner.y).toBeCloseTo(0.06, 3);
  });

  it('keeps known values when stored, and never as measured', () => {
    const [kitchen] = roomsFromTrip(trip(), (i) => `s${i}`).map((r) => r.sketch);
    const back = sanitizeSketch(JSON.parse(JSON.stringify(kitchen)))!;
    expect(back.openings.find((o) => o.kind === 'window')?.known).toEqual({ revealHeight: 1.3, sill: 0.85 });
    expect(back.openings.every((o) => !o.detailed)).toBe(true);
  });

  it('reads the link DomusVox makes and refuses anything else', async () => {
    const link = (await tripLink(trip(), 'https://app.laserlog.de/', FROM_DOMUSVOX))!;
    expect(link.startsWith('https://app.laserlog.de/#/domusvox/v1/')).toBe(true);
    const read = await tripFromLink(link);
    expect(read?.rooms.map((r) => r.id)).toEqual(['kitchen', 'bath']);
    expect(await tripFromLink('https://app.laserlog.de/#/domusvox/v1/broken')).toBeUndefined();
    expect(await tripFromLink('https://app.laserlog.de/#measure')).toBeUndefined();
    expect(readTrip({ ...trip(), domusvoxRoundTrip: 2 })).toBeUndefined();
  });

  it('only goes back to http and https', () => {
    expect(safeReturn('http://nas.local:8080/plan-editor.html')).toBe('http://nas.local:8080/plan-editor.html');
    expect(safeReturn('javascript:alert(1)')).toBeUndefined();
    expect(safeReturn('data:text/html,hi')).toBeUndefined();
    expect(sanitizeLink({ ...trip(), returnTo: 'javascript:alert(1)' })?.returnTo).toBeUndefined();
    expect(sanitizeLink({ home: { id: '' }, floor: { level: 0, name: '' } })).toBeUndefined();
  });
});

describe('the measured floor back to DomusVox (#52)', () => {
  const link = sanitizeLink(trip())!;
  const ends = (b: HandoffBlock) => {
    const t = b.transform;
    const h = b.dimensions[0] / 2;
    return [
      [t[12]! - t[0]! * h, t[14]! - t[2]! * h],
      [t[12]! + t[0]! * h, t[14]! + t[2]! * h],
    ].map(([x, y]) => `${x!.toFixed(3)},${y!.toFixed(3)}`);
  };

  it('gives back the same walls when nothing changed, with ids and the floor', () => {
    const rooms = roomsFromTrip(trip(), (i) => `s${i}`).map((r, i) => ({ id: `s${i}`, name: r.name, sketch: r.sketch, domusvoxRoom: r.domusvoxId }));
    const back = floorForDomusVox(link, rooms);
    expect(back).toMatchObject({ domusvoxRoundTrip: 1, home: { id: 'h-test' }, floor: { level: 0 } });
    expect(back.returnTo).toBeUndefined();
    expect(back.rooms).toEqual([
      { id: 'kitchen', section: 0 },
      { id: 'bath', section: 1 },
    ]);
    expect(back.plan.sections?.map((s) => s.displayName)).toEqual(['Kitchen', 'Bath']);
    const corners = new Set(back.plan.walls!.flatMap(ends));
    for (const c of ['0.000,0.000', '4.120,0.000', '4.120,3.120', '0.000,3.120', '6.740,0.000', '6.740,3.120']) expect(corners).toContain(c);
    expect(back.plan.doors).toHaveLength(1);
    expect(back.plan.windows?.[0]).toMatchObject({ sillHeight: 0.85, dimensions: [1.2, 1.3, 0.12] });
    expect(back.laserlog.rooms[0]).toMatchObject({ room: 'kitchen', height: 'estimated', walls: ['estimated', 'estimated', 'estimated', 'estimated'] });
  });

  it('takes the measures, says which are measured, and sends new rooms without an id', () => {
    const made = roomsFromTrip(trip(), (i) => `s${i}`);
    const kitchen = structuredClone(made[0]!.sketch);
    kitchen.walls[0] = 4.12;
    kitchen.corners[1]!.x = kitchen.corners[2]!.x = 0.06 + 4.12;
    const loose = { id: 'new', name: 'Store', sketch: structuredClone(made[1]!.sketch) };
    loose.sketch.openings = [];
    const rooms = [
      { id: 's0', name: 'Kitchen', sketch: kitchen, domusvoxRoom: 'kitchen' },
      { id: 's1', name: 'Bath', sketch: made[1]!.sketch, domusvoxRoom: 'bath' },
      loose,
    ];
    const back = floorForDomusVox(link, rooms);
    expect(back.rooms.map((r) => r.id)).toEqual(['kitchen', 'bath']);
    expect(back.plan.sections).toHaveLength(3);
    expect(back.laserlog.rooms[0]!.walls[0]).toBe('measured');
    expect(looseRooms(rooms).map((r) => r.id)).toEqual(['new']);
  });
});
