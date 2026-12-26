import test from 'node:test';
import assert from 'node:assert/strict';
import { adventureIndex, adventureStates, isAdventureIndex, loadFinished, parseExtra, parseFinished, saveFinished } from './extra-levels.ts';
import { EXTRA_BASE, MAX_EXTRA, MAX_LEVELS } from './net/keys.ts';
import { fakeAsk } from '../server/level-forge.ts';

const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

test('the open adventure is the first unfinished one in slot order; the rest stay locked', () => {
  const none = new Set<number>();
  assert.deepEqual(adventureStates([0, 1, 2], none, false), ['locked', 'locked', 'locked']);
  assert.deepEqual(adventureStates([0, 1, 2], none, true), ['open', 'locked', 'locked']);
  assert.deepEqual(adventureStates([0, 1, 2], new Set([0]), true), ['done', 'open', 'locked']);
  assert.deepEqual(adventureStates([0, 1, 2], new Set([0, 1, 2]), true), ['done', 'done', 'done']);
  assert.deepEqual(adventureStates([0, 2], new Set([0]), true), ['done', 'open'], 'slot 1 was skipped: the next present slot opens');
  assert.deepEqual(adventureStates([2, 5], new Set([5]), true), ['open', 'done'], 'finishing a later one never hides an earlier unfinished one');
  assert.deepEqual(adventureStates([], none, true), []);
});

test('progress is a set of slots that only grows, and survives junk and no storage', () => {
  const s = store();
  const slots = [0, 1, 2];
  assert.equal(loadFinished(s, slots).size, 0);
  assert.deepEqual([...saveFinished(s, 0, slots)], [0]);
  assert.deepEqual([...saveFinished(s, 2, slots)].sort(), [0, 2]);
  assert.deepEqual([...saveFinished(s, 0, slots)].sort(), [0, 2], 'replaying does not lock anything');
  assert.equal(s.getItem('dhg.adventures'), '[0,2]');
  s.setItem('dhg.adventures', 'banana');
  assert.equal(loadFinished(s, slots).size, 0);
  assert.equal(loadFinished(undefined, slots).size, 0);
  assert.deepEqual([...saveFinished(undefined, 1, slots)], [1]);
});

test('an old count is migrated to the first N current slots, then saved as slots', () => {
  const s = store();
  s.setItem('dhg.adventures', '2');
  assert.deepEqual([...loadFinished(s, [3, 1, 7])].sort(), [1, 3]);
  assert.equal(s.getItem('dhg.adventures'), '[1,3]');
  assert.deepEqual([...parseFinished(5, [0, 1])], [0, 1]);
  assert.deepEqual([...parseFinished('[0, "x", 2.5, 4]', [])], [0, 4]);
  assert.equal(parseFinished(undefined, [0]).size, 0);
});

test('level indices sit above the hidden way and inside the multiplayer limit', () => {
  assert.equal(adventureIndex(0), EXTRA_BASE);
  assert.ok(isAdventureIndex(EXTRA_BASE) && isAdventureIndex(MAX_LEVELS - 1));
  assert.ok(!isAdventureIndex(5) && !isAdventureIndex(MAX_LEVELS));
  assert.equal(adventureIndex(MAX_EXTRA - 1), MAX_LEVELS - 1);
});

test('parseExtra keeps good levels in slot order and drops broken ones', async () => {
  const level = JSON.parse((await fakeAsk()('', [], 1)).text).level;
  const got = parseExtra({ levels: [
    { id: 'g3', slot: 2, name: 'Three', teaser: 't3', level },
    { id: 'g1', slot: 0, name: 'One', teaser: 't1', level },
    { id: 'g2', slot: 1, name: 'Bad', teaser: '', level: { name: 'x', lasers: true } },
    { id: 'g1', slot: 0, name: 'Dupe', teaser: '', level },
    { id: 'g50', slot: 49, name: 'Too far', teaser: '', level },
  ] });
  assert.deepEqual(got.map((a) => a.id), ['g1', 'g3']);
  assert.deepEqual(parseExtra(null), []);
  assert.deepEqual(parseExtra({ levels: 'x' }), []);
});
