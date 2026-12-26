import test from 'node:test';
import assert from 'node:assert/strict';
import { newBody, stepKart, forwardSpeed, speedOf, type KartStats } from './kart.ts';

const stats: KartStats = { topSpeed: 28, accel: 16, grip: 6, turn: 2.1, boostPower: 12, boostTime: 2 };
const go = { steer: 0, throttle: 1, brake: 0, item: false };

test('accelerates to top speed, no further', () => {
  const k = newBody(0, 0, 0);
  for (let i = 0; i < 600; i++) stepKart(k, go, stats, true, 1 / 60);
  assert.ok(Math.abs(forwardSpeed(k) - 28) < 0.5);
  assert.ok(k.z > 100 && Math.abs(k.x) < 0.01);
});

test('grass is slower', () => {
  const k = newBody(0, 0, 0);
  for (let i = 0; i < 600; i++) stepKart(k, go, stats, false, 1 / 60);
  assert.ok(speedOf(k) < 15.5);
});

test('steering right turns right (toward -x when facing +z)', () => {
  const k = newBody(0, 0, 0);
  for (let i = 0; i < 60; i++) stepKart(k, go, stats, true, 1 / 60);
  for (let i = 0; i < 60; i++) stepKart(k, { ...go, steer: 1 }, stats, true, 1 / 60);
  assert.ok(k.x < -1 && k.h < 0);
});

test('cannot steer while stopped', () => {
  const k = newBody(0, 0, 0);
  for (let i = 0; i < 60; i++) stepKart(k, { ...go, throttle: 0, steer: 1 }, stats, true, 1 / 60);
  assert.equal(k.h, 0);
});

test('boost beats top speed, then fades', () => {
  const k = newBody(0, 0, 0);
  for (let i = 0; i < 300; i++) stepKart(k, go, stats, true, 1 / 60);
  k.boost = 2;
  for (let i = 0; i < 90; i++) stepKart(k, go, stats, true, 1 / 60);
  assert.ok(forwardSpeed(k) > 33);
  for (let i = 0; i < 240; i++) stepKart(k, go, stats, true, 1 / 60);
  assert.ok(forwardSpeed(k) < 29);
});

test('spin-out kills control and slows you', () => {
  const k = newBody(0, 0, 0);
  for (let i = 0; i < 300; i++) stepKart(k, go, stats, true, 1 / 60);
  const before = forwardSpeed(k);
  k.spin = 1.3;
  for (let i = 0; i < 40; i++) stepKart(k, { ...go, steer: 1 }, stats, true, 1 / 60);
  assert.ok(forwardSpeed(k) < before * 0.4);
  assert.equal(k.h, 0);
});

test('brake stops, then reverses a little', () => {
  const k = newBody(0, 0, 0);
  for (let i = 0; i < 300; i++) stepKart(k, go, stats, true, 1 / 60);
  for (let i = 0; i < 300; i++) stepKart(k, { ...go, throttle: 0, brake: 1 }, stats, true, 1 / 60);
  assert.ok(forwardSpeed(k) <= 0 && forwardSpeed(k) >= -7.01);
});

test('better grip means less slide', () => {
  const slide = (grip: number) => {
    const k = newBody(0, 0, 0);
    const s = { ...stats, grip };
    for (let i = 0; i < 200; i++) stepKart(k, go, s, true, 1 / 60);
    for (let i = 0; i < 30; i++) stepKart(k, { ...go, steer: 1 }, s, true, 1 / 60);
    const sx = Math.cos(k.h), sz = -Math.sin(k.h);
    return Math.abs(k.vx * sx + k.vz * sz);
  };
  assert.ok(slide(10) < slide(3));
});
