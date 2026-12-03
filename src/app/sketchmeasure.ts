// Measuring value by value, and the help when a value cannot be reached ("Can't reach it?").
// Part of the room sketch (sketchview.ts); `ctx` holds the shared state and the other parts (sketchctx.ts).

import {
  derive,
  helps,
  indirect,
  judge,
  later,
  next,
  parseKey,
  record,
  recordDiagonal,
  wallLength,
  wallOfKey,
  type Help,
} from '../sketch';
import { type SketchMeasure, $, HELP_TEXT, type Ctx } from './sketchctx';
import { keepKeyboard } from './keyboard';

export function sketchMeasure(ctx: Ctx): SketchMeasure {
  const { host } = ctx;
  const { t } = host;

  /* ---------- measuring ---------- */

  function commit(k: string, v: number, how: string) {
    const s = ctx.sketch();
    if (!s) return;
    const after = record(s, k, v, ctx.tol());
    ctx.change(after, ctx.partnerWidth(after, k));
    ctx.sel = k;
    ctx.render();
    const m = ctx.measureOf(k);
    if (m) ctx.toast(t('skTook', { name: ctx.nameOf(m), value: host.length(v), how }));
    advance(k);
  }
  function advance(from: string) {
    const s = ctx.sketch();
    if (!s) return;
    const nx = next(s, from, ctx.tol(), { checks: host.checks() });
    ctx.sel = nx;
    ctx.render();
    const o = parseKey(from)?.kind === 'detail' ? ctx.measureOf(from)?.opening ?? s.openings.find((q) => from.includes(`:${q.id}:`)) : undefined;
    if (nx) ctx.focusOn(nx);
    else ctx.toast(o ? t('skDetailDone', { name: ctx.openingName(o) }) : t('skAllMeasured'));
  }
  /** A value from the laser or typed in: for the help under way, else the chosen or next measure. */
  function take(v: number, how: string): boolean {
    const s = ctx.sketch();
    if (!s) return false;
    if (ctx.mode) {
      feed(v);
      return true;
    }
    const k = ctx.sel ?? next(s, undefined, ctx.tol(), { checks: host.checks() });
    if (!k) {
      ctx.toast(t('skAllMeasured'));
      return false;
    }
    commit(k, v, how);
    return true;
  }
  $('sk-cant').addEventListener('click', () => {
    const s = ctx.sketch();
    if (!s || !ctx.sel) return;
    const box = $('sk-helps');
    const open = box.hidden;
    box.replaceChildren(
      ...helps(s, ctx.sel, ctx.tol()).map((h) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.help = h;
        const title = document.createElement('b');
        title.textContent = t(HELP_TEXT[h][0]);
        b.append(title, ctx.small(t(HELP_TEXT[h][1])));
        return b;
      }),
    );
    box.hidden = !open;
    $('sk-cant').setAttribute('aria-expanded', String(open));
    if (open) box.querySelector('button')?.focus();
  });
  $('sk-helps').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-help]');
    const s = ctx.sketch();
    if (!b || !s || !ctx.sel) return;
    const h = b.dataset.help as Help;
    const k = ctx.sel;
    const m = ctx.measureOf(k)!;
    $('sk-helps').hidden = true;
    $('sk-cant').setAttribute('aria-expanded', 'false');
    if (h === 'later') {
      ctx.change(later(s, k));
      ctx.toast(t('skLaterToast', { name: ctx.nameOf(m) }));
      advance(k);
    } else if (h === 'opposite') {
      const o = (wallOfKey(s, k) + 2) % 4;
      ctx.change(later(s, k));
      ctx.sel = `wall:${o}`;
      ctx.render();
      ctx.focusOn(ctx.sel);
      ctx.toast(t('skOppositeToast', { wall: ctx.wallName(o), name: ctx.nameOf(m) }));
    } else {
      ctx.mode = { type: h, key: k, values: [] };
      ctx.render();
      $('sk-value').focus();
    }
  });
  $('sk-sum').addEventListener('click', () => {
    if (!ctx.mode) return;
    const m = ctx.mode;
    ctx.mode = null;
    const sum = Math.round(m.values.reduce((a, b) => a + b, 0) * 1000) / 1000;
    commit(m.key, sum, t('skHowParts', { n: m.values.length }));
  });
  $('sk-stop').addEventListener('click', () => {
    ctx.mode = null;
    ctx.render();
  });

  function derived(k: string, v: number, via: 'diagonal' | 'indirect') {
    const s = ctx.sketch()!;
    ctx.change(derive(s, k, v, via));
    ctx.mode = null;
    ctx.sel = k;
    ctx.render();
    const m = ctx.measureOf(k);
    if (m) ctx.toast(t('skDerived', { name: ctx.nameOf(m), value: host.length(v), via: t(via === 'diagonal' ? 'skViaDiagonal' : 'skViaIndirect') }));
    advance(k);
  }
  function feed(v: number) {
    const s = ctx.sketch();
    const m = ctx.mode;
    if (!s || !m) return;
    if (m.type === 'parts') {
      m.values.push(v);
      ctx.render();
      return;
    }
    if (m.type === 'indirect') {
      m.values.push(v);
      if (m.values.length < 2) {
        ctx.render();
        return;
      }
      const r = indirect(m.values[0]!, m.values[1]!);
      if (r === undefined) {
        m.values = [];
        ctx.toast(t('skIndirectOrder'));
        ctx.render();
        return;
      }
      derived(m.key, Math.round(r * 1000) / 1000, 'indirect');
      return;
    }
    const i = wallOfKey(s, m.key);
    const j = (i + 1) % s.corners.length;
    const res = recordDiagonal(s, i, v, ctx.tol());
    if (res.outcome === 'needNeighbour') {
      ctx.mode = null;
      ctx.sel = `wall:${j}`;
      ctx.render();
      ctx.focusOn(ctx.sel);
      ctx.toast(t('skNeedNeighbour', { wall: ctx.wallName(j), wall2: ctx.wallName(i) }));
    } else if (res.outcome === 'tooShort') ctx.toast(t('skTooShort'));
    else if (res.outcome === 'checked') {
      ctx.change(res.sketch);
      ctx.mode = null;
      ctx.render();
      const e = Math.hypot(wallLength(s, i), wallLength(s, j));
      const st = judge(ctx.tol(), v - e, e);
      ctx.toast(st === 'measured' ? t('skSquare', { value: host.length(v) }) : st === 'tolerance' ? t('skSquareTolerance', { value: host.length(v), dev: ctx.cm(v - e) }) : t('skNotSquare', { value: host.length(v) }));
    } else {
      ctx.history.push({ own: s });
      host.keep(res.sketch);
      ctx.mode = null;
      ctx.sel = m.key;
      ctx.render();
      const w = ctx.measureOf(m.key);
      if (w) ctx.toast(t('skDerived', { name: ctx.nameOf(w), value: host.length(w.value), via: t('skViaDiagonal') }));
      advance(m.key);
    }
  }

  // "Take" is the Enter key of the iPhone number pad: the keyboard stays up for the next value.
  const typing = keepKeyboard($('sk-take'), $<HTMLInputElement>('sk-value'));
  $('sk-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $<HTMLInputElement>('sk-value');
    const wasTyping = typing();
    const v = host.parse(input.value);
    if (v === null || !(v > 0.05 && v < 100)) {
      ctx.toast(t('skInvalid'));
      input.setAttribute('aria-invalid', 'true');
      if (wasTyping) input.focus();
      return;
    }
    input.removeAttribute('aria-invalid');
    input.value = '';
    if (!take(v, t('skHowTyped')) && !ctx.sel) ctx.toast(t('skPickFirst'));
    // On to the next value with the keyboard still up; when all is measured it may go.
    if (wasTyping) {
      if (ctx.sel || ctx.mode) input.focus();
      else input.blur();
    }
  });
  $('sk-measure').addEventListener('click', () => host.measure());

  return { take };
}
