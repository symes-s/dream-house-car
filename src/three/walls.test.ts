import test from 'node:test';
import assert from 'node:assert/strict';
import { keepOutOfWalls, roomsInSight, DOOR_HALF, WALL_GAP } from './walls.ts';

const run = (before: [number, number], to: [number, number], walls = [6]) => {
  const p = { x: to[0], z: to[1] };
  keepOutOfWalls(p, { x: before[0], z: before[1] }, walls);
  return p;
};

test('walking into a wall away from the doorway stops you and keeps your sideways position', () => {
  assert.deepEqual(run([5, 3], [5.8, 3]), { x: 6 - WALL_GAP, z: 3 });
});

test('you slide along the wall, never get moved into the doorway', () => {
  assert.deepEqual(run([5, 3], [5.9, 3.5]), { x: 6 - WALL_GAP, z: 3.5 });
});

test('the doorway lets you through', () => {
  assert.deepEqual(run([5, 0.5], [6.1, 0.5]), { x: 6.1, z: 0.5 });
  assert.deepEqual(run([5, -DOOR_HALF], [6.1, -DOOR_HALF]), { x: 6.1, z: -DOOR_HALF });
});

test('just outside the doorway is wall', () => {
  assert.deepEqual(run([5, 0.95], [6.1, 0.95]), { x: 6 - WALL_GAP, z: 0.95 });
});

test('it works from the other side too', () => {
  assert.deepEqual(run([6.5, -3], [5.9, -3]), { x: 6 + WALL_GAP, z: -3 });
});

test('away from the wall nothing changes, and every wall in the list counts', () => {
  assert.deepEqual(run([2, 3], [2.5, 3]), { x: 2.5, z: 3 });
  assert.deepEqual(run([16, 3], [16.9, 3], [6, 17]), { x: 17 - WALL_GAP, z: 3 });
});

test('only the rooms you could see through the doorways are drawn', () => {
  const starts = [6, 17, 28, 39];
  assert.deepEqual(roomsInSight({ x: 0, z: 0 }, starts), [true, true, true, true]); // straight down the middle: all of them
  assert.deepEqual(roomsInSight({ x: 0, z: 4 }, starts), [true, false, false, false]); // from the side: the next one only
  assert.deepEqual(roomsInSight({ x: 22, z: 4 }, starts), [true, true, true, false]); // always the ones next door
  assert.deepEqual(roomsInSight({ x: 27.8, z: 0.8 }, starts).slice(1, 3), [true, true]); // standing in a doorway
  assert.deepEqual(roomsInSight({ x: 0, z: 0 }, starts, [17]), [true, false, false, false]); // a closed door hides the rest
});
