import type * as THREE from 'three';
import type { Room } from '../../game-config';
import type { Avatar } from '../../avatar/avatar';

/**
 * What a room "furnisher" gets to build one of her blueprint rooms for real.
 *
 * Room space: the room spans x from `cx - w/2` (the wall you walk in through, doorway at z = 0)
 * to `cx + w/2`, and z from `-w/2` to `w/2`. Floor is y = 0, ceiling y = 4. Eye height is 1.6.
 */
export type Use = {
  x: number;
  z: number;
  /** Shown as "✋ E: <label>", so write it as a short action: "play the racing game". */
  label: string;
  run: () => void;
  /** Stays usable after it is used (an arcade machine, a slide). Default: one go only. */
  keep?: boolean;
  /** How close you need to be, in metres (default 2.6). */
  reach?: number;
  /** Only while floating. Without it, only while on your feet. */
  afloat?: boolean;
};

export type Floating = {
  /** Where your eyes are now. `wish` is which way you push, as if walking (at most 1 long); `jump`: you pressed jump. */
  step(dt: number, wish: { x: number; z: number }, jump: boolean): { x: number; y: number; z: number };
  out: { x: number; z: number };
};

export type RoomKit = {
  room: Room;
  /** The house's floors (G = 0): every room of the house, the floor you are on, and a way to go to another. */
  floors: { rooms: Room[]; current: number; go(floor: number): void };
  cx: number;
  w: number;
  /** Everything you add must go in here (or use box/label which add for you), so rebuilds clean up. */
  group: THREE.Group;
  /** A rounded-edge block whose BOTTOM sits at y (not its centre). Added to the group, casts shadows. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material): THREE.Mesh;
  /**
   * A glossy toy-block material for a CSS colour. style 'solid' = matte, anything else = shiny.
   * For more control (glow, glass) import { glossy } from '../style'.
   */
  tex(fill: string, style?: string): THREE.Material;
  /** A smooth rounded sign (width metres, 4:1). Not added: position it and add it to group. */
  label(text: string, width: number): THREE.Mesh;
  /** A stable kid-friendly colour for a word. */
  hue(word: string, sat: number): string;
  use(u: Use): void;
  /** Called every frame while inside. `player` is the camera position (read-only please). */
  frame(fn: (dt: number, now: number, player: THREE.Vector3) => void): void;
  /** A short read-aloud message over the 3D view. */
  toast(msg: string): void;
  /** Raise the eyes above standing height (bouncing, standing on a bunk). 0 = normal. Eased. */
  lift(height: number): void;
  /** Carry the player along a path (a slide), ignoring input, then call done. */
  ride(path: THREE.Vector3[], seconds: number, done?: () => void): void;
  /**
   * Let something carry you for as long as it likes (a tube on a river), while you look about. Pass nothing to stop.
   * `out` is where to stand if the house is rebuilt meanwhile.
   */
  float(f?: Floating): void;
  /** Up to three big buttons (or the keys 1, 2, 3) to pick from while you carry on. Pass nothing to take them away. */
  choose(options?: { label: string; run: () => void }[]): void;
  /** Stop walking/looking so a DOM minigame can take the screen. Call the returned fn to come back. */
  pause(): () => void;
  /** Friends who are inside the house with you right now (their avatars and names). */
  friends?: () => { name: string; avatar: Avatar; /** where their feet are */ at: THREE.Vector3 }[];
  /** Where DOM overlays go (the #three element, above the 3D canvas). */
  host: HTMLElement;
  /** A walk-blocker: you can't walk through this footprint (centre x,z and size). It gets a soft shadow unless you say no. */
  solid(x: number, z: number, w: number, d: number, shadow?: boolean): void;
  /** Higher ground (an island): what players put there stands on top of it, not in it. */
  raised: { x: number; z: number; w: number; d: number; y: number }[];
  /** Is there a doorway in the middle of the far wall (x = cx + w/2)? Keep it clear: rooms can be moved about. */
  doorwayAhead: boolean;
  /**
   * A bouncy footprint (centre x,z and size). Jumping on it (Space / the ⬆ button) throws you
   * much higher and keeps you bouncing. power 1 = normal trampoline, 1.4 = super bouncy.
   */
  trampoline(x: number, z: number, w: number, d: number, power?: number): void;
  /** How high you are off the ground right now from jumping/bouncing (metres). */
  jumping(): number;
  /**
   * The real door the house built from a "door"/"gate" thing in her list (a password locks it).
   * It sits in a side wall at x (cx + w/2 or cx - w/2), z = 0, 2.4 wide and 2.9 tall, and slides
   * up into the ceiling when opened. Decorate around it; don't move or remove it.
   */
  door?: { x: number; mesh: THREE.Mesh; isOpen: () => boolean };
};

export type Furnisher = (kit: RoomKit) => void;
