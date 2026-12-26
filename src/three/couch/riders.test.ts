import test from 'node:test';
import assert from 'node:assert/strict';
import { riderAvatar } from './riders.ts';

test('rider avatars are valid, repeatable and varied', () => {
  const a = riderAvatar(1, 'Pip');
  assert.deepEqual(a, riderAvatar(1, 'Pip'));
  assert.equal(a.name, 'Pip');
  const looks = new Set([1, 2, 3, 4, 5].map((i) => JSON.stringify({ ...riderAvatar(i, 'x') })));
  assert.equal(looks.size, 5);
});
