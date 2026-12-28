import test from 'node:test';
import assert from 'node:assert/strict';
import { critterAt, isBop, joined, moverAt, moverVelocity, pingPong } from './paths.ts';

const near = (a: number, b: number, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);

test('pingPong goes 0 to 1 and back', () => {
  near(pingPong(0, 2), 0);
  near(pingPong(1, 2), 0.5);
  near(pingPong(2, 2), 1);
  near(pingPong(3, 2), 0.5);
  near(pingPong(4, 2), 0);
  near(pingPong(-1, 2), 0.5);
});

test('a moving platform stays on its path and returns', () => {
  const m = { x: 100, y: 300, dx: 200, dy: 0, speed: 100 }; // 2s each way
  assert.deepEqual(moverAt(m, 0), { x: 100, y: 300 });
  near(moverAt(m, 2).x, 300);
  near(moverAt(m, 4).x, 100);
  for (let t = 0; t < 10; t += 0.37) {
    const p = moverAt(m, t);
    assert.ok(p.x >= 100 - 1e-9 && p.x <= 300 + 1e-9 && p.y === 300);
  }
});

test('a vertical platform and a platform that does not move', () => {
  near(moverAt({ x: 0, y: 500, dy: -200, speed: 100 }, 2).y, 300);
  assert.deepEqual(moverAt({ x: 5, y: 6 }, 3), { x: 5, y: 6 });
});

test('phase offsets platforms so a pair is not in step', () => {
  const a = moverAt({ x: 0, y: 0, dx: 100, speed: 100 }, 0);
  const b = moverAt({ x: 0, y: 0, dx: 100, speed: 100, phase: 1 }, 0);
  assert.notEqual(a.x, b.x);
});

test('a critter patrols x±range and faces the way it walks', () => {
  const c = { x: 500, range: 100, speed: 100 }; // 2s each way
  near(critterAt(c, 0).x, 400);
  assert.equal(critterAt(c, 0.5).dir, 1);
  near(critterAt(c, 2).x, 600);
  assert.equal(critterAt(c, 2.5).dir, -1);
  for (let t = 0; t < 20; t += 0.3) {
    const x = critterAt(c, t).x;
    assert.ok(x >= 400 - 1e-9 && x <= 600 + 1e-9);
  }
});

test('landing on top is a bop, running into the side is not', () => {
  assert.equal(isBop(300, 200, 310, 50), true); // falling, feet near the top
  assert.equal(isBop(360, 200, 310, 50), false); // feet far below the top: a side hit
  assert.equal(isBop(300, -50, 310, 50), false); // rising
});

test('platform velocity matches its path: still at the turns, never faster than the path allows', () => {
  const m = { x: 0, y: 0, dx: 200, speed: 100 };
  near(moverVelocity(m, 0).x, 0, 1e-3);
  near(moverVelocity(m, 2).x, 0, 1e-3);
  for (let t = 0; t < 8; t += 0.1) assert.ok(Math.abs(moverVelocity(m, t).x) <= 160, 'eased speed stays near speed');
  assert.ok(moverVelocity(m, 1).x > 100);
  assert.ok(moverVelocity(m, 3).x < -100);
});

test('moverDrive snaps when far off the path and clamps the pull otherwise', async () => {
  const { moverDrive } = await import('./paths.ts');
  const m = { x: 100, y: 100, dx: 200, dy: 0, speed: 50 };
  const at = moverAt(m, 3);
  const far = moverDrive(m, 3, at.x + 500, at.y);
  assert.equal(far.snap, true);
  assert.equal(far.x, at.x);
  const near = moverDrive(m, 3, at.x - 20, at.y);
  const v = moverVelocity(m, 3);
  assert.equal(near.snap, false);
  assert.ok(Math.abs(near.vx - v.x) <= 60 + 1e-9);
});

test('lava holes side by side are one pool', () => {
  assert.deepEqual(joined([7, 8, 15, 16, 17, 24]), [[7, 2], [15, 3], [24, 1]]);
  assert.deepEqual(joined([9, 8, 8]), [[8, 2]]);
  assert.deepEqual(joined([]), []);
});
