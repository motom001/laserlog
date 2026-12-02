// Everything laserlog keeps, how it is read back and how it leaves as a file.
// Pure: no DOM and no storage access, so it is unit-tested under Node.

import { LANGUAGES, type Lang } from './i18n';
import {
  UNITS,
  isSafeId,
  sanitize,
  sanitizeProjects,
  sanitizeSurveys,
  type Measurement,
  type Project,
  type Survey,
  type Unit,
} from './model';
import { DEFAULT_TOLERANCE, sanitizeSketch, type Sketch, type Tolerance } from '../sketch';

/** Display choices as in Ablago: appearance and text size. */
export const THEMES = ['auto', 'light', 'dark', 'contrast'] as const;
export type Theme = (typeof THEMES)[number];
export const TEXT_SIZES = { small: 0.9, normal: 1, large: 1.15 } as const;
export type TextSize = keyof typeof TEXT_SIZES;

/** A laser that was connected before. Only what the browser shows: no Bluetooth address, no serial number. */
export interface KnownDevice {
  /** Name the browser reports, or the family when it reports none. */
  name: string;
  /** Detected device family, e.g. "Bosch PLR / GLM / UD". */
  family: string;
  /** Last connection, ISO 8601. */
  lastAt: string;
}

/** Who the measurements are for: shown on exports later (quotes, prints). */
export interface Profile {
  /** E.g. a company or a name. */
  title: string;
  /** Logo as a data: URL (PNG, JPEG, SVG or WebP), or empty. */
  logo: string;
}

export interface Saved {
  projects: Project[];
  surveys: Survey[];
  items: Measurement[];
  /** The survey open on the right. */
  surveyId: string;
  room: string;
  unit: Unit;
  lang: Lang | null;
  theme: Theme;
  textSize: TextSize;
  devices: KnownDevice[];
  /** Connect a known laser by itself where the browser allows it. */
  autoConnect: boolean;
  profile: Profile;
  /** Room sketches by survey id (src/sketch; openPlan3D's handoff format on export). */
  sketches: Record<string, Sketch>;
  /** How a survey shows: as a sketch (the default) or as a list. */
  surveyView: 'sketch' | 'list';
  /** Deviation that still counts as measuring inaccuracy when checking a sketch. */
  tolerance: Tolerance;
  /** After the open measures, guidance also leads to the calculated ones as checks. */
  checks: boolean;
}

export const EMPTY: Saved = {
  projects: [],
  surveys: [],
  items: [],
  surveyId: '',
  room: '',
  unit: 'm',
  lang: null,
  theme: 'auto',
  textSize: 'normal',
  devices: [],
  autoConnect: false,
  profile: { title: '', logo: '' },
  sketches: {},
  surveyView: 'sketch',
  tolerance: { ...DEFAULT_TOLERANCE },
  checks: true,
};

/** Largest logo kept (as data: URL); local storage holds about 5 MB in all. */
export const LOGO_MAX = 400_000;

const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);

function sanitizeDevices(raw: unknown): KnownDevice[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r): KnownDevice[] => {
    const o = (r ?? {}) as Record<string, unknown>;
    const name = str(o.name).trim();
    if (!name) return [];
    return [{ name, family: str(o.family), lastAt: str(o.lastAt) }];
  });
}

/**
 * The logo only as a small base64 image data: URL (PNG, JPEG, SVG, WebP), else
 * empty. Every way in (upload, storage, import) and the preview go through here,
 * so no other URL can ever reach an <img src>. An SVG shown in <img> runs no scripts.
 */
export function safeLogo(url: unknown): string {
  return typeof url === 'string' && url.length <= LOGO_MAX && /^data:image\/(png|jpeg|svg\+xml|webp);base64,[A-Za-z0-9+/=]+$/.test(url)
    ? url
    : '';
}

function sanitizeProfile(raw: unknown): Profile {
  const o = (raw ?? {}) as Record<string, unknown>;
  return { title: str(o.title).slice(0, 200), logo: safeLogo(o.logo) };
}

/** The tolerances on offer (metres) and the growth with length. */
export const TOLERANCES = [0.005, 0.01, 0.02, 0.03] as const;
export const PER_METRE = 0.001;

function sanitizeTolerance(raw: unknown): Tolerance {
  const o = (raw ?? {}) as Record<string, unknown>;
  const base = typeof o.base === 'number' && o.base >= 0 && o.base <= 0.1 ? o.base : DEFAULT_TOLERANCE.base;
  const perMetre = typeof o.perMetre === 'number' && o.perMetre >= 0 && o.perMetre <= 0.01 ? o.perMetre : DEFAULT_TOLERANCE.perMetre;
  return { base, perMetre };
}

function sanitizeSketches(raw: unknown): Record<string, Sketch> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, Sketch> = {};
  for (const [id, v] of Object.entries(raw)) {
    if (!isSafeId(id)) continue;
    const s = sanitizeSketch(v);
    if (s) out[id] = s;
  }
  return out;
}

/** Read what was stored (or imported); anything malformed falls back to the default. */
export function readSaved(raw: unknown): Saved {
  if (!raw || typeof raw !== 'object') return structuredClone(EMPTY);
  // largeText and highContrast are the two switches of the first version.
  const o = raw as Partial<Record<keyof Saved | 'largeText' | 'highContrast', unknown>>;
  return {
    projects: sanitizeProjects(o.projects),
    surveys: sanitizeSurveys(o.surveys),
    items: sanitize(o.items),
    surveyId: str(o.surveyId),
    room: str(o.room),
    unit: UNITS.includes(o.unit as Unit) ? (o.unit as Unit) : 'm',
    lang: typeof o.lang === 'string' && o.lang in LANGUAGES ? (o.lang as Lang) : null,
    theme: THEMES.includes(o.theme as Theme) ? (o.theme as Theme) : o.highContrast === true ? 'contrast' : 'auto',
    textSize:
      typeof o.textSize === 'string' && o.textSize in TEXT_SIZES ? (o.textSize as TextSize) : o.largeText === true ? 'large' : 'normal',
    devices: sanitizeDevices(o.devices),
    autoConnect: o.autoConnect === true,
    profile: sanitizeProfile(o.profile),
    sketches: sanitizeSketches(o.sketches),
    surveyView: o.surveyView === 'list' ? 'list' : 'sketch',
    tolerance: sanitizeTolerance(o.tolerance),
    checks: o.checks !== false,
  };
}

/** Remember a connected laser: newest first, one entry per name. */
export function rememberDevice(devices: KnownDevice[], name: string, family: string, now = new Date()): KnownDevice[] {
  const rest = devices.filter((d) => d.name !== name);
  return [{ name, family, lastAt: now.toISOString() }, ...rest];
}

export const BACKUP_FORMAT = 'laserlog';
export const BACKUP_VERSION = 1;

/** Everything as one lossless JSON file: projects, surveys, measurements, devices, profile, settings. */
export function toBackup(s: Saved, app: string, now = new Date()): string {
  return JSON.stringify({ format: BACKUP_FORMAT, version: BACKUP_VERSION, app, exportedAt: now.toISOString(), data: s }, null, 2) + '\n';
}

export class BackupError extends Error {
  constructor(readonly code: 'json' | 'format' | 'version') {
    super(code);
    this.name = 'BackupError';
  }
}

/** Read a laserlog JSON file back; throws BackupError when it is not one. */
export function parseBackup(text: string): Saved {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('json');
  }
  const o = (raw ?? {}) as Record<string, unknown>;
  if (o.format !== BACKUP_FORMAT || !o.data || typeof o.data !== 'object') throw new BackupError('format');
  if (typeof o.version !== 'number' || o.version > BACKUP_VERSION) throw new BackupError('version');
  return readSaved(o.data);
}
