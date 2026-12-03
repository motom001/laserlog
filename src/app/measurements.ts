// Measurements of a survey as a list: taking a value (from the laser or typed), notes,
// delete with Undo, the calculator for chosen values, copy and CSV, and assigning the
// values of Quick measure to a survey.

import { keepKeyboard } from './keyboard';
import { calculate, formatPower, groupByRoom, moveItems, newId, parseLength, QUICK, recentSurveys, roomsOf, toCsv, toTsv, type Measurement } from './model';
import {
  $,
  isQuick,
  itemsOf,
  lastMeters,
  len,
  locale,
  page,
  save,
  selected,
  setLastMeters,
  shown,
  state,
  surveyName,
  surveysOf,
  t,
  view,
} from './app';

export function addMeasurement(meters: number, source: Measurement['source']) {
  // With the sketch shown, a laser reading is the next value of the sketch.
  if (source === 'laser' && view.sketchShown() && view.sketch.reading(meters)) {
    setLastMeters(meters);
    navigator.vibrate?.(30);
    renderLive();
    return;
  }
  // A reading on the start page goes to Quick measure, which opens, so the value is never out of sight.
  if (page === 'start' && !location.hash.startsWith('#workbench')) {
    view.openSurvey(QUICK);
    location.hash = '#measure/quick';
  }
  const item: Measurement = {
    id: newId(),
    meters,
    room: state.room.trim(),
    note: '',
    at: new Date().toISOString(),
    source,
    surveyId: state.surveyId,
  };
  state.items.push(item);
  setLastMeters(meters);
  save();
  if (source === 'laser') navigator.vibrate?.(30);
  renderLive();
  renderList();
  view.renderColumns();
  // Focus the new note field only for typed values; laser readings must not steal focus.
  if (source === 'manual') return;
  document.querySelector(`[data-id="${item.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

export function renderLive() {
  const value = lastMeters ?? shown().at(-1)?.meters ?? null;
  $('live').textContent = value === null ? t('noReading') : len(value);
  $('live').classList.toggle('empty', value === null);
}

export function renderList() {
  const list = $('list');
  const items = shown();
  $('empty').hidden = items.length > 0;
  $<HTMLButtonElement>('copy-all').disabled = items.length === 0;
  for (const b of ['csv', 'clear']) $<HTMLButtonElement>(b).disabled = state.items.length === 0;
  const datalist = $('rooms');
  datalist.replaceChildren(...roomsOf(items).map((r) => new Option(r)));

  list.replaceChildren(
    ...groupByRoom(items).map(({ room, items: inRoom }) => {
      const section = document.createElement('section');
      section.className = 'group';
      const h = document.createElement('h3');
      h.textContent = room || t('noRoom');
      const ul = document.createElement('ul');
      ul.append(...inRoom.map(renderItem));
      section.append(h, ul);
      return section;
    }),
  );
  renderAssign();
  renderCalc();
}

function renderItem(m: Measurement): HTMLLIElement {
  const li = document.createElement('li');
  li.dataset.id = m.id;
  li.classList.toggle('selected', selected.has(m.id));

  const check = document.createElement('input');
  check.type = 'checkbox';
  check.checked = selected.has(m.id);
  check.setAttribute('aria-label', t('select', { value: len(m.meters) }));
  check.addEventListener('change', () => {
    if (check.checked) selected.add(m.id);
    else selected.delete(m.id);
    li.classList.toggle('selected', check.checked);
    renderCalc();
  });

  const value = document.createElement('span');
  value.className = 'value';
  value.textContent = len(m.meters);

  const note = document.createElement('input');
  note.className = 'note-field';
  note.value = m.note;
  note.placeholder = t('notePlaceholder');
  note.setAttribute('aria-label', `${t('note')} ${len(m.meters)}`);
  note.enterKeyHint = 'done';
  note.addEventListener('input', () => {
    m.note = note.value;
    save();
  });
  note.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') note.blur();
  });

  const time = document.createElement('time');
  time.dateTime = m.at;
  time.textContent = new Date(m.at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });

  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'small';
  del.textContent = t('remove');
  del.setAttribute('aria-label', t('removeItem', { value: len(m.meters) }));
  del.addEventListener('click', () => removeItems([m.id], 'list'));

  li.append(check, value, note, time, del);
  return li;
}

/** Delete with Undo right where the person pressed, instead of an "Are you sure?" dialog. */
function removeItems(ids: string[], where: 'list' | 'clear') {
  const before = state.items.slice();
  const removed = state.items.filter((m) => ids.includes(m.id));
  state.items = state.items.filter((m) => !ids.includes(m.id));
  ids.forEach((id) => selected.delete(id));
  save();
  renderList();
  view.renderColumns();
  const text = where === 'list' ? t('deleted', { value: len(removed[0].meters) }) : t('cleared');
  showUndo(where, text, () => {
    state.items = before;
    save();
    renderList();
    view.renderColumns();
  });
}

function showUndo(where: 'list' | 'clear', text: string, undo: () => void) {
  const textEl = $(where === 'list' ? 'list-status-text' : 'clear-status-text');
  const btn = $<HTMLButtonElement>(where === 'list' ? 'undo' : 'clear-undo');
  textEl.textContent = text;
  btn.hidden = false;
  btn.onclick = () => {
    undo();
    textEl.textContent = '';
    btn.hidden = true;
  };
}

export function renderCalc() {
  renderAssignLabel();
  const values = state.items.filter((m) => selected.has(m.id)).map((m) => m.meters);
  const calc = calculate(values);
  const show = calc.count > 0 && !location.hash.startsWith('#workbench');
  $('calc').hidden = !show;
  document.body.classList.toggle('with-calc', show);
  $('calc-count').textContent = t('selected', { count: calc.count });
  const rows: [string, string][] = [];
  if (calc.count > 1) rows.push([t('sum'), len(calc.sum)]);
  if (calc.area !== null) rows.push([t('area'), formatPower(calc.area, 2, locale())]);
  if (calc.perimeter !== null) rows.push([t('perimeter'), len(calc.perimeter)]);
  if (calc.volume !== null) rows.push([t('volume'), formatPower(calc.volume, 3, locale())]);
  $('calc-values').replaceChildren(
    ...rows.map(([k, v]) => {
      const pair = document.createElement('div');
      const dt = document.createElement('dt');
      dt.textContent = k;
      const dd = document.createElement('dd');
      dd.textContent = v;
      pair.append(dt, dd);
      return pair;
    }),
  );
  $('calc-hint').hidden = calc.area !== null || calc.volume !== null;
}

// Export

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    showExportResult(t('copied'), true);
  } catch {
    showExportResult(t('copyFailed'), false);
  }
}

/** Feedback right beside the copy button. */
function showExportResult(text: string, good: boolean) {
  const el = $('export-status');
  el.textContent = text;
  el.parentElement?.classList.toggle('result--good', good);
  el.parentElement?.classList.toggle('result--problem', !good);
}

function downloadCsv() {
  const csv = toCsv(state, { project: t('csvProject'), quick: t('quick'), survey: t('csvSurvey'), room: t('csvRoom'), note: t('csvNote'), meters: t('csvMeters'), time: t('csvTime') }, locale());
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `laserlog-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const roomInput = $<HTMLInputElement>('room');
roomInput.value = state.room;
roomInput.addEventListener('input', () => {
  state.room = roomInput.value;
  save();
});

// "Add" is the Enter key of the iPhone number pad: the keyboard stays up for the next value.
const manualTyping = keepKeyboard($('manual-add'), $<HTMLInputElement>('manual-value'));
$('manual-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $<HTMLInputElement>('manual-value');
  if (manualTyping()) input.focus();
  const meters = parseLength(input.value, state.unit);
  const err = $('manual-error');
  if (meters === null) {
    err.textContent = t('manualInvalid');
    err.hidden = false;
    input.setAttribute('aria-invalid', 'true');
    return;
  }
  err.hidden = true;
  input.removeAttribute('aria-invalid');
  input.value = '';
  addMeasurement(meters, 'manual');
});


$('copy-all').addEventListener('click', () => void copyText(toTsv(shown(), state.unit, locale())));
$('csv').addEventListener('click', downloadCsv);
$('clear').addEventListener('click', () => removeItems(state.items.map((m) => m.id), 'clear'));

/** Quick measure: the field to assign the chosen measurements (or all) to a survey. */
export function renderAssign() {
  const items = itemsOf(QUICK);
  const form = $('assign');
  form.hidden = !isQuick() || items.length === 0 || state.surveys.length === 0;
  if (form.hidden) return;
  const select = $<HTMLSelectElement>('assign-to');
  const keep = select.value || recentSurveys(state, 1)[0]?.id;
  select.replaceChildren(
    ...state.projects.map((p) => {
      const group = document.createElement('optgroup');
      group.label = p.name;
      group.append(...surveysOf(p.id).map((x) => new Option(x.name, x.id)));
      return group;
    }),
  );
  if (keep && state.surveys.some((x) => x.id === keep)) select.value = keep;
  renderAssignLabel();
}
function renderAssignLabel() {
  const chosen = itemsOf(QUICK).some((m) => selected.has(m.id));
  $('assign-go').textContent = t(chosen ? 'assignSelected' : 'assignAll');
}
$('assign').addEventListener('submit', (e) => {
  e.preventDefault();
  const target = $<HTMLSelectElement>('assign-to').value;
  if (!state.surveys.some((x) => x.id === target)) return;
  const quick = itemsOf(QUICK);
  const chosen = quick.filter((m) => selected.has(m.id));
  const ids = (chosen.length ? chosen : quick).map((m) => m.id);
  const before = state.items.slice();
  state.items = moveItems(state.items, ids, target);
  ids.forEach((id) => selected.delete(id));
  save();
  renderList();
  view.renderColumns();
  const name = surveyName(target);
  showUndo('list', ids.length === 1 ? t('assignedOne', { name }) : t('assignedMany', { count: ids.length, name }), () => {
    state.items = before;
    save();
    renderList();
    view.renderColumns();
  });
});
