/**
 * The level validator: pure, no Phaser, so the unit tests, the Level Forge (server) and the game
 * can all use it. It answers "is this level well formed, fair, and finishable?"
 *
 *  1. SHAPE: only known fields, right types, numbers finite (a level may come from a model's JSON).
 *  2. FAIRNESS: flags and gates on ground, holes at most 3 cells, gems before their doors, checkpoints.
 *  3. REACHABILITY: from the real jump physics (src/physics.ts), every ground run, platform, mover,
 *     bridge and gem can be reached from the start, doors open only with a gem you can reach, and
 *     the exit gate is reachable.
 *
 * Server code imports this: erasable TypeScript only, `.ts` import extensions.
 */
import type { Level } from '../level.ts';
import { COVERS, DRAGON_COLORS, RIDE_KINDS } from '../creatures.ts';
import { CELL, GROUND_TOP, PHYSICS, SPRING_BOOST } from '../physics.ts';

export type Physics = { gravity: number; speed: number; jump: number; airJumps: number; airJumpPower: number };
export type ValidateOptions = {
  /** Extra rules for a machine-made level that is added beyond the car (see the Level Forge). */
  generated?: boolean;
  physics?: Physics;
  /** Require a checkpoint about every 1600px (her own level 1 is exempt). Always on when `generated`. */
  checkpoints?: boolean;
  /** Skip the reachability walk (shape and fairness only). */
  skipReach?: boolean;
};
export type Validation = { ok: boolean; errors: string[] };

const DEFAULT_WIDTH = 4000;
/** How much of the theoretical jump we count on: leaves room for a 7-year-old's timing. */
const SAFETY = 0.85;
const PLAYER_H = 90;
const DOOR_W = 70;
const DOOR_H = 520;

export const GENERATED_LIMITS = {
  minWidth: 4000, maxWidth: 6000, maxSparkles: 24, maxCritters: 16, maxMovers: 8, maxClouds: 16,
  maxGems: 3, maxVines: 4, maxSprings: 4, maxBridges: 3, maxFlags: 12, maxSigns: 4, maxWaterfalls: 4, maxSignText: 60, maxName: 40,
};

const LEVEL_KEYS = new Set([
  'name', 'theme', 'width', 'groundGaps', 'lava', 'noLava', 'clouds', 'walls', 'flags', 'sparkles', 'car', 'exit',
  'secretEntrance', 'movers', 'critters', 'gems', 'doors', 'vines', 'springs', 'bridges', 'waterfalls', 'space', 'shortcut', 'signs',
  'sparkleAt', 'depth', 'noGround', 'start', 'look', 'dark', 'rocks', 'lavaPools', 'ledges', 'crystals', 'oneWay', 'portals', 'rides', 'dragon',
]);
/** Tall-and-deep fields (decision 0019). The Level Forge does not make these, and its reach check does not know them. */
const HAND_MADE_ONLY = ['sparkleAt', 'depth', 'noGround', 'start', 'look', 'dark', 'rocks', 'lavaPools', 'ledges', 'crystals', 'oneWay', 'portals', 'rides', 'dragon'] as const;

/** A hand-made level as an example for the Level Forge: only the ground path, in the fields the forge may use. */
export function asForgeExample(level: Level): Level {
  const l: Level = { ...level, flags: level.flags?.filter((f) => typeof f === 'number') };
  for (const k of HAND_MADE_ONLY) delete l[k];
  if (l.critters) l.critters = l.critters.filter((c) => c.kind !== 'eagle');
  for (const k of ['clouds', 'movers', 'bridges'] as const) if (l[k]) (l as Record<string, unknown>)[k] = l[k]!.filter((o) => o.y >= 240);
  if (!l.bridges?.length) delete l.bridges;
  return l;
}
const LOOKS = ['meadow', 'edge', 'deep', 'ruins', 'alien', 'desert', 'cave', 'crystal'];
const GEM_COLORS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink'];

// ---------------------------------------------------------------- jump reach

export type Reach = { rise: number; springRise: number; range: (dy: number, spring: boolean) => number };

/**
 * What a player can comfortably do: a jump plus one flap at the top of it (she has more flaps, and a
 * glide, which are the safety margin). `dy` is how far ABOVE the take-off surface the target is.
 */
export function jumpReach(p: Physics = PHYSICS): Reach {
  const arc = (v0s: number[]) => {
    let h = 0, t = 0;
    for (const v of v0s) { h += (v * v) / (2 * p.gravity); t += v / p.gravity; }
    return { h, t };
  };
  const plain = arc(p.airJumps > 0 ? [p.jump, p.airJumpPower] : [p.jump]);
  const sprung = arc(p.airJumps > 0 ? [SPRING_BOOST, p.airJumpPower] : [SPRING_BOOST]);
  const range = (dy: number, spring: boolean) => {
    const a = spring ? sprung : plain;
    const top = a.h * SAFETY;
    if (dy > top) return -1;
    const tAir = a.t * SAFETY + Math.sqrt((2 * Math.max(0, top - dy)) / p.gravity);
    return tAir * p.speed * SAFETY;
  };
  return { rise: plain.h * SAFETY, springRise: sprung.h * SAFETY, range };
}

// ---------------------------------------------------------------- shape

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function shapeErrors(l: unknown): string[] {
  const e: string[] = [];
  if (!isObj(l)) return ['the level is not an object'];
  for (const k of Object.keys(l)) if (!LEVEL_KEYS.has(k)) e.push(`unknown field "${k}"`);
  if (typeof l.name !== 'string' || !l.name.trim()) e.push('name must be a non-empty string');
  for (const k of ['theme', 'width', 'sparkles', 'depth', 'dark']) if (l[k] !== undefined && !isNum(l[k])) e.push(`${k} must be a number`);
  for (const k of ['groundGaps', 'lava', 'noLava']) {
    if (l[k] !== undefined && !(Array.isArray(l[k]) && (l[k] as unknown[]).every(isNum))) e.push(`${k} must be an array of numbers`);
  }
  const items = (k: string, nums: string[], opt: string[] = [], strs: string[] = []) => {
    const v = l[k];
    if (v === undefined) return;
    if (!Array.isArray(v)) return void e.push(`${k} must be an array`);
    v.forEach((it, i) => {
      if (!isObj(it)) return void e.push(`${k}[${i}] must be an object`);
      for (const f of nums) if (!isNum(it[f])) e.push(`${k}[${i}].${f} must be a number`);
      for (const f of opt) if (it[f] !== undefined && !isNum(it[f])) e.push(`${k}[${i}].${f} must be a number`);
      for (const f of strs) if (typeof it[f] !== 'string') e.push(`${k}[${i}].${f} must be text`);
      for (const f of Object.keys(it)) if (![...nums, ...opt, ...strs, 'color', 'kind'].includes(f)) e.push(`${k}[${i}] has unknown field "${f}"`);
    });
  };
  if (l.flags !== undefined && !(Array.isArray(l.flags) && (l.flags as unknown[]).every((f) => isNum(f) || (isObj(f) && isNum(f.x) && isNum(f.y))))) e.push('flags must be an array of numbers or {x, y}');
  if (l.look !== undefined && !LOOKS.includes(String(l.look))) e.push(`look must be one of ${LOOKS.join(', ')}`);
  if (l.start !== undefined && !(isObj(l.start) && isNum(l.start.x) && isNum(l.start.y))) e.push('start must be {x, y}');
  if (l.noGround && !l.start) e.push('a level with no ground needs a start');
  items('rocks', ['x', 'y', 'w', 'h']);
  items('lavaPools', ['x', 'y', 'w', 'h']);
  items('ledges', ['x', 'y', 'w']);
  items('crystals', ['x', 'y']);
  items('sparkleAt', ['x', 'y']);
  items('portals', ['x', 'y', 'to'], [], ['label']);
  items('clouds', ['x', 'y']);
  items('walls', ['x', 'y'], ['w', 'h']);
  items('movers', ['x', 'y'], ['dx', 'dy', 'speed', 'phase', 'w']);
  items('critters', ['x', 'range'], ['y', 'phase', 'speed', 'dive']);
  items('rides', ['x'], [], ['behind']);
  items('gems', ['x', 'y']);
  items('doors', ['x'], ['h', 'y']);
  items('vines', ['x', 'top', 'bottom']);
  items('springs', ['x'], ['y']);
  items('bridges', ['x', 'y', 'w']);
  items('waterfalls', ['x', 'top', 'h']);
  items('signs', ['x', 'y'], [], ['text']);
  for (const g of Array.isArray(l.gems) ? (l.gems as Obj[]) : []) if (isObj(g) && !GEM_COLORS.includes(String(g.color))) e.push(`gem colour "${String(g.color)}" is not one of ${GEM_COLORS.join(', ')}`);
  for (const d of Array.isArray(l.doors) ? (l.doors as Obj[]) : []) if (isObj(d) && !GEM_COLORS.includes(String(d.color))) e.push(`door colour "${String(d.color)}" is not one of ${GEM_COLORS.join(', ')}`);
  for (const c of Array.isArray(l.critters) ? (l.critters as Obj[]) : []) if (isObj(c) && c.kind !== undefined && !['beetle', 'slug', 'eagle'].includes(String(c.kind))) e.push('critter kind must be "beetle", "slug" or "eagle"');
  for (const r of Array.isArray(l.rides) ? (l.rides as Obj[]) : []) if (isObj(r)) {
    if (!(RIDE_KINDS as readonly unknown[]).includes(r.kind)) e.push(`ride kind must be one of ${RIDE_KINDS.join(', ')}`);
    if (!(COVERS as readonly unknown[]).includes(r.behind)) e.push(`a ride hides behind one of ${COVERS.join(', ')}`);
  }
  if (l.dragon !== undefined) {
    const d = l.dragon;
    if (!isObj(d) || !isNum(d.x) || !isNum(d.range) || !isNum(d.gate) || typeof d.name !== 'string') e.push('dragon must be {name, x, range, gate, color?}');
    else if (d.color !== undefined && !(DRAGON_COLORS as readonly unknown[]).includes(d.color)) e.push(`dragon color must be one of ${DRAGON_COLORS.join(', ')}`);
  }
  if (l.exit !== undefined && !(isObj(l.exit) && isNum(l.exit.x) && (l.exit.y === undefined || isNum(l.exit.y)))) e.push('exit must be {x, y?}');
  if (l.car !== undefined && !(isObj(l.car) && isNum(l.car.x) && isNum(l.car.y))) e.push('car must be {x, y}');
  if (l.space !== undefined && !isObj(l.space)) e.push('space must be an object');
  return e;
}

// ---------------------------------------------------------------- fairness

function fairnessErrors(l: Level, o: ValidateOptions): string[] {
  const e: string[] = [];
  const W = l.width ?? DEFAULT_WIDTH;
  const gaps = new Set(l.groundGaps ?? []);
  const inGap = (x: number) => gaps.has(Math.floor(x / CELL));
  if (W < 1200 || W > 20000) e.push(`width ${W} is out of range`);
  const deep = !!l.noGround; // made of rock: src/levels/walk.ts checks what stands where, by playing it
  const groundFlags = (l.flags ?? []).filter((f): f is number => typeof f === 'number');
  const flagXs = (l.flags ?? []).map((f) => (typeof f === 'number' ? f : f.x));
  for (const f of l.flags ?? []) if (typeof f !== 'number' && (f.x < 0 || f.x > W)) e.push(`flag ${f.x} is outside the level`);
  for (const f of groundFlags) {
    if (f < 0 || f > W) e.push(`flag ${f} is outside the level`);
    else if (inGap(f)) e.push(`flag ${f} is over a hole`);
  }
  if (l.exit) {
    if (l.exit.x >= W || l.exit.x < 0) e.push('exit is outside the level');
    if (inGap(l.exit.x)) e.push('exit gate is over a hole');
  }
  let run = 0;
  for (let c = 0; c * CELL < W; c++) {
    run = gaps.has(c) ? run + 1 : 0;
    if (run > 3) { e.push(`hole of ${run} cells is too wide (3 at most)`); break; }
  }
  for (const g of gaps) {
    if (g <= 1) e.push(`ground cell ${g} is a hole, but the start must be solid`);
    if (!Number.isInteger(g) || g * CELL >= W) e.push(`hole ${g} is outside the level`);
  }
  for (const c of l.lava ?? []) if (!gaps.has(c)) e.push(`lava in cell ${c} but that ground is not a hole`);
  if (!deep && (o.checkpoints || o.generated)) {
    const need = Math.floor(W / 1600);
    if (flagXs.length < need) e.push(`needs at least ${need} checkpoint flags (one about every 1600px)`);
    const fl = [0, ...flagXs.slice().sort((a, b) => a - b), W];
    for (let i = 1; i < fl.length; i++) if (fl[i] - fl[i - 1] > 2200) e.push(`checkpoints are too far apart (${fl[i - 1]} to ${fl[i]})`);
  }
  const gems = l.gems ?? [];
  const doors = l.doors ?? [];
  for (const d of doors) {
    const g = gems.find((x) => x.color === d.color);
    if (!g) e.push(`${d.color} door has no ${d.color} gem`);
    else if (!deep && g.x >= d.x) e.push(`the ${d.color} gem must be before its door`);
    if (inGap(d.x)) e.push(`${d.color} door is over a hole`);
  }
  for (const g of gems) if (!doors.some((d) => d.color === g.color)) e.push(`spare ${g.color} gem with no door`);
  for (const v of l.vines ?? []) if (!(v.top < v.bottom && v.x > 0 && v.x < W)) e.push(`vine at ${v.x} is malformed`);
  for (const m of l.movers ?? []) {
    const ex = m.x + (m.dx ?? 0);
    if (!(ex < W && ex > 0 && m.x > 0 && m.x < W && (m.dx || m.dy))) e.push(`mover at ${m.x} is malformed or leaves the level`);
    if ((m.speed ?? 90) <= 0 || (m.speed ?? 90) > 300) e.push(`mover at ${m.x} has a silly speed`);
  }
  for (const c of l.critters ?? []) {
    if (!(c.x - c.range > 0 && c.x + c.range < W)) e.push(`critter at ${c.x} leaves the level`);
    else if (c.y === undefined && (inGap(c.x - c.range) || inGap(c.x + c.range))) e.push(`ground critter at ${c.x} walks over a hole`);
  }
  for (const c of l.critters ?? []) if (c.kind === 'eagle' && c.y === undefined) e.push(`the eagle at ${c.x} needs a y to fly at`);
  for (const r of l.rides ?? []) if (deep || r.x < 200 || r.x > W - 200 || inGap(r.x - 90) || inGap(r.x + 90)) e.push(`the ride at ${r.x} has no ground to stand on`);
  if (l.dragon) {
    const { x, range, gate } = l.dragon;
    if (deep) e.push('a dragon needs ground to stand on');
    for (let at = x - range - 250; at <= gate; at += 100) if (at < 0 || inGap(at)) { e.push('the dragon needs flat ground all round it'); break; }
    if (gate < x + range + 150 || gate > W - 100) e.push('the dragon gate must be past the dragon');
    if (!groundFlags.some((f) => f < x - range - 200 && f > x - range - 1000)) e.push('a dragon needs a flag just before it');
    if (!l.car && (l.exit?.x ?? 0) < gate) e.push('the dragon must guard the way out');
  }
  for (const s of l.springs ?? []) if (inGap(s.x)) e.push(`spring at ${s.x} is over a hole`);
  return e;
}

function generatedErrors(l: Level): string[] {
  const e: string[] = [];
  const L = GENERATED_LIMITS;
  const W = l.width ?? DEFAULT_WIDTH;
  const th = l.theme ?? 0;
  if (W < L.minWidth || W > L.maxWidth) e.push(`width must be ${L.minWidth}-${L.maxWidth}`);
  if (th < 0 || th > 1) e.push('theme must be between 0 and 1');
  if (l.name.length > L.maxName) e.push(`name is longer than ${L.maxName} characters`);
  for (const k of HAND_MADE_ONLY) if (l[k] !== undefined) e.push(`generated levels cannot use "${k}"`);
  if ((l.flags ?? []).some((f) => typeof f !== 'number')) e.push('generated flags are x positions on the ground');
  if (!l.exit) e.push('a generated level needs an exit gate');
  else if (l.exit.y !== undefined) e.push('the exit gate must stand on the ground (leave out y)');
  if (l.car) e.push('generated levels never have the car');
  if (l.secretEntrance) e.push('generated levels have no secret entrance');
  if (l.shortcut) e.push('generated levels have no shortcut');
  if ((l.critters ?? []).some((c) => c.kind === 'eagle')) e.push('generated critters are beetles or slugs');
  const cap = (k: string, n: number, max: number) => { if (n > max) e.push(`too many ${k} (${n}, at most ${max})`); };
  cap('sparkles', l.sparkles ?? 0, L.maxSparkles);
  cap('critters', (l.critters ?? []).length, L.maxCritters);
  cap('movers', (l.movers ?? []).length, L.maxMovers);
  cap('clouds', (l.clouds ?? []).length, L.maxClouds);
  cap('gems', (l.gems ?? []).length, L.maxGems);
  cap('vines', (l.vines ?? []).length, L.maxVines);
  cap('springs', (l.springs ?? []).length, L.maxSprings);
  cap('bridges', (l.bridges ?? []).length, L.maxBridges);
  cap('flags', (l.flags ?? []).length, L.maxFlags);
  cap('signs', (l.signs ?? []).length, L.maxSigns);
  cap('waterfalls', (l.waterfalls ?? []).length, L.maxWaterfalls);
  for (const s of l.signs ?? []) if (s.text.length > L.maxSignText) e.push(`a sign is longer than ${L.maxSignText} characters`);
  for (const k of ['clouds', 'walls', 'movers', 'gems', 'springs', 'bridges', 'signs'] as const) {
    for (const it of (l[k] ?? []) as { x: number; y?: number }[]) {
      if (it.x < 0 || it.x > W) e.push(`${k} item at x=${it.x} is outside the level`);
      if (it.y !== undefined && (it.y < -400 || it.y > 700)) e.push(`${k} item at y=${it.y} is off screen (use -400..700)`);
    }
  }
  return e;
}

// ---------------------------------------------------------------- reachability

type Surface = { id: string; label: string; x1: number; x2: number; y: number; spring: boolean; need: boolean; kind: string };
type Blocker = { x1: number; x2: number; top: number };

function buildSurfaces(l: Level, openDoors: Set<number>) {
  const W = l.width ?? DEFAULT_WIDTH;
  const gaps = new Set(l.groundGaps ?? []);
  const blockers: Blocker[] = [];
  const surfaces: Surface[] = [];
  const add = (s: Omit<Surface, 'spring' | 'id'> & { spring?: boolean }) => surfaces.push({ ...s, spring: s.spring ?? false, id: `${surfaces.length}` });

  // things that stand in the way on the ground
  (l.doors ?? []).forEach((d, i) => { if (!openDoors.has(i)) blockers.push({ x1: d.x - DOOR_W / 2, x2: d.x + DOOR_W / 2, top: GROUND_TOP - (d.h ?? DOOR_H) }); });
  for (const w of l.walls ?? []) {
    const ww = w.w ?? 40, hh = w.h ?? 160;
    const top = w.y - hh / 2, bottom = w.y + hh / 2;
    add({ label: `wall at ${w.x}`, kind: 'wall', x1: w.x - ww / 2, x2: w.x + ww / 2, y: top, need: false });
    if (bottom >= GROUND_TOP - 8) blockers.push({ x1: w.x - ww / 2, x2: w.x + ww / 2, top });
  }
  blockers.sort((a, b) => a.x1 - b.x1);

  // ground runs, cut where a door or wall stands
  let start: number | null = null;
  const runs: [number, number][] = [];
  for (let c = 0; c <= Math.ceil(W / CELL); c++) {
    const solid = c * CELL < W && !gaps.has(c);
    if (solid && start === null) start = c;
    if (!solid && start !== null) { runs.push([start * CELL, Math.min(W, c * CELL)]); start = null; }
  }
  for (const [a, b] of runs) {
    let from = a;
    for (const k of blockers) {
      if (k.x2 <= from || k.x1 >= b || k.top > GROUND_TOP - 40) continue;
      if (k.x1 > from) add({ label: `ground ${Math.round(from)}-${Math.round(k.x1)}`, kind: 'ground', x1: from, x2: k.x1, y: GROUND_TOP, need: true });
      from = Math.max(from, k.x2);
    }
    if (from < b) add({ label: `ground ${Math.round(from)}-${Math.round(b)}`, kind: 'ground', x1: from, x2: b, y: GROUND_TOP, need: true });
  }
  for (const c of l.clouds ?? []) add({ label: `cloud at (${c.x}, ${c.y})`, kind: 'cloud', x1: c.x - 80, x2: c.x + 80, y: c.y, need: true });
  for (const b of l.bridges ?? []) add({ label: `bridge at (${b.x}, ${b.y})`, kind: 'bridge', x1: b.x, x2: b.x + b.w, y: b.y, need: true });
  const moverPairs: [number, number][] = [];
  for (const m of l.movers ?? []) {
    const w = m.w ?? 170;
    const a = surfaces.length;
    add({ label: `mover at (${m.x}, ${m.y})`, kind: 'mover', x1: m.x - w / 2, x2: m.x + w / 2, y: m.y, need: true });
    add({ label: `mover at (${m.x}, ${m.y}) (far end)`, kind: 'mover', x1: m.x + (m.dx ?? 0) - w / 2, x2: m.x + (m.dx ?? 0) + w / 2, y: m.y + (m.dy ?? 0), need: true });
    moverPairs.push([a, a + 1]);
  }
  // vine tops: you climb up and step off
  const vineTops: { vine: NonNullable<Level['vines']>[number]; idx: number }[] = [];
  for (const v of l.vines ?? []) {
    vineTops.push({ vine: v, idx: surfaces.length });
    add({ label: `vine top at (${v.x}, ${v.top})`, kind: 'vine', x1: v.x - 30, x2: v.x + 30, y: v.top, need: true });
  }
  for (const sp of l.springs ?? []) {
    const y = sp.y ?? GROUND_TOP;
    for (const s of surfaces) if (sp.x >= s.x1 && sp.x <= s.x2 && Math.abs(s.y - y) <= 12) s.spring = true;
  }
  return { surfaces, blockers, moverPairs, vineTops };
}

function reachable(l: Level, openDoors: Set<number>, reach: Reach) {
  const { surfaces, blockers, moverPairs, vineTops } = buildSurfaces(l, openDoors);
  const hop = (A: Surface, B: Surface): boolean => {
    const dy = A.y - B.y; // up is positive
    const gap = Math.max(0, B.x1 - A.x2, A.x1 - B.x2);
    const r = reach.range(dy, A.spring);
    if (r < 0 || gap > r) return false;
    // a tall wall or door in the gap stops the jump
    const apex = Math.min(A.y, B.y) - (A.spring ? reach.springRise : reach.rise);
    const lo = Math.min(A.x2, B.x2), hi = Math.max(A.x1, B.x1);
    for (const k of blockers) if (k.x1 >= lo - 0.5 && k.x2 <= hi + 0.5 && k.top < apex) return false;
    return true;
  };
  const edges: boolean[][] = surfaces.map((A) => surfaces.map((B) => A !== B && hop(A, B)));
  for (const [a, b] of moverPairs) { edges[a][b] = true; edges[b][a] = true; }
  // a vine: step onto it from any surface that stands along its length, and climb to its top
  for (const { vine, idx } of vineTops) {
    surfaces.forEach((S, i) => {
      if (i === idx || S.kind === 'vine') return;
      if (S.y < vine.top - 5 || S.y > vine.bottom + 20) return;
      const gap = Math.max(0, vine.x - 30 - S.x2, S.x1 - (vine.x + 30));
      if (reach.range(0, S.spring) >= gap) edges[i][idx] = true;
    });
  }
  const seen = new Set<number>();
  const startIdx = surfaces.findIndex((s) => s.kind === 'ground' && s.x1 <= 0.5);
  const queue = startIdx >= 0 ? [startIdx] : [];
  if (startIdx >= 0) seen.add(startIdx);
  while (queue.length) {
    const i = queue.shift()!;
    surfaces.forEach((_, j) => { if (!seen.has(j) && edges[i][j]) { seen.add(j); queue.push(j); } });
  }
  return { surfaces, seen, hop };
}

function reachErrors(l: Level, physics: Physics): string[] {
  const reach = jumpReach(physics);
  const open = new Set<number>();
  let last: ReturnType<typeof reachable>;
  for (let pass = 0; ; pass++) {
    last = reachable(l, open, reach);
    let grew = false;
    (l.doors ?? []).forEach((d, i) => {
      if (open.has(i)) return;
      for (const g of (l.gems ?? []).filter((x) => x.color === d.color)) {
        // you touch a gem from a spot just under it
        const gemSpot: Surface = { id: 'gem', label: 'gem', kind: 'gem', x1: g.x - 30, x2: g.x + 30, y: g.y + PLAYER_H * 0.65, spring: false, need: false };
        for (const si of last.seen) if (last.hop(last.surfaces[si], gemSpot)) { open.add(i); grew = true; return; }
      }
    });
    if (!grew || pass > (l.doors ?? []).length) break;
  }
  const e: string[] = [];
  const { surfaces, seen } = last;
  surfaces.forEach((s, i) => { if (s.need && !seen.has(i)) e.push(`unreachable: ${s.label} (the jumps to it are too far or too high)`); });
  (l.gems ?? []).forEach((g) => {
    const spot: Surface = { id: 'gem', label: 'gem', kind: 'gem', x1: g.x - 30, x2: g.x + 30, y: g.y + PLAYER_H * 0.65, spring: false, need: false };
    if (![...seen].some((si) => last.hop(surfaces[si], spot))) e.push(`unreachable: the ${g.color} gem at (${g.x}, ${g.y})`);
  });
  (l.doors ?? []).forEach((d, i) => { if (!open.has(i)) e.push(`the ${d.color} door at ${d.x} never opens (its gem cannot be reached before it)`); });
  if (l.exit) {
    const y = l.exit.y ?? GROUND_TOP;
    const onIt = surfaces.findIndex((s, i) => seen.has(i) && l.exit!.x >= s.x1 - 20 && l.exit!.x <= s.x2 + 20 && Math.abs(s.y - y) <= 30);
    if (onIt < 0) e.push(`the exit gate at ${l.exit.x} cannot be reached`);
  }
  return [...new Set(e)];
}

// ---------------------------------------------------------------- public API

/** Check a level (typed, or JSON of unknown shape). Never throws. */
export function validateLevel(input: unknown, opts: ValidateOptions = {}): Validation {
  const shape = shapeErrors(input);
  if (shape.length) return { ok: false, errors: shape };
  const l = input as Level;
  const errors = [...fairnessErrors(l, opts)];
  if (opts.generated) errors.push(...generatedErrors(l));
  if (!opts.skipReach && !l.noGround && errors.length === 0) {
    try { errors.push(...reachErrors(l, opts.physics ?? PHYSICS)); } catch (err) { errors.push(`could not check reachability: ${(err as Error).message}`); }
  }
  return { ok: errors.length === 0, errors };
}
