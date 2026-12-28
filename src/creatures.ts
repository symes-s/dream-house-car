/**
 * The rules for eagles, dragons and the hidden desert rides (decision 0025). Pure, so it is tested in plain Node.
 * Everything that moves here is worked out from a clock every player shares, so friends see the same thing.
 */
import { critterAt, type CritterSpec } from './paths.ts';

// ---------------------------------------------------------------- eagles

/** Glides x±range at `y`, and every few seconds swoops `dive` pixels down and back up. */
export type EagleSpec = CritterSpec & { y: number; dive?: number };
/** Seconds: gliding, then a shadow shows where it is coming, then the swoop. */
export const EAGLE = { glide: 2.6, warn: 1.2, swoop: 1.8, speed: 150, dive: 270 } as const;
const EAGLE_CYCLE = EAGLE.glide + EAGLE.warn + EAGLE.swoop;

export type EagleNow = { x: number; y: number; dir: 1 | -1; mood: 'glide' | 'warn' | 'swoop'; /** Where the bottom of the swoop is. */ low: { x: number; y: number } };

export function eagleAt(e: EagleSpec, t: number): EagleNow {
  const spec = { ...e, speed: e.speed ?? EAGLE.speed };
  const p = ((t % EAGLE_CYCLE) + EAGLE_CYCLE) % EAGLE_CYCLE;
  const from = EAGLE.glide + EAGLE.warn;
  const at = critterAt(spec, t), dive = e.dive ?? EAGLE.dive;
  const u = p < from ? 0 : (p - from) / EAGLE.swoop;
  return {
    x: at.x, dir: at.dir, y: e.y + dive * Math.sin(Math.PI * u) ** 2,
    mood: p < EAGLE.glide ? 'glide' : p < from ? 'warn' : 'swoop',
    low: { x: critterAt(spec, t - p + from + EAGLE.swoop / 2).x, y: e.y + dive },
  };
}

// ---------------------------------------------------------------- dragons

export const DRAGON_COLORS = ['green', 'orange', 'purple'] as const;
export type DragonColor = (typeof DRAGON_COLORS)[number];
/** A boss. It guards `gate`: a thorny wall that only opens when the dragon has been won over. */
export type DragonSpec = { name: string; x: number; range: number; gate: number; color?: DragonColor };

/** Seconds of each part of its turn. It can only be bopped while it is out of puff. */
export const DRAGON = { stroll: 3, puff: 1.4, fire: 1.7, tired: 2.8, speed: 90 } as const;
const DRAGON_CYCLE = DRAGON.stroll + DRAGON.puff + DRAGON.fire + DRAGON.tired;
export type DragonMood = 'stroll' | 'puff' | 'fire' | 'tired';

/** `into`: seconds since this mood began. */
export type DragonNow = { x: number; dir: 1 | -1; mood: DragonMood; into: number };

export function dragonAt(d: DragonSpec, t: number): DragonNow {
  const turn = Math.floor(t / DRAGON_CYCLE), p = t - turn * DRAGON_CYCLE;
  // it stands still while it puffs, breathes fire and rests
  const at = critterAt({ x: d.x, range: d.range, speed: DRAGON.speed }, turn * DRAGON.stroll + Math.min(p, DRAGON.stroll));
  const mood = p < DRAGON.stroll ? 'stroll' : p < DRAGON.stroll + DRAGON.puff ? 'puff' : p < DRAGON_CYCLE - DRAGON.tired ? 'fire' : 'tired';
  const began = { stroll: 0, puff: DRAGON.stroll, fire: DRAGON.stroll + DRAGON.puff, tired: DRAGON_CYCLE - DRAGON.tired }[mood];
  return { ...at, mood, into: p - began };
}

export const DRAGON_HEARTS = 3;
/** A dragon's lost hearts are shared like bopped critters, under these numbers (keep critters below them). */
export const DRAGON_THING = 60;

/** How tall the gate is: nobody can flap or drive over it. */
export const DRAGON_GATE_H = 1400;
export const DRAGON_SIZE = { w: 170, h: 130 } as const;
export const FIRE = { from: 85, reach: 330, h: 105 } as const;

export type Box = { x1: number; y1: number; x2: number; y2: number };
export const touches = (a: Box, b: Box) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
/** Where the flames are: low, so you can jump over them, stand on something, or be behind the dragon. */
export function fireBox(x: number, feet: number, dir: 1 | -1): Box {
  const a = x + dir * FIRE.from, b = a + dir * FIRE.reach;
  return { x1: Math.min(a, b), x2: Math.max(a, b), y1: feet - FIRE.h, y2: feet };
}

/** One puff of flame, `k` from its mouth (0) to the far end (1): out from the dragon, up from the ground, how round. It fills `fireBox`. */
export function flameAt(k: number): { out: number; up: number; r: number } {
  const fan = Math.min(1, k / 0.42);
  return { out: 142 + 232 * k, up: 55 + 60 * (1 - fan) ** 2, r: 12 + 46 * fan ** 0.8 };
}
/** Which part of the flames is there. They leap out just before they burn you and never after, so what you see is fair. */
export function flamesOut({ mood, into }: DragonNow): { from: number; to: number } | undefined {
  if (mood === 'fire') return { from: 0, to: 1 };
  if (mood === 'puff' && into > DRAGON.puff - 0.16) return { from: 0, to: 1 - (DRAGON.puff - into) / 0.16 };
  if (mood === 'tired' && into < 0.25) return { from: into / 0.25, to: 1 };
}

// ---------------------------------------------------------------- rides

export const RIDE_KINDS = ['rhino', 'hopper', 'spiker'] as const;
export type RideKind = (typeof RIDE_KINDS)[number];
export const RIDE_NAMES: Record<RideKind, string> = { rhino: 'Rusty Rhino', hopper: 'Dune Hopper', spiker: 'Spiky Wagon' };
export const COVERS = ['rock', 'bush', 'scrap'] as const;
/** A desert car on the ground at x, hiding behind something with only a little bit showing. */
export type RideSpec = { x: number; kind: RideKind; behind: (typeof COVERS)[number] };

type Moves = { speed: number; jump: number; airJumps: number; airJumpPower: number };
/** In a ride you go much faster, so every jump carries you further. Nothing gets worse. */
export const ridden = (m: Moves): Moves => ({ ...m, speed: m.speed * 1.75, jump: m.jump * 1.15 });
