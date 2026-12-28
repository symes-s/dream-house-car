import assert from 'node:assert/strict';
import test from 'node:test';
import { STOP, dip, pace, stopping, wobble } from './river-stop.ts';

test('the river stops once in every turn, never twice close together, and never keeps you waiting long', () => {
  const starts: number[] = [], from = 1.798e9;
  for (let s = from, was = false; s < from + STOP.every * 60; s += 0.25) {
    const now = stopping(s * 1000) !== undefined;
    if (now && !was) starts.push(s);
    was = now;
  }
  assert.ok(Math.abs(starts.length - 60) <= 1, `${starts.length}`);
  const gaps = starts.slice(1).map((s, i) => s - starts[i]);
  assert.ok(Math.min(...gaps) > 24 && Math.max(...gaps) < 160, `${Math.min(...gaps)} to ${Math.max(...gaps)}`);
  assert.ok(new Set(gaps.map((g) => Math.round(g / 10))).size > 4, 'you cannot guess when');
});

test('it slows down, you go in once the water is still, you are only under for a moment, and you are back before it flows', () => {
  assert.deepEqual([pace(undefined), dip(undefined), wobble(undefined)], [1, 0, 0]);
  let under = 0;
  for (let t = 0.02; t < STOP.end; t += 0.02) {
    assert.ok(Math.abs(pace(t) - pace(t - 0.02)) < 0.03, 'never a jerk');
    if (dip(t) > 0) assert.equal(pace(t), 0);
    if (dip(t) > 0.5) under += 0.02;
  }
  assert.ok(under > 1 && under < 3, `${under}`);
  assert.ok(pace(0) === 1 && pace(STOP.end) === 1 && dip(STOP.end) === 0);
});
