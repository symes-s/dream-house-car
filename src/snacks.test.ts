import test from 'node:test';
import assert from 'node:assert/strict';
import { snackBoat } from '../content/snacks.ts';
import { POWERS, eat, pocket, spend } from './snacks.ts';
import { createRace, stepRace as stepCouch, useSnacks, type Mode } from './three/couch/race.ts';
import { buildTrack as couchTrack } from './three/couch/track.ts';
import { TRACKS } from './three/couch/tracks-data.ts';
import { statsFor, freshSave } from './three/couch/upgrades.ts';
import { hitKart } from './three/couch/items.ts';
import { createRace as createSpeedway, stepRace, LANES, CARZ, type Thing } from './three/minigames/racer-logic.ts';
import type { Power } from './snacks.ts';

const box = (start?: string) => { const m = new Map<string, string>(start ? [['dreamhouse.snacks.v1', start]] : []); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
const ALL: Power[] = ['start', 'bubble', 'zoom'];

test('a snack waits in your pocket until a race takes it, one of each', () => {
  const s = box();
  assert.equal(eat('start', s), true);
  assert.equal(eat('start', s), false);
  eat('zoom', s);
  assert.deepEqual(pocket(s), ['start', 'zoom']);
  assert.deepEqual(spend(s), ['start', 'zoom']);
  assert.deepEqual(spend(s), []);
});

test('a broken pocket is an empty pocket', () => {
  for (const bad of ['{', '5', '{"a":1}', '["toString","nope",3]']) assert.deepEqual(pocket(box(bad)), []);
  assert.deepEqual(pocket(undefined), []);
  const locked = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } };
  assert.deepEqual(spend(locked), []);
  assert.doesNotThrow(() => eat('zoom', locked));
});

test('our snacks: at most three, each a different power, each with something to look at', () => {
  assert.ok(snackBoat.snacks.length > 0 && snackBoat.snacks.length <= 3);
  assert.equal(new Set(snackBoat.snacks.map((s) => s.power)).size, snackBoat.snacks.length);
  for (const s of snackBoat.snacks) assert.ok(s.parts.length && POWERS[s.power]);
});

const track = couchTrack(TRACKS[0]);
const couch = (mode: Mode) => createRace(track, { mode, difficulty: 'easy', laps: 3, seed: 1 }, ['me', 'ai0'].map((id) => ({
  id, name: id, human: id === 'me', couch: 'sofa', body: 'mint', cushion: 'cream', stats: statsFor('sofa', freshSave().levels),
})));

test('couch race: zoom off the line, a bubble that lasts until a bump, and a zoom to use when you like', () => {
  const st = couch('race'), me = st.racers.find((r) => r.id === 'me')!;
  useSnacks(st, 'me', ALL);
  assert.equal(me.item, 'boost');
  const used: string[] = [];
  for (let i = 0; i < 60 * 4; i++) { stepCouch(st, track, {}, 1 / 60); used.push(...st.events.filter((e) => e.type === 'use').map((e) => e.id)); }
  assert.deepEqual(used, ['me']);
  assert.ok(me.total > st.racers.find((r) => r.id === 'ai0')!.total);
  assert.ok(me.shield > 60);
  assert.equal(hitKart(me), 'pop');
  assert.equal(me.shield, 0);
});

test('couch race: no snack powers in a Time Trial', () => {
  const st = couch('trial'), me = st.racers[0];
  useSnacks(st, 'me', ALL);
  assert.deepEqual([me.item, me.shield, me.quick], [null, 0, undefined]);
});

test('speedway: a faster start, a fuller tank, and the first bump costs nothing', () => {
  const run = (snacks: Power[], things: Thing[] = []) => {
    const s = createSpeedway('normal', 1, things, snacks), saw: string[] = [];
    for (let i = 0; i < 60 * 16; i++) saw.push(...stepRace(s, { steer: 0, boost: false }, 1 / 60).map((e) => e.type));
    return { s, saw };
  };
  const cones = (): Thing[] => [60, 160].map((z) => ({ kind: 'cone', z: z + CARZ, x: LANES[1], baseX: LANES[1], phase: 0, gone: false }));
  assert.ok(run(['start']).s.pos > run([]).s.pos + 15);
  assert.ok(createSpeedway('normal', 1, [], ['zoom']).energy > createSpeedway('normal', 1, []).energy);
  assert.deepEqual(run(['bubble'], cones()).saw.filter((e) => e === 'saved' || e === 'crash'), ['saved', 'crash']);
  assert.equal(run([], cones()).s.crashes, 2);
});
