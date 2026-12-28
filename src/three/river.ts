/**
 * The Lazy River's shape and how it carries you (pure: no three.js, no DOM, so the tests and the room sheet use it too).
 *
 * The river is one closed loop round an island: a rounded square, `s` metres along it and `u` metres
 * across it (positive = towards the outside). Everything is measured from the middle of the room.
 */
export const RIVER = {
  /** The middle of the loop, and how far the middle of the water is from it. The path runs along the front. */
  z: -1.15, a: 3.05, b: 3.15,
  /** How wide the water is, and how far from the middle of it a tube can go. */
  width: 1.8, steer: 0.48,
  /** 2 would be an oval; bigger is squarer. */
  round: 2.6,
  /** Metres a second. */
  speed: 0.72,
  /** The water's height, the rim's height and thickness, and how high your eyes are above the water in a tube. */
  water: 0.45, rim: 0.6, edge: 0.2, eyes: 0.75,
  /** Where the steps are: on the path, and in the water. */
  steps: { x: 0, z: 3.95 },
} as const;
/** The room it is measured for. A bigger room gets a bigger river. */
const ROOM = 11;
const N = 240;

export type River = ReturnType<typeof makeRiver>;
export type Afloat = { s: number; u: number; /** sideways speed */ v: number };

/** A point on a rounded square. */
const corner = (t: number, a: number, b: number) => {
  const c = Math.cos(t), s = Math.sin(t), p = 2 / RIVER.round;
  return { x: a * Math.sign(c) * Math.abs(c) ** p, z: b * Math.sign(s) * Math.abs(s) ** p };
};

export function makeRiver(roomWidth = ROOM) {
  const k = roomWidth / ROOM, a = RIVER.a * k, b = RIVER.b * k, mid = RIVER.z * k;
  // points the same distance apart, all the way round
  const fine = Array.from({ length: 4001 }, (_, i) => corner((i / 4000) * Math.PI * 2, a, b));
  const far = [0];
  for (let i = 1; i < fine.length; i++) far.push(far[i - 1] + Math.hypot(fine[i].x - fine[i - 1].x, fine[i].z - fine[i - 1].z));
  const length = far[far.length - 1];
  const pts: { x: number; z: number }[] = [];
  for (let i = 0, j = 0; i < N; i++) {
    const want = (i / N) * length;
    while (far[j + 1] < want) j++;
    const f = (want - far[j]) / (far[j + 1] - far[j] || 1);
    pts.push({ x: fine[j].x + (fine[j + 1].x - fine[j].x) * f, z: fine[j].z + (fine[j + 1].z - fine[j].z) * f + mid });
  }
  const wrap = (s: number) => ((s % length) + length) % length;
  const along = (s: number) => {
    const f = (wrap(s) / length) * N, i = Math.floor(f) % N, p = pts[i], q = pts[(i + 1) % N];
    return { x: p.x + (q.x - p.x) * (f - Math.floor(f)), z: p.z + (q.z - p.z) * (f - Math.floor(f)) };
  };
  /** Where `s` along and `u` across is, and which way the water runs there. */
  const at = (s: number, u = 0) => {
    const p = along(s), q = along(s + 0.12), r = along(s - 0.12);
    const l = Math.hypot(q.x - r.x, q.z - r.z), tx = (q.x - r.x) / l, tz = (q.z - r.z) / l;
    return { x: p.x + tz * u, z: p.z - tx * u, tx, tz }; // the outside is on the right of the way it runs
  };
  /** The nearest place on the river, and how far across. */
  const nearest = (x: number, z: number) => {
    let best = 0, d = Infinity;
    pts.forEach((p, i) => { const e = Math.hypot(p.x - x, p.z - z); if (e < d) { d = e; best = i; } });
    const s = (best / N) * length, p = at(s);
    return { s, u: (x - p.x) * p.tz - (z - p.z) * p.tx, far: d };
  };
  /**
   * Carry somebody along for a moment. `wish` is which way they are pushing (as if walking, at most 1 long):
   * across the water it steers, along it they paddle a bit faster or slower. The water always wins.
   */
  const drift = (me: Afloat, dt: number, wish = { x: 0, z: 0 }): Afloat => {
    const w = at(me.s, me.u);
    const push = Math.max(-1, Math.min(1, wish.x * w.tx + wish.z * w.tz)), across = Math.max(-1, Math.min(1, wish.x * w.tz - wish.z * w.tx));
    const v = me.v + (across * 0.8 - me.v) * Math.min(1, dt * 2.5);
    const u = Math.max(-RIVER.steer, Math.min(RIVER.steer, me.u + v * dt));
    return { s: wrap(me.s + RIVER.speed * (1 + 0.7 * push) * dt), u, v: Math.abs(u) >= RIVER.steer ? 0 : v };
  };
  /** The edge of the water `out` metres further out (or in, below zero): for the rim and the island. */
  const edge = (u: number, n = N) => Array.from({ length: n }, (_, i) => at((i / n) * length, u));
  const steps = { x: RIVER.steps.x * k, z: RIVER.steps.z * k };
  const water = nearest(steps.x, mid + b);
  return { length, at, nearest, drift, edge, steps, landing: water.s, mid, k };
}

/**
 * Empty tubes never sit on top of you: one that is too close ahead is pushed on, one behind is held back, and they
 * push each other along too. `me` is where you are along the river (undefined: nobody is in the way).
 */
export function apart(tubes: number[], me: number | undefined, length: number, gap = 1.35): number[] {
  if (me === undefined) return tubes;
  // how far ahead of you each one is, from just behind you round to just in front
  const all = tubes.map((s, i) => ({ i, d: (((s - me + length / 2) % length) + length) % length - length / 2 }));
  let edge = 0;
  for (const t of all.filter((q) => q.d >= 0).sort((a, b) => a.d - b.d)) edge = t.d = Math.max(t.d, edge + gap);
  edge = 0;
  for (const t of all.filter((q) => q.d < 0).sort((a, b) => b.d - a.d)) edge = t.d = Math.min(t.d, edge - gap);
  return all.sort((a, b) => a.i - b.i).map((t) => (((me + t.d) % length) + length) % length);
}

/**
 * The snack boat drives itself round the inside lane, a bit faster than a tube, so it catches you up about once a
 * minute. It never stops: it takes your tube along with it for a while, so nobody can hold it up for the others.
 */
export const BOAT = { speed: 1.06, lane: -0.45, beside: 0.45, reach: 0.9, serve: 8, size: 0.72 } as const;
/** Where it is, by the clock, so friends see it in the same place. */
export const boatAt = (ms: number, length: number) => ((ms / 1000) * BOAT.speed) % length;
/** How far ahead of `a` place `b` is, the short way round (behind: below zero). */
export const ahead = (a: number, b: number, length: number) => ((((b - a + length / 2) % length) + length) % length) - length / 2;

/** `left`: seconds the boat stays with you. `had`: it has just been, so it waits until it has gone before it comes again. */
export type Visit = { left: number; had: boolean };
export function meet(me: Afloat, was: Afloat, visit: Visit, boat: number, dt: number, length: number): { me: Afloat; visit: Visit } {
  const gap = ahead(was.s, boat, length), near = Math.abs(gap);
  let { left, had } = visit;
  if (left <= 0 && !had && near < BOAT.reach) left = BOAT.serve;
  if (left > 0) {
    // side by side: a gentle pull, never a jerk
    const v = Math.max(0.4, Math.min(1.7, BOAT.speed + gap * 1.2)), over = Math.max(-0.4, Math.min(0.4, (BOAT.beside - was.u) * 1.5));
    left -= dt;
    return { me: { s: (((was.s + v * dt) % length) + length) % length, u: was.u + over * dt, v: 0 }, visit: { left, had: left <= 0 } };
  }
  if (near > 3) had = false;
  // passing: make room for it
  if (near < 1.5 && me.u < 0.3) return { me: { ...me, u: Math.max(me.u, Math.min(0.3, was.u + 0.4 * dt)), v: 0 }, visit: { left, had } };
  return { me, visit: { left, had } };
}

/** What you bump into: the pool and everything in it, as slices from back to front. [x, z, w, d] */
export function poolBlocks(river = makeRiver(), slices = 9): number[][] {
  const rim = river.edge(RIVER.width / 2 + RIVER.edge), zs = rim.map((p) => p.z), lo = Math.min(...zs), d = (Math.max(...zs) - lo) / slices;
  return Array.from({ length: slices }, (_, i) => {
    const z0 = lo + i * d, half = Math.max(...rim.filter((p) => p.z >= z0 - 0.05 && p.z <= z0 + d + 0.05).map((p) => Math.abs(p.x)));
    return [0, z0 + d / 2, half * 2, d];
  });
}
