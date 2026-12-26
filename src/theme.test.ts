import test from 'node:test';
import assert from 'node:assert/strict';
import { hashString, lookFor, rng, scatterDecor } from './theme.ts';

test('lookFor steps from meadow to alien as the theme rises', () => {
  assert.deepEqual([0, 0.3, 0.6, 0.8, 1].map(lookFor), ['meadow', 'edge', 'deep', 'ruins', 'alien']);
  assert.equal(lookFor(undefined), 'meadow');
});

test('the meadow has no foliage and the jungle gets denser', () => {
  assert.equal(scatterDecor(0, 4000, 1).length, 0);
  const a = scatterDecor(0.3, 5000, 7).length;
  const b = scatterDecor(0.6, 5000, 7).length;
  const c = scatterDecor(1, 5000, 7).length;
  assert.ok(a > 3 && a < b && b < c, `${a} < ${b} < ${c}`);
});

test('scatter is repeatable and skips holes in the ground', () => {
  const gaps = [3, 4, 5];
  const one = scatterDecor(0.6, 5000, hashString('x'), gaps);
  assert.deepEqual(one, scatterDecor(0.6, 5000, hashString('x'), gaps));
  for (const d of one) assert.ok(!gaps.includes(Math.floor(d.x / 200)));
});

test('rng stays in 0..1', () => {
  const r = rng(5);
  for (let i = 0; i < 100; i++) { const v = r(); assert.ok(v >= 0 && v < 1); }
});
