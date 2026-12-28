/**
 * The whole race as plain data + one `stepRace`. No three.js, no DOM, nothing that is not JSON.
 * Local play runs it in the browser; a Colyseus room can run the same step on the server and
 * send inputs/snapshots (decision 0014).
 */
import { newBody, stepKart, speedOf, NO_INPUT, type KartBody, type KartInput, type KartStats } from './kart.ts';
import type { Power } from '../../snacks.ts';
import { hitKart, nextRand, rollItem, HAZARD_LIFE, HAZARD_RADIUS, SPLAT_LIFE, SPLAT_RADIUS, SPLAT_SPEED, type Hazard, type ItemKind, type Projectile } from './items.ts';
import { pointAt, project, type Track } from './track.ts';
import { RESPAWN_SECONDS, respawnPose } from './guidance.ts';

export type Mode = 'race' | 'trial' | 'party';
export type Difficulty = 'easy' | 'normal';

export type Racer = KartBody & {
  id: string;
  name: string;
  human: boolean;
  /** couch design id and colours, for drawing */
  couch: string;
  body: string;
  cushion: string;
  stats: KartStats;
  /** AI only: how good (0.9..1.05), which part of the road it likes (-1..1), and a think timer. */
  skill: number;
  lane: number;
  aiTimer: number;
  item: ItemKind | null;
  /** Distance driven past the start line, minus the grid offset: lap = floor(total / length). */
  total: number;
  lastS: number;
  hint: number;
  lap: number;
  place: number;
  finished: boolean;
  finishTime: number;
  /** hits this racer landed (for party-mode coins) */
  hits: number;
  onRoad: boolean;
  /** Seconds continuously off the road (drives the Easy pop-back). */
  offTime: number;
  /** item button held last step, for edge detection */
  itemHeld: boolean;
  /** Ate something that gives a zoom off the start line. */
  quick?: boolean;
};

export type ItemBox = { id: number; s: number; lat: number; x: number; z: number; cool: number };

export type RaceEvent =
  | { type: 'pickup'; id: string; item: ItemKind }
  | { type: 'use'; id: string; item: ItemKind }
  | { type: 'hit'; id: string; by: string; how: 'spin' | 'pop' }
  | { type: 'lap'; id: string; lap: number }
  | { type: 'finish'; id: string; place: number }
  | { type: 'bump'; id: string }
  | { type: 'respawn'; id: string };

export type RaceState = {
  trackId: string;
  mode: Mode;
  difficulty: Difficulty;
  laps: number;
  phase: 'countdown' | 'racing' | 'done';
  /** Seconds of countdown left, then seconds raced. */
  countdown: number;
  time: number;
  rng: number;
  nextId: number;
  racers: Racer[];
  boxes: ItemBox[];
  hazards: Hazard[];
  projectiles: Projectile[];
  events: RaceEvent[];
  finishOrder: string[];
  /** Seconds after the winner finishes that the race waits before closing. */
  doneTimer: number;
};

export type RacerSetup = {
  id: string;
  name: string;
  human: boolean;
  couch: string;
  body: string;
  cushion: string;
  stats: KartStats;
  skill?: number;
};

export const COUNTDOWN = 3.2;
export const GRID_ROW = 8.5;
export const RACER_RADIUS = 1.35;

export function createRace(
  track: Track,
  cfg: { mode: Mode; difficulty: Difficulty; laps: number; seed: number },
  allSetups: RacerSetup[],
  /** Which grid slot the human starts in (0 = front). */
  humanSlot = 3,
): RaceState {
  // Time Trial is you against the clock: no rivals on the road
  const setups = cfg.mode === 'trial' ? allSetups.filter((s) => s.human) : allSetups;
  const racers: Racer[] = [];
  const humans = setups.filter((s) => s.human);
  const others = setups.filter((s) => !s.human);
  const order: RacerSetup[] = [];
  const pool = [...others];
  for (let slot = 0; slot < setups.length; slot++) {
    if (humans.length && slot === Math.min(humanSlot, setups.length - 1) && humans[0] && !order.includes(humans[0])) order.push(humans[0]);
    else if (pool.length) order.push(pool.shift()!);
    else order.push(humans.find((h) => !order.includes(h))!);
  }
  for (const h of humans) if (!order.includes(h)) order.push(h);
  order.forEach((s, slot) => {
    const row = Math.floor(slot / 2);
    const side = slot % 2 === 0 ? -1 : 1;
    const behind = 4 + row * GRID_ROW + (side > 0 ? 3 : 0);
    const p = pointAt(track, -behind, side * track.samples[0].w * 0.42);
    const body = newBody(p.x, p.z, Math.atan2(p.tx, p.tz));
    racers.push({
      ...body,
      id: s.id, name: s.name, human: s.human, couch: s.couch, body: s.body, cushion: s.cushion, stats: s.stats,
      skill: s.skill ?? 1, lane: ((slot * 37) % 7) / 7 * 1.2 - 0.6, aiTimer: 0, item: null,
      total: -behind, lastS: track.length - behind, hint: 0, lap: 0, place: slot + 1, finished: false, finishTime: 0, hits: 0,
      onRoad: true, offTime: 0, itemHeld: false,
    });
  });
  for (const r of racers) r.hint = project(track, r.x, r.z).index;

  const boxes: ItemBox[] = [];
  if (cfg.mode !== 'trial') {
    const rows = track.def.boxes * (cfg.mode === 'party' ? 2 : 1);
    let id = 1;
    for (let i = 0; i < rows; i++) {
      const s = (track.length * (i + 0.5)) / rows + 20;
      for (const lat of [-0.5, 0, 0.5]) {
        const w = pointAt(track, s).w;
        const p = pointAt(track, s, lat * w * 1.1);
        boxes.push({ id: id++, s, lat, x: p.x, z: p.z, cool: 0 });
      }
    }
  }
  return {
    trackId: track.def.id, mode: cfg.mode, difficulty: cfg.difficulty, laps: cfg.laps,
    phase: 'countdown', countdown: COUNTDOWN, time: 0, rng: cfg.seed | 0, nextId: 1000,
    racers, boxes, hazards: [], projectiles: [], events: [], finishOrder: [], doneTimer: 0,
  };
}

/** Snacks from the river boat, for one racer, before the race starts (decision 0033). A Time Trial has no power-ups. */
export function useSnacks(state: RaceState, id: string, powers: Power[]) {
  const r = state.racers.find((q) => q.id === id);
  if (!r || state.mode === 'trial' || state.phase !== 'countdown') return;
  if (powers.includes('bubble')) r.shield = 600; // until something bumps you
  if (powers.includes('zoom')) r.item = 'boost';
  if (powers.includes('start')) r.quick = true;
}

/** Sort key: finished racers by finish time, then everyone else by distance driven. */
function standing(r: Racer) {
  return r.finished ? 1e9 - r.finishTime : r.total;
}

export function placeOf(state: RaceState, id: string) {
  return state.racers.find((r) => r.id === id)?.place ?? state.racers.length;
}

/** Re-rank everyone: sets `place` (1 = leading). */
export function rank(state: RaceState) {
  const sorted = [...state.racers].sort((a, b) => standing(b) - standing(a));
  sorted.forEach((r, i) => (r.place = i + 1));
}

function fireItem(state: RaceState, r: Racer) {
  const item = r.item;
  if (!item) return;
  r.item = null;
  state.events.push({ type: 'use', id: r.id, item });
  const fx = Math.sin(r.h);
  const fz = Math.cos(r.h);
  if (item === 'boost') r.boost = Math.max(r.boost, r.stats.boostTime);
  else if (item === 'bubble') r.shield = 10;
  else if (item === 'slick') {
    state.hazards.push({ id: state.nextId++, kind: 'slick', x: r.x - fx * 3, z: r.z - fz * 3, ttl: HAZARD_LIFE, owner: r.id, armed: 0.6 });
  } else {
    const v = SPLAT_SPEED + speedOf(r) * 0.3;
    state.projectiles.push({ id: state.nextId++, x: r.x + fx * 2.2, z: r.z + fz * 2.2, vx: fx * v, vz: fz * v, ttl: SPLAT_LIFE, owner: r.id });
  }
}

function stepProjectiles(state: RaceState, dt: number) {
  for (const p of state.projectiles) {
    // gentle homing: bend toward the nearest racer in front within a cone and 45 m
    let best: Racer | null = null;
    let bestD = 45;
    const sp = Math.hypot(p.vx, p.vz) || 1;
    for (const r of state.racers) {
      if (r.id === p.owner) continue;
      const dx = r.x - p.x;
      const dz = r.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < bestD && (dx * p.vx + dz * p.vz) / (d * sp + 1e-6) > 0.8) {
        best = r;
        bestD = d;
      }
    }
    if (best) {
      const dx = best.x - p.x;
      const dz = best.z - p.z;
      const d = Math.hypot(dx, dz) || 1;
      const k = Math.min(1, 3.5 * dt);
      p.vx += ((dx / d) * sp - p.vx) * k;
      p.vz += ((dz / d) * sp - p.vz) * k;
    }
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.ttl -= dt;
    for (const r of state.racers) {
      if (p.ttl <= 0 || r.id === p.owner) continue;
      if (Math.hypot(r.x - p.x, r.z - p.z) < SPLAT_RADIUS) {
        p.ttl = 0;
        const how = hitKart(r);
        if (how !== 'safe') {
          state.events.push({ type: 'hit', id: r.id, by: p.owner, how });
          const o = state.racers.find((q) => q.id === p.owner);
          if (o) o.hits++;
        }
      }
    }
  }
  state.projectiles = state.projectiles.filter((p) => p.ttl > 0);
}

function stepHazards(state: RaceState, dt: number) {
  for (const h of state.hazards) {
    h.ttl -= dt;
    h.armed -= dt;
    if (h.armed > 0) continue;
    for (const r of state.racers) {
      if (h.ttl <= 0) break;
      if (Math.hypot(r.x - h.x, r.z - h.z) < HAZARD_RADIUS) {
        const how = hitKart(r);
        if (how !== 'safe') {
          h.ttl = 0;
          state.events.push({ type: 'hit', id: r.id, by: h.owner, how });
          const o = state.racers.find((q) => q.id === h.owner);
          if (o && o !== r) o.hits++;
        }
      }
    }
  }
  state.hazards = state.hazards.filter((h) => h.ttl > 0);
}

/** Gently put a racer stuck on the grass back on the road. No progress is credited for the jump. */
function popBack(state: RaceState, track: Track, r: Racer) {
  const others = state.racers.filter((o) => o !== r);
  const clear = (x: number, z: number) => others.every((o) => Math.hypot(o.x - x, o.z - z) >= 2.5);
  // nearest road point first, then nudge forward / sideways until nobody is within ~2.5 m
  let pose = respawnPose(track, r.x, r.z, r.hint);
  search: for (const ahead of [0, 3, 6, 9]) {
    for (const lat of [0, -2.5, 2.5, -5, 5]) {
      const c = respawnPose(track, r.x, r.z, r.hint, ahead, lat);
      if (clear(c.x, c.z)) { pose = c; break search; }
    }
  }
  r.x = pose.x; r.z = pose.z; r.h = pose.h;
  r.vx = Math.sin(pose.h) * 8; r.vz = Math.cos(pose.h) * 8;
  r.spin = 0; r.boost = 0; r.safe = Math.max(r.safe, 1.5);
  const pr = project(track, r.x, r.z, r.hint);
  r.hint = pr.index; r.lastS = pr.s; // progress counts from here: `total` is left alone
  r.onRoad = true; r.offTime = 0;
  state.events.push({ type: 'respawn', id: r.id });
}

/** Advance the race by dt seconds. `inputs` is keyed by racer id (a missing one means no pedals). */
export function stepRace(state: RaceState, track: Track, inputs: Record<string, KartInput>, dt: number) {
  state.events = [];
  if (state.phase === 'countdown') {
    state.countdown -= dt;
    if (state.countdown <= 0) {
      state.phase = 'racing';
      for (const r of state.racers) if (r.quick) { r.boost = r.stats.boostTime; state.events.push({ type: 'use', id: r.id, item: 'boost' }); }
    }
  }
  const racing = state.phase !== 'countdown';
  if (racing) state.time += dt;

  for (const r of state.racers) {
    const input = racing && !r.finished ? inputs[r.id] ?? NO_INPUT : r.finished ? { ...NO_INPUT, throttle: 0.4 } : NO_INPUT;
    const pr = project(track, r.x, r.z, r.hint);
    r.hint = pr.index;
    r.onRoad = Math.abs(pr.lateral) <= pr.w + 0.5;
    r.offTime = r.onRoad ? 0 : r.offTime + dt;
    if (racing && state.difficulty === 'easy' && r.human && !r.finished && r.offTime > RESPAWN_SECONDS) popBack(state, track, r);
    stepKart(r, input, r.stats, r.onRoad, dt);

    // keep everyone on the playing field: soft wall beyond the grass margin
    const pr2 = project(track, r.x, r.z, r.hint);
    const limit = pr2.w + 9;
    if (Math.abs(pr2.lateral) > limit) {
      const p = pointAt(track, pr2.s);
      const over = pr2.lateral - Math.sign(pr2.lateral) * limit;
      r.x += p.tz * over;
      r.z -= p.tx * over;
      r.vx *= 0.9;
      r.vz *= 0.9;
    }

    // progress and laps
    let d = pr2.s - r.lastS;
    if (d < -track.length / 2) d += track.length;
    else if (d > track.length / 2) d -= track.length;
    r.lastS = pr2.s;
    r.total += d;
    const lap = Math.max(0, Math.floor(r.total / track.length));
    if (lap > r.lap && !r.finished) {
      r.lap = lap;
      if (lap < state.laps) state.events.push({ type: 'lap', id: r.id, lap: lap + 1 });
    }
    if (!r.finished && racing && r.total >= state.laps * track.length) {
      r.finished = true;
      r.finishTime = state.time;
      state.finishOrder.push(r.id);
      r.item = null;
      state.events.push({ type: 'finish', id: r.id, place: state.finishOrder.length });
    }

    // item use (edge triggered)
    if (racing && !r.finished) {
      if (input.item && !r.itemHeld && r.item && r.spin <= 0) fireItem(state, r);
      r.itemHeld = input.item;
      // pick up boxes
      if (!r.item) {
        for (const b of state.boxes) {
          if (b.cool > 0) continue;
          if (Math.hypot(b.x - r.x, b.z - r.z) < 2.3) {
            b.cool = state.mode === 'party' ? 2.5 : 5;
            rank(state);
            r.item = rollItem(state, r.place, state.racers.length);
            r.aiTimer = 1 + nextRand(state) * 2.5;
            state.events.push({ type: 'pickup', id: r.id, item: r.item });
            break;
          }
        }
      }
    }
  }

  for (const b of state.boxes) b.cool = Math.max(0, b.cool - dt);
  if (racing) {
    stepProjectiles(state, dt);
    stepHazards(state, dt);
  }

  // bumping: push overlapping racers apart and share a little speed
  const rs = state.racers;
  for (let i = 0; i < rs.length; i++) {
    for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i];
      const b = rs[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      const min = RACER_RADIUS * 2;
      if (dist < min && dist > 1e-4) {
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const nz = dz / dist;
        a.x -= nx * push; a.z -= nz * push;
        b.x += nx * push; b.z += nz * push;
        const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (rel < 0) {
          a.vx += nx * rel * 0.5; a.vz += nz * rel * 0.5;
          b.vx -= nx * rel * 0.5; b.vz -= nz * rel * 0.5;
          if (-rel > 6) state.events.push({ type: 'bump', id: a.id });
        }
      }
    }
  }

  rank(state);
  // the race closes when every human is over the line (or 25 s after the first finisher)
  if (state.phase === 'racing' && state.finishOrder.length) {
    state.doneTimer += dt;
    const humansDone = state.racers.filter((r) => r.human).every((r) => r.finished);
    const cutoff = state.mode !== 'trial' && state.doneTimer > 25;
    if (humansDone || cutoff || state.racers.every((r) => r.finished)) state.phase = 'done';
  }
}

/** Final classification: finishers first, then the rest by distance. */
export function results(state: RaceState) {
  rank(state);
  return [...state.racers].sort((a, b) => a.place - b.place).map((r) => ({ id: r.id, name: r.name, human: r.human, place: r.place, finished: r.finished, time: r.finishTime, hits: r.hits }));
}

/** The fixed simulation tick. Client and server both step in whole ticks so the same inputs give the same race. */
export const TICK = 1 / 60;

/**
 * Advance by real elapsed time in whole TICKs. Returns the leftover time for next frame, how many ticks ran,
 * and every event from every tick (handle them only when ticks > 0).
 * `inputsFor` is asked once per tick: AI seats get aiDrive, human seats get their latest pedals.
 */
export function stepFixed(
  state: RaceState,
  track: Track,
  leftover: number,
  elapsed: number,
  inputsFor: (tick: number) => Record<string, KartInput>,
): { leftover: number; ticks: number; events: RaceEvent[] } {
  let acc = leftover + Math.min(elapsed, 0.25);
  let ticks = 0;
  const events: RaceEvent[] = []; // stepRace clears state.events every tick, so gather them from each one
  while (acc >= TICK && state.phase !== 'done') {
    stepRace(state, track, inputsFor(state.time), TICK);
    events.push(...state.events);
    acc -= TICK;
    ticks++;
  }
  return { leftover: acc, ticks, events };
}

/**
 * Online seat swap: a real player takes over an AI racer's seat (same place on the road, same
 * progress), or hands it back. Seats are never added or removed, so there are always >= 4 rivals
 * on the road however many people join.
 */
export function claimSeat(state: RaceState, seatId: string, who: { name: string; couch: string; body: string; cushion: string; stats: KartStats }): boolean {
  const r = state.racers.find((q) => q.id === seatId);
  if (!r || r.human) return false;
  Object.assign(r, { human: true, name: who.name, couch: who.couch, body: who.body, cushion: who.cushion, stats: who.stats, mul: 1, item: r.item });
  return true;
}

export function releaseSeat(state: RaceState, seatId: string, botName: string): boolean {
  const r = state.racers.find((q) => q.id === seatId);
  if (!r || !r.human) return false;
  r.human = false;
  r.name = botName;
  return true;
}
