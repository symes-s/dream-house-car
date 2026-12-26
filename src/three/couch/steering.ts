/**
 * Analogue steering, pure (decision 0014 update). Turns a wheel angle or held keys into a steer
 * value in -1..1 (+1 = right, same as kart.ts). Plain numbers only, so it can run anywhere.
 */
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Wheel turn (radians) that means full lock: a quarter turn, easy for a small thumb. */
export const WHEEL_MAX = Math.PI / 2;
/** Fraction of the wheel throw that does nothing, so a resting thumb never drifts the couch. */
export const DEAD_ZONE = 0.06;
/** Response curve exponent: >1 is gentle near the middle, full strength at the ends. */
export const CURVE = 1.5;

/** raw -1..1 (wheel position) -> steer -1..1: dead zone, rescaled so it starts from 0, then a gentle curve. */
export function shapeSteer(raw: number): number {
  const r = clamp(raw, -1, 1);
  const a = Math.abs(r);
  if (a <= DEAD_ZONE) return 0;
  const n = (a - DEAD_ZONE) / (1 - DEAD_ZONE);
  return Math.sign(r) * Math.pow(n, CURVE);
}

/** Wheel angle (radians, + = clockwise on screen = steer right) -> steer. */
export function wheelToSteer(angle: number): number {
  return shapeSteer(angle / WHEEL_MAX);
}

/** Shortest signed difference between two angles. */
export const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Thumb tracking for the wheel: `prev` is the thumb's last angle round the centre (null until it is outside the dead radius). */
export type WheelDrag = { angle: number; prev: number | null };

/**
 * One thumb move. The wheel turns by the unwrapped change in the thumb's angle round the wheel's centre,
 * clamped at full lock either way, so circling the wheel can never flip from full right to full left.
 * The first position outside `minRadius` only sets the reference (no jump); a thumb near the centre is
 * ignored because its angle is noise.
 */
export function wheelDrag(d: WheelDrag, dx: number, dy: number, minRadius = 22): WheelDrag {
  if (Math.hypot(dx, dy) < minRadius) return d;
  const cur = Math.atan2(dy, dx);
  if (d.prev === null) return { angle: d.angle, prev: cur };
  return { angle: clamp(d.angle + wrapPi(cur - d.prev), -WHEEL_MAX, WHEEL_MAX), prev: cur };
}

/** Spring the wheel back to centre after release (critically-damped-ish exponential). */
export function springBack(angle: number, dt: number, rate = 14): number {
  const a = angle * Math.exp(-rate * dt);
  return Math.abs(a) < 0.002 ? 0 : a;
}

/** Keyboard ramp: move `current` toward `dir` (-1, 0, +1). Pressing ramps in ~0.25 s, releasing returns in ~0.15 s. */
export function rampSteer(current: number, dir: number, dt: number): number {
  const rate = dir === 0 ? 7 : Math.sign(dir) !== Math.sign(current) && current !== 0 ? 10 : 4.5;
  const target = clamp(dir, -1, 1);
  const d = target - current;
  const step = rate * dt;
  return Math.abs(d) <= step ? target : current + Math.sign(d) * step;
}

/**
 * Easy-mode help: the assistant only steers when the player is (nearly) not steering, and it fades out
 * as the wheel turns (gone by 35%). It never steers against the player: if the signs disagree the
 * player's own steer wins outright.
 */
export function blendAssist(player: number, assist: number): number {
  const a = Math.abs(player);
  if (a < 0.05) return clamp(assist, -1, 1);
  if (Math.sign(assist) !== Math.sign(player)) return clamp(player, -1, 1);
  return clamp(player + assist * (1 - clamp(a / 0.35, 0, 1)), -1, 1);
}
