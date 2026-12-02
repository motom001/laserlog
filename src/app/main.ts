import {
  connectLaserMeter,
  isWebBluetoothAvailable,
  type LaserMeterConnection,
  type LaserMeterStatus,
} from '../laser';
import { LANGUAGES, format, pickLanguage, type Lang, type TextKey } from './i18n';
import {
  UNITS,
  calculate,
  formatLength,
  formatPower,
  groupByRoom,
  newId,
  parseLength,
  roomsOf,
  sanitize,
  toCsv,
  toTsv,
  type Measurement,
  type Unit,
} from './model';

const STORE_KEY = 'laserlog.v1';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

interface Saved {
  items: Measurement[];
  room: string;
  unit: Unit;
  lang: Lang | null;
  largeText: boolean;
  highContrast: boolean;
}

function load(): Saved {
  const fallback: Saved = { items: [], room: '', unit: 'm', lang: null, largeText: false, highContrast: false };
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as Partial<Saved> | null;
    if (!raw) return fallback;
    return {
      items: sanitize(raw.items),
      room: typeof raw.room === 'string' ? raw.room : '',
      unit: UNITS.includes(raw.unit as Unit) ? (raw.unit as Unit) : 'm',
      lang: raw.lang && raw.lang in LANGUAGES ? raw.lang : null,
      largeText: raw.largeText === true,
      highContrast: raw.highContrast === true,
    };
  } catch {
    return fallback;
  }
}

const state = load();
let lang: Lang = state.lang ?? pickLanguage(navigator.languages ?? [navigator.language]);
let status: LaserMeterStatus = isWebBluetoothAvailable() ? 'idle' : 'unsupported';
let connection: LaserMeterConnection | null = null;
let lastMeters: number | null = null;
const selected = new Set<string>();

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ ...state, lang: state.lang }));
  } catch {
    // private mode or full storage: the list still works for this visit
  }
}

const t = (key: TextKey, vars?: Record<string, string | number>) => format(LANGUAGES[lang][key], vars);
const locale = () => (lang === 'de' ? 'de-DE' : 'en');
const len = (m: number) => formatLength(m, state.unit, locale());

// ---------------------------------------------------------------------------
// Static texts and preferences

function applyTexts() {
  document.documentElement.lang = lang;
  document.title = `laserlog · ${t('appTitle')}`;
  for (const el of document.querySelectorAll<HTMLElement>('[data-t]')) {
    el.textContent = t(el.dataset.t as TextKey);
  }
  $<HTMLInputElement>('room').placeholder = t('roomPlaceholder');
  $<HTMLSelectElement>('lang').value = lang;
  $<HTMLAnchorElement>('about').href = lang === 'de' ? './docs/de/' : './docs/';
  $<HTMLAnchorElement>('devices-link').href = lang === 'de' ? './docs/de/concept/03-devices/' : './docs/concept/03-devices/';
  document.documentElement.classList.toggle('large-text', state.largeText);
  document.documentElement.classList.toggle('high-contrast', state.highContrast);
  $('large-text').setAttribute('aria-pressed', String(state.largeText));
  $('high-contrast').setAttribute('aria-pressed', String(state.highContrast));
  const unit = $<HTMLSelectElement>('unit');
  unit.replaceChildren(...UNITS.map((u) => new Option(u, u, false, u === state.unit)));
}

// ---------------------------------------------------------------------------
// Connection

function renderStatus() {
  const name = connection?.deviceName ?? '?';
  const texts: Record<LaserMeterStatus, string> = {
    unsupported: t('statusIdle'),
    idle: t('statusIdle'),
    requesting: t('statusRequesting'),
    connecting: t('statusConnecting'),
    connected: t('statusConnected', { name }),
    reconnecting: t('statusReconnecting'),
    disconnected: t('statusDisconnected'),
    error: t('statusError'),
  };
  $('status').textContent = texts[status];
  $('dot').dataset.state = status;
  const live = status === 'connected' || status === 'reconnecting';
  const busy = status === 'requesting' || status === 'connecting';
  $('unsupported').hidden = status !== 'unsupported';
  $('pairhint').hidden = status === 'unsupported' || live;
  if (status === 'error') ($('pairhint') as HTMLDetailsElement).open = true;
  $<HTMLButtonElement>('connect').hidden = live || status === 'unsupported';
  $<HTMLButtonElement>('connect').disabled = busy;
  $<HTMLButtonElement>('measure').hidden = !live || !connection?.canMeasure;
  $<HTMLButtonElement>('measure').disabled = status !== 'connected';
  $<HTMLButtonElement>('disconnect').hidden = !live;
  if (status === 'unsupported') ($('manual') as HTMLDetailsElement).open = true;
}

function showError(message: string | null) {
  const el = $('error');
  el.hidden = !message;
  el.textContent = message ? t('errorPrefix', { message }) : '';
}

async function connect() {
  showError(null);
  try {
    connection = await connectLaserMeter({
      onReading: (r) => addMeasurement(r.meters, 'laser'),
      onStatus: (s) => {
        status = s;
        renderStatus();
      },
      onError: (e) => showError(e.message),
    });
    renderStatus();
    void keepAwake();
  } catch (e) {
    // The chooser throws NotFoundError when the person cancels it: stay quiet.
    const cancelled = e instanceof DOMException && e.name === 'NotFoundError';
    status = cancelled ? 'idle' : 'error';
    if (!cancelled) showError(e instanceof Error ? e.message : String(e));
    renderStatus();
  }
}

let wakeLock: { release(): Promise<void> } | null = null;
async function keepAwake() {
  // Keep the screen on while measuring; silently skipped where unsupported.
  try {
    const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } };
    wakeLock = (await nav.wakeLock?.request('screen')) ?? null;
  } catch {
    wakeLock = null;
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && connection && status === 'connected') void keepAwake();
});

// ---------------------------------------------------------------------------
// Measurements

function addMeasurement(meters: number, source: Measurement['source']) {
  const item: Measurement = { id: newId(), meters, room: state.room.trim(), note: '', at: new Date().toISOString(), source };
  state.items.push(item);
  lastMeters = meters;
  save();
  if (source === 'laser') navigator.vibrate?.(30);
  renderLive();
  renderList();
  // Focus the new note field only for typed values; laser readings must not steal focus.
  if (source === 'manual') return;
  document.querySelector(`[data-id="${item.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function renderLive() {
  const value = lastMeters ?? state.items.at(-1)?.meters ?? null;
  $('live').textContent = value === null ? t('noReading') : len(value);
  $('live').classList.toggle('empty', value === null);
}

function renderList() {
  const list = $('list');
  $('empty').hidden = state.items.length > 0;
  for (const b of ['copy-all', 'csv', 'clear']) $<HTMLButtonElement>(b).disabled = state.items.length === 0;
  const datalist = $('rooms');
  datalist.replaceChildren(...roomsOf(state.items).map((r) => new Option(r)));

  list.replaceChildren(
    ...groupByRoom(state.items).map(({ room, items }) => {
      const section = document.createElement('section');
      section.className = 'group';
      const h = document.createElement('h3');
      h.textContent = room || t('noRoom');
      const ul = document.createElement('ul');
      ul.append(...items.map(renderItem));
      section.append(h, ul);
      return section;
    }),
  );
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
  del.className = 'danger';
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
  const text = where === 'list' ? t('deleted', { value: len(removed[0].meters) }) : t('cleared');
  showUndo(where, text, () => {
    state.items = before;
    save();
    renderList();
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

function renderCalc() {
  const values = state.items.filter((m) => selected.has(m.id)).map((m) => m.meters);
  const calc = calculate(values);
  const show = calc.count > 0 && location.hash !== '#workbench';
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

// ---------------------------------------------------------------------------
// Export

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    $('export-status').textContent = t('copied');
  } catch {
    $('export-status').textContent = t('copyFailed');
  }
}

function downloadCsv() {
  const csv = toCsv(state.items, { room: t('csvRoom'), note: t('csvNote'), meters: t('csvMeters'), time: t('csvTime') }, locale());
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `laserlog-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------------------
// Wiring

$('connect').addEventListener('click', () => void connect());
$('disconnect').addEventListener('click', () => {
  void connection?.disconnect();
  void wakeLock?.release().catch(() => undefined);
  connection = null;
});
$('measure').addEventListener('click', () => {
  connection?.measure().catch((e: unknown) => showError(e instanceof Error ? e.message : String(e)));
});

const roomInput = $<HTMLInputElement>('room');
roomInput.value = state.room;
roomInput.addEventListener('input', () => {
  state.room = roomInput.value;
  save();
});

$('manual-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $<HTMLInputElement>('manual-value');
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

$<HTMLSelectElement>('unit').addEventListener('change', (e) => {
  state.unit = (e.target as HTMLSelectElement).value as Unit;
  save();
  renderAll();
});
$<HTMLSelectElement>('lang').addEventListener('change', (e) => {
  lang = (e.target as HTMLSelectElement).value as Lang;
  state.lang = lang;
  save();
  renderAll();
});

$('copy-all').addEventListener('click', () => void copyText(toTsv(state.items, state.unit, locale())));
$('csv').addEventListener('click', downloadCsv);
$('clear').addEventListener('click', () => removeItems(state.items.map((m) => m.id), 'clear'));
$('large-text').addEventListener('click', () => {
  state.largeText = !state.largeText;
  save();
  applyTexts();
});
$('high-contrast').addEventListener('click', () => {
  state.highContrast = !state.highContrast;
  save();
  applyTexts();
});

// Close an open menu with Escape or a tap elsewhere.
document.addEventListener('click', (e) => {
  for (const menu of document.querySelectorAll<HTMLDetailsElement>('details.menu[open]')) {
    if (!menu.contains(e.target as Node)) menu.open = false;
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  for (const menu of document.querySelectorAll<HTMLDetailsElement>('details.menu[open]')) {
    menu.open = false;
    menu.querySelector('summary')?.focus();
  }
});
for (const menu of document.querySelectorAll<HTMLDetailsElement>('details.menu')) {
  menu.addEventListener('toggle', () => {
    if (!menu.open) $('export-status').textContent = '';
  });
}

// Areas: Measure and Workbench, as links in the header bar.
function route() {
  const workbench = location.hash === '#workbench';
  $('page-measure').hidden = workbench;
  $('page-workbench').hidden = !workbench;
  $('area-measure').toggleAttribute('aria-current', false);
  $('area-workbench').toggleAttribute('aria-current', false);
  $(workbench ? 'area-workbench' : 'area-measure').setAttribute('aria-current', 'page');
  document.body.classList.toggle('with-calc', !workbench && selected.size > 0);
  $('calc').hidden = workbench || selected.size === 0;
}
window.addEventListener('hashchange', route);
$('calc-clear').addEventListener('click', () => {
  selected.clear();
  renderList();
});

function renderAll() {
  applyTexts();
  renderStatus();
  renderLive();
  renderList();
  route();
}

renderAll();
