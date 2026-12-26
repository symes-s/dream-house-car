import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLevel, jumpReach } from './validate.ts';
import { PHYSICS, SPRING_BOOST } from '../physics.ts';
import type { Level } from '../level.ts';

/** A small fair level: ground, one 2-cell hole with a bridge over it, a gate. */
const good = (): Level => ({
  name: 'Test Trail',
  theme: 0.5,
  width: 4000,
  groundGaps: [6, 7],
  flags: [900, 2200, 3300],
  sparkles: 6,
  exit: { x: 3700 },
  bridges: [{ x: 1150, y: 600, w: 480 }],
});
const gen = { generated: true } as const;
const errs = (l: unknown, o = gen) => validateLevel(l, o).errors.join(' | ');

test('jump reach comes from the real physics constants', () => {
  const r = jumpReach();
  const first = (PHYSICS.jump ** 2) / (2 * PHYSICS.gravity);
  const flap = (PHYSICS.airJumpPower ** 2) / (2 * PHYSICS.gravity);
  assert.ok(Math.abs(r.rise - 0.85 * (first + flap)) < 1e-6);
  assert.ok(r.springRise > r.rise * 1.8, `a spring (${SPRING_BOOST}) throws much higher than a jump`);
  assert.ok(r.range(0, false) > 200 && r.range(0, false) < 450);
  assert.equal(r.range(r.rise + 10, false), -1, 'too high is never reachable');
  assert.ok(r.range(-200, false) > r.range(0, false), 'dropping down carries further');
  const weak = jumpReach({ ...PHYSICS, jump: 300, airJumps: 0 });
  assert.ok(weak.rise < r.rise / 3);
});

test('a fair level passes, even as a generated one', () => {
  assert.deepEqual(validateLevel(good(), gen), { ok: true, errors: [] });
});

test('rejects non-levels and unknown fields', () => {
  assert.match(errs(null), /not an object/);
  assert.match(errs({ ...good(), lasers: [] }), /unknown field "lasers"/);
  assert.match(errs({ ...good(), name: '' }), /name/);
  assert.match(errs({ ...good(), clouds: [{ x: 'a', y: 1 }] }), /clouds\[0\]\.x/);
  assert.match(errs({ ...good(), gems: [{ color: 'plaid', x: 1, y: 1 }] }), /gem colour/);
  assert.match(errs({ ...good(), width: NaN }), /width must be a number/);
});

test('rejects unfair structure: flags over holes, wide holes, a gate over a hole', () => {
  assert.match(errs({ ...good(), flags: [1300, 2200, 3300] }), /flag 1300 is over a hole/);
  assert.match(errs({ ...good(), groundGaps: [6, 7, 8, 9] }), /too wide/);
  assert.match(errs({ ...good(), exit: { x: 1300 } }), /gate is over a hole/);
  assert.match(errs({ ...good(), groundGaps: [1] }), /start must be solid/);
  assert.match(errs({ ...good(), flags: [900] }), /checkpoint/);
  assert.match(errs({ ...good(), flags: [900, 3300] }), /too far apart/);
});

test('rejects a gem after its door, a door with no gem, a spare gem', () => {
  const base = { ...good(), flags: [900, 2200, 3300] };
  assert.match(errs({ ...base, gems: [{ color: 'red', x: 2500, y: 600 }], doors: [{ color: 'red', x: 2000 }] }), /gem must be before its door/);
  assert.match(errs({ ...base, doors: [{ color: 'red', x: 2000 }] }), /has no red gem/);
  assert.match(errs({ ...base, gems: [{ color: 'red', x: 500, y: 600 }] }), /spare red gem/);
});

test('a hole that is too wide to jump is unreachable, a bridge or a lift fixes it', () => {
  const noBridge = { ...good(), bridges: undefined };
  assert.match(errs(noBridge), /unreachable: ground 1600-4000|exit gate/);
  const lift: Level = { ...noBridge, movers: [{ x: 1250, y: 560, dx: 300, speed: 100, w: 190 }] };
  assert.equal(errs(lift), '');
});

test('platforms that are too high are unreachable, a staircase or a spring makes them reachable', () => {
  const high = { ...good(), clouds: [{ x: 600, y: 300 }] }; // 346px above the grass
  assert.match(errs(high), /unreachable: cloud at \(600, 300\)/);
  assert.equal(errs({ ...good(), clouds: [{ x: 600, y: 300 }, { x: 760, y: 450 }] }), '', 'two steps up');
  assert.equal(errs({ ...good(), clouds: [{ x: 600, y: 300 }], springs: [{ x: 560 }] }), '');
});

test('a tall wall blocks the way unless there is a vine over it', () => {
  const wall = { ...good(), walls: [{ x: 700, y: 496, w: 40, h: 300 }] };
  assert.match(errs(wall), /unreachable|exit gate/);
  const withVine = { ...wall, vines: [{ x: 640, top: 250, bottom: 646 }] };
  assert.equal(errs(withVine), '');
});

test('a door needs a gem you can actually reach first', () => {
  const door: Level = { ...good(), gems: [{ color: 'red', x: 500, y: 540 }], doors: [{ color: 'red', x: 2000 }] };
  assert.equal(errs(door), '');
  const out: Level = { ...door, gems: [{ color: 'red', x: 500, y: 100 }] }; // way up in the sky
  assert.match(errs(out), /red gem at \(500, 100\)|never opens/);
  const closed = { ...good(), doors: [{ color: 'red', x: 2000 }], gems: [{ color: 'red', x: 3000, y: 600 }] };
  assert.match(errs(closed), /must be before its door/);
});

test('generated levels have extra rules: size, theme, no car, an exit on the ground, sane counts', () => {
  assert.match(errs({ ...good(), width: 2000 }), /width must be/);
  assert.match(errs({ ...good(), theme: 3 }), /theme/);
  assert.match(errs({ ...good(), exit: undefined }), /needs an exit/);
  assert.match(errs({ ...good(), car: { x: 100, y: 100 } }), /never have the car/);
  assert.match(errs({ ...good(), sparkles: 500 }), /too many sparkles/);
  assert.match(errs({ ...good(), signs: [{ x: 10, y: 10, text: 'x'.repeat(200) }] }), /sign is longer/);
  assert.match(errs({ ...good(), clouds: [{ x: 500, y: -9000 }] }), /off screen/);
  // the same level is fine as a hand-made one
  assert.equal(validateLevel({ ...good(), width: 2000, exit: { x: 1900 }, groundGaps: [], flags: [900], bridges: undefined }, {}).ok, true);
});
