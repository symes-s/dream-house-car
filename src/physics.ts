/**
 * The numbers that decide what a player can jump, in one pure file with no imports.
 * `game-config.ts` builds its defaults from these, `PlayScene` uses `SPRING_BOOST`, and the level
 * validator (`src/levels/validate.ts`, also used by the Level Forge on the server) reads them to
 * decide whether a level can be finished. Erasable TypeScript only: the server imports this too.
 *
 * Her Design Studio choices can change jump/speed/gravity later; the validator always judges
 * against these defaults, so a Doodle tweak never silently makes a stored level unfair.
 */
export const PHYSICS = {
  gravity: 1400, // px/s² pulling down
  speed: 260, // px/s running
  jump: 620, // px/s launch speed of the first jump (off the ground)
  airJumps: 3, // extra flaps in the air
  airJumpPower: 520, // px/s launch speed of each flap
} as const;

/** px/s launch speed of a spring pad. */
export const SPRING_BOOST = 1020;

/** Vines (px/s): climbing, sliding down when you let go, and the little hop off the top. */
export const VINE = { climb: 240, slide: 70, hop: 330 } as const;

/** Layout of the 2D world: ground cells are 200px wide, the screen is 720 high, the grass top is at y=646. */
export const CELL = 200;
export const WORLD_H = 720;
export const GROUND_TOP = WORLD_H - 74;
