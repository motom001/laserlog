// A fake Web Bluetooth laser meter (Universal Distance 50C profile) for browser tests.
// window.__laser.emit(bytes) pushes a notification; writes are recorded in window.__laser.writes.
// With { nameless: true } the browser reports no device name, as Chrome on Windows does for some lasers.
export function installFakeLaser(options: { nameless?: boolean } = {}) {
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
  const device = {
    name: options.nameless ? undefined : 'UD 50C test',
    addEventListener() {},
    removeEventListener() {},
    gatt: {
      connected: true,
      connect: async () => ({
        getPrimaryService: async (uuid: string) => {
          if (uuid !== '0000fde8-0000-1000-8000-00805f9b34fb') throw new Error('not found');
          return { getCharacteristic: async () => characteristic };
        },
        getPrimaryServices: async () => [
          { uuid: '0000fde8-0000-1000-8000-00805f9b34fb', getCharacteristics: async () => [characteristic] },
        ],
      }),
      disconnect() {},
    },
  };
  const bluetooth = {
    requestDevice: async (o: unknown) => {
      requests.push(o);
      return device;
    },
    getAvailability: async () => true,
  };
  Object.defineProperty(navigator, 'bluetooth', { value: bluetooth });
  (window as unknown as { __laser: unknown }).__laser = { emit, writes, requests };
}
