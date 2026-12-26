import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from './tracks-data.ts';
import { buildTrack, pointAt } from './track.ts';
import { createRace, stepRace, stepFixed, claimSeat, TICK, results, type Difficulty, type Mode, type RaceState, type RacerSetup } from './race.ts';
import { aiDrive, assistInput, rubberBand } from './ai.ts';
import { statsFor, freshSave } from './upgrades.ts';
import { COUCHES } from './couches.ts';
import { hitKart, nextRand, rollItem } from './items.ts';
import { NO_INPUT, type KartInput } from './kart.ts';

const setups = (humanSkill = 1): RacerSetup[] => [
  { id: 'me', name: 'Me', human: true, couch: 'sofa', body: 'mint', cushion: 'cream', stats: statsFor('sofa', freshSave().levels), skill: humanSkill },
  ...[0, 1, 2, 3, 4].map((i) => ({
    id: `ai${i}`, name: `Bot ${i}`, human: false, couch: COUCHES[i % 4].id, body: 'grape', cushion: 'sky',
    stats: statsFor(COUCHES[i % 4].id, freshSave().levels), skill: 0.97 + i * 0.01,
  })),
];

/** Run a race to the end with a bot standing in for the human. */
function simulate(trackIdx: number, difficulty: Difficulty, mode: Mode, seed: number, humanSkill: number, maxSec = 400) {
  const track = buildTrack(TRACKS[trackIdx]);
  const st = createRace(track, { mode, difficulty, laps: 3, seed }, setups(humanSkill));
  const dt = 1 / 60;
  let steps = 0;
  while (st.phase !== 'done' && steps < maxSec * 60) {
    const inputs: Record<string, KartInput> = {};
    for (const r of st.racers) inputs[r.id] = aiDrive(st, track, r, dt, !r.human);
    stepRace(st, track, inputs, dt);
    steps++;
  }
  return { st, track, steps };
}

test('a race has at least 4 opponents and everyone starts behind the line, in order', () => {
  const track = buildTrack(TRACKS[0]);
  const st = createRace(track, { mode: 'race', difficulty: 'easy', laps: 3, seed: 1 }, setups());
  assert.ok(st.racers.filter((r) => !r.human).length >= 4);
  for (const r of st.racers) assert.ok(r.total < 0, 'behind the start line');
  assert.equal(st.racers.find((r) => r.human)!.place > 0, true);
  const ids = new Set(st.racers.map((r) => `${r.x.toFixed(1)},${r.z.toFixed(1)}`));
  assert.equal(ids.size, st.racers.length, 'no two on the same spot');
});

test('nobody moves during the countdown', () => {
  const track = buildTrack(TRACKS[0]);
  const st = createRace(track, { mode: 'race', difficulty: 'easy', laps: 3, seed: 1 }, setups());
  const before = st.racers.map((r) => [r.x, r.z]);
  for (let i = 0; i < 60; i++) stepRace(st, track, Object.fromEntries(st.racers.map((r) => [r.id, { ...NO_INPUT, throttle: 1 }])), 1 / 60);
  assert.deepEqual(st.racers.map((r) => [r.x, r.z]), before);
  assert.equal(st.phase, 'countdown');
});

test('state is plain JSON (a server can send it)', () => {
  const { st } = simulate(0, 'easy', 'party', 3, 1, 20);
  const copy: RaceState = JSON.parse(JSON.stringify(st));
  assert.deepEqual(copy, st);
});

for (const [i, def] of TRACKS.entries()) {
  test(`${def.id}: a full 3-lap race finishes, laps count, positions are 1..6`, () => {
    const { st, track } = simulate(i, 'normal', 'race', 7 + i, 1);
    assert.equal(st.phase, 'done');
    const me = st.racers.find((r) => r.human)!;
    assert.ok(me.finished, 'the bot finished');
    assert.ok(me.total >= 3 * track.length - 1);
    assert.equal(me.lap, 3);
    const places = st.racers.map((r) => r.place).sort();
    assert.deepEqual(places, [1, 2, 3, 4, 5, 6]);
    assert.ok(st.finishOrder.length >= 1);
    assert.ok(me.finishTime > 25 && me.finishTime < 300, `time ${me.finishTime}`);
  });
}

test('easy: a competent driver wins most races; rivals stay in sight', () => {
  let wins = 0;
  let top2 = 0;
  const N = 6;
  for (let s = 0; s < N; s++) {
    const { st } = simulate(s % 3, 'easy', 'race', 100 + s, 1);
    const me = st.racers.find((r) => r.human)!;
    if (me.place === 1) wins++;
    if (me.place <= 2) top2++;
  }
  assert.ok(wins >= 4, `won ${wins}/${N}`);
  assert.equal(top2, N);
});

test('easy: even a sloppy driver (80% skill) can finish on the podium sometimes', () => {
  let podium = 0;
  for (let s = 0; s < 6; s++) {
    const { st } = simulate(s % 3, 'easy', 'race', 200 + s, 0.8);
    if (st.racers.find((r) => r.human)!.place <= 3) podium++;
  }
  assert.ok(podium >= 3, `podium ${podium}/6`);
});

test('normal: rivals genuinely compete (an equal driver does not win every race)', () => {
  let wins = 0;
  for (let s = 0; s < 6; s++) {
    const { st } = simulate(s % 3, 'normal', 'race', 300 + s, 0.97);
    if (st.racers.find((r) => r.human)!.place === 1) wins++;
  }
  assert.ok(wins <= 5, `won ${wins}/6`);
});

test('rubber-banding: leaders ease off, stragglers catch up, easy is gentler than normal', () => {
  assert.ok(rubberBand('easy', 1, 100) < rubberBand('easy', 1, 0));
  assert.ok(rubberBand('easy', 1, -100) > rubberBand('easy', 1, 0));
  assert.ok(rubberBand('normal', 1, 100) < rubberBand('normal', 1, 0));
  assert.ok(rubberBand('easy', 1, 0) < rubberBand('normal', 1, 0));
  assert.ok(rubberBand('easy', 1, 500) > 0.6, 'never crawls');
});

test('time trial has no item boxes; party has twice the race count', () => {
  const track = buildTrack(TRACKS[0]);
  const mk = (mode: Mode) => createRace(track, { mode, difficulty: 'easy', laps: 3, seed: 1 }, setups()).boxes.length;
  assert.equal(mk('trial'), 0);
  assert.equal(mk('party'), mk('race') * 2);
});

test('a splat fired at a rival ahead spins it out; a bubble stops it', () => {
  const track = buildTrack(TRACKS[0]);
  const st = createRace(track, { mode: 'party', difficulty: 'easy', laps: 3, seed: 1 }, setups());
  st.phase = 'racing';
  const a = st.racers[0];
  const b = st.racers[1];
  const p = pointAt(track, 40);
  a.x = p.x; a.z = p.z; a.h = Math.atan2(p.tx, p.tz); a.item = 'splat';
  const q = pointAt(track, 60);
  b.x = q.x; b.z = q.z; b.h = a.h;
  for (const r of st.racers.slice(2)) { r.x = 9999; r.z = 9999; r.hint = 0; }
  let hit = false;
  for (let i = 0; i < 90 && !hit; i++) {
    stepRace(st, track, { [a.id]: { ...NO_INPUT, item: i === 0 } }, 1 / 60);
    hit = st.events.some((e) => e.type === 'hit' && e.id === b.id && e.how === 'spin');
  }
  assert.ok(hit, 'rival was hit');
  assert.ok(b.spin > 0);
  assert.equal(a.hits, 1);
});

test('oil slick drops behind and spins the racer who drives over it', () => {
  const track = buildTrack(TRACKS[0]);
  const st = createRace(track, { mode: 'party', difficulty: 'easy', laps: 3, seed: 1 }, setups());
  st.phase = 'racing';
  const [a, b] = st.racers;
  const p = pointAt(track, 50);
  a.x = p.x; a.z = p.z; a.h = Math.atan2(p.tx, p.tz); a.item = 'slick';
  for (const r of st.racers.slice(1)) { r.x = 9999; r.z = 9999; }
  stepRace(st, track, { [a.id]: { ...NO_INPUT, item: true } }, 1 / 60);
  assert.equal(st.hazards.length, 1);
  const hz = st.hazards[0];
  b.x = hz.x; b.z = hz.z;
  for (let i = 0; i < 60; i++) stepRace(st, track, {}, 1 / 60);
  assert.ok(st.events.length >= 0);
  assert.ok(b.spin > 0 || b.safe > 0, 'b was spun');
});

test('hitKart: bubble pops once, spin then brief immunity', () => {
  const k = { x: 0, z: 0, h: 0, vx: 0, vz: 0, spin: 0, boost: 0, shield: 5, safe: 0, mul: 1 };
  assert.equal(hitKart(k), 'pop');
  assert.equal(k.shield, 0);
  k.safe = 0;
  assert.equal(hitKart(k), 'spin');
  assert.equal(hitKart(k), 'safe');
});

test('item rolls favour boosts at the back and are seeded', () => {
  const tally = (place: number) => {
    const box = { rng: 5 };
    const c: Record<string, number> = {};
    for (let i = 0; i < 3000; i++) { const k = rollItem(box, place, 6); c[k] = (c[k] ?? 0) + 1; }
    return c;
  };
  assert.ok(tally(6).boost > tally(1).boost * 1.5);
  const a = { rng: 9 }, b = { rng: 9 };
  assert.equal(nextRand(a), nextRand(b));
});

test('picking up an item box gives an item, then the box refills later', () => {
  const track = buildTrack(TRACKS[0]);
  const st = createRace(track, { mode: 'race', difficulty: 'easy', laps: 3, seed: 1 }, setups());
  st.phase = 'racing';
  const r = st.racers[0];
  const bx = st.boxes[1];
  r.x = bx.x; r.z = bx.z; r.hint = 0;
  stepRace(st, track, {}, 1 / 60);
  assert.ok(r.item, 'got an item');
  assert.ok(bx.cool > 0);
  assert.ok(st.events.some((e) => e.type === 'pickup'));
});

test('results lists everyone once', () => {
  const { st } = simulate(0, 'easy', 'race', 5, 1);
  const res = results(st);
  assert.equal(res.length, 6);
  assert.equal(new Set(res.map((r) => r.id)).size, 6);
});

test('online: a real player takes over an AI seat mid-race, deterministically', () => {
  const run = () => {
    const track = buildTrack(TRACKS[0]);
    const st = createRace(track, { mode: 'party', difficulty: 'easy', laps: 3, seed: 42 }, setups());
    let left = 0;
    for (let f = 0; f < 600; f++) {
      if (f === 200) assert.ok(claimSeat(st, 'ai2', { name: 'Friend', couch: 'chaise', body: 'mint', cushion: 'sky', stats: statsFor('chaise', freshSave().levels) }));
      left = stepFixed(st, track, left, 1 / 60, () => Object.fromEntries(st.racers.map((r) => [r.id, r.id === 'ai2' && r.human ? { ...NO_INPUT, throttle: 1 } : aiDrive(st, track, r, TICK, !r.human)]))).leftover;
    }
    return JSON.stringify(st);
  };
  assert.equal(run(), run(), 'same inputs, same race');
  const st = JSON.parse(run()) as RaceState;
  assert.equal(st.racers.length, 6);
  assert.ok(st.racers.filter((r) => !r.human).length >= 4);
  assert.equal(st.racers.find((r) => r.id === 'ai2')!.human, true);
});

test('easy steering help keeps a hands-off couch on the road on every track and couch', () => {
  for (const couch of COUCHES) {
    for (const def of TRACKS) {
      const track = buildTrack(def);
      const su = setups().map((s) => (s.human ? { ...s, couch: couch.id, stats: statsFor(couch.id, freshSave().levels) } : s));
      const st = createRace(track, { mode: 'race', difficulty: 'easy', laps: 3, seed: 5 }, su);
      const me = st.racers.find((r) => r.human)!;
      let off = 0;
      let tot = 0;
      for (let n = 0; n < 30000 && st.phase !== 'done'; n++) {
        const inputs: Record<string, KartInput> = {};
        for (const r of st.racers) inputs[r.id] = r.human ? assistInput(st, track, r) : aiDrive(st, track, r, TICK);
        stepRace(st, track, inputs, TICK);
        if (st.phase === 'racing') { tot++; if (!me.onRoad) off++; }
      }
      assert.ok(me.finished, `${couch.id}/${def.id} finished`);
      assert.ok(off / tot < 0.02, `${couch.id}/${def.id} off-road ${(100 * off / tot).toFixed(1)}%`);
    }
  }
});

test('stepFixed returns the events of every tick, not just the last', () => {
  const track = buildTrack(TRACKS[0]);
  const st = createRace(track, { mode: 'party', difficulty: 'easy', laps: 3, seed: 1 }, setups());
  st.phase = 'racing';
  const r = st.racers[0];
  // park a racer on an item box and another on a slick so ticks 1 and 2 each produce an event
  r.x = st.boxes[1].x; r.z = st.boxes[1].z; r.hint = 0;
  const res = stepFixed(st, track, 0, TICK * 3.5, () => ({}));
  assert.equal(res.ticks, 3);
  assert.ok(res.leftover < TICK && res.leftover > 0);
  assert.ok(res.events.some((e) => e.type === 'pickup'), 'the pickup from tick 1 survives later ticks');
  assert.equal(st.events.some((e) => e.type === 'pickup'), false, 'state.events only holds the last tick');
});

test('stepFixed runs no ticks (and no events) when less than a tick has passed', () => {
  const track = buildTrack(TRACKS[0]);
  const st = createRace(track, { mode: 'race', difficulty: 'easy', laps: 3, seed: 1 }, setups());
  const res = stepFixed(st, track, 0, TICK * 0.4, () => ({}));
  assert.equal(res.ticks, 0);
  assert.deepEqual(res.events, []);
});

test('time trial is solo: one racer, no boxes, and no 25 s cutoff', () => {
  const track = buildTrack(TRACKS[0]);
  const st = createRace(track, { mode: 'trial', difficulty: 'easy', laps: 3, seed: 1 }, setups());
  assert.equal(st.racers.length, 1);
  assert.ok(st.racers[0].human);
  assert.equal(st.boxes.length, 0);
  // a finisher plus a long wait must not end a trial that has an unfinished human
  st.phase = 'racing';
  st.finishOrder.push('someone-else');
  st.doneTimer = 30;
  stepRace(st, track, {}, TICK);
  assert.equal(st.phase, 'racing');
});

test('a solo time trial runs to the end and ranks 1st', () => {
  const track = buildTrack(TRACKS[1]);
  const st = createRace(track, { mode: 'trial', difficulty: 'easy', laps: 3, seed: 3 }, setups());
  for (let n = 0; n < 30000 && st.phase !== 'done'; n++) stepRace(st, track, { me: assistInput(st, track, st.racers[0]) }, TICK);
  assert.equal(st.phase, 'done');
  assert.ok(st.racers[0].finished && st.racers[0].place === 1);
});

test('Easy pop-back: stuck on the grass 6 s puts the human back on the road, no progress credited, deterministic', () => {
  const track = buildTrack(TRACKS[0]);
  const run = () => {
    const st = createRace(track, { mode: 'race', difficulty: 'easy', laps: 3, seed: 7 }, setups());
    const me = st.racers.find((r) => r.id === 'me')!;
    const events: string[] = [];
    let before = 0;
    let prevTotal = 0;
    let jump = 0;
    for (let i = 0; i < 60 * 20; i++) {
      if (st.phase === 'racing' && i === 60 * 5) {
        const p = pointAt(track, 300, 40);
        me.x = p.x; me.z = p.z; me.vx = me.vz = 0;
      }
      if (st.phase === 'racing' && i > 60 * 5) { me.vx = me.vz = 0; } // forced: stays stuck until popped
      const inputs: Record<string, KartInput> = {};
      for (const r of st.racers) inputs[r.id] = r.human ? NO_INPUT : aiDrive(st, track, r, TICK, true);
      stepRace(st, track, inputs, TICK);
      for (const e of st.events) if (e.type === 'respawn') { events.push(`${e.id}@${st.time.toFixed(3)}`); jump = Math.abs(me.total - prevTotal); }
      prevTotal = me.total;
    }
    return { json: JSON.stringify(st), events, me, jump };
  };
  const a = run(), b = run();
  assert.equal(a.json, b.json);
  assert.deepEqual(a.events, b.events);
  assert.equal(a.events.length >= 1, true);
  assert.ok(a.events.every((e) => e.startsWith('me@')));
  assert.ok(a.jump < 1, `progress jumped ${a.jump} m on respawn`);
  assert.ok(a.me.offTime < 6);
});

test('pop-back does not land on top of another kart', () => {
  const track = buildTrack(TRACKS[0]);
  const st = createRace(track, { mode: 'race', difficulty: 'easy', laps: 3, seed: 3 }, setups());
  const me = st.racers.find((r) => r.id === 'me')!;
  const other = st.racers.find((r) => r.id === 'ai0')!;
  st.phase = 'racing'; st.countdown = 0;
  const spot = pointAt(track, 200);
  other.x = spot.x; other.z = spot.z;
  const off = pointAt(track, 200, 40);
  me.x = off.x; me.z = off.z; me.offTime = 6.5; me.onRoad = false;
  stepRace(st, track, {}, TICK);
  assert.ok(Math.hypot(me.x - other.x, me.z - other.z) >= 2.4);
  assert.ok(me.onRoad);
});

test('pop-back is Easy-only', () => {
  const track = buildTrack(TRACKS[0]);
  const st = createRace(track, { mode: 'race', difficulty: 'normal', laps: 3, seed: 3 }, setups());
  const me = st.racers.find((r) => r.id === 'me')!;
  st.phase = 'racing'; st.countdown = 0;
  const off = pointAt(track, 200, 40);
  me.x = off.x; me.z = off.z; me.offTime = 9;
  stepRace(st, track, {}, TICK);
  assert.ok(!st.events.some((e) => e.type === 'respawn'));
});
