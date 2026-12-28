import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { MOMENTS, type Moment, type MomentName } from './moments.ts';
import { MAX_AT_ONCE, SAME_GAP, createSoundMaker, pickVoice } from './sound.ts';
import { DRAGON } from '../creatures.ts';
import { STOP } from '../three/river-stop.ts';
import { createSound } from '../three/couch/sound.ts';

/** A pretend browser: remembers what was played and how loud. */
function pretend(saved: Record<string, string> = {}) {
  const store = new Map(Object.entries(saved));
  const started: { at: number; gain: any }[] = [];
  const param = () => {
    const p: any = { value: 0, top: 0 };
    p.setValueAtTime = p.linearRampToValueAtTime = p.exponentialRampToValueAtTime = p.setTargetAtTime = (v: number) => { p.value = v; p.top = Math.max(p.top, v); };
    p.cancelScheduledValues = () => {};
    return p;
  };
  const node = (extra = {}) => ({ connect: (to: any) => to, disconnect() {}, ...extra });
  const ctx: any = {
    currentTime: 0, state: 'suspended', sampleRate: 100, destination: node(),
    resume: async () => { ctx.state = 'running'; }, suspend: async () => { ctx.state = 'suspended'; },
    gains: [] as any[],
    createGain: () => { const g = node({ gain: param() }); ctx.gains.push(g); return g; },
    createOscillator: () => node({ frequency: param(), type: '', start: (at = 0) => started.push({ at, gain: 0 }), stop() {} }),
    createBiquadFilter: () => node({ frequency: param(), type: '' }),
    createBufferSource: () => node({ start: (at = 0) => started.push({ at, gain: 0 }), stop() {} }),
    createBuffer: (_c: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
  };
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  let made = 0;
  const maker = createSoundMaker({ storage, context: () => { made++; return ctx; } });
  return { maker, ctx, store, started, made: () => made, storage };
}

test('every moment has a short sound that is not too loud', () => {
  for (const [name, m] of Object.entries<Moment>(MOMENTS)) {
    assert.ok(m.notes.length > 0, name);
    for (const n of m.notes) {
      assert.ok(n.vol > 0 && n.vol <= 0.5, `${name} volume`);
      assert.ok(n.f >= 40 && n.f <= 8000 && (n.to ?? n.f) >= 40, `${name} pitch`);
      assert.ok((n.at ?? 0) + n.dur <= (m.rare ? 2 : 0.45), `${name} is short enough to hear a hundred times`);
    }
  }
});

test('silent before the first tap, and nothing piles up for later', () => {
  const p = pretend();
  assert.equal(p.maker.play('jump'), false);
  assert.equal(p.made(), 0);
  p.maker.unlock();
  assert.equal(p.started.length, 0);
  assert.equal(p.maker.play('jump'), true);
});

test('one audio context, however often you tap', () => {
  const p = pretend();
  for (let i = 0; i < 5; i++) p.maker.unlock();
  assert.equal(p.made(), 1);
});

test('mute stops everything, tells the buttons, and survives a reload', () => {
  const p = pretend();
  p.maker.unlock();
  let told: boolean | undefined;
  p.maker.onMute((m) => { told = m; });
  p.maker.setMuted(true);
  assert.equal(told, true);
  assert.equal(p.ctx.gains[0].gain.value, 0); // the one volume everything goes through
  assert.equal(p.maker.play('bop'), false);
  assert.equal(createSoundMaker({ storage: p.storage, context: () => p.ctx }).muted(), true);
});

test('whoever muted Couch Mobile before stays muted, until they turn sound on', () => {
  const p = pretend({ 'dhg.couchmobile.mute': '1' });
  assert.equal(p.maker.muted(), true);
  p.maker.setMuted(false);
  assert.equal(createSoundMaker({ storage: p.storage, context: () => p.ctx }).muted(), false);
});

test('Couch Mobile uses the same volume and mute', () => {
  const p = pretend();
  const couch = createSound(p.maker);
  couch.unlock();
  couch.pickup();
  assert.ok(p.started.length >= 2);
  assert.equal(p.made(), 1);
  couch.setMuted(true);
  assert.equal(p.maker.muted(), true);
  couch.close();
  assert.equal(p.ctx.state, 'running'); // leaving the race must not switch the game's sound off
});

test('the same sound waits a moment, and only so many play at once', () => {
  const p = pretend();
  p.maker.unlock();
  assert.equal(p.maker.play('sparkle'), true);
  assert.equal(p.maker.play('sparkle'), false);
  p.ctx.currentTime += SAME_GAP + 0.001;
  assert.equal(p.maker.play('sparkle'), true);
});

test('when it is full, a common sound waits and a rare one takes the place of a common one', () => {
  const full = Array.from({ length: MAX_AT_ONCE }, (_, i) => ({ rare: i === 0, start: i, end: 100 }));
  assert.equal(pickVoice(full, false), 'skip');
  assert.equal(pickVoice(full, true), full[1]); // the oldest common one
  assert.equal(pickVoice(full.map((v) => ({ ...v, rare: true })), true), 'skip');
  assert.equal(pickVoice(full.slice(1), false), 'free');
});

test('our own choices win over the engine’s', () => {
  const p = pretend();
  p.maker.choose({ bop: { notes: [1, 2, 3, 4, 5].map((i) => ({ f: 100 * i, dur: 0.1, vol: 0.1 })) } });
  p.maker.unlock();
  p.maker.play('bop' as MomentName);
  assert.equal(p.started.length, 5);
});

test('the dragon can be heard coming: breathing in lasts until the fire, and the fire sound as long as the fire', () => {
  const long = (m: Moment) => Math.max(...m.notes.map((n) => (n.at ?? 0) + n.dur));
  assert.equal(long(MOMENTS.dragonPuff), DRAGON.puff);
  assert.equal(long(MOMENTS.dragonFire), DRAGON.fire);
});

test('the game really uses every sound', () => {
  const code = ['src/scenes/PlayScene.ts', 'src/scenes/dragon.ts', 'src/scenes/lively.ts', 'src/three/rooms/lift-ride.ts', 'src/three/rooms/lazy-river.ts'].map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  for (const name of Object.keys(MOMENTS)) assert.ok(code.includes(`'${name}'`), name);
});

test('the river gurgles until the water stands still, and the bubbles stop before you pop up', () => {
  const long = (m: Moment) => Math.max(...m.notes.map((n) => (n.at ?? 0) + n.dur));
  assert.ok(Math.abs(long(MOMENTS.gurgle) - STOP.still) < 0.01);
  assert.ok(long(MOMENTS.bubbles) <= STOP.up - STOP.under);
});

test('running water plays while it is asked for, the loudest wins, and it fades by itself', () => {
  const p = pretend();
  p.maker.water(1); // before the first tap: nothing, and no crash
  p.maker.unlock();
  p.maker.water(0);
  assert.equal(p.started.length, 0);
  p.maker.water(0.5);
  const g = p.ctx.gains.at(-1).gain;
  assert.equal(p.started.length, 1);
  assert.ok(g.top > 0);
  assert.equal(g.value, 0, 'the last thing it is told is to fade away');
  p.maker.water(1, 1);
  p.maker.water(0.1);
  p.ctx.currentTime += 0.1;
  p.maker.water(0.1);
  assert.ok(g.top > 0.3, 'the loud one is not lost');
  assert.equal(p.started.length, 1);
  const top = g.top = 0;
  p.maker.setMuted(true);
  p.ctx.currentTime += 1;
  p.maker.water(1);
  assert.equal(g.top, top, 'silent when muted');
});

test('the rockets rumble while they burn, and stop', () => {
  const p = pretend();
  p.maker.rumble(true); // before the first tap: nothing, and no crash
  p.maker.unlock();
  p.maker.rumble(true);
  p.maker.rumble(true);
  const g = p.ctx.gains.at(-1);
  assert.equal(p.started.length, 1);
  assert.ok(g.gain.value > 0);
  p.maker.rumble(false);
  assert.equal(g.gain.value, 0);
});
