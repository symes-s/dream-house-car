/**
 * THE KNOBS FILE.
 *
 * This is the file to change when she says "make it jump higher!" or
 * "the hot tub should be PINK!". Every value here is safe to tweak live:
 * save the file and the game reloads.
 */
import studioChoices from '@content/settings.json';
import { PHYSICS } from './physics';
import type { Look, Piece } from './inside/pieces.ts';

/**
 * Defaults. Choices she makes in the Design Studio live in design-settings.json
 * and are layered on top (see the bottom of this file).
 */
const defaults = {
  dressingRoom: {
    searchSeconds: 5, // Doodle Make's search bar is slow on purpose, so you scroll instead
  },
  player: {
    name: 'Me',
    speed: PHYSICS.speed, // how fast you run
    jump: PHYSICS.jump, // how high you jump (bigger = higher)
    airJumps: PHYSICS.airJumps, // extra flaps in the air after the first jump (0 = normal jump, 99 = fly forever!)
    airJumpPower: PHYSICS.airJumpPower, // how strong each air flap is
    glideFallSpeed: 160, // hold jump to float down slowly like a jetpack (0 = no gliding)
    hearts: 5, // Lava takes one away.
    // How you LOOK is per player now: the avatar page (/avatar), src/avatar/avatar.ts
  },

  car: {
    name: 'The Dream House Car',
    bodyColor: '#ff9ad5',
    roofColor: '#9b6bff',
    hotTubColor: '#5fd3ff',
    rocketFlameColor: '#ffb020',
    flySpeed: 300,
    // Her feature list. Add things here, then draw them in src/art/car.ts
    features: ['hot tub', 'rockets', 'big windows', 'chimney'],
  },

  world: {
    gravity: PHYSICS.gravity,
    paperColor: '#fdf8ec',
    lineColor: '#cfe3ff',
    sparkleColor: '#ffd23f',
    sparkleCount: 12,
    width: 4000, // how long the level is
  },

  /** Hand-drawn wobbliness. 0 = neat ruler lines, 3 = very wobbly crayon. */
  roughness: 1.6,
};

/** Deep-merge her Studio choices over the defaults. */
function merge<T>(base: T, over: unknown): T {
  if (!over || typeof over !== 'object' || Array.isArray(over)) return (over ?? base) as T;
  const out: any = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = merge((base as any)?.[k], v);
  return out;
}

export const config = merge(defaults, studioChoices);

export type Room = {
  id: string;
  name: string;
  size: 'teeny tiny' | 'small' | 'normal' | 'big' | 'giant';
  purpose: string;
  things: string[];
  trouble: string;
  next_to: string[];
  her_words: string;
  /** If she set one, the secret door in this room only opens when it is said. */
  password?: string;
  /** Which floor: 0 = G (the entry, and where a room with no floor goes), 1-9 above it. See src/three/floors.ts. */
  floor?: number;
  /** How many floors tall the room is (1-3, default 1). See roomHeight() in src/three/floors.ts. */
  height?: number;
  /** The little picture picked at the blueprint desk (src/art/car-model.ts). Missing = guessed from the name. */
  icon?: string;
  /** What stands inside, laid out on the room sheet (decision 0022). Missing = nobody has yet: src/inside/rules.ts sets out `things`. */
  inside?: Piece[];
  /** Pieces taken out, newest first: nothing is thrown away. */
  away?: Piece[];
  /** Wall and floor colours, and night or day. */
  look?: Look;
  /** Layout only (never saved): on a gallery void, the name of the tall room below. */
  below?: string;
  /** Layout only (never saved): a hall's or the lift's width, and a hall on a floor with no rooms. */
  width?: number;
  empty?: boolean;
  /** Built by the server: 'building' shows a clock, 'ready' means it's in the game. */
  build?: { status: 'building' | 'ready'; seconds: number; ready: string };
};

/** Her blueprints, shared like the settings. Rooms marked ready are built into the 3D house. */
export const design: { rooms: Room[]; box: Room[]; changes: { by: string; at: string; what: string }[] } = { rooms: [], box: [], changes: [] };

/**
 * The shared design on the server (friends' Studio changes) wins over the copy bundled
 * into the build. Call before the game starts. Offline, the bundled copy is used.
 */
export async function loadDesign() {
  const fresh = await fetchDesign();
  if (fresh) Object.assign(config, merge(defaults, fresh.settings ?? {}));
}

/** Fetch the shared design (settings + rooms). Returns undefined if the server can't be reached. */
export async function fetchDesign(): Promise<{ settings?: unknown; plan?: { rooms?: Room[] } } | undefined> {
  try {
    const r = await fetch('/api/design', { cache: 'no-store' });
    if (!r.ok) return undefined;
    const j = await r.json();
    for (const k of ['rooms', 'box', 'changes'] as const) design[k] = Array.isArray(j.plan?.[k]) ? j.plan[k] : [];
    return j;
  } catch {
    return undefined; // offline: keep what we have
  }
}
export type GameConfig = typeof defaults;
