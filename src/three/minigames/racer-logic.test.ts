import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTrack, createRace, stepRace, rng, clamp, LANES, TRACK, SPECS, DIFFICULTIES, RIVALS,
  rivalTargetSpeed, crashPenalty, loadSave, writeSave, recordResult, freshSave,
  type Difficulty, type Input, type RaceState,
} from './racer-logic.ts';

const DT = 1 / 60;
const NONE: Input = { steer: 0, boost: false };

/**
 * A scripted player. `skill` 0..1 is how often it spots and dodges a hazard in time; a skilled one also
 * grabs pads and stars and boosts when the meter is healthy. It never looks further than ~35m ahead.
 */
function bot(skill: number, seed: number) {
  const r = rng(seed * 7919 + 13);
  let wantLane = 1;
  const ignoring = new Set<unknown>();
  const seen = new Set<unknown>();
  let boosting = false;
  return (s: RaceState): Input => {
    const score = [0, 0, 0];
    for (const th of s.things) {
      const zr = th.z - s.pos;
      if (zr < 3 || zr > 35 || th.gone) continue;
      const lane = LANES.findIndex((x) => Math.abs(x - th.baseX) < 0.01);
      const bad = th.kind === 'cone' || th.kind === 'puddle' || th.kind === 'donut';
      if (bad) {
        if (!seen.has(th)) {
          seen.add(th);
          if (r() > skill) ignoring.add(th); // missed it: blunders straight in
        }
        if (!ignoring.has(th)) score[lane] -= 10 - zr * 0.1;
      } else if (th.kind === 'pad') score[lane] += 4 * skill;
      else score[lane] += 1.5 * skill;
    }
    // stay put unless a different lane is clearly better (avoids weaving)
    const best = score.indexOf(Math.max(...score));
    if (score[best] > score[wantLane] + 0.5) wantLane = best;
    const dx = LANES[wantLane] - s.carX;
    const steer = Math.abs(dx) < 0.04 ? 0 : dx > 0 ? 1 : -1;
    // boost: a keen player fires it as soon as the meter is half full and runs it down; others wait for more
    if (skill > 0.5) {
      if (!boosting && s.energy > (skill >= 1 ? 0.3 : 0.6)) boosting = true;
      if (boosting && s.energy < (skill >= 1 ? 0.05 : 0.15)) boosting = false;
    }
    return { steer, boost: boosting && s.loopIdx < 0 };
  };
}

function runRace(d: Difficulty, seed: number, driver: (s: RaceState) => Input) {
  const s = createRace(d, seed);
  let guard = 0;
  while (s.phase !== 'done' && guard++ < 60 * 400) stepRace(s, driver(s), DT);
  assert.ok(s.result, 'race finished');
  return s.result!;
}

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const winRate = (d: Difficulty, mk: (seed: number) => (s: RaceState) => Input) =>
  SEEDS.filter((seed) => runRace(d, seed, mk(seed)).win).length / SEEDS.length;

const rates: Record<string, number> = {};
test.after(() => {
  console.log('racer win rates over', SEEDS.length, 'seeds:', JSON.stringify(rates));
});

test('the track is the same every time and has things to dodge and collect', () => {
  const a = buildTrack();
  const b = buildTrack();
  assert.deepEqual(a.map((t) => [t.kind, t.z, t.baseX]), b.map((t) => [t.kind, t.z, t.baseX]));
  for (const k of ['cone', 'puddle', 'donut', 'pad', 'star']) assert.ok(a.some((t) => t.kind === k), k);
});

test('a player who never steers or boosts loses to the rival on every difficulty', () => {
  for (const d of DIFFICULTIES) {
    const rate = winRate(d, () => () => NONE);
    rates[`${d}/no-input`] = rate;
    assert.equal(rate, 0, `${d}: no-input player should never win`);
  }
});

test('Easy: a decent player wins most of the time', () => {
  const rate = winRate('easy', (seed) => bot(0.85, seed));
  rates['easy/decent'] = rate;
  assert.ok(rate >= 0.75, `easy decent win rate ${rate}`);
});

test('Easy: even a sloppy player (misses half the hazards, never boosts) wins more often than not', () => {
  const rate = winRate('easy', (seed) => bot(0.45, seed));
  rates['easy/sloppy'] = rate;
  assert.ok(rate >= 0.5, `easy sloppy win rate ${rate}`);
});

test('Normal: a decent player gets mixed results across seeds', () => {
  const rate = winRate('normal', (seed) => bot(0.85, seed));
  rates['normal/decent'] = rate;
  assert.ok(rate >= 0.25 && rate <= 0.75, `normal decent win rate ${rate}`);
});

test('Hard: a decent player usually loses, a near-perfect one can win', () => {
  const decent = winRate('hard', (seed) => bot(0.85, seed));
  const expert = winRate('hard', (seed) => bot(1, seed));
  rates['hard/decent'] = decent;
  rates['hard/expert'] = expert;
  assert.ok(decent <= 0.35, `hard decent win rate ${decent}`);
  assert.ok(expert > decent && expert >= 0.4, `hard expert win rate ${expert}`);
});

test('skill matters: a careful bot beats a careless one on every difficulty', () => {
  for (const d of DIFFICULTIES) {
    const careful = winRate(d, (seed) => bot(0.9, seed));
    const careless = winRate(d, (seed) => bot(0.3, seed));
    assert.ok(careful > careless, `${d}: ${careful} vs ${careless}`);
  }
});

test('crashes cost real time', () => {
  const clean = runRace('normal', 3, bot(1, 3));
  const crashy = runRace('normal', 3, bot(0.2, 3));
  assert.ok(crashy.time > clean.time + 8, `${crashy.time} vs ${clean.time}`);
  for (const k of ['cone', 'donut', 'puddle'] as const) {
    const p = crashPenalty(k, SPECS.normal);
    assert.ok(p.stall > 0.5 && p.cap < 20);
  }
  assert.ok(crashPenalty('cone', SPECS.hard).stall > crashPenalty('cone', SPECS.easy).stall);
});

test('rubber band is mild and works both ways', () => {
  for (const d of DIFFICULTIES) {
    const spec = SPECS[d];
    const p = RIVALS[0];
    const level = rivalTargetSpeed(spec, p, 0.5, 0, false, false);
    const ahead = rivalTargetSpeed(spec, p, 0.5, 200, false, false);
    const behind = rivalTargetSpeed(spec, p, 0.5, -200, false, false);
    assert.ok(ahead < level && behind > level);
    assert.ok(ahead > level * 0.85 && behind < level * 1.15, 'mild');
  }
});

test('rivals have different colours and personalities', () => {
  assert.equal(new Set(RIVALS.map((r) => r.color)).size, RIVALS.length);
  const finish = (i: number) => rivalTargetSpeed(SPECS.normal, RIVALS[i], 0.95, 0, false, false);
  const start = (i: number) => rivalTargetSpeed(SPECS.normal, RIVALS[i], 0.05, 0, false, false);
  assert.ok(start(1) > start(2), 'Blaze starts quicker than Plum');
  assert.ok(finish(2) > finish(1), 'Plum finishes stronger than Blaze');
});

test('a same-frame finish goes to whoever crossed first within the frame', () => {
  const setup = (playerOver: number, rivalOver: number) => {
    const s = createRace('normal', 1);
    s.phase = 'race';
    s.countT = 0;
    s.v = 50;
    s.pos = TRACK - 50 * DT + playerOver;
    for (const r of s.rivals) { r.pos = 0; r.v = 0; r.oopsNext = r.zoomNext = 1e9; }
    s.rivals[0].pos = TRACK - 50 * DT + rivalOver;
    s.rivals[0].v = 50;
    stepRace(s, NONE, DT);
    return s.result!;
  };
  // both cross this step; the player is further past the line, so the player was first
  assert.equal(setup(0.4, 0.1).win, true);
  assert.equal(setup(0.1, 0.4).win, false);
});

test('races are repeatable for a given seed', () => {
  const a = runRace('normal', 5, bot(0.8, 5));
  const b = runRace('normal', 5, bot(0.8, 5));
  assert.deepEqual(a, b);
});

test('saved choice, best times and the Ready for Hard? offer', () => {
  const mem = new Map<string, string>();
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  assert.deepEqual(loadSave(store), freshSave());
  writeSave(store, { ...freshSave(), difficulty: 'easy' });
  assert.equal(loadSave(store).difficulty, 'easy');

  let r = recordResult(freshSave(), 'normal', true, 80);
  assert.equal(r.offerHard, false);
  r = recordResult(r.save, 'normal', true, 78);
  assert.equal(r.offerHard, true, 'two Normal wins in a row');
  assert.equal(r.newBest, true);
  assert.equal(r.save.best.normal, 78);
  r = recordResult(r.save, 'normal', true, 90);
  assert.equal(r.offerHard, false, 'asks once, then counts again');
  assert.equal(r.save.best.normal, 78, 'slower win keeps the best');
  r = recordResult(r.save, 'normal', false, 0);
  assert.equal(r.save.normalStreak, 0);
  r = recordResult(freshSave(), 'easy', true, 70);
  r = recordResult(r.save, 'easy', true, 70);
  assert.equal(r.offerHard, false, 'only Normal wins offer Hard');

  mem.set('dreamhouse.racer.v1', '{nonsense');
  assert.deepEqual(loadSave(store), freshSave());
  assert.ok(clamp(2, 0, 1) === 1 && TRACK > 0);
});
