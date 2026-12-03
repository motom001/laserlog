// The project overview (second hands-on test, #49, mockup "Ablauf für Einsteiger"): a tap
// on a project shows all its rooms, the plan of the whole flat as far as the rooms are
// joined door to door (#37), which door leads where, and export, for the whole project or
// one room, in the format chosen. "Do what you want to do where you want to do it."

import { layout, place, flatHandoff, joined, toHandoff, openPlanLink, type Handoff, type Point, type Sketch } from '../sketch';
import type { TextKey } from './i18n';
import type { RoughSize } from './model';

export interface OverviewRoom {
  id: string;
  name: string;
  size?: RoughSize;
  sketch?: Sketch;
  measurements: number;
}

export interface OverviewHost {
  t: (key: TextKey, vars?: Record<string, string | number>) => string;
  /** A number in metres with two decimals, e.g. "4,20". */
  metres: (m: number) => string;
  name: () => string;
  note: () => string;
  rooms: () => OverviewRoom[];
  edit: () => void;
  addRoom: () => void;
  /** Saves the measurements of these rooms as a table, or as a laserlog file; returns the file name. */
  csv: (ids: string[], name: string) => string;
  json: (ids: string[], name: string) => string;
}

const $ = (id: string) => document.getElementById(id)!;
const SVG = 'http://www.w3.org/2000/svg';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: (Node | string | null)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids.filter((k): k is Node | string => k !== null));
  return e;
}
function svgEl(tag: string, attrs: Record<string, string | number>, text?: string) {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text) e.textContent = text;
  return e;
}
function button(text: string, act: () => void, cls = '') {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', act);
  return b;
}

/** Width and depth of a room: from its drawing, else from its rough size. */
export function roomBox(r: OverviewRoom): [number, number] | null {
  if (r.sketch) {
    const xs = r.sketch.corners.map((p) => p.x);
    const ys = r.sketch.corners.map((p) => p.y);
    return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  }
  if (r.size) return [r.size.a, r.size.b ?? r.size.a * 0.75];
  return null;
}

interface Piece {
  room: OverviewRoom;
  /** Outline in flat coordinates (metres), or a box for a room not drawn yet. */
  outline: Point[];
  drawn: boolean;
}

/** The rooms laid out: each joined group as #37 puts it, the groups and undrawn rooms side by side. */
function planPieces(rooms: OverviewRoom[]): { pieces: Piece[]; groups: number } {
  const sketches = Object.fromEntries(rooms.map((r) => [r.id, r.sketch]));
  const order = rooms.map((r) => r.id);
  const flat = layout(sketches, order);
  const pieces: Piece[] = [];
  const done = new Set<string>();
  let x = 0;
  let groups = 0;
  const GAP = 1.2;
  for (const r of rooms) {
    if (done.has(r.id)) continue;
    if (r.sketch) {
      const ids = joined(flat, order, r.id).filter((id) => sketches[id]);
      groups += 1;
      const outlines = ids.map((id) => ({ id, pts: sketches[id]!.corners.map((p) => place(flat.placements[id]!, p)) }));
      const all = outlines.flatMap((o) => o.pts);
      const minX = Math.min(...all.map((p) => p.x));
      const minY = Math.min(...all.map((p) => p.y));
      for (const o of outlines) {
        done.add(o.id);
        pieces.push({ room: rooms.find((q) => q.id === o.id)!, outline: o.pts.map((p) => ({ x: p.x - minX + x, y: p.y - minY })), drawn: true });
      }
      x += Math.max(...all.map((p) => p.x)) - minX + GAP;
    } else {
      done.add(r.id);
      const [w, h] = roomBox(r) ?? [3, 3];
      pieces.push({ room: r, outline: [{ x, y: 0 }, { x: x + w, y: 0 }, { x: x + w, y: h }, { x, y: h }], drawn: false });
      x += w + GAP;
    }
  }
  return { pieces, groups };
}

function planSvg(host: OverviewHost, rooms: OverviewRoom[]): SVGSVGElement {
  const { pieces } = planPieces(rooms);
  const xs = pieces.flatMap((p) => p.outline.map((q) => q.x));
  const ys = pieces.flatMap((p) => p.outline.map((q) => q.y));
  // Names above, sizes below each room, in a size that reads the same on a phone and wide.
  const font = Math.max(0.18, (Math.max(...xs) - Math.min(...xs)) / 28);
  const minX = Math.min(...xs) - 0.4;
  const minY = Math.min(...ys) - font * 2;
  const w = Math.max(...xs) + 0.4 - minX;
  const h = Math.max(...ys) + font * 2 - minY;
  const svg = svgEl('svg', { viewBox: `${minX} ${minY} ${w} ${h}`, class: 'pp-plan', role: 'img', 'aria-label': host.t('ppPlanLabel', { name: host.name() }) }) as SVGSVGElement;
  for (const p of pieces) {
    const pts = p.outline.map((q) => `${q.x},${q.y}`).join(' ');
    svg.append(svgEl('polygon', { points: pts, class: p.drawn ? 'pp-room' : 'pp-room pp-room--empty' }));
    const cx = p.outline.reduce((a, q) => a + q.x, 0) / p.outline.length;
    const top = Math.min(...p.outline.map((q) => q.y));
    const bottom = Math.max(...p.outline.map((q) => q.y));
    svg.append(svgEl('text', { x: cx, y: top - font * 0.6, 'font-size': font, class: 'pp-name', 'text-anchor': 'middle' }, p.room.name));
    const box = roomBox(p.room);
    const sub = box ? `≈ ${host.metres(box[0])} × ${host.metres(box[1])}` : host.t('ppRoomEmpty');
    svg.append(svgEl('text', { x: cx, y: bottom + font * 1.3, 'font-size': font * 0.85, class: 'pp-sub', 'text-anchor': 'middle' }, sub));
  }
  return svg;
}

/** Which door of which room leads where. */
function links(host: OverviewHost, rooms: OverviewRoom[]): HTMLElement {
  const { t } = host;
  const doors = rooms.some((r) => r.sketch?.openings.some((o) => o.kind === 'door'));
  if (!doors) return el('p', 'hint', t('ppLinksEmpty'));
  const name = (id: string) => rooms.find((r) => r.id === id)?.name ?? '';
  return el(
    'ul',
    'pp-links',
    ...rooms.map((r) => {
      const ds = r.sketch?.openings.filter((o) => o.kind === 'door') ?? [];
      const what = !r.sketch
        ? t('ppDrawn')
        : ds.length
          ? ds
              .map((o) => {
                const door = t('skOpening', { kind: t('skDoor'), n: o.number });
                if (o.leadsTo === 'outside') return t('ppDoorOutside', { door });
                const to = o.leadsTo;
                if (to) {
                  const other = rooms.find((q) => q.id === to.survey)?.sketch?.openings.find((q) => q.id === to.opening);
                  const there = other ? `${name(to.survey)}, ${t('skOpening', { kind: t('skDoor'), n: other.number })}` : name(to.survey);
                  return t('ppDoorTo', { door, room: there });
                }
                return t('ppDoorOpen', { door });
              })
              .join(' · ')
          : t('ppNoDoor');
      return el('li', '', el('strong', '', r.name), el('span', '', what));
    }),
  );
}

/** The openPlan3D plan of these rooms: the largest joined group, or the one room. */
function planFor(rooms: OverviewRoom[], ids: string[]): Handoff | undefined {
  const sketches = Object.fromEntries(rooms.map((r) => [r.id, r.sketch]));
  const order = rooms.map((r) => r.id);
  const drawn = ids.filter((id) => sketches[id]);
  if (!drawn.length) return undefined;
  if (drawn.length === 1) return toHandoff(sketches[drawn[0]]!, rooms.find((r) => r.id === drawn[0])!.name);
  const flat = layout(sketches, order);
  const group = drawn.map((id) => joined(flat, order, id).filter((x) => drawn.includes(x))).sort((a, b) => b.length - a.length)[0];
  if (group.length === 1) return toHandoff(sketches[group[0]]!, rooms.find((r) => r.id === group[0])!.name);
  return flatHandoff(sketches, flat, group, Object.fromEntries(rooms.map((r) => [r.id, r.name])));
}

/** Asks for the format, each with one sentence what it is good for. */
export function exportDialog(host: OverviewHost, ids: string[], name: string) {
  const { t } = host;
  const dialog = el('dialog', 'name-dialog export-dialog');
  dialog.setAttribute('aria-labelledby', 'ex-title');
  const status = el('p', 'result');
  status.setAttribute('role', 'status');
  const title = el('h2', '', t('exTitle', { name }));
  title.id = 'ex-title';
  const choice = (label: string, sub: string, act: () => void) => {
    const b = button('', act, 'export-choice');
    b.append(el('span', 'export-choice__title', label), el('span', 'export-choice__sub', sub));
    return b;
  };
  const plan = el('a', 'export-choice', el('span', 'export-choice__title', t('exPlan')), el('span', 'export-choice__sub', t('exPlanSub')));
  plan.target = '_blank';
  plan.rel = 'noopener';
  plan.setAttribute('aria-disabled', 'true');
  const handoff = planFor(host.rooms(), ids);
  if (handoff) {
    void openPlanLink(handoff).then((link) => {
      if (!link) return;
      plan.href = link;
      plan.removeAttribute('aria-disabled');
    });
  } else plan.querySelector('.export-choice__sub')!.textContent = `${t('exPlanSub')} ${t('exPlanNone')}`;
  dialog.append(
    el(
      'div',
      'name-dialog__body',
      title,
      el('p', 'hint', t('exText')),
      el(
        'div',
        'export-choices',
        choice(t('exCsv'), t('exCsvSub'), () => (status.textContent = t('exDone', { file: host.csv(ids, name) }))),
        choice(t('exJson'), t('exJsonSub'), () => (status.textContent = t('exDone', { file: host.json(ids, name) }))),
        plan,
      ),
      el('p', 'hint', t('exLater')),
      status,
      el('div', 'name-dialog__buttons', el('span', 'spacer'), button(t('close'), () => dialog.close())),
    ),
  );
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  dialog.querySelector<HTMLButtonElement>('.export-choice')?.focus();
}

/** Fills the overview (#project-page). */
export function renderOverview(host: OverviewHost) {
  const { t } = host;
  const rooms = host.rooms();
  $('pp-title').textContent = host.name();
  $('pp-note').textContent = host.note();
  $('pp-note').hidden = !host.note();
  const { groups } = planPieces(rooms);
  const drawn = rooms.filter((r) => r.sketch).length;
  let say: TextKey = 'ppPlanApart';
  if (rooms.length < 2) say = 'ppPlanOne';
  else if (drawn === rooms.length && groups === 1) say = 'ppPlanJoined';
  $('pp-plan').replaceChildren(rooms.length ? planSvg(host, rooms) : el('p', 'hint', t('ppPlanEmpty')), el('p', 'hint', t(say)));
  $('pp-links').replaceChildren(links(host, rooms));
  $('pp-rooms').replaceChildren(
    ...rooms.map((r) => {
      const box = roomBox(r);
      const open = el('a', 'button-link', t('ppOpen'), el('span', 'visually-hidden', ` ${r.name}`));
      open.href = `#measure/s/${r.id}`;
      const exp = button(t('ppExportRoom'), () => exportDialog(host, [r.id], r.name), 'small');
      exp.append(el('span', 'visually-hidden', ` ${r.name}`));
      return el(
        'li',
        'tile pp-tile',
        el('span', 'tile-title', r.name),
        el('span', 'tile-sub', box ? `≈ ${host.metres(box[0])} × ${host.metres(box[1])} m` : t('ppRoomEmpty')),
        el('span', 'pp-tile__buttons', open, exp),
      );
    }),
  );
}

/** The buttons of the overview, wired once. */
export function setupOverview(host: OverviewHost) {
  $('pp-export').addEventListener('click', () => exportDialog(host, host.rooms().map((r) => r.id), host.name()));
  $('pp-edit').addEventListener('click', () => host.edit());
  $('pp-add').addEventListener('click', () => host.addRoom());
}
