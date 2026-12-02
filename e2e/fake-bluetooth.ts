// A fake Web Bluetooth laser meter (Universal Distance 50C profile) for browser tests.
// window.__laser.emit(bytes) pushes a notification; writes are recorded in window.__laser.writes.
export function installFakeLaser() {
  const listeners = new Set<(e: Event) => void>();
  const writes: number[][] = [];
  const characteristic = {
    properties: { write: false, writeWithoutResponse: true, notify: true },
    value: null as DataView | null,
    addEventListener: (_: string, fn: (e: Event) => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: (e: Event) => void) => listeners.delete(fn),
    startNotifications: async () => characteristic,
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
    name: 'UD 50C test',
    addEventListener() {},
    removeEventListener() {},
    gatt: {
      connected: true,
      connect: async () => ({
        getPrimaryService: async (uuid: string) => {
          if (uuid !== '0000fde8-0000-1000-8000-00805f9b34fb') throw new Error('not found');
          return { getCharacteristic: async () => characteristic };
        },
      }),
      disconnect() {},
    },
  };
  Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: async () => device } });
  (window as unknown as { __laser: unknown }).__laser = { emit, writes };
}
