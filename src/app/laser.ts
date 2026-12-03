// The laser: connecting (also by itself), its state on the left and in a banner, the
// screen kept on while measuring, and the diagnostics in the Workbench with "Laser not found?".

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
import { build, buildForReport } from './build';
import { describeBrowser, isAppleMobile, issueUrl, mailUrl } from './report';
import { explainConnect } from './tours';
import { rememberDevice } from './store';
import type { TextKey } from './i18n';
import { $, lang, save, state, t, tours, view } from './app';

export let status: LaserMeterStatus = isWebBluetoothAvailable() ? 'idle' : 'unsupported';
export let connection: LaserMeterConnection | null = null;
/** Device, profile and frame log of the current or last connection, for the Workbench. */
export const diag = createDiagnostics();
let bluetoothOn: boolean | null = null;


export function renderStatus() {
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
  $<HTMLButtonElement>('measure').hidden = !live || !connection?.canMeasure || view.sketchShown();
  view.renderLiveCard();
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
  view.renderStart();
  if (view.sketchShown()) view.sketch.render();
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

export function renderProblem() {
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
      onReading: (r) => view.addMeasurement(r.meters, 'laser'),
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
  view.renderWorkbench();
}

/** Connect a known laser by itself: wait until it shows up, then connect without the chooser. */
let waiting: { name: string; abort: AbortController } | null = null;
export function stopWaiting() {
  waiting?.abort.abort();
  waiting = null;
}
export async function autoConnect() {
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
export async function checkBluetooth() {
  try {
    bluetoothOn = isWebBluetoothAvailable() ? await navigator.bluetooth.getAvailability() : false;
  } catch {
    bluetoothOn = null;
  }
  renderDiagnostics();
}

export function renderDiagnostics() {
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
/** "Laser not found?" is running. */
export const probing = () => probeAbort !== null;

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
export async function connectFirst() {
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
