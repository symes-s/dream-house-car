import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Room } from '../game-config.ts';
import { applyFloor, applyHeight, roomHeight, floorButtons, floorLabel, floorOf, layoutFloor, liftX, parseFloor, LIFT_WIDTH, ROOM_WIDTH, START_X } from './floors.ts';

const real = JSON.parse(fs.readFileSync(new URL('../../content/plan.json', import.meta.url), 'utf8')).rooms as Room[];
const mk = (id: string, size: Room['size'], floor?: unknown): Room =>
  ({ id, name: id, size, purpose: '', things: [], trouble: '', next_to: [], her_words: '', floor } as Room);

/** Where each cell starts, and its width. */
const spans = (cells: ReturnType<typeof layoutFloor>) => {
  let x = START_X;
  return cells.map((c) => { const s = { kind: c.kind, x, w: c.w, id: c.room.id }; x += c.w; return s; });
};
const liftStart = (floor: number, rooms = real) => spans(layoutFloor(rooms, floor)).find((s) => s.kind === 'lift')!.x;

test('parseFloor understands G, numbers and "floor 3", and refuses junk', () => {
  assert.equal(parseFloor('G'), 0);
  assert.equal(parseFloor('g'), 0);
  assert.equal(parseFloor('ground'), 0);
  assert.equal(parseFloor(0), 0);
  assert.equal(parseFloor('2'), 2);
  assert.equal(parseFloor('floor 3'), 3);
  assert.equal(parseFloor(9), 9);
  for (const bad of ['banana', -3, 2.5, 99, '', null, undefined, {}, '10', '-1']) assert.equal(parseFloor(bad), undefined, String(bad));
});

test('floorOf defaults to G and floorLabel is Australian', () => {
  assert.equal(floorOf({}), 0);
  assert.equal(floorOf({ floor: 2 }), 2);
  assert.equal(floorOf({ floor: 'banana' as unknown as number }), 0);
  assert.equal(floorLabel(0), 'G');
  assert.equal(floorLabel(3), '3');
});

test('floor buttons: G, the floors with rooms, then one ? for the next empty floor', () => {
  assert.deepEqual(floorButtons([mk('a', 'small')]), [
    { floor: 0, label: 'G', unknown: false },
    { floor: 1, label: '?', unknown: true },
  ]);
  const b = floorButtons([mk('a', 'small'), mk('b', 'small', 2)]);
  assert.deepEqual(b.map((x) => x.label), ['G', '2', '?']);
  assert.equal(b[2].floor, 3);
  assert.ok(!floorButtons([mk('a', 'small', 9)]).some((x) => x.unknown));
});

test('no rooms at all means no lift', () => {
  assert.deepEqual(layoutFloor([], 0), []);
  assert.deepEqual(layoutFloor([], 3), []);
});

const ground = real.filter((r) => floorOf(r) === 0);

test('G has exactly one lift, at the room boundary nearest the middle', () => {
  const cells = layoutFloor(real, 0);
  assert.equal(cells.filter((c) => c.kind === 'lift').length, 1);
  assert.equal(cells.filter((c) => c.kind === 'room').length, ground.length);
  const widths = ground.map((r) => ROOM_WIDTH[r.size]);
  const total = widths.reduce((a, b) => a + b, 0);
  const before = spans(cells).find((s) => s.kind === 'lift')!.x - START_X;
  const prefixes = widths.map((_, i) => widths.slice(0, i + 1).reduce((a, b) => a + b, 0));
  const best = Math.min(...[0, ...prefixes].map((p) => Math.abs(p - total / 2)));
  assert.equal(Math.abs(before - total / 2), best);
  assert.equal(liftX(real), START_X + before);
});

test('the lift is at the same place on every floor, empty or not', () => {
  const rooms = [...real, mk('up1', 'normal', 1), mk('up2', 'small', 2), mk('up2b', 'big', 2)];
  const lx = liftX(rooms);
  for (const f of [0, 1, 2, 5, 9]) assert.ok(Math.abs(liftStart(f, rooms) - lx) < 1e-6, `floor ${f}`);
  assert.equal(spans(layoutFloor(rooms, 5)).find((s) => s.kind === 'lift')!.w, LIFT_WIDTH);
});

test('halls are between 4 and 11 wide, and no floor has more than 8 rooms', () => {
  const lots = Array.from({ length: 14 }, (_, i) => mk(`r${i}`, i % 2 ? 'small' : 'teeny tiny', 1));
  for (const rooms of [real, [...real, ...lots], [...real, mk('x', 'giant', 3)]]) {
    for (const f of [0, 1, 2, 3, 4]) {
      const cells = layoutFloor(rooms, f);
      for (const c of cells) if (c.kind === 'hall') assert.ok(c.w >= 4 && c.w <= 11, `hall ${c.w}`);
      assert.ok(cells.filter((c) => c.kind === 'room').length <= 8);
    }
  }
});

test('a giant room that does not fit before the lift goes after it, and the lift stays put', () => {
  const rooms = [mk('a', 'big'), mk('b', 'big'), mk('c', 'big'), mk('up', 'giant', 1)];
  const lx = liftX(rooms);
  const upstairs = spans(layoutFloor(rooms, 1));
  const lift = upstairs.find((s) => s.kind === 'lift')!;
  assert.ok(Math.abs(lift.x - lx) < 1e-6);
  const giantAt = upstairs.filter((s) => s.kind === 'room')[0];
  if (6 + 15 > lx) assert.ok(giantAt.x >= lift.x + LIFT_WIDTH, 'giant is after the lift');
  // nothing overlaps and the cells touch end to end
  upstairs.slice(1).forEach((s, i) => assert.ok(Math.abs(s.x - (upstairs[i].x + upstairs[i].w)) < 1e-6));
});

test('an empty floor is halls and the lift, marked empty', () => {
  const cells = layoutFloor(real, 4);
  assert.ok(cells.every((c) => c.kind !== 'room'));
  assert.equal(cells.filter((c) => c.kind === 'lift').length, 1);
  const halls = cells.filter((c) => c.kind === 'hall');
  assert.ok(halls.length >= 1);
  assert.ok(halls.every((h) => h.room.empty === true && h.room.floor === 4));
});

test('rooms with a garbage floor are on G', () => {
  const rooms = [mk('a', 'small', 'banana'), mk('b', 'small', 99), mk('c', 'small', -2)];
  assert.equal(layoutFloor(rooms, 0).filter((c) => c.kind === 'room').length, 3);
  assert.ok(layoutFloor(rooms, 1).every((c) => c.kind !== 'room'));
});

test('a house with rooms only upstairs still has a lift on G', () => {
  const rooms = [mk('only', 'normal', 2)];
  assert.equal(liftX(rooms), START_X);
  const g = layoutFloor(rooms, 0);
  assert.deepEqual(g.map((c) => c.kind), ['lift']);
});

test('applyFloor: a plan_room call may leave the floor blank (keep the old one), or move the room', () => {
  assert.equal(applyFloor(2, ''), 2);
  assert.equal(applyFloor(2, 'nonsense'), 2);
  assert.equal(applyFloor(undefined, 'G'), undefined);
  assert.equal(applyFloor(2, '3'), 3);
  assert.equal(applyFloor(2, 'G'), undefined);
  assert.equal(applyFloor(undefined, '1'), 1);
});

// ---- tall rooms ----
const tall = (id: string, size: Room['size'], floor: unknown, height: unknown): Room => ({ ...mk(id, size, floor), height: height as number });
const contiguous = (cells: ReturnType<typeof layoutFloor>) => {
  let x = START_X;
  for (const c of cells) x += c.w;
  return x;
};

test('roomHeight: 1 by default, clamped to 1-3 and to the top of the house, junk is 1', () => {
  assert.equal(roomHeight({}), 1);
  assert.equal(roomHeight({ height: 2 }), 2);
  assert.equal(roomHeight({ height: 99 }), 3);
  for (const bad of [0, -1, 2.5, 'x', null, NaN]) assert.equal(roomHeight({ height: bad as unknown as number }), 1, String(bad));
  assert.equal(roomHeight({ floor: 8, height: 3 }), 2);
  assert.equal(roomHeight({ floor: 9, height: 3 }), 1);
});

test('applyHeight: blank or junk keeps the old height, 1 is stored as nothing', () => {
  assert.equal(applyHeight(2, ''), 2);
  assert.equal(applyHeight(2, 'banana'), 2);
  assert.equal(applyHeight(undefined, '2'), 2);
  assert.equal(applyHeight(2, '1'), undefined);
  assert.equal(applyHeight(undefined, '3'), 3);
  assert.equal(applyHeight(undefined, '9'), 3);
});

const house = [mk('a', 'normal'), tall('b', 'big', undefined, 2), mk('c', 'normal'), mk('d', 'normal'), mk('e', 'small', 1)];

test('a tall room on G leaves a void in the same place on the floor above, and the lift does not move', () => {
  const g = spans(layoutFloor(house, 0));
  const b = g.find((s) => s.kind === 'room' && s.id === 'b')!;
  const up = layoutFloor(house, 1);
  const v = up.find((c) => c.kind === 'void')!;
  assert.ok(v, 'a void on floor 1');
  const vs = spans(up).find((s) => s.kind === 'void')!;
  assert.ok(Math.abs(vs.x - b.x) < 1e-6 && Math.abs(v.w - b.w) < 1e-6);
  assert.ok(Math.abs(liftStart(1, house) - liftStart(0, house)) < 1e-6);
  assert.equal(layoutFloor(house, 2).some((c) => c.kind === 'void'), false);
});

test('every floor is contiguous and the same total as its cells, voids included', () => {
  for (let f = 0; f <= 3; f++) {
    const cells = layoutFloor(house, f);
    const end = contiguous(cells);
    const last = spans(cells).at(-1)!;
    assert.ok(Math.abs(end - (last.x + last.w)) < 1e-6, `floor ${f}`);
  }
});

test('height 3 voids two floors; a tall room based upstairs voids the floor above it', () => {
  const h3 = [tall('a', 'normal', undefined, 3), mk('z', 'normal')];
  assert.ok(layoutFloor(h3, 1).some((c) => c.kind === 'void'));
  assert.ok(layoutFloor(h3, 2).some((c) => c.kind === 'void'));
  assert.ok(!layoutFloor(h3, 3).some((c) => c.kind === 'void'));
  const up = [mk('a', 'normal'), mk('z', 'normal'), tall('u', 'small', 1, 2)];
  assert.ok(!layoutFloor(up, 1).some((c) => c.kind === 'void'));
  assert.ok(layoutFloor(up, 2).some((c) => c.kind === 'void'));
});

test('rooms never sit on top of a void or the lift', () => {
  for (let f = 0; f <= 3; f++) {
    const s = spans(layoutFloor(house, f));
    for (let i = 1; i < s.length; i++) assert.ok(s[i].x >= s[i - 1].x + s[i - 1].w - 1e-6, `floor ${f} cell ${i}`);
  }
});

test('a floor a tall room reaches is a floor in the lift, even with nothing of its own', () => {
  const b = floorButtons([tall('a', 'normal', undefined, 2)]);
  assert.deepEqual(b.map((x) => x.label), ['G', '1', '?']);
});
