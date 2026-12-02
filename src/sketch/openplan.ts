// A sketch in openPlan3D's handoff format, version 1 (docs/handoff-format-v1.md in
// motom001/openPlan3D): Apple RoomPlan JSON with a few additions. Lengths in metres,
// column-major 4×4 transforms; RoomPlan x is the plan's x, its z the plan's y.
// laserlog sketches the inner faces of a room; openPlan3D keeps walls by their
// centre lines, so every wall moves out by half its thickness.

import { add, intersect, pointInside, scale, type Point } from './geometry';
import { DETAILS, WALL_THICKNESS, corner, direction, openingsOn, outward, thicknessOf, wallLength, type Opening, type Sketch } from './sketch';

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
    const p1 = add(corner(s, before), scale(outward(s, before), thicknessOf(s, before, thickness) / 2));
    const p2 = add(corner(s, i), scale(outward(s, i), thicknessOf(s, i, thickness) / 2));
    return intersect(p1, direction(s, before), p2, direction(s, i)) ?? p2;
  });
}

export function openingHeight(o: Opening): number {
  const h = o.details.revealHeight;
  return h ?? DETAILS[o.kind].find((d) => d.id === 'revealHeight')!.estimate(o);
}
export function sillHeight(o: Opening): number {
  return o.kind === 'door' ? 0 : (o.details.sill ?? o.known?.sill ?? 0.9);
}

export function toHandoff(s: Sketch, name: string, thickness = WALL_THICKNESS): Handoff {
  const height = s.height.value;
  const line = centreLine(s, thickness);
  const n = line.length;
  const walls: HandoffBlock[] = line.map((a, i) => {
    const b = line[(i + 1) % n]!;
    const d = direction(s, i);
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    return { identifier: `wall-${i + 1}`, dimensions: [r6(length), r6(height), thicknessOf(s, i, thickness)], transform: transform(scale(add(a, b), 0.5), d, height / 2), category: { wall: {} }, story: 0 };
  });
  const block = (o: Opening): HandoffBlock => {
    const d = direction(s, o.wall);
    const t = thicknessOf(s, o.wall, thickness);
    const mid = add(add(corner(s, o.wall), scale(d, o.at + o.width / 2)), scale(outward(s, o.wall), t / 2));
    const h = openingHeight(o);
    const sill = sillHeight(o);
    const out: HandoffBlock = {
      identifier: `${o.kind}-${o.number}`,
      parentIdentifier: `wall-${o.wall + 1}`,
      dimensions: [r6(o.width), r6(h), t],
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

/* ---------- a link that opens the sketch in openPlan3D ---------- */
// As DomusVox does it (packages/domusvox-openplan3d/src/link.ts, Apache-2.0) and openPlan3D
// reads it (src/lib/utils/transferLink.ts): <origin>/#/import/v1/<payload>, the payload the
// key-sorted compact JSON, raw DEFLATE, base64url without padding. The fragment never
// reaches a server, so nothing is uploaded.

export const OPENPLAN3D_APP = 'https://app.openplan3d.com';
/** Longest payload openPlan3D takes, in characters; bigger plans go as a file. */
export const LINK_LIMIT = 262_144;

/** JSON with every object's keys in order and no spaces, as openPlan3D writes it. */
export function sortedJson(value: unknown): string {
  const sort = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sort);
    if (v && typeof v === 'object') {
      return Object.fromEntries(
        Object.keys(v)
          .sort()
          .map((k) => [k, sort((v as Record<string, unknown>)[k])]),
      );
    }
    return v;
  };
  return JSON.stringify(sort(value));
}

function base64url(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The link that opens the plan in openPlan3D, or undefined when the browser cannot compress or the plan is too big. */
export async function openPlanLink(plan: Handoff, origin = OPENPLAN3D_APP): Promise<string | undefined> {
  if (typeof CompressionStream === 'undefined') return undefined;
  const bytes = new TextEncoder().encode(sortedJson(plan));
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const payload = base64url(new Uint8Array(await new Response(stream).arrayBuffer()));
  if (payload.length > LINK_LIMIT) return undefined;
  return `${origin.replace(/\/+$/, '')}/#/import/v1/${payload}`;
}

/** The file name openPlan3D gives a plan: `<name>-openplan3d.json`. */
export function openPlanFileName(name: string): string {
  const safe = name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `${safe || 'plan'}-openplan3d.json`;
}
