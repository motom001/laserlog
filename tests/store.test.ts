import { describe, expect, it } from 'vitest';
import { BackupError, EMPTY, parseBackup, readSaved, rememberDevice, safeLogo, toBackup } from '../src/app/store';
import { newSketch, recognise, type Point } from '../src/sketch';

/** A plain 4 × 3 m room, drawn straight. */
const room = () => {
  const pts: Point[] = [];
  for (const [ax, ay, bx, by] of [[0, 0, 4, 0], [4, 0, 4, 3], [4, 3, 0, 3], [0, 3, 0, 0]])
    for (let t = 0; t < 1; t += 0.05) pts.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t });
  pts.push({ x: 0.1, y: 0.08 });
  return newSketch(recognise(pts)!);
};

const full = () => ({
  ...structuredClone(EMPTY),
  projects: [{ id: 'p1', name: 'Altbau', at: '2026-12-02T10:00:00.000Z' }],
  surveys: [{ id: 's1', projectId: 'p1', name: 'EG', at: '2026-12-02T10:00:00.000Z' }],
  items: [{ id: 'm1', meters: 3.42, room: 'Küche', note: 'Breite', at: '2026-12-02T10:00:00.000Z', source: 'laser' as const, surveyId: 's1' }],
  surveyId: 's1',
  unit: 'cm' as const,
  lang: 'de' as const,
  devices: [{ name: 'UD 50C test', family: 'Bosch PLR / GLM / UD', lastAt: '2026-12-02T10:00:00.000Z' }],
  autoConnect: true,
  profile: { title: 'Meisterbetrieb', logo: 'data:image/png;base64,iVBORw0KGgo=' },
});

describe('backup', () => {
  it('writes everything and reads it back exactly', () => {
    const s = full();
    const text = toBackup(s, 'laserlog 0.1.0', new Date('2026-12-02T12:00:00Z'));
    expect(JSON.parse(text)).toMatchObject({ format: 'laserlog', version: 1, app: 'laserlog 0.1.0' });
    expect(parseBackup(text)).toEqual(s);
  });
  it('says why a file is not a laserlog file', () => {
    const code = (text: string) => {
      try {
        parseBackup(text);
      } catch (e) {
        return (e as BackupError).code;
      }
    };
    expect(code('not json')).toBe('json');
    expect(code('{"format":"other","data":{}}')).toBe('format');
    expect(code('{"format":"laserlog","version":99,"data":{}}')).toBe('version');
  });
  it('lets only small base64 images through as logo', () => {
    expect(safeLogo('data:image/png;base64,iVBORw0KGgo=')).toBe('data:image/png;base64,iVBORw0KGgo=');
    for (const bad of ['https://example.org/a.png', 'data:image/png,<svg>', 'data:image/gif;base64,R0lG', 42, 'data:image/png;base64,' + 'A'.repeat(500_000)])
      expect(safeLogo(bad)).toBe('');
  });
  it('drops a logo that is not a small image', () => {
    expect(readSaved({ profile: { title: 'A', logo: 'javascript:alert(1)' } }).profile).toEqual({ title: 'A', logo: '' });
    expect(readSaved({ profile: { logo: 'data:text/html;base64,AAAA' } }).profile.logo).toBe('');
  });
  it('keeps sketches only under ids that cannot reach the prototype', () => {
    const sketch = JSON.parse(JSON.stringify(room()));
    const raw = JSON.parse(`{"sketches":{"__proto__":${JSON.stringify(sketch)},"constructor":${JSON.stringify(sketch)},"toString":${JSON.stringify(sketch)},"a b":${JSON.stringify(sketch)},"s1":${JSON.stringify(sketch)}}}`);
    const { sketches } = readSaved(raw);
    expect(Object.keys(sketches)).toEqual(['s1']);
    expect(Object.getPrototypeOf(sketches)).toBe(Object.prototype);
    expect(typeof sketches.toString).toBe('function');
  });
  it('reads the first version and anything broken as defaults', () => {
    expect(readSaved(null)).toEqual(EMPTY);
    expect(readSaved({ largeText: true, highContrast: true })).toMatchObject({ textSize: 'large', theme: 'contrast' });
  });
});

describe('known devices', () => {
  it('keeps one entry per name, newest first', () => {
    const now = new Date('2026-12-02T12:00:00Z');
    let d = rememberDevice([], 'A', 'Bosch', now);
    d = rememberDevice(d, 'B', 'Bosch', now);
    d = rememberDevice(d, 'A', 'Bosch', now);
    expect(d.map((x) => x.name)).toEqual(['A', 'B']);
  });
});
