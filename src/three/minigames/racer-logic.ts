/**
 * Sprinkle Speedway: the race rules, with no drawing (decision 0017).
 *
 * Everything that decides who wins lives here as plain data and pure-ish functions: the track, the player's
 * speed and boost, crash costs, three rivals with their own personalities, mild rubber-banding both ways, and
 * the saved difficulty / best times. racer.ts only draws it and feeds in the buttons. The tests run whole
 * races headlessly with a scripted player.
 */

import type { Power } from '../../snacks.ts';

export const TRACK = 4400; // metres-ish to the finish line
export const CARZ = 4.5; // where the player's car sits in front of the camera
export const LANES = [-0.62, 0, 0.62];
export const CAR_HALF = 0.15;
export const LOOPS = [
  { at: 1500, len: 270 },
  { at: 3100, len: 270 },
];
export const CRUISE = 50; // x2 = 100 mph on the speedometer
export const BOOST = 78;

export type Kind = 'cone' | 'puddle' | 'donut' | 'pad' | 'star';
export type Thing = { kind: Kind; z: number; x: number; baseX: number; phase: number; gone: boolean };

export function rng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const ease = (t: number) => t * t * (3 - 2 * t);

export function inLoopZone(z: number, pad = 0) {
  return LOOPS.some((l) => z > l.at - 70 - pad && z < l.at + l.len + 40 + pad);
}

/** The same track every time, so she can learn it. */
export function buildTrack(): Thing[] {
  const r = rng(77);
  const things: Thing[] = [];
  const add = (kind: Kind, z: number, lane: number) =>
    things.push({ kind, z, x: LANES[lane], baseX: LANES[lane], phase: r() * 6.28, gone: false });
  const obstacle = (z: number, lane: number) => {
    const p = r();
    add(p < 0.4 ? 'cone' : p < 0.7 ? 'puddle' : 'donut', z, lane);
  };
  // boost pads right before each loop: all three lanes, so you can't miss the whoosh
  for (const l of LOOPS) for (let i = 0; i < 3; i++) add('pad', l.at - 40, i);
  let z = 300;
  let n = 0;
  while (z < TRACK - 220) {
    if (inLoopZone(z)) {
      z += 30;
      continue;
    }
    n++;
    const p = r();
    const early = z < 900;
    if (p < 0.42 || early) obstacle(z, Math.floor(r() * 3));
    else if (p < 0.7) {
      const free = Math.floor(r() * 3);
      for (let i = 0; i < 3; i++) if (i !== free) obstacle(z, i);
    } else if (p < 0.84) {
      add('pad', z, Math.floor(r() * 3));
    } else {
      const lane = Math.floor(r() * 3);
      for (let i = 0; i < 3; i++) add('star', z + i * 12, lane);
    }
    z += (early ? 80 : 48) + r() * 34;
    if (n % 5 === 0) {
      // a breather with a few stars to fill the boost meter
      const lane = Math.floor(r() * 3);
      if (!inLoopZone(z + 40)) for (let i = 0; i < 4; i++) add('star', z + i * 11, lane);
      z += 55;
    }
  }
  return things.sort((a, b) => a.z - b.z);
}

// ---------------------------------------------------------------- difficulty

export type Difficulty = 'easy' | 'normal' | 'hard';
export const DIFFICULTIES: Difficulty[] = ['easy', 'normal', 'hard'];

export type DifficultySpec = {
  label: string;
  blurb: string;
  /** How fast the rivals cruise (the player cruises at CRUISE and gains from boosts and loops). */
  rivalSpeed: number;
  /** Rubber band strength: rivals ahead ease off, rivals behind push, by up to this fraction. */
  band: number;
  /** Multiplies how long a crash holds you up (Easy is gentler, Hard is stricter). */
  penalty: number;
  /** Seconds between a rival's little slip-ups (min, max). */
  oopsEvery: [number, number];
  /** Seconds between a rival's boost bursts (min, max). */
  zoomEvery: [number, number];
};

export const SPECS: Record<Difficulty, DifficultySpec> = {
  easy: { label: 'Easy', blurb: 'Relaxed rivals', rivalSpeed: 47.5, band: 0.12, penalty: 0.7, oopsEvery: [5, 9], zoomEvery: [20, 30] },
  normal: { label: 'Normal', blurb: 'A close race', rivalSpeed: 56.3, band: 0.07, penalty: 1, oopsEvery: [9, 15], zoomEvery: [12, 20] },
  hard: { label: 'Hard', blurb: 'Fast and clever', rivalSpeed: 60.4, band: 0.05, penalty: 1.2, oopsEvery: [14, 22], zoomEvery: [8, 14] },
};

export type RivalProfile = {
  id: string;
  name: string;
  blurb: string;
  color: string;
  dark: string;
  accent: string;
  /** Speed change (fraction) at the start and at the finish: the personality. */
  early: number;
  late: number;
  /** Multiplies the slip-up gap: below 1 slips more often. */
  steady: number;
  /** Where on the road it likes to drive (-1..1 of the half width). */
  lane: number;
};

export const RIVALS: RivalProfile[] = [
  { id: 'minty', name: 'Minty', blurb: 'steady and neat', color: '#3be08a', dark: '#116b55', accent: '#ffd23f', early: 0, late: 0, steady: 1.3, lane: 0 },
  { id: 'blaze', name: 'Blaze', blurb: 'zooms off, then tires', color: '#ff8a3d', dark: '#8a3200', accent: '#fff2a8', early: 0.08, late: -0.08, steady: 0.8, lane: -0.5 },
  { id: 'plum', name: 'Plum', blurb: 'slow start, strong finish', color: '#b27bff', dark: '#4d1c9c', accent: '#7dffd0', early: -0.08, late: 0.08, steady: 1, lane: 0.5 },
];

/** How a rival's speed is worked out: its personality, the rubber band, and slips and zooms. */
export function rivalTargetSpeed(spec: DifficultySpec, p: RivalProfile, progress: number, gapToPlayer: number, oopsing: boolean, zooming: boolean): number {
  const personality = 1 + p.early + (p.late - p.early) * clamp(progress, 0, 1);
  // gapToPlayer > 0: rival is ahead, so it eases off; < 0: it is behind, so it pushes.
  const band = 1 - spec.band * clamp(gapToPlayer / 120, -1, 1);
  let v = spec.rivalSpeed * personality * band;
  if (zooming) v *= 1.22;
  if (oopsing) v *= 0.45;
  return v;
}

/** What a crash costs: a speed cap and a short hold-up. Real time, not just a flicker. */
export function crashPenalty(kind: Kind, spec: DifficultySpec): { cap: number; stall: number; inv: number; soft: boolean } {
  const soft = kind === 'puddle';
  return {
    soft,
    cap: soft ? 16 : 5,
    stall: (soft ? 0.7 : 1.3) * spec.penalty,
    inv: (soft ? 0.6 : 1.2) + (soft ? 0.7 : 1.3) * spec.penalty,
  };
}

// ---------------------------------------------------------------- the race

export type Phase = 'title' | 'count' | 'race' | 'done';
export type Input = { steer: -1 | 0 | 1; boost: boolean };
export type RivalState = { p: RivalProfile; pos: number; v: number; oops: number; oopsNext: number; zoom: number; zoomNext: number; doneAt: number };
export type RaceState = {
  difficulty: Difficulty;
  spec: DifficultySpec;
  things: Thing[];
  phase: Phase;
  t: number;
  countT: number;
  raceT: number;
  pos: number;
  v: number;
  carX: number;
  steerV: number;
  energy: number;
  padT: number;
  inv: number;
  stall: number;
  stallCap: number;
  stars: number;
  crashes: number;
  loopIdx: number;
  loopCheers: number;
  rivals: RivalState[];
  rand: () => number;
  /** Snacks from the river boat (decision 0033). The bubble is taken out when it pops. */
  snacks: Power[];
  /** Set when the player crosses the line. */
  result?: { win: boolean; place: number; time: number };
};

export type RaceEvent =
  | { type: 'go' }
  | { type: 'crash'; thing: Thing; soft: boolean }
  | { type: 'saved'; thing: Thing }
  | { type: 'pad' }
  | { type: 'star' }
  | { type: 'loop' }
  | { type: 'rivalFirst'; rival: RivalProfile }
  | { type: 'finish'; win: boolean; place: number };

export function createRace(difficulty: Difficulty, seed: number, things: Thing[] = buildTrack(), snacks: Power[] = []): RaceState {
  const rand = rng(seed);
  const spec = SPECS[difficulty];
  for (const th of things) {
    th.gone = false;
    th.x = th.baseX;
  }
  const rivals: RivalState[] = RIVALS.map((p, i) => ({
    p,
    pos: 6 + i * 4,
    v: 0,
    oops: 0,
    oopsNext: (4 + rand() * 6) * p.steady,
    zoom: 0,
    zoomNext: 6 + rand() * 8,
    doneAt: -1,
  }));
  return {
    difficulty, spec, things, phase: 'count', t: 0, countT: 3.4, raceT: 0,
    pos: 0, v: 0, carX: 0, steerV: 0, energy: snacks.includes('zoom') ? 1 : 0.6, padT: 0, inv: 0, stall: 0, stallCap: 0,
    stars: 0, crashes: 0, loopIdx: -1, loopCheers: -1, rivals, rand, snacks: [...snacks],
  };
}

/** Advance the race by dt seconds. Returns what happened (for sounds and sparkles). */
export function stepRace(s: RaceState, input: Input, dt: number): RaceEvent[] {
  const ev: RaceEvent[] = [];
  s.t += dt;
  if (s.inv > 0) s.inv -= dt;

  if (s.phase === 'title') {
    s.v = 22;
    s.pos += s.v * dt;
    if (s.pos > TRACK - 600) s.pos = 0;
    for (const th of s.things) if (th.kind === 'donut') th.x = th.baseX + Math.sin(s.t * 1.6 + th.phase) * 0.3;
    return ev;
  }
  if (s.phase === 'count') {
    s.countT -= dt;
    if (s.countT <= 0) {
      s.phase = 'race';
      if (s.snacks.includes('start')) { s.padT = 2; s.v = 60; } // whoosh, straight off the line
      ev.push({ type: 'go' });
    }
  }

  const racing = s.phase === 'race';
  // steering: smooth, forgiving
  const target = racing || s.phase === 'done' ? input.steer * 1.9 : 0;
  s.steerV += (target - s.steerV) * Math.min(1, dt * 12);
  s.carX = clamp(s.carX + s.steerV * dt, -0.88, 0.88);

  // speed
  let inLoop = false;
  s.loopIdx = -1;
  LOOPS.forEach((l, i) => {
    if (s.pos >= l.at && s.pos <= l.at + l.len) {
      inLoop = true;
      s.loopIdx = i;
    }
  });
  let targetV = racing ? CRUISE : s.phase === 'done' ? 18 : 0;
  const boosting = racing && input.boost && s.energy > 0.02;
  if (boosting) {
    s.energy = Math.max(0, s.energy - 0.42 * dt);
    targetV = BOOST;
  } else if (racing) {
    s.energy = Math.min(1, s.energy + (s.snacks.includes('zoom') ? 0.12 : 0.06) * dt);
  }
  if (s.padT > 0) {
    s.padT -= dt;
    targetV = Math.max(targetV, 84);
  }
  if (inLoop) targetV = Math.max(targetV, 72);
  // a crash holds you up: while stalled you can't go faster than the cap
  if (s.stall > 0 && racing) {
    s.stall -= dt;
    targetV = Math.min(targetV, s.stallCap);
  }
  const acc = s.v < targetV ? (racing && s.v < 30 ? 36 : 28) : 40;
  s.v += clamp(targetV - s.v, -acc * dt, acc * dt);
  s.pos += s.v * dt;
  if (racing) s.raceT += dt;

  if (inLoop && s.loopCheers !== s.loopIdx) {
    s.loopCheers = s.loopIdx;
    s.inv = Math.max(s.inv, 2);
    s.stall = 0;
    ev.push({ type: 'loop' });
  }

  // things on the road
  for (const th of s.things) {
    if (th.kind === 'donut') th.x = clamp(th.baseX + Math.sin(s.t * 1.6 + th.phase) * 0.34, -0.85, 0.85);
    if (th.gone || !racing) continue;
    const zr = th.z - s.pos;
    if (Math.abs(zr - CARZ) > 2.6) continue;
    const hw = th.kind === 'puddle' ? 0.3 : th.kind === 'donut' ? 0.2 : th.kind === 'cone' ? 0.14 : 0.2;
    if (Math.abs(th.x - s.carX) > hw + CAR_HALF) continue;
    if (th.kind === 'pad') {
      if (s.padT < 1) {
        s.padT = 1.8;
        s.energy = Math.min(1, s.energy + 0.18);
        ev.push({ type: 'pad' });
      }
    } else if (th.kind === 'star') {
      th.gone = true;
      s.stars++;
      s.energy = Math.min(1, s.energy + 0.2);
      ev.push({ type: 'star' });
    } else if (s.inv <= 0 && s.snacks.includes('bubble')) {
      s.snacks = s.snacks.filter((p) => p !== 'bubble');
      s.inv = 1.5;
      th.gone = th.kind === 'cone';
      ev.push({ type: 'saved', thing: th });
    } else if (s.inv <= 0) {
      const c = crashPenalty(th.kind, s.spec);
      th.gone = th.kind === 'cone';
      s.v = Math.min(s.v, c.cap);
      s.stall = c.stall;
      s.stallCap = c.cap + 4;
      s.inv = c.inv;
      s.padT = 0;
      s.crashes++;
      ev.push({ type: 'crash', thing: th, soft: c.soft });
    }
  }

  // the rivals
  if (racing || s.phase === 'done') {
    for (const r of s.rivals) {
      r.oopsNext -= dt;
      if (r.oopsNext <= 0) {
        r.oops = 0.9;
        r.oopsNext = (s.spec.oopsEvery[0] + s.rand() * (s.spec.oopsEvery[1] - s.spec.oopsEvery[0])) * r.p.steady;
      }
      r.zoomNext -= dt;
      if (r.zoomNext <= 0) {
        r.zoom = 1.3;
        r.zoomNext = s.spec.zoomEvery[0] + s.rand() * (s.spec.zoomEvery[1] - s.spec.zoomEvery[0]);
      }
      const oopsing = r.oops > 0;
      const zooming = r.zoom > 0;
      if (oopsing) r.oops -= dt;
      if (zooming) r.zoom -= dt;
      const sp = rivalTargetSpeed(s.spec, r.p, r.pos / TRACK, r.pos - s.pos, oopsing, zooming);
      if (racing && s.countT <= 0) r.v += clamp(sp - r.v, -40 * dt, 24 * dt);
      r.pos += r.v * dt;
      if (r.pos >= TRACK && r.doneAt < 0) {
        r.doneAt = s.t - (r.v > 0 ? (r.pos - TRACK) / r.v : 0); // sub-frame crossing time
        if (s.phase === 'race' && !s.rivals.some((o) => o !== r && o.doneAt >= 0)) ev.push({ type: 'rivalFirst', rival: r.p });
      }
    }
  }

  // finish
  if (racing && s.pos >= TRACK) {
    s.phase = 'done';
    const crossed = s.t - (s.v > 0 ? (s.pos - TRACK) / s.v : 0);
    const place = 1 + s.rivals.filter((r) => r.doneAt >= 0 && r.doneAt < crossed).length;
    s.result = { win: place === 1, place, time: s.raceT };
    ev.push({ type: 'finish', win: place === 1, place });
  }
  return ev;
}

// ---------------------------------------------------------------- saved choices

export type RacerSave = {
  difficulty: Difficulty;
  best: Partial<Record<Difficulty, number>>;
  /** Wins in a row on Normal. */
  normalStreak: number;
};

export const SAVE_KEY = 'dreamhouse.racer.v1';
export const freshSave = (): RacerSave => ({ difficulty: 'normal', best: {}, normalStreak: 0 });
type StoreLike = { getItem(k: string): string | null; setItem(k: string, v: string): void };

export function loadSave(store: StoreLike | undefined): RacerSave {
  const out = freshSave();
  try {
    const raw = store?.getItem(SAVE_KEY);
    if (!raw) return out;
    const j = JSON.parse(raw) as Partial<RacerSave>;
    if (j.difficulty && DIFFICULTIES.includes(j.difficulty)) out.difficulty = j.difficulty;
    for (const d of DIFFICULTIES) {
      const b = j.best?.[d];
      if (typeof b === 'number' && b > 0 && isFinite(b)) out.best[d] = b;
    }
    if (typeof j.normalStreak === 'number' && j.normalStreak >= 0) out.normalStreak = Math.floor(j.normalStreak);
  } catch {
    // a broken save just means a fresh start
  }
  return out;
}

export function writeSave(store: StoreLike | undefined, save: RacerSave) {
  try {
    store?.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // private mode: carry on without saving
  }
}

/** Record a finished race. Returns the new save plus what to tell her. */
export function recordResult(save: RacerSave, difficulty: Difficulty, win: boolean, time: number): { save: RacerSave; newBest: boolean; offerHard: boolean } {
  const next: RacerSave = { ...save, best: { ...save.best } };
  let newBest = false;
  if (win) {
    const old = next.best[difficulty];
    if (old === undefined || time < old) {
      next.best[difficulty] = time;
      newBest = old !== undefined;
    }
  }
  let offerHard = false;
  if (difficulty === 'normal') {
    next.normalStreak = win ? next.normalStreak + 1 : 0;
    if (next.normalStreak >= 2) {
      offerHard = true;
      next.normalStreak = 0; // ask once, then start counting again
    }
  }
  return { save: next, newBest, offerHard };
}
