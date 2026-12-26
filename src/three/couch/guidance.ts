/**
 * "Where do I go?" help, pure (decision 0014 update): off-road timer, wrong-way test, the HUD arrow
 * angle, and a gentle respawn pose. No DOM, no three.js.
 */
import { pointAt, project, type Track } from './track.ts';
import { wrapPi } from './steering.ts';

export const OFF_ROAD_SECONDS = 0.7;
export const WRONG_WAY_DEG = 100;
export const MIN_MOVING = 3; // m/s: sitting still is not "going the wrong way"
export const RESPAWN_SECONDS = 6;

export type Guide = {
  /** Seconds continuously off the road. */
  off: number;
  /** Seconds continuously going the wrong way (moving). */
  wrong: number;
};

export type Hint = 'none' | 'grass' | 'wrong';

export const newGuide = (): Guide => ({ off: 0, wrong: 0 });

/** Is the heading more than ~100 degrees from the track direction (tx, tz), while moving? */
export function isWrongWay(h: number, tx: number, tz: number, speed: number, limitDeg = WRONG_WAY_DEG): boolean {
  if (speed < MIN_MOVING) return false;
  const diff = Math.abs(wrapPi(h - Math.atan2(tx, tz)));
  return diff > (limitDeg * Math.PI) / 180;
}

/** Advance the off-road timer: counts up on grass, resets the moment you are back on the road. */
export function stepOffRoad(timer: number, onRoad: boolean, dt: number): number {
  return onRoad ? 0 : timer + dt;
}

/** Which hint to show. Grass wins over wrong way (getting back on the road comes first). */
export function hintFor(g: Guide): Hint {
  if (g.off > OFF_ROAD_SECONDS) return 'grass';
  if (g.wrong > 0.35) return 'wrong';
  return 'none';
}

export const HINT_TEXT: Record<Hint, string> = {
  none: '',
  grass: 'Back to the road!',
  wrong: 'Wrong way! Turn around!',
};

/** Advance both timers one step. `kart` needs x, z, h, vx, vz and its road flag. */
export function stepGuide(g: Guide, track: Track, kart: { x: number; z: number; h: number; vx: number; vz: number; hint: number }, onRoad: boolean, dt: number): Guide {
  const pr = project(track, kart.x, kart.z, kart.hint);
  const p = pointAt(track, pr.s);
  const wrong = isWrongWay(kart.h, p.tx, p.tz, Math.hypot(kart.vx, kart.vz));
  return { off: stepOffRoad(g.off, onRoad, dt), wrong: wrong ? g.wrong + dt : 0 };
}

/**
 * Arrow rotation in screen space, radians clockwise from "up the screen". Points at the middle of
 * the road `ahead` metres further along the racing line from the nearest road point, relative to
 * where the camera looks (`camH`). Heading h: forward = (sin h, cos h); a larger h is to the LEFT.
 */
export function arrowAngle(track: Track, x: number, z: number, camH: number, hintIndex?: number, ahead = 14): number {
  const pr = project(track, x, z, hintIndex);
  // off the road, aim at the nearest road point first (plus a little ahead); on it, aim along the road
  const t = pointAt(track, pr.s + (Math.abs(pr.lateral) > pr.w ? Math.min(ahead, 6) : ahead));
  const want = Math.atan2(t.x - x, t.z - z);
  return -wrapPi(want - camH);
}

/** A safe spot on the road for a gentle "pop back": the nearest road point, facing along the track. */
export function respawnPose(track: Track, x: number, z: number, hintIndex?: number, ahead = 0, lateral = 0): { x: number; z: number; h: number; s: number } {
  const pr = project(track, x, z, hintIndex);
  const p = pointAt(track, pr.s + ahead, lateral);
  return { x: p.x, z: p.z, h: Math.atan2(p.tx, p.tz), s: pr.s + ahead };
}
