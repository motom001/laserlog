// A sketch in openPlan3D's handoff format, version 1 (docs/handoff-format-v1.md in
// motom001/openPlan3D): Apple RoomPlan JSON with a few additions. Lengths in metres,
// column-major 4×4 transforms; RoomPlan x is the plan's x, its z the plan's y.
// laserlog sketches the inner faces of a room; openPlan3D keeps walls by their
// centre lines, so every wall moves out by half its thickness.

import { add, intersect, pointInside, scale, type Point } from './geometry';
import { DETAILS, WALL_THICKNESS, corner, direction, openingsOn, outward, wallLength, type Opening, type Sketch } from './sketch';

export interface HandoffBlock {
  identifier: string;
  parentIdentifier?: string;
  dimensions: [number, number, number];
  transform: number[];
  story: number;
  category: Record<string, Record<string, never>>;
  style?: string;
  sillHeight?: number;
}
export interface Handoff {
  openplanHandoffVersion: 1;
  openplanPrepared: true;
  walls: HandoffBlock[];
  doors: HandoffBlock[];
  windows: HandoffBlock[];
  openings: HandoffBlock[];
  objects: HandoffBlock[];
  sections: { label: string; displayName: string; center: [number, number, number]; story: number }[];
  stories: { index: number; name: string }[];
  defaults: { ceilingHeight: number };
}

const r6 = (v: number): number => Math.round(v * 1e6) / 1e6 + 0;

/** Placed at `c` on the plan, `y` above the floor, its local x along `d`. */
function transform(c: Point, d: Point, y: number): number[] {
  return [d.x, 0, d.y, 0, 0, 1, 0, 0, -d.y, 0, d.x, 0, c.x, y, c.y, 1].map(r6);
}

/** The corners of the wall centre lines. */
export function centreLine(s: Sketch, thickness = WALL_THICKNESS): Point[] {
  const n = s.corners.length;
  return s.corners.map((_, i) => {
    const before = (i - 1 + n) % n;
    const p1 = add(corner(s, before), scale(outward(s, before), thickness / 2));
    const p2 = add(corner(s, i), scale(outward(s, i), thickness / 2));
    return intersect(p1, direction(s, before), p2, direction(s, i)) ?? p2;
  });
}

export function openingHeight(o: Opening): number {
  const h = o.details.revealHeight;
  return h ?? DETAILS[o.kind].find((d) => d.id === 'revealHeight')!.estimate(o);
}
export function sillHeight(o: Opening): number {
  return o.kind === 'door' ? 0 : (o.details.sill ?? 0.9);
}

export function toHandoff(s: Sketch, name: string, thickness = WALL_THICKNESS): Handoff {
  const height = s.height.value;
  const line = centreLine(s, thickness);
  const n = line.length;
  const walls: HandoffBlock[] = line.map((a, i) => {
    const b = line[(i + 1) % n]!;
    const d = direction(s, i);
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    return { identifier: `wall-${i + 1}`, dimensions: [r6(length), r6(height), thickness], transform: transform(scale(add(a, b), 0.5), d, height / 2), category: { wall: {} }, story: 0 };
  });
  const block = (o: Opening): HandoffBlock => {
    const d = direction(s, o.wall);
    const mid = add(add(corner(s, o.wall), scale(d, o.at + o.width / 2)), scale(outward(s, o.wall), thickness / 2));
    const h = openingHeight(o);
    const sill = sillHeight(o);
    const out: HandoffBlock = {
      identifier: `${o.kind}-${o.number}`,
      parentIdentifier: `wall-${o.wall + 1}`,
      dimensions: [r6(o.width), r6(h), thickness],
      transform: transform(mid, d, sill + h / 2),
      category: { [o.kind]: {} },
      story: 0,
    };
    if (o.kind === 'window') {
      out.style = 'fixed';
      out.sillHeight = r6(sill);
    } else out.style = 'single';
    return out;
  };
  // Order the openings along each wall so the output does not depend on placing order.
  const ordered = s.corners.flatMap((_, i) => openingsOn(s, i));
  const c = pointInside(s.corners);
  return {
    openplanHandoffVersion: 1,
    openplanPrepared: true,
    walls,
    doors: ordered.filter((o) => o.kind === 'door').map(block),
    windows: ordered.filter((o) => o.kind === 'window').map(block),
    openings: [],
    objects: [],
    sections: [{ label: 'unidentified', displayName: name, center: [r6(c.x), 0, r6(c.y)], story: 0 }],
    stories: [{ index: 0, name: '' }],
    defaults: { ceilingHeight: r6(height) },
  };
}

/** Clear wall lengths as laserlog measures them (for checks against the export). */
export const clearLengths = (s: Sketch): number[] => s.corners.map((_, i) => wallLength(s, i));
