/**
 * Couch kart physics: one pure step. Plain numbers only, so a Colyseus room can run the very same
 * code later (decision 0014). Heading h: forward = (sin h, cos h). Steering +1 means "to my right",
 * which turns h down (looking along +z, +x is on your left).
 */

export type KartInput = {
  /** -1 left .. +1 right */
  steer: number;
  /** 0..1 */
  throttle: number;
  /** 0..1 */
  brake: number;
  /** Use the held item (edge-triggered by the race step). */
  item: boolean;
};

export const NO_INPUT: KartInput = { steer: 0, throttle: 0, brake: 0, item: false };

/** What a couch + its upgrades can do (all in metres and seconds). */
export type KartStats = {
  topSpeed: number;
  accel: number;
  /** How fast sideways sliding dies away (per second). Higher = grippier. */
  grip: number;
  turn: number;
  boostPower: number;
  boostTime: number;
};

export type KartBody = {
  x: number;
  z: number;
  h: number;
  vx: number;
  vz: number;
  /** Seconds of spin-out left (no control). */
  spin: number;
  /** Seconds of boost left. */
  boost: number;
  /** Seconds of bubble shield left. */
  shield: number;
  /** Seconds of "can't be hit again" left after a spin. */
  safe: number;
  /** Set by the AI's rubber-banding: multiplies top speed and acceleration. */
  mul: number;
};

export const SPIN_TIME = 1.3;
export const SAFE_TIME = 2.2;
export const GRASS_SLOW = 0.5;

export function speedOf(k: KartBody) {
  return Math.hypot(k.vx, k.vz);
}

export function forwardSpeed(k: KartBody) {
  return k.vx * Math.sin(k.h) + k.vz * Math.cos(k.h);
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Advance one kart. `onRoad` false = on the grass (slower, but never stuck). Returns nothing: mutates k.
 */
export function stepKart(k: KartBody, input: KartInput, stats: KartStats, onRoad: boolean, dt: number) {
  const fx = Math.sin(k.h);
  const fz = Math.cos(k.h);
  const sx = Math.cos(k.h);
  const sz = -Math.sin(k.h);
  let vF = k.vx * fx + k.vz * fz;
  let vS = k.vx * sx + k.vz * sz;

  k.spin = Math.max(0, k.spin - dt);
  k.boost = Math.max(0, k.boost - dt);
  k.shield = Math.max(0, k.shield - dt);
  k.safe = Math.max(0, k.safe - dt);

  const top = stats.topSpeed * k.mul * (onRoad ? 1 : GRASS_SLOW);
  const accel = stats.accel * k.mul;
  const cap = top + (k.boost > 0 ? stats.boostPower : 0);

  if (k.spin > 0) {
    vF *= Math.exp(-2.4 * dt);
    vS *= Math.exp(-2.4 * dt);
  } else {
    const throttle = clamp(input.throttle, 0, 1);
    const brake = clamp(input.brake, 0, 1);
    if (k.boost > 0) {
      // a boost shoves you forward whatever the pedals say
      vF = Math.min(cap, vF + accel * 3 * dt);
    } else if (throttle > 0 && vF < top) {
      vF = Math.min(top, vF + accel * throttle * dt);
    } else if (vF > cap) {
      vF = Math.max(cap, vF - 18 * dt);
    }
    if (throttle === 0 && brake === 0) vF *= Math.exp(-0.7 * dt);
    if (brake > 0) vF = vF > 0 ? Math.max(-7, vF - 34 * brake * dt) : Math.max(-7, vF - 14 * brake * dt);
    if (!onRoad) vF -= Math.sign(vF) * Math.min(Math.abs(vF), 6 * dt);
    const speedFactor = clamp(Math.abs(vF) / 7, 0, 1);
    const highSpeed = 1 - 0.3 * clamp(Math.abs(vF) / (stats.topSpeed + 1), 0, 1);
    const dir = vF >= -0.5 ? 1 : -1;
    k.h -= clamp(input.steer, -1, 1) * stats.turn * speedFactor * highSpeed * dir * dt;
  }

  // velocity as it is now (old heading), then look at it from the NEW heading: whatever is
  // sideways to the new heading is a slide, and it dies away at the tyre grip rate
  const vx = fx * vF + sx * vS;
  const vz = fz * vF + sz * vS;
  const nfx = Math.sin(k.h);
  const nfz = Math.cos(k.h);
  const nsx = Math.cos(k.h);
  const nsz = -Math.sin(k.h);
  const nF = vx * nfx + vz * nfz;
  let nS = vx * nsx + vz * nsz;
  nS *= Math.exp(-(onRoad ? stats.grip : stats.grip * 0.7) * dt);
  k.vx = nfx * nF + nsx * nS;
  k.vz = nfz * nF + nsz * nS;
  k.x += k.vx * dt;
  k.z += k.vz * dt;
}

export function newBody(x: number, z: number, h: number): KartBody {
  return { x, z, h, vx: 0, vz: 0, spin: 0, boost: 0, shield: 0, safe: 0, mul: 1 };
}
