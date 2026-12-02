// A fake Web Bluetooth laser meter (Universal Distance 50C profile) for browser tests.
// window.__laser.emit(bytes) pushes a notification; writes are recorded in window.__laser.writes.
// With { nameless: true } the browser reports no device name, as Chrome on Windows does for some lasers.
// With { noService: true } the chosen device offers no laser service.
// window.__laser.drop() cuts the link for good, as when the laser switches itself off; wake() switches it on again.
// With { remembers: true } the browser lists the laser as allowed before (getDevices) and it advertises soon.
export function installFakeLaser(options: { nameless?: boolean; noService?: boolean; remembers?: boolean } = {}) {
  const listeners = new Set<(e: Event) => void>();
  const writes: number[][] = [];
  const requests: unknown[] = [];
  const characteristic = {
    uuid: '02a6c0d2-0451-4000-b000-fb3210111989',
    properties: { write: false, writeWithoutResponse: true, notify: true },
    value: null as DataView | null,
    addEventListener: (_: string, fn: (e: Event) => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: (e: Event) => void) => listeners.delete(fn),
    startNotifications: async () => characteristic,
    stopNotifications: async () => characteristic,
    writeValueWithoutResponse: async (data: Uint8Array) => {
      writes.push([...new Uint8Array(data)]);
      // Answer a single-measurement request like the real device: 2.3434 m.
      if (data[1] === 0x40) setTimeout(() => emit([0x00, 0x04, 0x14, 0xb7, 0x00, 0x00, 0xc2]), 10);
    },
  };
  function emit(bytes: number[]) {
    characteristic.value = new DataView(Uint8Array.from(bytes).buffer);
    for (const fn of listeners) fn({ target: characteristic } as unknown as Event);
  }
  const deviceListeners = new Set<() => void>();
  const advertListeners = new Set<() => void>();
  let reachable = true;
  const device = {
    name: options.nameless ? undefined : 'UD 50C test',
    addEventListener: (type: string, fn: () => void) => (type === 'advertisementreceived' ? advertListeners : deviceListeners).add(fn),
    removeEventListener: (type: string, fn: () => void) => (type === 'advertisementreceived' ? advertListeners : deviceListeners).delete(fn),
    watchAdvertisements: async () => {
      setTimeout(() => advertListeners.forEach((fn) => fn()), 50);
    },
    gatt: {
      connected: true,
      connect: async () => {
        if (!reachable) throw new DOMException('Bluetooth Device is no longer in range.', 'NetworkError');
        return server;
      },
      disconnect() {},
    },
  };
  const server = {
    getPrimaryService: async (uuid: string) => {
      if (options.noService || uuid !== '0000fde8-0000-1000-8000-00805f9b34fb') throw new Error('not found');
      return { getCharacteristic: async () => characteristic };
    },
    getPrimaryServices: async () => [
      { uuid: '0000fde8-0000-1000-8000-00805f9b34fb', getCharacteristics: async () => [characteristic] },
    ],
  };
  function drop() {
    reachable = false;
    device.gatt.connected = false;
    for (const fn of deviceListeners) fn();
  }
  function wake() {
    reachable = true;
    device.gatt.connected = true;
  }
  const bluetooth = {
    requestDevice: async (o: unknown) => {
      requests.push(o);
      return device;
    },
    getAvailability: async () => true,
    ...(options.remembers ? { getDevices: async () => [device] } : {}),
  };
  Object.defineProperty(navigator, 'bluetooth', { value: bluetooth });
  (window as unknown as { __laser: unknown }).__laser = { emit, writes, requests, drop, wake };
}
