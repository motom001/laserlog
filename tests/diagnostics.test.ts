import { describe, expect, it } from 'vitest';
import { MAX_EVENTS, createDiagnostics, formatReport, logEvent, propertyNames, toHex, probeServices } from '../src/laser';
import { MAX_URL_LENGTH, describeBrowser, isAppleMobile, issueUrl, mailUrl, shorten } from '../src/app/report';

const env = {
  app: 'laserlog 0.1.0',
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
  secureContext: true,
  webBluetooth: true,
  bluetoothAvailable: null,
  status: 'connected',
  language: 'de',
};

describe('diagnostics', () => {
  it('writes frames as hex', () => {
    expect(toHex(Uint8Array.of(0xc0, 0x55, 0x02, 0x01, 0x00, 0x1a))).toBe('C0 55 02 01 00 1A');
    const view = new DataView(Uint8Array.of(9, 0x0f, 0xa0, 7).buffer, 1, 2);
    expect(toHex(view)).toBe('0F A0');
  });

  it('names the set characteristic properties', () => {
    expect(propertyNames({ write: false, writeWithoutResponse: true, notify: true })).toEqual(['writeWithoutResponse', 'notify']);
  });

  it('keeps only the newest events', () => {
    const d = createDiagnostics();
    for (let i = 0; i < MAX_EVENTS + 5; i++) logEvent(d, { at: i, kind: 'info', text: `e${i}` });
    expect(d.events).toHaveLength(MAX_EVENTS);
    expect(d.events[0].text).toBe('e5');
  });

  it('formats a report a maintainer can read', () => {
    const d = createDiagnostics();
    d.adapterId = 'bosch';
    d.adapterName = 'Bosch PLR / GLM / UD';
    d.service = '0000fde8-0000-1000-8000-00805f9b34fb';
    logEvent(d, { at: Date.UTC(2026, 11, 2, 10, 0, 0, 5), kind: 'rx', text: '1.8871 m', hex: 'C0 55 10' });
    const report = formatReport(env, d);
    expect(report).toContain('Device name:      (not reported by the browser)');
    expect(report).toContain('Device family:    Bosch PLR / GLM / UD (bosch)');
    expect(report).toContain('Bluetooth on:     unknown');
    expect(report).toContain('  10:00:00.005 rx     1.8871 m  [C0 55 10]');
  });

  it('asks the browser for the supported services and the known others', () => {
    const services = probeServices();
    expect(services).toContain('0000fde8-0000-1000-8000-00805f9b34fb');
    expect(services).toContain('3ab10100-f831-4395-b29d-570977d5bf94');
    expect(new Set(services).size).toBe(services.length);
  });
});

describe('report links', () => {
  it('describes the browser briefly', () => {
    expect(describeBrowser(env.userAgent)).toBe('Chrome 142 on Windows');
    expect(describeBrowser('Mozilla/5.0 (Linux; Android 16) Chrome/141.0 Mobile Safari/537.36 EdgA/141 Edg/141.0')).toBe('Edge 141 on Android');
  });

  it('fills the issue template from the report', () => {
    const url = new URL(issueUrl('device', 'laserlog diagnostics\n', 'Chrome 142 on Windows'));
    expect(url.origin + url.pathname).toBe('https://github.com/motom001/laserlog/issues/new');
    expect(url.searchParams.get('template')).toBe('2-device.yml');
    expect(url.searchParams.get('browser')).toBe('Chrome 142 on Windows');
    expect(url.searchParams.get('diagnostics')).toBe('laserlog diagnostics\n');
  });

  it('drops the oldest log lines when the link gets too long', () => {
    const d = createDiagnostics();
    for (let i = 0; i < MAX_EVENTS; i++) logEvent(d, { at: i, kind: 'rx', text: `frame ${i}`, hex: 'C0 55 10 06 00 49 00 21 8E F1 3F 00 00 00 00 00 00 00 00 34 '.repeat(3) });
    const url = issueUrl('problem', formatReport(env, d), 'Chrome');
    expect(url.length).toBeLessThanOrEqual(MAX_URL_LENGTH);
    const body = new URL(url).searchParams.get('diagnostics')!;
    expect(body).toContain('Device family:');
    expect(body).toContain('… (older entries left out)');
    expect(body).toContain(`frame ${MAX_EVENTS - 1}`);
    expect(body).not.toContain('frame 0 ');
  });

  it('leaves a short report alone', () => {
    expect(shorten('a\n  b\n', () => true)).toBe('a\n  b\n');
  });

  it('offers e-mail only with an address', () => {
    expect(mailUrl('x', '')).toBeNull();
    expect(mailUrl('a b', 'reports@example.org')).toBe('mailto:reports@example.org?subject=laserlog%20report&body=a%20b');
  });
});

describe('isAppleMobile', () => {
  it('knows iPhone and iPad, whatever the browser', () => {
    const chromeIphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/158.0 Mobile/15E148 Safari/604.1';
    expect(isAppleMobile(chromeIphone)).toBe(true);
    const ipad = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
    expect(isAppleMobile(ipad, 5)).toBe(true);
    expect(isAppleMobile(ipad, 0)).toBe(false);
    expect(isAppleMobile('Mozilla/5.0 (Linux; Android 15; Pixel 7) Chrome/158.0 Mobile')).toBe(false);
  });
});
