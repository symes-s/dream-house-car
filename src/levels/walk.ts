/**
 * A test player. It tries every run, jump, flap, climb and bounce with the real numbers from
 * src/physics.ts, and reports what it can touch and where it would be stuck for good. The hop check in
 * validate.ts knows flat ground; this knows ceilings, shafts and drops, so caves need it. Pure.
 *
 * Kinder to the level than life in one way only: a moving platform is everywhere along its path at once.
 * It rounds places as it goes, so it is good at finding places with no way OUT, but it can float up a jump nobody
 * can do. Whether a person can make it is easy.ts's job.
 * Critters are ignored (they never block the way). Gliding is ignored (it is her safety margin).
 */
import type { Level } from '../level.ts';
import { CELL, PHYSICS, SPRING_BOOST, VINE, WORLD_H } from '../physics.ts';

/** `group`: every place one moving platform can be, so you can ride from one to the next. */
export type Box = { x1: number; y1: number; x2: number; y2: number; group?: number };
export type Walk = {
  exit: boolean;
  /** Indexes of gems, flags and sparkles nobody can reach. */
  missing: { gems: number[]; flags: number[]; sparkles: number[] };
  /** Standing places you can get into but never finish from. */
  traps: { x: number; y: number }[];
  states: number;
};

export const HALF = 18, TALL = 90; // her body box
const DT = 0.05, SUB = 4;
const SKY = -2000;
export const MAX_FALL = 1100;

export const box = (x: number, y: number, w: number, h: number): Box => ({ x1: x, y1: y, x2: x + w, y2: y + h });
export const hits = (b: Box, x: number, feet: number) => x + HALF > b.x1 && x - HALF < b.x2 && feet > b.y1 && feet - TALL < b.y2;

export function world(l: Level, open: Set<number>) {
  const W = l.width ?? 4000, floor = WORLD_H + (l.depth ?? 0);
  const solid: Box[] = [], oneWay: Box[] = [], lava: Box[] = [];
  const gaps = new Set(l.groundGaps ?? []), dry = new Set(l.noLava ?? []);
  if (!l.noGround) for (let i = 0; i * CELL < W; i++) if (!gaps.has(i)) solid.push(box(i * CELL, WORLD_H - 80, CELL, 80));
  if (!l.noGround) for (const i of l.lava ?? [...gaps]) if (!dry.has(i)) lava.push(box(i * CELL + 5, WORLD_H - 40, 190, 40));
  for (const r of l.rocks ?? []) solid.push(box(r.x, r.y, r.w, r.h));
  for (const r of l.lavaPools ?? []) lava.push(box(r.x + 5, r.y + 25, r.w - 10, r.h - 25));
  for (const w of l.walls ?? []) solid.push(box(w.x - (w.w ?? 40) / 2, w.y - (w.h ?? 160) / 2, w.w ?? 40, w.h ?? 160));
  for (const c of l.clouds ?? []) (l.oneWay ? oneWay : solid).push(box(c.x - 80, c.y - 15, 160, 20));
  for (const g of l.ledges ?? []) oneWay.push(box(g.x, g.y, g.w, 20));
  for (const b of l.bridges ?? []) solid.push(box(b.x, b.y - 26, b.w, 16));
  for (const [group, m] of (l.movers ?? []).entries()) {
    const w = m.w ?? 170, n = Math.max(1, Math.ceil(Math.hypot(m.dx ?? 0, m.dy ?? 0) / 60));
    for (let i = 0; i <= n; i++) oneWay.push({ ...box(m.x + ((m.dx ?? 0) * i) / n - w / 2, m.y + ((m.dy ?? 0) * i) / n - 13, w, 18), group });
  }
  (l.doors ?? []).forEach((d, i) => { if (!open.has(i)) { const h = d.h ?? 520, base = d.y ?? WORLD_H - 68; solid.push(box(d.x - 35, base - h, 70, h)); } });
  if (!l.depth) solid.push(box(0, WORLD_H, W, 200)); // the bottom of a shallow world holds you; a deep one sends you back to the flag
  // things by column, so a step only looks at what is near
  const cols = (list: Box[]) => {
    const c: Box[][] = Array.from({ length: Math.ceil(W / CELL) + 1 }, () => []);
    for (const b of list) for (let i = Math.max(0, Math.floor((b.x1 - 40) / CELL)); i <= Math.min(c.length - 1, Math.floor((b.x2 + 40) / CELL)); i++) c[i].push(b);
    return c;
  };
  return {
    W, floor, solid: cols(solid), oneWay: cols(oneWay), lava: cols(lava),
    vines: cols((l.vines ?? []).map((v) => box(v.x - 30, v.top, 60, v.bottom - v.top))),
    springs: cols((l.springs ?? []).map((s) => box(s.x - 40, (s.y ?? WORLD_H - 80) - 30, 80, 60))),
  };
}

class Ints {
  a = new Int32Array(1 << 16);
  n = 0;
  push(v: number) { if (this.n === this.a.length) { const b = new Int32Array(this.n * 2); b.set(this.a); this.a = b; } this.a[this.n++] = v; }
}

function explore(l: Level, open: Set<number>, flaps: number) {
  const w = world(l, open);
  const BX = 13, BY = 16, BV = 100;
  const nx = Math.ceil(w.W / BX) + 1, ny = Math.ceil((w.floor - SKY) / BY) + 1, nv = 24, nf = flaps + 1;
  const id = new Int32Array(nx * ny * nv * nf * 2).fill(-1);
  const X: number[] = [], Y: number[] = [], V: number[] = [], F: number[] = [], G: boolean[] = [];
  const from = new Ints(), to = new Ints();
  const see = (x: number, y: number, v: number, f: number, g: boolean) => {
    const k = (((Math.floor(x / BX) * ny + Math.floor((y - SKY) / BY)) * nv + Math.min(nv - 1, Math.max(0, Math.floor((v + 1100) / BV)))) * nf + f) * 2 + (g ? 1 : 0);
    if (id[k] < 0) { id[k] = X.length; X.push(x); Y.push(y); V.push(v); F.push(f); G.push(g); }
    return id[k];
  };
  const s = l.start ?? { x: 120, y: WORLD_H - 140 };
  see(s.x, s.y - 1, 0, flaps, false);
  const col = (x: number) => Math.min(w.solid.length - 1, Math.max(0, Math.floor(x / CELL)));
  const any = (c: Box[][], x: number, y: number) => c[col(x)].some((b) => hits(b, x, y));

  for (let i = 0; i < X.length; i++) {
    for (let dir = -1; dir <= 1; dir++) for (let up = 0; up < 2; up++) {
      let x = X[i], y = Y[i], v = V[i], f = F[i], ground = G[i], dead = false;
      const climbing = any(w.vines, x, y);
      if (up && !climbing) {
        if (ground) v = -PHYSICS.jump; else if (f > 0) { v = -PHYSICS.airJumpPower; f--; } else continue; // same as not pressing
      }
      if (climbing) v = up ? -VINE.climb : VINE.slide;
      ground = false;
      for (let q = 0; q < SUB; q++) {
        const h = DT / SUB;
        const px = x;
        x = Math.min(w.W - HALF, Math.max(HALF, x + dir * PHYSICS.speed * h));
        if (dir && any(w.solid, x, y - 0.01)) x = px;
        if (!climbing) v = Math.min(MAX_FALL, v + PHYSICS.gravity * h);
        const py = y;
        y += v * h;
        const c = col(x);
        for (const b of w.solid[c]) if (hits(b, x, y)) {
          if (v > 0 && py <= b.y1 + 0.5) { y = b.y1; v = 0; ground = true; } else if (v < 0 && py - TALL >= b.y2 - 0.5) { y = b.y2 + TALL; v = 0; } else y = py;
        }
        if (v > 0) for (const b of w.oneWay[c]) if (py <= b.y1 + 0.5 && y >= b.y1 && x + HALF > b.x1 && x - HALF < b.x2) { y = b.y1; v = 0; ground = true; }
        if (y - TALL < SKY) { y = SKY + TALL; v = 0; }
        if (y >= w.floor || any(w.lava, x, y)) { dead = true; break; }
      }
      if (dead) continue; // back to the flag: never a trap
      if (any(w.springs, x, y) && v >= 0) { v = -SPRING_BOOST; ground = false; f = flaps; }
      if (climbing && up && !any(w.vines, x, y)) v = -VINE.hop; // the little hop off the top
      if (ground) f = flaps;
      const j = see(x, y, v, f, ground);
      if (j !== i) { from.push(i); to.push(j); }
    }
  }
  const n = X.length;
  // edges the other way round, to ask "from where can you still get there?"
  const start = new Int32Array(n + 1);
  for (let e = 0; e < to.n; e++) start[to.a[e] + 1]++;
  for (let i = 0; i < n; i++) start[i + 1] += start[i];
  const fill = start.slice(), back = new Int32Array(to.n);
  for (let e = 0; e < to.n; e++) back[fill[to.a[e]]++] = from.a[e];
  const touching = (b: Box) => { const r: number[] = []; for (let i = 0; i < n; i++) if (hits(b, X[i], Y[i])) r.push(i); return r; };
  const stuck = (goal: number[]) => {
    const ok = new Uint8Array(n), queue = [...goal];
    for (const g of goal) ok[g] = 1;
    for (let q = 0; q < queue.length; q++) for (let e = start[queue[q]]; e < start[queue[q] + 1]; e++) if (!ok[back[e]]) { ok[back[e]] = 1; queue.push(back[e]); }
    const spots = new Map<string, { x: number; y: number }>();
    for (let i = 0; i < n; i++) if (!ok[i] && G[i]) spots.set(`${Math.floor(X[i] / 200)},${Math.round(Y[i] / 50)}`, { x: Math.round(X[i]), y: Math.round(Y[i]) });
    return [...spots.values()];
  };
  return { n, touching, stuck };
}

/** `flaps` is how many air flaps the test player may use. She has 3; judge the way through with 1. */
export function walkLevel(l: Level, flaps = 1): Walk {
  const goalBox = l.exit ? box(l.exit.x - 60, (l.exit.y ?? WORLD_H - 68) - 260, 120, 260) : l.car ? box(l.car.x - 150, l.car.y, 300, 200) : undefined;
  const gemBox = (g: { x: number; y: number }) => box(g.x - 22, g.y - 26, 44, 52);
  const open = new Set<number>();
  const traps: Walk['traps'] = [];
  for (;;) {
    const e = explore(l, open, flaps);
    const closed = (l.doors ?? []).map((d, i) => ({ d, i })).filter(({ i }) => !open.has(i));
    const got = new Map<number, number[]>();
    for (const { d, i } of closed) {
      const g = (l.gems ?? []).find((k) => k.color === d.color);
      const at = g ? e.touching(gemBox(g)) : [];
      if (at.length) got.set(i, at);
    }
    const at = goalBox ? e.touching(goalBox) : [];
    // while a door is shut you must always be able to get back to its gem, or already be past it
    for (const gem of got.values()) traps.push(...e.stuck([...gem, ...at]));
    if (got.size) { for (const i of got.keys()) open.add(i); continue; }
    if (at.length) traps.push(...e.stuck(at));
    const lost = <T,>(list: T[] | undefined, b: (t: T) => Box) => (list ?? []).flatMap((t, i) => (e.touching(b(t)).length ? [] : [i]));
    return {
      exit: at.length > 0, traps, states: e.n,
      missing: {
        gems: lost(l.gems, gemBox),
        flags: lost(l.flags, (f) => (typeof f === 'number' ? box(f - 20, WORLD_H - 180, 40, 100) : box(f.x - 40, f.y - 110, 80, 110))),
        sparkles: lost(l.sparkleAt, (p) => box(p.x - 20, p.y - 20, 40, 40)),
      },
    };
  }
}
