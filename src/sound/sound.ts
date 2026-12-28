/**
 * The one sound maker for the whole game: side scroller, 3D house, lift and Couch Mobile. One volume, one mute.
 * Everything is made with the Web Audio API, so there are no sound files. If sound can't start, the game plays on.
 */
import { MOMENTS, type Moment, type MomentName, type Note } from './moments.ts';

export const MAX_AT_ONCE = 8;
/** Seconds before the same sound may start again. */
export const SAME_GAP = 0.06;
/** Seconds between changes to the running water. */
const WATER_EVERY = 0.08;
const VOLUME = 0.7;
const MUTE_KEY = 'dhg.mute';
const OLD_COUCH_KEY = 'dhg.couchmobile.mute'; // before there was one mute for everything

type Voice = { rare: boolean; start: number; end: number };

/** Is there room for one more? If not, a rare sound takes the place of the oldest common one. */
export function pickVoice<V extends Voice>(playing: V[], rare: boolean): V | 'free' | 'skip' {
  if (playing.length < MAX_AT_ONCE) return 'free';
  const common = rare ? playing.filter((v) => !v.rare).sort((a, b) => a.start - b.start)[0] : undefined;
  return common ?? 'skip';
}

type Env = { storage?: Pick<Storage, 'getItem' | 'setItem'>; context: () => AudioContext | undefined };
export type SoundMaker = ReturnType<typeof createSoundMaker>;

export function createSoundMaker(env: Env) {
  let ctx: AudioContext | undefined;
  let master: GainNode | undefined;
  let hiss: AudioBuffer | undefined;
  let ours: Partial<Record<MomentName, Moment>> = {};
  let playing: (Voice & { gain: GainNode })[] = [];
  let rumbling = false;
  let rockets: GainNode | undefined;
  let running: { gain: GainNode; tone: BiquadFilterNode } | undefined;
  let wet = { loud: 0, rush: 0 }, wetAt = -1;
  const last = new Map<Moment, number>();
  const tell = new Set<(muted: boolean) => void>();
  const read = (k: string) => { try { return env.storage?.getItem(k) ?? null; } catch { return null; } };
  let mute = (read(MUTE_KEY) ?? read(OLD_COUCH_KEY)) === '1';

  /** Call from a tap or a key: browsers only let sound start then. */
  function unlock() {
    try {
      if (!ctx) {
        ctx = env.context();
        if (!ctx) return;
        master = ctx.createGain();
        master.gain.value = mute ? 0 : VOLUME;
        master.connect(ctx.destination);
      }
      if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    } catch { ctx = undefined; }
  }

  function noise(c: AudioContext) {
    if (!hiss) {
      hiss = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = hiss.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return hiss;
  }

  function note(n: Note, up: number, out: AudioNode) {
    const c = ctx!, t = c.currentTime + (n.at ?? 0), end = t + n.dur, k = 2 ** (up / 12);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(n.vol, t + Math.min(0.012, n.dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    g.connect(out);
    if (n.wave === 'noise') {
      const s = c.createBufferSource(), f = c.createBiquadFilter();
      s.buffer = noise(c);
      s.loop = true;
      f.type = 'bandpass';
      f.frequency.setValueAtTime(n.f * k, t);
      if (n.to) f.frequency.exponentialRampToValueAtTime(n.to * k, end);
      s.connect(f).connect(g);
      s.start(t);
      s.stop(end + 0.05);
    } else {
      const o = c.createOscillator();
      o.type = n.wave ?? 'triangle';
      o.frequency.setValueAtTime(n.f * k, t);
      if (n.to) o.frequency.exponentialRampToValueAtTime(n.to * k, end);
      o.connect(g);
      o.start(t);
      o.stop(end + 0.05);
    }
  }

  /** `up`: half-notes higher. `volume`: 1 is normal. Says whether it really played. */
  function playMoment(m: Moment, { up = 0, volume = 1 } = {}): boolean {
    if (mute || !ctx || !master || ctx.state !== 'running') return false; // never save sounds up for later
    const now = ctx.currentTime;
    if (now - (last.get(m) ?? -1) < SAME_GAP) return false;
    playing = playing.filter((v) => v.end > now);
    const room = pickVoice(playing, !!m.rare);
    if (room === 'skip') return false;
    try {
      if (room !== 'free') {
        room.gain.gain.setTargetAtTime(0, now, 0.01);
        playing = playing.filter((v) => v !== room);
      }
      const gain = ctx.createGain();
      gain.gain.value = volume;
      gain.connect(master);
      for (const n of m.notes) note(n, up, gain);
      playing.push({ rare: !!m.rare, start: now, end: now + Math.max(...m.notes.map((n) => (n.at ?? 0) + n.dur)), gain });
      last.set(m, now);
      return true;
    } catch { return false; }
  }

  return {
    unlock,
    play: (name: MomentName, how?: { up?: number; volume?: number }) => playMoment(ours[name] ?? MOMENTS[name], how),
    playMoment,
    /** Our own sounds (`content/sounds.ts`). */
    choose(sounds: Partial<Record<MomentName, Moment>>) { ours = sounds; },
    muted: () => mute,
    setMuted(m: boolean) {
      mute = m;
      try { env.storage?.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* fine */ }
      if (master && ctx) master.gain.setTargetAtTime(m ? 0 : VOLUME, ctx.currentTime, 0.02);
      for (const f of tell) f(m);
    },
    /** Keep a button's picture right. Returns how to stop. */
    onMute(f: (muted: boolean) => void) { tell.add(f); return () => void tell.delete(f); },
    /** The rockets' rumble: call with true for as long as they burn (every frame is fine), then false. */
    rumble(on: boolean) {
      if (on === rumbling || (on && !ctx)) return;
      rumbling = on;
      try {
        if (!ctx || !master) return;
        if (!rockets) {
          const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
          s.buffer = noise(ctx);
          s.loop = true;
          f.type = 'lowpass';
          f.frequency.value = 240;
          rockets = ctx.createGain();
          rockets.gain.value = 0;
          s.connect(f).connect(rockets).connect(master);
          s.start();
        }
        rockets.gain.setTargetAtTime(on ? 0.4 : 0, ctx.currentTime, on ? 0.06 : 0.12);
      } catch { /* fine */ }
    },
    /**
     * Running water, for this frame. `loud` 0 to 1; `rush` 0 is a babbling river, 1 is racing down a slide.
     * It fades away by itself when nobody asks any more, so leaving the room is enough. The loudest water wins.
     */
    water(loud: number, rush = 0) {
      if (!(loud > 0) || mute || !ctx || !master || ctx.state !== 'running') return;
      if (loud > wet.loud) wet = { loud, rush };
      const now = ctx.currentTime;
      if (now - wetAt < WATER_EVERY) return;
      try {
        if (!running) {
          const s = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), gain = ctx.createGain();
          s.buffer = noise(ctx);
          s.loop = true;
          tone.type = 'bandpass';
          gain.gain.value = 0;
          s.connect(tone).connect(gain).connect(master);
          s.start();
          running = { gain, tone };
        }
        const { gain, tone } = running;
        // it never sits still: that is what makes it sound like water and not like wind
        const babble = 1 + 0.32 * Math.sin(now * 5.3) + 0.24 * Math.sin(now * 13.7 + 1);
        tone.frequency.setTargetAtTime((520 + wet.rush * 900) * babble, now, 0.05);
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(Math.min(1, wet.loud) * (0.1 + wet.rush * 0.22), now, 0.12);
        gain.gain.setTargetAtTime(0, now + WATER_EVERY * 4, 0.15);
      } catch { /* fine */ }
      wetAt = now;
      wet = { loud: 0, rush: 0 };
    },
    /** For long sounds, like an engine hum: plug into the same volume. */
    plug: () => (ctx && master ? { ctx, out: master } : undefined),
    rest() { if (ctx?.state === 'running') void ctx.suspend().catch(() => {}); },
    state: () => ctx?.state ?? 'none',
  };
}

const store = () => { try { return globalThis.localStorage; } catch { return undefined; } };
export const sound = createSoundMaker({
  storage: typeof window === 'undefined' ? undefined : store(),
  context: () => {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    return AC && new AC();
  },
});

/** Wire the page up, once: start on the first touch, rest when nobody is looking, M and the speaker buttons mute. */
export function listenForSound() {
  // iPads count the END of a touch as the tap, computers the start: listen for both
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'keydown']) window.addEventListener(e, () => sound.unlock(), { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) sound.rest(); else if (sound.state() !== 'none') sound.unlock(); });
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyM' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable]')) return;
    sound.setMuted(!sound.muted());
  });
  document.querySelectorAll<HTMLButtonElement>('.sound-btn').forEach(soundButton);
}

/** Make a button the speaker button. Returns how to let go of it. */
export function soundButton(b: HTMLButtonElement) {
  const paint = (m: boolean) => {
    b.textContent = m ? '🔇' : '🔊';
    b.setAttribute('aria-label', m ? 'Turn sound on' : 'Turn sound off');
  };
  paint(sound.muted());
  b.addEventListener('click', () => {
    sound.setMuted(!sound.muted());
    b.blur(); // or the next Space, to jump, would press this button again
  });
  return sound.onMute(paint);
}
