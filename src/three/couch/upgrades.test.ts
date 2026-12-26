import test from 'node:test';
import assert from 'node:assert/strict';
import { recordRace, buyUpgrade, chooseColour, freshSave, loadSave, writeSave, reward, statsFor, upgradeCost, MAX_LEVEL, isUnlocked, BODY_COLOURS } from './upgrades.ts';

test('cannot buy without sparkles; buying spends them and levels up', () => {
  let s = freshSave();
  assert.deepEqual(buyUpgrade(s, 'engine'), { ok: false, reason: 'poor' });
  s = { ...s, coins: 100 };
  const r = buyUpgrade(s, 'engine');
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.save.levels.engine, 1);
    assert.equal(r.save.coins, 100 - upgradeCost(0));
  }
});

test('levels stop at the max', () => {
  const s = { ...freshSave(), coins: 9999, levels: { engine: MAX_LEVEL, tires: 0, boost: 0 } };
  assert.deepEqual(buyUpgrade(s, 'engine'), { ok: false, reason: 'maxed' });
});

test('upgrades make the couch better', () => {
  const a = statsFor('sofa', { engine: 0, tires: 0, boost: 0 });
  const b = statsFor('sofa', { engine: 3, tires: 3, boost: 3 });
  assert.ok(b.topSpeed > a.topSpeed && b.grip > a.grip && b.boostPower > a.boostPower && b.boostTime > a.boostTime);
});

test('paid colours are bought once, then free to pick', () => {
  let s = { ...freshSave(), coins: 30 };
  const grape = BODY_COLOURS.find((c) => c.cost > 0)!;
  assert.ok(!isUnlocked(s, 'body', grape));
  const r = chooseColour(s, 'body', grape.id);
  assert.ok(r.ok);
  if (!r.ok) return;
  s = r.save;
  assert.equal(s.body, grape.id);
  assert.equal(s.coins, 30 - grape.cost);
  const back = chooseColour(s, 'body', 'strawberry');
  assert.ok(back.ok);
  if (!back.ok) return;
  const again = chooseColour(back.save, 'body', grape.id);
  assert.ok(again.ok && again.save.coins === back.save.coins, 'no second charge');
  assert.deepEqual(chooseColour({ ...freshSave(), coins: 1 }, 'body', grape.id), { ok: false, reason: 'poor' });
});

test('rewards: winning pays most, normal pays more, nobody gets nothing', () => {
  const base = { racers: 6, difficulty: 'easy' as const, mode: 'race' as const, hits: 0, newBest: false, finished: true };
  assert.ok(reward({ ...base, place: 1 }) > reward({ ...base, place: 4 }));
  assert.ok(reward({ ...base, place: 1, difficulty: 'normal' }) > reward({ ...base, place: 1 }));
  assert.ok(reward({ ...base, place: 6 }) >= 3);
  assert.ok(reward({ ...base, place: 2, mode: 'party', hits: 3 }) > reward({ ...base, place: 2 }));
  assert.ok(reward({ ...base, place: 1, mode: 'trial', newBest: true }) > reward({ ...base, place: 1, mode: 'trial' }));
});

test('save round-trips through storage and survives junk', () => {
  const mem = new Map<string, string>();
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  const s = { ...freshSave(), coins: 77, couch: 'chaise', levels: { engine: 2, tires: 1, boost: 0 } };
  writeSave(store, s);
  assert.deepEqual(loadSave(store), s);
  mem.set('dhg.couchmobile.v1', '{not json');
  assert.deepEqual(loadSave(store), freshSave());
  mem.set('dhg.couchmobile.v1', JSON.stringify({ coins: -5, levels: { engine: 2 } }));
  const l = loadSave(store);
  assert.equal(l.coins, 0);
  assert.equal(l.levels.tires, 0);
  assert.equal(loadSave(undefined).coins, 0);
});

test('recordRace: a trial saves a best time only when it is faster, and always pays', () => {
  const base = { trackId: 'garden', mode: 'trial' as const, difficulty: 'easy' as const, place: 1, racers: 1, hits: 0, finished: true };
  const a = recordRace(freshSave(), { ...base, timeMs: 90000 });
  assert.equal(a.newBest, true);
  assert.equal(a.save.bests.garden, 90000);
  assert.ok(a.coins > 0 && a.save.coins === a.coins);
  const slower = recordRace(a.save, { ...base, timeMs: 95000 });
  assert.equal(slower.newBest, false);
  assert.equal(slower.save.bests.garden, 90000);
  const faster = recordRace(a.save, { ...base, timeMs: 80000 });
  assert.equal(faster.save.bests.garden, 80000);
  const dnf = recordRace(freshSave(), { ...base, finished: false, timeMs: 0 });
  assert.equal(dnf.newBest, false);
  assert.deepEqual(dnf.save.bests, {});
});
