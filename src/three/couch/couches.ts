/**
 * Couch designs, as data (decision 0014): a few boxes/cylinders/spheres per couch, in a local
 * frame where the front is +z and y is up, plus what each is good at. Original designs, drawn
 * by src/three/couch/models.ts in the same crayon-flat style as the rest of the game.
 * `slot` says which colour the part takes: the couch body, its cushions, trim, or dark bits.
 */
import type { KartStats } from './kart.ts';

export type Part = {
  shape: 'box' | 'cyl' | 'sphere';
  /** centre */
  p: [number, number, number];
  /** box: w,h,d; cylinder: radius, height, (unused); sphere: rx, ry, rz */
  s: [number, number, number];
  slot: 'body' | 'cushion' | 'trim' | 'dark';
  /** euler radians */
  rot?: [number, number, number];
};

export type CouchDesign = {
  id: string;
  name: string;
  blurb: string;
  /** 1..5 stars */
  speed: number;
  accel: number;
  grip: number;
  wheels: { x: number; z: number; r: number }[];
  /** where the driver sits (centre of their bottom) */
  seat: [number, number, number];
  /** where the steering wheel goes */
  wheel: [number, number, number];
  parts: Part[];
  /** radius for the blob shadow and camera */
  size: number;
};

const W4 = (x: number, zf: number, zb: number, r: number) => [
  { x: -x, z: zf, r }, { x, z: zf, r }, { x: -x, z: zb, r }, { x, z: zb, r },
];

export const COUCHES: CouchDesign[] = [
  {
    id: 'sofa', name: 'Cosy Sofa', blurb: 'A proper three-seater. Good at everything!',
    speed: 3, accel: 3, grip: 3, size: 1.9,
    wheels: W4(0.95, 1.0, -1.0, 0.38), seat: [0, 0.78, -0.1], wheel: [0, 1.15, 0.55],
    parts: [
      { shape: 'box', p: [0, 0.5, 0], s: [1.7, 0.45, 2.5], slot: 'body' },
      { shape: 'box', p: [0, 0.88, -0.1], s: [1.4, 0.3, 1.5], slot: 'cushion' },
      { shape: 'box', p: [0, 1.1, -1.05], s: [1.7, 0.6, 0.4], slot: 'body' },
      { shape: 'box', p: [0, 1.08, -0.82], s: [1.3, 0.4, 0.16], slot: 'cushion' },
      { shape: 'box', p: [-0.88, 0.95, -0.1], s: [0.28, 0.5, 1.9], slot: 'body' },
      { shape: 'box', p: [0.88, 0.95, -0.1], s: [0.28, 0.5, 1.9], slot: 'body' },
      { shape: 'box', p: [0, 0.78, 1.02], s: [1.5, 0.3, 0.3], slot: 'trim' },
      { shape: 'box', p: [0, 0.42, 1.3], s: [1.2, 0.22, 0.12], slot: 'dark' },
    ],
  },
  {
    id: 'armchair', name: 'Zippy Armchair', blurb: 'Small and twitchy. Zooms round corners!',
    speed: 2, accel: 4, grip: 4, size: 1.6,
    wheels: W4(0.7, 0.75, -0.75, 0.34), seat: [0, 0.78, -0.05], wheel: [0, 1.1, 0.45],
    parts: [
      { shape: 'box', p: [0, 0.5, 0], s: [1.3, 0.4, 1.9], slot: 'body' },
      { shape: 'box', p: [0, 0.82, -0.05], s: [0.95, 0.3, 1.1], slot: 'cushion' },
      { shape: 'box', p: [0, 1.12, -0.8], s: [1.3, 0.75, 0.35], slot: 'body' },
      { shape: 'sphere', p: [0, 1.5, -0.8], s: [0.65, 0.22, 0.2], slot: 'trim' },
      { shape: 'cyl', p: [-0.7, 0.98, -0.05], s: [0.22, 1.5, 0], slot: 'body', rot: [Math.PI / 2, 0, 0] },
      { shape: 'cyl', p: [0.7, 0.98, -0.05], s: [0.22, 1.5, 0], slot: 'body', rot: [Math.PI / 2, 0, 0] },
      { shape: 'sphere', p: [0, 0.55, 0.9], s: [0.3, 0.3, 0.3], slot: 'trim' },
      { shape: 'box', p: [0, 0.4, 1.0], s: [0.9, 0.2, 0.12], slot: 'dark' },
    ],
  },
  {
    id: 'beanbag', name: 'Squishy Beanbag', blurb: 'Round and bouncy. Sticks to the road!',
    speed: 2, accel: 3, grip: 5, size: 1.7,
    wheels: W4(0.8, 0.8, -0.8, 0.4), seat: [0, 0.9, 0], wheel: [0, 1.2, 0.7],
    parts: [
      { shape: 'sphere', p: [0, 0.85, 0], s: [1.15, 0.7, 1.25], slot: 'body' },
      { shape: 'sphere', p: [0, 0.98, -0.62], s: [0.95, 0.42, 0.45], slot: 'cushion' },
      { shape: 'sphere', p: [0, 1.25, 0.6], s: [0.35, 0.18, 0.3], slot: 'trim' },
      { shape: 'cyl', p: [0, 0.4, 0], s: [0.8, 0.14, 0], slot: 'dark' },
      
    ],
  },
  {
    id: 'chaise', name: 'Posh Chaise', blurb: 'Long and speedy. Slides a bit in the bends!',
    speed: 5, accel: 2, grip: 2, size: 2.2,
    wheels: W4(0.75, 1.5, -1.5, 0.36), seat: [0, 0.75, -0.2], wheel: [0, 1.0, 0.9],
    parts: [
      { shape: 'box', p: [0, 0.5, 0], s: [1.3, 0.4, 3.4], slot: 'body' },
      { shape: 'box', p: [0, 0.84, -0.1], s: [1.1, 0.3, 2.7], slot: 'cushion' },
      { shape: 'box', p: [0, 1.0, -1.5], s: [1.3, 0.55, 0.35], slot: 'body' },
      { shape: 'cyl', p: [0, 1.0, 1.5], s: [0.45, 1.25, 0], slot: 'trim', rot: [0, 0, Math.PI / 2] },
      { shape: 'box', p: [0.52, 0.7, 1.4], s: [0.12, 0.3, 0.7], slot: 'body' },
      { shape: 'box', p: [0, 0.4, 1.72], s: [0.9, 0.2, 0.12], slot: 'dark' },
      { shape: 'sphere', p: [0, 1.4, -1.5], s: [0.26, 0.26, 0.26], slot: 'trim' },
    ],
  },
];

export const couchById = (id: string) => COUCHES.find((c) => c.id === id) ?? COUCHES[0];

/** Base stats of a couch design before upgrades. Upgrades are layered on in upgrades.ts. */
export function baseStats(c: CouchDesign): KartStats {
  return {
    topSpeed: 25 + c.speed * 1.5,
    accel: 12 + c.accel * 2.2,
    grip: 3.2 + c.grip * 1.15,
    turn: 1.85 + c.grip * 0.07 + (5 - c.speed) * 0.06,
    boostPower: 11,
    boostTime: 1.8,
  };
}
