/**
 * Couch Mobile sound: everything is synthesised with the Web Audio API (no audio files).
 * Browsers only start audio after a tap or key, so the context is created on the first gesture.
 * The game had no mute setting, so this one is its own (localStorage 'dhg.couchmobile.mute').
 */
const MUTE_KEY = 'dhg.couchmobile.mute';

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

export function createSound(): Sound {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let hum: OscillatorNode | null = null;
  let humGain: GainNode | null = null;
  let mute = false;
  try { mute = localStorage.getItem(MUTE_KEY) === '1'; } catch { /* fine */ }

  const tone = (f: number, t0: number, dur: number, type: OscillatorType = 'square', vol = 0.18, slideTo?: number) => {
    if (!ctx || !master) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, ctx.currentTime + t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + t0 + dur);
    g.gain.setValueAtTime(0.0001, ctx.currentTime + t0);
    g.gain.exponentialRampToValueAtTime(vol, ctx.currentTime + t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t0 + dur);
    o.connect(g).connect(master);
    o.start(ctx.currentTime + t0);
    o.stop(ctx.currentTime + t0 + dur + 0.05);
  };
  const noise = (t0: number, dur: number, vol: number, freq: number) => {
    if (!ctx || !master) return;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = ctx.createBufferSource();
    s.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = vol;
    s.connect(f).connect(g).connect(master);
    s.start(ctx.currentTime + t0);
  };

  const ensure = () => {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = mute ? 0 : 0.7;
        master.connect(ctx.destination);
        hum = ctx.createOscillator();
        hum.type = 'sawtooth';
        hum.frequency.value = 60;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 420;
        humGain = ctx.createGain();
        humGain.gain.value = 0;
        hum.connect(lp).connect(humGain).connect(master);
        hum.start();
      } catch { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') void ctx.resume();
  };

  return {
    unlock: ensure,
    muted: () => mute,
    setMuted(m) {
      mute = m;
      try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* fine */ }
      if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.7, ctx.currentTime, 0.02);
    },
    engine(frac, boosting) {
      if (!ctx || !hum || !humGain) return;
      const f = Math.max(0, Math.min(1.3, frac));
      hum.frequency.setTargetAtTime(52 + f * 120 + (boosting ? 40 : 0), ctx.currentTime, 0.08);
      humGain.gain.setTargetAtTime(0.05 + f * 0.07, ctx.currentTime, 0.1);
    },
    idle() {
      if (ctx && humGain) humGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
    },
    pickup() { tone(660, 0, 0.09, 'triangle', 0.2); tone(990, 0.08, 0.14, 'triangle', 0.2); },
    splat() { noise(0, 0.28, 0.5, 700); tone(300, 0, 0.3, 'sawtooth', 0.16, 70); },
    boost() { tone(220, 0, 0.5, 'sawtooth', 0.14, 880); noise(0, 0.5, 0.18, 2500); },
    beep(go) { tone(go ? 880 : 440, 0, go ? 0.5 : 0.18, 'square', 0.16); },
    fanfare(win) {
      const notes = win ? [523, 659, 784, 1047, 784, 1047] : [392, 440, 523];
      notes.forEach((n, i) => tone(n, i * 0.13, 0.22, 'triangle', 0.22));
    },
    state: () => ctx?.state ?? 'none',
    close() {
      try { hum?.stop(); void ctx?.close(); } catch { /* done */ }
      ctx = null;
    },
  };
}
