// The room sketch of a survey, as in the mockup Thomas tried (milestone "Sketch and
// check"): draw the room roughly with a finger, drag doors and windows onto its
// walls, then measure value by value. laserlog leads round the room, zooms to the
// next value, helps where a value cannot be reached and shows every deviation.
// The model lives in src/sketch; this file only draws it and takes the input.
//
// The work is shared out over sketchnames, sketchdraw, sketchpanel, sketchleads,
// sketchmeasure, sketchgestures and sketchplace; they share the state `ctx` (sketchctx.ts).

import type { Sketch } from '../sketch';
import { $, initialState, type Ctx, type SketchHost, type SketchView } from './sketchctx';
import { sketchNames } from './sketchnames';
import { sketchDraw } from './sketchdraw';
import { sketchPanel } from './sketchpanel';
import { sketchLeads } from './sketchleads';
import { sketchMeasure } from './sketchmeasure';
import { sketchGestures } from './sketchgestures';
import { sketchPlace } from './sketchplace';

export type { SketchHost, SketchView } from './sketchctx';

export function createSketchView(host: SketchHost): SketchView {
  const { t } = host;
  const ctx = { host, stage: $('sk-stage'), svg: $('sk-svg') as unknown as SVGSVGElement, ...initialState() } as Ctx;
  /** The sketch over the whole screen (see setFull). */
  let full = false;
  let fitted = false;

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
    ctx.history.push(ids.length ? { own: sketch(), others: Object.fromEntries(ids.map((id) => [id, rooms.find((r) => r.id === id)?.sketch])) } : { own: sketch() });
    if (ctx.history.length > 60) ctx.history.shift();
    if (ids.length) host.keepMany(others!);
    host.keep(s);
  };

  Object.assign(ctx, { tol, sketch, ask, change, fullLabel });
  // In the order of the old single file, so the listeners are set in the same order.
  Object.assign(ctx, sketchNames(ctx));
  Object.assign(ctx, sketchDraw(ctx));
  Object.assign(ctx, sketchPanel(ctx));
  Object.assign(ctx, sketchLeads(ctx));
  Object.assign(ctx, sketchMeasure(ctx));
  Object.assign(ctx, sketchGestures(ctx));
  sketchPlace(ctx);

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
      if (s) ctx.cam = ctx.fitView(s);
      ctx.render();
    });
  }
  $('sk-full').addEventListener('click', () => setFull(!full));
  // The browser's own full screen may end by itself (a keyboard opening, a piece set in); the
  // sketch's stays until ✕ or Esc, so setting in or measuring never throws it out.
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && full && !e.defaultPrevented) setFull(false);
  });

  new ResizeObserver(() => {
    const was = ctx.W;
    const r = ctx.stage.getBoundingClientRect();
    ctx.W = r.width;
    ctx.H = r.height;
    if (!ctx.W) return;
    const s = sketch();
    if (!fitted || !was) {
      fitted = true;
      if (s) ctx.cam = ctx.fitView(s);
      else ctx.emptyView();
    }
    ctx.render();
  }).observe(ctx.stage);

  return {
    open() {
      ask(false);
      ctx.sel = undefined;
      ctx.detailOpen = undefined;
      ctx.shared = '';
      ctx.mode = null;
      ctx.history = [];
      ctx.stroke = null;
      ctx.closeLeads();
      fitted = false;
      const r = ctx.stage.getBoundingClientRect();
      ctx.W = r.width;
      ctx.H = r.height;
      if (ctx.W) {
        fitted = true;
        const s = sketch();
        if (s) ctx.cam = ctx.fitView(s);
        else ctx.emptyView();
      }
      ctx.render();
    },
    render: ctx.render,
    reading: (meters) => ctx.take(meters, t('skHowMeasured')),
  };
}
