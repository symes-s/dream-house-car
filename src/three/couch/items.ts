/**
 * Power-ups. All kid-friendly: a hit is a brief spin-out, never a crash. Original items:
 *  splat  - a blob of jelly paint fired forward (gently homes on a racer ahead)
 *  slick  - a puddle of oil/jelly dropped behind you
 *  boost  - a burst of speed
 *  bubble - a shield that pops instead of letting you spin
 */
import { SAFE_TIME, SPIN_TIME, type KartBody } from './kart.ts';

export type ItemKind = 'splat' | 'slick' | 'boost' | 'bubble';
export const ITEM_KINDS: ItemKind[] = ['splat', 'slick', 'boost', 'bubble'];

export const ITEM_INFO: Record<ItemKind, { name: string; icon: string; blurb: string }> = {
  splat: { name: 'Jelly splat', icon: '🍓', blurb: 'Fire a jelly blob at a racer!' },
  slick: { name: 'Oil slick', icon: '🛢️', blurb: 'Drop a slippery puddle behind you!' },
  boost: { name: 'Zoom!', icon: '⚡', blurb: 'A big burst of speed!' },
  bubble: { name: 'Bubble', icon: '🫧', blurb: 'A bubble that saves you from one hit!' },
};

/** Seeded random in [0,1): mulberry32, state kept in a plain number so a race state stays JSON. */
export function nextRand(box: { rng: number }): number {
  box.rng = (box.rng + 0x6d2b79f5) | 0;
  let t = box.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * Pick an item for a racer in `place` (1 = leading) out of `count`. Racers at the back get more
 * boosts, racers at the front more bubbles and slicks, so everyone stays in the race.
 */
export function rollItem(box: { rng: number }, place: number, count: number): ItemKind {
  const back = count > 1 ? (place - 1) / (count - 1) : 0;
  const weights: Record<ItemKind, number> = {
    splat: 3,
    slick: 2.5 - back * 1.2,
    boost: 1.5 + back * 3.5,
    bubble: 2.5 - back * 1.5,
  };
  const total = ITEM_KINDS.reduce((a, k) => a + weights[k], 0);
  let r = nextRand(box) * total;
  for (const k of ITEM_KINDS) {
    r -= weights[k];
    if (r <= 0) return k;
  }
  return 'boost';
}

/**
 * A hit on a kart. Returns what happened: 'pop' (a bubble saved you), 'spin', or 'safe' (just
 * been hit, so it passes over you).
 */
export function hitKart(k: KartBody): 'pop' | 'spin' | 'safe' {
  if (k.safe > 0 || k.spin > 0) return 'safe';
  if (k.shield > 0) {
    k.shield = 0;
    k.safe = 0.8;
    return 'pop';
  }
  k.spin = SPIN_TIME;
  k.safe = SAFE_TIME + SPIN_TIME;
  k.boost = 0;
  return 'spin';
}

export type Projectile = { id: number; x: number; z: number; vx: number; vz: number; ttl: number; owner: string };
export type Hazard = { id: number; kind: 'slick'; x: number; z: number; ttl: number; owner: string; armed: number };

export const SPLAT_SPEED = 62;
export const SPLAT_LIFE = 1.8;
export const SPLAT_RADIUS = 2.1;
export const HAZARD_RADIUS = 1.9;
export const HAZARD_LIFE = 22;
