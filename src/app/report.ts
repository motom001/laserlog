// Links that hand a diagnostics report to the maintainers: a prefilled GitHub
// issue, or an e-mail for people without a GitHub account.

export const REPOSITORY = 'https://github.com/motom001/laserlog';

/**
 * Address for reports by e-mail. Empty means: no e-mail link in the app.
 * Use a project address here, never a private one.
 */
export const REPORT_EMAIL = 'devices@laserlog.de';

/** Issue templates in .github/ISSUE_TEMPLATE. */
export type IssueKind = 'device' | 'problem';
const TEMPLATES: Record<IssueKind, string> = { device: '2-device.yml', problem: '3-problem.yml' };

/** Browsers and GitHub cut very long URLs; stay well below. */
export const MAX_URL_LENGTH = 7500;

/**
 * Shorten a report by dropping the oldest log lines (indented with two spaces)
 * until fit(report) holds. The header with browser and device always stays.
 */
export function shorten(report: string, fit: (r: string) => boolean): string {
  if (fit(report)) return report;
  const lines = report.split('\n');
  const first = lines.findIndex((l) => l.startsWith('  '));
  if (first < 0) return report;
  const note = '  … (older entries left out)';
  while (lines.length > first && lines[first].startsWith('  ')) {
    lines.splice(first, 1);
    const candidate = [...lines.slice(0, first), note, ...lines.slice(first)].join('\n');
    if (fit(candidate)) return candidate;
  }
  return [...lines.slice(0, first), note, ...lines.slice(first)].join('\n');
}

/** New-issue URL with the template's fields filled in (GitHub issue forms read them from the query). */
export function issueUrl(kind: IssueKind, report: string, browser: string): string {
  const build = (r: string) =>
    `${REPOSITORY}/issues/new?${new URLSearchParams({ template: TEMPLATES[kind], browser, diagnostics: r })}`;
  return build(shorten(report, (r) => build(r).length <= MAX_URL_LENGTH));
}

/** mailto: link with the report as body, or null when no address is set. */
export function mailUrl(report: string, email = REPORT_EMAIL): string | null {
  if (!email) return null;
  const build = (r: string) =>
    `mailto:${email}?subject=${encodeURIComponent('laserlog report')}&body=${encodeURIComponent(r)}`;
  return build(shorten(report, (r) => build(r).length <= MAX_URL_LENGTH));
}

/** Short browser description from a user agent, e.g. "Chrome 142 on Windows". */
export function describeBrowser(userAgent: string): string {
  const browser =
    /Edg\/(\d+)/.exec(userAgent)?.[0].replace('Edg/', 'Edge ') ??
    /OPR\/(\d+)/.exec(userAgent)?.[0].replace('OPR/', 'Opera ') ??
    /SamsungBrowser\/(\d+)/.exec(userAgent)?.[0].replace('SamsungBrowser/', 'Samsung Internet ') ??
    /Firefox\/(\d+)/.exec(userAgent)?.[0].replace('Firefox/', 'Firefox ') ??
    /Chrome\/(\d+)/.exec(userAgent)?.[0].replace('Chrome/', 'Chrome ') ??
    (/Safari\//.test(userAgent) ? 'Safari' : 'unknown browser');
  const system = /Android/.test(userAgent)
    ? 'Android'
    : /iPhone|iPad/.test(userAgent)
      ? 'iOS'
      : /CrOS/.test(userAgent)
        ? 'ChromeOS'
        : /Windows/.test(userAgent)
          ? 'Windows'
          : /Mac OS X/.test(userAgent)
            ? 'macOS'
            : /Linux/.test(userAgent)
              ? 'Linux'
              : 'unknown system';
  return `${browser} on ${system}`;
}

/**
 * iPhone, iPad or iPod: there every browser (Chrome, Edge, Firefox too) runs on
 * Safari's engine, which has no Web Bluetooth. iPadOS reports itself as a Mac,
 * so a Mac with a touch screen counts as an iPad.
 */
export function isAppleMobile(userAgent: string, maxTouchPoints = 0): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}
