// The flat (the rooms joined door to door) and the words for what the sketch shows: numbers,
// walls, windows and doors, problems.
// Part of the room sketch (sketchview.ts); `ctx` holds the shared state and the other parts (sketchctx.ts).

import {
  shaftPart,
  wallLabel,
  layout,
  joined,
  partner,
  place as placeIn,
  unplace,
  type Measure,
  type Opening,
  type OpeningKind,
  type Point,
  type Problem,
  type Sketch,
  type State,
} from '../sketch';
import { type SketchNames, DETAIL_TEXT, GROUP_TEXT, type Ctx, type FlatNow } from './sketchctx';

export function sketchNames(ctx: Ctx): SketchNames {
  const { host } = ctx;
  const { t } = host;
  function flatNow(): FlatNow {
    const rooms = host.rooms();
    const cur = host.current();
    const order = rooms.map((r) => r.id);
    const all: Record<string, Sketch | undefined> = Object.fromEntries(rooms.map((r) => [r.id, r.sketch]));
    all[cur] = ctx.sketch();
    const flat = layout(all, order);
    return { cur, rooms, all, flat, group: all[cur] ? joined(flat, order, cur).filter((id) => all[id]) : [] };
  }
  const roomName = (id: string) => ctx.F?.rooms.find((r) => r.id === id)?.name ?? '?';
  /** The other rooms of the flat, in this room's own drawing. */
  function neighbours(): { id: string; sketch: Sketch; corners: Point[]; here: (q: Point) => Point }[] {
    const P = ctx.F?.flat.placements[ctx.F.cur];
    if (!ctx.F || !P || ctx.F.group.length < 2) return [];
    return ctx.F.group
      .filter((id) => id !== ctx.F!.cur && ctx.F!.flat.placements[id])
      .map((id) => {
        const Q = ctx.F!.flat.placements[id]!;
        const sk = ctx.F!.all[id]!;
        const here = (q: Point) => unplace(P, placeIn(Q, q));
        return { id, sketch: sk, corners: sk.corners.map(here), here };
      });
  }
  /** Where a door leads, for its label: "→ Bath", "→ outside", "→ ?". */
  function leadsText(o: Opening): string | undefined {
    if (o.kind !== 'door' || !ctx.F) return undefined;
    if (o.leadsTo === 'outside') return `→ ${t('skOutside')}`;
    const p = partner(ctx.F.all, o);
    if (p) return `→ ${roomName(p.survey)}`;
    return ctx.F.rooms.some((r) => r.id !== ctx.F!.cur && r.sketch) ? '→ ?' : undefined;
  }

  /* ---------- numbers and names ---------- */

  const nf = (digits: number) => new Intl.NumberFormat(host.locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
  /** Short value for a label in the drawing: 4,21 (m), 421 (cm), 4210 (mm). */
  const short = (v: number) => {
    const u = host.unit();
    return u === 'm' ? nf(2).format(v) : nf(0).format(v * (u === 'cm' ? 100 : 1000));
  };
  const cm = (d: number) => `${nf(1).format(Math.abs(d) * 100)} cm`;
  const tagText = (v: number, st: State) =>
    st === 'measured' ? `✓ ${short(v)}` : st === 'tolerance' ? `± ${short(v)}` : st === 'calculated' ? `[${short(v)}]` : st === 'conflict' ? `! ${short(v)}` : `≈ ${short(v)}`;
  const kindName = (k: OpeningKind) => t(k === 'door' ? 'skDoor' : 'skWindow');
  const openingName = (o: Opening) => t('skOpening', { kind: kindName(o.kind), n: o.number });
  function nameOf(m: Measure): string {
    switch (m.kind) {
      case 'wall':
        return wallName(m.wall!);
      case 'gap':
        return t('skGap', { name: openingName(m.opening!) });
      case 'width':
        return t('skWidth', { name: openingName(m.opening!) });
      case 'rest':
        return t('skRest', { wall: wallName(m.wall!) });
      case 'height':
        return t('skHeight');
      default:
        return `${openingName(m.opening!)}, ${detailName(m)}`;
    }
  }
  /** "Window frame" alone in the list under its group; "Window frame, Height" where it stands alone. */
  const detailShort = (m: Measure) => t(DETAIL_TEXT[m.opening!.kind][m.detail!.id]!);
  function detailName(m: Measure): string {
    const id = m.detail!.id;
    const own = m.detail!.group === 'depth' || id === 'sill' || id === 'rise';
    return own ? detailShort(m) : `${detailShort(m)}, ${t(GROUP_TEXT[m.detail!.group])}`;
  }
  /** "Wall 3", "Wall 2a" or "Shaft 1, width". */
  function wallName(i: number): string {
    const s = ctx.sketch();
    const label = s ? wallLabel(s, i) : String(i + 1);
    const sh = shaftPart(label);
    if (!sh) return t('skWall', { n: label });
    return t(sh.part === 'width' ? 'skShaftWidth' : sh.part === 'depth' ? 'skShaftDepth' : 'skShaftDepth2', { n: sh.shaft });
  }
  const measureOf = (k: string | undefined) => (k ? ctx.R?.measures.find((m) => m.key === k) : undefined);

  function problemText(p: Problem): string {
    const s = ctx.sketch()!;
    const v = {
      wall: wallName(p.wall ?? 0),
      wall2: wallName(((p.wall ?? 0) + 1) % s.corners.length),
      dev: cm(p.deviation ?? 0),
      measured: host.length(p.measured ?? 0),
      expected: host.length(p.expected ?? 0),
      allowed: cm(p.allowed ?? 0),
    };
    const tolerance = p.severity === 'tolerance';
    switch (p.code) {
      case 'wall':
        return t(tolerance ? 'skProblemWallTolerance' : 'skProblemWall', v);
      case 'diagonal':
        return t(tolerance ? 'skProblemDiagonalTolerance' : 'skProblemDiagonal', v);
      case 'height':
        return t('skProblemHeight', v);
      case 'rest':
        return t(tolerance ? 'skProblemRestTolerance' : 'skProblemRest', v);
      case 'overfull':
        return t('skProblemOverfull', v);
      default:
        return t('skProblemNested', { name: p.opening ? openingName(p.opening) : '' });
    }
  }

  return { flatNow, roomName, neighbours, leadsText, nf, short, cm, tagText, kindName, openingName, nameOf, detailShort, wallName, measureOf, problemText };
}
