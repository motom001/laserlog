// New and edit: small dialogs with a name, suggestions and for rooms the rough size (#45),
// the sample flat without a laser, and the project's overview with its export.

import { version } from '../../package.json';
import { fitToSize, untouched } from '../sketch';
import { askName } from './dialogs';
import { setupOverview, type OverviewHost } from './projectview';
import { toBackup } from './store';
import { LANGUAGES, format, type TextKey } from './i18n';
import { newId, nextName, toCsv, type Project, type Survey } from './model';
import { $, download, itemsOf, lang, locale, project, save, state, survey, surveysOf, t, view } from './app';
import { forgetRemoved, removeProject, removeSurvey, renderColumns } from './nav';

const chips = (key: TextKey) => t(key).split('|');
const decimal = () => (lang === 'de' ? ',' : '.');
const sizeTexts = () => ({
  label: t('dlgSize'),
  optional: t('dlgOptional'),
  hint: t('dlgSizeHint'),
  length: t('dlgLength'),
  width: t('dlgWidth'),
  next: t('dlgNext'),
  unit: 'm',
});
const isDefault = (name: string, key: 'projectDefault' | 'surveyDefault') => Object.values(LANGUAGES).some((x) => name === format(x[key], { n: 1 }));

/**
 * Nothing made yet: the one project and room that are always there (ensureStructure) are
 * still untouched. "Create a first project" then names those instead of adding a second.
 */
export function fresh(): boolean {
  const [p] = state.projects;
  const [sv] = state.surveys;
  return (
    state.projects.length === 1 &&
    state.surveys.length === 1 &&
    isDefault(p.name, 'projectDefault') &&
    isDefault(sv.name, 'surveyDefault') &&
    !p.note &&
    !sv.size &&
    itemsOf(sv.id).length === 0 &&
    !state.sketches[sv.id]
  );
}

/** The room dialog; null when cancelled. */
function askRoom(projectId: string, first: boolean) {
  const p = state.projects.find((x) => x.id === projectId)!;
  const taken = new Set(surveysOf(projectId).map((x) => x.name));
  return askName(
    {
      title: t(first ? 'dlgRoomFirst' : 'dlgRoomTitle'),
      text: t('dlgRoomText', { name: p.name }),
      label: t('dlgRoomLabel'),
      placeholder: first ? format(t('surveyDefault'), { n: 1 }) : nextName(t('surveyDefault'), [...taken]),
      chips: chips('dlgRoomChips').filter((c) => !taken.has(c)),
      ok: t('dlgRoomOk'),
      cancel: t('dlgCancel'),
      size: sizeTexts(),
    },
    decimal(),
  );
}

export async function newProject() {
  const r = await askName(
    {
      title: t('dlgProjectTitle'),
      text: t('dlgProjectText'),
      label: t('dlgProjectLabel'),
      placeholder: nextName(t('projectDefault'), fresh() ? [] : state.projects.map((x) => x.name)),
      chips: chips('dlgProjectChips'),
      ok: t('dlgProjectOk'),
      cancel: t('dlgCancel'),
    },
    decimal(),
  );
  if (!r || r === 'remove') return;
  const at = new Date().toISOString();
  // The untouched default project takes the name; otherwise a new one with its first room.
  let p: Project;
  let sv: Survey;
  if (fresh()) {
    p = state.projects[0];
    sv = state.surveys[0];
    p.name = r.name;
  } else {
    p = { id: newId(), name: r.name, at };
    sv = { id: newId(), projectId: p.id, name: format(t('surveyDefault'), { n: 1 }), at };
    state.projects.push(p);
    state.surveys.push(sv);
  }
  forgetRemoved();
  save();
  renderColumns();
  // Straight on to the first room; cancelled, it keeps "Room 1".
  const room = await askRoom(p.id, true);
  if (room && room !== 'remove') {
    sv.name = room.name;
    if (room.size) sv.size = room.size;
    save();
  }
  showAddress(`#measure/s/${sv.id}`);
}

/** To an address; when it is the current one already, show it anew. */
export function showAddress(hash: string) {
  if (location.hash === hash) view.route();
  else location.hash = hash;
}

export async function addSurvey(projectId: string) {
  const r = await askRoom(projectId, false);
  if (!r || r === 'remove') return;
  const sv: Survey = { id: newId(), projectId, name: r.name, at: new Date().toISOString() };
  if (r.size) sv.size = r.size;
  state.surveys.push(sv);
  forgetRemoved();
  save();
  location.hash = `#measure/s/${sv.id}`;
}

/** Without a laser: a sample flat with one room to draw in and type values. */
export function tryWithoutLaser() {
  const at = new Date().toISOString();
  let sv: Survey;
  if (fresh()) {
    state.projects[0].name = t('exampleProject');
    sv = state.surveys[0];
    sv.name = t('exampleRoom');
  } else {
    const p: Project = { id: newId(), name: nextName(t('exampleProject'), state.projects.map((x) => x.name)), at };
    sv = { id: newId(), projectId: p.id, name: t('exampleRoom'), at };
    state.projects.push(p);
    state.surveys.push(sv);
  }
  forgetRemoved();
  save();
  showAddress(`#measure/s/${sv.id}`);
}

export async function editProject(id: string) {
  const p = state.projects.find((x) => x.id === id);
  if (!p) return;
  const r = await askName(
    {
      title: t('editProject'),
      label: t('dlgName'),
      placeholder: p.name,
      value: p.name,
      ok: t('dlgSave'),
      cancel: t('dlgCancel'),
      note: { label: t('dlgNote'), optional: t('dlgOptional'), value: p.note ?? '', placeholder: t('dlgProjectNotePh') },
      remove: t('dlgDeleteProject'),
    },
    decimal(),
  );
  if (!r) return;
  if (r === 'remove') return removeProject(id);
  p.name = r.name;
  if (r.note) p.note = r.note;
  else delete p.note;
  save();
  renderColumns();
}

export async function editSurvey(id: string) {
  const sv = state.surveys.find((x) => x.id === id);
  if (!sv) return;
  const r = await askName(
    {
      title: t('editRoom'),
      label: t('dlgName'),
      placeholder: sv.name,
      value: sv.name,
      chips: chips('dlgRoomChips'),
      ok: t('dlgSave'),
      cancel: t('dlgCancel'),
      note: { label: t('dlgNote'), optional: t('dlgOptional'), value: sv.note ?? '', placeholder: t('dlgRoomNotePh') },
      size: { ...sizeTexts(), value: sv.size },
      remove: t('dlgDeleteRoom'),
    },
    decimal(),
  );
  if (!r) return;
  if (r === 'remove') return removeSurvey(id);
  const sizeBefore = JSON.stringify(sv.size ?? null);
  sv.name = r.name;
  if (r.note) sv.note = r.note;
  else delete sv.note;
  if (r.size) sv.size = r.size;
  else delete sv.size;
  // A new size reshapes a drawing that is still only a drawing (nothing measured, nothing set in).
  const drawn = state.sketches[id];
  if (r.size && drawn && JSON.stringify(r.size) !== sizeBefore && untouched(drawn) && !drawn.openings.length) {
    state.sketches[id] = { ...drawn, corners: fitToSize({ corners: drawn.corners, slanted: 0 }, r.size.a, r.size.b).corners };
  }
  save();
  renderColumns();
  view.sketch.open();
}

const slug = (name: string) => name.normalize('NFKD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'laserlog';
/** Projects, rooms, measurements and sketches of these rooms only, for an export. */
function part(ids: string[]) {
  const keep = new Set(ids);
  const surveys = state.surveys.filter((x) => keep.has(x.id));
  const projectIds = new Set(surveys.map((x) => x.projectId));
  return {
    projects: state.projects.filter((x) => projectIds.has(x.id)),
    surveys,
    items: state.items.filter((m) => keep.has(m.surveyId)),
    sketches: Object.fromEntries(Object.entries(state.sketches).filter(([id]) => keep.has(id))),
  };
}
export const overview: OverviewHost = {
  t,
  metres: (m) => m.toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  name: () => project().name,
  note: () => project().note ?? '',
  rooms: () => surveysOf(project().id).map((x) => ({ id: x.id, name: x.name, size: x.size, sketch: state.sketches[x.id], measurements: itemsOf(x.id).length })),
  edit: () => void editProject(project().id),
  addRoom: () => void addSurvey(project().id),
  csv: (ids, name) => {
    const file = `${slug(name)}.csv`;
    const labels = { project: t('csvProject'), quick: t('quick'), survey: t('csvSurvey'), room: t('csvRoom'), note: t('csvNote'), meters: t('csvMeters'), time: t('csvTime') };
    download(toCsv(part(ids), labels, locale()), 'text/csv;charset=utf-8', file);
    return file;
  },
  json: (ids, name) => {
    const file = `${slug(name)}.laserlog.json`;
    download(toBackup({ ...state, ...part(ids), devices: [] }, `laserlog ${version}`), 'application/json', file);
    return file;
  },
};
setupOverview(overview);

$('add-project').addEventListener('click', () => void newProject());
$('add-survey').addEventListener('click', () => void addSurvey(project().id));
$('edit-project').addEventListener('click', () => void editProject(project().id));
$('edit-survey').addEventListener('click', () => void editSurvey(survey().id));
