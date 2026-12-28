/**
 * YOUR SOUNDS. Anything here wins over the engine's own (`src/sound/moments.ts`).
 * Ask your kid: "What noise should a beetle make when you bop it?"
 */
import type { Moment, MomentName } from '../src/sound/moments.ts';

export const sounds: Partial<Record<MomentName, Moment>> = {};
