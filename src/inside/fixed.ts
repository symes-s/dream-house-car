/**
 * Where the built rooms' own furniture stands, so the room sheet can draw it and nothing is put on top of it.
 * [x, z, w, d] from the middle of the room, and the spots you must be able to reach to use things [x, z, reach].
 * Measured from the running game at each room's usual width. If a furnisher in src/three/rooms/ moves its
 * furniture, update this too. The 3D house checks the real furniture again, so a stale line can never trap anybody.
 */
import { makeRiver, poolBlocks } from '../three/river.ts';
import { towerBlock, towerOf } from '../three/slide.ts';

export type Fixed = { w: number; solids: number[][]; uses: number[][]; bounce?: number[][]; /** Only in a room two or more floors tall. */ tall?: { solids: number[][]; uses: number[][] } };
export const FIXED: Record<string, Fixed> = {
  lazyRiver: { w: 11, solids: poolBlocks(), uses: [[makeRiver().steps.x, makeRiver().steps.z, 1]], tall: { solids: [towerBlock()], uses: [[towerOf(11).foot.x, towerOf(11).foot.z, 0.6]] } },
  iceCreamShop: { w: 11, solids: [[2.9, -3.18, 2.2, 4.45], [2.9, 3.18, 2.2, 4.45], [-1.6, -3.6, 4.9, 1.5], [-2.5, 3.3, 1.2, 1.2], [0.5, 4.1, 1.2, 1.2], [1.75, -4.65, 0.95, 0.95]], uses: [[4.3, 0, 2.6], [1, -2.6, 2.4], [1.25, -3.25, 2.2]] },
  chocolatePalace: { w: 15, solids: [[0, -3.5, 2.9, 2.9], [2.3, -3.5, 0.8, 0.8], [5.8, 3.6, 1.4, 1.4], [-4, -6.5, 3, 1.3], [4, -6.5, 3, 1.3], [-4, 6.5, 3, 1.3], [4, 6.5, 3, 1.3]], bounce: [[-3.3, 3.9, 1.6, 1.6], [0, 5.1, 1.6, 1.6], [3.1, 3.5, 1.6, 1.6]], uses: [[2.3, -2, 2.6], [4.7, 3.6, 2.2], [-4, -4.8, 2.2], [4, -4.8, 2.2], [-4, 4.8, 2.2], [4, 4.8, 2.2]] },
  kidsLounge: { w: 11, solids: [[-4.2, -4.4, 1.1, 1.1], [3.9, -4.5, 1.21, 1.21], [-3.9, 4.5, 1.21, 1.21], [-2.4, 4.7, 0.94, 0.94], [4, 4.3, 1.1, 1.1], [0, -4.6, 3.4, 1], [1.9, 4.75, 1.3, 0.7], [-0.3, 4.75, 1.4, 0.9]], bounce: [[0, 0, 6.6, 6.6]], uses: [] },
  arcade: { w: 11, solids: [[4.9, -4.2, 1, 1.35], [4.9, -2.65, 1, 1.45], [4.9, -1.05, 0.95, 0.95], [4.9, 4.3, 0.95, 0.95], [4.25, 2.4, 2.5, 1.9], [-2.5, -4.4, 0.9, 0.9]], bounce: [[1.2, 0, 2.8, 8.2]], uses: [[3.65, -4.2, 2.6], [3.65, -2.65, 2.6], [3.77, -1.05, 2.6], [3.92, 4.3, 2.6], [2.6, 2.4, 2.4], [-2.5, -4.4, 2.4]] },
  waterpark: { w: 11, solids: [[-3.9, -4.4, 1.6, 1.6], [3.3, -3.2, 3.7, 3.7], [0, -3.7, 2.2, 2.2], [1, 3.7, 0.8, 1.4], [2.4, 3.7, 0.8, 1.4], [3.8, 3.7, 0.8, 1.4], [-1.5, 3.6, 0.7, 0.7]], bounce: [[-2.9, -1.7, 2, 2]], uses: [[-4.3, -2.25, 1.3], [2.8, -1, 0.9]] },
  bigBedroom: { w: 11, solids: [[-3.85, -4.8, 2.1, 1.1], [2, -3.2, 2.6, 2.6], [-3.2, 5, 2, 0.7], [0.4, 5, 1.2, 0.8]], uses: [[-4.45, -3.25, 1.5]] },
  doodleMake: { w: 11, solids: [[4.6, -4.4, 1.3, 2.1], [4.6, -2.35, 1.3, 2.1], [4.6, 3, 1.3, 2.1], [0.8, 0, 1.6, 1.6]], uses: [[3.1, -4.4, 2.6], [3.1, -2.35, 2.6], [3.1, 3, 2.6]] },
  couchMobile: { w: 11, solids: [[1.5, -3, 1.8, 1.8], [1.5, -1, 1.8, 1.8], [1.5, 1, 1.8, 1.8], [1.5, 3, 1.8, 1.8]], uses: [[-0.4, -3, 2.6], [-0.4, -1, 2.6], [-0.4, 1, 2.6], [-0.4, 3, 2.6]] },
  blueprint: { w: 11, solids: [[3.3, 2.97, 2.6, 1.2], [-2.64, 5.08, 2.7, 0.6], [4.55, -4.55, 0.7, 0.7], [0, -1.7, 3.1, 1.5]], uses: [[0, -0.5, 2.4]] },
};
