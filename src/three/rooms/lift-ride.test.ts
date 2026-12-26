import test from 'node:test';
import assert from 'node:assert/strict';
import { rideSeconds, rideSteps } from './lift-ride-math.ts';

test('a ride is never instant and gets longer with more floors', () => {
  assert.ok(Math.abs(rideSeconds(0, 1) - 2.3) < 1e-9);
  assert.ok(Math.abs(rideSeconds(0, 3) - 3.7) < 1e-9);
  assert.ok(Math.abs(rideSeconds(2, 2) - 1.6) < 1e-9);
  assert.equal(rideSeconds(5, 2), rideSeconds(2, 5));
});

test('the counter shows every floor on the way, ending on the floor you asked for', () => {
  assert.deepEqual(rideSteps(0, 3), [1, 2, 3]);
  assert.deepEqual(rideSteps(3, 1), [2, 1]);
  assert.deepEqual(rideSteps(2, 2), []);
});
