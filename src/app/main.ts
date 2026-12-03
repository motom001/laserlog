// laserlog's start: the texts and preferences, the address (route), and `view`, through
// which the parts of the app reach each other (see app.ts).

import { freshUrl, watchForUpdates } from './update';
import { startTour } from './tours';
import { renderOverview } from './projectview';
import { TEXT_SIZES, THEMES, type TextSize, type Theme } from './store';
import { LANGUAGES, type Lang, type TextKey } from './i18n';
import { QUICK, UNITS } from './model';
import { $, isQuick, lang, page, project, save, selected, setFolded, setLang, setPage, state, surveysOf, t, tours, view } from './app';
import { autoConnect, checkBluetooth, probing, renderProblem, renderStatus } from './laser';
import { addMeasurement, renderList, renderLive } from './measurements';
import { focusAfterRoute, measureColumns, openSurvey, removeProject, removeSurvey, renderColumns, routed } from './nav';
import { addSurvey, editProject, editSurvey, fresh, overview } from './projects';
import { renderStart } from './start';
import { renderVersion, renderWorkbench } from './workbench';
import { maybeSketchTour, renderLiveCard, renderSurveyView, sketchShown, sketchView } from './surveyview';
import { takeFromDomusVox } from './fromdomusvox';

// ---------------------------------------------------------------------------
// Static texts and preferences

function applyTexts() {
  document.documentElement.lang = lang;
  document.title = `laserlog · ${t('appTitle')}`;
  for (const el of document.querySelectorAll<HTMLElement>('[data-t]')) {
    el.textContent = t(el.dataset.t as TextKey);
  }
  // Icon buttons: the name for screen readers and as a tooltip.
  for (const el of document.querySelectorAll<HTMLElement>('[data-t-label]')) {
    el.setAttribute('aria-label', t(el.dataset.tLabel as TextKey));
    el.title = t(el.dataset.tLabel as TextKey);
  }
  $<HTMLInputElement>('room').placeholder = t('roomPlaceholder');
  $<HTMLAnchorElement>('about').href = lang === 'de' ? './help/de/' : './help/';
  const docs = lang === 'de' ? './help/de/' : './help/';
  $<HTMLAnchorElement>('help').href = `${docs}guide/`;
  renderVersion();
  $<HTMLAnchorElement>('start-guide').href = `${docs}guide/`;
  $<HTMLAnchorElement>('auto-help').href = `${docs}guide/#${lang === 'de' ? 'laser-von-selbst-verbinden' : 'connect-the-laser-by-itself'}`;
  $<HTMLAnchorElement>('diag-help').href = `${docs}guide/#${lang === 'de' ? 'problem-melden' : 'report-a-problem'}`;
  $<HTMLAnchorElement>('devices-link').href = lang === 'de' ? './help/de/concept/03-devices/' : './help/concept/03-devices/';
  const root = document.documentElement;
  if (state.theme === 'auto') root.removeAttribute('data-theme');
  else root.dataset.theme = state.theme;
  root.style.setProperty('--scale', String(TEXT_SIZES[state.textSize]));
  renderChoices();
}

/** One row per choice in the Display menu; a ✓ marks the current one (Ablago's menu). */
function choiceRows<T extends string>(id: string, options: readonly T[], current: T, label: (o: T) => string, pick: (o: T) => void) {
  const rows = $(id).querySelectorAll<HTMLButtonElement>('button');
  if (rows.length === options.length) {
    // Update in place, so focus and the open menu stay where they are.
    rows.forEach((row, i) => {
      row.setAttribute('aria-pressed', String(options[i] === current));
      row.querySelector('.menu__label')!.textContent = label(options[i]);
    });
    return;
  }
  $(id).replaceChildren(
    ...options.map((o) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'menu__item';
      row.setAttribute('aria-pressed', String(o === current));
      const check = document.createElement('span');
      check.className = 'menu__check';
      check.setAttribute('aria-hidden', 'true');
      check.textContent = '✓';
      const text = document.createElement('span');
      text.className = 'menu__label';
      text.textContent = label(o);
      row.append(check, text);
      row.addEventListener('click', () => {
        pick(o);
        save();
        renderAll();
      });
      return row;
    }),
  );
}

function renderChoices() {
  const languages = Object.keys(LANGUAGES) as Lang[];
  const names: Record<Lang, string> = { de: 'Deutsch', en: 'English' };
  choiceRows('language-options', languages, lang, (l) => names[l], (l) => {
    setLang(l);
    state.lang = l;
  });
  choiceRows('unit-options', UNITS, state.unit, (u) => u, (u) => (state.unit = u));
  const themeText: Record<Theme, TextKey> = { auto: 'themeAuto', light: 'themeLight', dark: 'themeDark', contrast: 'themeContrast' };
  choiceRows('theme-options', THEMES, state.theme, (o) => t(themeText[o]), (o) => (state.theme = o));
  const sizeText: Record<TextSize, TextKey> = { small: 'textSmall', normal: 'textNormal', large: 'textLarge' };
  const sizes = Object.keys(TEXT_SIZES) as TextSize[];
  choiceRows('text-size-options', sizes, state.textSize, (o) => t(sizeText[o]), (o) => (state.textSize = o));
}


// Areas: Measure and Workbench, as links in the header bar. The address says
// which column a phone shows: #measure/projects, #measure/p/<project> (its
// surveys), #measure/s/<survey> or #measure (the open survey); #workbench (the
// areas) and #workbench/<area>.
const WB_AREAS = ['devices', 'settings', 'data', 'diagnostics', 'about'] as const;
let wbArea: (typeof WB_AREAS)[number] = 'devices';

function route() {
  const [area, kind, id] = location.hash.slice(1).split('/');
  const workbench = area === 'workbench';
  $('page-measure').hidden = workbench;
  $('page-workbench').hidden = !workbench;
  $('area-measure').toggleAttribute('aria-current', false);
  $('area-workbench').toggleAttribute('aria-current', false);
  $(workbench ? 'area-workbench' : 'area-measure').setAttribute('aria-current', 'page');

  if (workbench) {
    if ((WB_AREAS as readonly string[]).includes(kind)) wbArea = kind as typeof wbArea;
    $('page-workbench').dataset.level = kind ? 'page' : 'areas';
    for (const a of WB_AREAS) $(`wb-${a}`).hidden = a !== wbArea;
    for (const link of document.querySelectorAll<HTMLAnchorElement>('#page-workbench .view')) {
      if (link.dataset.area === wbArea) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  } else {
    // #measure is the start page, as Ablago's; #measure/survey the survey open last.
    let level = 'survey';
    if (kind === 'projects') level = 'projects';
    else if (kind === 'p' && state.projects.some((p) => p.id === id)) {
      // The project's overview (#49); its rooms open below it in the list.
      setPage('project');
      if (isQuick() || project().id !== id) {
        setFolded(null);
        openSurvey(surveysOf(id).at(-1)!.id);
      }
    } else if (kind === 's' && state.surveys.some((x) => x.id === id)) {
      setPage('survey');
      setFolded(null);
      openSurvey(id);
      measureColumns.openRight();
    } else if (kind === 'quick') {
      setPage('survey');
      openSurvey(QUICK);
      measureColumns.openRight();
    } else if (kind === 'survey') {
      setPage('survey');
      measureColumns.openRight();
    } else setPage('start');
    $('page-measure').dataset.level = level;
    // Start page and Quick measure stand over the middle and the right column.
    // Side by side only two columns: the project's surveys move into the left one.
    const middle = page === 'survey' && !isQuick() && !measureColumns.wide();
    measureColumns.setMiddle(middle);
    $('page-measure').querySelector<HTMLElement>('.column.middle')!.hidden = measureColumns.wide() || (!middle && level !== 'surveys');
    $('start').hidden = page !== 'start';
    $('project-page').hidden = page !== 'project';
    $('survey-column').hidden = page !== 'survey';
  }
  renderColumns();
  document.body.classList.toggle('with-calc', !workbench && selected.size > 0);
  $('calc').hidden = workbench || selected.size === 0;
  $('diag-status').textContent = '';
  if (workbench) {
    renderWorkbench();
    void checkBluetooth();
  }
  else if (!probing()) $('probe-status').textContent = '';
  if (!workbench && page === 'survey') maybeSketchTour();
}
// Crossing between one column at a time and side by side moves the project's surveys.
let wasWide = measureColumns.wide();
window.addEventListener('resize', () => {
  if (measureColumns.wide() === wasWide) return;
  wasWide = measureColumns.wide();
  route();
});
window.addEventListener('hashchange', () => {
  route();
  if (focusAfterRoute) {
    document.querySelector<HTMLElement>(focusAfterRoute)?.focus();
    routed();
  }
  // A step on a phone starts at the top of its column, and focus follows to the new heading.
  if (!measureColumns.wide()) window.scrollTo(0, 0);
});
$('calc-clear').addEventListener('click', () => {
  selected.clear();
  renderList();
});

function renderAll() {
  applyTexts();
  renderSurveyView();
  renderStatus();
  renderProblem();
  renderLive();
  renderList();
  renderWorkbench();
  route();
}

// ---------------------------------------------------------------------------
// The tours (src/app/tours.ts): the start tour from its tile on the start page or under #tour,
// the room tour the first time a room opens (surveyview.ts), the floor plan tour at the first shape (#47).

// #tour starts it from a link (start page, workbench, the help pages); the address goes back to where it was.
function tourFromAddress(back = '#measure') {
  if (location.hash !== '#tour') return false;
  history.replaceState(null, '', back);
  route();
  startTour(tours, false);
  return true;
}
window.addEventListener('hashchange', (e) => {
  const was = new URL(e.oldURL).hash;
  void tourFromAddress(was && was !== '#tour' ? was : '#measure');
});

window.addEventListener('hashchange', () => {
  void takeFromDomusVox();
});

Object.assign(view, {
  renderAll,
  route,
  renderColumns,
  renderStart,
  renderOverview: () => renderOverview(overview),
  renderStatus,
  renderWorkbench,
  renderLive,
  renderList,
  renderSurveyView,
  renderLiveCard,
  openSurvey,
  addMeasurement,
  fresh,
  addSurvey,
  editProject,
  editSurvey,
  removeProject,
  removeSurvey,
  sketchShown,
  sketch: sketchView,
} satisfies typeof view);

renderAll();
sketchView.open();
// The start tour no longer opens by itself: its tile leads on the start page (#44).
void takeFromDomusVox();
tourFromAddress();
void autoConnect();

// A new version: say so below the header and offer to reload, so nobody needs a forced reload.
let newBuild = '';
$('update-reload').addEventListener('click', () => location.replace(freshUrl(location.href, newBuild)));
watchForUpdates((build) => {
  newBuild = build;
  $('update').hidden = false;
});
