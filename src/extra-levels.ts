/**
 * Extra adventures: levels made by the Level Forge (server/level-forge.ts), played beyond the car.
 * Pure helpers (parsing, unlock rules, indices) plus one fetch. Decision 0015.
 *
 * A generated level has a stable slot (id "g1" = slot 0); its level index in the shared world is
 * EXTRA_BASE + slot, so multiplayer keys never collide with levels 0-5.
 */
import type { Level } from './level';
import { EXTRA_BASE, MAX_EXTRA } from './net/keys.ts';
import { validateLevel } from './levels/validate.ts';
import type { Store } from './progress';

export type Adventure = { id: string; slot: number; name: string; teaser: string; level: Level };
export type AdventureState = 'done' | 'open' | 'locked';

/** localStorage: how many adventures she has finished, in order. */
export const ADVENTURES_KEY = 'dhg.adventures';

/** Re-check what the server sent: bad levels are skipped, order is by slot, text is trimmed. */
export function parseExtra(json: unknown): Adventure[] {
  const list = (json as { levels?: unknown })?.levels;
  if (!Array.isArray(list)) return [];
  const out: Adventure[] = [];
  const seen = new Set<number>();
  for (const g of list) {
    const slot = Number(g?.slot);
    if (!Number.isInteger(slot) || slot < 0 || slot >= MAX_EXTRA || seen.has(slot)) continue;
    if (!validateLevel(g.level, { generated: true, skipReach: true }).ok) continue; // the server checked reachability; the shape is what could break the game
    seen.add(slot);
    out.push({ id: String(g.id ?? `g${slot + 1}`), slot, name: String(g.name ?? g.level.name).slice(0, 40), teaser: String(g.teaser ?? '').slice(0, 90), level: g.level as Level });
  }
  return out.sort((a, b) => a.slot - b.slot);
}

export const adventureIndex = (slot: number) => EXTRA_BASE + slot;
export const isAdventureIndex = (i: number) => i >= EXTRA_BASE && i < EXTRA_BASE + MAX_EXTRA;

/**
 * Which adventures (by slot) she has finished. Stored as a JSON array of slots, so deleting or
 * skipping a level never shifts the others. An old save was a plain count N: that is read as "the
 * first N slots that exist now" (and rewritten as slots on the next load).
 */
export function parseFinished(raw: unknown, slots: number[]): Set<number> {
  let v: unknown = raw;
  if (typeof raw === 'string') { try { v = JSON.parse(raw); } catch { v = Number.NaN; } }
  if (Array.isArray(v)) return new Set(v.filter((n): n is number => Number.isInteger(n) && n >= 0));
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n) || n <= 0) return new Set();
  return new Set([...slots].sort((a, b) => a - b).slice(0, n));
}

export function loadFinished(store: Store | undefined, slots: number[]): Set<number> {
  try {
    const raw = store?.getItem(ADVENTURES_KEY);
    const set = parseFinished(raw, slots);
    if (raw && !raw.trim().startsWith('[') && set.size) store?.setItem(ADVENTURES_KEY, JSON.stringify([...set]));
    return set;
  } catch { return new Set(); }
}

/** Finishing an adventure adds its slot. Never removes one. */
export function saveFinished(store: Store | undefined, slot: number, slots: number[]): Set<number> {
  const done = loadFinished(store, slots).add(slot);
  try { store?.setItem(ADVENTURES_KEY, JSON.stringify([...done].sort((a, b) => a - b))); } catch { /* a nicety, never a crash */ }
  return done;
}

/**
 * The open adventure is the first one, in slot order, that is not finished (once the car's level has
 * been reached); finished ones can be replayed; everything after the open one is locked.
 */
export function adventureStates(slots: number[], finished: ReadonlySet<number>, reachedCar: boolean): AdventureState[] {
  const firstOpen = slots.findIndex((s) => !finished.has(s));
  return slots.map((s, i) => (finished.has(s) ? 'done' : reachedCar && i === firstOpen ? 'open' : 'locked'));
}

let loaded: Adventure[] = [];
export const extraAdventures = () => loaded;
export const adventureBySlot = (slot: number) => loaded.find((a) => a.slot === slot);

/** Ask the server for the Forge's levels once at startup. No server, no file, or junk: no adventures. */
export async function loadExtraLevels(): Promise<Adventure[]> {
  try {
    const r = await fetch('/api/levels/extra', { cache: 'no-store' });
    loaded = r.ok ? parseExtra(await r.json()) : [];
  } catch { loaded = []; }
  return loaded;
}
