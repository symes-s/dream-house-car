/**
 * Shared-world keys and "who is where" maths, pure and tested. Shared with the server
 * (server/car-room.ts), so: erasable TypeScript only, `.ts` import extensions.
 */
/**
 * Level indices in the shared world: 0-7 main levels, 8 the Hidden Way, 9 spare, then the Level
 * Forge's generated adventures from EXTRA_BASE up (decision 0015). A generated level's index is
 * EXTRA_BASE + its slot (the number in its id: "g1" is slot 0), so it never changes or collides.
 */
export const EXTRA_BASE = 10;
export const MAX_EXTRA = 20;
export const MAX_LEVELS = EXTRA_BASE + MAX_EXTRA;
export const MAX_THINGS = 64; // sparkles / critters / doors per level

/** "2:7" = level index 2, thing number 7. Used for sparkles, bopped critters and opened doors. */
export function thingKey(level: number, i: number): string {
  return `${level}:${i}`;
}

export function parseThingKey(key: string): { level: number; i: number } | null {
  const m = /^(\d+):(\d+)$/.exec(key);
  return m ? { level: Number(m[1]), i: Number(m[2]) } : null;
}

/** The numbers in a set of keys that belong to one level. */
export function thingsOnLevel(keys: Iterable<string>, level: number): number[] {
  const out: number[] = [];
  for (const k of keys) {
    const p = parseThingKey(k);
    if (p && p.level === level) out.push(p.i);
  }
  return out;
}

export type Whereabouts = { name: string; level: number; mode: string };

/** Friends drawn in 2D right now: same level, walking or driving (not inside the 3D house). */
export function sameLevel<T extends { level: number }>(friends: T[], level: number): T[] {
  return friends.filter((f) => f.level === level);
}

/** "Mia is on Level 3" lines for friends who are on other levels (and not inside the house). */
export function elsewhereNotes(friends: Whereabouts[], level: number, mainLevels = EXTRA_BASE): string[] {
  return friends
    .filter((f) => f.level !== level && f.mode !== 'inside')
    .map((f) => (f.level >= EXTRA_BASE ? `${f.name} is on a new adventure!` : f.level >= mainLevels ? `${f.name} found a hidden way!` : `${f.name} is on Level ${f.level + 1}`));
}
