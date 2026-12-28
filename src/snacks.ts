/**
 * Snacks from the river boat are power-ups for the racing games (decision 0033). Pure, so both races, the boat and
 * the tests share it. Which snacks there are is this family's choice: `content/snacks.ts`.
 */
import type { Part } from './inside/pieces.ts';

/** start: a zoom off the start line. bubble: one bump does not count. zoom: extra boost in the tank. */
export type Power = 'start' | 'bubble' | 'zoom';
export const POWERS: Record<Power, string> = {
  start: 'a zoom start', bubble: 'a bubble that saves you from one bump', zoom: 'extra zoom',
};

export type Snack = { id: string; name: string; icon: string; power: Power; /** you slurp it, you do not munch it */ drink?: boolean; /** how it looks on the deck */ parts: Part[] };
export type SnackBoat = {
  driver: { name: string; parts: Part[] };
  color: string;
  hull: Part[];
  /** At most three: each is one big button. */
  snacks: Snack[];
};

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const KEY = 'dreamhouse.snacks.v1';
const isPower = (p: unknown): p is Power => typeof p === 'string' && Object.hasOwn(POWERS, p);

/** This player's own storage, if the browser allows it. */
export const pocketStore = (): Store | undefined => { try { return globalThis.localStorage; } catch { return undefined; } };

/** What is waiting for your next race: one of each at most. */
export function pocket(store = pocketStore()): Power[] {
  try {
    const j: unknown = JSON.parse(store?.getItem(KEY) ?? '[]');
    return Array.isArray(j) ? [...new Set(j.filter(isPower))] : [];
  } catch { return []; }
}
const keep = (p: Power[], store?: Store) => { try { store?.setItem(KEY, JSON.stringify(p)); } catch { /* private mode */ } };

/** Eat a snack. False: you had that power already, so you just enjoyed it. */
export function eat(power: Power, store = pocketStore()): boolean {
  const had = pocket(store);
  if (had.includes(power)) return false;
  keep([...had, power], store);
  return true;
}

/** A race is starting: take everything out of the pocket. */
export function spend(store = pocketStore()): Power[] {
  const p = pocket(store);
  if (p.length) keep([], store);
  return p;
}
