import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Room } from '../game-config.ts';
import { carModel, cellColor, iconFor, MAX_CAR_HEIGHT, MAX_CAR_WIDTH, SIDE_LEFT } from './car-model.ts';

const real = JSON.parse(fs.readFileSync(new URL('../../content/plan.json', import.meta.url), 'utf8')).rooms as Room[];
const mk = (name: string, size: Room['size'] = 'normal', extra: Partial<Room> = {}): Room =>
  ({ id: name.toLowerCase().replace(/\W+/g, '-'), name, size, purpose: '', things: [], trouble: '', next_to: [], her_words: '', ...extra } as Room);

test('iconFor guesses what a room is from its name and things', () => {
  assert.equal(iconFor(mk('Big Bedroom')), 'bed');
  assert.equal(iconFor(mk('Ice Cream Shop')), 'food');
  assert.equal(iconFor(mk('Chocolate Palace')), 'food');
  assert.equal(iconFor(mk('Waterpark')), 'pool');
  assert.equal(iconFor(mk('Arcade')), 'game');
  assert.equal(iconFor(mk('Doodle Make')), 'dress');
  assert.equal(iconFor(mk('Zebra Room')), 'star');
  assert.equal(iconFor(mk('Zebra Room', 'normal', { things: ['a big bed'] })), 'bed');
});

test('cellColor is a steady pastel hex colour', () => {
  assert.match(cellColor('Arcade'), /^#[0-9a-f]{6}$/);
  assert.equal(cellColor('Arcade'), cellColor('Arcade'));
  assert.notEqual(cellColor('Arcade'), cellColor('Waterpark'));
});

test('a house with no rooms still makes a small car', () => {
  const m = carModel([]);
  assert.equal(m.cells.length, 0);
  assert.ok(m.width > 0 && m.height > 0 && m.width <= MAX_CAR_WIDTH + 200);
});

test('the real plan: cells fit inside the body, with one lift column on every storey', () => {
  const m = carModel(real);
  const top = Math.max(...real.map((r) => Number(r.floor ?? 0)));
  assert.equal(m.storeys, top + 1);
  const rooms = m.cells.filter((c) => c.kind === 'room');
  assert.equal(rooms.length, real.length);
  for (const c of m.cells) assert.ok(c.x >= -1e-6 && c.x + c.w <= m.bodyW + 1e-6, c.name);
  const lifts = m.cells.filter((c) => c.kind === 'lift');
  assert.equal(lifts.length, m.storeys);
  assert.ok(m.mystery);
});

test('a tall room is a tall cell, and upstairs floors add storeys with a lift at the same x', () => {
  const rooms = [mk('A'), mk('Coaster', 'big', { height: 2 }), mk('B'), mk('Attic', 'small', { floor: 2 })];
  const m = carModel(rooms);
  assert.equal(m.storeys, 3);
  const c = m.cells.find((x) => x.name === 'Coaster')!;
  assert.equal(c.floors, 2);
  assert.equal(c.floor, 0);
  const lifts = m.cells.filter((x) => x.kind === 'lift');
  assert.equal(lifts.length, 3);
  for (const l of lifts) assert.ok(Math.abs(l.x - lifts[0].x) < 1e-6);
  assert.ok(!m.cells.some((x) => (x.kind as string) === 'void'));
});

test('nine floors still fit the limits, and storeys get shorter', () => {
  const few = carModel([mk('A')]);
  const many = carModel(Array.from({ length: 10 }, (_, i) => mk('R' + i, 'normal', { floor: i })));
  assert.equal(many.storeys, 10);
  assert.ok(many.height <= MAX_CAR_HEIGHT, String(many.height));
  assert.ok(many.storeyH < few.storeyH);
  assert.equal(many.mystery, false);
});

test('giant rooms shrink the scale rather than overflow', () => {
  const m = carModel(Array.from({ length: 8 }, (_, i) => mk('G' + i, 'giant')));
  assert.ok(m.bodyW <= MAX_CAR_WIDTH + 1e-6);
});

test('a wheel (or a rocket) every so often, all of them under the body', () => {
  for (const m of [carModel([]), carModel(real)]) {
    assert.ok(m.wheels.length >= 4);
    for (const x of m.wheels) assert.ok(x > SIDE_LEFT + 20 && x < SIDE_LEFT + m.bodyW - 20);
  }
});

test('a room wears the wall colour picked at the desk', () => {
  assert.equal(carModel([mk('Den', 'normal', { look: { wall: '#123456' } } as Partial<Room>)]).cells.find((c) => c.name === 'Den')!.color, '#123456');
});
