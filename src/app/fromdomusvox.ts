// A floor from DomusVox (src/sketch/domusvox.ts, #51): a link with the floor after the #.
// laserlog works without it; this only adds a project.

import { FROM_DOMUSVOX, roomsFromTrip, sanitizeLink, tripFromLink, type RoundTrip } from '../sketch';
import { format } from './i18n';
import { newId, nextName, type Project, type Survey } from './model';
import { $, save, state, surveysOf, t, view } from './app';
import { forgetRemoved, settle, snapshot } from './nav';
import { keepSketch } from './surveyview';

/** The banner below the header: what happened, and one action (Undo, Take it again). */
function domusvoxBanner(text: string, action?: { label: string; run(): void }) {
  $('domusvox').hidden = false;
  $('domusvox-text').textContent = text;
  const button = $<HTMLButtonElement>('domusvox-action');
  button.hidden = !action;
  button.textContent = action?.label ?? '';
  button.onclick = action
    ? () => {
        $('domusvox').hidden = true;
        action.run();
      }
    : null;
}
$('domusvox-ok').addEventListener('click', () => {
  $('domusvox').hidden = true;
});

/** The floor's rooms as surveys of `projectId`, each with its sketch. */
function floorSurveys(projectId: string, trip: RoundTrip, at: string): Survey[] {
  const ids: string[] = [];
  const rooms = roomsFromTrip(trip, (i) => (ids[i] ??= newId()));
  return rooms.map((r, i) => {
    const id = (ids[i] ??= newId());
    keepSketch(id, r.sketch);
    return { id, projectId, name: r.name || format(t('domusvoxRoomDefault'), { n: i + 1 }), at, domusvoxRoom: r.domusvoxId };
  });
}

function takenText(floor: string, n: number) {
  return n === 0 ? t('domusvoxEmpty', { floor }) : n === 1 ? t('domusvoxTakenOne', { floor }) : t('domusvoxTakenMany', { floor, count: n });
}

/** Puts the floor's rooms into the project, in place of what it had (Undo brings that back). */
function retake(p: Project, trip: RoundTrip) {
  const undo = snapshot();
  const gone = new Set(surveysOf(p.id).map((x) => x.id));
  state.surveys = state.surveys.filter((x) => !gone.has(x.id));
  state.items = state.items.filter((m) => !gone.has(m.surveyId));
  for (const x of gone) delete state.sketches[x];
  const at = new Date().toISOString();
  const surveys = floorSurveys(p.id, trip, at);
  state.surveys.push(...(surveys.length ? surveys : [{ id: newId(), projectId: p.id, name: format(t('surveyDefault'), { n: 1 }), at }]));
  state.surveyId = surveys[0]?.id ?? state.surveys.at(-1)!.id;
  settle();
  location.hash = `#measure/p/${p.id}`;
  domusvoxBanner(takenText(trip.floor.name, surveys.length), { label: t('undo'), run: undo });
}

export async function takeFromDomusVox(): Promise<boolean> {
  const hash = location.hash;
  if (!hash.startsWith(FROM_DOMUSVOX)) return false;
  // The floor is not kept in the address: back, reload and bookmarks stay clean.
  history.replaceState(null, '', '#measure');
  view.route();
  const trip = await tripFromLink(hash);
  const link = trip && sanitizeLink(trip);
  if (!trip || !link) {
    domusvoxBanner(t('domusvoxUnreadable'));
    return true;
  }
  const known = state.projects.find((p) => p.domusvox?.home.id === link.home.id && p.domusvox.floor.level === link.floor.level);
  if (known) {
    known.domusvox = link;
    save();
    location.hash = `#measure/p/${known.id}`;
    domusvoxBanner(t('domusvoxAgain', { floor: link.floor.name }), { label: t('domusvoxRetake'), run: () => retake(known, trip) });
    return true;
  }
  const undo = snapshot();
  const at = new Date().toISOString();
  const name = [link.home.name, link.floor.name].filter(Boolean).join(' · ') || nextName(t('projectDefault'), state.projects.map((x) => x.name));
  const p: Project = { id: newId(), name, at, domusvox: link };
  state.projects.push(p);
  const surveys = floorSurveys(p.id, trip, at);
  state.surveys.push(...(surveys.length ? surveys : [{ id: newId(), projectId: p.id, name: format(t('surveyDefault'), { n: 1 }), at }]));
  state.surveyId = surveys[0]?.id ?? state.surveys.at(-1)!.id;
  // The rooms come drawn: they open as sketches.
  if (surveys.length) state.surveyView = 'sketch';
  forgetRemoved();
  settle();
  location.hash = `#measure/p/${p.id}`;
  domusvoxBanner(takenText(link.floor.name, surveys.length), { label: t('undo'), run: undo });
  return true;
}
