// The tours after the second hands-on test (#47), as in the mockup "Ablauf für Einsteiger":
// the start tour from its tile on the start page, the room tour the first time a room
// opens, the floor plan tour the first time a drawing became a shape, and two short pages
// before the first connection. The tour itself is src/app/tour.ts.

import { runTour, type TourStep, type TourTexts } from './tour';
import type { TextKey } from './i18n';

export interface ToursHost {
  t: (key: TextKey, vars?: Record<string, string | number>) => string;
  /** Nothing made yet: the tree is still empty. */
  fresh: () => boolean;
  /** A tour ended: show what depends on it anew (the tour tile). */
  ended: () => void;
}

const narrow = () => matchMedia('(max-width: 820px)').matches;

export const TOUR_KEY = 'laserlog.tour';
const ROOM_TOUR_KEY = 'laserlog.sketchTour';
const SHAPE_TOUR_KEY = 'laserlog.shapeTour';
const CONNECT_KEY = 'laserlog.connectExplained';

/** What a tour's key says: 'seen', 'later' or null. Without storage: seen, so it does not push. */
export function tourState(key = TOUR_KEY): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return 'seen';
  }
}
function remember(key: string, how: string) {
  try {
    localStorage.setItem(key, how);
  } catch {
    // without storage it may come again next time
  }
}

function texts(h: ToursHost, heading: TextKey, end: TextKey): TourTexts {
  const { t } = h;
  return {
    heading: t(heading),
    step: (n, of) => t('tourStep', { n, count: of }),
    next: t('tourNext'),
    back: t('tourBack'),
    done: t('tourDone'),
    skip: t('tourSkip'),
    skipTitle: t('tourSkipTitle'),
    later: t('tourLater'),
    laterTitle: t('tourLaterTitle'),
    end: t(end),
  };
}

/* ---------- pictures of what the browser will show, drawn small in the page ---------- */

function el(tag: string, cls: string, ...kids: (Node | string)[]) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids);
  return e;
}
function picture(h: ToursHost, ...rows: HTMLElement[]) {
  const box = el('div', 'tour-picture', ...rows);
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', `${h.t('previewImage')}: ${rows.map((r) => r.textContent).join(' ')}`);
  for (const r of rows) r.setAttribute('aria-hidden', 'true');
  return box;
}
/** Chrome on Android asking for nearby devices. */
export function permissionPicture(h: ToursHost) {
  const { t } = h;
  return picture(h, el('b', '', t('previewAsk')), el('div', '', `${t('previewNeed')} `, el('u', 'tour-picture__link', t('previewUpdate')), el('span', 'tour-picture__note', `  ${t('previewTapHere')}`)));
}
/** The browser's list of devices. */
export function pickerPicture(h: ToursHost) {
  const { t } = h;
  return picture(
    h,
    el('b', '', t('previewAsk')),
    el('div', 'tour-picture__row tour-picture__row--on', '▸ Laser 50 C   ', el('span', 'tour-picture__note', t('previewYours'))),
    el('div', 'tour-picture__row', `▸ ${t('previewUnknown')}   `, el('span', 'tour-picture__note', t('previewUnknownNote'))),
    el('div', 'tour-picture__buttons', el('span', '', t('previewCancel')), el('b', '', t('previewPair'))),
  );
}
/** How the list will look once a project exists. */
function treePicture(h: ToursHost) {
  const { t } = h;
  const rooms = t('dlgRoomChips').split('|').slice(0, 3);
  return picture(
    h,
    el('div', 'tour-picture__head', el('b', '', `⌄ ${t('dlgProjectChips').split('|')[0]}`), el('span', 'tour-picture__note', '3   ⋯')),
    ...rooms.map((r) => el('div', 'tour-picture__child', el('span', '', r), el('span', 'tour-picture__note', '⋯'))),
    el('div', 'tour-picture__child tour-picture__add', t('addSurvey')),
  );
}

/* ---------- the tours ---------- */

/** The start tour: the navigation on a phone, the laser and connecting, projects and rooms. */
export function startTour(h: ToursHost, auto: boolean) {
  const { t } = h;
  const phone = narrow();
  // On a phone the list is its own screen: the steps about it open it, the tour leads back at the end.
  const nav = phone ? '#measure/projects' : undefined;
  const fresh = h.fresh();
  const steps: TourStep[] = [
    ...(phone ? [{ target: '#start .back', go: '#measure', title: t('tourNavTitle'), text: t('tourNavText') }] : []),
    { target: '.laser-entry', go: nav, title: t('tourLaserTitle'), text: t('tourLaserText'), where: t('tourLaserWhere') },
    { target: '.laser-entry', go: nav, title: t('tourAllowTitle'), text: t('tourAllowText'), extra: () => permissionPicture(h) },
    { target: '.laser-entry', go: nav, title: t('tourPickTitle'), text: t('tourPickText'), extra: () => pickerPicture(h), after: t('tourPickAfter') },
    { target: '.column-title-row', go: nav, title: t('tourProjectsTitle'), text: t('tourProjectsText'), where: t('tourProjectsWhere') },
    fresh
      ? { target: '.column-title-row', go: nav, title: t('tourTreeTitle'), text: t('tourTreeEmpty'), extra: () => treePicture(h) }
      : { target: '#project-list', go: nav, title: t('tourTreeTitle'), text: t('tourTreeText') },
  ];
  runTour(steps, texts(h, 'tourHeading', 'tourEnd'), auto, (how) => {
    remember(TOUR_KEY, how);
    h.ended();
  });
}

/** The room tour: the first time a room opens without a drawing, again with "Explain the sketch". */
export function startRoomTour(h: ToursHost, auto: boolean) {
  const { t } = h;
  runTour(
    [
      { target: '#sk-stage', title: t('rtDrawTitle'), text: t('rtDrawText'), where: t('rtDrawWhere') },
      { target: '#view-switch', title: t('rtViewTitle'), text: t('rtViewText') },
      { target: '#edit-survey', title: t('rtEditTitle'), text: t('rtEditText') },
      { target: '#sk-full', title: t('rtFullTitle'), text: t('rtFullText'), where: t('rtFullWhere') },
      // Last, so the card moves down only once (second hands-on test).
      { target: '#sk-example:not([hidden]), #sk-redraw', title: t('rtExampleTitle'), text: t('rtExampleText') },
    ],
    texts(h, 'skTourHeading', 'skTourEnd'),
    auto,
    (how) => remember(ROOM_TOUR_KEY, how),
  );
}
export const roomTourDue = () => tourState(ROOM_TOUR_KEY) !== 'seen';

/** The floor plan tour: once, when a drawing first became a shape. */
export function startShapeTour(h: ToursHost, shape: string) {
  const { t } = h;
  if (tourState(SHAPE_TOUR_KEY) === 'seen' || document.querySelector('dialog[open]')) return;
  const phone = narrow();
  runTour(
    [
      { target: '#sk-ask', title: t('stAskTitle', { shape }), text: t('stAskText') },
      { target: '#sk-tools', title: t('stPiecesTitle'), text: t('stPiecesText') },
      { target: '#sk-tools', title: t('stTapTitle'), text: t('stTapText') },
      { target: '#sk-what', title: t('stMeasureTitle'), text: t('stMeasureText') },
      {
        target: '#project-list a[aria-current]',
        go: phone ? '#measure/projects' : undefined,
        title: t('stDoneTitle'),
        text: `${t(phone ? 'stDoneTextPhone' : 'stDoneTextWide')} ${t('stDoneText')}`,
      },
    ],
    texts(h, 'stHeading', 'stEnd'),
    true,
    (how) => remember(SHAPE_TOUR_KEY, how === 'later' ? 'seen' : how),
  );
}

/**
 * Before the first connection: two short pages on what the browser will ask (second
 * hands-on test: one long page did not fit a small phone). Resolves true for "Connect".
 */
export function explainConnect(h: ToursHost): Promise<boolean> {
  if (tourState(CONNECT_KEY) === 'seen') return Promise.resolve(true);
  const { t } = h;
  const dialog = document.createElement('dialog');
  dialog.className = 'name-dialog connect-explain';
  dialog.setAttribute('aria-labelledby', 'cx-title');
  const body = el('div', 'name-dialog__body');
  dialog.append(body);
  const button = (text: string, cls: string, act: () => void) => {
    const b = el('button', cls, text) as HTMLButtonElement;
    b.type = 'button';
    b.addEventListener('click', act);
    return b;
  };
  const show = (n: 1 | 2) => {
    const title = el('h2', '', t(n === 1 ? 'cx1Title' : 'cx2Title'));
    title.id = 'cx-title';
    title.tabIndex = -1;
    body.replaceChildren(
      el('p', 'hint', t('cxStep', { n })),
      title,
      el('p', '', t(n === 1 ? 'cx1Text' : 'cx2Text')),
      n === 1 ? permissionPicture(h) : pickerPicture(h),
      el(
        'div',
        'name-dialog__buttons',
        el('span', 'spacer'),
        n === 1 ? button(t('dlgCancel'), '', () => dialog.close('cancel')) : button(t('cxBack'), '', () => show(1)),
        n === 1 ? button(t('cxNext'), 'primary', () => show(2)) : button(t('cxGo'), 'primary', () => dialog.close('ok')),
      ),
    );
    // Each page starts at its top, with the keyboard on its heading.
    dialog.scrollTop = 0;
    title.focus({ preventScroll: true });
  };
  document.body.append(dialog);
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      const ok = dialog.returnValue === 'ok';
      dialog.remove();
      if (ok) remember(CONNECT_KEY, 'seen');
      resolve(ok);
    });
    dialog.returnValue = '';
    dialog.showModal();
    show(1);
  });
}
