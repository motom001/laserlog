// What every part of the app shares: the saved state, the language and texts, the open
// survey, and `view`. The parts (laser.ts, measurements.ts, nav.ts, projects.ts, start.ts,
// workbench.ts, surveyview.ts, fromdomusvox.ts) import this module and each other only
// where no import cycle results (oxlint import/no-cycle); a call back the other way goes
// through `view`, which main.ts fills in before the app starts.

import { readSaved, type Saved } from './store';
import { LANGUAGES, format, pickLanguage, type Lang, type TextKey } from './i18n';
import { ensureStructure, formatLength, QUICK, type Measurement } from './model';
import type { SketchView } from './sketchview';
import type { ToursHost } from './tours';

const STORE_KEY = 'laserlog.v1';
export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function load(): Saved {
  try {
    return readSaved(JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null'));
  } catch {
    return readSaved(null);
  }
}

export const state = load();
export let lang: Lang = state.lang ?? pickLanguage(navigator.languages ?? [navigator.language]);
export function setLang(l: Lang) {
  lang = l;
}
// Measurements of the first version (before projects) go into a first project and survey.
Object.assign(
  state,
  ensureStructure(state, { project: format(LANGUAGES[lang].projectDefault, { n: 1 }), survey: format(LANGUAGES[lang].surveyDefault, { n: 1 }) }),
);
if (state.surveyId !== QUICK && !state.surveys.some((x) => x.id === state.surveyId)) state.surveyId = state.surveys[0].id;
/** The value shown large: the last reading, or the last measurement of the open survey. */
export let lastMeters: number | null = null;
export function setLastMeters(m: number | null) {
  lastMeters = m;
}
/** Measurements chosen in the list, for the calculator and for assigning. */
export const selected = new Set<string>();

export function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ ...state, lang: state.lang }));
  } catch {
    // private mode or full storage: the list still works for this visit
  }
}

export const t = (key: TextKey, vars?: Record<string, string | number>) => format(LANGUAGES[lang][key], vars);
export const locale = () => (lang === 'de' ? 'de-DE' : 'en');
export const len = (m: number) => formatLength(m, state.unit, locale());
export const count = (n: number, one: TextKey, many: TextKey) => (n === 1 ? t(one) : t(many, { count: n }));

/** The open survey, its project and its measurements. */
export const survey = () => state.surveys.find((x) => x.id === state.surveyId) ?? state.surveys[0];
export const project = () => state.projects.find((p) => p.id === survey().projectId) ?? state.projects[0];
export const surveysOf = (projectId: string) => state.surveys.filter((x) => x.projectId === projectId);
export const itemsOf = (surveyId: string) => state.items.filter((m) => m.surveyId === surveyId);
export const shown = () => itemsOf(state.surveyId);
/** Quick measure is open on the right: measurements without a project (QUICK). */
export const isQuick = () => state.surveyId === QUICK;
/** What stands over the middle and right column: the start page or a survey (Quick measure included). */
export let page: 'start' | 'survey' | 'project' = 'start';
export function setPage(p: typeof page) {
  page = p;
}
/** A project folded in the list by a second tap (#49); its rooms do not show below it. */
export let folded: string | null = null;
export function setFolded(id: string | null) {
  folded = id;
}

export const surveyHref = (id: string) => (id === QUICK ? '#measure/quick' : `#measure/s/${id}`);
export const surveyName = (id: string) => (id === QUICK ? t('quick') : (state.surveys.find((x) => x.id === id)?.name ?? ''));

export function download(text: string, type: string, file: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** One entry of a list in a column: a link with name and a quiet line or number below. */
export function entry(href: string, name: string, sub: string, current: boolean, cls: 'view' | 'entry', number?: number): HTMLLIElement {
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.className = cls;
  a.href = href;
  if (current) a.setAttribute('aria-current', 'true');
  const title = document.createElement('span');
  title.className = 'entry-name';
  title.textContent = name;
  const below = document.createElement('span');
  below.className = 'entry-sub';
  if (number === undefined) below.textContent = sub;
  else {
    // A number behind the entry (Ablago "Zahl"), said in words to screen readers.
    const digits = document.createElement('span');
    digits.setAttribute('aria-hidden', 'true');
    digits.textContent = String(number);
    const words = document.createElement('span');
    words.className = 'visually-hidden';
    words.textContent = `, ${sub}`;
    below.append(digits, words);
  }
  a.append(title, below);
  li.append(a);
  return li;
}

/** How the parts reach each other; main.ts sets every entry before anything runs. */
export interface View {
  renderAll(): void;
  route(): void;
  renderColumns(): void;
  renderStart(): void;
  /** The open project's overview (projectview.ts). */
  renderOverview(): void;
  renderStatus(): void;
  renderWorkbench(): void;
  renderLive(): void;
  renderList(): void;
  renderSurveyView(): void;
  renderLiveCard(): void;
  openSurvey(id: string): void;
  addMeasurement(meters: number, source: Measurement['source']): void;
  /** Nothing made yet (projects.ts). */
  fresh(): boolean;
  addSurvey(projectId: string): Promise<void>;
  editProject(id: string): Promise<void>;
  editSurvey(id: string): Promise<void>;
  removeProject(id: string): void;
  removeSurvey(id: string): void;
  sketchShown(): boolean;
  sketch: SketchView;
}
export const view = {} as View;

/** What the tours (tours.ts) need from the app. */
export const tours: ToursHost = { t, fresh: () => view.fresh(), ended: () => view.renderStart() };
