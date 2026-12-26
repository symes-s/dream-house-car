/**
 * YOUR LEVELS.
 *
 * This is the file to copy when you want another level. Each one is plain data: see the `Level`
 * type in `src/level.ts` for every field. Ground cells are 200px wide (cell n spans x = 200n ..
 * 200n+200) and the grass is at y = 646. One jump reaches about 135px up, plus the air flaps.
 *
 * The LAST level ends at the Dream House Car. On every earlier level give an `exit` gate instead
 * (the car's position is ignored there). What the engine can build, beyond the plain ground, holes
 * and clouds below:
 *   movers    platforms that travel back and forth      { x, y, dx|dy, speed, w? }
 *   critters  walkers that send you to the checkpoint   { x, range, kind: 'beetle' | 'slug' }
 *             or an eagle that swoops from height y      { x, range, y: 330, kind: 'eagle' }
 *   rides     a desert car hiding behind something      { x, kind: 'rhino' | 'hopper' | 'spiker', behind: 'rock' | 'bush' | 'scrap' }
 *   dragon    the boss that guards the exit or the car  { name, x, range, gate, color? }
 *   gems/doors collect a colour, open the same-colour door
 *   vines     climb up and down                         { x, top, bottom }
 *   springs   a bounce pad                              { x }
 *   bridges, walls, waterfalls, signs, flags, a `shortcut`, a `theme` from 0 (meadow) to 1 (jungle),
 *             or `look: 'desert'`
 * Secret levels (`secretLevels`) are reached from a hidden `secretEntrance` and leave with
 * `exit: { x, to: 'car' }`. `npm test` runs the validator (src/levels/validate.ts) over all of them,
 * and the Level Forge uses the same checks on levels it generates.
 */
import type { Level } from '../src/level';

export const levels: Level[] = [
  {
    name: 'Find the Car',
    width: 4000,
    groundGaps: [7, 8, 14],
    clouds: [{ x: 600, y: 520 }, { x: 900, y: 420 }, { x: 1250, y: 480 }, { x: 1600, y: 380 }, { x: 2000, y: 460 }, { x: 2900, y: 470 }],
    flags: [1950, 3150],
    sparkles: 12,
    rides: [{ x: 1000, kind: 'rhino', behind: 'rock' }],
    car: { x: 3550, y: 460 },
    space: { planetY: -1650, label: '🍭 The Candy Planet!' },

    // A shortcut is optional: a hard-to-reach cloud that teleports to the car.
    // Stand on `teleport` (you must land, not fly past) and you are next to the car,
    // wherever it is. `clouds` are the climbing steps.
    // signs: [{ x: 430, y: 540, text: '🛣️ the FUN way →' }],
    // shortcut: { clouds: [{ x: 250, y: 470 }, { x: 420, y: 280 }], teleport: { x: 420, y: 280 } },
  },
];

/** Secret levels, reached through a hidden `secretEntrance` on a main level. None to start with. */
export const secretLevels: Level[] = [];
