import test from 'node:test';
import assert from 'node:assert/strict';
import { elsewhereNotes, EXTRA_BASE, MAX_EXTRA, MAX_LEVELS, parseThingKey, sameLevel, thingKey, thingsOnLevel } from './keys.ts';

test('keys round-trip and junk is rejected', () => {
  assert.equal(thingKey(2, 7), '2:7');
  assert.deepEqual(parseThingKey('2:7'), { level: 2, i: 7 });
  assert.equal(parseThingKey('7'), null);
  assert.equal(parseThingKey('a:b'), null);
});

test('sparkles are per level: the same number on two levels is two sparkles', () => {
  const keys = ['0:3', '1:3', '1:5', '4:0'];
  assert.deepEqual(thingsOnLevel(keys, 1), [3, 5]);
  assert.deepEqual(thingsOnLevel(keys, 0), [3]);
  assert.deepEqual(thingsOnLevel(keys, 2), []);
});

test('friends on the same level are shown, others are not', () => {
  const fs = [{ n: 'A', level: 1 }, { n: 'B', level: 2 }, { n: 'C', level: 1 }];
  assert.deepEqual(sameLevel(fs, 1).map((f) => f.n), ['A', 'C']);
  assert.deepEqual(sameLevel(fs, 4), []);
});

test('a note says where friends on other levels are', () => {
  const notes = elsewhereNotes([
    { name: 'Mia', level: 2, mode: 'walk' },
    { name: 'Zed', level: 0, mode: 'walk' },
    { name: 'Kit', level: 3, mode: 'inside' },
  ], 0);
  assert.deepEqual(notes, ['Mia is on Level 3']);
});

test('a friend on the hidden route gets a friendly note', () => {
  assert.deepEqual(elsewhereNotes([{ name: 'Mia', level: 5, mode: 'walk' }], 0, 5), ['Mia found a hidden way!']);
});

test('generated adventures live above the main and secret levels and fit the server limit', () => {
  assert.ok(EXTRA_BASE > 5, 'clear of levels 0-5');
  assert.equal(MAX_LEVELS, EXTRA_BASE + MAX_EXTRA);
  assert.deepEqual(elsewhereNotes([{ name: 'Mia', level: EXTRA_BASE + 2, mode: 'walk' }], 0, 5), ['Mia is on a new adventure!']);
  assert.equal(thingKey(MAX_LEVELS - 1, 3), `${MAX_LEVELS - 1}:3`);
});
