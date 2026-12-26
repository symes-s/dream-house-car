import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Room } from '../game-config.ts';
import { applyEdit, type House } from './edits.ts';
import { boxToRoom, dropAt, layoutPaper, roomAt } from './paper.ts';

const room = (id: string, more: Partial<Room> = {}): Room => ({ id, name: id, size: 'big', purpose: '', things: [], trouble: '', next_to: [], her_words: '', ...more });
const area = { x: 20, y: 110, w: 1140, h: 600 };
const h: House = { rooms: [room('a'), room('b'), room('c'), room('up', { floor: 1, height: 2 })], box: [room('old')] };

test('every room is on the paper, and there is always an empty floor on top', () => {
  const p = layoutPaper(h, area);
  assert.deepEqual(p.rows.map((r) => r.floor), [0, 1, 2, 3]);
  assert.deepEqual(p.rooms.map((r) => r.room.id).sort(), ['a', 'b', 'c', 'up']);
  const up = p.rooms.find((r) => r.room.id === 'up')!;
  assert.equal(Math.round(up.h / p.rows[0].h), 2, 'a tall room is one box across two floors');
  for (const r of [...p.rooms, p.lift]) assert.ok(r.x >= area.x && r.x + r.w <= area.x + area.w + 1 && r.y >= area.y - 1);
  assert.equal(p.boxed.length, 1);
});

test('the real house fits on an iPad', () => {
  const rooms = JSON.parse(fs.readFileSync(new URL('../../content/plan.json', import.meta.url), 'utf8')).rooms;
  const p = layoutPaper({ rooms, box: [] }, area);
  assert.equal(p.rooms.length, rooms.length);
  assert.equal(p.hidden, 0);
  for (const r of p.rows) assert.ok(r.h >= 80);
  for (const r of p.rooms) assert.ok(r.w >= 80, `${r.room.id} is ${r.w}px wide`);
});

test('dropping a room back where it was changes nothing; dropping past a neighbour swaps them', () => {
  const p = layoutPaper(h, area);
  const order = (house: House) => house.rooms.filter((r) => !r.floor).map((r) => r.id).join('');
  const drop = (id: string, x: number, y: number) => {
    const d = dropAt(p, h, id, x, y);
    assert.ok(d && d !== 'box');
    return applyEdit(h, { t: 'move', id, floor: d.floor, index: d.index })!;
  };
  for (const r of p.rooms.filter((q) => q.floor === 0)) assert.equal(order(drop(r.room.id, r.x + r.w / 2, r.y + 10)), 'abc');
  const c = p.rooms.find((r) => r.room.id === 'c')!;
  assert.equal(order(drop('a', c.x + c.w - 4, c.y + 10)), 'bca');
  assert.equal(drop('a', 300, p.rows[3].y + 5).rooms.find((r) => r.id === 'a')!.floor, 3);
  assert.equal(dropAt(p, h, 'a', 300, p.box.y + 20), 'box');
});

test('a box drawn on the empty floor becomes a room of about that size', () => {
  const p = layoutPaper(h, area);
  const row = p.rows[3];
  const at = { x: row.x + 300, y: row.y + 8 };
  const r = boxToRoom(p, h, at, { x: at.x + 6 * p.scale, y: row.y + row.h - 8 })!;
  assert.deepEqual([r.size, r.height, r.floor, r.index], ['small', 1, 3, 0]);
  assert.equal(boxToRoom(p, h, at, { x: at.x + 5, y: at.y + 5 }), undefined, 'a tap is not a box');
});

test('a thin room is easy to touch', () => {
  const thin: House = { rooms: [room('t', { size: 'teeny tiny' })], box: [] };
  const p = layoutPaper(thin, area);
  const r = p.rooms[0];
  assert.equal(roomAt(p, r.x + r.w + 10, r.y + 10, 20)?.id, 't');
  assert.equal(roomAt(p, r.x + r.w + 300, r.y + 10, 20), undefined);
});

test('a tower taller than the screen scrolls', () => {
  const tower: House = { rooms: Array.from({ length: 9 }, (_, i) => room(`f${i}`, { floor: i })), box: [] };
  const p = layoutPaper(tower, area);
  assert.ok(p.hidden > 0);
  assert.equal(p.rows[0].floor, 0);
  const top = layoutPaper(tower, area, p.hidden);
  assert.equal(top.rows.at(-1)!.floor, 9);
});
