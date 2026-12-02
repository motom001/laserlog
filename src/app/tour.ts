// A short tour of the real screen, as Ablago's (motom001/dms, web/src/entdecken/Rundgang.tsx,
// Apache-2.0): a modal dialog, so nothing underneath can be changed by mistake; the place of
// each step is lit and the rest dimmed; the card stays at one place at the bottom; Esc means
// "Later". A step whose place is not visible (e.g. on a phone) drops out quietly. Each step
// also says in words where the place is, for screen readers, and visibly for small places.

export interface TourStep {
  /** CSS selector of the place; the first visible match counts. None: a step without a place. */
  target?: string;
  /** A hash to open before the step, e.g. a survey for the sketch. */
  go?: string;
  title: string;
  text: string;
  /** Where the place is, in words. */
  where?: string;
  /** A small picture below the text, e.g. what the browser will show. */
  extra?: () => HTMLElement;
  /** One more sentence below the picture. */
  after?: string;
}

export interface TourTexts {
  heading: string;
  step: (n: number, of: number) => string;
  next: string;
  back: string;
  done: string;
  skip: string;
  skipTitle: string;
  later: string;
  laterTitle: string;
  end: string;
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = () => matchMedia('(max-width: 767px)').matches;

function visible(selector: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(selector)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && !el.closest('[hidden]')) return el;
  }
  return null;
}
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

/**
 * Runs the tour. `auto`: it started by itself, so "Later" is offered. `end` is told how it
 * ended: 'seen' (done or skipped) or 'later'. At the end the screen returns to where it was.
 */
export function runTour(steps: TourStep[], texts: TourTexts, auto: boolean, end: (how: 'seen' | 'later') => void) {
  if (document.querySelector('dialog.tour')) return;
  const before = document.activeElement as HTMLElement | null;
  const from = location.hash;
  const dialog = document.createElement('dialog');
  dialog.className = 'tour';
  dialog.setAttribute('aria-labelledby', 'tour-title');
  dialog.setAttribute('aria-describedby', 'tour-text');
  dialog.innerHTML = `
    <div class="tour__light" aria-hidden="true"><span class="tour__pulse"></span></div>
    <div class="tour__card">
      <p class="tour__head"><span class="tour__name"></span><span class="tour__count"></span></p>
      <div class="tour__body" aria-live="polite">
        <h2 id="tour-title"></h2>
        <div id="tour-text"><p class="tour__text"></p><div class="tour__extra"></div><p class="tour__after"></p><p class="tour__where"></p><p class="tour__end"></p></div>
      </div>
      <div class="tour__buttons">
        <div class="tour__aside">
          <button type="button" class="tour__later"></button>
          <button type="button" class="tour__skip"></button>
        </div>
        <div class="tour__main">
          <button type="button" class="tour__back"></button>
          <button type="button" class="tour__next primary"></button>
        </div>
      </div>
    </div>`;
  document.body.append(dialog);
  const q = <T extends HTMLElement>(s: string) => dialog.querySelector<T>(s)!;
  const light = q('.tour__light');
  const card = q('.tour__card');
  // Unmistakably the tour, not the app (second hands-on test, #47): a compass and its name.
  q('.tour__name').textContent = `🧭 ${texts.heading}`;
  q<HTMLButtonElement>('.tour__later').textContent = texts.later;
  q<HTMLButtonElement>('.tour__later').title = texts.laterTitle;
  q<HTMLButtonElement>('.tour__later').hidden = !auto;
  q<HTMLButtonElement>('.tour__skip').textContent = texts.skip;
  q<HTMLButtonElement>('.tour__skip').title = texts.skipTitle;
  q<HTMLButtonElement>('.tour__back').textContent = texts.back;

  let n = 0;
  let target: HTMLElement | null = null;
  let closed = false;
  // Steps whose place cannot be seen fall away, one by one as they come (a step may open another page).
  const shown: TourStep[] = steps.slice();

  function place() {
    const r = target?.getBoundingClientRect();
    dialog.classList.toggle('tour--target', !!r);
    dialog.classList.toggle('tour--narrow', narrow());
    if (!r) {
      light.hidden = true;
      return;
    }
    const scale = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--scale')) || 1;
    const small = r.height <= 48 * scale && r.width <= 280 * scale;
    // A small place (a button) gets a round light with room around it; a wide one (a line of text,
    // a bar) only a narrow margin, so the ring does not lie over what stands next to it.
    let w = small ? Math.max(r.width + 24, 64) : r.width + 12;
    let h = small ? Math.max(r.height + 24, 64) : r.height + 12;
    if (small && r.width <= 48 * scale) w = h = Math.max(w, h);
    light.hidden = false;
    light.classList.toggle('tour__light--small', small);
    Object.assign(light.style, { left: `${r.left + r.width / 2 - w / 2}px`, top: `${r.top + r.height / 2 - h / 2}px`, width: `${w}px`, height: `${h}px` });
    q('.tour__where').classList.toggle('visually-hidden', !small);
    // The card stays at the bottom; only when the place lies under it, it moves out of the way:
    // above or below the place, wherever there is more room, and scrolls inside when it is long.
    // It never covers its place (second hands-on test, #47).
    const bottom = narrow() ? 16 : 24;
    card.style.top = '';
    card.style.bottom = `${bottom}px`;
    card.style.maxHeight = '';
    const top = innerHeight - bottom - card.offsetHeight - 8;
    if (r.bottom > top && r.top < innerHeight - bottom) {
      const above = r.top - 8 - 16;
      const below = innerHeight - r.bottom - 8 - bottom;
      if (above >= below) {
        card.style.bottom = `${innerHeight - r.top + 8}px`;
        card.style.maxHeight = `${Math.max(120, above)}px`;
      } else {
        card.style.bottom = '';
        card.style.top = `${r.bottom + 8}px`;
        card.style.maxHeight = `${Math.max(120, below)}px`;
      }
    }
  }

  async function show(k: number, dir: 1 | -1): Promise<void> {
    if (closed) return;
    const s = shown[k];
    if (!s) return;
    if (s.go && location.hash !== s.go) {
      location.hash = s.go;
      await nextFrame();
    }
    target = s.target ? visible(s.target) : null;
    if (s.target && !target) {
      console.debug(`Tour: step "${s.title}" skipped, its place is not visible (${s.target}).`);
      shown.splice(k, 1);
      if (!shown.length) return finish('seen');
      return show(dir > 0 ? Math.min(k, shown.length - 1) : Math.max(0, k - 1), dir);
    }
    n = k;
    const last = n === shown.length - 1;
    q('.tour__count').textContent = texts.step(n + 1, shown.length);
    q('#tour-title').textContent = s.title;
    q('.tour__text').textContent = s.text;
    q('.tour__extra').replaceChildren(...(s.extra ? [s.extra()] : []));
    q('.tour__extra').hidden = !s.extra;
    q('.tour__after').textContent = s.after ?? '';
    q('.tour__after').hidden = !s.after;
    q('.tour__where').textContent = s.where ?? '';
    q('.tour__where').hidden = !s.where;
    q('.tour__end').textContent = last ? texts.end : '';
    q('.tour__end').hidden = !last;
    q<HTMLButtonElement>('.tour__back').hidden = n === 0;
    q<HTMLButtonElement>('.tour__skip').hidden = last;
    q<HTMLButtonElement>('.tour__next').textContent = last ? texts.done : texts.next;
    if (target) {
      target.scrollIntoView({ block: 'center', behavior: 'auto' });
      // The pulse runs anew with each step (none with reduced motion, see style.css).
      const pulse = q('.tour__pulse');
      pulse.classList.remove('on');
      // Reading offsetWidth forces a reflow so the animation restarts.
      // oxlint-disable-next-line typescript/no-meaningless-void-operator
      void pulse.offsetWidth;
      pulse.classList.add('on');
    }
    place();
    if (!reduced()) light.classList.add('tour__light--move');
  }

  function finish(how: 'seen' | 'later') {
    if (closed) return;
    closed = true;
    removeEventListener('resize', place);
    removeEventListener('scroll', place, true);
    dialog.close();
    dialog.remove();
    end(how);
    if (location.hash !== from) location.hash = from;
    // After the dialog is gone; otherwise the browser puts focus back on <body>.
    setTimeout(() => {
      if (before?.isConnected && before !== document.body) before.focus();
    }, 0);
  }

  q('.tour__next').addEventListener('click', () => (n === shown.length - 1 ? finish('seen') : void show(n + 1, 1)));
  q('.tour__back').addEventListener('click', () => void show(Math.max(0, n - 1), -1));
  q('.tour__skip').addEventListener('click', () => finish('seen'));
  q('.tour__later').addEventListener('click', () => finish('later'));
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    finish(auto ? 'later' : 'seen');
  });
  // Tab stays in the dialog, also where a browser lets it out of a modal dialog.
  dialog.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const buttons = [...dialog.querySelectorAll<HTMLButtonElement>('button:not([hidden])')];
    const first = buttons[0];
    const lastB = buttons[buttons.length - 1];
    if (!first || !lastB) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      lastB.focus();
    } else if (!e.shiftKey && document.activeElement === lastB) {
      e.preventDefault();
      first.focus();
    }
  });
  addEventListener('resize', place);
  addEventListener('scroll', place, true);
  dialog.showModal();
  void show(0, 1).then(() => {
    if (!closed) q<HTMLButtonElement>('.tour__next').focus();
  });
}
