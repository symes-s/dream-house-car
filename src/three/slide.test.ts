import assert from 'node:assert/strict';
import test from 'node:test';
import { fixedOf, wayIsClear } from '../inside/rules.ts';
import { RIVER, poolBlocks } from './river.ts';
import { SLIDE, makeSlide, towerBlock } from './slide.ts';

for (const w of [11, 15]) {
  const slide = makeSlide(w), { river, tower } = slide;

  test(`${w}: it starts at the tower's floor, only goes down, and never bends sharply`, () => {
    const a = slide.at(0);
    assert.ok(Math.abs(a.x - (tower.x + tower.w / 2)) < 0.25 && Math.abs(a.z - tower.z) < 0.1, JSON.stringify([a, tower]));
    let was = slide.at(0), dir: number[] | undefined;
    for (let d = 0.1; d <= slide.long; d += 0.1) {
      const p = slide.at(d), l = Math.hypot(p.x - was.x, p.z - was.z), now = [(p.x - was.x) / l, (p.z - was.z) / l];
      assert.ok(p.y < was.y);
      if (dir) assert.ok(now[0] * dir[0] + now[1] * dir[1] > 0.97, `at ${d}`);
      dir = now; was = p;
    }
  });

  test(`${w}: it stays off the walls, off the path and above people floating by, with room where it passes over itself`, () => {
    for (let d = 0; d <= slide.long; d += 0.1) {
      const p = slide.at(d);
      assert.ok(Math.abs(p.x) + SLIDE.half < w / 2 - 0.15 && Math.abs(p.z) + SLIDE.half < w / 2 - 0.05, JSON.stringify(p));
      assert.ok(p.y - 0.1 > RIVER.water + RIVER.eyes + 0.4);
      for (let e = d + 4; e <= slide.long; e += 0.2) {
        const q = slide.at(e);
        if (Math.hypot(p.x - q.x, p.z - q.z) < SLIDE.half * 2 + 0.2) assert.ok(p.y - q.y > SLIDE.eyes + 0.5, `${d} over ${e}`);
      }
    }
  });

  test(`${w}: it ends in a tube on the river, and never jerks you`, () => {
    for (const s of [SLIDE.seconds, SLIDE.calm]) {
      const { path, seconds, s: where } = slide.way(s), dt = seconds / (path.length - 1), end = path[path.length - 1], p = river.at(where);
      assert.ok(Math.hypot(end.x - p.x, end.z - p.z) < 0.01 && Math.abs(end.y - RIVER.water - RIVER.eyes) < 0.01);
      let was = 0;
      for (let i = 1; i < path.length; i++) {
        const v = Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z) / dt;
        assert.ok(v < 9 && Math.abs(v - was) < 1.2, `${i}: ${was} to ${v}`);
        was = v;
      }
    }
  });

  test(`${w}: you can still walk from door to door, to the steps and to the ladder`, () => {
    const blocks = [...poolBlocks(river), towerBlock(w)].map(([x, z, bw, d]) => ({ x, z, w: bw, d }));
    assert.ok(wayIsClear(w, blocks, [[river.steps.x, river.steps.z, 0.5], [tower.foot.x, tower.foot.z, 0.4]]));
  });
}

test('the second time round it passes clear of the tower', () => {
  const s = makeSlide(), t = s.tower;
  for (let d = 8; d <= s.long; d += 0.1) { const p = s.at(d); assert.ok(p.x - SLIDE.half > t.x + t.w / 2 || p.z - SLIDE.half > t.z + t.d / 2, JSON.stringify(p)); }
});

test('the room sheet knows about the tower, but only when the room is tall enough for one', () => {
  const room = { id: 'lazy-river', name: 'Lazy River', size: 'big' as const };
  assert.equal(fixedOf(room)!.solids.length, poolBlocks().length);
  assert.deepEqual(fixedOf({ ...room, height: 2 })!.solids.at(-1), towerBlock());
  assert.equal(fixedOf({ ...room, height: 2 })!.uses.length, 2);
});
