// The panel below the drawing (what to measure next, progress, problems) and a window or door in detail.
// Part of the room sketch (sketchview.ts); `ctx` holds the shared state and the other parts (sketchctx.ts).

import {
  area,
  detail as openDetail,
  detailMeasures,
  perimeter,
  review,
  setLintel,
  wallLength,
  wallOfKey,
  overlaps,
  flatArea,
  partner,
  type Lintel,
} from '../sketch';
import { type SketchPanel, $, esc, COLOUR, GROUP_TEXT, type Ctx } from './sketchctx';

export function sketchPanel(ctx: Ctx): SketchPanel {
  const { host } = ctx;
  const { t } = host;

  /* ---------- the panel below ---------- */

  function panel() {
    const s = ctx.sketch();
    const has = !!s;
    $('sk-hint').hidden = has;
    ctx.fullLabel();
    $('sk-tools').hidden = !has;
    $('sk-zoom').hidden = !has;
    $('sk-example').hidden = has;
    $('sk-redraw').hidden = !has;
    $<HTMLButtonElement>('sk-undo').disabled = !ctx.history.length;
    for (const id of ['sk-take', 'sk-value']) $<HTMLInputElement>(id).disabled = !has;
    const laser = host.canMeasure();
    $('sk-measure').hidden = !laser;
    $<HTMLButtonElement>('sk-measure').disabled = !has;
    $('sk-take').classList.toggle('primary', !laser);
    $('sk-value-label').textContent = t('skValue', { unit: host.unit() });
    $('sk-value').setAttribute('placeholder', host.unit() === 'm' ? ctx.nf(2).format(4.2) : host.unit() === 'cm' ? '420' : '4200');
    $('sk-zoom-out').setAttribute('aria-label', t('skZoomOut'));
    $('sk-zoom-in').setAttribute('aria-label', t('skZoomIn'));
    $('sk-door').setAttribute('aria-label', t('skPiece', { name: t('skDoor') }));
    $('sk-window').setAttribute('aria-label', t('skPiece', { name: t('skWindow') }));
    $('sk-shaft').setAttribute('aria-label', t('skPiece', { name: t('skShaft') }));

    const what = $('sk-what');
    const facts = $('sk-facts');
    const problem = $('sk-problem');
    if (!s || !ctx.R) {
      what.replaceChildren(t('skNoRoom'), ' ', small(t('skNoRoomSub')));
      facts.hidden = true;
      problem.hidden = true;
      $('sk-cant').hidden = true;
      $('sk-oprow').hidden = true;
      $('sk-helps').hidden = true;
      $('sk-mode').hidden = true;
      return;
    }
    const height = ctx.R.measures.find((m) => m.kind === 'height')!;
    const approx = ctx.R.sure ? '' : '≈ ';
    facts.hidden = false;
    facts.textContent = t('skFacts', {
      area: `${approx}${ctx.nf(2).format(area(s))} m²`,
      perimeter: `${approx}${host.length(perimeter(s))}`,
      height: `${height.state === 'estimated' ? '≈ ' : ''}${host.length(height.value)}`,
    });
    if (ctx.F && ctx.F.group.length > 1) facts.textContent += ` · ${t('skJoined', { area: `${ctx.nf(2).format(flatArea(ctx.F.all, ctx.F.group))} m²`, n: ctx.F.group.length })}`;
    const worst = ctx.R.problems[0];
    const flatProblem = flatProblemText();
    problem.hidden = !worst && !flatProblem;
    problem.classList.toggle('sk-problem--warn', worst?.severity === 'tolerance');
    problem.textContent = worst ? ctx.problemText(worst) + (ctx.R.problems.length > 1 ? ` ${t('skMore', { count: ctx.R.problems.length - 1 })}` : '') : (flatProblem ?? '');

    const m = ctx.measureOf(ctx.sel);
    if (ctx.mode && ctx.mode.key !== ctx.sel) ctx.mode = null;
    $('sk-cant').hidden = !m || !!ctx.mode;
    if (!m || ctx.mode) {
      $('sk-helps').hidden = true;
      $('sk-cant').setAttribute('aria-expanded', 'false');
    }
    const opening = m?.opening;
    $('sk-oprow').hidden = !opening || !!ctx.mode;
    if (opening) {
      $('sk-remove').textContent = t('skRemove', { name: ctx.openingName(opening) });
      // In the detail view its own header leads back to the sketch.
      $('sk-detail-open').hidden = ctx.detailOpen === opening.id;
      $('sk-detail-open').textContent = t('skDetailOpen', { name: ctx.openingName(opening) });
      const door = opening.kind === 'door';
      $('sk-leads').hidden = !door;
      $('sk-leads').textContent = t('skLeadsTo', { name: ctx.openingName(opening) });
      const p = door && ctx.F ? partner(ctx.F.all, opening) : undefined;
      $('sk-goto').hidden = !p;
      if (p) $('sk-goto').textContent = t('skGoTo', { name: ctx.roomName(p.survey) });
    }
    if (!opening || opening.kind !== 'door' || ctx.mode || ctx.leadsFor !== opening.id) ctx.closeLeads();
    renderMode();
    if (m) {
      const value = document.createElement('span');
      value.style.color = COLOUR[m.state];
      value.textContent = `${ctx.tagText(m.value, m.state)}`;
      const b = document.createElement('b');
      b.textContent = ctx.nameOf(m);
      what.replaceChildren(b, ' · ', value, ' ', small(ctx.stateText(m)));
    } else what.replaceChildren(...progress());
  }
  /** A room of the flat that lies in this one, or a door of a ring that misses its partner. */
  function flatProblemText(): string | undefined {
    if (!ctx.F || ctx.F.group.length < 2) return undefined;
    const s = ctx.sketch()!;
    const miss = ctx.F.flat.mismatches.find((m) => m.a.survey === ctx.F!.cur || m.b.survey === ctx.F!.cur);
    if (miss) {
      const [mine, theirs] = miss.a.survey === ctx.F.cur ? [miss.a, miss.b] : [miss.b, miss.a];
      const o = s.openings.find((q) => q.id === mine.opening);
      if (o) return t('skMismatch', { name: ctx.openingName(o), room: ctx.roomName(theirs.survey), dev: ctx.cm(miss.apart) });
    }
    const crossing = overlaps(ctx.F.all, ctx.F.flat, ctx.F.group, ctx.F.cur);
    return crossing.length ? t('skOverlap', { name: crossing.map(ctx.roomName).join(', ') }) : undefined;
  }
  function small(text: string) {
    const el = document.createElement('small');
    el.textContent = text;
    return el;
  }
  function progress(): (string | HTMLElement)[] {
    const s = ctx.sketch()!;
    const all = ctx.R!.measures;
    const open = all.filter((m) => m.state === 'estimated').length;
    const calc = all.filter((m) => m.state === 'calculated').length;
    if (open) return [t('skOpen', { open, all: all.length }), ' ', small(t('skOpenSub'))];
    if (calc && host.checks()) return [t('skChecks'), ' ', small(t('skChecksSub', { count: calc }))];
    const devs = s.walls.flatMap((v, i) => (v == null ? [] : [Math.abs(v - wallLength(s, i))]));
    const head = devs.length ? t('skDoneDev', { dev: ctx.cm(Math.max(...devs)) }) : t('skDone');
    return [head, ' ', small(t(ctx.R!.problems.some((p) => p.severity === 'conflict') ? 'skDoneBad' : 'skDoneGood'))];
  }

  function renderMode() {
    const el = $('sk-mode');
    el.hidden = !ctx.mode;
    if (!ctx.mode) return;
    const sum = ctx.mode.values.reduce((a, b) => a + b, 0);
    let text = '';
    if (ctx.mode.type === 'parts') {
      text = ctx.mode.values.length
        ? t('skPartsSum', { parts: ctx.mode.values.map(ctx.short).join(' + '), sum: host.length(sum), n: ctx.mode.values.length + 1 })
        : t('skPartsStart');
    } else if (ctx.mode.type === 'diagonal') {
      const s = ctx.sketch()!;
      text = t('skDiagonalStart', { wall: ctx.wallName((wallOfKey(s, ctx.mode.key) + 1) % s.corners.length) });
    } else text = ctx.mode.values.length ? t('skIndirect2', { value: host.length(ctx.mode.values[0]!) }) : t('skIndirect1');
    $('sk-mode-text').textContent = text;
    $('sk-sum').hidden = ctx.mode.type !== 'parts';
    $<HTMLButtonElement>('sk-sum').disabled = ctx.mode.values.length < 2;
  }

  function render() {
    const s = ctx.sketch();
    ctx.R = s ? review(s, ctx.tol()) : undefined;
    ctx.F = ctx.flatNow();
    if (ctx.sel && !ctx.measureOf(ctx.sel)) ctx.sel = undefined;
    if (ctx.detailOpen && !s?.openings.some((o) => o.id === ctx.detailOpen)) ctx.detailOpen = undefined;
    ctx.draw();
    panel();
    renderDetail();
    ctx.share();
  }

  /* ---------- a window or door in detail: its view from the front ---------- */

  function renderDetail() {
    const el = $('sk-detail');
    const s = ctx.sketch();
    const o = s?.openings.find((q) => q.id === ctx.detailOpen);
    el.hidden = !o;
    if (!o) return;
    const list = detailMeasures(o);
    const V: Record<string, number> = Object.fromEntries(list.map((m) => [m.detail!.id, m.value]));
    const on = (id: string) => ctx.sel === `detail:${o.id}:${id}`;
    $('sk-detail-title').textContent = t('skDetailTitle', { name: ctx.openingName(o) });
    $('sk-elevation-label').textContent = t('skElevation', { name: ctx.openingName(o) });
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
      on(id) ? `<line x1="${X(-b / 2)}" y1="${Y(y)}" x2="${X(b / 2)}" y2="${Y(y)}" stroke="var(--accent)" stroke-width="2"/><text x="${fx}" y="${Y(y) - 6}" text-anchor="middle" font-size="14" font-weight="700" fill="var(--accent)">${esc(ctx.short(V[id]!))}</text>` : '';
    const dimV = (x: number, y0: number, y1: number, id: string) =>
      on(id) ? `<line x1="${X(x)}" y1="${Y(y0)}" x2="${X(x)}" y2="${Y(y1)}" stroke="var(--accent)" stroke-width="2"/><text x="${X(x) + 6}" y="${(Y(y0) + Y(y1)) / 2 + 5}" font-size="14" font-weight="700" fill="var(--accent)">${esc(ctx.short(V[id]!))}</text>` : '';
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
    const chosen = list.find((m) => m.key === ctx.sel);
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
      b.setAttribute('aria-pressed', String(m.key === ctx.sel));
      const name = document.createElement('span');
      name.textContent = ctx.detailShort(m);
      const value = document.createElement('span');
      value.className = 'sk-drow__value';
      value.style.color = COLOUR[m.state];
      value.textContent = ctx.tagText(m.value, m.state);
      const said = document.createElement('span');
      said.className = 'visually-hidden';
      said.textContent = `, ${ctx.stateText(m)}`;
      b.append(name, value, said);
      out.push(b);
    }
    rows.replaceChildren(...out);
    el.scrollTop = keep;
    if (focused) rows.querySelector<HTMLElement>(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
    const row = ctx.sel ? rows.querySelector<HTMLElement>(`[data-key="${CSS.escape(ctx.sel)}"]`) : null;
    if (row && el.dataset.sel !== ctx.sel) {
      const top = row.offsetTop;
      const bottom = top + row.offsetHeight;
      if (top < el.scrollTop + 10) el.scrollTop = top - 40;
      else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight + 10;
    }
    el.dataset.sel = ctx.sel ?? '';
  }
  $('sk-detail-rows').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-key]');
    if (b) ctx.select(b.dataset.key);
  });
  $('sk-lintel').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-lintel]');
    const s = ctx.sketch();
    if (!b || !s || !ctx.detailOpen) return;
    ctx.change(setLintel(s, ctx.detailOpen, b.dataset.lintel as Lintel));
    render();
  });
  function closeDetail() {
    const id = ctx.detailOpen;
    ctx.detailOpen = undefined;
    ctx.sel = id ? `width:${id}` : ctx.sel;
    render();
  }
  $('sk-detail-close').addEventListener('click', closeDetail);
  $('sk-detail-open').addEventListener('click', () => {
    const s = ctx.sketch();
    const o = ctx.measureOf(ctx.sel)?.opening;
    if (!s || !o) return;
    if (ctx.detailOpen === o.id) {
      closeDetail();
      return;
    }
    if (!o.detailed) ctx.change(openDetail(s, o.id));
    ctx.detailOpen = o.id;
    const list = detailMeasures(ctx.sketch()!.openings.find((q) => q.id === o.id)!);
    ctx.sel = (list.find((m) => m.state === 'estimated') ?? list[0])!.key;
    render();
  });

  return { small, render };
}
