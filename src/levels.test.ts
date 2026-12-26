// Engine-owned (not synced from the game: the game's own version tests ITS levels).
// Every level in content/ must be well formed and beatable; add your own checks below.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { levels, secretLevels } from '../content/levels.ts';
import { validateLevel } from './levels/validate.ts';
import { easyErrors } from './levels/easy.ts';
import { walkLevel } from './levels/walk.ts';

test('there is at least one level, and the last one has the car', () => {
  assert.ok(levels.length >= 1);
  assert.ok(levels.at(-1)!.car, 'the last level needs a `car`');
});

test('a PERSON can finish every level: one jump, one flap, sloppy timing, and nowhere to be stuck for good', () => {
  for (const l of [...levels, ...secretLevels]) {
    assert.deepEqual(easyErrors(l), [], l.name);
    assert.deepEqual(walkLevel(l).traps, [], l.name);
  }
});

test('every level and secret level passes the validator', () => {
  for (const l of [...levels, ...secretLevels]) assert.deepEqual(validateLevel(l).errors, [], l.name);
});
