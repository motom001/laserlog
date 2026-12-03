/// <reference types="web-bluetooth" />
//
// Web Bluetooth connection service for laser distance meters.
//
// Based on the laser-meter work by Janosch Tepesch in jttdev/open3dFloorplan
// (MIT licence, see NOTICE).
//
// This is the hardware-dependent I/O layer: device selection, GATT connect,
// notification subscription, and reconnect-on-drop. All protocol parsing lives
// in the pure, unit-tested laserMeterAdapters.ts. Browser APIs are SSR-guarded
// via isWebBluetoothAvailable().

import { laserMeterAdapters, type LaserMeterAdapter } from './adapters';
import { logEvent, propertyNames, toHex, type LaserDiagnostics, type LaserEvent } from './diagnostics';

export type LaserMeterStatus =
  | 'unsupported'
  | 'idle'
  | 'requesting'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'error';

/** What went wrong, so apps can say it in their own language. */
export type LaserErrorCode = 'unsupported' | 'no-service' | 'not-connected' | 'cannot-measure' | 'lost';

/** An error of the laser module; message stays English for logs and reports. */
export class LaserError extends Error {
  constructor(
    readonly code: LaserErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'LaserError';
  }
}

export interface LaserReading {
  /** Distance as reported by the device, in metres. */
  meters: number;
  /** Capture time (ms since epoch); lets consumers de-duplicate readings. */
  timestamp: number;
}

export interface LaserMeterConnection {
  /** Tear down the GATT link and stop reconnect attempts. */
  disconnect(): Promise<void>;
  /** Ask the device to take one measurement (the result arrives via onReading). */
  measure(): Promise<void>;
  /** True when the connected device family supports remote measurement. */
  readonly canMeasure: boolean;
  /** Name the browser reports, else the detected family name, else null. */
  readonly deviceName: string | null;
  /** The chosen device, to connect it again without the chooser. */
  readonly device: BluetoothDevice;
}

export interface ConnectOptions {
  onReading: (r: LaserReading) => void;
  onStatus?: (s: LaserMeterStatus) => void;
  onError?: (e: Error) => void;
  /**
   * Filled while connecting and running: device, profile and a log of frames.
   * Pass one from createDiagnostics(); onDiagnostics fires after every change.
   */
  diagnostics?: LaserDiagnostics;
  onDiagnostics?: (d: LaserDiagnostics) => void;
  /**
   * A device the person allowed before (from navigator.bluetooth.getDevices()),
   * to connect without the chooser. Without it the chooser opens.
   */
  device?: BluetoothDevice;
}

/** How many times to retry after an unexpected GATT drop, and the base backoff. */
const MAX_RECONNECT_ATTEMPTS = 4;
const RECONNECT_BASE_DELAY_MS = 600;

/** Feature-detect Web Bluetooth (false on SSR and unsupported browsers, e.g. iOS Safari). */
export function isWebBluetoothAvailable(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.bluetooth;
}

/** Can this browser list lasers allowed before, so a page can connect without the chooser? */
export function canRememberDevices(): boolean {
  return isWebBluetoothAvailable() && typeof navigator.bluetooth.getDevices === 'function';
}

/**
 * Wait until a laser allowed before shows up (switched on, in range) and resolve
 * with it. Prefers `name`; resolves null when the browser lists none. Uses
 * watchAdvertisements() where the browser has it, else returns the device at once
 * and leaves the retry to the GATT connect.
 */
export async function waitForKnownDevice(name: string | null, signal?: AbortSignal): Promise<BluetoothDevice | null> {
  if (!canRememberDevices()) return null;
  const devices = await navigator.bluetooth.getDevices();
  const device = devices.find((d) => name && d.name === name) ?? devices[0];
  if (!device) return null;
  if (typeof device.watchAdvertisements !== 'function') return device;
  const controller = new AbortController();
  signal?.addEventListener('abort', () => controller.abort());
  await device.watchAdvertisements({ signal: controller.signal });
  await new Promise<void>((resolve, reject) => {
    device.addEventListener('advertisementreceived', () => resolve(), { once: true });
    controller.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
  });
  controller.abort();
  return device;
}

/** Build `requestDevice` options covering every registered adapter (filters are OR'd). */
function buildRequestOptions(): RequestDeviceOptions {
  const filters: BluetoothLEScanFilter[] = [];
  const optionalServices = new Set<BluetoothServiceUUID>();
  for (const adapter of laserMeterAdapters) {
    for (const prefix of adapter.namePrefixes) filters.push({ namePrefix: prefix });
    for (const profile of adapter.gattProfiles) {
      filters.push({ services: [profile.service] });
      optionalServices.add(profile.service);
    }
  }
  return { filters, optionalServices: [...optionalServices] };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Prompt the device chooser, connect, and stream readings until disconnect().
 *
 * The returned connection auto-reconnects if the GATT link drops unexpectedly
 * (device sleep, out of range); calling disconnect() stops that.
 */
export async function connectLaserMeter(opts: ConnectOptions): Promise<LaserMeterConnection> {
  const { onReading, onStatus, onError, diagnostics: diag, onDiagnostics } = opts;
  const log = (kind: LaserEvent['kind'], text: string, hex?: string) => {
    if (!diag) return;
    logEvent(diag, { at: Date.now(), kind, text, hex });
    onDiagnostics?.(diag);
  };
  const status = (s: LaserMeterStatus) => {
    log('status', s);
    onStatus?.(s);
  };

  if (!isWebBluetoothAvailable()) {
    status('unsupported');
    throw new LaserError('unsupported', 'Web Bluetooth is not available in this browser.');
  }

  status('requesting');
  const device = opts.device ?? (await navigator.bluetooth.requestDevice(buildRequestOptions()));
  if (diag) diag.deviceName = device.name || null;
  log('info', device.name ? `chosen device "${device.name}"` : 'chosen device (browser reports no name)');

  let adapter: LaserMeterAdapter | null = null;
  let characteristic: BluetoothRemoteGATTCharacteristic | null = null;
  let manualDisconnect = false;

  function onValueChanged(event: Event) {
    const value = (event.target as BluetoothRemoteGATTCharacteristic).value;
    if (!value || !adapter) return;
    const meters = adapter.parseDistanceMeters(value);
    log('rx', meters === null ? 'no distance' : `${meters.toFixed(4)} m`, toHex(value));
    if (meters === null) return;
    onReading({ meters, timestamp: Date.now() });
  }

  /** (Re)establish the GATT link: connect, find a matching adapter, subscribe, enable streaming. */
  async function establish(): Promise<void> {
    const server = await device.gatt!.connect();
    // Probe each adapter's GATT profiles; the first that resolves identifies the device family.
    for (const candidate of laserMeterAdapters) {
      for (const profile of candidate.gattProfiles) {
        try {
          const service = await server.getPrimaryService(profile.service);
          characteristic = await service.getCharacteristic(profile.characteristic);
          adapter = candidate;
          if (diag) {
            diag.adapterId = candidate.id;
            diag.adapterName = candidate.name;
            diag.service = String(profile.service);
            diag.characteristic = String(profile.characteristic);
            diag.properties = propertyNames(characteristic.properties);
          }
          log('info', `found ${candidate.id} profile ${profile.service}`);
          break;
        } catch {
          // profile not present on this device — try the next
          log('info', `no ${candidate.id} profile ${profile.service}`);
        }
      }
      if (adapter) break;
    }
    if (!adapter || !characteristic) {
      log('error', 'no supported laser-meter service');
      throw new LaserError('no-service', 'This device does not expose a supported laser-meter service.');
    }
    await characteristic.startNotifications(); // enables indications too
    characteristic.addEventListener('characteristicvaluechanged', onValueChanged);
    for (const frame of adapter.initFrames()) await write(frame);
  }

  async function write(frame: Uint8Array): Promise<void> {
    if (!characteristic) throw new LaserError('not-connected', 'The laser meter is not connected.');
    // Cast bridges the generic Uint8Array<ArrayBufferLike> to the DOM BufferSource type.
    // The Universal Distance 50C only accepts writes without response.
    const withResponse = characteristic.properties.write;
    log('tx', withResponse ? 'write with response' : 'write without response', toHex(frame));
    if (withResponse) await characteristic.writeValueWithResponse(frame as BufferSource);
    else await characteristic.writeValueWithoutResponse(frame as BufferSource);
  }

  async function handleDrop(): Promise<void> {
    if (manualDisconnect) return;
    log('info', 'link dropped (gattserverdisconnected)');
    characteristic?.removeEventListener('characteristicvaluechanged', onValueChanged);
    characteristic = null;
    status('reconnecting');
    // manualDisconnect is set by disconnect() while this loop waits.
    // oxlint-disable-next-line eslint/no-unmodified-loop-condition
    for (let attempt = 1; attempt <= MAX_RECONNECT_ATTEMPTS && !manualDisconnect; attempt++) {
      try {
        await wait(RECONNECT_BASE_DELAY_MS * attempt);
        if (manualDisconnect) return;
        await establish();
        status('connected');
        return;
      } catch (e) {
        // keep retrying until attempts run out
        log('error', `reconnect attempt ${attempt} failed: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (!manualDisconnect) {
      status('disconnected');
      onError?.(new LaserError('lost', 'Lost the connection to the laser meter and could not reconnect.'));
    }
  }

  /** The listener for a dropped link; reconnecting runs on its own. */
  const onDrop = () => void handleDrop();
  device.addEventListener('gattserverdisconnected', onDrop);

  status('connecting');
  try {
    await establish();
  } catch (e) {
    device.removeEventListener('gattserverdisconnected', onDrop);
    log('error', e instanceof Error ? `${e.name}: ${e.message}` : String(e));
    status('error');
    throw e;
  }
  status('connected');

  return {
    device,
    get deviceName() {
      // Some browsers (e.g. Chrome on Windows for some lasers) report no name: fall back to the family.
      return device.name || adapter?.name || null;
    },
    get canMeasure() {
      return !!adapter?.measureFrame;
    },
    async measure() {
      const frame = adapter?.measureFrame?.();
      if (!frame) throw new LaserError('cannot-measure', 'This laser meter cannot be triggered remotely.');
      await write(frame);
    },
    async disconnect() {
      manualDisconnect = true;
      device.removeEventListener('gattserverdisconnected', onDrop);
      characteristic?.removeEventListener('characteristicvaluechanged', onValueChanged);
      characteristic = null;
      try {
        if (device.gatt?.connected) device.gatt.disconnect();
      } finally {
        status('disconnected');
      }
    },
  };
}
