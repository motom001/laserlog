import { describe, expect, it } from 'vitest';
import { buildDate, buildForReport, commitUrl, shortCommit } from '../src/app/build';

const b = { commit: '0123456789abcdef0123456789abcdef01234567', time: '2026-12-02T19:30:00+01:00' };

describe('build', () => {
  it('names the commit short and links it on GitHub', () => {
    expect(shortCommit(b)).toBe('0123456');
    expect(commitUrl(b)).toBe('https://github.com/motom001/laserlog/commit/0123456789abcdef0123456789abcdef01234567');
    expect(commitUrl({ commit: '', time: '' })).toBe('');
  });
  it('says when it was built in the person\'s language and time zone', () => {
    expect(buildDate(b, 'de-DE', 'Europe/Berlin')).toBe('2. Dezember 2026 um 19:30');
    expect(buildDate(b, 'en-GB', 'Europe/Berlin')).toBe('2 December 2026 at 19:30');
    expect(buildDate({ commit: '', time: '' }, 'de-DE')).toBe('');
  });
  it('puts commit and UTC time into the report', () => {
    expect(buildForReport('laserlog 0.1.0', b)).toBe('laserlog 0.1.0, commit 0123456 of 2026-12-02 18:30 UTC');
    expect(buildForReport('laserlog 0.1.0', { commit: '', time: '' })).toBe('laserlog 0.1.0, development build');
  });
});
