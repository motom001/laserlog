// Doors, windows and shafts: drag from the bar onto a wall, or tap.
// Part of the room sketch (sketchview.ts); `ctx` holds the shared state and the other parts (sketchctx.ts).

import {
  corner,
  openingsOn,
  parseKey,
  placeOpeningAnywhere,
  placeShaft,
  removeOpening,
  wallLength,
  joinDoors,
  type Point,
} from '../sketch';
import { $, type Ctx, type Piece } from './sketchctx';

export function sketchPlace(ctx: Ctx) {
  const { host } = ctx;
  const { t } = host;

  /* ---------- doors and windows: drag from the bar onto a wall, or tap ---------- */

  function nearestWall(p: Point) {
    const s = ctx.sketch()!;
    let best: { wall: number; dist: number; along: number } | null = null;
    s.corners.forEach((_, i) => {
      const a = ctx.toS(corner(s, i));
      const b = ctx.toS(corner(s, i + 1));
      const d = { x: b.x - a.x, y: b.y - a.y };
      const L2 = d.x * d.x + d.y * d.y || 1;
      const f = Math.max(0, Math.min(1, ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / L2));
      const dist = Math.hypot(a.x + d.x * f - p.x, a.y + d.y * f - p.y);
      if (dist < 50 && (!best || dist < best.dist)) best = { wall: i, dist, along: f * wallLength(s, i) };
    });
    return best as { wall: number; dist: number; along: number } | null;
  }
  const pieceName = (k: Piece) => (k === 'shaft' ? t('skShaft') : ctx.kindName(k));
  function place(kind: Piece, wall: number, centre: number) {
    const s = ctx.sketch();
    if (!s) return;
    if (kind === 'shaft') {
      const r = placeShaft(s, wall, centre);
      if (!r || typeof r === 'string') {
        ctx.toast(t(r === 'blocked' ? 'skShaftBlocked' : 'skNoSpace'));
        return;
      }
      ctx.change(r.sketch);
      ctx.sel = `wall:${r.first}`;
      // The view stays where it is, as for a door or a window (#61).
      ctx.render();
      ctx.toast(t('skShaftPlaced', { n: r.shaft }));
      return;
    }
    const r = placeOpeningAnywhere(s, kind, wall, centre);
    if (!r) {
      ctx.toast(t('skNoSpace'));
      return;
    }
    ctx.change(r.sketch);
    ctx.sel = `width:${r.id}`;
    if (r.grown) ctx.cam = ctx.fitView(ctx.sketch()!);
    ctx.render();
    ctx.toast(t(r.grown ? 'skPlacedGrown' : 'skPlaced', { name: ctx.kindName(kind) }));
  }
  for (const id of ['sk-door', 'sk-window', 'sk-shaft']) {
    const btn = $<HTMLButtonElement>(id);
    const kind = btn.dataset.kind as Piece;
    let drag: { x: number; y: number; ghost: HTMLElement | null } | null = null;
    let dragged = false;
    btn.addEventListener('pointerdown', (e) => {
      if (!ctx.sketch()) return;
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
        ctx.stage.append(drag.ghost);
      }
      if (drag.ghost) {
        const p = ctx.pos(e);
        const w = nearestWall(p);
        drag.ghost.style.left = `${p.x}px`;
        drag.ghost.style.top = `${p.y}px`;
        drag.ghost.textContent = w ? t('skOnWall', { name: pieceName(kind), wall: ctx.wallName(w.wall) }) : pieceName(kind);
        ctx.preview = w ? { kind, wall: w.wall, along: w.along } : null;
        ctx.draw();
      }
    });
    btn.addEventListener('pointerup', (e) => {
      if (!drag) return;
      const ghost = drag.ghost;
      drag = null;
      if (!ghost) return;
      dragged = true;
      ghost.remove();
      ctx.preview = null;
      const w = nearestWall(ctx.pos(e));
      if (w) place(kind, w.wall, w.along);
      else {
        ctx.draw();
        ctx.toast(t('skDropOnWall'));
      }
    });
    btn.addEventListener('pointercancel', () => {
      drag?.ghost?.remove();
      drag = null;
      ctx.preview = null;
      ctx.draw();
    });
    // A tap (or Enter) puts it on the chosen wall, else on the longest wall without openings.
    btn.addEventListener('click', () => {
      if (dragged) {
        dragged = false;
        return;
      }
      const s = ctx.sketch();
      if (!s) return;
      const p = ctx.sel ? parseKey(ctx.sel) : undefined;
      let wall = p?.kind === 'wall' ? p.index! : undefined;
      if (wall === undefined) {
        const free = s.corners.map((_, i) => i).filter((i) => !openingsOn(s, i).length).sort((a, b) => wallLength(s, b) - wallLength(s, a));
        wall = free[0] ?? 0;
      }
      place(kind, wall, wallLength(s, wall) / 2);
    });
  }
  $('sk-remove').addEventListener('click', () => {
    const s = ctx.sketch();
    const o = ctx.measureOf(ctx.sel)?.opening;
    if (!s || !o) return;
    // Its partner door in the other room leads nowhere any more.
    const freed = o.leadsTo && o.leadsTo !== 'outside' && ctx.F ? joinDoors({ ...ctx.F.all, [ctx.F.cur]: s }, { survey: ctx.F.cur, opening: o.id }, undefined) : {};
    const own = freed[host.current()] ?? s;
    delete freed[host.current()];
    ctx.change(removeOpening(own, o.id), freed);
    if (ctx.detailOpen === o.id) ctx.detailOpen = undefined;
    ctx.sel = undefined;
    ctx.render();
    ctx.toast(t('skRemoved', { name: ctx.openingName(o) }));
  });

  // Focusing a label must not scroll the drawing inside its frame (overflow: clip where supported).
  for (const el of [ctx.stage, $('sketch')]) {
    el.addEventListener('scroll', () => {
      el.scrollTop = 0;
      el.scrollLeft = 0;
    });
  }
}
