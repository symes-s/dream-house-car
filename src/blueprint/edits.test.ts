import test from 'node:test';
import assert from 'node:assert/strict';
import type { Room } from '../game-config.ts';
import { layoutFloor } from '../three/floors.ts';
import { applyEdit, applyEdits, describe, houseSig, isFull, parseEdits, type Edit, type House } from './edits.ts';

const room = (id: string, more: Partial<Room> = {}): Room => ({
  id, name: id, size: 'normal', purpose: 'p', things: ['t'], trouble: '', next_to: [], her_words: 'hers', ...more,
});
const house = (...rooms: Room[]): House => ({ rooms, box: [] });
const ids = (h: House, floor = 0) => h.rooms.filter((r) => (r.floor ?? 0) === floor).map((r) => r.id);
const add = (id: string, floor = 0, index = 99): Edit => ({ t: 'add', id, name: id, icon: 'star', size: 'small', height: 1, floor, index });

test('a room moves along its floor and to another floor, and keeps everything else about it', () => {
  const h = house(room('a'), room('b'), room('c'));
  assert.deepEqual(ids(applyEdit(h, { t: 'move', id: 'a', floor: 0, index: 1 })!), ['b', 'a', 'c']);
  const up = applyEdit(h, { t: 'move', id: 'b', floor: 2, index: 0 })!;
  assert.deepEqual([ids(up), ids(up, 2)], [['a', 'c'], ['b']]);
  assert.deepEqual(up.rooms.find((r) => r.id === 'b'), { ...room('b'), floor: 2 });
});

test('a full floor takes no ninth room, but its own rooms still move along it', () => {
  const h = house(...Array.from({ length: 8 }, (_, i) => room(`r${i}`)), room('up', { floor: 1 }));
  assert.ok(isFull(h.rooms, 0));
  assert.equal(applyEdit(h, { t: 'move', id: 'up', floor: 0, index: 0 }), undefined);
  assert.equal(applyEdit(h, add('new')), undefined);
  assert.equal(ids(applyEdit(h, { t: 'move', id: 'r7', floor: 0, index: 0 })!)[0], 'r7');
});

test('the box keeps a room whole, and it comes back out the same', () => {
  const h = house(room('a', { password: 'x', size: 'giant' }), room('b'));
  const boxed = applyEdit(h, { t: 'box', id: 'a' })!;
  assert.deepEqual([ids(boxed), boxed.box.map((r) => r.id)], [['b'], ['a']]);
  const back = applyEdit(boxed, { t: 'move', id: 'a', floor: 0, index: 0 })!;
  assert.deepEqual(back.rooms[0], { ...h.rooms[0], floor: undefined });
  assert.equal(back.box.length, 0);
});

test('the last blueprint room cannot be put away', () => {
  assert.equal(applyEdit(house(room('blueprint-room')), { t: 'box', id: 'blueprint-room' }), undefined);
  assert.ok(applyEdit(house(room('blueprint-room'), room('blueprint-2')), { t: 'box', id: 'blueprint-room' }));
});

test('no list of edits can lose a room', () => {
  const h = house(room('a'), room('b'), room('c', { floor: 1 }));
  const edits: Edit[] = [{ t: 'box', id: 'a' }, { t: 'box', id: 'a' }, { t: 'move', id: 'b', floor: 9, index: 5 }, { t: 'height', id: 'b', height: 3 }, { t: 'box', id: 'zzz' }];
  const { house: after, skipped } = applyEdits(h, edits);
  assert.deepEqual([...after.rooms, ...after.box].map((r) => r.id).sort(), ['a', 'b', 'c']);
  assert.equal(skipped, 3, 'boxed twice, no room above floor 9, not a room');
});

test('my edits go on top of a friend\'s house, and both of us keep what we did', () => {
  const base = house(room('a'), room('b'));
  const friend = applyEdits(base, [{ t: 'size', id: 'a', size: 'giant' }, add('pool')]).house;
  const { house: both } = applyEdits(friend, [{ t: 'move', id: 'b', floor: 1, index: 0 }, add('pool'), { t: 'size', id: 'pool', size: 'big' }]);
  assert.equal(both.rooms.find((r) => r.id === 'a')!.size, 'giant');
  assert.deepEqual(ids(both, 1), ['b']);
  assert.equal(both.rooms.find((r) => r.id === 'pool')!.size, 'small', 'the friend\'s pool is untouched');
  assert.equal(both.rooms.find((r) => r.id === 'pool-2')!.size, 'big', 'mine is a second pool, and my later edits follow it');
});

test('only real edits get in from the wire', () => {
  assert.equal(parseEdits('x'), undefined);
  assert.equal(parseEdits([{ t: 'delete', id: 'a' }]), undefined);
  assert.equal(parseEdits([{ t: 'move', id: 'a', floor: 12, index: 0 }]), undefined);
  assert.equal(parseEdits([{ ...add('x'), name: 'Lift' }]), undefined);
  assert.equal(parseEdits(Array(201).fill({ t: 'box', id: 'a' })), undefined);
  assert.deepEqual(parseEdits([{ ...add('x'), name: '  <b>My   room ', things: ['sneaky'] }]), [{ ...add('x'), name: 'bMy room' }]);
});

test('changes are said in words, and finishing a build is not a change', () => {
  const h = house(room('Arcade'), room('Pool'), room('Bed'));
  const say = (...e: Edit[]) => describe(h, applyEdits(h, e).house);
  assert.equal(say({ t: 'move', id: 'Arcade', floor: 2, index: 0 }, { t: 'size', id: 'Pool', size: 'giant' }), 'made Pool wider, moved Arcade to floor 2');
  assert.equal(say({ t: 'box', id: 'Bed' }), 'put Bed in the room box');
  assert.equal(say({ t: 'move', id: 'Arcade', floor: 0, index: 2 }), 'moved the rooms around');
  assert.equal(say({ t: 'move', id: 'Arcade', floor: 0, index: 2 }, { t: 'height', id: 'Pool', height: 2 }), 'made Pool taller, moved the rooms around');
  assert.equal(say(), '');
  assert.equal(houseSig(h), houseSig({ ...h, rooms: h.rooms.map((r) => ({ ...r, build: { status: 'ready', seconds: 1, ready: '' } })) }));
});

test('a built room never gets narrower than its furniture, at the desk or from an old plan', () => {
  const h = house(room('arcade', { size: 'giant' }), room('chocolate-palace', { size: 'giant' }), room('my-den', { size: 'big' }));
  const size = (id: string, s: 'small' | 'big'): Edit => ({ t: 'size', id, size: s });
  assert.equal(applyEdit(h, size('arcade', 'small')), undefined);
  assert.ok(applyEdit(h, size('arcade', 'big')));
  assert.equal(applyEdit(h, size('chocolate-palace', 'big')), undefined);
  assert.ok(applyEdit(h, size('my-den', 'small'))); // only written down: any size
  assert.equal(layoutFloor([room('arcade', { size: 'teeny tiny' })], 0).find((c) => c.room.id === 'arcade')!.w, 11);
});
