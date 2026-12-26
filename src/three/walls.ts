/**
 * The walls between rooms (and between the lobby and the first room) each have a doorway in the middle.
 * Anywhere else a wall STOPS you: you slide along it, and it never lets you through or moves you sideways.
 * (It used to push you sideways into the doorway, which looked like walking through the wall.)
 */
export const DOOR_HALF = 0.9; // the doorway is this far either side of the middle
export const WALL_GAP = 0.3; // how close you may get to a wall

/** Fix `p` (where you ended up) using `before` (where you were), for walls at these x positions. */
export function keepOutOfWalls(p: { x: number; z: number }, before: { x: number; z: number }, wallXs: number[]): void {
  for (const wx of wallXs) {
    if (Math.abs(p.z) > DOOR_HALF && Math.abs(p.x - wx) < WALL_GAP) p.x = before.x < wx ? wx - WALL_GAP : wx + WALL_GAP;
  }
}

const OPENING = 1.1; // half the width of the hole in the wall

/**
 * Which rooms could you see from here, looking through the doorways in a straight line? The walls hide the
 * rest, so they need not be drawn. `starts` is where each room begins (the lobby is before the first one);
 * `shut` is where there is a closed door.
 */
export function roomsInSight(p: { x: number; z: number }, starts: number[], shut: number[] = []): boolean[] {
  let here = -1;
  while (here + 1 < starts.length && p.x >= starts[here + 1]) here++;
  const seen = starts.map((_, i) => i === here);
  for (const dir of [1, -1]) {
    let lo = -Infinity, hi = Infinity; // the slice you can see, as slopes
    for (let i = here + dir; i >= 0 && i < starts.length; i += dir) {
      const wall = starts[dir > 0 ? i : i + 1];
      if (shut.includes(wall)) break;
      const dx = Math.abs(wall - p.x);
      if (dx > 0.5) { // nearer than that you are standing in the doorway: it hides nothing
        lo = Math.max(lo, (-OPENING - p.z) / dx);
        hi = Math.min(hi, (OPENING - p.z) / dx);
      }
      if (lo >= hi) break;
      seen[i] = true;
    }
  }
  return seen;
}
