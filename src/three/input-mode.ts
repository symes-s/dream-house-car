/** One navigation scheme per visit to the house (decision 0017): never a mix of the two. */
export type InputMode = 'touch' | 'desktop';

export interface InputEnv {
  maxTouchPoints: number;
  userAgent: string;
  platform: string;
  /** matchMedia('(any-pointer: coarse)').matches */
  anyCoarse: boolean;
  /** matchMedia('(any-pointer: fine)').matches */
  anyFine: boolean;
  /** matchMedia('(any-hover: hover)').matches */
  anyHover: boolean;
}

const mq = (q: string) => typeof matchMedia === 'function' && matchMedia(q).matches;

export function currentInputEnv(): InputEnv {
  return {
    maxTouchPoints: navigator.maxTouchPoints || 0,
    userAgent: navigator.userAgent,
    platform: navigator.platform || '',
    anyCoarse: mq('(any-pointer: coarse)'),
    anyFine: mq('(any-pointer: fine)'),
    anyHover: mq('(any-hover: hover)'),
  };
}

/**
 * An iPad is always touch, even with a trackpad or keyboard (it can report `pointer: fine`, and Safari
 * on iPad has no usable pointer lock). iPadOS can pose as a Mac, but a Mac has no touch points.
 * Other devices with a real mouse/trackpad that can hover (touchscreen laptops) are desktop;
 * otherwise any touch means touch.
 */
export function inputMode(env: InputEnv = currentInputEnv()): InputMode {
  if (/iPad/.test(env.userAgent) || (/Macintosh/.test(env.userAgent) && env.maxTouchPoints > 1)) return 'touch';
  if (env.anyFine && env.anyHover) return 'desktop';
  if (env.maxTouchPoints > 0 || env.anyCoarse) return 'touch';
  return 'desktop';
}
