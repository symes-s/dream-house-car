/**
 * THE SNACK BOAT on the Lazy River. Change the driver, the colours and the food to what your kid likes: at most three
 * snacks, each with a different power for the next race (`src/snacks.ts`).
 * Everything is made of simple shapes, in metres. The front of the boat is +x, and you float past on its -z side.
 */
import type { SnackBoat } from '../src/snacks.ts';

export const snackBoat: SnackBoat = {
  color: '#5fb8ff',
  hull: [
    { s: 'box', x: 0, y: 0, z: 0, w: 1.7, h: 0.3, d: 0.95, c: '@' },
    { s: 'box', x: 0, y: 0.3, z: 0, w: 1.55, h: 0.06, d: 0.8, c: '@l' },
  ],
  driver: {
    name: 'The captain',
    parts: [
      { s: 'cylinder', x: 0, y: 0, z: 0, w: 0.28, h: 0.3, d: 0.28, c: '#ffb020' },
      { s: 'ball', x: 0, y: 0.28, z: 0, w: 0.3, h: 0.3, d: 0.3, c: '#fff3d6' },
      { s: 'ball', x: 0.13, y: 0.44, z: -0.06, w: 0.04, h: 0.05, d: 0.04, c: '#2b2b3a' },
      { s: 'ball', x: 0.13, y: 0.44, z: 0.06, w: 0.04, h: 0.05, d: 0.04, c: '#2b2b3a' },
      { s: 'cylinder', x: 0, y: 0.55, z: 0, w: 0.26, h: 0.08, d: 0.26, c: '#ffffff' },
    ],
  },
  snacks: [
    { id: 'apple', name: 'Apple', icon: '🍎', power: 'start', parts: [
      { s: 'ball', x: -0.55, y: 0.36, z: -0.2, w: 0.22, h: 0.21, d: 0.22, c: '#e8574a' },
      { s: 'cylinder', x: -0.55, y: 0.55, z: -0.2, w: 0.025, h: 0.08, d: 0.025, c: '#7a4b2a' },
    ] },
    { id: 'melon', name: 'Melon', icon: '🍈', power: 'bubble', parts: [{ s: 'ball', x: -0.2, y: 0.36, z: -0.2, w: 0.32, h: 0.28, d: 0.28, c: '#7bd66b' }] },
    { id: 'juice', name: 'Juice', icon: '🧃', power: 'zoom', drink: true, parts: [
      { s: 'box', x: 0.17, y: 0.36, z: -0.2, w: 0.15, h: 0.24, d: 0.12, c: '#ffb020' },
      { s: 'cylinder', x: 0.2, y: 0.58, z: -0.2, w: 0.025, h: 0.12, d: 0.025, c: '#ffffff' },
    ] },
  ],
};
