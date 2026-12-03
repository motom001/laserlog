import {
  LaserError,
  connectLaserMeter,
  createDiagnostics,
  formatReport,
  isWebBluetoothAvailable,
  logEvent,
  probeLaserMeter,
  canRememberDevices,
  waitForKnownDevice,
  type Environment,
  type LaserMeterConnection,
  type LaserMeterStatus,
} from '../laser';
import { version } from '../../package.json';
import { build, buildDate, buildForReport, commitUrl, shortCommit } from './build';
import { describeBrowser, isAppleMobile, issueUrl, mailUrl } from './report';
import { freshUrl, watchForUpdates } from './update';
import { NARROW, setupColumns } from './columns';
import { swipeable } from './swipe';
import { createSketchView } from './sketchview';
import { FROM_DOMUSVOX, fitToSize, roomsFromTrip, sanitizeLink, tripFromLink, untouched, type RoundTrip, type Sketch } from '../sketch';
import { explainConnect, roomTourDue, startRoomTour, startShapeTour, startTour, tourState } from './tours';
import { askName, openMenu, type MenuItem } from './dialogs';
import { renderOverview, setupOverview, type OverviewHost } from './projectview';
import {
  BackupError,
  LOGO_MAX,
  THEMES,
  TEXT_SIZES,
  parseBackup,
  readSaved,
  rememberDevice,
  safeLogo,
  TOLERANCES,
  PER_METRE,
  toBackup,
  type Saved,
  type TextSize,
  type Theme,
} from './store';
import { LANGUAGES, format, pickLanguage, type Lang, type TextKey } from './i18n';
import {
  UNITS,
  calculate,
  ensureStructure,
  formatLength,
  formatPower,
  groupByRoom,
  isSafeId,
  measuredToday,
  moveItems,
  newId,
  nextName,
  parseLength,
  QUICK,
  recentSurveys,
  roomsOf,
  toCsv,
  toTsv,
  type Measurement,
  type Project,
  type Survey,
} from './model';

const STORE_KEY = 'laserlog.v1';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function load(): Saved {
  try {
    return readSaved(JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null'));
  } catch {
    return readSaved(null);
  }
}

const state = load();
let lang: Lang = state.lang ?? pickLanguage(navigator.languages ?? [navigator.language]);
// Measurements of the first version (before projects) go into a first project and survey.
Object.assign(
  state,
  ensureStructure(state, { project: format(LANGUAGES[lang].projectDefault, { n: 1 }), survey: format(LANGUAGES[lang].surveyDefault, { n: 1 }) }),
);
if (state.surveyId !== QUICK && !state.surveys.some((x) => x.id === state.surveyId)) state.surveyId = state.surveys[0].id;
let status: LaserMeterStatus = isWebBluetoothAvailable() ? 'idle' : 'unsupported';
let connection: LaserMeterConnection | null = null;
let lastMeters: number | null = null;
/** Device, profile and frame log of the current or last connection, for the Workbench. */
const diag = createDiagnostics();
let bluetoothOn: boolean | null = null;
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
const count = (n: number, one: TextKey, many: TextKey) => (n === 1 ? t(one) : t(many, { count: n }));

/** The open survey, its project and its measurements. */
const survey = () => state.surveys.find((x) => x.id === state.surveyId) ?? state.surveys[0];
const project = () => state.projects.find((p) => p.id === survey().projectId) ?? state.projects[0];
const surveysOf = (projectId: string) => state.surveys.filter((x) => x.projectId === projectId);
const itemsOf = (surveyId: string) => state.items.filter((m) => m.surveyId === surveyId);
const shown = () => itemsOf(state.surveyId);
/** Quick measure is open on the right: measurements without a project (QUICK). */
const isQuick = () => state.surveyId === QUICK;
/** What stands over the middle and right column: the start page or a survey (Quick measure included). */
let page: 'start' | 'survey' | 'project' = 'start';
/** A project folded in the list by a second tap (#49); its rooms do not show below it. */
let folded: string | null = null;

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
    lang = l;
    state.lang = l;
  });
  choiceRows('unit-options', UNITS, state.unit, (u) => u, (u) => (state.unit = u));
  const themeText: Record<Theme, TextKey> = { auto: 'themeAuto', light: 'themeLight', dark: 'themeDark', contrast: 'themeContrast' };
  choiceRows('theme-options', THEMES, state.theme, (o) => t(themeText[o]), (o) => (state.theme = o));
  const sizeText: Record<TextSize, TextKey> = { small: 'textSmall', normal: 'textNormal', large: 'textLarge' };
  const sizes = Object.keys(TEXT_SIZES) as TextSize[];
  choiceRows('text-size-options', sizes, state.textSize, (o) => t(sizeText[o]), (o) => (state.textSize = o));
}

// ---------------------------------------------------------------------------
// Connection

function renderStatus() {
  // The status can switch to connected before connectLaserMeter returns, so read the name from the diagnostics too.
  const name = connection?.deviceName ?? diag.deviceName ?? diag.adapterName ?? t('laser');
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
  const apple = isAppleMobile(navigator.userAgent, navigator.maxTouchPoints);
  $('unsupported').hidden = status !== 'unsupported' || apple;
  $('unsupported').textContent = t('unsupported');
  $('ios-way').hidden = status !== 'unsupported' || !apple;
  $('pairhint').hidden = status === 'unsupported' || live;
  if (status === 'error') ($('pairhint') as HTMLDetailsElement).open = true;
  $<HTMLButtonElement>('connect').hidden = live || status === 'unsupported';
  $<HTMLButtonElement>('connect').disabled = busy;
  $<HTMLButtonElement>('measure').hidden = !live || !connection?.canMeasure || sketchShown();
  renderLiveCard();
  $<HTMLButtonElement>('measure').disabled = status !== 'connected';
  $<HTMLButtonElement>('disconnect').hidden = !live;
  if (status === 'unsupported') ($('manual') as HTMLDetailsElement).open = true;
  // The laser entry on the left: what a press does as its name, the state as a dot and in words.
  const connected = status === 'connected';
  $('laser-entry-name').textContent = connected ? name : live || busy || status === 'unsupported' ? t('laser') : t('connect');
  $('laser-entry-state').textContent =
    status === 'unsupported' ? t('statusUnsupported') : waiting && !live ? t('autoWaiting', { name: waiting.name }) : texts[status];
  // A problem (e.g. the laser was lost) shows red until it is dealt with, as the banner does.
  $('laser-entry-dot').dataset.state = problem && !connected ? 'error' : status;
  const entry = $<HTMLButtonElement>('laser-entry');
  entry.disabled = busy;
  if (live) entry.setAttribute('aria-expanded', String(!$('laser-panel').hidden));
  else {
    entry.removeAttribute('aria-expanded');
    $('laser-panel').hidden = true;
  }
  if ($('laser-announce').textContent !== texts[status]) $('laser-announce').textContent = texts[status];
  renderDiagnostics();
  renderStart();
  if (sketchShown()) sketchView.render();
}

/** A laser problem, said in the person's language; the English details go to the diagnostics log. */
type Problem = 'lost' | 'no-service' | 'connect' | 'measure';
let problem: Problem | null = null;

function problemOf(e: unknown, fallback: Problem): Problem {
  if (e instanceof LaserError) {
    if (e.code === 'lost') return 'lost';
    if (e.code === 'no-service') return 'no-service';
  }
  return fallback;
}

/** Red banner below the header bar, as in Ablago when the server is gone. */
function showProblem(p: Problem | null) {
  problem = p;
  renderProblem();
  renderStatus();
}

function renderProblem() {
  $('laser-problem').hidden = problem === null;
  if (problem === null) return;
  const texts: Record<Problem, [TextKey, TextKey]> = {
    lost: ['problemLostTitle', 'problemLost'],
    'no-service': ['problemNoServiceTitle', 'problemNoService'],
    connect: ['problemConnectTitle', 'problemConnect'],
    measure: ['problemMeasureTitle', 'problemMeasure'],
  };
  $('laser-problem-title').textContent = t(texts[problem][0]);
  $('laser-problem-text').textContent = t(texts[problem][1]);
  $('laser-reconnect').hidden = status === 'unsupported';
}

function logError(e: unknown) {
  logEvent(diag, { at: Date.now(), kind: 'error', text: e instanceof Error ? `${e.name}: ${e.message}` : String(e) });
  renderDiagnostics();
}

/** The laser whose connection was lost: "Connect again" takes it without the chooser. */
let lostDevice: BluetoothDevice | undefined;

async function connect(device?: BluetoothDevice) {
  stopWaiting();
  showProblem(null);
  // A new device: forget the old one, keep the log.
  Object.assign(diag, { ...createDiagnostics(), events: diag.events });
  try {
    connection = await connectLaserMeter({
      diagnostics: diag,
      onDiagnostics: renderDiagnostics,
      onReading: (r) => addMeasurement(r.meters, 'laser'),
      device,
      onStatus: (s) => {
        status = s;
        if (s === 'connected') rememberConnected();
        renderStatus();
      },
      onError: (e) => {
        lostDevice = connection?.device ?? device;
        connection = null;
        showProblem(problemOf(e, 'lost'));
        renderStatus();
      },
    });
    renderStatus();
    void keepAwake();
  } catch (e) {
    // The chooser throws NotFoundError when the person cancels it: stay quiet.
    const cancelled = e instanceof DOMException && e.name === 'NotFoundError';
    logEvent(diag, { at: Date.now(), kind: cancelled ? 'info' : 'error', text: e instanceof Error ? `${e.name}: ${e.message}` : String(e) });
    status = cancelled ? 'idle' : 'error';
    if (!cancelled) showProblem(problemOf(e, 'connect'));
    renderStatus();
  }
}

/** Remember the laser for "Your devices" and for connecting by itself next time. */
function rememberConnected() {
  const name = connection?.deviceName ?? diag.deviceName ?? diag.adapterName;
  if (!name) return;
  state.devices = rememberDevice(state.devices, name, diag.adapterName ?? '');
  save();
  renderWorkbench();
}

/** Connect a known laser by itself: wait until it shows up, then connect without the chooser. */
let waiting: { name: string; abort: AbortController } | null = null;
function stopWaiting() {
  waiting?.abort.abort();
  waiting = null;
}
async function autoConnect() {
  if (!state.autoConnect || !canRememberDevices() || connection || waiting) return;
  const name = state.devices[0]?.name ?? null;
  const abort = new AbortController();
  waiting = { name: name ?? t('laser'), abort };
  renderStatus();
  try {
    const device = await waitForKnownDevice(name, abort.signal);
    if (waiting?.abort !== abort) return;
    waiting = null;
    if (device) await connect(device);
    else renderStatus();
  } catch (e) {
    if (waiting?.abort === abort) waiting = null;
    if (!(e instanceof DOMException && e.name === 'AbortError')) logError(e);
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
  // With the sketch shown, a laser reading is the next value of the sketch.
  if (source === 'laser' && sketchShown() && sketchView.reading(meters)) {
    lastMeters = meters;
    navigator.vibrate?.(30);
    renderLive();
    return;
  }
  // A reading on the start page goes to Quick measure, which opens, so the value is never out of sight.
  if (page === 'start' && !location.hash.startsWith('#workbench')) {
    openSurvey(QUICK);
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
  lastMeters = meters;
  save();
  if (source === 'laser') navigator.vibrate?.(30);
  renderLive();
  renderList();
  renderColumns();
  // Focus the new note field only for typed values; laser readings must not steal focus.
  if (source === 'manual') return;
  document.querySelector(`[data-id="${item.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function renderLive() {
  const value = lastMeters ?? shown().at(-1)?.meters ?? null;
  $('live').textContent = value === null ? t('noReading') : len(value);
  $('live').classList.toggle('empty', value === null);
}

function renderList() {
  const list = $('list');
  const items = shown();
  $('empty').hidden = items.length > 0;
  $<HTMLButtonElement>('copy-all').disabled = items.length === 0;
  for (const b of ['csv', 'clear']) $<HTMLButtonElement>(b).disabled = state.items.length === 0;
  const datalist = $('rooms');
  datalist.replaceChildren(...roomsOf(items).map((r) => new Option(r)));

  list.replaceChildren(
    ...groupByRoom(items).map(({ room, items }) => {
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
  renderColumns();
  const text = where === 'list' ? t('deleted', { value: len(removed[0].meters) }) : t('cleared');
  showUndo(where, text, () => {
    state.items = before;
    save();
    renderList();
    renderColumns();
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

// ---------------------------------------------------------------------------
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

/** "Version of 2 December 2026, 19:30 · abc1234" under About laserlog, the commit linked to GitHub. */
function renderVersion() {
  const date = buildDate(build, locale());
  $('app-version-text').textContent = date ? t('versionOf', { date }) : t('versionDev', { version });
  $('app-commit-wrap').hidden = !build.commit;
  const commit = $<HTMLAnchorElement>('app-commit');
  commit.textContent = shortCommit(build);
  if (build.commit) commit.href = commitUrl(build);
}

// ---------------------------------------------------------------------------
// Diagnostics (Workbench)

function environment(): Environment {
  return {
    app: buildForReport(`laserlog ${version}`, build),
    userAgent: navigator.userAgent,
    secureContext: window.isSecureContext,
    webBluetooth: isWebBluetoothAvailable(),
    bluetoothAvailable: bluetoothOn,
    status,
    language: lang,
  };
}

/** Ask the browser once whether a Bluetooth adapter is there and switched on. */
async function checkBluetooth() {
  try {
    bluetoothOn = isWebBluetoothAvailable() ? await navigator.bluetooth.getAvailability() : false;
  } catch {
    bluetoothOn = null;
  }
  renderDiagnostics();
}

function renderDiagnostics() {
  if ($('page-workbench').hidden) return;
  const yn = (v: boolean | null) => t(v === null ? 'unknown' : v ? 'yes' : 'no');
  const env = environment();
  const facts: [TextKey, string][] = [
    ['diagVersion', env.app],
    ['diagBrowser', env.userAgent],
    ['diagSecure', yn(env.secureContext)],
    ['diagWebBluetooth', yn(env.webBluetooth)],
    ['diagBluetoothOn', yn(env.bluetoothAvailable)],
    ['diagStatus', $('status').textContent ?? status],
    ['diagDevice', diag.deviceName ?? (diag.adapterId ? t('diagDeviceHidden') : '–')],
    ['diagFamily', diag.adapterName ?? '–'],
    ['diagService', diag.service ?? '–'],
    ['diagCharacteristic', diag.characteristic ?? '–'],
    ['diagProperties', diag.properties.join(', ') || '–'],
  ];
  $('diag-facts').replaceChildren(
    ...facts.map(([k, v]) => {
      const pair = document.createElement('div');
      const dt = document.createElement('dt');
      dt.textContent = t(k);
      const dd = document.createElement('dd');
      dd.textContent = v;
      pair.append(dt, dd);
      return pair;
    }),
  );
  $<HTMLButtonElement>('probe').disabled = !env.webBluetooth || probeAbort !== null;
  const report = formatReport(env, diag);
  const browser = describeBrowser(env.userAgent);
  $<HTMLAnchorElement>('report-device').href = issueUrl('device', report, browser);
  $<HTMLAnchorElement>('report-problem').href = issueUrl('problem', report, browser);
  const mail = mailUrl(report);
  $('report-mail-item').hidden = !mail;
  if (mail) $<HTMLAnchorElement>('report-mail').href = mail;
  // Newest first, so the last frame is visible without scrolling.
  const logLines = report.slice(report.indexOf('\n  ') + 1).trimEnd().split('\n').map((l) => l.trim()).reverse();
  $('diag-log').textContent = diag.events.length ? logLines.join('\n') : t('diagLogEmpty');
}

async function copyReport() {
  const el = $('diag-status');
  try {
    await navigator.clipboard.writeText(formatReport(environment(), diag));
    el.textContent = t('diagCopied');
    el.parentElement?.classList.remove('result--problem');
    el.parentElement?.classList.add('result--good');
  } catch {
    el.textContent = t('copyFailed');
    el.parentElement?.classList.remove('result--good');
    el.parentElement?.classList.add('result--problem');
  }
}

let probeAbort: AbortController | null = null;

/** Mark the step of the guide the person is at (1-based); null marks none. */
function markStep(step: number | null) {
  $('probe-steps').querySelectorAll('li').forEach((li, i) => {
    if (i + 1 === step) li.setAttribute('aria-current', 'step');
    else li.removeAttribute('aria-current');
  });
}

/** "Laser not found?": show every device, list its services, record what it sends. */
async function probe() {
  const el = $('probe-status');
  const setResult = (text: string, kind: 'good' | 'problem' | null) => {
    el.textContent = text;
    el.parentElement?.classList.toggle('result--good', kind === 'good');
    el.parentElement?.classList.toggle('result--problem', kind === 'problem');
  };
  // One link at a time: the probe needs the laser free.
  if (connection) {
    await connection.disconnect();
    connection = null;
  }
  Object.assign(diag, { ...createDiagnostics(), events: diag.events });
  probeAbort = new AbortController();
  $<HTMLButtonElement>('probe').disabled = true;
  setResult(t('probeChoose'), null);
  markStep(4);
  try {
    await probeLaserMeter({
      diagnostics: diag,
      onDiagnostics: renderDiagnostics,
      signal: probeAbort.signal,
      onRecording: () => {
        $('probe-stop').hidden = false;
        setResult(t('probeRecording'), null);
        markStep(6);
      },
    });
    setResult(t('probeDone'), 'good');
    markStep(null);
  } catch (e) {
    const cancelled = e instanceof DOMException && e.name === 'NotFoundError';
    logEvent(diag, { at: Date.now(), kind: cancelled ? 'info' : 'error', text: e instanceof Error ? `${e.name}: ${e.message}` : String(e) });
    setResult(cancelled ? '' : `${t('problemConnectTitle')} ${t('problemConnect')}`, cancelled ? null : 'problem');
    markStep(null);
  } finally {
    probeAbort = null;
    $<HTMLButtonElement>('probe').disabled = false;
    $('probe-stop').hidden = true;
    renderDiagnostics();
  }
}

// ---------------------------------------------------------------------------
// Wiring

$('probe').addEventListener('click', () => void probe());
// Connect again where you are (feedback from the first test: it jumped to the start page and
// the open survey was gone): the same laser without the chooser, else the chooser.
$('laser-reconnect').addEventListener('click', () => {
  // If that fails, the next tap opens the chooser.
  const again = lostDevice;
  lostDevice = undefined;
  void connect(again);
});
$('laser-problem-ok').addEventListener('click', () => showProblem(null));
$('probe-stop').addEventListener('click', () => probeAbort?.abort());
$('diag-copy').addEventListener('click', () => void copyReport());

/** A connection the person starts: the first time two short pages say what the browser will ask (#47). */
async function connectFirst() {
  if (status === 'unsupported' || (await explainConnect(tours))) await connect();
}
$('connect').addEventListener('click', () => void connectFirst());
$('laser-entry').addEventListener('click', () => {
  if (status === 'unsupported') location.hash = '#workbench/diagnostics';
  else if (status === 'connected' || status === 'reconnecting') {
    $('laser-panel').hidden = !$('laser-panel').hidden;
    renderStatus();
  } else void connectFirst();
});
$('laser-entry-disconnect').addEventListener('click', () => {
  $<HTMLButtonElement>('disconnect').click();
  $('laser-entry').focus();
});
$('disconnect').addEventListener('click', () => {
  void connection?.disconnect();
  void wakeLock?.release().catch(() => undefined);
  connection = null;
});
$('measure').addEventListener('click', () => {
  connection?.measure().catch((e: unknown) => {
    logError(e);
    showProblem('measure');
  });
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


$('copy-all').addEventListener('click', () => void copyText(toTsv(shown(), state.unit, locale())));
$('csv').addEventListener('click', downloadCsv);
$('clear').addEventListener('click', () => removeItems(state.items.map((m) => m.id), 'clear'));



// ---------------------------------------------------------------------------
// Projects and surveys: three columns as in Ablago

const measureColumns = setupColumns({
  root: $('page-measure'),
  place: 'measure',
  middle: true,
  names: () => ({ left: t('projects'), right: t('survey') }),
  texts: columnTexts,
  title: () => (isQuick() ? t('quick') : survey().name),
});
const workbenchColumns = setupColumns({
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

/** One entry of a list in a column: a link with name and a quiet line or number below. */
function entry(href: string, name: string, sub: string, current: boolean, cls: 'view' | 'entry', number?: number): HTMLLIElement {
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

function renderColumns() {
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
      folded = folded === x.id ? null : x.id;
      renderColumns();
    });
    swipeable(li, li.firstElementChild as HTMLElement, {
      left: { label: t('remove'), kind: 'remove', act: () => deleteProject(x.id) },
      right: { label: t('addSurvey'), kind: 'create', act: () => void addSurvey(x.id) },
      used: swipeUsed,
    });
    return withMenu(li, x.name, () => [
      { label: t('menuEdit'), act: () => void editProject(x.id) },
      { label: t('addSurvey'), act: () => void addSurvey(x.id) },
      { label: t('menuDelete'), act: () => removeProject(x.id), danger: true },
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
      { label: t('menuEdit'), act: () => void editSurvey(x.id) },
      { label: t('menuDelete'), act: () => removeSurvey(x.id), danger: true },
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
  renderStart();
  if (page === 'project' && !$('project-page').hidden) renderOverview(overview);
  measureColumns.render();
  workbenchColumns.render();
}

function openSurvey(id: string) {
  if (id === state.surveyId) return;
  state.surveyId = id;
  selected.clear();
  lastMeters = null;
  $('list-status-text').textContent = '';
  $('undo').hidden = true;
  save();
  renderLive();
  renderList();
  renderSurveyView();
  sketchView.open();
}

// ---------------------------------------------------------------------------
// Start page and Quick measure, as Ablago's start page and "New post"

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

const surveyHref = (id: string) => (id === QUICK ? '#measure/quick' : `#measure/s/${id}`);
const surveyName = (id: string) => (id === QUICK ? t('quick') : (state.surveys.find((x) => x.id === id)?.name ?? ''));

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
    renderAll();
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

function renderStart() {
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

/** Quick measure: the field to assign the chosen measurements (or all) to a survey. */
function renderAssign() {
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
  renderColumns();
  const name = surveyName(target);
  showUndo('list', ids.length === 1 ? t('assignedOne', { name }) : t('assignedMany', { count: ids.length, name }), () => {
    state.items = before;
    save();
    renderList();
    renderColumns();
  });
});

// ---------------------------------------------------------------------------
// New and edit: small dialogs with a name, suggestions and for rooms the rough size (#45)

const chips = (key: TextKey) => t(key).split('|');
const decimal = () => (lang === 'de' ? ',' : '.');
const sizeTexts = () => ({
  label: t('dlgSize'),
  optional: t('dlgOptional'),
  hint: t('dlgSizeHint'),
  length: t('dlgLength'),
  width: t('dlgWidth'),
  unit: 'm',
});
const isDefault = (name: string, key: 'projectDefault' | 'surveyDefault') => Object.values(LANGUAGES).some((x) => name === format(x[key], { n: 1 }));

/**
 * Nothing made yet: the one project and room that are always there (ensureStructure) are
 * still untouched. "Create a first project" then names those instead of adding a second.
 */
function fresh(): boolean {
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

async function newProject() {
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
  removed = null;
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
function showAddress(hash: string) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

async function addSurvey(projectId: string) {
  const r = await askRoom(projectId, false);
  if (!r || r === 'remove') return;
  const sv: Survey = { id: newId(), projectId, name: r.name, at: new Date().toISOString() };
  if (r.size) sv.size = r.size;
  state.surveys.push(sv);
  removed = null;
  save();
  location.hash = `#measure/s/${sv.id}`;
}

/** Without a laser: a sample flat with one room to draw in and type values. */
function tryWithoutLaser() {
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
  removed = null;
  save();
  showAddress(`#measure/s/${sv.id}`);
}

async function editProject(id: string) {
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

async function editSurvey(id: string) {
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
  sketchView.open();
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
const overview: OverviewHost = {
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
function snapshot() {
  const before = structuredClone({ projects: state.projects, surveys: state.surveys, items: state.items, surveyId: state.surveyId, sketches: state.sketches });
  return () => {
    Object.assign(state, before);
    settle();
  };
}

/** After a change of the structure: make it whole again, save and show it. */
function settle() {
  Object.assign(state, ensureStructure(state, { project: format(t('projectDefault'), { n: 1 }), survey: format(t('surveyDefault'), { n: 1 }) }));
  if (state.surveyId !== QUICK && !state.surveys.some((x) => x.id === state.surveyId)) state.surveyId = state.surveys[0].id;
  selected.clear();
  lastMeters = null;
  save();
  renderLive();
  renderList();
  renderColumns();
  renderSurveyView();
  sketchView.open();
}

function deleteProject(id: string) {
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

function deleteSurvey(id: string) {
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
let focusAfterRoute: string | null = null;
function showRemoved(hash: string, list: string) {
  const target = `${list} .removed button`;
  if (location.hash === hash) document.querySelector<HTMLElement>(target)?.focus();
  else {
    focusAfterRoute = target;
    location.hash = hash;
  }
}
function removeProject(id: string) {
  deleteProject(id);
  showRemoved('#measure/projects', '#project-list');
}
function removeSurvey(id: string) {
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

// ---------------------------------------------------------------------------
// Workbench: your devices, your data

const plural = (n: number, one: TextKey, many: TextKey) => count(n, one, many);
const summary = (x: Saved) =>
  [
    plural(x.projects.length, 'projectsOne', 'projectsMany'),
    plural(x.surveys.length, 'surveysOne', 'surveysMany'),
    plural(x.items.length, 'measurementsOne', 'measurementsMany'),
    plural(x.devices.length, 'devicesOne', 'devicesMany'),
  ].join(' · ');

function renderWorkbench() {
  $('known-empty').hidden = state.devices.length > 0;
  $('known-list').replaceChildren(
    ...state.devices.map((d) => {
      const li = document.createElement('li');
      const text = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = d.name;
      const sub = document.createElement('span');
      sub.className = 'entry-sub';
      const when = d.lastAt ? new Date(d.lastAt).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' }) : '';
      sub.textContent = [d.family && d.family !== d.name ? d.family : '', when ? t('knownLast', { time: when }) : ''].filter(Boolean).join(' · ');
      text.append(name, sub);
      const forget = document.createElement('button');
      forget.type = 'button';
      forget.className = 'small';
      forget.textContent = t('forget');
      forget.setAttribute('aria-label', t('forgetItem', { name: d.name }));
      forget.addEventListener('click', () => {
        const before = state.devices;
        state.devices = state.devices.filter((x) => x !== d);
        save();
        renderWorkbench();
        showUndoAt('known', t('forgotten', { name: d.name }), () => {
          state.devices = before;
          save();
          renderWorkbench();
        });
      });
      li.append(text, forget);
      return li;
    }),
  );
  const can = canRememberDevices();
  const sw = $<HTMLButtonElement>('auto-connect');
  sw.setAttribute('aria-checked', String(state.autoConnect && can));
  sw.disabled = !can;
  sw.querySelector('.switch__state')?.remove();
  const word = document.createElement('span');
  word.className = 'switch__state';
  word.textContent = state.autoConnect && can ? t('on') : t('off');
  sw.append(word);
  $('auto-hint').textContent = can ? t('autoYes') : t('autoNo');
  renderCheckSettings();
  // The steps for the flag only in Chromium browsers that have Web Bluetooth but not the new backend yet.
  $('auto-howto').hidden = can || !isWebBluetoothAvailable();

  const nameField = $<HTMLInputElement>('profile-name');
  if (document.activeElement !== nameField) nameField.value = state.profile.title;
  showLogo(safeLogo(state.profile.logo));
  $('logo-remove').hidden = !state.profile.logo;
  $('data-summary').textContent = summary(state);
}

/**
 * Show the logo as a blob: URL of its decoded bytes with a fixed image type,
 * so the stored text never becomes an address in the page itself.
 */
const LOGO_TYPES = { png: 'image/png', jpeg: 'image/jpeg', 'svg+xml': 'image/svg+xml', webp: 'image/webp' } as const;
let logoUrl = '';
let logoShown = '';
function showLogo(logo: string) {
  if (logo === logoShown) return;
  logoShown = logo;
  const preview = $<HTMLImageElement>('logo-preview');
  if (logoUrl) URL.revokeObjectURL(logoUrl);
  logoUrl = '';
  const match = /^data:image\/(png|jpeg|svg\+xml|webp);base64,/.exec(logo);
  if (match) {
    const bytes = Uint8Array.from(atob(logo.slice(match[0].length)), (c) => c.charCodeAt(0));
    logoUrl = URL.createObjectURL(new Blob([bytes], { type: LOGO_TYPES[match[1] as keyof typeof LOGO_TYPES] }));
    preview.src = logoUrl;
  } else preview.removeAttribute('src');
  preview.hidden = !logoUrl;
}

/** Result with Undo right below what was pressed (Ablago "Ergebnis am Knopf"). */
function showUndoAt(where: 'known' | 'backup', text: string, undo: (() => void) | null, good = true) {
  const textEl = $(`${where}-status-text`);
  const btn = $<HTMLButtonElement>(`${where}-undo`);
  textEl.textContent = text;
  textEl.parentElement?.classList.toggle('result--good', good && !undo);
  textEl.parentElement?.classList.toggle('result--problem', !good);
  btn.hidden = !undo;
  btn.onclick = () => {
    undo?.();
    textEl.textContent = '';
    btn.hidden = true;
  };
}

$('ios-copy').addEventListener('click', async () => {
  const el = $('ios-copy-status');
  // The address without the per-build reload marker; Bluefy starts on the open survey.
  const url = location.href.replace(/[?&]v=[^&#]*/, '');
  try {
    await navigator.clipboard.writeText(url);
    el.textContent = t('pageCopied');
    el.parentElement?.classList.add('result--good');
    el.parentElement?.classList.remove('result--problem');
  } catch {
    el.textContent = url;
    el.parentElement?.classList.remove('result--good');
  }
});
$('auto-flag-copy').addEventListener('click', async () => {
  const el = $('auto-flag-status');
  try {
    await navigator.clipboard.writeText($('auto-flag').textContent ?? '');
    el.textContent = t('addressCopied');
    el.parentElement?.classList.add('result--good');
    el.parentElement?.classList.remove('result--problem');
  } catch {
    el.textContent = t('copyFailed');
    el.parentElement?.classList.add('result--problem');
    el.parentElement?.classList.remove('result--good');
  }
});
// ---------------------------------------------------------------------------
// Checking sketches: tolerance and checks (src/sketch, judge)

function setSwitch(id: string, on: boolean) {
  const sw = $<HTMLButtonElement>(id);
  sw.setAttribute('aria-checked', String(on));
  sw.querySelector('.switch__state')?.remove();
  const word = document.createElement('span');
  word.className = 'switch__state';
  word.textContent = on ? t('on') : t('off');
  sw.append(word);
}
function renderCheckSettings() {
  const select = $<HTMLSelectElement>('check-tolerance');
  const cm = new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 });
  select.replaceChildren(...TOLERANCES.map((v) => new Option(`${cm.format(v * 100)} cm`, String(v), false, Math.abs(v - state.tolerance.base) < 1e-9)));
  if (!TOLERANCES.some((v) => Math.abs(v - state.tolerance.base) < 1e-9)) select.append(new Option(`${cm.format(state.tolerance.base * 100)} cm`, String(state.tolerance.base), false, true));
  setSwitch('check-grow', state.tolerance.perMetre > 0);
  setSwitch('check-checks', state.checks);
}
$('check-tolerance').addEventListener('change', (e) => {
  state.tolerance = { ...state.tolerance, base: Number((e.target as HTMLSelectElement).value) };
  save();
});
$('check-grow').addEventListener('click', () => {
  state.tolerance = { ...state.tolerance, perMetre: state.tolerance.perMetre > 0 ? 0 : PER_METRE };
  save();
  renderCheckSettings();
});
$('check-checks').addEventListener('click', () => {
  state.checks = !state.checks;
  save();
  renderCheckSettings();
});

$('auto-connect').addEventListener('click', () => {
  state.autoConnect = !state.autoConnect;
  save();
  renderWorkbench();
  if (state.autoConnect) void autoConnect();
  else {
    stopWaiting();
    renderStatus();
  }
});

$('profile-name').addEventListener('input', () => {
  state.profile.title = $<HTMLInputElement>('profile-name').value;
  save();
});
$('logo-choose').addEventListener('click', () => $('logo-file').click());
$('logo-file').addEventListener('change', () => {
  const input = $<HTMLInputElement>('logo-file');
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const result = (text: string, good: boolean) => {
    $('logo-status').textContent = text;
    $('logo-status').parentElement?.classList.toggle('result--good', good);
    $('logo-status').parentElement?.classList.toggle('result--problem', !good);
  };
  if (!['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'].includes(file.type)) return result(t('logoWrongType'), false);
  const reader = new FileReader();
  reader.onload = () => {
    const url = String(reader.result);
    if (url.length > LOGO_MAX) return result(t('logoTooBig'), false);
    const logo = safeLogo(url);
    if (!logo) return result(t('logoWrongType'), false);
    state.profile.logo = logo;
    save();
    renderWorkbench();
    result(t('logoSaved'), true);
  };
  reader.readAsDataURL(file);
});
$('logo-remove').addEventListener('click', () => {
  state.profile.logo = '';
  save();
  renderWorkbench();
  $('logo-status').textContent = '';
  $('logo-choose').focus();
});

function download(text: string, type: string, file: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function saveBackup(): string {
  const file = `laserlog-${new Date().toISOString().slice(0, 10)}.json`;
  download(toBackup(state, `laserlog ${version}`), 'application/json', file);
  return file;
}
$('backup-save').addEventListener('click', () => showUndoAt('backup', t('backupSaved', { file: saveBackup() }), null));
$('backup-load').addEventListener('click', () => $('backup-file').click());
$('backup-file').addEventListener('change', async () => {
  const input = $<HTMLInputElement>('backup-file');
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const loaded = parseBackup(await file.text());
    const before = structuredClone(state);
    replaceState(loaded);
    showUndoAt('backup', t('backupLoaded', { summary: summary(state) }), () => replaceState(before));
  } catch (e) {
    const code = e instanceof BackupError ? e.code : 'json';
    showUndoAt('backup', t(code === 'json' ? 'backupNotJson' : code === 'format' ? 'backupNotOurs' : 'backupNewer'), null, false);
  }
});

/** Everything new at once (import, undo of an import); the Workbench stays where it is. */
function replaceState(next: Saved) {
  Object.assign(state, structuredClone(next));
  Object.assign(state, ensureStructure(state, { project: t('projectDefault').replace('{n}', '1'), survey: t('surveyDefault').replace('{n}', '1') }));
  if (!state.surveys.some((x) => x.id === state.surveyId)) state.surveyId = state.surveys[0].id;
  if (state.lang) lang = state.lang;
  selected.clear();
  lastMeters = null;
  save();
  $<HTMLInputElement>('room').value = state.room;
  renderAll();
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
      page = 'project';
      if (isQuick() || project().id !== id) {
        folded = null;
        openSurvey(surveysOf(id).at(-1)!.id);
      }
    } else if (kind === 's' && state.surveys.some((x) => x.id === id)) {
      page = 'survey';
      folded = null;
      openSurvey(id);
      measureColumns.openRight();
    } else if (kind === 'quick') {
      page = 'survey';
      openSurvey(QUICK);
      measureColumns.openRight();
    } else if (kind === 'survey') {
      page = 'survey';
      measureColumns.openRight();
    } else page = 'start';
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
  else if (!probeAbort) $('probe-status').textContent = '';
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
    focusAfterRoute = null;
  }
  // A step on a phone starts at the top of its column, and focus follows to the new heading.
  if (!measureColumns.wide()) window.scrollTo(0, 0);
});
$('calc-clear').addEventListener('click', () => {
  selected.clear();
  renderList();
});

// ---------------------------------------------------------------------------
// The survey as a list or as a room sketch (src/app/sketchview.ts)

/** Keep (or with undefined remove) the sketch of a survey; an id that is no plain object key is left alone. */
function keepSketch(id: string, s: Sketch | undefined) {
  if (!isSafeId(id)) return;
  if (s) state.sketches[id] = s;
  else delete state.sketches[id];
}

const sketchView = createSketchView({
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
function sketchShown() {
  return state.surveyView === 'sketch' && !isQuick() && page === 'survey';
}
/**
 * The sketch has its own Measure and the laser's state is on the left (feedback from the
 * first test: the card took the room of the sketch). It stays only where the laser still
 * needs connecting on a phone, or where the browser cannot connect at all.
 */
function renderLiveCard() {
  const sketch = state.surveyView === 'sketch' && !isQuick();
  const live = status === 'connected' || status === 'reconnecting';
  $('live-card').hidden = sketch && status !== 'unsupported' && (live || innerWidth > NARROW);
}

function renderSurveyView() {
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
// the room tour the first time a room opens, the floor plan tour at the first shape (#47).

const tours = { t, fresh: () => fresh(), ended: () => renderStart() };
function maybeSketchTour() {
  setTimeout(() => {
    if (!roomTourDue() || $('sketch').hidden || $('page-measure').hidden || state.surveyView !== 'sketch') return;
    // Not over a dialog that is open (e.g. naming the room), nor once the room is drawn.
    if (state.sketches[state.surveyId] || document.querySelector('dialog[open]')) return;
    startRoomTour(tours, true);
  }, 400);
}
$('sk-tour').addEventListener('click', () => startRoomTour(tours, false));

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

// ---------------------------------------------------------------------------
// A floor from DomusVox (src/sketch/domusvox.ts, #51): a link with the floor after the #.
// laserlog works without it; this only adds a project.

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

async function takeFromDomusVox(): Promise<boolean> {
  const hash = location.hash;
  if (!hash.startsWith(FROM_DOMUSVOX)) return false;
  // The floor is not kept in the address: back, reload and bookmarks stay clean.
  history.replaceState(null, '', '#measure');
  route();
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
  removed = null;
  settle();
  location.hash = `#measure/p/${p.id}`;
  domusvoxBanner(takenText(link.floor.name, surveys.length), { label: t('undo'), run: undo });
  return true;
}
window.addEventListener('hashchange', () => {
  void takeFromDomusVox();
});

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
