/**
 * The long slide into the Lazy River (pure: no three.js, no DOM). It leaves a tower in the back corner beside the way
 * in, winds round above the river the way the water runs, and drops you in. Measured from the middle of the room.
 */
import { RIVER, makeRiver, type River } from './river.ts';

export const SLIDE = {
  /** The tower's floor, and how high the slide's bottom is where it ends (above the heads of anybody floating by). */
  deck: 5, end: 1.95,
  /** Times round the river. */
  laps: 1.3,
  /** Which side of the middle of the river it hangs over, half its width, and how high its sides are. */
  lane: -0.15, half: 0.5, side: 0.38,
  /** Your eyes above the slide's bottom. */
  eyes: 1.1,
  /** Seconds down, in calm mode, and the last drop. */
  seconds: 6, calm: 8.5, drop: 0.7,
} as const;
/** The tower's footprint, and where you stand to climb it, from the back left corner of the room. */
const TOWER = { w: 1.7, d: 1.6, gap: 0.12, ladder: 0.55 };

type P3 = { x: number; y: number; z: number };
export type Slide = ReturnType<typeof makeSlide>;

export function towerOf(roomWidth: number) {
  const x = -roomWidth / 2 + TOWER.gap + TOWER.w / 2, z = -roomWidth / 2 + TOWER.gap + TOWER.d / 2, ladder = -roomWidth / 2 + TOWER.gap + TOWER.ladder;
  return { x, z, w: TOWER.w, d: TOWER.d, ladder, foot: { x: ladder, z: z + TOWER.d / 2 + 0.6 } };
}
/** The tower as something you bump into: [x, z, w, d]. */
export const towerBlock = (roomWidth = 11): number[] => { const t = towerOf(roomWidth); return [t.x, t.z, t.w, t.d]; };

export function makeSlide(roomWidth = 11, river: River = makeRiver(roomWidth)) {
  const tower = towerOf(roomWidth);
  // straight out of the tower along the back wall, then round with the river
  const top = { x: tower.x + tower.w / 2, z: tower.z }, join = river.nearest(-0.6 * river.k, river.mid - RIVER.b * river.k).s;
  const first = river.at(join, SLIDE.lane), lead = first.x - top.x, long = lead + river.length * SLIDE.laps;
  /** The middle of the slide's bottom, `d` metres along it. */
  const at = (d: number): P3 => {
    const y = SLIDE.deck + 0.05 + (SLIDE.end - SLIDE.deck - 0.05) * Math.min(1, Math.max(0, d / long));
    if (d >= lead) { const p = river.at(join + d - lead, SLIDE.lane); return { x: p.x, y, z: p.z }; }
    const f = d / lead;
    return { x: top.x + d, y, z: top.z + (first.z - top.z) * f * f * (3 - 2 * f) };
  };
  const done = join + long - lead;
  /** Where your eyes go on the way down, the same time apart: a gentle start, then the drop and the splash. `s`: where on the river you land. */
  const way = (wanted: number = SLIDE.seconds, floatEyes = RIVER.water + RIVER.eyes): { path: P3[]; seconds: number; s: number } => {
    const step = 1 / 30, n = Math.round((wanted * Math.max(1, river.k)) / step), slow = 0.3, path: P3[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, far = (t < slow ? (t * t) / (2 * slow) : t - slow / 2) / (1 - slow / 2), p = at(far * long);
      path.push({ x: p.x, y: p.y + SLIDE.eyes, z: p.z });
    }
    const m = Math.round(SLIDE.drop / step), high = SLIDE.end + SLIDE.eyes;
    const fly = (long / (n * step * (1 - slow / 2)) * m * step) / 2; // as fast as you were going, slowing to the river's pace
    for (let i = 1; i <= m; i++) {
      const t = i / m, p = river.at(done + fly * (1 - (1 - t) ** 2), SLIDE.lane * (1 - t));
      path.push({ x: p.x, y: high + (floatEyes - high) * t * t, z: p.z });
    }
    return { path, seconds: (n + m) * step, s: (done + fly) % river.length };
  };
  return { at, long, way, tower, river };
}
