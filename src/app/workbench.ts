// The Workbench: your devices (connecting by itself), checking sketches, your data
// (name and logo for exports, backup and import) and the version under About laserlog.

import { canRememberDevices, isWebBluetoothAvailable } from '../laser';
import { version } from '../../package.json';
import { build, buildDate, commitUrl, shortCommit } from './build';
import { BackupError, LOGO_MAX, parseBackup, PER_METRE, safeLogo, toBackup, TOLERANCES, type Saved } from './store';
import type { TextKey } from './i18n';
import { ensureStructure } from './model';
import { $, count, download, locale, save, selected, setLang, setLastMeters, state, t, view } from './app';
import { autoConnect, renderStatus, stopWaiting } from './laser';

const plural = (n: number, one: TextKey, many: TextKey) => count(n, one, many);
const summary = (x: Saved) =>
  [
    plural(x.projects.length, 'projectsOne', 'projectsMany'),
    plural(x.surveys.length, 'surveysOne', 'surveysMany'),
    plural(x.items.length, 'measurementsOne', 'measurementsMany'),
    plural(x.devices.length, 'devicesOne', 'devicesMany'),
  ].join(' · ');

export function renderWorkbench() {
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

async function copyPageAddress() {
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
}
$('ios-copy').addEventListener('click', () => void copyPageAddress());
async function copyFlag() {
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
}
$('auto-flag-copy').addEventListener('click', () => void copyFlag());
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
    const url = typeof reader.result === 'string' ? reader.result : '';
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


function saveBackup(): string {
  const file = `laserlog-${new Date().toISOString().slice(0, 10)}.json`;
  download(toBackup(state, `laserlog ${version}`), 'application/json', file);
  return file;
}
$('backup-save').addEventListener('click', () => showUndoAt('backup', t('backupSaved', { file: saveBackup() }), null));
$('backup-load').addEventListener('click', () => $('backup-file').click());
async function loadBackup() {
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
}
$('backup-file').addEventListener('change', () => void loadBackup());

/** Everything new at once (import, undo of an import); the Workbench stays where it is. */
function replaceState(next: Saved) {
  Object.assign(state, structuredClone(next));
  Object.assign(state, ensureStructure(state, { project: t('projectDefault').replace('{n}', '1'), survey: t('surveyDefault').replace('{n}', '1') }));
  if (!state.surveys.some((x) => x.id === state.surveyId)) state.surveyId = state.surveys[0].id;
  if (state.lang) setLang(state.lang);
  selected.clear();
  setLastMeters(null);
  save();
  $<HTMLInputElement>('room').value = state.room;
  view.renderAll();
}

/** "Version of 2 December 2026, 19:30 · abc1234" under About laserlog, the commit linked to GitHub. */
export function renderVersion() {
  const date = buildDate(build, locale());
  $('app-version-text').textContent = date ? t('versionOf', { date }) : t('versionDev', { version });
  $('app-commit-wrap').hidden = !build.commit;
  const commit = $<HTMLAnchorElement>('app-commit');
  commit.textContent = shortCommit(build);
  if (build.commit) commit.href = commitUrl(build);
}
