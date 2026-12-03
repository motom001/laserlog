// Reading a sketch back from stored or imported data.
// Part of the room sketch model (src/sketch/sketch.ts). Pure: no DOM, unit-tested under Node.

import type { Point } from './geometry';
import { SKETCH_VERSION, type Opening, type Sketch, DEFAULT_HEIGHT, parseKey } from './room';
import { DETAILS } from './review';

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** A sketch from stored or imported data, or undefined when it is none. */
export function sanitizeSketch(raw: unknown): Sketch | undefined {
  const o = raw as Partial<Sketch> | null;
  if (!o || typeof o !== 'object' || o.version !== SKETCH_VERSION || !Array.isArray(o.corners)) return undefined;
  const corners = o.corners.filter((p): p is Point => !!p && num(p.x) && num(p.y)).map((p) => ({ x: p.x, y: p.y }));
  if (corners.length < 3 || corners.length !== o.corners.length) return undefined;
  const n = corners.length;
  const walls = corners.map((_, i) => (Array.isArray(o.walls) && num(o.walls[i]) && o.walls[i]! > 0 ? o.walls[i]! : null));
  const derived: Sketch['derived'] = {};
  for (const [k, v] of Object.entries(o.derived ?? {})) {
    if (/^\d+$/.test(k) && Number(k) < n && v && num(v.value) && (v.via === 'diagonal' || v.via === 'indirect')) derived[k] = { via: v.via, value: v.value };
  }
  const rests: Sketch['rests'] = {};
  for (const [k, v] of Object.entries(o.rests ?? {})) if (/^\d+$/.test(k) && Number(k) < n && num(v)) rests[k] = v;
  const openings: Opening[] = [];
  for (const q of Array.isArray(o.openings) ? o.openings : []) {
    if (!q || typeof q.id !== 'string' || !/^[\w-]{1,40}$/.test(q.id) || (q.kind !== 'door' && q.kind !== 'window')) continue;
    if (!num(q.wall) || q.wall < 0 || q.wall >= n || !Number.isInteger(q.wall) || !num(q.at) || !num(q.width) || q.width <= 0) continue;
    const details: Record<string, number> = {};
    for (const d of DETAILS[q.kind]) if (num(q.details?.[d.id])) details[d.id] = q.details[d.id]!;
    const known: Record<string, number> = {};
    for (const d of DETAILS[q.kind]) if (num(q.known?.[d.id]) && q.known[d.id]! > 0) known[d.id] = q.known[d.id]!;
    openings.push({
      id: q.id,
      number: num(q.number) ? q.number : openings.length + 1,
      kind: q.kind,
      wall: q.wall,
      at: q.at,
      width: q.width,
      gapMeasured: q.gapMeasured === true,
      widthMeasured: q.widthMeasured === true,
      lintel: q.lintel === 'segmental' || q.lintel === 'round' ? q.lintel : 'straight',
      detailed: q.detailed === true || Object.keys(details).length > 0,
      details,
      ...(Object.keys(known).length ? { known } : {}),
      ...(q.kind === 'door' && q.leadsTo === 'outside'
        ? { leadsTo: 'outside' as const }
        : q.kind === 'door' && q.leadsTo && typeof q.leadsTo === 'object' && typeof q.leadsTo.survey === 'string' && /^[\w-]{1,60}$/.test(q.leadsTo.survey) && typeof q.leadsTo.opening === 'string' && /^[\w-]{1,40}$/.test(q.leadsTo.opening)
          ? { leadsTo: { survey: q.leadsTo.survey, opening: q.leadsTo.opening } }
          : {}),
    });
  }
  const h = o.height;
  const height: Sketch['height'] = h && num(h.value) && h.value > 0 ? { value: h.value, measured: h.measured === true } : { value: DEFAULT_HEIGHT, measured: false };
  if (h && (h.via === 'diagonal' || h.via === 'indirect')) height.via = h.via;
  if (h && num(h.reference)) height.reference = h.reference;
  const sketch: Sketch = {
    version: SKETCH_VERSION,
    corners,
    walls,
    derived,
    rests,
    openings,
    height,
    later: Array.isArray(o.later) ? o.later.filter((k): k is string => typeof k === 'string' && !!parseKey(k)) : [],
    counter: Math.max(num(o.counter) ? o.counter : 1, ...openings.map((q) => q.number + 1)),
  };
  if (o.diagonal && num(o.diagonal.wall) && o.diagonal.wall < n && num(o.diagonal.value)) sketch.diagonal = { wall: o.diagonal.wall, value: o.diagonal.value };
  if (Array.isArray(o.labels) && o.labels.length === n && o.labels.every((l) => typeof l === 'string' && /^(\d{1,3}[a-z]{0,6}|s\d{1,3}(w|d|d2))$/.test(l))) sketch.labels = [...o.labels];
  if (num(o.shafts) && o.shafts > 0) sketch.shafts = Math.floor(o.shafts);
  if (Array.isArray(o.thicknesses) && o.thicknesses.length === n && o.thicknesses.every((v) => num(v) && v > 0 && v < 2)) sketch.thicknesses = [...o.thicknesses];
  return sketch;
}
