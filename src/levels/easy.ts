/**
 * Can a PERSON get through? walk.ts tries every key at every moment, so it only finds what is possible for a robot.
 * This plays like somebody on a sofa, with the game's exact numbers:
 *
 *   - one jump and at most ONE flap (she has three; the other two are for mistakes),
 *   - a hop counts only if it works from two spots 20px apart, and with at least two of three very different flap timings,
 *   - it starts every hop from standing still or from a vine, so small errors never add up.
 *
 * Moving platforms are everywhere along their path at once (you can wait). Critters, dragons and rides are ignored. Pure.
 */
import type { Level } from '../level.ts';
import { PHYSICS, SPRING_BOOST, VINE, WORLD_H } from '../physics.ts';
import { HALF, MAX_FALL, TALL, box, hits, world, type Box } from './walk.ts';

export type Easy = { exit: boolean; gems: number[]; flags: number[]; /** The highest places a person got to, for finding where it goes wrong. */ reached: { x1: number; x2: number; y: number }[] };

const H = 1 / 60, STEP = 20;
const TIMINGS = [14, 22, 30]; // frames between the jump and the flap: quick, just right, late
const LET_GO = [12, 24, 36, 50, 999]; // when she stops steering
type Place = { y: number; xs: number[]; group?: number; vine?: number };

export function easyWay(l: Level): Easy {
  const goals: Record<string, Box> = {};
  (l.gems ?? []).forEach((g, i) => (goals[`gem${i}`] = box(g.x - 22, g.y - 26, 44, 52)));
  (l.flags ?? []).forEach((f, i) => (goals[`flag${i}`] = typeof f === 'number' ? box(f - 20, WORLD_H - 180, 40, 100) : box(f.x - 40, f.y - 110, 80, 110)));
  if (l.exit) goals.exit = box(l.exit.x - 60, (l.exit.y ?? WORLD_H - 68) - 260, 120, 260);
  else if (l.car) goals.exit = box(l.car.x - 150, l.car.y, 300, 200);

  const open = new Set<number>();
  for (;;) {
    const { got, reached } = tour(l, open, goals);
    const now = (l.doors ?? []).flatMap((d, i) => (!open.has(i) && (l.gems ?? []).some((g, k) => g.color === d.color && got.has(`gem${k}`)) ? [i] : []));
    if (now.length) { now.forEach((i) => open.add(i)); continue; }
    const missed = (kind: string, n = 0) => Array.from({ length: n }, (_, i) => i).filter((i) => !got.has(`${kind}${i}`));
    return { exit: got.has('exit'), gems: missed('gem', l.gems?.length), flags: missed('flag', l.flags?.length), reached };
  }
}

/** What a person cannot do in this level, in words. Empty when it is fair. */
export function easyErrors(l: Level): string[] {
  const e = easyWay(l);
  const far = e.reached.map((r) => r.x2).reduce((a, b) => Math.max(a, b), 0), high = e.reached[0]?.y;
  const where = `(the furthest place reached is x=${far}, the highest y=${high})`;
  return [
    ...(e.exit ? [] : [`the way through needs jumps that are too hard: a jump and one flap must be enough everywhere ${where}`]),
    ...e.gems.map((i) => `the ${l.gems![i].color} gem needs a jump that is too hard ${where}`),
    ...e.flags.map((i) => `flag ${i + 1} needs a jump that is too hard ${where}`),
  ];
}

function tour(l: Level, open: Set<number>, goals: Record<string, Box>) {
  const w = world(l, open);
  const col = (x: number) => Math.min(w.solid.length - 1, Math.max(0, Math.floor(x / 200)));
  const any = (c: Box[][], x: number, y: number) => { for (const b of c[col(x)]) if (hits(b, x, y)) return true; return false; };

  // ---- places to stand: the free stretches on top of everything
  const spots = new Map<string, { y: number; x: number; group?: number }>();
  for (const b of new Set([...w.solid.flat(), ...w.oneWay.flat()])) {
    for (let x = Math.ceil(b.x1 / STEP) * STEP; x <= b.x2; x += STEP) {
      if (x < HALF || x > w.W - HALF || any(w.solid, x, b.y1 - 0.01) || any(w.lava, x, b.y1)) continue;
      spots.set(`${b.y1},${x},${b.group ?? ''}`, { y: b.y1, x, group: b.group });
    }
  }
  const places: Place[] = [];
  const placeAt = new Map<string, number[]>();
  for (const s of [...spots.values()].sort((a, b) => a.y - b.y || (a.group ?? -1) - (b.group ?? -1) || a.x - b.x)) {
    let p = places.at(-1);
    if (!p || p.y !== s.y || p.group !== s.group || s.x - p.xs.at(-1)! > STEP) places.push((p = { y: s.y, xs: [], group: s.group }));
    p.xs.push(s.x);
    const k = `${s.y},${s.x}`;
    placeAt.set(k, [...(placeAt.get(k) ?? []), places.length - 1]);
  }
  const standing = (x: number, y: number) => {
    const at = Math.round(x / STEP) * STEP;
    for (const d of [0, -STEP, STEP]) { const p = placeAt.get(`${y},${at + d}`); if (p) return p[0]; }
    return -1;
  };
  const vines = (l.vines ?? []).map((v) => box(v.x - 30, v.top, 60, v.bottom - v.top));
  const firstVine = places.length;
  vines.forEach((v, i) => places.push({ y: v.y1, xs: [], vine: i }));

  const got = new Set<string>();
  const list = Object.entries(goals);

  /** One try. Fills `out` with everything it touched and where it landed. */
  function fly(x: number, y: number, v: number, dir: number, wait: number, letGo: number, flapAt: number, out: Set<string>, offVine = -1) {
    let ground = false;
    for (let f = 0; f < 170; f++) {
      if (f === flapAt) v = -PHYSICS.airJumpPower;
      const move = f >= wait && f < wait + letGo ? dir : 0, px = x, py = y;
      x = Math.min(w.W - HALF, Math.max(HALF, x + move * PHYSICS.speed * H));
      if (move && any(w.solid, x, y - 0.01)) x = px;
      v = Math.min(MAX_FALL, v + PHYSICS.gravity * H);
      y += v * H;
      const c = col(x);
      for (const b of w.solid[c]) if (hits(b, x, y)) {
        if (v > 0 && py <= b.y1 + 0.5) { y = b.y1; v = 0; ground = true; } else if (v < 0 && py - TALL >= b.y2 - 0.5) { y = b.y2 + TALL; v = 0; } else y = py;
      }
      if (v > 0) for (const b of w.oneWay[c]) if (py <= b.y1 + 0.5 && y >= b.y1 && x + HALF > b.x1 && x - HALF < b.x2) { y = b.y1; v = 0; ground = true; }
      if (y >= w.floor || any(w.lava, x, y)) return;
      for (const [k, b] of list) if (!got.has(k) && hits(b, x, y)) out.add(k);
      for (let i = 0; i < vines.length; i++) if (i !== offVine && hits(vines[i], x, y)) { out.add(`p${firstVine + i}`); if (v > 0) return; }
      if (ground) { const p = standing(x, y); if (p >= 0) out.add(`p${p}`); return; }
    }
  }

  const seen = new Set<number>(), queue: number[] = [];
  const visit = (p: number) => { if (p >= 0 && !seen.has(p)) { seen.add(p); queue.push(p); } };
  const learn = (keys: Iterable<string>) => { for (const k of keys) if (k[0] === 'p') visit(Number(k.slice(1))); else got.add(k); };
  /** Everything two of the three timings agree on. */
  const agreed = (x: number, y: number, v: number, dir: number, wait: number, letGo: number, offVine: number) => {
    const count = new Map<string, number>();
    for (const t of TIMINGS) { const out = new Set<string>(); fly(x, y, v, dir, wait, letGo, t, out, offVine); for (const k of out) count.set(k, (count.get(k) ?? 0) + 1); }
    const plain = new Set<string>();
    fly(x, y, v, dir, wait, letGo, -1, plain, offVine); // or no flap at all
    return new Set([...plain, ...[...count].filter(([, n]) => n >= 2).map(([k]) => k)]);
  };
  /** The same hop from neighbouring spots: only what works from both counts. */
  const hops = (from: { x: number; y: number; v: number }[], offVine = -1) => {
    for (const [dir, waits] of [[0, [0]], [-1, [0, 16, 32]], [1, [0, 16, 32]]] as const) for (const wait of waits) for (const letGo of dir ? LET_GO : [999]) {
      let before: Set<string> | undefined;
      for (const s of from) {
        const here = agreed(s.x, s.y, s.v, dir, wait, letGo, offVine);
        if (before) learn([...here].filter((k) => before!.has(k)));
        before = here;
      }
    }
  };

  const s = l.start ?? { x: 120, y: WORLD_H - 140 };
  const first = new Set<string>();
  fly(s.x, s.y - 1, 0, 0, 0, 0, -1, first);
  learn(first);
  while (queue.length) {
    const p = places[queue.shift()!];
    if (p.vine !== undefined) {
      // as high as there is room for, from the bottom up; then leap off sideways, or hop off the top
      const v = vines[p.vine], from: { x: number; y: number; v: number }[] = [], x = (v.x1 + v.x2) / 2;
      let foot = v.y2;
      while (foot > v.y1 && any(w.solid, x, foot - 0.01)) foot -= 2; // the foot of a vine is often in the grass
      for (let y = foot; y > v.y1 && !any(w.solid, x, y - 0.01); y -= STEP) { from.push({ x, y, v: -PHYSICS.jump }); for (const [k, b] of list) if (hits(b, x, y)) got.add(k); }
      hops(from, p.vine);
      if (from.length && from.at(-1)!.y - v.y1 <= STEP + 1 && !any(w.solid, x, v.y1 - 0.01)) for (const dir of [-1, 1]) for (const letGo of LET_GO) { const out = new Set<string>(); fly(x, v.y1, -VINE.hop, dir, 0, letGo, -1, out, p.vine); learn(out); }
      continue;
    }
    if (p.group !== undefined) places.forEach((o, i) => { if (o.group === p.group) visit(i); });
    for (const x of p.xs) for (const [k, b] of list) if (hits(b, x, p.y)) got.add(k);
    for (const [edge, dir] of [[p.xs[0], -1], [p.xs.at(-1)!, 1]]) { // walk off the end: start just past it, already falling
      const x = edge + dir * (HALF + STEP);
      if (x < HALF || x > w.W - HALF || any(w.solid, x, p.y - 0.01)) continue;
      for (const letGo of [0, ...LET_GO]) { const out = new Set<string>(); fly(x, p.y, 0, dir, 0, letGo, -1, out); learn(out); }
    }
    const boing = (x: number) => any(w.springs, x, p.y);
    hops(p.xs.map((x) => ({ x, y: p.y, v: boing(x) ? -SPRING_BOOST : -PHYSICS.jump })));
  }
  return { got, reached: [...seen].map((i) => places[i]).filter((p) => p.xs.length).map((p) => ({ x1: p.xs[0], x2: p.xs.at(-1)!, y: p.y })).sort((a, b) => a.y - b.y) };
}
