/// <reference types="web-bluetooth" />
//
// Narrow down a laser that laserlog does not find or does not understand.
//
// Shows every Bluetooth device in the browser's chooser, lists the services and
// characteristics the browser lets us see, and records what the device sends
// for a while. Only UUIDs, properties and notification frames are logged; no
// values are read, so serial numbers and addresses stay on the device.

import { laserMeterAdapters } from './adapters';
import { LaserError, isWebBluetoothAvailable } from './connection';
import { logEvent, propertyNames, toHex, type LaserDiagnostics, type LaserEvent } from './diagnostics';

const uuid16 = (n: number) => `0000${n.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb`;

/**
 * Services a browser may show us in addition to the supported adapters. Web
 * Bluetooth only reveals services named here, so the list collects what laser
 * meters and common BLE serial modules are known to use.
 */
export const PROBE_SERVICES: string[] = [
  '3ab10100-f831-4395-b29d-570977d5bf94', // Leica DISTO
  uuid16(0xae30), // Huepar
  uuid16(0xae00),
  uuid16(0xffe0), // common BLE serial modules (HM-10 and clones)
  uuid16(0xfff0),
  uuid16(0xffb0),
  uuid16(0xfee7),
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e', // Nordic UART
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // Microchip transparent UART
  uuid16(0x180f), // Battery
  uuid16(0x180a), // Device Information (listed only, never read)
];

/** Every service the probe asks the browser for: supported adapters first. */
export function probeServices(): string[] {
  const all = new Set<string>();
  for (const a of laserMeterAdapters) for (const p of a.gattProfiles) all.add(String(p.service).toLowerCase());
  for (const s of PROBE_SERVICES) all.add(s);
  return [...all];
}

export interface ProbeOptions {
  diagnostics: LaserDiagnostics;
  onDiagnostics?: (d: LaserDiagnostics) => void;
  /** How long to record notifications after subscribing. */
  recordMs?: number;
  /** Ends the recording early. */
  signal?: AbortSignal;
  /** Called once recording starts, with its length in ms. */
  onRecording?: (ms: number) => void;
}

function waitFor(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/** Let the person pick any device, then list and record. Resolves when done. */
export async function probeLaserMeter(opts: ProbeOptions): Promise<void> {
  const { diagnostics: diag, onDiagnostics, recordMs = 30_000, signal, onRecording } = opts;
  const log = (kind: LaserEvent['kind'], text: string, hex?: string) => {
    logEvent(diag, { at: Date.now(), kind, text, hex });
    onDiagnostics?.(diag);
  };
  if (!isWebBluetoothAvailable()) throw new LaserError('unsupported', 'Web Bluetooth is not available in this browser.');

  log('info', 'probe: choose any device');
  const device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: probeServices() });
  diag.deviceName = device.name || null;
  log('info', device.name ? `probe: chosen device "${device.name}"` : 'probe: chosen device (browser reports no name)');

  const subscriptions: [BluetoothRemoteGATTCharacteristic, (e: Event) => void][] = [];
  try {
    const server = await device.gatt!.connect();
    log('info', 'probe: connected');
    let services: BluetoothRemoteGATTService[] = [];
    try {
      services = await server.getPrimaryServices();
    } catch {
      // NotFoundError: none of the services we may ask for
    }
    if (services.length === 0) log('info', 'probe: no known service visible (please name brand and model)');
    for (const service of services) {
      log('info', `service ${service.uuid}`);
      let characteristics: BluetoothRemoteGATTCharacteristic[] = [];
      try {
        characteristics = await service.getCharacteristics();
      } catch {
        // a service without characteristics
      }
      for (const c of characteristics) {
        log('info', `  characteristic ${c.uuid} (${propertyNames(c.properties).join(', ') || 'no properties'})`);
        if (!c.properties.notify && !c.properties.indicate) continue;
        try {
          await c.startNotifications();
          const short = c.uuid.slice(0, 8);
          const handler = () => {
            if (c.value) log('rx', `from ${short}`, toHex(c.value));
          };
          c.addEventListener('characteristicvaluechanged', handler);
          subscriptions.push([c, handler]);
        } catch (e) {
          log('error', `  cannot subscribe: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
    }
    if (subscriptions.length > 0) {
      log('info', `probe: recording ${Math.round(recordMs / 1000)} s, measure on the laser now`);
      onRecording?.(recordMs);
      await waitFor(recordMs, signal);
    }
  } finally {
    for (const [c, handler] of subscriptions) {
      c.removeEventListener('characteristicvaluechanged', handler);
      await c.stopNotifications().catch(() => undefined);
    }
    if (device.gatt?.connected) device.gatt.disconnect();
    log('info', 'probe: finished');
  }
}
