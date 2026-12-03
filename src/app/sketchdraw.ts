// Plan metres to screen pixels, moving the view, short messages, and drawing the room, its
// neighbours, openings and labels as SVG.
// Part of the room sketch (sketchview.ts); `ctx` holds the shared state and the other parts (sketchctx.ts).

import {
  WALL_THICKNESS,
  area,
  corner,
  direction,
  DEFAULT_WIDTH,
  outward,
  pointInside,
  wallLength,
  wallOfKey,
  overlaps,
  type Measure,
  type Opening,
  type Point,
  type Review,
  type Sketch,
  type State,
} from '../sketch';
import { type SketchDraw, $, esc, COLOUR, STATE_TEXT, reduceMotion, type Ctx, type Tag } from './sketchctx';

export function sketchDraw(ctx: Ctx): SketchDraw {
  const { host } = ctx;
  const { t } = host;

  /* ---------- view: plan metres to screen pixels ---------- */

  const toS = (p: Point): Point => ({ x: ctx.W / 2 + (p.x - ctx.cam.x) * ctx.cam.s, y: ctx.H / 2 + (p.y - ctx.cam.y) * ctx.cam.s });
  const toW = (q: Point): Point => ({ x: ctx.cam.x + (q.x - ctx.W / 2) / ctx.cam.s, y: ctx.cam.y + (q.y - ctx.H / 2) / ctx.cam.s });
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
    const sc = Math.max(20, Math.min((ctx.W - Math.max(150, Math.min(260, ctx.W * 0.3))) / bw, (ctx.H - 220) / bh, 140));
    return { s: sc, x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 - 20 / sc };
  }
  function emptyView() {
    ctx.cam = { x: 3, y: ctx.W ? (ctx.H / ctx.W) * 3 : 3, s: ctx.W ? ctx.W / 6 : 60 };
  }
  let animation = 0;
  function animateTo(target: { x: number; y: number; s: number }) {
    cancelAnimationFrame(animation);
    const c0 = { ...ctx.cam };
    const t0 = performance.now();
    const dur = reduceMotion() ? 0 : 350;
    const step = (now: number) => {
      const k = dur ? Math.min(1, (now - t0) / dur) : 1;
      const e = 1 - (1 - k) ** 3;
      ctx.cam = { x: c0.x + (target.x - c0.x) * e, y: c0.y + (target.y - c0.y) * e, s: c0.s + (target.s - c0.s) * e };
      draw();
      if (k < 1) animation = requestAnimationFrame(step);
    };
    animation = requestAnimationFrame(step);
  }
  /** Moves the view so the measure is in sight, without jumping. */
  function focusOn(k: string | undefined) {
    const s = ctx.sketch();
    const m = ctx.measureOf(k);
    if (!s || !m || m.wall === undefined) return;
    const i = m.wall;
    const a = along(s, i, m.from ?? 0);
    const b = along(s, i, m.to ?? wallLength(s, i));
    const d = direction(s, i);
    const o = outward(s, i);
    const L = wallLength(s, i);
    let sc = Math.min((ctx.W - 150) / Math.max(0.5, Math.abs(d.x) * L), (ctx.H - 240) / Math.max(0.5, Math.abs(d.y) * L));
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
    const r = ctx.stage.getBoundingClientRect();
    ctx.W = r.width;
    ctx.H = r.height;
    if (!ctx.W || !ctx.H) return;
    const s = ctx.sketch();
    ctx.svg.setAttribute('viewBox', `0 0 ${ctx.W} ${ctx.H}`);
    let h = `<rect width="${ctx.W}" height="${ctx.H}" fill="transparent"/>`;
    if (ctx.stroke) h += `<polyline points="${ctx.stroke.map((p) => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (s && ctx.R) {
      const sp = s.corners.map(toS);
      const wallPx = Math.max(4, WALL_THICKNESS * ctx.cam.s);
      h += roomsSvg(wallPx);
      h += `<polygon points="${sp.map((p) => `${p.x},${p.y}`).join(' ')}" fill="var(--accent-soft)" stroke="var(--text)" stroke-width="${wallPx}" stroke-linejoin="miter"/>`;
      if (ctx.preview) {
        const w = ctx.preview.kind === 'door' ? 0.885 : ctx.preview.kind === 'shaft' ? 0.6 : DEFAULT_WIDTH.window;
        const at = Math.max(0, Math.min(wallLength(s, ctx.preview.wall) - w, ctx.preview.along - w / 2));
        const A = toS(corner(s, ctx.preview.wall));
        const B = toS(corner(s, ctx.preview.wall + 1));
        const s1 = toS(along(s, ctx.preview.wall, at));
        const s2 = toS(along(s, ctx.preview.wall, at + w));
        h += `<line x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}" stroke="var(--accent)" stroke-opacity=".35" stroke-width="${wallPx + 6}"/>`;
        h += `<line x1="${s1.x}" y1="${s1.y}" x2="${s2.x}" y2="${s2.y}" stroke="var(--accent)" stroke-width="${wallPx + 2}"/>`;
        if (ctx.preview.kind === 'shaft') {
          const o = outward(s, ctx.preview.wall);
          const depth = (p: Point) => toS({ x: p.x - o.x * 0.45, y: p.y - o.y * 0.45 });
          const s3 = depth(along(s, ctx.preview.wall, at + w));
          const s4 = depth(along(s, ctx.preview.wall, at));
          h += `<polygon points="${s1.x},${s1.y} ${s2.x},${s2.y} ${s3.x},${s3.y} ${s4.x},${s4.y}" fill="var(--accent)" fill-opacity=".25" stroke="var(--accent)" stroke-dasharray="5 3"/>`;
        }
      }
      for (const o of s.openings) h += openingSvg(s, o, wallPx);
      h += labels(s, ctx.R);
      if (ctx.mode?.type === 'diagonal') {
        const i = wallOfKey(s, ctx.mode.key);
        const a = toS(corner(s, i));
        const b = toS(corner(s, i + 2));
        h += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="var(--accent)" stroke-width="2" stroke-dasharray="7 5"/>`;
      }
    }
    // Redrawing must not take the keyboard away from a label.
    const focused = ctx.svg.contains(document.activeElement) ? document.activeElement?.getAttribute('data-key') : null;
    ctx.svg.innerHTML = h;
    if (focused) ctx.svg.querySelector<SVGGElement>(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }

  /** The joined rooms around this one, faint, each with its name and area; a tap opens it. */
  function roomsSvg(wallPx: number): string {
    const crossing = ctx.F ? new Set(overlaps(ctx.F.all, ctx.F.flat, ctx.F.group, ctx.F.cur)) : new Set<string>();
    let h = '';
    for (const r of ctx.neighbours()) {
      const sp = r.corners.map(toS);
      const name = ctx.roomName(r.id);
      h += `<g data-survey="${esc(r.id)}" class="sk-room" role="link" tabindex="0" aria-label="${esc(t('skOpenRoom', { name }))}">`;
      h += `<polygon points="${sp.map((p) => `${p.x},${p.y}`).join(' ')}" fill="var(--sink)" stroke="${crossing.has(r.id) ? 'var(--problem)' : 'var(--line-strong)'}" stroke-width="${wallPx}" stroke-linejoin="miter"/>`;
      for (const o of r.sketch.openings) {
        const a = toS(r.here(along(r.sketch, o.wall, o.at)));
        const b = toS(r.here(along(r.sketch, o.wall, o.at + o.width)));
        h += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="var(--surface)" stroke-width="${wallPx + 2}"/>`;
      }
      const c = toS(r.here(pointInside(r.sketch.corners)));
      h += `<text x="${c.x}" y="${c.y - 2}" text-anchor="middle" font-size="13" font-weight="600" fill="var(--muted)">${esc(name)}</text>`;
      h += `<text x="${c.x}" y="${c.y + 14}" text-anchor="middle" font-size="12" fill="var(--muted)">${ctx.nf(1).format(area(r.sketch))} m²</text></g>`;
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
    const on = ctx.sel === `gap:${o.id}` || ctx.sel === `width:${o.id}`;
    let g = `<g data-opening="${o.id}" class="sk-opening"><line x1="${s1.x}" y1="${s1.y}" x2="${s2.x}" y2="${s2.y}" stroke="var(--sink)" stroke-width="${sw}"/>`;
    if (o.kind === 'door') {
      const L = o.width * ctx.cam.s;
      const tip = { x: s1.x + inn.x * L, y: s1.y + inn.y * L };
      const sweep = d.x * inn.y - d.y * inn.x > 0 ? 0 : 1;
      g += `<line x1="${s1.x}" y1="${s1.y}" x2="${tip.x}" y2="${tip.y}" stroke="${on ? 'var(--accent)' : 'var(--text)'}" stroke-width="2"/>`;
      g += `<path d="M${tip.x},${tip.y} A${L},${L} 0 0 ${sweep} ${s2.x},${s2.y}" fill="none" stroke="var(--muted)" stroke-dasharray="4 3"/>`;
      const lead = ctx.leadsText(o);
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
      text: ctx.tagText(m.value, m.state),
      st: m.state,
      key: m.key,
      aria: t('skAria', { name: ctx.nameOf(m), value: host.length(m.value), state: stateText(m) }),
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
    h += focusMark(s, ctx.measureOf(ctx.sel));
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
    placed.push({ ...c, o: { x: 0, y: 0 }, text: `${t('skHeight')} ${ctx.tagText(height.value, height.state)}`, st: height.state, key: height.key, aria: t('skAria', { name: t('skHeight'), value: host.length(height.value), state: stateText(height) }), small: true });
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
      + `<line x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}" stroke="var(--accent)" stroke-width="${Math.max(6, WALL_THICKNESS * ctx.cam.s + 3)}"/>`
      + `<line x1="${A.x}" y1="${A.y}" x2="${A2.x}" y2="${A2.y}" stroke="var(--accent)" stroke-width="2"/><line x1="${B.x}" y1="${B.y}" x2="${B2.x}" y2="${B2.y}" stroke="var(--accent)" stroke-width="2"/>`
      + (L > 24 ? `<line x1="${A2.x}" y1="${A2.y}" x2="${B2.x - u.x * 4}" y2="${B2.y - u.y * 4}" stroke="var(--accent)" stroke-width="3"/><path d="${head}" fill="var(--accent)"/>` : '')
      + `<circle cx="${A2.x}" cy="${A2.y}" r="7" fill="var(--accent)" stroke="var(--surface)" stroke-width="2"/></g>`;
  }
  /** While a measure along a wall is chosen, the other labels step back. */
  const quiet = (k: string) => {
    const m = ctx.measureOf(ctx.sel);
    return !!m && m.wall !== undefined && k !== ctx.sel;
  };
  function tagSvg(tg: Tag): string {
    const w = tg.w ?? tg.text.length * (tg.small ? 7.4 : 8.2) + 14;
    const hh = tg.small ? 24 : 28;
    const on = tg.key === ctx.sel;
    // Quiet: grey and thin, but still readable (contrast) and still a button.
    const q = quiet(tg.key);
    const bold = !q && (tg.st === 'measured' || tg.st === 'conflict');
    return `<g data-key="${esc(tg.key)}" role="button" tabindex="0" aria-label="${esc(tg.aria)}" aria-pressed="${on}" class="sk-tag${q ? ' sk-tag--quiet' : ''}">`
      + `<rect x="${tg.x - w / 2}" y="${tg.y - hh / 2}" width="${w}" height="${hh}" rx="6" fill="${on ? 'var(--accent)' : 'var(--surface)'}" stroke="${on ? 'var(--accent)' : q ? 'var(--line)' : tg.st === 'conflict' ? 'var(--problem)' : 'var(--line-strong)'}"/>`
      + `<text x="${tg.x}" y="${tg.y + 5}" text-anchor="middle" font-size="${tg.small ? 13 : 14}" font-weight="${bold ? 700 : q ? 400 : 500}" fill="${on ? 'var(--accent-text)' : q ? 'var(--muted)' : COLOUR[tg.st]}">${esc(tg.text)}</text></g>`;
  }

  function stateText(m: Measure): string {
    const s = ctx.sketch()!;
    if (m.state === 'calculated' && m.via) return t('skCalculatedVia', { via: t(m.via === 'diagonal' ? 'skViaDiagonal' : 'skViaIndirect') });
    if (m.state === 'estimated' && s.later.includes(m.key)) return t('skLater');
    if (m.state === 'calculated' && host.checks()) return t('skCheck');
    return t(STATE_TEXT[m.state]);
  }

  return { toS, toW, along, fitView, emptyView, animateTo, focusOn, toast, draw, stateText };
}
