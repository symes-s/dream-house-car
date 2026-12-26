import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildBlueprint, planRoom, readPlan, setOnDesignChange, systemPrompt } from './studio.ts';
import { houseSig, type Edit } from '../src/blueprint/edits.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blueprint-'));
const had = process.env.DATA_DIR;
process.env.DATA_DIR = dir;
let told = 0;
setOnDesignChange(() => { told++; });
after(() => {
  if (had === undefined) delete process.env.DATA_DIR; else process.env.DATA_DIR = had;
  fs.rmSync(dir, { recursive: true, force: true });
  setTimeout(() => process.exit(), 50); // a room's build clock may still be ticking
});

const ready = { status: 'ready', seconds: 1, ready: '2026-01-01T00:00:00.000Z' };
const room = (id: string, more = {}) => ({ id, name: id, size: 'normal', purpose: 'p', things: ['a thing'], trouble: '', next_to: [], her_words: 'hers', updated: '', build: ready, ...more });
beforeEach(() => {
  told = 0;
  fs.writeFileSync(path.join(dir, 'plan.json'), JSON.stringify({ rooms: [room('arcade', { password: 'pw' }), room('pool')] }));
});
const sig = () => { const p = readPlan(); return houseSig({ rooms: p.rooms, box: p.box ?? [] } as never); };
const build = (edits: Edit[], base = sig()) => buildBlueprint({ base, by: 'Kid', edits });

test('Build it! saves the change, says who did it, and tells everybody', () => {
  const r = build([{ t: 'move', id: 'pool', floor: 1, index: 0 }]);
  assert.equal(r.status, 200);
  const p = readPlan();
  assert.equal(p.rooms.find((x) => x.id === 'pool')!.floor, 1);
  assert.equal(p.rooms.find((x) => x.id === 'arcade')!.password, 'pw');
  assert.deepEqual([p.changes![0].by, p.changes![0].what, told], ['Kid', 'moved pool to floor 1', 1]);
});

test('a friend saved first: nothing is written, and their house comes back', () => {
  const old = sig();
  build([{ t: 'size', id: 'pool', size: 'giant' }]);
  const r = build([{ t: 'box', id: 'arcade' }], old);
  assert.equal(r.status, 409);
  assert.equal(readPlan().rooms.length, 2);
  assert.equal(readPlan().rooms[1].size, 'giant');
});

test('nonsense is refused', () => {
  assert.equal(buildBlueprint({ base: sig(), edits: [{ t: 'delete', id: 'arcade' }] }).status, 400);
  assert.equal(buildBlueprint({}).status, 400);
  assert.equal(told, 0);
});

test('a new room gets a build clock, and nothing sent along with it is believed', () => {
  buildBlueprint({ base: sig(), by: '<x>', edits: [{ t: 'add', id: 'lab', name: 'Lab', icon: 'star', size: 'small', height: 1, floor: 0, index: 0, password: 'no' }] });
  const lab = readPlan().rooms[0];
  assert.deepEqual([lab.id, lab.icon, lab.build!.status, lab.password], ['lab', 'star', 'building', undefined]);
});

test('the box survives Doodle planning another room, and planning a boxed room takes it out whole', () => {
  build([{ t: 'box', id: 'arcade' }]);
  planRoom({ name: 'Garden', size: 'small' });
  assert.deepEqual(readPlan().box!.map((r) => r.id), ['arcade']);
  assert.match(systemPrompt('Kid', { hintNow: false }), /room box[^\n]*arcade/);
  planRoom({ name: 'Arcade', size: 'big' });
  const p = readPlan();
  assert.equal(p.box!.length, 0);
  const back = p.rooms.filter((r) => r.id === 'arcade');
  assert.equal(back.length, 1);
  assert.deepEqual([back[0].password, back[0].things, p.changes!.length], ['pw', ['a thing'], 1]);
});
