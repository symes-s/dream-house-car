/**
 * Computer couches: follow the racing line, ease off in corners, use items, and rubber-band so a
 * 7-year-old can win on Easy and still be chased on Normal. Pure (decision 0014): a server can
 * call the same `aiDrive` for its bots.
 */
import type { KartInput } from './kart.ts';
import { speedOf } from './kart.ts';
import { curvatureAhead, pointAt, project, type Track } from './track.ts';
import type { Difficulty, RaceState, Racer } from './race.ts';
import { nextRand } from './items.ts';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Speed multiplier for an AI racer. `gap` = how far (m) the AI is AHEAD of the best human
 * (negative = behind). Easy: AIs are slower to begin with and ease off a lot when they lead the
 * player. Normal: roughly equal, with a mild catch-up and a mild brake.
 */
export function rubberBand(difficulty: Difficulty, skill: number, gap: number): number {
  if (difficulty === 'easy') return skill * 0.82 * (1 + clamp(-gap / 240, -0.2, 0.04));
  return skill * 0.985 * (1 + clamp(-gap / 420, -0.05, 0.07));
}

export function bestHuman(state: RaceState): Racer | undefined {
  let best: Racer | undefined;
  for (const r of state.racers) if (r.human && (!best || r.total > best.total)) best = r;
  return best;
}

/** One AI "think": returns the pedals/steering and updates kart.mul. */
export function aiDrive(state: RaceState, track: Track, r: Racer, dt: number, rubber = true): KartInput {
  const human = bestHuman(state);
  const gap = human ? r.total - human.total : 0;
  r.mul = rubber ? rubberBand(state.difficulty, r.skill, gap) : r.skill;

  const pr = project(track, r.x, r.z, r.hint);
  const speed = speedOf(r);
  const look = clamp(9 + speed * 0.55, 10, 26);
  // a lane that drifts a little, so a pack does not drive in a single file
  const lane = clamp(r.lane + Math.sin(state.time * 0.4 + r.skill * 9) * 0.15, -0.8, 0.8);
  const target = pointAt(track, pr.s + look, lane * Math.max(2, pr.w - 3.5));
  const want = Math.atan2(target.x - r.x, target.z - r.z);
  const err = wrapPi(want - r.h);
  let steer = clamp(-err * 2.3, -1, 1);
  if (state.difficulty === 'easy') steer += Math.sin(state.time * 1.7 + r.lane * 20) * 0.06; // wobble: not perfect

  const curve = Math.abs(curvatureAhead(track, pr.s, 24 + speed * 0.5));
  const cornerSpeed = r.stats.topSpeed * r.mul * (1 - clamp(curve * 0.38, 0, 0.5));
  const throttle = speed < cornerSpeed ? 1 : 0.2;
  const brake = speed > cornerSpeed * 1.25 && Math.abs(err) > 0.3 ? 0.6 : 0;

  // items
  let useItem = false;
  r.aiTimer -= dt;
  if (r.item && r.aiTimer <= 0 && r.spin <= 0) {
    const sloppy = state.difficulty === 'easy' ? 0.45 : 0.85; // how often it actually aims
    if (r.item === 'boost') useItem = curve < 0.25;
    else if (r.item === 'bubble') useItem = state.projectiles.some((p) => p.owner !== r.id && Math.hypot(p.x - r.x, p.z - r.z) < 40) || r.aiTimer < -4;
    else {
      const fx = Math.sin(r.h);
      const fz = Math.cos(r.h);
      for (const o of state.racers) {
        if (o === r) continue;
        const dx = o.x - r.x;
        const dz = o.z - r.z;
        const along = dx * fx + dz * fz;
        const side = Math.abs(dx * fz - dz * fx);
        if (r.item === 'splat' && along > 6 && along < 42 && side < 7 && nextRand(state) < sloppy) useItem = true;
        if (r.item === 'slick' && along < -4 && along > -22 && side < 8 && nextRand(state) < sloppy) useItem = true;
      }
      if (r.aiTimer < -7) useItem = true; // never hoard forever
    }
  }
  return { steer, throttle, brake, item: useItem };
}

/**
 * Easy-mode driving help for a human couch: the same racing-line driver the rivals use (it looks
 * ahead by speed and eases off in tight bends), at full speed, without touching the race state.
 * The player's own steering always wins; this only fills in when they are not steering.
 */
export function assistInput(state: RaceState, track: Track, r: Racer): KartInput {
  const probe: Racer = { ...r, item: null, aiTimer: 99 };
  return { ...aiDrive(state, track, probe, 1 / 60, false), item: false };
}
