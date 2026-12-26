import test from 'node:test';
import assert from 'node:assert/strict';
import { fromMap, mergeCells, openEdges, sparkleSpots } from './from-map.ts';
import { walkLevel } from './walk.ts';
import { validateLevel } from './validate.ts';
import { easyErrors, easyWay } from './easy.ts';

const cave = (map: string) => fromMap(map, { name: 'Test', look: 'cave' });

test('a map becomes rock, a start and a gate, and a wrong letter says where it is', () => {
  const l = cave('\n#####\n#S*E#\n#####');
  assert.deepEqual(l.start, { x: 150, y: 200 });
  assert.deepEqual(l.exit, { x: 350, y: 200 });
  assert.equal(l.width, 500);
  assert.equal(sparkleSpots(l).length, 1);
  assert.throws(() => cave('#S?#'), /"\?" at row 1, column 3/);
  assert.deepEqual(mergeCells(['##', '##', '#.'], '#'), [{ x: 0, y: 0, w: 200, h: 200 }, { x: 0, y: 200, w: 100, h: 100 }]);
});

test('open edges leave out the parts covered by other rock', () => {
  const rocks = [{ x: 0, y: 100, w: 300, h: 100 }, { x: 100, y: 0, w: 100, h: 100 }];
  assert.deepEqual(openEdges(rocks, 'top'), [{ x: 0, y: 100, w: 100 }, { x: 200, y: 100, w: 100 }, { x: 100, y: 0, w: 100 }]);
});

test('a plain walk works, and a wall that is too tall does not', () => {
  assert.equal(walkLevel(cave('\n........\n........\nS......E\n########')).exit, true);
  assert.equal(walkLevel(cave('\n###########\n#....#....#\n#....#....#\n#....#....#\n#....#....#\n#S...#...E#\n###########')).exit, false);
});

test('a ceiling stops a jump that open air allows', () => {
  const open = '\n......\n......\n......\n....E.\n...###\nS..###\n######';
  assert.equal(walkLevel(cave(open)).exit, true);
  const low = '\n######\n######\n...###\n...#E#\n...###\nS..###\n######';
  assert.equal(walkLevel(cave(low)).exit, false);
});

test('a pit with no way out is a trap; a vine or lava makes it fair', () => {
  const pit = (x: string) => cave(`\n..........\n..........\n..........\nS........E\n###....###\n###....###\n###....###\n###....###\n###....###\n###${x}###\n##########`);
  assert.ok(walkLevel(pit('....')).traps.length > 0);
  assert.deepEqual(walkLevel(pit('~~~~')).traps, []);
  const vine = cave('\n..........\n..........\n..........\nS..|.....E\n###|...###\n###|...###\n###|...###\n###|...###\n###|...###\n###|...###\n##########');
  assert.deepEqual(walkLevel(vine).traps, []);
});

test('dropping past a gem you cannot climb back to is a trap', () => {
  const l = cave('\n..........\n..........\nS.1.......\n#####.....\n#####.....\n#####.....\n#####.....\n#####...##\n#####...R.\n#####...RE\n##########');
  assert.ok(walkLevel(l).traps.length > 0);
});

test('a machine-made level may not use the hand-made fields', () => {
  const v = validateLevel({ name: 'X', width: 4000, flags: [1000, 2500], exit: { x: 3800 }, depth: 900 }, { generated: true });
  assert.ok(v.errors.some((e) => /cannot use "depth"/.test(e)), v.errors.join());
});

// The Big Climb as it was on 2026-12-26: a grown-up tried the jump from the vine to the ledge a dozen times.
// walk.ts said yes, because a robot can do it. It took three well-timed flaps.
const OLD_CLIMB = `
......................
......................
...............*....E.
..........---..#######
#####.........########
####....*......#######
####..---...---..#####
###..............#####
##cF...---.......#####
#####.......---...####
####...............###
####.*...---.....F..##
####...........#######
###..---......########
###.......--..|..*####
###c..........|...####
######........|...####
#####...*.....|...####
###.............b.F.##
##....---...##########
##.........###########
#c...o.F......---..*##
###########........--#
#######......---.....#
####.*...........---.#
###....---...........#
#S..c......s......o.F#
######################
`;

test('a jump that only a robot can make is caught', () => {
  const swap = (map: string, a: string, b: string) => { assert.ok(map.includes(a)); return map.replace(a, b); };
  assert.equal(walkLevel(cave(OLD_CLIMB)).exit, true, 'the robot is happy');
  assert.equal(easyWay(cave(OLD_CLIMB)).exit, false, 'a person is not');
  const shaft = swap(OLD_CLIMB, '##.........###########', '##............########'); // the first pinch mended
  const stuck = easyWay(cave(shaft));
  assert.equal(stuck.exit, false, 'the jump beside the vine is caught by itself');
  assert.ok(stuck.reached[0].y >= 1500, 'and nobody gets above it');
  assert.match(easyErrors(cave(shaft)).join(), /too hard/);
  assert.deepEqual(easyErrors(cave(swap(shaft, '--..|', '---.|'))), [], 'a longer ledge mends it');
});

test('a low ceiling makes a wide jump too hard', () => {
  const lava = (roof: string) => cave(`\n${roof}\n...........\n...........\nS.........E\n####~~~####\n###########`);
  assert.equal(easyWay(lava('...........')).exit, true, 'fine under open sky');
  assert.equal(easyWay(lava('###########')).exit, false, 'bumps her head');
});
