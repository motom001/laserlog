// Which build of laserlog is running, for finding faults: the commit it was built
// from and when that commit was made. vite.config.ts fills __BUILD__ from Git;
// without Git (a copy of the sources) both are empty.

declare const __BUILD__: { commit: string; time: string };

export interface Build {
  /** Full commit hash, '' when unknown. */
  commit: string;
  /** Commit time as ISO 8601, '' when unknown. */
  time: string;
}

export const build: Build = typeof __BUILD__ === 'undefined' ? { commit: '', time: '' } : __BUILD__;

export const REPO = 'https://github.com/motom001/laserlog';

/** The short hash as shown and searched for on GitHub. */
export function shortCommit(b: Build): string {
  return b.commit.slice(0, 7);
}

/** Link to the commit on GitHub, '' when unknown. */
export function commitUrl(b: Build): string {
  return b.commit ? `${REPO}/commit/${b.commit}` : '';
}

/** Date and time of the build in the person's language and time zone, e.g. "2. Dezember 2026, 19:30". */
export function buildDate(b: Build, locale: string, timeZone?: string): string {
  const date = new Date(b.time);
  if (!b.time || Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short', timeZone }).format(date);
}

/** For the diagnostics report, in English and UTC: "laserlog 0.1.0, commit abc1234 of 2026-12-02 18:30 UTC". */
export function buildForReport(app: string, b: Build): string {
  if (!b.commit) return `${app}, development build`;
  const when = b.time ? ` of ${new Date(b.time).toISOString().slice(0, 16).replace('T', ' ')} UTC` : '';
  return `${app}, commit ${shortCommit(b)}${when}`;
}
