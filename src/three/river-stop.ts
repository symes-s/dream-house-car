/**
 * The day the river stops (the kids: "the lazy river stops and you fall in"). A joke, never a punishment.
 * It goes by the clock, so friends in tubes all fall in together. Pure: no three.js, no DOM.
 */
export const STOP = {
  /** Once in every so many seconds, at a moment you cannot guess. */
  every: 90,
  /** Seconds after it starts: the water has stopped, you tip, you are under, you come up, you are back, it flows again. */
  still: 1.6, tip: 2.6, under: 2.95, up: 5, back: 5.4, go: 6, end: 7.6,
} as const;
const EDGE = 12; // never right at the start or end of its turn, so two are never close together

/** The same "random" number for the same turn, on everybody's iPad. */
const pick = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

/** Seconds since the river began to stop, or undefined while it flows. */
export function stopping(ms: number): number | undefined {
  const s = ms / 1000, turn = Math.floor(s / STOP.every), t = s - turn * STOP.every - (EDGE + pick(turn % 100000) * (STOP.every - 2 * EDGE - STOP.end));
  return t >= 0 && t < STOP.end ? t : undefined;
}

const ease = (f: number) => { const x = Math.max(0, Math.min(1, f)); return x * x * (3 - 2 * x); };
/** How fast the water runs: 1 as usual, 0 stopped. */
export const pace = (t: number | undefined) => (t === undefined ? 1 : t < STOP.go ? 1 - ease(t / STOP.still) : ease((t - STOP.go) / (STOP.end - STOP.go)));
/** How far in you have fallen: 0 in your tube, 1 right under. */
export const dip = (t: number | undefined) => (t === undefined ? 0 : t < STOP.up ? ease((t - STOP.tip) / (STOP.under - STOP.tip)) : 1 - ease((t - STOP.up) / (STOP.back - STOP.up)));
/** How much the tube wobbles before it tips, 0 to 1. */
export const wobble = (t: number | undefined) => (t === undefined || t < STOP.still * 0.6 || t > STOP.tip ? 0 : ease((t - STOP.still * 0.6) / (STOP.tip - STOP.still * 0.6)));
