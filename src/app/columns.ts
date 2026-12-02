// Three columns with movable and collapsible borders, taken over from Ablago's
// "Dreiteilung" (motom001/dms, web/src/bereiche.tsx, Apache-2.0) without React.
//
// Two grips sit in the middle of the dividing lines:
//   left:  between the first and the middle column. Dragging changes the width of
//          the first column, a short click collapses it.
//   right: between the middle and the last column. Dragging changes the width of
//          the middle column, a short click collapses the last column.
// The arrow in the grip shows where the column goes. A collapsed column leaves a
// narrow, labelled tab at the edge; a click on it opens the column again. Arrow
// keys move a grip by 20 px, Home and a double click restore the default width.
// The widths are kept per place and device. A newly opened entry always opens the
// last column again. On narrow screens (phones) there are no grips: one column at
// a time, step by step (see style.css, .three[data-level]).

export type Place = 'measure' | 'workbench';

interface Stand {
  l: number;
  m: number;
  leftClosed: boolean;
  rightClosed: boolean;
}

export const NARROW = 820;
const MIN_L = 140;
const MAX_L = 420;
const MIN_M = 240;
const MIN_RIGHT = 320;
/** Width of the tab of a collapsed column. */
const TAB = 32;
/** Longest title on a tab; longer ones end in "…". */
const TITLE_MAX = 40;

export interface ColumnTexts {
  collapse(name: string): string;
  drag(name: string): string;
  expand(name: string): string;
  expandTitle(name: string, title: string): string;
}

export interface ColumnsOptions {
  /** The grid; its children are .column.left, .column.middle (optional) and .column.right. */
  root: HTMLElement;
  place: Place;
  /** Without a middle column: left the areas, right the whole page, no right grip. */
  middle: boolean;
  /** Up to this width (px) one column at a time without grips. */
  narrowUpTo?: number;
  names(): { left: string; right: string };
  texts(): ColumnTexts;
  /** Title of what is open on the right, for its tab when collapsed. */
  title?(): string;
}

export interface Columns {
  /** Lay out again, e.g. after a change of language. */
  render(): void;
  /** Something new was opened on the right: show the last column again. */
  openRight(): void;
  /** True while the columns stand side by side (not on a phone). */
  wide(): boolean;
  /** Show or leave out the middle column, e.g. for a page over middle and right (Ablago's start page). */
  setMiddle(middle: boolean): void;
}

const key = (place: Place) => `laserlog.columns.${place}`;

/** Default widths as in Ablago: a little narrower up to 1100 px. */
export function defaults(width: number): Stand {
  const medium = width <= 1100;
  return { l: medium ? 180 : 220, m: medium ? 280 : 340, leftClosed: false, rightClosed: false };
}

/** Width of the columns as CSS grid template, within the limits. */
export function template(s: Stand, total: number, middle: boolean): string {
  const l = s.leftClosed ? TAB : Math.min(MAX_L, Math.max(MIN_L, s.l));
  if (!middle) return `${l}px minmax(0, 1fr)`;
  if (s.rightClosed) return `${l}px minmax(0, 1fr) ${TAB}px`;
  const m = Math.max(MIN_M, Math.min(s.m, total - l - MIN_RIGHT));
  return `${l}px ${m}px minmax(0, 1fr)`;
}

function read(place: Place): Stand {
  const base = defaults(innerWidth);
  try {
    const s = JSON.parse(localStorage.getItem(key(place)) ?? 'null') as Partial<Stand> | null;
    if (s && typeof s === 'object') return { ...base, ...s };
  } catch {
    // storage not available
  }
  return base;
}

const SVG = 'http://www.w3.org/2000/svg';
/** Chevron as in Ablago's symbols (lucide chevron-left / chevron-right). */
function chevron(dir: 'left' | 'right'): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'sym');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', dir === 'left' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6');
  svg.append(path);
  return svg;
}

export function setupColumns(o: ColumnsOptions): Columns {
  const narrowUpTo = o.narrowUpTo ?? NARROW;
  let s = read(o.place);
  let middle = o.middle;
  const root = o.root;
  root.classList.add('three');

  const save = (n: Stand) => {
    s = n;
    try {
      localStorage.setItem(key(o.place), JSON.stringify(n));
    } catch {
      // only for this visit
    }
    render();
  };

  const gripLeft = grip('left');
  const gripRight = grip('right');
  const tabLeft = tab('left', () => save({ ...s, leftClosed: false }));
  const tabRight = tab('right', () => save({ ...s, rightClosed: false }));
  root.append(gripLeft.el, tabLeft.el);
  if (o.middle) root.append(gripRight.el, tabRight.el);

  function grip(side: 'left' | 'right') {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `grip grip-${side}`;
    el.setAttribute('role', 'separator');
    el.setAttribute('aria-orientation', 'vertical');
    el.append(chevron(side));
    let drag: { x: number; start: number; moved: boolean } | null = null;
    const start = () => (side === 'left' ? widths().l : widths().m);
    const move = (dx: number, from: number) => {
      if (side === 'left') save({ ...s, l: Math.min(MAX_L, Math.max(MIN_L, from + dx)) });
      else save({ ...s, m: Math.max(MIN_M, Math.min(from + dx, total() - widths().l - MIN_RIGHT)) });
    };
    const collapse = () => save(side === 'left' ? { ...s, leftClosed: true } : { ...s, rightClosed: true });
    const reset = () => {
      const d = defaults(innerWidth);
      save(side === 'left' ? { ...s, leftClosed: false, l: d.l } : { ...s, rightClosed: false, m: d.m });
    };
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      el.setPointerCapture?.(e.pointerId);
      drag = { x: e.clientX, start: start(), moved: false };
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) < 4) return;
      drag.moved = true;
      document.body.classList.add('dragging-column');
      move(dx, drag.start);
    });
    const up = () => {
      const d = drag;
      drag = null;
      document.body.classList.remove('dragging-column');
      if (d && !d.moved) collapse();
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', () => {
      drag = null;
      document.body.classList.remove('dragging-column');
    });
    el.addEventListener('dblclick', reset);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        move(e.key === 'ArrowLeft' ? -20 : 20, start());
      }
      if (e.key === 'Home') {
        e.preventDefault();
        reset();
      }
    });
    // Enter and Space (a click without pointer) collapse, as a short click does.
    el.addEventListener('click', (e) => {
      if (e.detail === 0) collapse();
    });
    return { el };
  }

  function tab(side: 'left' | 'right', open: () => void) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `column-tab column-tab-${side}`;
    const text = document.createElement('span');
    text.className = 'column-tab-text';
    text.setAttribute('aria-hidden', 'true');
    // The arrow points where the column opens.
    el.append(chevron(side === 'left' ? 'right' : 'left'), text);
    el.addEventListener('click', () => {
      open();
      // Keep the keyboard in place: on the grip that now stands where the tab was.
      (side === 'left' ? gripLeft : gripRight).el.focus({ preventScroll: true });
    });
    return { el, text };
  }

  const total = () => root.clientWidth || innerWidth;
  const widths = () => {
    const l = s.leftClosed ? TAB : Math.min(MAX_L, Math.max(MIN_L, s.l));
    const m = Math.max(MIN_M, Math.min(s.m, total() - l - MIN_RIGHT));
    return { l, m };
  };
  const wide = () => innerWidth > narrowUpTo;

  function render() {
    const isWide = wide();
    const rightClosed = s.rightClosed && middle;
    root.classList.toggle('left-closed', isWide && s.leftClosed);
    root.classList.toggle('right-closed', isWide && rightClosed);
    root.classList.toggle('without-middle', !middle);
    root.style.gridTemplateColumns = isWide ? template(s, total(), middle) : '';
    const { l, m } = widths();
    const names = o.names();
    const t = o.texts();

    gripLeft.el.hidden = !isWide || s.leftClosed;
    gripLeft.el.style.left = `${l}px`;
    gripLeft.el.setAttribute('aria-valuenow', String(Math.round(l)));
    gripLeft.el.setAttribute('aria-label', t.collapse(names.left));
    gripLeft.el.title = t.drag(names.left);
    tabLeft.el.hidden = !isWide || !s.leftClosed;
    tabLeft.el.setAttribute('aria-label', t.expand(names.left));
    tabLeft.text.textContent = names.left;

    gripRight.el.hidden = !isWide || !middle || rightClosed;
    gripRight.el.style.left = `${l + m}px`;
    gripRight.el.setAttribute('aria-valuenow', String(Math.round(m)));
    gripRight.el.setAttribute('aria-label', t.collapse(names.right));
    gripRight.el.title = t.drag(names.right);
    const title = (o.title?.() ?? '').trim();
    const short = title.length > TITLE_MAX ? `${title.slice(0, TITLE_MAX - 1).trimEnd()} …` : title;
    tabRight.el.hidden = !isWide || !rightClosed;
    tabRight.el.setAttribute('aria-label', title ? t.expandTitle(names.right, title) : t.expand(names.right));
    tabRight.text.textContent = short || names.right;
  }

  addEventListener('resize', render);
  render();

  return {
    render,
    wide,
    setMiddle(next: boolean) {
      if (!o.middle || next === middle) return;
      middle = next;
      render();
    },
    openRight() {
      if (s.rightClosed) save({ ...s, rightClosed: false });
    },
  };
}
