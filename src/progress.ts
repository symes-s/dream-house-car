/**
 * Which level she has reached. Pure: the storage is passed in, so tests use a fake one.
 * Saved in localStorage so a reload picks up where she was.
 */
export const PROGRESS_KEY = 'dhg.level';

export type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Keep a level number inside 0 .. count-1, and tolerate junk. */
export function clampLevel(n: unknown, count: number): number {
  const v = typeof n === 'number' ? n : Number(n);
  if (!Number.isFinite(v) || count <= 0) return 0;
  return Math.min(count - 1, Math.max(0, Math.floor(v)));
}

export function loadLevel(store: Store | undefined, count: number): number {
  try {
    return clampLevel(store?.getItem(PROGRESS_KEY), count);
  } catch {
    return 0; // private mode or no storage: just start at the beginning
  }
}

export function saveLevel(store: Store | undefined, index: number): void {
  try {
    store?.setItem(PROGRESS_KEY, String(index));
  } catch {
    /* progress is a nicety, never a crash */
  }
}

/** Save a level only if it is further than the saved one, so going back to play an old level loses nothing. */
export function saveBest(store: Store | undefined, index: number, count: number): void {
  if (index > loadLevel(store, count)) saveLevel(store, index);
}

const LAYOUT_KEY = 'dhg.levelLayout';
const LAYOUT = '3';
/** Where the car used to be: level 4 at first, then 7 once there were caves. */
const OLD_LAST: Record<string, number> = { '1': 4, '2': 7 };

/**
 * Levels were added before the last one: three caves (decision 0019), then a desert (0025). A save from before says 4
 * or 7 for "at the car"; move it to where the car is now. Runs once per device and layout: after that, 7 is the desert.
 */
export function migrateLevels(store: Store | undefined, count: number): void {
  try {
    if (!store) return;
    const was = store.getItem(LAYOUT_KEY) ?? '1';
    if (was === LAYOUT) return;
    if (Number(store.getItem(PROGRESS_KEY)) >= (OLD_LAST[was] ?? Infinity)) saveLevel(store, count - 1);
    store.setItem(LAYOUT_KEY, LAYOUT);
  } catch {
    /* no storage, nothing to move */
  }
}

const DRAGONS_KEY = 'dhg.dragons';
/** The dragons this player has won over, by name. They stay friends, so you never have to do it twice to get home. */
export function friendlyDragons(store: Store | undefined): string[] {
  try {
    const list: unknown = JSON.parse(store?.getItem(DRAGONS_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((n): n is string => typeof n === 'string') : [];
  } catch {
    return [];
  }
}

export function befriendDragon(store: Store | undefined, name: string): void {
  try {
    store?.setItem(DRAGONS_KEY, JSON.stringify([...new Set([...friendlyDragons(store), name])]));
  } catch {
    /* it will want another go next time */
  }
}

/** The level after this one, or null if this is the last (the car waits there). */
export function nextLevel(index: number, count: number): number | null {
  return index + 1 < count ? index + 1 : null;
}

/** "Level 3: Deep Jungle", short enough to read aloud. */
export function levelTitle(index: number, name: string): string {
  return `Level ${index + 1}: ${name}`;
}
