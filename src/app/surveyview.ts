// The survey as a list or as a room sketch (src/app/sketchview.ts), and the room tour the
// first time a room opens (tours.ts).

import { NARROW } from './columns';
import { createSketchView } from './sketchview';
import { roomTourDue, startRoomTour, startShapeTour } from './tours';
import { isSafeId, parseLength } from './model';
import type { Sketch } from '../sketch';
import { $, download, isQuick, len, locale, page, project, save, state, survey, surveyHref, surveysOf, t, tours } from './app';
import { connection, status } from './laser';

/** Keep (or with undefined remove) the sketch of a survey; an id that is no plain object key is left alone. */
export function keepSketch(id: string, s: Sketch | undefined) {
  if (!isSafeId(id)) return;
  if (s) state.sketches[id] = s;
  else delete state.sketches[id];
}

export const sketchView = createSketchView({
  t,
  locale,
  unit: () => state.unit,
  length: len,
  parse: (text) => parseLength(text, state.unit),
  sketch: () => state.sketches[state.surveyId],
  keep: (s) => {
    keepSketch(state.surveyId, s);
    save();
  },
  tolerance: () => state.tolerance,
  checks: () => state.checks,
  canMeasure: () => status === 'connected' && !!connection?.canMeasure,
  measure: () => $('measure').click(),
  name: () => survey().name,
  download,
  current: () => state.surveyId,
  size: () => (isQuick() ? undefined : survey().size),
  shaped: (shape) => setTimeout(() => startShapeTour(tours, shape), 300),
  rooms: () => (isQuick() ? [] : surveysOf(survey().projectId).map((x) => ({ id: x.id, name: x.name, sketch: state.sketches[x.id], ...(x.domusvoxRoom ? { domusvoxRoom: x.domusvoxRoom } : {}) }))),
  domusvox: () => (isQuick() ? undefined : project().domusvox),
  keepMany: (changed) => {
    for (const [id, s] of Object.entries(changed)) keepSketch(id, s);
    save();
  },
  openRoom: (id) => {
    location.hash = surveyHref(id);
  },
});
/** Quick measure has no room, so no sketch. */
export function sketchShown() {
  return state.surveyView === 'sketch' && !isQuick() && page === 'survey';
}
/**
 * The sketch has its own Measure and the laser's state is on the left (feedback from the
 * first test: the card took the room of the sketch). It stays only where the laser still
 * needs connecting on a phone, or where the browser cannot connect at all.
 */
export function renderLiveCard() {
  const sketch = state.surveyView === 'sketch' && !isQuick();
  const live = status === 'connected' || status === 'reconnecting';
  $('live-card').hidden = sketch && status !== 'unsupported' && (live || innerWidth > NARROW);
}

export function renderSurveyView() {
  const sketch = state.surveyView === 'sketch' && !isQuick();
  $('view-switch').hidden = isQuick();
  $('view-list').setAttribute('aria-pressed', String(!sketch));
  $('view-sketch').setAttribute('aria-pressed', String(sketch));
  $('sketch').hidden = !sketch;
  $('entry-card').hidden = sketch;
  $('list-section').hidden = sketch;
  $('survey-column').classList.toggle('with-sketch', sketch);
  renderLiveCard();
  $<HTMLButtonElement>('measure').hidden = sketch || !(status === 'connected' || status === 'reconnecting') || !connection?.canMeasure;
}
for (const [id, on] of [['view-list', false], ['view-sketch', true]] as const) {
  $(id).addEventListener('click', () => {
    const view = on ? 'sketch' : 'list';
    if (state.surveyView === view) return;
    state.surveyView = view;
    save();
    renderSurveyView();
    if (on) {
      sketchView.open();
      maybeSketchTour();
    }
  });
}

export function maybeSketchTour() {
  setTimeout(() => {
    if (!roomTourDue() || $('sketch').hidden || $('page-measure').hidden || state.surveyView !== 'sketch') return;
    // Not over a dialog that is open (e.g. naming the room), nor once the room is drawn.
    if (state.sketches[state.surveyId] || document.querySelector('dialog[open]')) return;
    startRoomTour(tours, true);
  }, 400);
}
$('sk-tour').addEventListener('click', () => startRoomTour(tours, false));
