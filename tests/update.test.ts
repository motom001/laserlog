import { describe, expect, it } from 'vitest';
import { freshUrl, isNewer, ownFiles, parseBuild } from '../src/app/update';

describe('new version', () => {
  const own = ['assets/index-A.js', 'assets/index-A.css'];

  it('is there when a file of the page is no longer in the build', () => {
    expect(isNewer({ build: 'b', files: ['assets/index-B.js', 'assets/index-A.css'] }, own)).toBe(true);
  });
  it('is not there when all files of the page are still in the build', () => {
    expect(isNewer({ build: 'a', files: ['assets/index-A.js', 'assets/index-A.css', 'assets/other.js'] }, own)).toBe(false);
  });
  it('is not there without a file list or without own files (dev server)', () => {
    expect(isNewer({ build: 'b' }, own)).toBe(false);
    expect(isNewer({ build: 'b', files: ['assets/index-B.js'] }, [])).toBe(false);
  });
  it('takes only the app files below assets/, under any sub-path', () => {
    const base = 'https://example.org/laserlog/';
    expect(
      ownFiles(['./assets/index-A.js', 'https://example.org/laserlog/assets/index-A.css?x=1', './icon.svg', 'https://cdn.example/assets/x.js'], base),
    ).toEqual(['assets/index-A.js', 'assets/index-A.css', 'assets/x.js']);
  });
  it('reads version.json defensively', () => {
    expect(parseBuild({ build: 'a', files: ['assets/a.js', 3] })).toEqual({ build: 'a', files: ['assets/a.js'] });
    expect(parseBuild({ build: 'a' })).toEqual({ build: 'a' });
    expect(parseBuild({ files: [] })).toBeUndefined();
    expect(parseBuild(null)).toBeUndefined();
  });
  it('reloads under a new address and keeps the place in the app', () => {
    expect(freshUrl('https://example.org/?v=old#workbench', 'abc')).toBe('https://example.org/?v=abc#workbench');
  });
});
