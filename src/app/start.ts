// The start page as Ablago's: the first settings, ways in, tiles and the rooms measured last.

import { TEXT_SIZES, THEMES, type TextSize, type Theme } from './store';
import type { TextKey } from './i18n';
import { measuredToday, QUICK, recentSurveys } from './model';
import { tourState } from './tours';
import { $, count, entry, itemsOf, locale, save, state, surveyHref, surveyName, t, view } from './app';
import { connectFirst, connection, diag, status } from './laser';
import { fresh, newProject, tryWithoutLaser } from './projects';

/** A tile (Ablago "Kachel"): a way with one number; empty says so in words, green with a tick only where empty means done. */
function tile(href: string, title: string, value: number | HTMLElement, sub: string, empty?: { text: string; good: boolean }): HTMLAnchorElement {
  const a = document.createElement('a');
  a.className = 'tile';
  a.href = href;
  const head = document.createElement('span');
  head.className = 'tile-title';
  head.textContent = title;
  a.append(head);
  if (value === 0 && empty) {
    const e = document.createElement('span');
    e.className = `tile-empty${empty.good ? ' good' : ''}`;
    e.textContent = `${empty.good ? '✓ ' : ''}${empty.text}`;
    a.append(e);
    return a;
  }
  if (typeof value === 'number') {
    const n = document.createElement('span');
    n.className = 'tile-number';
    n.textContent = value.toLocaleString(locale());
    a.append(n);
  } else a.append(value);
  if (sub) {
    const below = document.createElement('span');
    below.className = 'tile-sub';
    below.textContent = sub;
    a.append(below);
  }
  return a;
}

const FIRST_SET_KEY = 'laserlog.firstSet';
function firstSetClosed(): boolean {
  try {
    return localStorage.getItem(FIRST_SET_KEY) === 'closed';
  } catch {
    return false;
  }
}
$('first-set-close').addEventListener('click', () => {
  try {
    localStorage.setItem(FIRST_SET_KEY, 'closed');
  } catch {
    // only for this visit
  }
  $('first-set').hidden = true;
  $('way-tour').focus();
});

/** The first visit: text size and look right on the start page, buttons when wide, a select on a phone (#44). */
function firstChoice<T extends string>(id: string, options: readonly T[], current: T, label: (o: T) => string, pick: (o: T) => void) {
  const done = (o: T) => {
    pick(o);
    save();
    view.renderAll();
  };
  const seg = $(id);
  const buttons = seg.querySelectorAll('button');
  if (buttons.length !== options.length) {
    seg.replaceChildren(
      ...options.map((o) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.addEventListener('click', () => done(o));
        return b;
      }),
    );
  }
  seg.querySelectorAll('button').forEach((b, i) => {
    b.textContent = label(options[i]);
    b.setAttribute('aria-pressed', String(options[i] === current));
  });
  const select = $<HTMLSelectElement>(`${id}-select`);
  select.replaceChildren(...options.map((o) => new Option(label(o), o, false, o === current)));
  select.onchange = () => done(select.value as T);
}

export function renderStart() {
  if ($('start').hidden) return;
  const empty = state.items.length === 0;
  const newcomer = fresh();
  const live = status === 'connected' || status === 'reconnecting';
  const name = connection?.deviceName ?? diag.deviceName ?? diag.adapterName ?? t('laser');

  $('first-set').hidden = !newcomer || firstSetClosed();
  if (!$('first-set').hidden) {
    const themeText: Record<Theme, TextKey> = { auto: 'themeAuto', light: 'themeLight', dark: 'themeDark', contrast: 'themeContrast' };
    firstChoice('first-look', THEMES, state.theme, (o) => t(themeText[o]), (o) => (state.theme = o));
    const sizeText: Record<TextSize, TextKey> = { small: 'textSmall', normal: 'textNormal', large: 'textLarge' };
    firstChoice('first-size', Object.keys(TEXT_SIZES) as TextSize[], state.textSize, (o) => t(sizeText[o]), (o) => (state.textSize = o));
  }

  // Ways in (Ablago "Einstiege"): the tour always first, highlighted until it was taken once.
  $('way-tour').classList.toggle('tile--main', tourState() !== 'seen');
  $('way-connect').hidden = live;
  $<HTMLButtonElement>('way-connect').disabled = status === 'requesting' || status === 'connecting';
  $('way-connect-title').textContent = t('connect');
  $('way-connect-sub').textContent = status === 'unsupported' ? t('statusUnsupported') : t('startConnectSub');
  $('way-quick').hidden = !live;
  $('way-quick-title').textContent = t('startConnected', { name });
  $('way-project-title').textContent = t(newcomer ? 'startFirstProject' : 'startNewProject');
  $('way-try').hidden = !newcomer;

  const tiles: HTMLElement[] = [];
  if (!empty) {
    const state_ = document.createElement('span');
    state_.className = 'tile-state';
    const d = document.createElement('span');
    d.className = 'dot';
    d.setAttribute('aria-hidden', 'true');
    d.dataset.state = $('laser-entry-dot').dataset.state ?? '';
    const words = document.createElement('span');
    words.textContent = live ? name : $('laser-entry-state').textContent ?? '';
    state_.append(d, words);
    tiles.push(tile('#workbench/devices', t('laser'), state_, t('tileLaserSub')));
    const quick = itemsOf(QUICK).length;
    tiles.push(tile('#measure/quick', t('quick'), quick, t('tileQuickSub'), { text: t('tileQuickEmpty'), good: true }));
    tiles.push(tile('#measure/projects', t('projects'), state.projects.length, count(state.surveys.length, 'surveysOne', 'surveysMany')));
    const today = measuredToday(state.items);
    const where = [...new Set(today.map((m) => m.surveyId))].reverse();
    const names = where.slice(0, 3).map(surveyName).filter(Boolean).join(', ');
    tiles.push(
      tile(where.length ? surveyHref(where[0]) : '#measure/quick', t('tileToday'), today.length, t('tileTodayIn', { names }), {
        text: t('tileTodayEmpty'),
        good: false,
      }),
    );
  }
  $('start-tiles').replaceChildren(...tiles);

  // Measured last, as Ablago's "Recently opened": the surveys with their project.
  const recent = empty ? [] : recentSurveys(state).filter((x) => itemsOf(x.id).length > 0);
  $('start-recent').hidden = recent.length === 0;
  $('recent-list').replaceChildren(
    ...recent.map((x) => {
      const p = state.projects.find((q) => q.id === x.projectId);
      return entry(`#measure/s/${x.id}`, x.name, [p?.name ?? '', count(itemsOf(x.id).length, 'measurementsOne', 'measurementsMany')].join(' · '), false, 'entry');
    }),
  );
}

$('way-connect').addEventListener('click', () => {
  if (status === 'unsupported') location.hash = '#measure/quick';
  else void connectFirst();
});
$('way-project').addEventListener('click', () => void newProject());
$('way-try').addEventListener('click', tryWithoutLaser);
