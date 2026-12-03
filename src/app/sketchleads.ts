// On to openPlan3D and back to DomusVox, and where a door leads: the same door in another room of
// the project.
// Part of the room sketch (sketchview.ts); `ctx` holds the shared state and the other parts (sketchctx.ts).

import {
  outward,
  parseKey,
  toHandoff,
  openPlanLink,
  openPlanFileName,
  joinDoors,
  flatHandoff,
  floorForDomusVox,
  looseRooms,
  tripLink,
  TO_DOMUSVOX,
  partner,
  type Opening,
  type Point,
  type Sketch,
} from '../sketch';
import { type SketchLeads, $, type Ctx } from './sketchctx';

export function sketchLeads(ctx: Ctx): SketchLeads {
  const { host } = ctx;
  const { t } = host;
  function share() {
    const s = ctx.sketch();
    $('sk-share').hidden = !s;
    if (!s) return;
    const plan = flatPlan() ?? toHandoff(s, host.name());
    const json = JSON.stringify(plan);
    if (json === ctx.shared) return;
    ctx.shared = json;
    void openPlanLink(plan).then((link) => {
      if (ctx.shared !== json) return;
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
      if (ctx.shared !== json || !made) return;
      a.href = made;
    });
  }
  $('sk-openplan-file').addEventListener('click', () => {
    const s = ctx.sketch();
    if (s) host.download(`${JSON.stringify(flatPlan() ?? toHandoff(s, host.name()), null, 2)}\n`, 'application/json', openPlanFileName(host.name()));
  });
  /** The joined rooms as one plan, when this room is joined with others. */
  function flatPlan() {
    if (!ctx.F || ctx.F.group.length < 2) return undefined;
    return flatHandoff(ctx.F.all, ctx.F.flat, ctx.F.group, Object.fromEntries(ctx.F.rooms.map((r) => [r.id, r.name])));
  }
  function closeLeads() {
    ctx.leadsFor = undefined;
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
      const a = P(ctx.along(sk, o.wall, o.at));
      const b = P(ctx.along(sk, o.wall, o.at + o.width));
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
    b.append(head, ctx.small(sub));
    return b;
  }
  function openLeads(o: Opening) {
    if (!ctx.F) return;
    ctx.leadsFor = o.id;
    const box = $('sk-leads-box');
    const intro = document.createElement('p');
    intro.textContent = t('skLeadsSub', { name: ctx.openingName(o) });
    const parts: HTMLElement[] = [intro];
    const others = ctx.F.rooms.filter((r) => r.id !== ctx.F!.cur);
    for (const r of others) {
      const sec = document.createElement('div');
      sec.className = 'sk-leads__room';
      const head = document.createElement('b');
      head.textContent = r.name;
      sec.append(head);
      const doors = r.sketch?.openings.filter((q) => q.kind === 'door') ?? [];
      if (!r.sketch) sec.append(ctx.small(t('skLeadsNoSketch')));
      else if (!doors.length) sec.append(miniPlan(r.sketch), ctx.small(t('skLeadsNoDoor')));
      else {
        const list = document.createElement('div');
        list.className = 'sk-leads__doors';
        for (const q of doors) {
          const p = partner(ctx.F.all, q);
          const mine = p?.survey === ctx.F.cur && p.opening.id === o.id;
          const sub = mine ? t('skLeadsHere') : q.leadsTo === 'outside' ? t('skOutside') : p ? t('skLeadsTaken', { name: ctx.roomName(p.survey) }) : t('skLeadsFree');
          list.append(leadButton(`${r.id}|${q.id}`, ctx.openingName(q), sub, mine));
        }
        sec.append(miniPlan(r.sketch), list);
      }
      parts.push(sec);
    }
    if (!others.some((r) => r.sketch)) parts.push(ctx.small(t('skLeadsNone')));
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
    const o = ctx.measureOf(ctx.sel)?.opening;
    if (!o) return;
    if (ctx.leadsFor === o.id) closeLeads();
    else openLeads(o);
  });
  $('sk-leads-box').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-lead]');
    const s = ctx.sketch();
    const o = ctx.measureOf(ctx.sel)?.opening;
    if (!b || !s || !o || !ctx.F) return;
    const lead = b.dataset.lead!;
    const [survey, opening] = lead.split('|') as [string, string | undefined];
    const target = lead === 'outside' ? 'outside' : lead === 'none' ? undefined : { survey, opening: opening! };
    const changed = joinDoors({ ...ctx.F.all, [ctx.F.cur]: s }, { survey: ctx.F.cur, opening: o.id }, target);
    const own = changed[ctx.F.cur];
    if (!own) return;
    delete changed[ctx.F.cur];
    const wasAlone = ctx.F.group.length < 2;
    ctx.change(own, changed);
    closeLeads();
    ctx.render();
    $('sk-leads').focus();
    if (target === 'outside') ctx.toast(t('skLeadsOutsideToast', { name: ctx.openingName(o) }));
    else if (!target) ctx.toast(t('skLeadsCleared', { name: ctx.openingName(o) }));
    else {
      const q = ctx.F.all[target.survey]?.openings.find((x) => x.id === target.opening);
      ctx.toast(t('skLeadsJoined', { name: ctx.openingName(o), room: ctx.roomName(target.survey), door: q ? ctx.openingName(q) : '' }));
      if (wasAlone) ctx.fitAll();
    }
  });
  $('sk-goto').addEventListener('click', () => {
    const o = ctx.measureOf(ctx.sel)?.opening;
    const p = o && ctx.F ? partner(ctx.F.all, o) : undefined;
    if (p) host.openRoom(p.survey);
  });
  /** The rooms this one is joined with stay in step: a door's width goes to its partner too. */
  function partnerWidth(s: Sketch, k: string): Record<string, Sketch> | undefined {
    const p = parseKey(k);
    const o = p?.kind === 'width' ? s.openings.find((q) => q.id === p.id) : undefined;
    const other = o && ctx.F ? partner(ctx.F.all, o) : undefined;
    if (!o || !other) return undefined;
    const c = structuredClone(other.sketch);
    const q = c.openings.find((x) => x.id === other.opening.id)!;
    q.width = o.width;
    q.widthMeasured = o.widthMeasured;
    return { [other.survey]: c };
  }

  return { share, closeLeads, partnerWidth };
}
