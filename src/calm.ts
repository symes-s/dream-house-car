/**
 * Calm mode: no shaking, no white flashes, smaller bursts. A switch on the Me page, remembered on this device.
 * Until somebody chooses, it follows the device's own "reduce motion" setting. Sound has its own button.
 */
const KEY = 'dhg.calm';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

export function createCalm(store: Store | undefined, asksForLess: () => boolean) {
  let chosen: string | null = null;
  try { chosen = store?.getItem(KEY) ?? null; } catch { /* fine */ }
  return {
    on: () => (chosen === null ? asksForLess() : chosen === '1'),
    set(on: boolean) {
      chosen = on ? '1' : '0';
      try { store?.setItem(KEY, chosen); } catch { /* fine */ }
    },
  };
}

const store = () => { try { return globalThis.localStorage; } catch { return undefined; } };
export const calm = createCalm(typeof window === 'undefined' ? undefined : store(), () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
/** How many of something to throw in the air. */
export const some = (n: number, quiet = calm.on()) => (quiet ? Math.ceil(n / 2) : n);
