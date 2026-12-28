import assert from 'node:assert/strict';
import test from 'node:test';
import { FIXED } from '../inside/fixed.ts';
import { wayIsClear } from '../inside/rules.ts';
import { BOAT, RIVER, ahead, apart, boatAt, meet, makeRiver, poolBlocks } from './river.ts';

const river = makeRiver();

test('one lap of the river takes about half a minute, and ends where it began', () => {
  const lap = river.length / RIVER.speed;
  assert.ok(lap > 26 && lap < 34, `${lap}`);
  const a = river.at(0), b = river.at(river.length);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.01);
});

test('it never jumps or turns sharply', () => {
  let was = river.at(0);
  for (let s = 0.1; s <= river.length; s += 0.1) {
    const p = river.at(s);
    assert.ok(Math.hypot(p.x - was.x, p.z - was.z) < 0.11);
    assert.ok(p.tx * was.tx + p.tz * was.tz > 0.97, `at ${s}`);
    was = p;
  }
});

test('the water stays inside the room, and the outside is outside', () => {
  for (const p of river.edge(RIVER.width / 2 + RIVER.edge)) assert.ok(Math.abs(p.x) < 4.5 && p.z > -5.5 && p.z < 3.4, JSON.stringify(p));
  assert.ok(river.at(0, 0.5).x > river.at(0).x);
  const n = river.nearest(...(Object.values(river.at(7, 0.3)).slice(0, 2) as [number, number]));
  assert.ok(Math.abs(n.s - 7) < 0.1 && Math.abs(n.u - 0.3) < 0.03, JSON.stringify(n));
});

test('push any way you like: you stay in the water, always go on round, and pass the steps every lap', () => {
  const out = river.at(river.landing);
  for (const wish of [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 0, z: -1 }, { x: -0.7, z: 0.7 }]) {
    let me = { s: 3, u: 0, v: 0 }, gone = 0, steps = false;
    for (let i = 0; i < 110 * 60; i++) {
      const next = river.drift(me, 1 / 60, wish), by = (next.s - me.s + river.length) % river.length;
      assert.ok(by > 0 && by < 0.1);
      gone += by;
      me = next;
      assert.ok(Math.abs(me.u) <= RIVER.steer);
      const p = river.at(me.s, me.u);
      if (Math.hypot(p.x - out.x, p.z - out.z) < 1.9) steps = true; // as near as the hop out button needs
    }
    assert.ok(gone > river.length && steps, JSON.stringify(wish));
  }
});

test('pushing across the water steers, whichever way it runs there', () => {
  for (const s of [0, 5, 10, 15]) {
    const w = river.at(s);
    let out = { s, u: 0, v: 0 };
    for (let i = 0; i < 30; i++) out = river.drift(out, 1 / 60, { x: w.tz, z: -w.tx });
    assert.ok(out.u > 0.08, `${s}: ${out.u}`);
  }
});

test('you can walk round the pool from door to door and up to the steps, in any size of room', () => {
  assert.deepEqual(FIXED.lazyRiver.solids, poolBlocks());
  for (const w of [11, 15]) {
    const r = makeRiver(w);
    assert.ok(wayIsClear(w, poolBlocks(r).map(([x, z, bw, d]) => ({ x, z, w: bw, d })), [[r.steps.x, r.steps.z, 0.5]]), `${w}`);
  }
});

test('empty tubes keep out of your way, in order, wherever you are', () => {
  const L = river.length, ahead = (a: number, b: number) => (((b - a) % L) + L) % L;
  for (const me of [0, 0.4, 10, L - 0.2]) {
    const [near, next, behind] = apart([me + 0.2, me + 0.9, me - 0.3], me, L);
    assert.ok(ahead(me, near) > 1.3 && ahead(near, next) > 1.3 && ahead(behind, me) > 1.3 && ahead(me, next) < 4);
  }
  assert.deepEqual(apart([1, 9, 15], 5, L).map((s) => +s.toFixed(6)), [1, 9, 15]); // far away: left alone
  assert.deepEqual(apart([1, 2], undefined, L), [1, 2]);
});

test('the snack boat finds you within 90 seconds, stays about 8, never jerks you, and leaves again', () => {
  const L = river.length, dt = 1 / 30;
  for (const start of [0, 5, 12, 19]) for (const wish of [{ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 0, z: -1 }]) {
    let me = { s: start, u: 0, v: 0 }, visit = { left: 0, had: false }, first = -1, served = 0, visits = 0;
    for (let t = 0; t < 150; t += dt) {
      const was = me, on = visit.left > 0;
      ({ me, visit } = meet(river.drift(me, dt, wish), me, visit, boatAt(t * 1000, L), dt, L));
      if (!on && visit.left > 0) { visits++; if (first < 0) first = t; }
      if (visit.left > 0) served += dt;
      assert.ok(Math.abs(me.u) <= RIVER.steer + 1e-9, 'stays in the water');
      const v = ahead(was.s, me.s, L) / dt;
      assert.ok(v > 0.15 && v < 1.75, `never backwards, never a jerk (${v})`);
    }
    assert.ok(first >= 0 && first < 90, `came after ${first}s`);
    assert.ok(visits >= 2, 'comes back');
    assert.ok(Math.abs(served / visits - BOAT.serve) < 2.1);
  }
});

test('side by side, the boat and your tube both fit in the river without touching', () => {
  const boatEdge = BOAT.lane + (0.95 / 2) * BOAT.size;
  assert.ok(BOAT.beside - 0.6 > boatEdge - 0.05);
  assert.ok(BOAT.lane - (0.95 / 2) * BOAT.size > -RIVER.width / 2);
});
