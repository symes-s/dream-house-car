/**
 * Couch Mobile's own sounds: an engine hum, and what happens in a race. It plays through the game's one sound maker
 * (`src/sound/sound.ts`), so there is one volume and one mute for everything.
 */
import type { Moment } from '../../sound/moments.ts';
import { sound as shared, type SoundMaker } from '../../sound/sound.ts';

export type Sound = {
  /** Call from any user gesture (pointer/key): creates or resumes the audio. */
  unlock(): void;
  muted(): boolean;
  setMuted(m: boolean): void;
  /** 0..1 of top speed, called every frame. */
  engine(frac: number, boosting: boolean): void;
  /** Fade the engine hum to silence (results, garage, leaving). */
  idle(): void;
  pickup(): void;
  splat(): void;
  boost(): void;
  beep(go: boolean): void;
  fanfare(win: boolean): void;
  state(): string;
  close(): void;
};

const NOTES = {
  pickup: { notes: [{ f: 660, dur: 0.09, vol: 0.2 }, { f: 990, at: 0.08, dur: 0.14, vol: 0.2 }] },
  splat: { rare: true, notes: [{ f: 700, dur: 0.28, vol: 0.5, wave: 'noise' }, { f: 300, to: 70, dur: 0.3, vol: 0.16, wave: 'sawtooth' }] },
  boost: { rare: true, notes: [{ f: 220, to: 880, dur: 0.5, vol: 0.14, wave: 'sawtooth' }, { f: 2500, dur: 0.5, vol: 0.18, wave: 'noise' }] },
  ready: { rare: true, notes: [{ f: 440, dur: 0.18, vol: 0.16, wave: 'square' }] },
  go: { rare: true, notes: [{ f: 880, dur: 0.5, vol: 0.16, wave: 'square' }] },
  win: { rare: true, notes: [523, 659, 784, 1047, 784, 1047].map((f, i) => ({ f, at: i * 0.13, dur: 0.22, vol: 0.22 })) },
  finish: { rare: true, notes: [392, 440, 523].map((f, i) => ({ f, at: i * 0.13, dur: 0.22, vol: 0.22 })) },
} satisfies Record<string, Moment>;

export function createSound(maker: SoundMaker = shared): Sound {
  let hum: OscillatorNode | null = null;
  let humGain: GainNode | null = null;

  const ensure = () => {
    maker.unlock();
    const plug = maker.plug();
    if (hum || !plug) return;
    const { ctx, out } = plug;
    hum = ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.value = 60;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    humGain = ctx.createGain();
    humGain.gain.value = 0;
    hum.connect(lp).connect(humGain).connect(out);
    hum.start(0);
  };
  const now = () => maker.plug()?.ctx.currentTime ?? 0;

  return {
    unlock: ensure,
    muted: maker.muted,
    setMuted: maker.setMuted,
    engine(frac, boosting) {
      if (!hum || !humGain) return;
      const f = Math.max(0, Math.min(1.3, frac));
      hum.frequency.setTargetAtTime(52 + f * 120 + (boosting ? 40 : 0), now(), 0.08);
      humGain.gain.setTargetAtTime(0.05 + f * 0.07, now(), 0.1);
    },
    idle() { humGain?.gain.setTargetAtTime(0, now(), 0.08); },
    pickup() { maker.playMoment(NOTES.pickup); },
    splat() { maker.playMoment(NOTES.splat); },
    boost() { maker.playMoment(NOTES.boost); },
    beep(go) { maker.playMoment(go ? NOTES.go : NOTES.ready); },
    fanfare(win) { maker.playMoment(win ? NOTES.win : NOTES.finish); },
    state: maker.state,
    close() {
      try { hum?.stop(); humGain?.disconnect(); } catch { /* done */ }
      hum = humGain = null;
    },
  };
}
