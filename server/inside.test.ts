import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildInside, planRoom, readPlan, setOnDesignChange } from './studio.ts';
import { insidePrompt, insideTools } from './inside.ts';
import { insideOf } from '../src/inside/rules.ts';
import type { Room } from '../src/game-config.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inside-'));
const had = process.env.DATA_DIR;
process.env.DATA_DIR = dir;
let told = 0;
setOnDesignChange(() => { told++; });
after(() => {
  if (had === undefined) delete process.env.DATA_DIR; else process.env.DATA_DIR = had;
  fs.rmSync(dir, { recursive: true, force: true });
  setTimeout(() => process.exit(), 50);
});
const den = { id: 'den', name: 'Den', size: 'normal', purpose: '', things: ['a bed'], trouble: '', next_to: [], her_words: '', build: { status: 'ready', seconds: 1, ready: '2026-01-01T00:00:00.000Z' } } as unknown as Room;
beforeEach(() => { told = 0; fs.writeFileSync(path.join(dir, 'plan.json'), JSON.stringify({ rooms: [den] })); });
const now = () => readPlan().rooms.find((r) => r.id === 'den')! as unknown as Room;

test('Build it! saves the inside, keeps what was set out, and says who did it', () => {
  const r = buildInside({ id: 'den', by: 'Kid', edits: [{ t: 'put', piece: { id: 'lamp', kind: 'lamp', x: 2, z: 2 } }, { t: 'look', look: { night: true } }] });
  assert.equal(r.status, 200);
  assert.deepEqual(now().inside!.map((p) => p.kind), ['bed', 'toybox', 'lamp']);
  assert.deepEqual([now().look, readPlan().changes![0].by, readPlan().changes![0].what, told], [{ night: true }, 'Kid', 'put a lamp in Den, gave Den new colours', 1]);
  assert.equal(buildInside({ id: 'nope', edits: [] }).status, 404);
  assert.equal(buildInside({ id: 'den', edits: [{ t: 'x' }] }).status, 400);
});

test('planning the room again in the chat keeps the inside, and a new thing finds a free spot', () => {
  buildInside({ id: 'den', by: 'Kid', edits: [{ t: 'put', piece: { id: 'lamp', kind: 'lamp', x: 2, z: 2, color: '#112233' } }] });
  planRoom({ name: 'Den', size: 'normal', things: ['a bed', 'a drum'] });
  assert.deepEqual(now().inside!.map((p) => p.kind), ['bed', 'toybox', 'lamp', 'drum']);
  assert.equal(now().inside![2].color, '#112233');
});

test('Doodle\'s tools make edits she can keep, and say what does not fit', () => {
  const ideas: string[] = [];
  const { run, out } = insideTools(den, [], (i) => ideas.push(i.idea));
  const base = { name: '', turn: 0, scale: 1, color: '', does: '', says: '' };
  assert.match(run({ name: 'place_piece', input: { ...base, kind: 'sofa', x: 3, z: 0 } }), /block.*It would fit at x/);
  assert.match(run({ name: 'place_piece', input: { ...base, kind: 'cat', name: 'Momo', x: 2, z: 2 } }), /id is "momo"/);
  assert.match(run({ name: 'place_piece', input: { ...base, kind: 'dog', x: 2, z: 2.25 } }), /stands inside "momo"/);
  run({ name: 'take_out', input: { id: 'dog' } });
  assert.match(run({ name: 'make_piece', input: { ...base, name: 'burping volcano', x: -1, z: 2.5, does: 'say', says: 'BURP!', parts: [{ s: 'cone', x: 0, y: 0, z: 0, w: 1, h: 1, d: 1, c: '#885544', rx: 0, ry: 0, rz: 0, glow: false, lid: false }] } }), /Done/);
  assert.match(run({ name: 'change_piece', input: { ...base, id: 'momo', x: 2, z: 2.5, scale: 1.4 } }), /Done/);
  assert.match(run({ name: 'make_piece', input: { ...base, name: 'bad', x: 0, z: 0, parts: [{ s: 'blob' }] } }), /Not done/);
  assert.match(run({ name: 'set_look', input: { wall: '#334466', floor: '', pattern: 'stars', tiles: '', time: 'night' } }), /Done/);
  run({ name: 'save_idea', input: { idea: 'a cat that follows you', her_words: 'follow me' } });
  assert.deepEqual([out.edits.map((e) => e.t), ideas.length], [['put', 'put', 'away', 'put', 'set', 'look'], 1]);
  assert.equal(readPlan().rooms[0].inside, undefined); // nothing is saved until she keeps it and builds
  // what Doodle made is exactly what the server takes when she presses Build it!
  buildInside({ id: 'den', by: 'Kid', edits: JSON.parse(JSON.stringify(out.edits)) });
  assert.deepEqual([now().inside!.find((p) => p.id === 'momo')!.scale, now().inside!.find((p) => p.kind === 'made')!.says], [1.5, 'BURP!']);
});

test('Doodle knows the room', () => {
  const p = insidePrompt(den, insideOf(den));
  assert.match(p, /id "a-bed": bed \(bed\) at x/);
  assert.match(insidePrompt({ ...den, id: 'arcade', name: 'Arcade', size: 'big' }, { pieces: [], away: [], look: {} }), /cannot move/);
});

test('an idea saved on the room sheet is passed on with her words', () => {
  const got: { idea: string; her_words: string; stuck?: boolean }[] = [];
  insideTools(den, [], (i) => got.push(i)).run({ name: 'save_idea', input: { idea: 'a cat that follows you', her_words: 'follow me' } });
  assert.deepEqual(got, [{ idea: 'a cat that follows you', her_words: 'follow me' }]);
});
