import test from 'node:test';
import assert from 'node:assert/strict';
import { befriendDragon, friendlyDragons, PROGRESS_KEY, clampLevel, levelTitle, loadLevel, migrateLevels, nextLevel, saveBest, saveLevel } from './progress.ts';

const fake = (init: Record<string, string> = {}) => {
  const m = { ...init };
  return { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => void (m[k] = v), m };
};

test('clampLevel keeps levels in range and survives junk', () => {
  assert.equal(clampLevel(3, 5), 3);
  assert.equal(clampLevel(9, 5), 4);
  assert.equal(clampLevel(-2, 5), 0);
  assert.equal(clampLevel('abc', 5), 0);
  assert.equal(clampLevel(null, 5), 0);
  assert.equal(clampLevel(2.7, 5), 2);
});

test('save and load round-trip, and a missing value starts at level 1', () => {
  const s = fake();
  assert.equal(loadLevel(s, 5), 0);
  saveLevel(s, 3);
  assert.equal(s.m[PROGRESS_KEY], '3');
  assert.equal(loadLevel(s, 5), 3);
  assert.equal(loadLevel(undefined, 5), 0);
});

test('storage that throws is ignored', () => {
  const bad = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } };
  assert.equal(loadLevel(bad, 5), 0);
  assert.doesNotThrow(() => saveLevel(bad, 2));
});

test('nextLevel stops at the last level, where the car waits', () => {
  assert.equal(nextLevel(0, 5), 1);
  assert.equal(nextLevel(3, 5), 4);
  assert.equal(nextLevel(4, 5), null);
});

test('levelTitle reads aloud', () => {
  assert.equal(levelTitle(2, 'Deep Jungle'), 'Level 3: Deep Jungle');
});

test('a save from before the caves still opens at the car, and is moved only once', () => {
  const s = fake({ [PROGRESS_KEY]: '4' });
  migrateLevels(s, 8);
  assert.equal(loadLevel(s, 8), 7);
  const inCave = fake({ [PROGRESS_KEY]: '2' });
  migrateLevels(inCave, 8);
  assert.equal(loadLevel(inCave, 8), 2, 'not at the car yet: stays put');
  saveLevel(inCave, 4);
  migrateLevels(inCave, 8);
  assert.equal(loadLevel(inCave, 8), 4, 'the first cave is not mistaken for the old last level');
  const fresh = fake();
  migrateLevels(fresh, 8);
  assert.equal(loadLevel(fresh, 8), 0);
  assert.doesNotThrow(() => migrateLevels(undefined, 8));
});

test('going back to an earlier level keeps the furthest one', () => {
  const s = fake({ [PROGRESS_KEY]: '7' });
  saveBest(s, 4, 8);
  assert.equal(loadLevel(s, 8), 7);
  saveBest(s, 2, 8);
  assert.equal(loadLevel(s, 8), 7);
  const t = fake();
  saveBest(t, 3, 8);
  assert.equal(loadLevel(t, 8), 3);
});

test('a save from the eight-level game still opens at the car once there is a desert', () => {
  const s = fake({ [PROGRESS_KEY]: '7', 'dhg.levelLayout': '2' });
  migrateLevels(s, 9);
  assert.equal(loadLevel(s, 9), 8);
  const cave = fake({ [PROGRESS_KEY]: '5', 'dhg.levelLayout': '2' });
  migrateLevels(cave, 9);
  assert.equal(loadLevel(cave, 9), 5);
  saveLevel(cave, 7);
  migrateLevels(cave, 9);
  assert.equal(loadLevel(cave, 9), 7, 'reaching the desert is not mistaken for the car');
});

test('a dragon stays your friend, and junk in storage is ignored', () => {
  const s = fake();
  assert.deepEqual(friendlyDragons(s), []);
  befriendDragon(s, 'Mossy');
  befriendDragon(s, 'Mossy');
  befriendDragon(s, 'Cinder');
  assert.deepEqual(friendlyDragons(s), ['Mossy', 'Cinder']);
  assert.deepEqual(friendlyDragons(fake({ 'dhg.dragons': '{oops' })), []);
  assert.deepEqual(friendlyDragons(undefined), []);
});
