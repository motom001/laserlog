import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TOLERANCE,
  area,
  centreLine,
  derive,
  detail,
  detailMeasures,
  helps,
  indirect,
  key,
  later,
  moveOpening,
  newSketch,
  next,
  placeOpening,
  placeOpeningAnywhere,
  placeShaft,
  shaftPart,
  wallLabel,
  recognise,
  fitToSize,
  record,
  recordDiagonal,
  removeOpening,
  review,
  sanitizeSketch,
  setLintel,
  toHandoff,
  openPlanLink,
  openPlanFileName,
  sortedJson,
  wallLength,
  type Point,
  type Sketch,
} from '../src/sketch';

/** A wobbly hand-drawn stroke through the given corners, back to the start. */
function stroke(corners: [number, number][], wobble = 0.05): Point[] {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * wobble;
  const pts: Point[] = [];
  const path = [...corners, corners[0]!];
  for (let k = 0; k < path.length - 1; k++) {
    const [ax, ay] = path[k]!;
    const [bx, by] = path[k + 1]!;
    for (let t = 0; t < 1; t += 0.05) pts.push({ x: ax + (bx - ax) * t + rnd(), y: ay + (by - ay) * t + rnd() });
  }
  pts.push({ x: corners[0]![0] + 0.1, y: corners[0]![1] + 0.08 });
  return pts;
}

const room = (w = 4, d = 3): Sketch => newSketch(recognise(stroke([[0, 0], [w, 0.1], [w - 0.05, d], [0.08, d - 0.1]]))!);
const state = (s: Sketch, k: string) => review(s).measures.find((m) => m.key === k)?.state;
const value = (s: Sketch, k: string) => review(s).measures.find((m) => m.key === k)?.value;

describe('recognising a hand-drawn room', () => {
  it('turns a wobbly rectangle into four straight walls', () => {
    const r = recognise(stroke([[0, 0], [4.2, 0.15], [4.1, 3.1], [-0.1, 2.9]]))!;
    expect(r.corners).toHaveLength(4);
    expect(r.slanted).toBe(0);
    const s = newSketch(r);
    for (let i = 0; i < 4; i++) {
      const a = s.corners[i]!;
      const b = s.corners[(i + 1) % 4]!;
      expect(a.x === b.x || a.y === b.y).toBe(true);
    }
    expect(area(s)).toBeGreaterThan(11);
  });

  it('recognises an L shape with six walls', () => {
    const r = recognise(stroke([[0, 0], [5, 0.2], [4.9, 2], [2.6, 2.1], [2.5, 4], [0.1, 3.9]]))!;
    expect(r.corners).toHaveLength(6);
    expect(r.slanted).toBe(0);
  });

  it('keeps a clearly slanted wall slanted', () => {
    const r = recognise(stroke([[0, 0], [4, 0], [4, 2], [2.5, 3.8], [0, 3.8]]))!;
    expect(r.slanted).toBe(1);
    expect(r.corners).toHaveLength(5);
  });

  it('runs clockwise on the plan whichever way it was drawn', () => {
    const a = recognise(stroke([[0, 0], [0, 3], [4, 3], [4, 0]]))!;
    const s = newSketch(a);
    expect(s.corners[0]!.x).toBeLessThanOrEqual(s.corners[1]!.x + 4);
    // positive signed area: out of the room is left of each wall
    const sum = s.corners.reduce((acc, p, i) => {
      const q = s.corners[(i + 1) % 4]!;
      return acc + p.x * q.y - q.x * p.y;
    }, 0);
    expect(sum).toBeGreaterThan(0);
  });

  it('refuses a scribble or a dot', () => {
    expect(recognise([{ x: 0, y: 0 }, { x: 0.1, y: 0.1 }, { x: 0.2, y: 0 }, { x: 0.1, y: 0.05 }])).toBeUndefined();
    expect(recognise(stroke([[0, 0], [5, 0]], 0.01))).toBeUndefined();
  });
});

describe('measuring wall by wall', () => {
  it('starts estimated, then the measured wall changes the sketch', () => {
    const s = room();
    expect(state(s, key.wall(0))).toBe('estimated');
    const m = record(s, key.wall(0), 4.37);
    expect(wallLength(m, 0)).toBeCloseTo(4.37, 6);
    expect(state(m, key.wall(0))).toBe('measured');
    // the opposite wall of a rectangle follows
    expect(state(m, key.wall(2))).toBe('calculated');
    expect(value(m, key.wall(2))).toBeCloseTo(4.37, 6);
    expect(review(m).sure).toBe(false);
  });

  it('a check measurement does not move the sketch and shows its deviation', () => {
    let s = record(room(), key.wall(0), 4.37);
    s = record(s, key.wall(1), 3.02);
    const before = JSON.stringify(s.corners);
    const ok = record(s, key.wall(2), 4.372);
    expect(JSON.stringify(ok.corners)).toBe(before);
    expect(state(ok, key.wall(2))).toBe('measured');
    const small = record(s, key.wall(2), 4.378);
    expect(state(small, key.wall(2))).toBe('tolerance');
    expect(review(small).problems[0]).toMatchObject({ severity: 'tolerance', code: 'wall', wall: 2 });
    const big = record(s, key.wall(2), 4.54);
    expect(state(big, key.wall(2))).toBe('conflict');
    expect(review(big).problems[0]!.deviation).toBeCloseTo(0.17, 6);
  });

  it('a tolerance can grow with the length', () => {
    let s = record(room(), key.wall(0), 4.37);
    s = record(s, key.wall(2), 4.383);
    expect(review(s, { base: 0.01, perMetre: 0 }).measures.find((m) => m.key === key.wall(2))!.state).toBe('conflict');
    expect(review(s, { base: 0.01, perMetre: 0.001 }).measures.find((m) => m.key === key.wall(2))!.state).toBe('tolerance');
  });

  it('measures the room height', () => {
    const s = record(room(), key.height, 2.48);
    expect(state(s, key.height)).toBe('measured');
    expect(s.height.value).toBe(2.48);
  });

  it('ignores nonsense', () => {
    const s = room();
    expect(record(s, key.wall(0), -1)).toBe(s);
    expect(record(s, 'nothing', 3)).toBe(s);
    expect(record(s, key.wall(9), 3)).toBe(s);
  });
});

describe('doors and windows', () => {
  it('sit in a wall, make a chain and can be moved and removed', () => {
    const placed = placeOpening(room(), 'window', 0, 2)!;
    expect(placed).toBeDefined();
    let s = placed.sketch;
    const w = s.openings[0]!;
    expect(w.number).toBe(1);
    expect(w.at).toBeCloseTo(2 - 0.8 / 2, 2);
    const chain = review(s).measures.filter((m) => m.wall === 0 && m.kind !== 'wall');
    expect(chain.map((m) => m.kind)).toEqual(['gap', 'width', 'rest']);
    s = record(s, key.gap(w.id), 1.2);
    s = record(s, key.width(w.id), 1.01);
    expect(s.openings[0]!.at).toBe(1.2);
    s = moveOpening(s, w.id, 0.2);
    expect(s.openings[0]!.at).toBe(0);
    expect(s.openings[0]!.gapMeasured).toBe(false);
    s = removeOpening(s, w.id);
    expect(s.openings).toHaveLength(0);
  });

  it('refuses an opening where there is no room', () => {
    const s = placeOpening(room(), 'door', 0, 1)!.sketch;
    expect(placeOpening(s, 'window', 0, 1.2)).toBeUndefined();
  });

  it('puts a second window in the free stretch, and grows a small drawing so it fits', () => {
    let s = placeOpening(room(), 'door', 0, 1)!.sketch;
    const beside = placeOpeningAnywhere(s, 'window', 0, 1.2)!;
    expect(beside.grown).toBe(false);
    expect(beside.sketch.openings[1]!.at).toBeGreaterThanOrEqual(s.openings[0]!.at + s.openings[0]!.width + 0.1);

    const small = room(1.6, 1.4);
    s = placeOpeningAnywhere(small, 'window', 0, 0.8)!.sketch;
    const two = placeOpeningAnywhere(s, 'window', 0, 0.8)!;
    expect(two.grown).toBe(true);
    expect(two.sketch.openings).toHaveLength(2);
    expect(wallLength(two.sketch, 0)).toBeGreaterThan(2 * 0.8 + 0.3);
    expect(review(two.sketch).problems.some((p) => p.code === 'overfull')).toBe(false);

    // Once something is measured, the drawing stays as it is.
    const measured = record(s, key.wall(1), 1.4);
    expect(placeOpeningAnywhere(measured, 'window', 0, 0.8)).toBeUndefined();
  });

  it('flags openings longer than their wall', () => {
    let s = placeOpening(room(), 'door', 1, 1.5)!.sketch;
    const id = s.openings[0]!.id;
    s = record(s, key.width(id), 5);
    expect(review(s).problems.some((p) => p.code === 'overfull')).toBe(true);
  });

  it('a measured rest makes the wall calculated', () => {
    let s = placeOpening(room(), 'door', 0, 1.5)!.sketch;
    const id = s.openings[0]!.id;
    s = record(s, key.gap(id), 0.5);
    s = record(s, key.width(id), 0.9);
    s = record(s, key.rest(0), 2.5);
    expect(wallLength(s, 0)).toBeCloseTo(3.9, 6);
    expect(state(s, key.wall(0))).toBe('calculated');
  });

  it('measures a window in detail and checks inner against outer', () => {
    let s = placeOpening(room(), 'window', 0, 2)!.sketch;
    const id = s.openings[0]!.id;
    s = detail(s, id);
    expect(review(s).measures.some((m) => m.key === key.detail(id, 'sill'))).toBe(true);
    s = record(s, key.detail(id, 'frameWidth'), 1.1);
    s = record(s, key.detail(id, 'glassWidth'), 1.15);
    expect(state(s, key.detail(id, 'glassWidth'))).toBe('conflict');
    expect(review(s).problems.some((p) => p.code === 'nested' && p.inner === 'glassWidth')).toBe(true);
    // the reveal width is the opening's width
    s = record(s, key.detail(id, 'revealWidth'), 1.2);
    expect(s.openings[0]!.width).toBe(1.2);
    expect(detailMeasures(s.openings[0]!).some((m) => m.detail!.id === 'rise')).toBe(false);
    s = setLintel(s, id, 'round');
    expect(detailMeasures(s.openings[0]!).find((m) => m.detail!.id === 'rise')).toMatchObject({ state: 'calculated', value: 0.6 });
    expect(next(s, key.detail(id, 'revealWidth'))).toBe(key.detail(id, 'revealHeight'));
  });

  it('door details: clear width inside reveal inside frame', () => {
    let s = placeOpening(room(), 'door', 1, 1.5)!.sketch;
    const id = s.openings[0]!.id;
    s = detail(s, id);
    const ids = detailMeasures(s.openings[0]!).map((m) => m.detail!.id);
    expect(ids).toEqual(['revealWidth', 'frameWidth', 'clearWidth', 'revealHeight', 'frameHeight', 'clearHeight', 'wallThickness']);
  });
});

describe('guidance round the room', () => {
  it('goes wall, its openings, the next wall, then height, then checks', () => {
    let s = placeOpening(room(), 'door', 1, 1.5)!.sketch;
    const id = s.openings[0]!.id;
    expect(next(s, undefined)).toBe(key.wall(0));
    s = record(s, key.wall(0), 4.1);
    expect(next(s, key.wall(0))).toBe(key.wall(1));
    s = record(s, key.wall(1), 3);
    expect(next(s, key.wall(1))).toBe(key.gap(id));
    s = record(s, key.gap(id), 0.8);
    s = record(s, key.width(id), 0.9);
    // the rest and walls 2, 3 are calculated now; the height is still open
    expect(next(s, key.width(id))).toBe(key.height);
    s = record(s, key.height, 2.5);
    // then the calculated ones as checks, round the room again
    expect(next(s, key.height)).toBe(key.rest(1));
    expect(next(s, key.height, DEFAULT_TOLERANCE, { checks: false })).toBeUndefined();
  });

  it('comes back to measures put off at the end', () => {
    let s = later(room(), key.height);
    expect(next(s, undefined)).toBe(key.wall(0));
    s = record(s, key.wall(0), 4);
    s = record(s, key.wall(1), 3);
    expect(next(s, key.wall(1))).toBe(key.height);
    s = record(s, key.height, 2.5);
    expect(s.later).toEqual([]);
  });
});

describe("can't reach it", () => {
  it('offers only what fits', () => {
    const s = room();
    expect(helps(s, key.wall(0))).toEqual(['parts', 'diagonal', 'opposite', 'indirect', 'later']);
    expect(helps(s, key.height)).toEqual(['parts', 'indirect', 'later']);
    const m = record(s, key.wall(0), 4);
    expect(helps(m, key.wall(0))).toEqual(['parts', 'diagonal', 'opposite', 'indirect']);
  });

  it('works out a wall from a diagonal, or checks the corner', () => {
    let s = room();
    expect(recordDiagonal(s, 0, 5).outcome).toBe('needNeighbour');
    s = record(s, key.wall(1), 3);
    const d = recordDiagonal(s, 0, 5);
    expect(d.outcome).toBe('derived');
    expect(wallLength(d.sketch, 0)).toBeCloseTo(4, 6);
    expect(state(d.sketch, key.wall(0))).toBe('calculated');
    expect(review(d.sketch).measures.find((m) => m.key === key.wall(0))!.via).toBe('diagonal');
    const c = recordDiagonal(record(s, key.wall(0), 4), 0, 5.04);
    expect(c.outcome).toBe('checked');
    expect(review(c.sketch).problems).toContainEqual(expect.objectContaining({ code: 'diagonal', severity: 'conflict' }));
    expect(recordDiagonal(s, 0, 2).outcome).toBe('tooShort');
  });

  it('works out a length indirectly', () => {
    expect(indirect(5, 3)).toBeCloseTo(4, 9);
    expect(indirect(3, 5)).toBeUndefined();
    const s = derive(room(), key.height, 2.6, 'indirect');
    expect(state(s, key.height)).toBe('calculated');
    const checked = record(s, key.height, 2.64);
    expect(review(checked).problems[0]).toMatchObject({ code: 'height', severity: 'conflict' });
  });
});

describe('stored and exported', () => {
  it('reads back what it wrote and drops garbage', () => {
    let s = placeOpening(room(), 'window', 0, 2)!.sketch;
    s = record(s, key.wall(0), 4.2);
    s = detail(s, s.openings[0]!.id);
    s = later(s, key.wall(1));
    expect(sanitizeSketch(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(sanitizeSketch(null)).toBeUndefined();
    expect(sanitizeSketch({ version: 1, corners: [{ x: 0, y: 0 }] })).toBeUndefined();
    const bad = sanitizeSketch({ ...s, openings: [{ id: '<x>', kind: 'door', wall: 0, at: 1, width: 1 }], walls: ['a'] })!;
    expect(bad.openings).toHaveLength(0);
    expect(bad.walls[0]).toBeNull();
  });

  it('hands openPlan3D walls on their centre lines', () => {
    let s = record(room(4, 3), key.wall(0), 4);
    s = record(s, key.wall(1), 3);
    s = placeOpening(s, 'window', 0, 2)!.sketch;
    const h = toHandoff(s, 'Kitchen');
    expect(h.walls).toHaveLength(4);
    // a 4 × 3 room with 12 cm walls: centre lines 4.12 × 3.12
    expect(h.walls.map((w) => w.dimensions[0]).sort((a, b) => a - b)).toEqual([3.12, 3.12, 4.12, 4.12]);
    expect(h.windows[0]).toMatchObject({ parentIdentifier: 'wall-1', sillHeight: 0.9, category: { window: {} } });
    for (const b of [...h.walls, ...h.windows]) {
      expect(b.transform).toHaveLength(16);
      expect(b.transform.every(Number.isFinite)).toBe(true);
    }
    expect(h.sections[0]).toMatchObject({ displayName: 'Kitchen' });
    expect(centreLine(s)).toHaveLength(4);
  });
});

describe('measuring a check again', () => {
  it('keeps the plan and only shows the new deviation', () => {
    let s = room();
    s = record(s, key.wall(0), 4.2);
    s = record(s, key.wall(1), 3.1);
    const before = structuredClone(s.corners);
    s = record(s, key.wall(2), 4.21);
    s = record(s, key.wall(2), 4.5);
    expect(s.corners).toEqual(before);
    const r2 = review(s);
    expect(r2.measures.find((m) => m.key === key.wall(2))!.state).toBe('conflict');
    expect(r2.measures.find((m) => m.key === key.wall(0))!.state).toBe('measured');
  });
});

describe('opening in openPlan3D', () => {
  it('builds a link openPlan3D can read back', async () => {
    const plan = toHandoff(room(), 'Küche');
    const link = (await openPlanLink(plan))!;
    expect(link.startsWith('https://app.openplan3d.com/#/import/v1/')).toBe(true);
    const payload = link.split('/import/v1/')[1]!;
    const bytes = Uint8Array.from(atob(payload.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const json = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    expect(json).toBe(sortedJson(plan));
    expect(JSON.parse(json).walls).toHaveLength(4);
  });
  it('names the file as openPlan3D does', () => {
    expect(openPlanFileName('Küche 1')).toBe('K-che-1-openplan3d.json');
    expect(openPlanFileName('')).toBe('plan-openplan3d.json');
  });
});

describe('a shaft set into a wall', () => {
  it('splits the wall around it, keeps what was measured elsewhere, and moves openings along', () => {
    let s = record(record(room(), key.wall(0), 4), key.wall(1), 3);
    s = placeOpening(s, 'window', 0, 3.2)!.sketch;
    const before = area(s);
    const r = placeShaft(s, 0, 1.5);
    if (!r || typeof r === 'string') throw new Error('no shaft');
    const t = r.sketch;
    expect(t.corners).toHaveLength(8);
    expect(t.corners.map((_, i) => wallLabel(t, i))).toEqual(['1a', 's1d', 's1w', 's1d2', '1b', '2', '3', '4']);
    expect(r.first).toBe(1);
    expect(area(t)).toBeCloseTo(before - 0.6 * 0.45, 6);
    // The split wall is open again; wall 2 keeps its value under its new index.
    expect(t.walls[0]).toBeNull();
    expect(t.walls[4]).toBeNull();
    expect(t.walls[5]).toBe(3);
    // The window moved with its piece of the wall and stays where it was in the room.
    const w = t.openings[0]!;
    expect(w.wall).toBe(4);
    expect(w.at).toBeCloseTo(s.openings[0]!.at - 1.2 - 0.6, 6);
    // Shaft width and depth are measured like any wall.
    const m = record(t, key.wall(2), 0.8);
    expect(wallLength(m, 2)).toBeCloseTo(0.8, 6);
    expect(review(m).measures.find((x) => x.key === key.wall(2))?.state).toBe('measured');
    expect(shaftPart('s1d2')).toEqual({ shaft: 1, part: 'depth2' });
    expect(shaftPart('2a')).toBeUndefined();
  });

  it('goes into the corner when dropped near one', () => {
    const r = placeShaft(room(), 0, 0.2);
    if (!r || typeof r === 'string') throw new Error('no shaft');
    expect(r.sketch.corners).toHaveLength(6);
    expect(r.sketch.corners.map((_, i) => wallLabel(r.sketch, i))).toEqual(['s1w', 's1d', '1', '2', '3', '4']);
    expect(area(r.sketch)).toBeCloseTo(area(room()) - 0.6 * 0.45, 6);
    const e = placeShaft(room(), 0, 3.9);
    if (!e || typeof e === 'string') throw new Error('no shaft');
    expect(e.sketch.corners.map((_, i) => wallLabel(e.sketch, i))).toEqual(['1', 's1d', 's1w', '2', '3', '4']);
  });

  it('refuses where a door is in the way, and reads back what it wrote', () => {
    const d = placeOpening(room(), 'door', 0, 2)!.sketch;
    expect(placeShaft(d, 0, 2)).toBe('blocked');
    const r = placeShaft(room(), 1, 1.5);
    if (!r || typeof r === 'string') throw new Error('no shaft');
    const back = sanitizeSketch(JSON.parse(JSON.stringify(r.sketch)));
    expect(back?.labels).toEqual(r.sketch.labels);
    expect(back?.shafts).toBe(1);
    expect(sanitizeSketch({ ...r.sketch, labels: ['<b>'] })?.labels).toBeUndefined();
  });
});

describe('a rough size typed before drawing (#48)', () => {
  const box = (cs: { x: number; y: number }[]) => [Math.max(...cs.map((p) => p.x)) - Math.min(...cs.map((p) => p.x)), Math.max(...cs.map((p) => p.y)) - Math.min(...cs.map((p) => p.y))];
  const drawn = { corners: [{ x: 1, y: 1 }, { x: 4, y: 1 }, { x: 4, y: 3 }, { x: 1, y: 3 }], slanted: 0 };

  it('gives the longer side the larger value, whichever is typed first', () => {
    expect(box(fitToSize(drawn, 4, 6).corners)).toEqual([6, 4]);
    expect(box(fitToSize(drawn, 6, 4).corners)).toEqual([6, 4]);
    expect(fitToSize(drawn, 6, 4).corners[0]).toEqual({ x: 1, y: 1 });
  });

  it('takes one value as the longest side and keeps the proportions', () => {
    expect(box(fitToSize(drawn, 7.5, null).corners)).toEqual([7.5, 5]);
  });

  it('keeps an L shape an L shape', () => {
    const l = { corners: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 2 }, { x: 2, y: 2 }, { x: 2, y: 4 }, { x: 0, y: 4 }], slanted: 0 };
    const f = fitToSize(l, 8, 6).corners;
    expect(box(f)).toEqual([8, 6]);
    expect(f[3]).toEqual({ x: 4, y: 3 });
  });
});
