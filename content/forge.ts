/**
 * YOUR LEVEL FORGE NOTES.
 *
 * What the nightly level generator (server/level-forge.ts, `npm run forge`) should know about
 * YOUR game: its world, the rules you want every level to follow, and how the scenery changes
 * from the first level to the last. Everything the engine knows is generic; this is your flavour.
 * The example levels shown to the model are picked in server/forge-cli.ts from content/levels.ts.
 */
import type { ForgeContent } from '../server/level-forge.ts';

export const forgeContent: ForgeContent = {
  world:
    'A hand-drawn, crayon-on-notebook-paper platformer for a young child: you run, jump and flap in the air, collect sparkles, dodge lava and grumpy critters, and the goal is a flying car with a house on top. These new levels are extra ADVENTURES, so they should feel like exploring somewhere new and a bit magical.',
  rules: [
    'Everything must be finishable by a young child on a touch screen with unlimited retries: lots of checkpoint flags, no pixel-perfect jumps.',
    'Give each level ONE memorable idea (for example: a lift puzzle, a vine climb, a gem hunt, a spring tower, a long bridge) and let the rest support it.',
    'Signs should be warm and funny, in plain words a child can read aloud.',
  ],
  themes: [
    { at: 0, name: 'sunny meadow' },
    { at: 0.5, name: 'edge of the jungle' },
    { at: 1, name: 'deep jungle' },
  ],
};
