import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack, pointAt, project } from './track.ts';
import { TRACKS } from './tracks-data.ts';
import { shapeSteer, wheelToSteer, wheelDrag, springBack, rampSteer, blendAssist, WHEEL_MAX, DEAD_ZONE } from './steering.ts';
import { arrowAngle, hintFor, isWrongWay, newGuide, respawnPose, stepGuide, stepOffRoad } from './guidance.ts';
import { stepKart, newBody, type KartStats } from './kart.ts';

const track = buildTrack(TRACKS[0]);
const stats: KartStats = { topSpeed: 28, accel: 16, grip: 6, turn: 2.1, boostPower: 12, boostTime: 2 };

test('steer: dead zone, monotone, gentle in the middle, full at the ends', () => {
  assert.equal(shapeSteer(0), 0);
  assert.equal(shapeSteer(DEAD_ZONE * 0.9), 0);
  assert.equal(shapeSteer(-DEAD_ZONE * 0.9), 0);
  assert.ok(shapeSteer(0.5) < 0.5 && shapeSteer(0.5) > 0.15);
  assert.ok(Math.abs(shapeSteer(1) - 1) < 1e-9);
  assert.equal(shapeSteer(5), 1);
  assert.equal(shapeSteer(-0.4), -shapeSteer(0.4));
  let prev = -1;
  for (let i = -20; i <= 20; i++) { const s = shapeSteer(i / 20); assert.ok(s >= prev); prev = s; }
});

test('wheel angle maps proportionally: quarter turn = full lock', () => {
  assert.equal(wheelToSteer(0), 0);
  assert.ok(Math.abs(wheelToSteer(WHEEL_MAX) - 1) < 1e-9);
  const a = wheelToSteer(WHEEL_MAX * 0.25), b = wheelToSteer(WHEEL_MAX * 0.5), c = wheelToSteer(WHEEL_MAX * 0.75);
  assert.ok(0 < a && a < b && b < c && c < 1);
  assert.equal(wheelToSteer(-WHEEL_MAX * 0.5), -b);
});

test('touch: wheel turns by the thumb swing; first outside-radius point is only the reference', () => {
  let d = wheelDrag({ angle: 0, prev: null }, 100, 0); // grab at the right edge
  assert.equal(d.angle, 0);
  d = wheelDrag(d, 0, 100); // swing a quarter turn clockwise on screen (right -> down)
  assert.ok(Math.abs(d.angle - Math.PI / 2) < 1e-9);
  d = wheelDrag(d, -100, 0); // keep circling: clamped at full lock, never flips sign
  assert.equal(d.angle, WHEEL_MAX);
  d = wheelDrag(d, 0, -100);
  assert.equal(d.angle, WHEEL_MAX);
});

test('centre grab does not snap the wheel; the reference is set once the thumb leaves the dead radius', () => {
  let d = wheelDrag({ angle: 0, prev: null }, 3, -2);
  assert.equal(d.prev, null);
  d = wheelDrag(d, -4, 5);
  assert.deepEqual(d, { angle: 0, prev: null });
  d = wheelDrag(d, 0, -60);
  assert.equal(d.angle, 0);
  assert.notEqual(d.prev, null);
  d = wheelDrag(d, 60, 0); // quarter turn clockwise
  assert.ok(Math.abs(d.angle - Math.PI / 2) < 1e-9);
});

test('circling past 180 degrees cannot flip from full right to full left', () => {
  let d = wheelDrag({ angle: 0, prev: null }, 100, 0);
  let worst = 0;
  for (let deg = 5; deg <= 540; deg += 5) {
    const a = (deg * Math.PI) / 180;
    d = wheelDrag(d, 100 * Math.cos(a), 100 * Math.sin(a));
    assert.ok(d.angle >= 0, `flipped at ${deg}`);
    worst = Math.max(worst, d.angle);
  }
  assert.equal(worst, WHEEL_MAX);
});

test('wheel springs back to zero', () => {
  let a = 1.2;
  for (let i = 0; i < 60; i++) a = springBack(a, 1 / 60);
  assert.equal(a, 0);
});

test('keyboard ramps smoothly, not in one step, and releases smoothly', () => {
  let s = 0;
  s = rampSteer(s, 1, 1 / 60);
  assert.ok(s > 0 && s < 0.2);
  for (let i = 0; i < 40; i++) s = rampSteer(s, 1, 1 / 60);
  assert.equal(s, 1);
  s = rampSteer(s, 0, 1 / 60);
  assert.ok(s > 0.8 && s < 1);
  for (let i = 0; i < 40; i++) s = rampSteer(s, 0, 1 / 60);
  assert.equal(s, 0);
});

test('assist only fills in when not steering and fades out', () => {
  assert.equal(blendAssist(0, 0.5), 0.5);
  assert.equal(blendAssist(0.04, -0.5), -0.5);
  assert.ok(blendAssist(0.1, 0.5) < 0.1 + 0.5 && blendAssist(0.1, 0.5) > 0.1);
  assert.ok(blendAssist(-0.2, 0.9) < 0, 'assist must never steer against the player');
  assert.equal(blendAssist(-0.2, 0.9), -0.2);
  assert.equal(blendAssist(0.06, -1), 0.06);
  assert.equal(blendAssist(0.4, 0.5), 0.4);
  assert.equal(blendAssist(-0.8, 0.9), -0.8);
});

test('kart turns in proportion to an analogue steer value, and is deterministic', () => {
  const run = (steer: number) => {
    const k = newBody(0, 0, 0);
    for (let i = 0; i < 60; i++) stepKart(k, { steer: 0, throttle: 1, brake: 0, item: false }, stats, true, 1 / 60);
    const h0 = k.h;
    for (let i = 0; i < 30; i++) stepKart(k, { steer, throttle: 1, brake: 0, item: false }, stats, true, 1 / 60);
    return h0 - k.h;
  };
  const q = run(0.25), h = run(0.5), f = run(1);
  assert.ok(0 < q && q < h && h < f);
  assert.ok(Math.abs(h / f - 0.5) < 0.05);
  assert.equal(run(0.37), run(0.37));
});

test('wrong way: more than 100 degrees off the track, and only while moving', () => {
  const p = pointAt(track, 50);
  const h = Math.atan2(p.tx, p.tz);
  assert.equal(isWrongWay(h, p.tx, p.tz, 20), false);
  assert.equal(isWrongWay(h + 1.2, p.tx, p.tz, 20), false); // 69deg
  assert.equal(isWrongWay(h + Math.PI * 0.6, p.tx, p.tz, 20), true); // 108deg
  assert.equal(isWrongWay(h - Math.PI, p.tx, p.tz, 20), true);
  assert.equal(isWrongWay(h + Math.PI, p.tx, p.tz, 0.5), false); // parked
});

test('off-road timer counts on grass and resets on the road; hint after 0.7 s', () => {
  let t = 0;
  for (let i = 0; i < 30; i++) t = stepOffRoad(t, false, 1 / 60);
  assert.ok(Math.abs(t - 0.5) < 1e-9);
  assert.equal(hintFor({ off: t, wrong: 0 }), 'none');
  for (let i = 0; i < 20; i++) t = stepOffRoad(t, false, 1 / 60);
  assert.equal(hintFor({ off: t, wrong: 0 }), 'grass');
  assert.equal(stepOffRoad(t, true, 1 / 60), 0);
  assert.equal(hintFor({ off: 0, wrong: 1 }), 'wrong');
  assert.equal(hintFor({ off: 2, wrong: 1 }), 'grass');
});

test('stepGuide flags a kart driving backwards along the road', () => {
  const p = pointAt(track, 80);
  const back = Math.atan2(-p.tx, -p.tz);
  const kart = { x: p.x, z: p.z, h: back, vx: -p.tx * 15, vz: -p.tz * 15, hint: project(track, p.x, p.z).index };
  let g = newGuide();
  for (let i = 0; i < 40; i++) g = stepGuide(g, track, kart, true, 1 / 60);
  assert.equal(hintFor(g), 'wrong');
  const fwd = { ...kart, h: Math.atan2(p.tx, p.tz), vx: p.tx * 15, vz: p.tz * 15 };
  g = stepGuide(g, track, fwd, true, 1 / 60);
  assert.equal(hintFor(g), 'none');
});

test('arrow points toward the road: left of the camera is a negative (anticlockwise) angle', () => {
  const p = pointAt(track, 120);
  const camH = Math.atan2(p.tx, p.tz);
  // on the road, camera along it: straight up (near zero on a straight)
  assert.ok(Math.abs(arrowAngle(track, p.x, p.z, camH)) < 0.5);
  // +lateral is the road's right-hand side (travel direction): stand there and the road is to your left
  const off = pointAt(track, 120, 40);
  const a = arrowAngle(track, off.x, off.z, camH);
  assert.ok(a < -0.8, `expected anticlockwise (left) arrow, got ${a}`);
  const off2 = pointAt(track, 120, -40);
  assert.ok(arrowAngle(track, off2.x, off2.z, camH) > 0.8);
  // facing away from the road (camera turned round): arrow points back the other way, roughly down
  assert.ok(Math.abs(arrowAngle(track, p.x, p.z, camH + Math.PI)) > 2.6);
});

test('respawn lands on the road facing along it', () => {
  const off = pointAt(track, 200, 60);
  const r = respawnPose(track, off.x, off.z);
  const pr = project(track, r.x, r.z);
  assert.ok(Math.abs(pr.lateral) < 1);
  const q = pointAt(track, pr.s);
  assert.equal(isWrongWay(r.h, q.tx, q.tz, 20), false);
});
