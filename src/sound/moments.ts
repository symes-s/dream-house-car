/**
 * What every moment sounds like. No files: each sound is a few notes, drawn like a crayon line.
 * To change one, edit its notes here, or put your own in `content/sounds.ts` (that one wins).
 */
export type Note = {
  /** Pitch in hertz: 200 is low, 1000 is high. For noise it is how bright the hiss is. */
  f: number;
  /** Slide to this pitch while it plays. */
  to?: number;
  /** Seconds after the start. */
  at?: number;
  dur: number;
  /** 0 to 0.5. */
  vol: number;
  wave?: OscillatorType | 'noise';
};
/** `rare`: a big moment. When lots is playing, it takes the place of a common one. */
export type Moment = { notes: Note[]; rare?: boolean };

export const MOMENTS = {
  /** A soft "bip" going up. */
  jump: { notes: [{ f: 300, to: 520, dur: 0.11, vol: 0.13, wave: 'triangle' }] },
  /** An airy "fwip"; a little higher with each flap. */
  flap: { notes: [{ f: 900, to: 2200, dur: 0.13, vol: 0.2, wave: 'noise' }, { f: 420, to: 640, dur: 0.1, vol: 0.07, wave: 'triangle' }] },
  /** "Ting". Quick ones climb a scale. */
  sparkle: { notes: [{ f: 1047, dur: 0.16, vol: 0.13, wave: 'triangle' }, { f: 2094, at: 0.03, dur: 0.2, vol: 0.05, wave: 'sine' }] },
  /** A squeaky "boink": down, then up. */
  bop: { notes: [
    { f: 520, to: 170, dur: 0.09, vol: 0.24, wave: 'triangle' },
    { f: 190, to: 760, at: 0.08, dur: 0.17, vol: 0.2, wave: 'triangle' },
    { f: 700, dur: 0.05, vol: 0.16, wave: 'noise' },
  ] },
  /** The same, with a flutter of wings. */
  bopEagle: { rare: true, notes: [
    { f: 620, to: 210, dur: 0.09, vol: 0.24, wave: 'triangle' },
    { f: 230, to: 880, at: 0.08, dur: 0.17, vol: 0.2, wave: 'triangle' },
    ...[0.2, 0.29, 0.38, 0.47].map((at): Note => ({ f: 1100, to: 500, at, dur: 0.07, vol: 0.2, wave: 'noise' })),
  ] },
  /** A low "pomf", only after a long fall. */
  land: { notes: [{ f: 150, to: 60, dur: 0.16, vol: 0.3, wave: 'sine' }, { f: 260, dur: 0.12, vol: 0.22, wave: 'noise' }] },
  /** Three rising bells. */
  gem: { rare: true, notes: [784, 988, 1319].flatMap((f, i): Note[] => [{ f, at: i * 0.11, dur: 0.45, vol: 0.18, wave: 'triangle' }, { f: f * 2, at: i * 0.11, dur: 0.3, vol: 0.05, wave: 'sine' }]) },
  /** An old creak, then a chime. */
  door: { rare: true, notes: [
    { f: 130, to: 210, dur: 0.16, vol: 0.09, wave: 'sawtooth' }, { f: 170, to: 260, at: 0.18, dur: 0.18, vol: 0.09, wave: 'sawtooth' },
    { f: 1047, at: 0.4, dur: 0.4, vol: 0.14 }, { f: 1568, at: 0.5, dur: 0.5, vol: 0.12 },
  ] },
  /** "Boi-oi-oing". */
  spring: { notes: [{ f: 180, to: 620, dur: 0.13, vol: 0.24 }, { f: 620, to: 380, at: 0.13, dur: 0.09, vol: 0.18 }, { f: 380, to: 640, at: 0.22, dur: 0.09, vol: 0.13 }, { f: 640, to: 420, at: 0.31, dur: 0.12, vol: 0.09 }] },
  /** A little tune: you got this far! */
  flag: { rare: true, notes: [523, 659, 784].map((f, i): Note => ({ f, at: i * 0.1, dur: i === 2 ? 0.4 : 0.14, vol: 0.18 })) },
  /** Tssss. */
  lava: { rare: true, notes: [{ f: 5200, to: 1800, dur: 0.7, vol: 0.26, wave: 'noise' }, { f: 420, to: 160, dur: 0.25, vol: 0.14 }] },
  /** A kind "wah-wah": back to the flag, try again. */
  back: { rare: true, notes: [{ f: 392, to: 370, dur: 0.18, vol: 0.17 }, { f: 311, to: 262, at: 0.2, dur: 0.34, vol: 0.17 }] },
  /** Cough, cough, brrrm. */
  hopIn: { rare: true, notes: [
    { f: 90, to: 60, dur: 0.1, vol: 0.2, wave: 'sawtooth' }, { f: 90, to: 60, at: 0.16, dur: 0.1, vol: 0.2, wave: 'sawtooth' },
    { f: 60, to: 150, at: 0.32, dur: 0.5, vol: 0.2, wave: 'sawtooth' }, { f: 300, at: 0.32, dur: 0.4, vol: 0.12, wave: 'noise' },
  ] },
  /** Clunk. */
  hopOut: { rare: true, notes: [{ f: 240, to: 90, dur: 0.09, vol: 0.28 }, { f: 900, dur: 0.05, vol: 0.2, wave: 'noise' }] },
  /** The dragon breathes in, higher and higher: when it stops, here comes the fire. */
  dragonPuff: { rare: true, notes: [{ f: 110, to: 330, dur: 1.4, vol: 0.2, wave: 'triangle' }, { f: 300, to: 1500, dur: 1.4, vol: 0.2, wave: 'noise' }] },
  dragonFire: { rare: true, notes: [{ f: 700, to: 380, dur: 1.7, vol: 0.42, wave: 'noise' }, { f: 85, to: 60, dur: 1.6, vol: 0.12, wave: 'sawtooth' }] },
  /** A great big "BOINK". */
  dragonBop: { rare: true, notes: [{ f: 360, to: 85, dur: 0.16, vol: 0.34 }, { f: 95, to: 520, at: 0.15, dur: 0.3, vol: 0.3 }, { f: 500, dur: 0.1, vol: 0.26, wave: 'noise' }] },
  /** Your friend now. */
  dragonFriend: { rare: true, notes: [523, 659, 784, 659, 784, 1047].map((f, i): Note => ({ f, at: 0.45 + i * 0.14, dur: i === 5 ? 0.6 : 0.18, vol: 0.19 })) },
  /** You made it to the end of the level! */
  levelDone: { rare: true, notes: [[523, 0, 0.14], [523, 0.15, 0.1], [659, 0.27, 0.14], [784, 0.42, 0.16], [1047, 0.6, 0.7], [784, 0.6, 0.7], [659, 0.6, 0.7]].map(([f, at, dur]): Note => ({ f, at, dur, vol: 0.15 })) },
  /** The lift is here. */
  ding: { rare: true, notes: [{ f: 880, dur: 0.7, vol: 0.3, wave: 'sine' }, { f: 1320, at: 0.18, dur: 0.7, vol: 0.3, wave: 'sine' }] },
} satisfies Record<string, Moment>;

export type MomentName = keyof typeof MOMENTS;

/** How many half-notes up the next quick sparkle is: a scale that always sounds nice, and stops at the top. */
const CLIMB = [0, 2, 4, 7, 9, 12, 14, 16, 19];
export const climb = (n: number) => CLIMB[Math.min(Math.max(0, n), CLIMB.length - 1)];
