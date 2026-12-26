/**
 * The live shared game state, synced by Colyseus from the server to every player.
 * Shared by the server (server/car-room.ts) and the game (src/net/multiplayer.ts).
 */
import { schema, t, type SchemaType } from '@colyseus/schema';

/** One kid in the shared car. */
export const NetPlayer = schema({
  name: t.string(),
  color: t.string(),
  x: t.number(),
  y: t.number(),
  flip: t.boolean(),
  /** 'walk' | 'drive' | 'inside' */
  mode: t.string(),
  /** Walk-cycle frame (0 or 1). */
  frame: t.uint8(),
  /** Where they stand inside the 3D house (metres) and which way they face, while mode is 'inside'. */
  ix: t.number(),
  iy: t.number(),
  iz: t.number(),
  yaw: t.number(),
  /** Which level (0-based) they are playing; you only see friends on your own level. */
  level: t.uint8(),
  /** Which hidden desert car they are riding: 0 on foot, else its number in RIDE_KINDS + 1 (src/creatures.ts). */
  ride: t.uint8(),
  /** The player's look as JSON (src/avatar/avatar.ts), checked by the server. */
  avatar: t.string(),
}, 'NetPlayer');
export type NetPlayer = SchemaType<typeof NetPlayer>;

export const CarState = schema({
  players: t.map(NetPlayer),
  /** "level:index" -> true once anyone has collected that sparkle (it's gone for everyone on that level). */
  stars: t.map('boolean'),
  /** "level:index" -> true once a critter has been bopped away. */
  bops: t.map('boolean'),
  /** "level:index" -> true once a gem door has been opened. */
  doors: t.map('boolean'),
}, 'CarState');
export type CarState = SchemaType<typeof CarState>;

/** Messages the game sends to the server. */
export type InsidePose = { x: number; y: number; z: number; yaw: number };
export type PoseMessage = { x: number; y: number; flip: boolean; mode: 'walk' | 'drive' | 'inside'; frame: number; level?: number; ride?: number; inside?: InsidePose };
export type ThingMessage = { level: number; i: number };
