import test from 'node:test';
import assert from 'node:assert/strict';
import { DRAGON, DRAGON_GATE_H, DRAGON_THING, DRAGON_HEARTS, dragonAt, EAGLE, eagleAt, fireBox, flameAt, flamesOut, ridden, touches } from './creatures.ts';
import { GROUND_TOP, PHYSICS } from './physics.ts';
import { MAX_THINGS } from './net/keys.ts';

const eagle = { x: 1000, y: 330, range: 300 };
const cycle = EAGLE.glide + EAGLE.warn + EAGLE.swoop;

test('an eagle always warns before it swoops, and the shadow is where it really comes down', () => {
  for (let turn = 0; turn < 5; turn++) {
    const warn = eagleAt(eagle, turn * cycle + EAGLE.glide + 0.1);
    assert.equal(warn.mood, 'warn');
    assert.equal(warn.y, eagle.y, 'still up high while it warns');
    const low = eagleAt(eagle, turn * cycle + EAGLE.glide + EAGLE.warn + EAGLE.swoop / 2);
    assert.equal(low.mood, 'swoop');
    assert.ok(Math.abs(low.y - (eagle.y + EAGLE.dive)) < 1);
    assert.ok(Math.abs(low.x - warn.low.x) < 1, 'the shadow did not lie');
  }
});

test('an eagle never jumps about: it glides smoothly and stays in its patch', () => {
  let last = eagleAt(eagle, 0);
  for (let t = 0; t < 40; t += 1 / 60) {
    const now = eagleAt(eagle, t);
    assert.ok(Math.hypot(now.x - last.x, now.y - last.y) < 14, `smooth at ${t}`);
    assert.ok(Math.abs(now.x - eagle.x) <= eagle.range + 0.01);
    last = now;
  }
});

const dragon = { name: 'Test', x: 2000, range: 120, gate: 2500 };
test('a dragon strolls, puffs, breathes fire, then is out of puff, and stands still for all but the first', () => {
  const seen: string[] = [];
  let last = dragonAt(dragon, 0);
  for (let t = 0; t < 60; t += 1 / 60) {
    const now = dragonAt(dragon, t);
    if (seen.at(-1) !== now.mood) seen.push(now.mood);
    assert.ok(Math.abs(now.x - last.x) < 3, `smooth at ${t}`);
    if (now.mood !== 'stroll' && last.mood !== 'stroll') assert.ok(Math.abs(now.x - last.x) < 1e-6);
    assert.ok(Math.abs(now.x - dragon.x) <= dragon.range);
    last = now;
  }
  assert.deepEqual(seen.slice(0, 5), ['stroll', 'puff', 'fire', 'tired', 'stroll']);
  assert.ok(DRAGON.puff >= 1, 'time to get out of the way');
});

test('fire can be jumped over, and does not reach behind the dragon', () => {
  const f = fireBox(2000, GROUND_TOP, 1);
  const you = (x: number, feet: number) => ({ x1: x - 18, x2: x + 18, y1: feet - 90, y2: feet });
  assert.ok(touches(f, you(2200, GROUND_TOP)));
  assert.ok(!touches(f, you(1900, GROUND_TOP)));
  const rise = PHYSICS.jump ** 2 / (2 * PHYSICS.gravity);
  assert.ok(!touches(f, you(2200, GROUND_TOP - rise)), 'one jump clears it');
  assert.deepEqual(fireBox(2000, 600, -1), { x1: 1585, x2: 1915, y1: 495, y2: 600 });
});

test('a ride is faster and jumps further, but never over the dragon gate', () => {
  const r = ridden(PHYSICS);
  assert.ok(r.speed > PHYSICS.speed * 1.5 && r.jump > PHYSICS.jump);
  const rise = (r.jump ** 2 + r.airJumps * r.airJumpPower ** 2) / (2 * PHYSICS.gravity);
  assert.ok(rise + 300 < DRAGON_GATE_H);
  assert.ok(rise < 520, 'nor over a gem door');
});

test('a dragon’s hearts fit in the shared world', () => assert.ok(DRAGON_THING + DRAGON_HEARTS <= MAX_THINGS));

test('the flames you see fill the place that burns, and are never missing while it does', () => {
  const box = fireBox(0, 0, 1), puffs = Array.from({ length: 101 }, (_, i) => flameAt(i / 100));
  assert.ok(puffs[0].out + puffs[0].r > 142 && puffs[0].up > 100, 'they start at its mouth');
  for (let x = 210; x <= box.x2; x += 5) {
    const top = Math.max(...puffs.map((p) => p.up + Math.sqrt(Math.max(0, p.r ** 2 - (p.out - x) ** 2))));
    assert.ok(top > 60 && top < -box.y1 + 25, `at ${x} they are ${top} high`);
  }
  assert.ok(puffs.every((p) => p.out + p.r < box.x2 + 25));
  for (let t = 0; t < 30; t += 0.02) {
    const now = dragonAt(dragon, t), out = flamesOut(now);
    if (now.mood === 'fire') assert.deepEqual(out, { from: 0, to: 1 });
    if (now.mood === 'stroll') assert.equal(out, undefined);
    assert.ok(now.into >= -1e-9 && now.into <= DRAGON[now.mood] + 1e-9);
  }
});
