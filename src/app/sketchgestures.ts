// The room: draw, example, again, undo; zoom; and the pointers on the drawing (draw, pan, pinch,
// tap, slide an opening).
// Part of the room sketch (sketchview.ts); `ctx` holds the shared state and the other parts (sketchctx.ts).

import {
  DEFAULT_HEIGHT,
  corner,
  direction,
  moveOpening,
  newSketch,
  recognise,
  fitToSize,
  review,
  type Point,
} from '../sketch';
import { type SketchGestures, $, reduceMotion, type Ctx, type Gesture } from './sketchctx';

export function sketchGestures(ctx: Ctx): SketchGestures {
  const { host } = ctx;
  const { t } = host;

  /* ---------- the room: draw, example, again, undo ---------- */

  function finishStroke(pts: Point[]) {
    ctx.stroke = null;
    const r = recognise(pts.map(ctx.toW));
    if (!r) {
      ctx.toast(t('skNotRecognised'));
      ctx.render();
      return;
    }
    const rough = host.size();
    ctx.change(newSketch(rough ? fitToSize(r, rough.a, rough.b) : r, DEFAULT_HEIGHT));
    const n = r.corners.length;
    const shape = n === 4 && !r.slanted ? t('skRectangle') : n === 6 && !r.slanted ? t('skLShape') : t('skWalls', { n });
    ctx.sel = undefined;
    ctx.R = review(ctx.sketch()!, ctx.tol());
    ctx.cam = ctx.fitView(ctx.sketch()!);
    ctx.render();
    $('sk-ask-text').textContent = `${r.slanted ? t('skRecognisedSlanted', { shape, n: r.slanted }) : t('skRecognised', { shape })} ${t('skAskFits')}`;
    ctx.ask(true);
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
    if (ctx.sketch() || !ctx.W) return;
    const u = Math.min(ctx.W, ctx.H) / 10;
    const ox = ctx.W / 2 - 3.4 * u;
    const oy = ctx.H / 2 - 3 * u;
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
    ctx.stroke = [];
    let i = 0;
    const step = () => {
      ctx.stroke!.push(...pts.slice(i, i + 3));
      i += 3;
      ctx.draw();
      if (i < pts.length) requestAnimationFrame(step);
      else finishStroke(pts);
    };
    step();
  });
  $('sk-ask-ok').addEventListener('click', () => ctx.ask(false));
  $('sk-ask-redraw').addEventListener('click', () => $('sk-redraw').click());
  $('sk-redraw').addEventListener('click', () => {
    ctx.change(undefined);
    ctx.sel = undefined;
    ctx.mode = null;
    ctx.emptyView();
    ctx.render();
    ctx.toast(t('skRedrawn'));
  });
  $('sk-undo').addEventListener('click', () => {
    if (!ctx.history.length) return;
    const was = ctx.sketch();
    const step = ctx.history.pop()!;
    if (step.others) host.keepMany(step.others);
    host.keep(step.own);
    ctx.mode = null;
    const s = ctx.sketch();
    if (!s) ctx.emptyView();
    else if (!was) ctx.cam = ctx.fitView(s);
    ctx.render();
    ctx.toast(t('skUndone'));
  });

  /* ---------- zoom ---------- */

  const zoomBy = (f: number) => ctx.animateTo({ x: ctx.cam.x, y: ctx.cam.y, s: Math.max(15, Math.min(400, ctx.cam.s * f)) });
  $('sk-zoom-in').addEventListener('click', () => zoomBy(1.4));
  $('sk-zoom-out').addEventListener('click', () => zoomBy(1 / 1.4));
  /** The whole flat in sight, or the room alone. */
  function fitAll() {
    const s = ctx.sketch();
    if (!s) return;
    const pts = [...s.corners, ...ctx.neighbours().flatMap((r) => r.corners)];
    ctx.animateTo(ctx.fitView({ ...s, corners: pts }));
  }
  $('sk-all').addEventListener('click', fitAll);

  /* ---------- pointers on the drawing: draw, pan, pinch, tap, slide an opening ---------- */

  const pointers = new Map<number, Point>();
  let gesture: Gesture | null = null;
  const pos = (e: PointerEvent | WheelEvent): Point => {
    const r = ctx.stage.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  ctx.svg.addEventListener('pointerdown', (e) => {
    ctx.svg.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, pos(e));
    if (pointers.size === 2) {
      ctx.stroke = null;
      const [a, b] = [...pointers.values()] as [Point, Point];
      gesture = { type: 'pinch', d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, m0: ctx.toW({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }), s0: ctx.cam.s };
      return;
    }
    const target = e.target as Element;
    const tag = target.closest('[data-key]');
    const op = target.closest('[data-opening]');
    const s = ctx.sketch();
    if (!s) {
      ctx.stroke = [pos(e)];
      gesture = { type: 'draw' };
    } else if (tag) gesture = { type: 'tap', key: tag.getAttribute('data-key')! };
    else if (op) gesture = { type: 'opening', id: op.getAttribute('data-opening')!, moved: 0, before: s };
    else gesture = { type: 'pan', last: pos(e), moved: 0, room: target.closest('[data-survey]')?.getAttribute('data-survey') ?? undefined };
  });
  ctx.svg.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const p = pos(e);
    pointers.set(e.pointerId, p);
    const g = gesture;
    if (!g) return;
    if (g.type === 'pinch' && pointers.size >= 2) {
      const [a, b] = [...pointers.values()] as [Point, Point];
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const sc = Math.max(15, Math.min(400, (g.s0! * Math.hypot(a.x - b.x, a.y - b.y)) / g.d0!));
      ctx.cam = { s: sc, x: g.m0!.x - (m.x - ctx.W / 2) / sc, y: g.m0!.y - (m.y - ctx.H / 2) / sc };
      ctx.draw();
    } else if (g.type === 'draw' && ctx.stroke) {
      ctx.stroke.push(p);
      ctx.draw();
    } else if (g.type === 'pan') {
      ctx.cam.x -= (p.x - g.last!.x) / ctx.cam.s;
      ctx.cam.y -= (p.y - g.last!.y) / ctx.cam.s;
      g.moved! += Math.abs(p.x - g.last!.x) + Math.abs(p.y - g.last!.y);
      g.last = p;
      ctx.draw();
    } else if (g.type === 'opening') {
      const s = ctx.sketch()!;
      const o = s.openings.find((q) => q.id === g.id);
      if (!o) return;
      const a = corner(s, o.wall);
      const d = direction(s, o.wall);
      const q = ctx.toW(p);
      const moved = moveOpening(s, o.id, (q.x - a.x) * d.x + (q.y - a.y) * d.y);
      if (moved !== s) {
        host.keep(moved);
        g.moved! += 1;
        ctx.render();
      }
    }
  });
  const up = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    const g = gesture;
    if (pointers.size === 0) gesture = null;
    else if (g?.type === 'pinch') gesture = { type: 'none' };
    if (!g) return;
    if (g.type === 'draw' && ctx.stroke) {
      if (ctx.stroke.length > 8) finishStroke(ctx.stroke);
      else {
        ctx.stroke = null;
        ctx.draw();
      }
    } else if (g.type === 'tap') select(ctx.sel === g.key ? undefined : g.key);
    else if (g.type === 'opening') {
      if (g.moved) {
        ctx.history.push({ own: g.before });
        ctx.render();
      } else select(`width:${g.id}`);
    } else if (g.type === 'pan' && g.moved! < 6) {
      if (g.room) host.openRoom(g.room);
      else select(undefined);
    }
  };
  ctx.svg.addEventListener('pointerup', up);
  ctx.svg.addEventListener('pointercancel', up);
  ctx.svg.addEventListener(
    'wheel',
    (e) => {
      if (!ctx.sketch()) return;
      e.preventDefault();
      const p = pos(e);
      const before = ctx.toW(p);
      const sc = Math.max(15, Math.min(400, ctx.cam.s * Math.exp(-e.deltaY * 0.0015)));
      ctx.cam = { s: sc, x: before.x - (p.x - ctx.W / 2) / sc, y: before.y - (p.y - ctx.H / 2) / sc };
      ctx.draw();
    },
    { passive: false },
  );
  ctx.svg.addEventListener('keydown', (e) => {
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
    ctx.sel = k;
    ctx.mode = null;
    $<HTMLInputElement>('sk-value').value = '';
    ctx.render();
  }

  return { fitAll, pos, select };
}
