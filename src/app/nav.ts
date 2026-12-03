// Projects and rooms in the columns as in Ablago (columns.ts): the tree of projects with
// the open project's rooms below it, opening a room, and deleting with Undo in the list
// where the entry stood (Ablago principle 5, no "Are you sure?").

import { setupColumns } from './columns';
import { swipeable } from './swipe';
import { openMenu, type MenuItem } from './dialogs';
import { format } from './i18n';
import { ensureStructure, QUICK, roomsOf } from './model';
import {
  $,
  count,
  entry,
  folded,
  isQuick,
  itemsOf,
  page,
  project,
  save,
  selected,
  setFolded,
  setLastMeters,
  state,
  survey,
  surveysOf,
  t,
  view,
} from './app';

export const measureColumns = setupColumns({
  root: $('page-measure'),
  place: 'measure',
  middle: true,
  names: () => ({ left: t('projects'), right: t('survey') }),
  texts: columnTexts,
  title: () => (isQuick() ? t('quick') : survey().name),
});
export const workbenchColumns = setupColumns({
  root: $('page-workbench'),
  place: 'workbench',
  middle: false,
  // As in Ablago's workbench: side by side from 768 px (iPad upright).
  narrowUpTo: 767,
  names: () => ({ left: t('wbAreas'), right: t('areaWorkbench') }),
  texts: columnTexts,
});

function columnTexts() {
  return {
    collapse: (name: string) => t('columnCollapse', { name }),
    drag: (name: string) => t('columnDrag', { name }),
    expand: (name: string) => t('columnExpand', { name }),
    expandTitle: (name: string, title: string) => t('columnExpandTitle', { name, title }),
  };
}

/** "⋯" behind an entry: edit, add, delete (second hands-on test, #46). */
function withMenu(li: HTMLLIElement, name: string, items: () => MenuItem[]): HTMLLIElement {
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'more icon quiet';
  more.textContent = '⋯';
  more.setAttribute('aria-label', t('more', { name }));
  more.title = t('more', { name });
  more.setAttribute('aria-haspopup', 'menu');
  more.setAttribute('aria-expanded', 'false');
  more.addEventListener('click', () => openMenu(more, items()));
  li.classList.add('with-more');
  li.append(more);
  return li;
}

/**
 * Two columns side by side (feedback from the first test on a tablet: the survey was far
 * too small between three columns): the open project's surveys, its buttons and
 * "+ Survey" stand below the project in the left column, and the survey gets the rest of
 * the width. On a phone the same panel stays a column of its own, one at a time.
 */
const panelRow = document.createElement('li');
panelRow.className = 'project-panel-row';
// The open project's rooms stand below it in the list, also on a phone: a tree (#46).
const nestProjectPanel = () => !isQuick() && folded !== project().id;
// Kept by reference: while it waits in a row outside the page, getElementById does not find it.
const projectPanel = $('project-panel');
function placeProjectPanel(nested: boolean) {
  const panel = projectPanel;
  panel.classList.toggle('nested', nested);
  const home = nested ? panelRow : $('page-measure').querySelector<HTMLElement>('.column.middle')!;
  if (panel.parentElement !== home) home.append(panel);
}

export function renderColumns() {
  const p = project();
  const sv = survey();
  const quick = isQuick();
  const quickCount = itemsOf(QUICK).length;
  $('start-list').replaceChildren(
    entry('#measure', t('start'), '', page === 'start', 'view'),
    // Without open measurements no number and no words, as Ablago shows no 0 behind a view.
    entry('#measure/quick', t('quick'), quickCount ? count(quickCount, 'measurementsOne', 'measurementsMany') : '', page === 'survey' && quick, 'view', quickCount || undefined),
  );
  const projects = state.projects.map((x) => {
    const li = entry(
      `#measure/p/${x.id}`,
      x.name,
      count(surveysOf(x.id).length, 'surveysOne', 'surveysMany'),
      page !== 'start' && !quick && x.id === p.id,
      'view',
      surveysOf(x.id).length,
    );
    // A second tap on the open project folds its rooms away, and unfolds them again (#49).
    li.firstElementChild!.addEventListener('click', (e) => {
      if (location.hash !== `#measure/p/${x.id}`) return;
      e.preventDefault();
      setFolded(folded === x.id ? null : x.id);
      view.renderColumns();
    });
    swipeable(li, li.firstElementChild as HTMLElement, {
      left: { label: t('remove'), kind: 'remove', act: () => deleteProject(x.id) },
      right: { label: t('addSurvey'), kind: 'create', act: () => void view.addSurvey(x.id) },
      used: swipeUsed,
    });
    return withMenu(li, x.name, () => [
      { label: t('menuEdit'), act: () => void view.editProject(x.id) },
      { label: t('addSurvey'), act: () => void view.addSurvey(x.id) },
      { label: t('menuDelete'), act: () => view.removeProject(x.id), danger: true },
    ]);
  });
  if (removed?.kind === 'project') projects.splice(Math.min(removed.index, projects.length), 0, removedRow(removed));
  // Side by side: the open project's surveys below it in the left column (see placeProjectPanel).
  const nested = nestProjectPanel();
  if (nested) {
    const at = state.projects.findIndex((x) => x.id === p.id);
    projects.splice(at + 1 + (removed?.kind === 'project' && removed.index <= at ? 1 : 0), 0, panelRow);
  }
  const focused = document.activeElement instanceof HTMLElement && projectPanel.contains(document.activeElement) ? document.activeElement : null;
  $('project-list').replaceChildren(...projects);
  placeProjectPanel(nested);
  focused?.focus({ preventScroll: true });
  $('project-title').textContent = p.name;
  const surveys = surveysOf(p.id).map((x) => {
    const items = itemsOf(x.id);
    const rooms = roomsOf(items).length;
    const sub = [count(items.length, 'measurementsOne', 'measurementsMany'), rooms ? count(rooms, 'placesOne', 'placesMany') : '']
      .filter(Boolean)
      .join(' · ');
    const li = entry(`#measure/s/${x.id}`, x.name, sub, page === 'survey' && !quick && x.id === sv.id, 'entry');
    swipeable(li, li.firstElementChild as HTMLElement, {
      left: { label: t('remove'), kind: 'remove', act: () => deleteSurvey(x.id) },
      used: swipeUsed,
    });
    return withMenu(li, x.name, () => [
      { label: t('menuEdit'), act: () => void view.editSurvey(x.id) },
      { label: t('menuDelete'), act: () => view.removeSurvey(x.id), danger: true },
    ]);
  });
  if (removed?.kind === 'survey' && removed.projectId === p.id) surveys.splice(Math.min(removed.index, surveys.length), 0, removedRow(removed));
  $('survey-list').replaceChildren(...surveys);
  const touch = matchMedia('(pointer: coarse)').matches && !swipeKnown();
  $('swipe-hint').hidden = !touch;
  $('swipe-hint-survey').hidden = !touch;
  $('survey-title').textContent = quick ? t('quick') : sv.name;
  // Side by side the open survey is marked on the left; its name is not repeated above the sketch.
  $('survey-column').classList.toggle('name-on-left', nested);
  $('quick-hint').hidden = !quick;
  $('edit-survey').hidden = quick;
  $('back-surveys-text').textContent = quick ? t('projects') : p.name;
  $<HTMLAnchorElement>('back-surveys').href = quick ? '#measure/projects' : `#measure/p/${p.id}`;
  view.renderStart();
  if (page === 'project' && !$('project-page').hidden) view.renderOverview();
  measureColumns.render();
  workbenchColumns.render();
}

export function openSurvey(id: string) {
  if (id === state.surveyId) return;
  state.surveyId = id;
  selected.clear();
  setLastMeters(null);
  $('list-status-text').textContent = '';
  $('undo').hidden = true;
  save();
  view.renderLive();
  view.renderList();
  view.renderSurveyView();
  view.sketch.open();
}

// ---------------------------------------------------------------------------
// Delete projects and surveys: with Undo in the list, where the entry stood (Ablago principle 5, no "Are you sure?").

interface Removed {
  kind: 'project' | 'survey';
  /** The project of a removed survey, to show the row only in its list. */
  projectId: string;
  index: number;
  text: string;
  undo(): void;
}
let removed: Removed | null = null;
/** Something new was made: the row with Undo goes. */
export function forgetRemoved() {
  removed = null;
}

/** The row that stands where the deleted entry was: what happened, and Undo. */
function removedRow(r: Removed): HTMLLIElement {
  const li = document.createElement('li');
  li.className = 'removed';
  const p = document.createElement('p');
  p.className = 'result';
  p.setAttribute('role', 'status');
  const text = document.createElement('span');
  text.textContent = r.text;
  const undo = document.createElement('button');
  undo.type = 'button';
  undo.className = 'small';
  undo.textContent = t('undo');
  undo.addEventListener('click', () => {
    removed = null;
    r.undo();
  });
  p.append(text, undo);
  li.append(p);
  return li;
}

/** Take back to a saved state: projects, surveys, measurements and the open survey. */
export function snapshot() {
  const before = structuredClone({ projects: state.projects, surveys: state.surveys, items: state.items, surveyId: state.surveyId, sketches: state.sketches });
  return () => {
    Object.assign(state, before);
    settle();
  };
}

/** After a change of the structure: make it whole again, save and show it. */
export function settle() {
  Object.assign(state, ensureStructure(state, { project: format(t('projectDefault'), { n: 1 }), survey: format(t('surveyDefault'), { n: 1 }) }));
  if (state.surveyId !== QUICK && !state.surveys.some((x) => x.id === state.surveyId)) state.surveyId = state.surveys[0].id;
  selected.clear();
  setLastMeters(null);
  save();
  view.renderLive();
  view.renderList();
  renderColumns();
  view.renderSurveyView();
  view.sketch.open();
}

export function deleteProject(id: string) {
  const p = state.projects.find((x) => x.id === id);
  if (!p) return;
  const undo = snapshot();
  const index = state.projects.indexOf(p);
  const gone = new Set(surveysOf(id).map((x) => x.id));
  state.projects = state.projects.filter((x) => x.id !== id);
  state.surveys = state.surveys.filter((x) => !gone.has(x.id));
  state.items = state.items.filter((m) => !gone.has(m.surveyId));
  for (const x of gone) delete state.sketches[x];
  removed = { kind: 'project', projectId: id, index, text: t('deletedProject', { name: p.name }), undo };
  settle();
}

export function deleteSurvey(id: string) {
  const sv = state.surveys.find((x) => x.id === id);
  if (!sv) return;
  const undo = snapshot();
  const index = surveysOf(sv.projectId).indexOf(sv);
  state.surveys = state.surveys.filter((x) => x.id !== id);
  state.items = state.items.filter((m) => m.surveyId !== id);
  delete state.sketches[id];
  // The project stays open: the next survey of it, if there is one.
  if (state.surveyId === id) state.surveyId = surveysOf(sv.projectId)[0]?.id ?? '';
  removed = { kind: 'survey', projectId: sv.projectId, index, text: t('deletedSurvey', { name: sv.name }), undo };
  settle();
}

// The buttons in the heads: the same as a swipe, for keyboard, screen reader and mouse. Then the list with Undo shows.
/** Go to the list and put the keyboard on Undo there (after the new address is shown). */
export let focusAfterRoute: string | null = null;
export function routed() {
  focusAfterRoute = null;
}
function showRemoved(hash: string, list: string) {
  const target = `${list} .removed button`;
  if (location.hash === hash) document.querySelector<HTMLElement>(target)?.focus();
  else {
    focusAfterRoute = target;
    location.hash = hash;
  }
}
export function removeProject(id: string) {
  deleteProject(id);
  showRemoved('#measure/projects', '#project-list');
}
export function removeSurvey(id: string) {
  const projectId = state.surveys.find((x) => x.id === id)?.projectId ?? project().id;
  deleteSurvey(id);
  showRemoved(measureColumns.wide() ? `#measure/p/${projectId}` : '#measure/projects', '#survey-list');
}

/** The hint below the lists stays until the first swipe. */
const SWIPE_KEY = 'laserlog.swiped';
function swipeKnown(): boolean {
  try {
    return localStorage.getItem(SWIPE_KEY) === '1';
  } catch {
    return false;
  }
}
function swipeUsed() {
  try {
    localStorage.setItem(SWIPE_KEY, '1');
  } catch {
    // only for this visit
  }
}
