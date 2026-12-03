// The room sketch of a survey, as in the mockup Thomas tried (milestone "Sketch and
// check"): draw the room roughly with a finger, drag doors and windows onto its
// walls, then measure value by value. laserlog leads round the room, zooms to the
// next value, helps where a value cannot be reached and shows every deviation.
// The model lives in src/sketch; this file only draws it and takes the input.

import {
  DEFAULT_HEIGHT,
  WALL_THICKNESS,
  area,
  corner,
  direction,
  derive,
  detail as openDetail,
  DEFAULT_WIDTH,
  detailMeasures,
  helps,
  indirect,
  judge,
  later,
  moveOpening,
  newSketch,
  next,
  openingsOn,
  outward,
  parseKey,
  perimeter,
  placeOpeningAnywhere,
  placeShaft,
  shaftPart,
  wallLabel,
  pointInside,
  recognise,
  fitToSize,
  record,
  recordDiagonal,
  removeOpening,
  review,
  setLintel,
  toHandoff,
  openPlanLink,
  openPlanFileName,
  wallLength,
  wallOfKey,
  layout,
  joined,
  overlaps,
  flatArea,
  joinDoors,
  flatHandoff,
  floorForDomusVox,
  looseRooms,
  tripLink,
  TO_DOMUSVOX,
  type DomusVoxLink,
  partner,
  place as placeIn,
  unplace,
  type Flat,
  type Help,
  type Lintel,
  type Measure,
  type Opening,
  type OpeningKind,
  type Point,
  type Problem,
  type Review,
  type Sketch,
  type State,
  type Tolerance,
} from '../sketch';
import type { TextKey } from './i18n';
import type { Unit } from './model';

export interface SketchHost {
  t: (key: TextKey, vars?: Record<string, string | number>) => string;
  locale: () => string;
  unit: () => Unit;
  /** A length in the chosen unit, e.g. "4.215 m". */
  length: (meters: number) => string;
  /** A typed length in the chosen unit, in metres, or null. */
  parse: (text: string) => number | null;
  sketch: () => Sketch | undefined;
  /** Keeps the sketch of the open survey (undefined removes it). */
  keep: (s: Sketch | undefined) => void;
  tolerance: () => Tolerance;
  checks: () => boolean;
  /** A laser is connected that can be triggered from here. */
  canMeasure: () => boolean;
  measure: () => void;
  /** Name of the survey, for the openPlan3D file. */
  name: () => string;
  download: (text: string, type: string, file: string) => void;
  /** The open survey. */
  current: () => string;
  /** The surveys of the open project, in order, with their sketches. */
  rooms: () => { id: string; name: string; sketch: Sketch | undefined; domusvoxRoom?: string }[];
  /** Where the open project came from in DomusVox, to send it back; undefined for others. */
  domusvox: () => DomusVoxLink | undefined;
  /** Keeps the sketches of other surveys (undefined removes one). */
  keepMany: (changed: Record<string, Sketch | undefined>) => void;
  /** Opens another survey of the project. */
  openRoom: (id: string) => void;
  /** The rough size typed for the room (#48): the recognised shape takes it. */
  size: () => { a: number; b: number | null } | undefined;
  /** A drawing just became a shape (named, e.g. "a rectangle"): time for the floor plan tour. */
  shaped: (shape: string) => void;
}

export interface SketchView {
  /** Another survey: start afresh (selection, history, view). */
  open: () => void;
  render: () => void;
  /**
   * A reading from the laser while the sketch is shown. True when the sketch
   * took it; false when there is nothing to put it on (it then goes to the list).
   */
  reading: (meters: number) => boolean;
}

type Mode = { type: 'parts' | 'diagonal' | 'indirect'; key: string; values: number[] };
interface Gesture {
  type: 'draw' | 'pan' | 'pinch' | 'tap' | 'opening' | 'none';
  key?: string;
  id?: string;
  moved?: number;
  last?: Point;
  d0?: number;
  m0?: Point;
  s0?: number;
  before?: Sketch;
  /** Another room of the flat under the finger: a tap opens it. */
  room?: string;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const COLOUR: Record<State, string> = {
  measured: 'var(--ok)',
  tolerance: 'var(--warn)',
  conflict: 'var(--problem)',
  estimated: 'var(--muted)',
  calculated: 'var(--muted)',
};
const STATE_TEXT: Record<State, TextKey> = {
  measured: 'skMeasured',
  tolerance: 'skTolerance',
  conflict: 'skConflict',
  estimated: 'skEstimated',
  calculated: 'skCalculated',
};
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createSketchView(host: SketchHost): SketchView {
  const { t } = host;
  const stage = $('sk-stage');
  const svg = $('sk-svg') as unknown as SVGSVGElement;
  let sel: string | undefined;
  let mode: Mode | null = null;
  let cam = { x: 3, y: 4, s: 60 };
  let W = 0;
  let H = 0;
  let stroke: Point[] | null = null;
  let preview: { kind: OpeningKind | 'shaft'; wall: number; along: number } | null = null;
  /** Undo steps: this room's sketch, and those of other rooms a step changed (joined doors). */
  /** The sketch over the whole screen (see setFull). */
  let full = false;
  let history: { own: Sketch | undefined; others?: Record<string, Sketch | undefined> }[] = [];
  let fitted = false;
  let R: Review | undefined;
  /** The window or door measured in detail, by id. */
  let detailOpen: string | undefined;

  const tol = () => host.tolerance();
  const sketch = () => host.sketch();
  /**
   * Right after drawing, the sketch asks at the room itself whether it fits or should be
   * drawn again (feedback from the first test: "Draw again" was far below). Any next
   * change answers it.
   */
  const ask = (on: boolean) => {
    $('sk-ask').hidden = !on;
  };
  const change = (s: Sketch | undefined, others?: Record<string, Sketch | undefined>) => {
    ask(false);
    const ids = Object.keys(others ?? {});
    const rooms = host.rooms();
    history.push(ids.length ? { own: sketch(), others: Object.fromEntries(ids.map((id) => [id, rooms.find((r) => r.id === id)?.sketch])) } : { own: sketch() });
    if (history.length > 60) history.shift();
    if (ids.length) host.keepMany(others!);
    host.keep(s);
  };

  /* ---------- the flat: the rooms of the project joined door to door (src/sketch/flat.ts) ---------- */

  interface FlatNow {
    cur: string;
    rooms: { id: string; name: string; sketch: Sketch | undefined }[];
    all: Record<string, Sketch | undefined>;
    flat: Flat;
    /** The rooms joined with this one, this one included, in project order. */
    group: string[];
  }
  let F: FlatNow | undefined;
  function flatNow(): FlatNow {
    const rooms = host.rooms();
    const cur = host.current();
    const order = rooms.map((r) => r.id);
    const all: Record<string, Sketch | undefined> = Object.fromEntries(rooms.map((r) => [r.id, r.sketch]));
    all[cur] = sketch();
    const flat = layout(all, order);
    return { cur, rooms, all, flat, group: all[cur] ? joined(flat, order, cur).filter((id) => all[id]) : [] };
  }
  const roomName = (id: string) => F?.rooms.find((r) => r.id === id)?.name ?? '?';
  /** The other rooms of the flat, in this room's own drawing. */
  function neighbours(): { id: string; sketch: Sketch; corners: Point[]; here: (q: Point) => Point }[] {
    const P = F?.flat.placements[F.cur];
    if (!F || !P || F.group.length < 2) return [];
    return F.group
      .filter((id) => id !== F!.cur && F!.flat.placements[id])
      .map((id) => {
        const Q = F!.flat.placements[id]!;
        const sk = F!.all[id]!;
        const here = (q: Point) => unplace(P, placeIn(Q, q));
        return { id, sketch: sk, corners: sk.corners.map(here), here };
      });
  }
  /** Where a door leads, for its label: "→ Bath", "→ outside", "→ ?". */
  function leadsText(o: Opening): string | undefined {
    if (o.kind !== 'door' || !F) return undefined;
    if (o.leadsTo === 'outside') return `→ ${t('skOutside')}`;
    const p = partner(F.all, o);
    if (p) return `→ ${roomName(p.survey)}`;
    return F.rooms.some((r) => r.id !== F!.cur && r.sketch) ? '→ ?' : undefined;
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
  const DETAIL_TEXT: Record<OpeningKind, Record<string, TextKey>> = {
    window: {
      revealWidth: 'dReveal',
      frameWidth: 'dFrame',
      glassWidth: 'dGlass',
      revealHeight: 'dReveal',
      frameHeight: 'dFrame',
      glassHeight: 'dGlass',
      sill: 'dSill',
      rise: 'dRise',
      revealDepth: 'dRevealDepth',
      ledgeDepth: 'dLedgeDepth',
      ledgeLength: 'dLedgeLength',
    },
    door: {
      revealWidth: 'dRevealShell',
      frameWidth: 'dFrameOutside',
      clearWidth: 'dClear',
      revealHeight: 'dRevealShell',
      frameHeight: 'dFrameOutside',
      clearHeight: 'dClear',
      wallThickness: 'dWallThickness',
    },
  };
  const GROUP_TEXT = { width: 'groupWidth', height: 'groupHeight', depth: 'groupDepth' } as const;
  /** "Window frame" alone in the list under its group; "Window frame, Height" where it stands alone. */
  const detailShort = (m: Measure) => t(DETAIL_TEXT[m.opening!.kind][m.detail!.id]!);
  function detailName(m: Measure): string {
    const id = m.detail!.id;
    const own = m.detail!.group === 'depth' || id === 'sill' || id === 'rise';
    return own ? detailShort(m) : `${detailShort(m)}, ${t(GROUP_TEXT[m.detail!.group])}`;
  }
  /** "Wall 3", "Wall 2a" or "Shaft 1, width". */
  function wallName(i: number): string {
    const s = sketch();
    const label = s ? wallLabel(s, i) : String(i + 1);
    const sh = shaftPart(label);
    if (!sh) return t('skWall', { n: label });
    return t(sh.part === 'width' ? 'skShaftWidth' : sh.part === 'depth' ? 'skShaftDepth' : 'skShaftDepth2', { n: sh.shaft });
  }
  const measureOf = (k: string | undefined) => (k ? R?.measures.find((m) => m.key === k) : undefined);

  function problemText(p: Problem): string {
    const s = sketch()!;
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

  /* ---------- view: plan metres to screen pixels ---------- */

  const toS = (p: Point): Point => ({ x: W / 2 + (p.x - cam.x) * cam.s, y: H / 2 + (p.y - cam.y) * cam.s });
  const toW = (q: Point): Point => ({ x: cam.x + (q.x - W / 2) / cam.s, y: cam.y + (q.y - H / 2) / cam.s });
  const along = (s: Sketch, i: number, d: number): Point => {
    const a = corner(s, i);
    const u = direction(s, i);
    return { x: a.x + u.x * d, y: a.y + u.y * d };
  };

  function fitView(s: Sketch) {
    const xs = s.corners.map((p) => p.x);
    const ys = s.corners.map((p) => p.y);
    const bw = Math.max(...xs) - Math.min(...xs) || 1;
    const bh = Math.max(...ys) - Math.min(...ys) || 1;
    // Room left for the dimension chains on all sides, and for the tools at the top.
    const sc = Math.max(20, Math.min((W - Math.max(150, Math.min(260, W * 0.3))) / bw, (H - 220) / bh, 140));
    return { s: sc, x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 - 20 / sc };
  }
  function emptyView() {
    cam = { x: 3, y: W ? (H / W) * 3 : 3, s: W ? W / 6 : 60 };
  }
  let animation = 0;
  function animateTo(target: { x: number; y: number; s: number }) {
    cancelAnimationFrame(animation);
    const c0 = { ...cam };
    const t0 = performance.now();
    const dur = reduceMotion() ? 0 : 350;
    const step = (now: number) => {
      const k = dur ? Math.min(1, (now - t0) / dur) : 1;
      const e = 1 - (1 - k) ** 3;
      cam = { x: c0.x + (target.x - c0.x) * e, y: c0.y + (target.y - c0.y) * e, s: c0.s + (target.s - c0.s) * e };
      draw();
      if (k < 1) animation = requestAnimationFrame(step);
    };
    animation = requestAnimationFrame(step);
  }
  /** Moves the view so the measure is in sight, without jumping. */
  function focusOn(k: string | undefined) {
    const s = sketch();
    const m = measureOf(k);
    if (!s || !m || m.wall === undefined) return;
    const i = m.wall;
    const a = along(s, i, m.from ?? 0);
    const b = along(s, i, m.to ?? wallLength(s, i));
    const d = direction(s, i);
    const o = outward(s, i);
    const L = wallLength(s, i);
    let sc = Math.min((W - 150) / Math.max(0.5, Math.abs(d.x) * L), (H - 240) / Math.max(0.5, Math.abs(d.y) * L));
    sc = Math.max(fitView(s).s, Math.min(220, sc));
    animateTo({ x: (a.x + b.x) / 2 + (o.x * 40) / sc, y: (a.y + b.y) / 2 + (o.y * 40) / sc - 25 / sc, s: sc });
  }

  /* ---------- messages ---------- */

  let toastTimer = 0;
  function toast(text: string) {
    const el = $('sk-toast');
    el.textContent = text;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => el.classList.remove('on'), 2600);
  }

  /* ---------- drawing ---------- */

  function draw() {
    const r = stage.getBoundingClientRect();
    W = r.width;
    H = r.height;
    if (!W || !H) return;
    const s = sketch();
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    let h = `<rect width="${W}" height="${H}" fill="transparent"/>`;
    if (stroke) h += `<polyline points="${stroke.map((p) => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (s && R) {
      const sp = s.corners.map(toS);
      const wallPx = Math.max(4, WALL_THICKNESS * cam.s);
      h += roomsSvg(wallPx);
      h += `<polygon points="${sp.map((p) => `${p.x},${p.y}`).join(' ')}" fill="var(--accent-soft)" stroke="var(--text)" stroke-width="${wallPx}" stroke-linejoin="miter"/>`;
      if (preview) {
        const w = preview.kind === 'door' ? 0.885 : preview.kind === 'shaft' ? 0.6 : DEFAULT_WIDTH.window;
        const at = Math.max(0, Math.min(wallLength(s, preview.wall) - w, preview.along - w / 2));
        const A = toS(corner(s, preview.wall));
        const B = toS(corner(s, preview.wall + 1));
        const s1 = toS(along(s, preview.wall, at));
        const s2 = toS(along(s, preview.wall, at + w));
        h += `<line x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}" stroke="var(--accent)" stroke-opacity=".35" stroke-width="${wallPx + 6}"/>`;
        h += `<line x1="${s1.x}" y1="${s1.y}" x2="${s2.x}" y2="${s2.y}" stroke="var(--accent)" stroke-width="${wallPx + 2}"/>`;
        if (preview.kind === 'shaft') {
          const o = outward(s, preview.wall);
          const depth = (p: Point) => toS({ x: p.x - o.x * 0.45, y: p.y - o.y * 0.45 });
          const s3 = depth(along(s, preview.wall, at + w));
          const s4 = depth(along(s, preview.wall, at));
          h += `<polygon points="${s1.x},${s1.y} ${s2.x},${s2.y} ${s3.x},${s3.y} ${s4.x},${s4.y}" fill="var(--accent)" fill-opacity=".25" stroke="var(--accent)" stroke-dasharray="5 3"/>`;
        }
      }
      for (const o of s.openings) h += openingSvg(s, o, wallPx);
      h += labels(s, R);
      if (mode?.type === 'diagonal') {
        const i = wallOfKey(s, mode.key);
        const a = toS(corner(s, i));
        const b = toS(corner(s, i + 2));
        h += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="var(--accent)" stroke-width="2" stroke-dasharray="7 5"/>`;
      }
    }
    // Redrawing must not take the keyboard away from a label.
    const focused = svg.contains(document.activeElement) ? document.activeElement?.getAttribute('data-key') : null;
    svg.innerHTML = h;
    if (focused) svg.querySelector<SVGGElement>(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }

  /** The joined rooms around this one, faint, each with its name and area; a tap opens it. */
  function roomsSvg(wallPx: number): string {
    const crossing = F ? new Set(overlaps(F.all, F.flat, F.group, F.cur)) : new Set<string>();
    let h = '';
    for (const r of neighbours()) {
      const sp = r.corners.map(toS);
      const name = roomName(r.id);
      h += `<g data-survey="${esc(r.id)}" class="sk-room" role="link" tabindex="0" aria-label="${esc(t('skOpenRoom', { name }))}">`;
      h += `<polygon points="${sp.map((p) => `${p.x},${p.y}`).join(' ')}" fill="var(--sink)" stroke="${crossing.has(r.id) ? 'var(--problem)' : 'var(--line-strong)'}" stroke-width="${wallPx}" stroke-linejoin="miter"/>`;
      for (const o of r.sketch.openings) {
        const a = toS(r.here(along(r.sketch, o.wall, o.at)));
        const b = toS(r.here(along(r.sketch, o.wall, o.at + o.width)));
        h += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="var(--surface)" stroke-width="${wallPx + 2}"/>`;
      }
      const c = toS(r.here(pointInside(r.sketch.corners)));
      h += `<text x="${c.x}" y="${c.y - 2}" text-anchor="middle" font-size="13" font-weight="600" fill="var(--muted)">${esc(name)}</text>`;
      h += `<text x="${c.x}" y="${c.y + 14}" text-anchor="middle" font-size="12" fill="var(--muted)">${nf(1).format(area(r.sketch))} m²</text></g>`;
    }
    return h;
  }

  function openingSvg(s: Sketch, o: Opening, wallPx: number): string {
    const d = direction(s, o.wall);
    const out = outward(s, o.wall);
    const inn = { x: -out.x, y: -out.y };
    const s1 = toS(along(s, o.wall, o.at));
    const s2 = toS(along(s, o.wall, o.at + o.width));
    const sw = wallPx + 2;
    const on = sel === `gap:${o.id}` || sel === `width:${o.id}`;
    let g = `<g data-opening="${o.id}" class="sk-opening"><line x1="${s1.x}" y1="${s1.y}" x2="${s2.x}" y2="${s2.y}" stroke="var(--sink)" stroke-width="${sw}"/>`;
    if (o.kind === 'door') {
      const L = o.width * cam.s;
      const tip = { x: s1.x + inn.x * L, y: s1.y + inn.y * L };
      const sweep = d.x * inn.y - d.y * inn.x > 0 ? 0 : 1;
      g += `<line x1="${s1.x}" y1="${s1.y}" x2="${tip.x}" y2="${tip.y}" stroke="${on ? 'var(--accent)' : 'var(--text)'}" stroke-width="2"/>`;
      g += `<path d="M${tip.x},${tip.y} A${L},${L} 0 0 ${sweep} ${s2.x},${s2.y}" fill="none" stroke="var(--muted)" stroke-dasharray="4 3"/>`;
      const lead = leadsText(o);
      if (lead && L > 30) {
        const m = { x: (s1.x + s2.x) / 2 + inn.x * L * 0.45, y: (s1.y + s2.y) / 2 + inn.y * L * 0.45 };
        g += `<text class="sk-lead" x="${m.x}" y="${m.y + 4}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--text)" stroke="var(--surface)" stroke-width="3" paint-order="stroke">${esc(lead)}</text>`;
      }
    } else {
      const k = sw / 2 - 1;
      for (const f of [-k, 0, k]) {
        g += `<line x1="${s1.x + inn.x * f}" y1="${s1.y + inn.y * f}" x2="${s2.x + inn.x * f}" y2="${s2.y + inn.y * f}" stroke="${on ? 'var(--accent)' : 'var(--text)'}" stroke-width="1.5"/>`;
      }
    }
    // A wide invisible line makes it easy to catch with a finger.
    return `${g}<line x1="${s1.x}" y1="${s1.y}" x2="${s2.x}" y2="${s2.y}" stroke="transparent" stroke-width="${sw + 18}"/></g>`;
  }

  interface Tag {
    x: number;
    y: number;
    o: Point;
    text: string;
    st: State;
    key: string;
    aria: string;
    small: boolean;
    w?: number;
    h?: number;
  }
  function labels(s: Sketch, r: Review): string {
    let h = '';
    const tags: Tag[] = [];
    const dimLine = (i: number, a: number, b: number, off: number, st: State) => {
      const d = direction(s, i);
      const o = outward(s, i);
      const A = toS(along(s, i, a));
      const B = toS(along(s, i, b));
      const A2 = { x: A.x + o.x * off, y: A.y + o.y * off };
      const B2 = { x: B.x + o.x * off, y: B.y + o.y * off };
      const tick = (q: Point) =>
        `<line x1="${q.x - 5 * (d.x - o.x)}" y1="${q.y - 5 * (d.y - o.y)}" x2="${q.x + 5 * (d.x - o.x)}" y2="${q.y + 5 * (d.y - o.y)}" stroke="var(--muted)" stroke-width="1.5"/>`;
      h += `<line x1="${A2.x}" y1="${A2.y}" x2="${B2.x}" y2="${B2.y}" stroke="${COLOUR[st]}" stroke-width="1"/>${tick(A2)}${tick(B2)}`;
      return { x: (A2.x + B2.x) / 2, y: (A2.y + B2.y) / 2 };
    };
    const tagOf = (m: Measure, at: Point, o: Point, small: boolean): Tag => ({
      ...at,
      o,
      text: tagText(m.value, m.state),
      st: m.state,
      key: m.key,
      aria: t('skAria', { name: nameOf(m), value: host.length(m.value), state: stateText(m) }),
      small,
    });
    s.corners.forEach((_, i) => {
      const o = outward(s, i);
      const side = Math.abs(o.x) > 0.7;
      const chain = r.measures.filter((m) => m.wall === i && m.kind !== 'wall');
      const base = side ? 42 : 30;
      const off = chain.length ? base + (side ? 72 : 32) : base;
      for (const m of chain) tags.push(tagOf(m, dimLine(i, m.from!, m.to!, base, m.state), o, true));
      const wall = r.measures.find((m) => m.key === `wall:${i}`)!;
      const mid = dimLine(i, 0, wall.value, off, wall.state);
      tags.push(tagOf(wall, mid, o, false));
    });
    h += focusMark(s, measureOf(sel));
    // No label may hide another: a colliding one moves outwards, with a thin leader.
    const placed: Tag[] = [];
    const width = (tg: Tag) => tg.text.length * (tg.small ? 7.4 : 8.2) + 14;
    for (const tg of tags) {
      tg.w = width(tg);
      tg.h = tg.small ? 24 : 28;
      const x0 = tg.x;
      const y0 = tg.y;
      for (let k = 0; k < 12 && placed.some((q) => Math.abs(q.x - tg.x) < (q.w! + tg.w!) / 2 + 3 && Math.abs(q.y - tg.y) < (q.h! + tg.h!) / 2 + 3); k++) {
        tg.x += tg.o.x * 14;
        tg.y += tg.o.y * 14;
      }
      if (Math.hypot(tg.x - x0, tg.y - y0) > 1) h += `<line x1="${x0}" y1="${y0}" x2="${tg.x}" y2="${tg.y}" stroke="var(--line-strong)"/>`;
      placed.push(tg);
    }
    const height = r.measures.find((m) => m.kind === 'height')!;
    const c = toS(pointInside(s.corners));
    placed.push({ ...c, o: { x: 0, y: 0 }, text: `${t('skHeight')} ${tagText(height.value, height.state)}`, st: height.state, key: height.key, aria: t('skAria', { name: t('skHeight'), value: host.length(height.value), state: stateText(height) }), small: true });
    for (const tg of placed) h += tagSvg(tg);
    return h;
  }
  /**
   * The measure being taken, so it stands out among many: the stretch drawn over
   * in the accent colour, a dot where the laser goes and an arrow to the end.
   */
  function focusMark(s: Sketch, m: Measure | undefined): string {
    if (!m || m.wall === undefined || m.from === undefined || m.to === undefined || m.to - m.from < 0.01) return '';
    const i = m.wall;
    const out = outward(s, i);
    const inn = { x: -out.x, y: -out.y };
    const A = toS(along(s, i, m.from));
    const B = toS(along(s, i, m.to));
    const L = Math.hypot(B.x - A.x, B.y - A.y) || 1;
    const u = { x: (B.x - A.x) / L, y: (B.y - A.y) / L };
    const k = Math.min(28, Math.max(16, L * 0.15));
    const A2 = { x: A.x + inn.x * k, y: A.y + inn.y * k };
    const B2 = { x: B.x + inn.x * k, y: B.y + inn.y * k };
    const head = `M${B2.x},${B2.y} L${B2.x - u.x * 11 + u.y * 6},${B2.y - u.y * 11 - u.x * 6} L${B2.x - u.x * 11 - u.y * 6},${B2.y - u.y * 11 + u.x * 6} Z`;
    return `<g class="sk-focus" pointer-events="none" aria-hidden="true">`
      + `<line x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}" stroke="var(--accent)" stroke-width="${Math.max(6, WALL_THICKNESS * cam.s + 3)}"/>`
      + `<line x1="${A.x}" y1="${A.y}" x2="${A2.x}" y2="${A2.y}" stroke="var(--accent)" stroke-width="2"/><line x1="${B.x}" y1="${B.y}" x2="${B2.x}" y2="${B2.y}" stroke="var(--accent)" stroke-width="2"/>`
      + (L > 24 ? `<line x1="${A2.x}" y1="${A2.y}" x2="${B2.x - u.x * 4}" y2="${B2.y - u.y * 4}" stroke="var(--accent)" stroke-width="3"/><path d="${head}" fill="var(--accent)"/>` : '')
      + `<circle cx="${A2.x}" cy="${A2.y}" r="7" fill="var(--accent)" stroke="var(--surface)" stroke-width="2"/></g>`;
  }
  /** While a measure along a wall is chosen, the other labels step back. */
  const quiet = (k: string) => {
    const m = measureOf(sel);
    return !!m && m.wall !== undefined && k !== sel;
  };
  function tagSvg(tg: Tag): string {
    const w = tg.w ?? tg.text.length * (tg.small ? 7.4 : 8.2) + 14;
    const hh = tg.small ? 24 : 28;
    const on = tg.key === sel;
    // Quiet: grey and thin, but still readable (contrast) and still a button.
    const q = quiet(tg.key);
    const bold = !q && (tg.st === 'measured' || tg.st === 'conflict');
    return `<g data-key="${esc(tg.key)}" role="button" tabindex="0" aria-label="${esc(tg.aria)}" aria-pressed="${on}" class="sk-tag${q ? ' sk-tag--quiet' : ''}">`
      + `<rect x="${tg.x - w / 2}" y="${tg.y - hh / 2}" width="${w}" height="${hh}" rx="6" fill="${on ? 'var(--accent)' : 'var(--surface)'}" stroke="${on ? 'var(--accent)' : q ? 'var(--line)' : tg.st === 'conflict' ? 'var(--problem)' : 'var(--line-strong)'}"/>`
      + `<text x="${tg.x}" y="${tg.y + 5}" text-anchor="middle" font-size="${tg.small ? 13 : 14}" font-weight="${bold ? 700 : q ? 400 : 500}" fill="${on ? 'var(--accent-text)' : q ? 'var(--muted)' : COLOUR[tg.st]}">${esc(tg.text)}</text></g>`;
  }

  function stateText(m: Measure): string {
    const s = sketch()!;
    if (m.state === 'calculated' && m.via) return t('skCalculatedVia', { via: t(m.via === 'diagonal' ? 'skViaDiagonal' : 'skViaIndirect') });
    if (m.state === 'estimated' && s.later.includes(m.key)) return t('skLater');
    if (m.state === 'calculated' && host.checks()) return t('skCheck');
    return t(STATE_TEXT[m.state]);
  }

  /* ---------- the panel below ---------- */

  function panel() {
    const s = sketch();
    const has = !!s;
    $('sk-hint').hidden = has;
    fullLabel();
    $('sk-tools').hidden = !has;
    $('sk-zoom').hidden = !has;
    $('sk-example').hidden = has;
    $('sk-redraw').hidden = !has;
    $<HTMLButtonElement>('sk-undo').disabled = !history.length;
    for (const id of ['sk-take', 'sk-value']) $<HTMLInputElement>(id).disabled = !has;
    const laser = host.canMeasure();
    $('sk-measure').hidden = !laser;
    $<HTMLButtonElement>('sk-measure').disabled = !has;
    $('sk-take').classList.toggle('primary', !laser);
    $('sk-value-label').textContent = t('skValue', { unit: host.unit() });
    $('sk-value').setAttribute('placeholder', host.unit() === 'm' ? nf(2).format(4.2) : host.unit() === 'cm' ? '420' : '4200');
    $('sk-zoom-out').setAttribute('aria-label', t('skZoomOut'));
    $('sk-zoom-in').setAttribute('aria-label', t('skZoomIn'));
    $('sk-door').setAttribute('aria-label', t('skPiece', { name: t('skDoor') }));
    $('sk-window').setAttribute('aria-label', t('skPiece', { name: t('skWindow') }));
    $('sk-shaft').setAttribute('aria-label', t('skPiece', { name: t('skShaft') }));

    const what = $('sk-what');
    const facts = $('sk-facts');
    const problem = $('sk-problem');
    if (!s || !R) {
      what.replaceChildren(t('skNoRoom'), ' ', small(t('skNoRoomSub')));
      facts.hidden = true;
      problem.hidden = true;
      $('sk-cant').hidden = true;
      $('sk-oprow').hidden = true;
      $('sk-helps').hidden = true;
      $('sk-mode').hidden = true;
      return;
    }
    const height = R.measures.find((m) => m.kind === 'height')!;
    const approx = R.sure ? '' : '≈ ';
    facts.hidden = false;
    facts.textContent = t('skFacts', {
      area: `${approx}${nf(2).format(area(s))} m²`,
      perimeter: `${approx}${host.length(perimeter(s))}`,
      height: `${height.state === 'estimated' ? '≈ ' : ''}${host.length(height.value)}`,
    });
    if (F && F.group.length > 1) facts.textContent += ` · ${t('skJoined', { area: `${nf(2).format(flatArea(F.all, F.group))} m²`, n: F.group.length })}`;
    const worst = R.problems[0];
    const flatProblem = flatProblemText();
    problem.hidden = !worst && !flatProblem;
    problem.classList.toggle('sk-problem--warn', worst?.severity === 'tolerance');
    problem.textContent = worst ? problemText(worst) + (R.problems.length > 1 ? ` ${t('skMore', { count: R.problems.length - 1 })}` : '') : (flatProblem ?? '');

    const m = measureOf(sel);
    if (mode && mode.key !== sel) mode = null;
    $('sk-cant').hidden = !m || !!mode;
    if (!m || mode) {
      $('sk-helps').hidden = true;
      $('sk-cant').setAttribute('aria-expanded', 'false');
    }
    const opening = m?.opening;
    $('sk-oprow').hidden = !opening || !!mode;
    if (opening) {
      $('sk-remove').textContent = t('skRemove', { name: openingName(opening) });
      // In the detail view its own header leads back to the sketch.
      $('sk-detail-open').hidden = detailOpen === opening.id;
      $('sk-detail-open').textContent = t('skDetailOpen', { name: openingName(opening) });
      const door = opening.kind === 'door';
      $('sk-leads').hidden = !door;
      $('sk-leads').textContent = t('skLeadsTo', { name: openingName(opening) });
      const p = door && F ? partner(F.all, opening) : undefined;
      $('sk-goto').hidden = !p;
      if (p) $('sk-goto').textContent = t('skGoTo', { name: roomName(p.survey) });
    }
    if (!opening || opening.kind !== 'door' || mode || leadsFor !== opening.id) closeLeads();
    renderMode();
    if (m) {
      const value = document.createElement('span');
      value.style.color = COLOUR[m.state];
      value.textContent = `${tagText(m.value, m.state)}`;
      const b = document.createElement('b');
      b.textContent = nameOf(m);
      what.replaceChildren(b, ' · ', value, ' ', small(stateText(m)));
    } else what.replaceChildren(...progress());
  }
  /** A room of the flat that lies in this one, or a door of a ring that misses its partner. */
  function flatProblemText(): string | undefined {
    if (!F || F.group.length < 2) return undefined;
    const s = sketch()!;
    const miss = F.flat.mismatches.find((m) => m.a.survey === F!.cur || m.b.survey === F!.cur);
    if (miss) {
      const [mine, theirs] = miss.a.survey === F.cur ? [miss.a, miss.b] : [miss.b, miss.a];
      const o = s.openings.find((q) => q.id === mine.opening);
      if (o) return t('skMismatch', { name: openingName(o), room: roomName(theirs.survey), dev: cm(miss.apart) });
    }
    const crossing = overlaps(F.all, F.flat, F.group, F.cur);
    return crossing.length ? t('skOverlap', { name: crossing.map(roomName).join(', ') }) : undefined;
  }
  function small(text: string) {
    const el = document.createElement('small');
    el.textContent = text;
    return el;
  }
  function progress(): (string | HTMLElement)[] {
    const s = sketch()!;
    const all = R!.measures;
    const open = all.filter((m) => m.state === 'estimated').length;
    const calc = all.filter((m) => m.state === 'calculated').length;
    if (open) return [t('skOpen', { open, all: all.length }), ' ', small(t('skOpenSub'))];
    if (calc && host.checks()) return [t('skChecks'), ' ', small(t('skChecksSub', { count: calc }))];
    const devs = s.walls.flatMap((v, i) => (v == null ? [] : [Math.abs(v - wallLength(s, i))]));
    const head = devs.length ? t('skDoneDev', { dev: cm(Math.max(...devs)) }) : t('skDone');
    return [head, ' ', small(t(R!.problems.some((p) => p.severity === 'conflict') ? 'skDoneBad' : 'skDoneGood'))];
  }

  function renderMode() {
    const el = $('sk-mode');
    el.hidden = !mode;
    if (!mode) return;
    const sum = mode.values.reduce((a, b) => a + b, 0);
    let text = '';
    if (mode.type === 'parts') {
      text = mode.values.length
        ? t('skPartsSum', { parts: mode.values.map(short).join(' + '), sum: host.length(sum), n: mode.values.length + 1 })
        : t('skPartsStart');
    } else if (mode.type === 'diagonal') {
      const s = sketch()!;
      text = t('skDiagonalStart', { wall: wallName((wallOfKey(s, mode.key) + 1) % s.corners.length) });
    } else text = mode.values.length ? t('skIndirect2', { value: host.length(mode.values[0]!) }) : t('skIndirect1');
    $('sk-mode-text').textContent = text;
    $('sk-sum').hidden = mode.type !== 'parts';
    $<HTMLButtonElement>('sk-sum').disabled = mode.values.length < 2;
  }

  function render() {
    const s = sketch();
    R = s ? review(s, tol()) : undefined;
    F = flatNow();
    if (sel && !measureOf(sel)) sel = undefined;
    if (detailOpen && !s?.openings.some((o) => o.id === detailOpen)) detailOpen = undefined;
    draw();
    panel();
    renderDetail();
    share();
  }

  /* ---------- a window or door in detail: its view from the front ---------- */

  function renderDetail() {
    const el = $('sk-detail');
    const s = sketch();
    const o = s?.openings.find((q) => q.id === detailOpen);
    el.hidden = !o;
    if (!o) return;
    const list = detailMeasures(o);
    const V: Record<string, number> = Object.fromEntries(list.map((m) => [m.detail!.id, m.value]));
    const on = (id: string) => sel === `detail:${o.id}:${id}`;
    $('sk-detail-title').textContent = t('skDetailTitle', { name: openingName(o) });
    $('sk-elevation-label').textContent = t('skElevation', { name: openingName(o) });
    $('sk-lintel-box').hidden = o.kind !== 'window';
    for (const b of $('sk-lintel').querySelectorAll<HTMLButtonElement>('[data-lintel]')) b.setAttribute('aria-pressed', String(b.dataset.lintel === o.lintel));

    // The view: the opening from the front, the chosen value highlighted with its length.
    const Wd = Math.max(240, el.clientWidth - 28);
    const Hd = 230;
    const win = o.kind === 'window';
    const arch = win && o.lintel !== 'straight';
    const outerB = win ? Math.max(V.revealWidth!, V.ledgeLength!) : V.frameWidth!;
    const outerH = win ? V.sill! + V.revealHeight! + (arch ? (V.rise ?? 0) : 0) : V.frameHeight!;
    const k = Math.min((Wd - 90) / (outerB + 0.3), (Hd - 30) / (outerH + 0.2));
    const fx = Wd / 2;
    const fy = Hd - 18;
    const X = (m: number) => fx + m * k;
    const Y = (m: number) => fy - m * k;
    const line = (id: string) => (on(id) ? 'var(--accent)' : 'var(--text)');
    const width = (id: string) => (on(id) ? 3 : 1.2);
    const rect = (b: number, h: number, y0: number, ids: string[], fill = 'none') => {
      const id = ids.find(on) ?? ids[0]!;
      return `<rect x="${X(-b / 2)}" y="${Y(y0 + h)}" width="${b * k}" height="${h * k}" fill="${fill}" stroke="${line(id)}" stroke-width="${width(id)}"/>`;
    };
    const dimH = (b: number, y: number, id: string) =>
      on(id) ? `<line x1="${X(-b / 2)}" y1="${Y(y)}" x2="${X(b / 2)}" y2="${Y(y)}" stroke="var(--accent)" stroke-width="2"/><text x="${fx}" y="${Y(y) - 6}" text-anchor="middle" font-size="14" font-weight="700" fill="var(--accent)">${esc(short(V[id]!))}</text>` : '';
    const dimV = (x: number, y0: number, y1: number, id: string) =>
      on(id) ? `<line x1="${X(x)}" y1="${Y(y0)}" x2="${X(x)}" y2="${Y(y1)}" stroke="var(--accent)" stroke-width="2"/><text x="${X(x) + 6}" y="${(Y(y0) + Y(y1)) / 2 + 5}" font-size="14" font-weight="700" fill="var(--accent)">${esc(short(V[id]!))}</text>` : '';
    let g = `<rect x="0" y="0" width="${Wd}" height="${Hd}" fill="var(--sink)"/><line x1="10" y1="${fy}" x2="${Wd - 10}" y2="${fy}" stroke="var(--text)" stroke-width="2"/>`;
    if (win) {
      const b0 = V.sill!;
      const top = b0 + V.revealHeight!;
      const lb = V.revealWidth!;
      const head = arch ? ` Q ${fx} ${Y(top + 2 * V.rise!)} ${X(lb / 2)} ${Y(top)}` : ` L ${X(lb / 2)} ${Y(top)}`;
      const reveal = on('revealWidth') || on('revealHeight');
      g += `<path d="M ${X(-lb / 2)} ${Y(b0)} L ${X(-lb / 2)} ${Y(top)}${head} L ${X(lb / 2)} ${Y(b0)} Z" fill="var(--surface)" stroke="${reveal ? 'var(--accent)' : 'var(--text)'}" stroke-width="${reveal ? 3 : 1.5}"/>`;
      g += rect(V.frameWidth!, V.frameHeight!, b0 + (V.revealHeight! - V.frameHeight!) / 2, ['frameWidth', 'frameHeight']);
      g += rect(V.glassWidth!, V.glassHeight!, b0 + (V.revealHeight! - V.glassHeight!) / 2, ['glassWidth', 'glassHeight'], 'var(--accent-soft)');
      g += `<rect x="${X(-V.ledgeLength! / 2)}" y="${Y(b0)}" width="${V.ledgeLength! * k}" height="${Math.max(4, 0.04 * k)}" fill="${on('ledgeLength') || on('ledgeDepth') ? 'var(--accent)' : 'var(--muted)'}"/>`;
      g += dimH(lb, top + 0.02, 'revealWidth') + dimH(V.frameWidth!, b0 + (V.revealHeight! + V.frameHeight!) / 2 - 0.03, 'frameWidth') + dimH(V.glassWidth!, b0 + V.revealHeight! / 2, 'glassWidth') + dimH(V.ledgeLength!, b0 - 0.08, 'ledgeLength');
      g += dimV(lb / 2 + 0.05, b0, top, 'revealHeight') + dimV(V.frameWidth! / 2 - 0.08, b0 + (V.revealHeight! - V.frameHeight!) / 2, b0 + (V.revealHeight! + V.frameHeight!) / 2, 'frameHeight');
      g += dimV(0, b0 + (V.revealHeight! - V.glassHeight!) / 2, b0 + (V.revealHeight! + V.glassHeight!) / 2, 'glassHeight') + dimV(-lb / 2 - 0.12, 0, b0, 'sill');
      if (arch) g += dimV(0.02, top, top + V.rise!, 'rise');
    } else {
      g += rect(V.frameWidth!, V.frameHeight!, 0, ['frameWidth', 'frameHeight']);
      const reveal = on('revealWidth') || on('revealHeight');
      g += `<rect x="${X(-V.revealWidth! / 2)}" y="${Y(V.revealHeight!)}" width="${V.revealWidth! * k}" height="${V.revealHeight! * k}" fill="none" stroke="${reveal ? 'var(--accent)' : 'var(--muted)'}" stroke-dasharray="5 4" stroke-width="${reveal ? 3 : 1.2}"/>`;
      g += rect(V.clearWidth!, V.clearHeight!, 0, ['clearWidth', 'clearHeight'], 'var(--accent-soft)');
      g += dimH(V.frameWidth!, V.frameHeight! + 0.02, 'frameWidth') + dimH(V.revealWidth!, V.revealHeight! - 0.06, 'revealWidth') + dimH(V.clearWidth!, V.clearHeight! / 2, 'clearWidth');
      g += dimV(V.frameWidth! / 2 + 0.05, 0, V.frameHeight!, 'frameHeight') + dimV(V.revealWidth! / 2 - 0.02, 0, V.revealHeight!, 'revealHeight') + dimV(0, 0, V.clearHeight!, 'clearHeight');
    }
    const chosen = list.find((m) => m.key === sel);
    if (chosen?.detail?.group === 'depth') g += `<text x="12" y="20" font-size="13" fill="var(--muted)">${esc(t('skDepthHidden'))}</text>`;
    const svgEl = $('sk-elevation') as unknown as SVGSVGElement;
    svgEl.setAttribute('viewBox', `0 0 ${Wd} ${Hd}`);
    svgEl.innerHTML = g;

    // The values, grouped by width, height and depth; the chosen one marked.
    const rows = $('sk-detail-rows');
    const keep = el.scrollTop;
    const focused = rows.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
    const out: HTMLElement[] = [];
    let group = '';
    for (const m of list) {
      if (m.detail!.group !== group) {
        group = m.detail!.group;
        const h = document.createElement('p');
        h.className = 'sk-detail__group';
        h.textContent = t(GROUP_TEXT[m.detail!.group]);
        out.push(h);
      }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sk-drow';
      b.dataset.key = m.key;
      b.setAttribute('aria-pressed', String(m.key === sel));
      const name = document.createElement('span');
      name.textContent = detailShort(m);
      const value = document.createElement('span');
      value.className = 'sk-drow__value';
      value.style.color = COLOUR[m.state];
      value.textContent = tagText(m.value, m.state);
      const said = document.createElement('span');
      said.className = 'visually-hidden';
      said.textContent = `, ${stateText(m)}`;
      b.append(name, value, said);
      out.push(b);
    }
    rows.replaceChildren(...out);
    el.scrollTop = keep;
    if (focused) rows.querySelector<HTMLElement>(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
    const row = sel ? rows.querySelector<HTMLElement>(`[data-key="${CSS.escape(sel)}"]`) : null;
    if (row && el.dataset.sel !== sel) {
      const top = row.offsetTop;
      const bottom = top + row.offsetHeight;
      if (top < el.scrollTop + 10) el.scrollTop = top - 40;
      else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight + 10;
    }
    el.dataset.sel = sel ?? '';
  }
  $('sk-detail-rows').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-key]');
    if (b) select(b.dataset.key);
  });
  $('sk-lintel').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-lintel]');
    const s = sketch();
    if (!b || !s || !detailOpen) return;
    change(setLintel(s, detailOpen, b.dataset.lintel as Lintel));
    render();
  });
  function closeDetail() {
    const id = detailOpen;
    detailOpen = undefined;
    sel = id ? `width:${id}` : sel;
    render();
  }
  $('sk-detail-close').addEventListener('click', closeDetail);
  $('sk-detail-open').addEventListener('click', () => {
    const s = sketch();
    const o = measureOf(sel)?.opening;
    if (!s || !o) return;
    if (detailOpen === o.id) {
      closeDetail();
      return;
    }
    if (!o.detailed) change(openDetail(s, o.id));
    detailOpen = o.id;
    const list = detailMeasures(sketch()!.openings.find((q) => q.id === o.id)!);
    sel = (list.find((m) => m.state === 'estimated') ?? list[0])!.key;
    render();
  });

  /* ---------- on to openPlan3D ---------- */

  let shared = '';
  function share() {
    const s = sketch();
    $('sk-share').hidden = !s;
    if (!s) return;
    const plan = flatPlan() ?? toHandoff(s, host.name());
    const json = JSON.stringify(plan);
    if (json === shared) return;
    shared = json;
    void openPlanLink(plan).then((link) => {
      if (shared !== json) return;
      const a = $<HTMLAnchorElement>('sk-openplan');
      a.hidden = !link;
      if (link) a.href = link;
    });
    backToDomusVox(json);
  }
  /** "Back to DomusVox on <host>": the whole floor, with the room ids, after the # of DomusVox's address. */
  function backToDomusVox(json: string) {
    const link = host.domusvox();
    const back = link?.returnTo;
    $('sk-domusvox-box').hidden = !back;
    if (!link || !back) return;
    const rooms = host.rooms();
    const a = $<HTMLAnchorElement>('sk-domusvox');
    a.textContent = t('skBackToDomusVox', { host: new URL(back).host });
    const loose = looseRooms(rooms);
    $('sk-domusvox-hint').textContent = loose.length ? t('skBackLoose', { rooms: loose.map((r) => r.name).join(', ') }) : t('skBackHint');
    void tripLink(floorForDomusVox(link, rooms), back, TO_DOMUSVOX).then((made) => {
      if (shared !== json || !made) return;
      a.href = made;
    });
  }
  $('sk-openplan-file').addEventListener('click', () => {
    const s = sketch();
    if (s) host.download(`${JSON.stringify(flatPlan() ?? toHandoff(s, host.name()), null, 2)}\n`, 'application/json', openPlanFileName(host.name()));
  });
  /** The joined rooms as one plan, when this room is joined with others. */
  function flatPlan() {
    if (!F || F.group.length < 2) return undefined;
    return flatHandoff(F.all, F.flat, F.group, Object.fromEntries(F.rooms.map((r) => [r.id, r.name])));
  }

  /* ---------- where a door leads: the same door in another room of the project ---------- */

  let leadsFor: string | undefined;
  function closeLeads() {
    leadsFor = undefined;
    $('sk-leads-box').hidden = true;
    $('sk-leads').setAttribute('aria-expanded', 'false');
  }
  /** A small plan of a room with its doors numbered, so the right one is easy to find. */
  function miniPlan(sk: Sketch): SVGSVGElement {
    const xs = sk.corners.map((p) => p.x);
    const ys = sk.corners.map((p) => p.y);
    const x0 = Math.min(...xs);
    const y0 = Math.min(...ys);
    const k = Math.min(104 / (Math.max(...xs) - x0 || 1), 64 / (Math.max(...ys) - y0 || 1));
    const P = (q: Point) => ({ x: 8 + (q.x - x0) * k, y: 8 + (q.y - y0) * k });
    let h = `<polygon points="${sk.corners.map(P).map((p) => `${p.x},${p.y}`).join(' ')}" fill="var(--accent-soft)" stroke="var(--text)" stroke-width="2"/>`;
    for (const o of sk.openings) {
      const a = P(along(sk, o.wall, o.at));
      const b = P(along(sk, o.wall, o.at + o.width));
      const door = o.kind === 'door';
      h += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${door ? 'var(--accent)' : 'var(--surface)'}" stroke-width="4"/>`;
      if (door) {
        const inn = outward(sk, o.wall);
        const m = { x: (a.x + b.x) / 2 - inn.x * 9, y: (a.y + b.y) / 2 - inn.y * 9 };
        h += `<text x="${m.x}" y="${m.y + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--text)">${o.number}</text>`;
      }
    }
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    el.setAttribute('viewBox', `0 0 ${16 + (Math.max(...xs) - x0) * k} ${16 + (Math.max(...ys) - y0) * k}`);
    el.setAttribute('aria-hidden', 'true');
    el.classList.add('sk-mini');
    el.innerHTML = h;
    return el;
  }
  function leadButton(lead: string, title: string, sub: string, pressed: boolean): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.lead = lead;
    b.setAttribute('aria-pressed', String(pressed));
    const head = document.createElement('b');
    head.textContent = title;
    b.append(head, small(sub));
    return b;
  }
  function openLeads(o: Opening) {
    if (!F) return;
    leadsFor = o.id;
    const box = $('sk-leads-box');
    const intro = document.createElement('p');
    intro.textContent = t('skLeadsSub', { name: openingName(o) });
    const parts: HTMLElement[] = [intro];
    const others = F.rooms.filter((r) => r.id !== F!.cur);
    for (const r of others) {
      const sec = document.createElement('div');
      sec.className = 'sk-leads__room';
      const head = document.createElement('b');
      head.textContent = r.name;
      sec.append(head);
      const doors = r.sketch?.openings.filter((q) => q.kind === 'door') ?? [];
      if (!r.sketch) sec.append(small(t('skLeadsNoSketch')));
      else if (!doors.length) sec.append(miniPlan(r.sketch), small(t('skLeadsNoDoor')));
      else {
        const list = document.createElement('div');
        list.className = 'sk-leads__doors';
        for (const q of doors) {
          const p = partner(F.all, q);
          const mine = p?.survey === F.cur && p.opening.id === o.id;
          const sub = mine ? t('skLeadsHere') : q.leadsTo === 'outside' ? t('skOutside') : p ? t('skLeadsTaken', { name: roomName(p.survey) }) : t('skLeadsFree');
          list.append(leadButton(`${r.id}|${q.id}`, openingName(q), sub, mine));
        }
        sec.append(miniPlan(r.sketch), list);
      }
      parts.push(sec);
    }
    if (!others.some((r) => r.sketch)) parts.push(small(t('skLeadsNone')));
    const row = document.createElement('div');
    row.className = 'sk-leads__doors';
    row.append(
      leadButton('outside', t('skLeadsOutside'), t('skLeadsOutsideSub'), o.leadsTo === 'outside'),
      leadButton('none', t('skLeadsUnknown'), t('skLeadsUnknownSub'), !o.leadsTo),
    );
    parts.push(row);
    box.replaceChildren(...parts);
    box.hidden = false;
    $('sk-leads').setAttribute('aria-expanded', 'true');
    box.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
  }
  $('sk-leads').addEventListener('click', () => {
    const o = measureOf(sel)?.opening;
    if (!o) return;
    if (leadsFor === o.id) closeLeads();
    else openLeads(o);
  });
  $('sk-leads-box').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-lead]');
    const s = sketch();
    const o = measureOf(sel)?.opening;
    if (!b || !s || !o || !F) return;
    const lead = b.dataset.lead!;
    const [survey, opening] = lead.split('|') as [string, string | undefined];
    const target = lead === 'outside' ? 'outside' : lead === 'none' ? undefined : { survey, opening: opening! };
    const changed = joinDoors({ ...F.all, [F.cur]: s }, { survey: F.cur, opening: o.id }, target);
    const own = changed[F.cur];
    if (!own) return;
    delete changed[F.cur];
    const wasAlone = F.group.length < 2;
    change(own, changed);
    closeLeads();
    render();
    $('sk-leads').focus();
    if (target === 'outside') toast(t('skLeadsOutsideToast', { name: openingName(o) }));
    else if (!target) toast(t('skLeadsCleared', { name: openingName(o) }));
    else {
      const q = F.all[target.survey]?.openings.find((x) => x.id === target.opening);
      toast(t('skLeadsJoined', { name: openingName(o), room: roomName(target.survey), door: q ? openingName(q) : '' }));
      if (wasAlone) fitAll();
    }
  });
  $('sk-goto').addEventListener('click', () => {
    const o = measureOf(sel)?.opening;
    const p = o && F ? partner(F.all, o) : undefined;
    if (p) host.openRoom(p.survey);
  });
  /** The rooms this one is joined with stay in step: a door's width goes to its partner too. */
  function partnerWidth(s: Sketch, k: string): Record<string, Sketch> | undefined {
    const p = parseKey(k);
    const o = p?.kind === 'width' ? s.openings.find((q) => q.id === p.id) : undefined;
    const other = o && F ? partner(F.all, o) : undefined;
    if (!o || !other) return undefined;
    const c = structuredClone(other.sketch);
    const q = c.openings.find((x) => x.id === other.opening.id)!;
    q.width = o.width;
    q.widthMeasured = o.widthMeasured;
    return { [other.survey]: c };
  }

  /* ---------- measuring ---------- */

  function commit(k: string, v: number, how: string) {
    const s = sketch();
    if (!s) return;
    const after = record(s, k, v, tol());
    change(after, partnerWidth(after, k));
    sel = k;
    render();
    const m = measureOf(k);
    if (m) toast(t('skTook', { name: nameOf(m), value: host.length(v), how }));
    advance(k);
  }
  function advance(from: string) {
    const s = sketch();
    if (!s) return;
    const nx = next(s, from, tol(), { checks: host.checks() });
    sel = nx;
    render();
    const o = parseKey(from)?.kind === 'detail' ? measureOf(from)?.opening ?? s.openings.find((q) => from.includes(`:${q.id}:`)) : undefined;
    if (nx) focusOn(nx);
    else toast(o ? t('skDetailDone', { name: openingName(o) }) : t('skAllMeasured'));
  }
  /** A value from the laser or typed in: for the help under way, else the chosen or next measure. */
  function take(v: number, how: string): boolean {
    const s = sketch();
    if (!s) return false;
    if (mode) {
      feed(v);
      return true;
    }
    const k = sel ?? next(s, undefined, tol(), { checks: host.checks() });
    if (!k) {
      toast(t('skAllMeasured'));
      return false;
    }
    commit(k, v, how);
    return true;
  }

  /* ---------- "Can't reach it?" ---------- */

  const HELP_TEXT: Record<Help, [TextKey, TextKey]> = {
    parts: ['skHelpParts', 'skHelpPartsSub'],
    diagonal: ['skHelpDiagonal', 'skHelpDiagonalSub'],
    opposite: ['skHelpOpposite', 'skHelpOppositeSub'],
    indirect: ['skHelpIndirect', 'skHelpIndirectSub'],
    later: ['skHelpLater', 'skHelpLaterSub'],
  };
  $('sk-cant').addEventListener('click', () => {
    const s = sketch();
    if (!s || !sel) return;
    const box = $('sk-helps');
    const open = box.hidden;
    box.replaceChildren(
      ...helps(s, sel, tol()).map((h) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.help = h;
        const title = document.createElement('b');
        title.textContent = t(HELP_TEXT[h][0]);
        b.append(title, small(t(HELP_TEXT[h][1])));
        return b;
      }),
    );
    box.hidden = !open;
    $('sk-cant').setAttribute('aria-expanded', String(open));
    if (open) box.querySelector('button')?.focus();
  });
  $('sk-helps').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-help]');
    const s = sketch();
    if (!b || !s || !sel) return;
    const h = b.dataset.help as Help;
    const k = sel;
    const m = measureOf(k)!;
    $('sk-helps').hidden = true;
    $('sk-cant').setAttribute('aria-expanded', 'false');
    if (h === 'later') {
      change(later(s, k));
      toast(t('skLaterToast', { name: nameOf(m) }));
      advance(k);
    } else if (h === 'opposite') {
      const o = (wallOfKey(s, k) + 2) % 4;
      change(later(s, k));
      sel = `wall:${o}`;
      render();
      focusOn(sel);
      toast(t('skOppositeToast', { wall: wallName(o), name: nameOf(m) }));
    } else {
      mode = { type: h, key: k, values: [] };
      render();
      $('sk-value').focus();
    }
  });
  $('sk-sum').addEventListener('click', () => {
    if (!mode) return;
    const m = mode;
    mode = null;
    const sum = Math.round(m.values.reduce((a, b) => a + b, 0) * 1000) / 1000;
    commit(m.key, sum, t('skHowParts', { n: m.values.length }));
  });
  $('sk-stop').addEventListener('click', () => {
    mode = null;
    render();
  });

  function derived(k: string, v: number, via: 'diagonal' | 'indirect') {
    const s = sketch()!;
    change(derive(s, k, v, via));
    mode = null;
    sel = k;
    render();
    const m = measureOf(k);
    if (m) toast(t('skDerived', { name: nameOf(m), value: host.length(v), via: t(via === 'diagonal' ? 'skViaDiagonal' : 'skViaIndirect') }));
    advance(k);
  }
  function feed(v: number) {
    const s = sketch();
    const m = mode;
    if (!s || !m) return;
    if (m.type === 'parts') {
      m.values.push(v);
      render();
      return;
    }
    if (m.type === 'indirect') {
      m.values.push(v);
      if (m.values.length < 2) {
        render();
        return;
      }
      const r = indirect(m.values[0]!, m.values[1]!);
      if (r === undefined) {
        m.values = [];
        toast(t('skIndirectOrder'));
        render();
        return;
      }
      derived(m.key, Math.round(r * 1000) / 1000, 'indirect');
      return;
    }
    const i = wallOfKey(s, m.key);
    const j = (i + 1) % s.corners.length;
    const res = recordDiagonal(s, i, v, tol());
    if (res.outcome === 'needNeighbour') {
      mode = null;
      sel = `wall:${j}`;
      render();
      focusOn(sel);
      toast(t('skNeedNeighbour', { wall: wallName(j), wall2: wallName(i) }));
    } else if (res.outcome === 'tooShort') toast(t('skTooShort'));
    else if (res.outcome === 'checked') {
      change(res.sketch);
      mode = null;
      render();
      const e = Math.hypot(wallLength(s, i), wallLength(s, j));
      const st = judge(tol(), v - e, e);
      toast(st === 'measured' ? t('skSquare', { value: host.length(v) }) : st === 'tolerance' ? t('skSquareTolerance', { value: host.length(v), dev: cm(v - e) }) : t('skNotSquare', { value: host.length(v) }));
    } else {
      history.push({ own: s });
      host.keep(res.sketch);
      mode = null;
      sel = m.key;
      render();
      const w = measureOf(m.key);
      if (w) toast(t('skDerived', { name: nameOf(w), value: host.length(w.value), via: t('skViaDiagonal') }));
      advance(m.key);
    }
  }

  $('sk-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $<HTMLInputElement>('sk-value');
    const v = host.parse(input.value);
    if (v === null || !(v > 0.05 && v < 100)) {
      toast(t('skInvalid'));
      input.setAttribute('aria-invalid', 'true');
      return;
    }
    input.removeAttribute('aria-invalid');
    input.value = '';
    if (!take(v, t('skHowTyped')) && !sel) toast(t('skPickFirst'));
  });
  $('sk-measure').addEventListener('click', () => host.measure());

  /* ---------- the room: draw, example, again, undo ---------- */

  function finishStroke(pts: Point[]) {
    stroke = null;
    const r = recognise(pts.map(toW));
    if (!r) {
      toast(t('skNotRecognised'));
      render();
      return;
    }
    const rough = host.size();
    change(newSketch(rough ? fitToSize(r, rough.a, rough.b) : r, DEFAULT_HEIGHT));
    const n = r.corners.length;
    const shape = n === 4 && !r.slanted ? t('skRectangle') : n === 6 && !r.slanted ? t('skLShape') : t('skWalls', { n });
    sel = undefined;
    R = review(sketch()!, tol());
    cam = fitView(sketch()!);
    render();
    $('sk-ask-text').textContent = `${r.slanted ? t('skRecognisedSlanted', { shape, n: r.slanted }) : t('skRecognised', { shape })} ${t('skAskFits')}`;
    ask(true);
    $('sk-ask-ok').focus({ preventScroll: true });
    host.shaped(shape);
    // The pieces nod once, so it is clear they can be dragged.
    if (!reduceMotion()) {
      for (const [k, id] of ['sk-door', 'sk-window', 'sk-shaft'].entries()) {
        const b = $(id);
        b.classList.remove('nudge');
        window.setTimeout(() => b.classList.add('nudge'), 600 + k * 250);
      }
    }
  }
  $('sk-example').addEventListener('click', () => {
    if (sketch() || !W) return;
    const u = Math.min(W, H) / 10;
    const ox = W / 2 - 3.4 * u;
    const oy = H / 2 - 3 * u;
    const corners = [[0, 0], [7, 0.3], [6.8, 3.2], [4.1, 3.1], [4.3, 6.1], [-0.2, 5.9], [0.1, 0.2]] as const;
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
    const pts: Point[] = [];
    for (let k = 0; k < corners.length - 1; k++) {
      const a = corners[k]!;
      const b = corners[k + 1]!;
      for (let f = 0; f < 1; f += 0.08) pts.push({ x: ox + (a[0] + (b[0] - a[0]) * f) * u + rnd() * 5, y: oy + (a[1] + (b[1] - a[1]) * f) * u + rnd() * 5 });
    }
    if (reduceMotion()) {
      finishStroke(pts);
      return;
    }
    stroke = [];
    let i = 0;
    const step = () => {
      stroke!.push(...pts.slice(i, i + 3));
      i += 3;
      draw();
      if (i < pts.length) requestAnimationFrame(step);
      else finishStroke(pts);
    };
    step();
  });
  $('sk-ask-ok').addEventListener('click', () => ask(false));
  $('sk-ask-redraw').addEventListener('click', () => $('sk-redraw').click());
  $('sk-redraw').addEventListener('click', () => {
    change(undefined);
    sel = undefined;
    mode = null;
    emptyView();
    render();
    toast(t('skRedrawn'));
  });
  $('sk-undo').addEventListener('click', () => {
    if (!history.length) return;
    const was = sketch();
    const step = history.pop()!;
    if (step.others) host.keepMany(step.others);
    host.keep(step.own);
    mode = null;
    const s = sketch();
    if (!s) emptyView();
    else if (!was) cam = fitView(s);
    render();
    toast(t('skUndone'));
  });

  /* ---------- zoom ---------- */

  const zoomBy = (f: number) => animateTo({ x: cam.x, y: cam.y, s: Math.max(15, Math.min(400, cam.s * f)) });
  $('sk-zoom-in').addEventListener('click', () => zoomBy(1.4));
  $('sk-zoom-out').addEventListener('click', () => zoomBy(1 / 1.4));
  /** The whole flat in sight, or the room alone. */
  function fitAll() {
    const s = sketch();
    if (!s) return;
    const pts = [...s.corners, ...neighbours().flatMap((r) => r.corners)];
    animateTo(fitView({ ...s, corners: pts }));
  }
  $('sk-all').addEventListener('click', fitAll);

  /* ---------- pointers on the drawing: draw, pan, pinch, tap, slide an opening ---------- */

  const pointers = new Map<number, Point>();
  let gesture: Gesture | null = null;
  const pos = (e: PointerEvent | WheelEvent): Point => {
    const r = stage.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  svg.addEventListener('pointerdown', (e) => {
    svg.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, pos(e));
    if (pointers.size === 2) {
      stroke = null;
      const [a, b] = [...pointers.values()] as [Point, Point];
      gesture = { type: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, m0: toW({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), s0: cam.s };
      return;
    }
    const target = e.target as Element;
    const tag = target.closest('[data-key]');
    const op = target.closest('[data-opening]');
    const s = sketch();
    if (!s) {
      stroke = [pos(e)];
      gesture = { type: 'draw' };
    } else if (tag) gesture = { type: 'tap', key: tag.getAttribute('data-key')! };
    else if (op) gesture = { type: 'opening', id: op.getAttribute('data-opening')!, moved: 0, before: s };
    else gesture = { type: 'pan', last: pos(e), moved: 0, room: target.closest('[data-survey]')?.getAttribute('data-survey') ?? undefined };
  });
  svg.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const p = pos(e);
    pointers.set(e.pointerId, p);
    const g = gesture;
    if (!g) return;
    if (g.type === 'pinch' && pointers.size >= 2) {
      const [a, b] = [...pointers.values()] as [Point, Point];
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const sc = Math.max(15, Math.min(400, (g.s0! * Math.hypot(a.x - b.x, a.y - b.y)) / g.d0!));
      cam = { s: sc, x: g.m0!.x - (m.x - W / 2) / sc, y: g.m0!.y - (m.y - H / 2) / sc };
      draw();
    } else if (g.type === 'draw' && stroke) {
      stroke.push(p);
      draw();
    } else if (g.type === 'pan') {
      cam.x -= (p.x - g.last!.x) / cam.s;
      cam.y -= (p.y - g.last!.y) / cam.s;
      g.moved! += Math.abs(p.x - g.last!.x) + Math.abs(p.y - g.last!.y);
      g.last = p;
      draw();
    } else if (g.type === 'opening') {
      const s = sketch()!;
      const o = s.openings.find((q) => q.id === g.id);
      if (!o) return;
      const a = corner(s, o.wall);
      const d = direction(s, o.wall);
      const q = toW(p);
      const moved = moveOpening(s, o.id, (q.x - a.x) * d.x + (q.y - a.y) * d.y);
      if (moved !== s) {
        host.keep(moved);
        g.moved! += 1;
        render();
      }
    }
  });
  const up = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    const g = gesture;
    if (pointers.size === 0) gesture = null;
    else if (g?.type === 'pinch') gesture = { type: 'none' };
    if (!g) return;
    if (g.type === 'draw' && stroke) {
      if (stroke.length > 8) finishStroke(stroke);
      else {
        stroke = null;
        draw();
      }
    } else if (g.type === 'tap') select(sel === g.key ? undefined : g.key);
    else if (g.type === 'opening') {
      if (g.moved) {
        history.push({ own: g.before });
        render();
      } else select(`width:${g.id}`);
    } else if (g.type === 'pan' && g.moved! < 6) {
      if (g.room) host.openRoom(g.room);
      else select(undefined);
    }
  };
  svg.addEventListener('pointerup', up);
  svg.addEventListener('pointercancel', up);
  svg.addEventListener(
    'wheel',
    (e) => {
      if (!sketch()) return;
      e.preventDefault();
      const p = pos(e);
      const before = toW(p);
      const sc = Math.max(15, Math.min(400, cam.s * Math.exp(-e.deltaY * 0.0015)));
      cam = { s: sc, x: before.x - (p.x - W / 2) / sc, y: before.y - (p.y - H / 2) / sc };
      draw();
    },
    { passive: false },
  );
  svg.addEventListener('keydown', (e) => {
    const room = (e.target as Element).closest?.('[data-survey]');
    if (room && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      host.openRoom(room.getAttribute('data-survey')!);
      return;
    }
    const k = (e.target as Element).closest?.('[data-key]');
    if (k && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      select(k.getAttribute('data-key')!);
      $('sk-value').focus();
    }
  });
  function select(k: string | undefined) {
    sel = k;
    mode = null;
    $<HTMLInputElement>('sk-value').value = '';
    render();
  }

  /* ---------- doors and windows: drag from the bar onto a wall, or tap ---------- */

  function nearestWall(p: Point) {
    const s = sketch()!;
    let best: { wall: number; dist: number; along: number } | null = null;
    s.corners.forEach((_, i) => {
      const a = toS(corner(s, i));
      const b = toS(corner(s, i + 1));
      const d = { x: b.x - a.x, y: b.y - a.y };
      const L2 = d.x * d.x + d.y * d.y || 1;
      const f = Math.max(0, Math.min(1, ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / L2));
      const dist = Math.hypot(a.x + d.x * f - p.x, a.y + d.y * f - p.y);
      if (dist < 50 && (!best || dist < best.dist)) best = { wall: i, dist, along: f * wallLength(s, i) };
    });
    return best as { wall: number; dist: number; along: number } | null;
  }
  type Piece = OpeningKind | 'shaft';
  const pieceName = (k: Piece) => (k === 'shaft' ? t('skShaft') : kindName(k));
  function place(kind: Piece, wall: number, centre: number) {
    const s = sketch();
    if (!s) return;
    if (kind === 'shaft') {
      const r = placeShaft(s, wall, centre);
      if (!r || typeof r === 'string') {
        toast(t(r === 'blocked' ? 'skShaftBlocked' : 'skNoSpace'));
        return;
      }
      change(r.sketch);
      sel = `wall:${r.first}`;
      render();
      focusOn(sel);
      toast(t('skShaftPlaced', { n: r.shaft }));
      return;
    }
    const r = placeOpeningAnywhere(s, kind, wall, centre);
    if (!r) {
      toast(t('skNoSpace'));
      return;
    }
    change(r.sketch);
    sel = `width:${r.id}`;
    if (r.grown) cam = fitView(sketch()!);
    render();
    toast(t(r.grown ? 'skPlacedGrown' : 'skPlaced', { name: kindName(kind) }));
  }
  for (const id of ['sk-door', 'sk-window', 'sk-shaft']) {
    const btn = $<HTMLButtonElement>(id);
    const kind = btn.dataset.kind as Piece;
    let drag: { x: number; y: number; ghost: HTMLElement | null } | null = null;
    let dragged = false;
    btn.addEventListener('pointerdown', (e) => {
      if (!sketch()) return;
      btn.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, ghost: null };
      dragged = false;
    });
    btn.addEventListener('pointermove', (e) => {
      if (!drag) return;
      if (!drag.ghost && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) {
        drag.ghost = document.createElement('div');
        drag.ghost.className = 'sk-ghost';
        drag.ghost.setAttribute('aria-hidden', 'true');
        stage.append(drag.ghost);
      }
      if (drag.ghost) {
        const p = pos(e);
        const w = nearestWall(p);
        drag.ghost.style.left = `${p.x}px`;
        drag.ghost.style.top = `${p.y}px`;
        drag.ghost.textContent = w ? t('skOnWall', { name: pieceName(kind), wall: wallName(w.wall) }) : pieceName(kind);
        preview = w ? { kind, wall: w.wall, along: w.along } : null;
        draw();
      }
    });
    btn.addEventListener('pointerup', (e) => {
      if (!drag) return;
      const ghost = drag.ghost;
      drag = null;
      if (!ghost) return;
      dragged = true;
      ghost.remove();
      preview = null;
      const w = nearestWall(pos(e));
      if (w) place(kind, w.wall, w.along);
      else {
        draw();
        toast(t('skDropOnWall'));
      }
    });
    btn.addEventListener('pointercancel', () => {
      drag?.ghost?.remove();
      drag = null;
      preview = null;
      draw();
    });
    // A tap (or Enter) puts it on the chosen wall, else on the longest wall without openings.
    btn.addEventListener('click', () => {
      if (dragged) {
        dragged = false;
        return;
      }
      const s = sketch();
      if (!s) return;
      const p = sel ? parseKey(sel) : undefined;
      let wall = p?.kind === 'wall' ? p.index! : undefined;
      if (wall === undefined) {
        const free = s.corners.map((_, i) => i).filter((i) => !openingsOn(s, i).length).sort((a, b) => wallLength(s, b) - wallLength(s, a));
        wall = free[0] ?? 0;
      }
      place(kind, wall, wallLength(s, wall) / 2);
    });
  }
  $('sk-remove').addEventListener('click', () => {
    const s = sketch();
    const o = measureOf(sel)?.opening;
    if (!s || !o) return;
    // Its partner door in the other room leads nowhere any more.
    const freed = o.leadsTo && o.leadsTo !== 'outside' && F ? joinDoors({ ...F.all, [F.cur]: s }, { survey: F.cur, opening: o.id }, undefined) : {};
    const own = freed[host.current()] ?? s;
    delete freed[host.current()];
    change(removeOpening(own, o.id), freed);
    if (detailOpen === o.id) detailOpen = undefined;
    sel = undefined;
    render();
    toast(t('skRemoved', { name: openingName(o) }));
  });

  // Focusing a label must not scroll the drawing inside its frame (overflow: clip where supported).
  for (const el of [stage, $('sketch')]) {
    el.addEventListener('scroll', () => {
      el.scrollTop = 0;
      el.scrollLeft = 0;
    });
  }
  /* ---------- full screen: more room to draw and measure ---------- */

  /** In full screen only a small ✕, named for screen readers (second hands-on test, #48). */
  function fullLabel() {
    $('sk-full-text').textContent = full ? '✕' : t('skFull');
    if (full) $('sk-full').setAttribute('aria-label', t('skFullEnd'));
    else $('sk-full').removeAttribute('aria-label');
    $('sk-full').title = full ? t('skFullEnd') : '';
  }

  function setFull(on: boolean) {
    if (on === full) return;
    full = on;
    $('sketch').classList.toggle('full', on);
    document.body.classList.toggle('sketch-full', on);
    fullLabel();
    if (on) ask(false);
    // The browser's own full screen hides its bars too, where it can; without it the page still fills the window.
    try {
      if (on && !document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => undefined);
      if (!on && document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
    } catch {
      // not available
    }
    requestAnimationFrame(() => {
      const s = sketch();
      if (s) cam = fitView(s);
      render();
    });
  }
  $('sk-full').addEventListener('click', () => setFull(!full));
  // The browser's own full screen may end by itself (a keyboard opening, a piece set in); the
  // sketch's stays until ✕ or Esc, so setting in or measuring never throws it out.
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && full && !e.defaultPrevented) setFull(false);
  });

  new ResizeObserver(() => {
    const was = W;
    const r = stage.getBoundingClientRect();
    W = r.width;
    H = r.height;
    if (!W) return;
    const s = sketch();
    if (!fitted || !was) {
      fitted = true;
      if (s) cam = fitView(s);
      else emptyView();
    }
    render();
  }).observe(stage);

  return {
    open() {
      ask(false);
      sel = undefined;
      detailOpen = undefined;
      shared = '';
      mode = null;
      history = [];
      stroke = null;
      closeLeads();
      fitted = false;
      const r = stage.getBoundingClientRect();
      W = r.width;
      H = r.height;
      if (W) {
        fitted = true;
        const s = sketch();
        if (s) cam = fitView(s);
        else emptyView();
      }
      render();
    },
    render,
    reading: (meters) => take(meters, t('skHowMeasured')),
  };
}
