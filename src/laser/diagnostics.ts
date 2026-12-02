// Diagnostics for the laser connection: what was found, what was sent and received.
//
// Pure and browser-free, so it is unit-testable. The connection layer fills a
// LaserDiagnostics object; apps show it and copy it into bug reports.
// Bluetooth addresses and serial numbers are never read, so they cannot leak.

/** One entry in the connection log. */
export interface LaserEvent {
  /** Time (ms since epoch). */
  at: number;
  /** status: state change · tx: frame written · rx: frame received · info: probe step · error. */
  kind: 'status' | 'tx' | 'rx' | 'info' | 'error';
  text: string;
  /** Raw frame as hex for tx and rx. */
  hex?: string;
}

export interface LaserDiagnostics {
  /** Name the browser reports for the chosen device; null when the browser hides it. */
  deviceName: string | null;
  /** Detected device family. */
  adapterId: string | null;
  adapterName: string | null;
  /** GATT service and characteristic in use. */
  service: string | null;
  characteristic: string | null;
  /** Characteristic properties that are set, e.g. ['notify', 'writeWithoutResponse']. */
  properties: string[];
  /** Newest last, at most MAX_EVENTS. */
  events: LaserEvent[];
}

export const MAX_EVENTS = 60;

export function createDiagnostics(): LaserDiagnostics {
  return {
    deviceName: null,
    adapterId: null,
    adapterName: null,
    service: null,
    characteristic: null,
    properties: [],
    events: [],
  };
}

/** Append an event and drop the oldest beyond MAX_EVENTS. */
export function logEvent(diag: LaserDiagnostics, event: LaserEvent): void {
  diag.events.push(event);
  if (diag.events.length > MAX_EVENTS) diag.events.splice(0, diag.events.length - MAX_EVENTS);
}

/** Bytes as upper-case hex pairs separated by spaces, e.g. "C0 55 02". */
export function toHex(bytes: ArrayBufferView | ArrayLike<number>): string {
  const view =
    'buffer' in bytes && !(bytes instanceof Uint8Array)
      ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
      : (bytes as ArrayLike<number>);
  return Array.from(view as ArrayLike<number>, (b) => (b & 0xff).toString(16).toUpperCase().padStart(2, '0')).join(' ');
}

/** Names of the set flags on a BluetoothCharacteristicProperties-like object. */
export function propertyNames(props: object): string[] {
  const names = [
    'broadcast',
    'read',
    'writeWithoutResponse',
    'write',
    'notify',
    'indicate',
    'authenticatedSignedWrites',
    'reliableWrite',
    'writableAuxiliaries',
  ];
  return names.filter((n) => (props as Record<string, unknown>)[n] === true);
}

/** Environment facts the app adds to a report. */
export interface Environment {
  app: string;
  userAgent: string;
  secureContext: boolean;
  webBluetooth: boolean;
  /** Result of navigator.bluetooth.getAvailability(); null when unknown. */
  bluetoothAvailable: boolean | null;
  status: string;
  language: string;
}

const yesNo = (v: boolean | null) => (v === null ? 'unknown' : v ? 'yes' : 'no');
const time = (ms: number) => new Date(ms).toISOString().slice(11, 23);

/**
 * Plain-text report for bug reports and "contribute a device". English on
 * purpose, so maintainers can read every report.
 */
export function formatReport(env: Environment, diag: LaserDiagnostics | null): string {
  const d = diag ?? createDiagnostics();
  const lines = [
    'laserlog diagnostics',
    '',
    `App:              ${env.app}`,
    `Browser:          ${env.userAgent}`,
    `Language:         ${env.language}`,
    `Secure context:   ${yesNo(env.secureContext)}`,
    `Web Bluetooth:    ${yesNo(env.webBluetooth)}`,
    `Bluetooth on:     ${yesNo(env.bluetoothAvailable)}`,
    `Status:           ${env.status}`,
    `Device name:      ${d.deviceName ?? '(not reported by the browser)'}`,
    `Device family:    ${d.adapterName ? `${d.adapterName} (${d.adapterId})` : '-'}`,
    `Service:          ${d.service ?? '-'}`,
    `Characteristic:   ${d.characteristic ?? '-'}`,
    `Properties:       ${d.properties.length ? d.properties.join(', ') : '-'}`,
    '',
    `Log (oldest first, last ${MAX_EVENTS}):`,
  ];
  if (d.events.length === 0) lines.push('  (empty)');
  for (const e of d.events) {
    lines.push(`  ${time(e.at)} ${e.kind.padEnd(6)} ${e.text}${e.hex ? `  [${e.hex}]` : ''}`);
  }
  return lines.join('\n') + '\n';
}
