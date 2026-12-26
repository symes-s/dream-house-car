import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createParents, type Parent } from './parents.ts';
import { createPasses } from './passes.ts';
import { HOME, houseDir, houseIds, inHouse, makeHouse, removeHouse } from './house.ts';
import { addRequest, readRequests } from './requests.ts';

const PW = 'a good long one';
function setup(t: TestContext) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parents-')), old = process.env.DATA_DIR;
  process.env.DATA_DIR = dir;
  t.after(() => { if (old === undefined) delete process.env.DATA_DIR; else process.env.DATA_DIR = old; fs.rmSync(dir, { recursive: true, force: true }); });
  const time = { now: Date.parse('2026-12-26T12:00:00Z') };
  const passes = createPasses({ file: path.join(dir, 'passes.json'), secret: 's' });
  const open = () => createParents({ file: path.join(dir, 'parents.json'), secret: 's', passes, now: () => time.now });
  const p = open();
  const family = async (name: string) => (await p.signUp(p.invite('family'), { email: `${name}@x.org`, name, house: `${name} House`, password: PW, agreed: true })) as Parent;
  return { dir, time, passes, p, open, family };
}

test('a house keeps its own files, through awaits and timers', async (t) => {
  const { dir } = setup(t);
  makeHouse('aaaaaaaaaaaa');
  makeHouse('bbbbbbbbbbbb');
  const add = (id: string, title: string) => inHouse(id, async () => {
    await new Promise((ok) => setTimeout(ok, 5));
    addRequest({ by: '', title, where: 'x', words: `${title} please now`, need: '' });
  });
  await Promise.all([add('aaaaaaaaaaaa', 'cat'), add('bbbbbbbbbbbb', 'dog'), add(HOME, 'owl')]);
  assert.deepEqual([HOME, 'aaaaaaaaaaaa', 'bbbbbbbbbbbb'].map((h) => inHouse(h, () => readRequests().map((r) => r.title))), [['owl'], ['cat'], ['dog']]);
  assert.equal(houseDir(), dir);
  assert.deepEqual(houseIds(), [HOME, 'aaaaaaaaaaaa', 'bbbbbbbbbbbb']);
  for (const bad of ['../x', '', 'AAAAAAAAAAAA', 'aaaaaaaaaaaa/..']) assert.throws(() => inHouse(bad, () => 0));
  assert.throws(() => removeHouse(HOME));
  removeHouse('aaaaaaaaaaaa');
  assert.ok(fs.existsSync(path.join(dir, 'houses/bbbbbbbbbbbb/plan.json')) && !fs.existsSync(path.join(dir, 'houses/aaaaaaaaaaaa')));
});

test('nobody signs up without a link, and a link works once, for a while', async (t) => {
  const { p, time, dir } = setup(t);
  const form = { email: 'Ann@X.org ', name: 'Ann', house: 'Fox House', password: PW, agreed: true };
  assert.match(String(await p.signUp('guess', form)), /link/);
  const token = p.invite('family')!;
  assert.ok(!fs.readFileSync(path.join(dir, 'parents.json'), 'utf8').includes(token), 'only a fingerprint is kept');
  for (const [bad, why] of [[{ email: 'ann' }, /email/], [{ password: 'short' }, /10 characters/], [{ agreed: false }, /Tick/], [{ house: '' }, /name/]] as const) assert.match(String(await p.signUp(token, { ...form, ...bad })), why);
  const [a, b] = await Promise.all([p.signUp(token, form), p.signUp(token, { ...form, email: 'b@x.org' })]);
  assert.equal([a, b].filter((x) => typeof x === 'object').length, 1, 'pressing twice makes one account');
  assert.equal(p.houses().length, 2);
  assert.ok(!fs.readFileSync(path.join(dir, 'parents.json'), 'utf8').includes(PW));
  const late = p.invite('family');
  time.now += 15 * 86400_000;
  assert.equal(p.peek(late, 'family'), undefined);
  assert.equal(p.peek(p.invite('visit', { house: HOME }), 'family', 'grownup'), undefined, 'one kind of link is no use as another');
});

test('signing in, and a new password signs every other device out', async (t) => {
  const { p, time, family, open } = setup(t);
  const ann = await family('ann');
  assert.equal(await p.signIn('ann@x.org', 'wrong password'), undefined);
  assert.equal(await p.signIn('nobody@x.org', PW), undefined);
  assert.equal((await p.signIn(' ANN@x.org', PW))!.id, ann.id);
  const cookie = p.cookieFor(ann);
  assert.equal(p.fromCookie(cookie)!.id, ann.id);
  assert.equal(open().fromCookie(cookie)!.id, ann.id, 'and after a restart');
  assert.equal(p.fromCookie(cookie.replace(/.$/, (c) => (c === '0' ? '1' : '0'))), undefined);
  assert.equal(await p.setPassword(ann.id, 'another good one'), true);
  assert.equal(p.fromCookie(cookie), undefined);
  const again = p.cookieFor(p.parent(ann.id)!);
  time.now += 61 * 86400_000;
  assert.equal(p.fromCookie(again), undefined, 'and it does not last for ever');
});

test('a family sees and changes only its own children', async (t) => {
  const { p, passes, family } = setup(t);
  const first = passes.create('Old card')!;
  const ann = await family('ann'), bob = await family('bob');
  const mia = p.addChild(ann, 'Mia')!;
  assert.deepEqual([p.children(ann.house).map((c) => c.name), p.children(bob.house).length, p.children(HOME).map((c) => c.name)], [['Mia'], 0, ['Old card']]);
  assert.equal(p.childOf(bob, mia.id), undefined);
  p.removeChild(bob, mia.id);
  p.removeChild(ann, first.id);
  assert.equal(passes.list().length, 2);
  assert.deepEqual([p.housesFor(mia)[0].id, p.housesFor(first)[0].id], [ann.house, HOME]);
  for (let i = 0; i < 9; i++) p.addChild(ann, `Kid ${i}`);
  assert.equal(p.children(ann.house).length, 8);
});

test('visiting needs an invitation, then a yes, and either side can end it', async (t) => {
  const { p, passes, family } = setup(t);
  const ann = await family('ann'), bob = await family('bob'), eve = await family('eve');
  const mia = p.addChild(bob, 'Mia')!, leo = p.addChild(bob, 'Leo')!, kit = p.addChild(eve, 'Kit')!;
  const link = p.invite('visit', { house: ann.house })!;
  assert.match(p.askToVisit(ann, link, [])!, /your own/);
  assert.match(p.askToVisit(bob, link, [kit.id])!, /at least one/, 'not with somebody else\'s child');
  assert.equal(p.askToVisit(bob, link, [mia.id, kit.id]), undefined);
  assert.match(p.askToVisit(eve, link, [kit.id])!, /used/);
  const v = p.visits()[0];
  assert.deepEqual(v.passes, [mia.id]);
  assert.equal(p.housesFor(mia).length, 1, 'asking is not getting in');
  p.letIn(bob, v.id); p.letIn(eve, v.id);
  assert.equal(p.housesFor(mia).length, 1, 'only the house that was asked can say yes');
  p.letIn(ann, v.id);
  assert.deepEqual([p.housesFor(mia).map((h) => h.id), p.housesFor(leo).length], [[bob.house, ann.house], 1]);
  p.endVisit(eve, v.id);
  assert.equal(p.housesFor(mia).length, 2);
  p.pauseHouse(ann.house, true);
  assert.equal(p.housesFor(mia).length, 1);
  assert.equal(await p.signIn('ann@x.org', PW), undefined);
  p.pauseHouse(ann.house, false);
  p.endVisit(bob, v.id);
  assert.equal(p.housesFor(passes.get(mia.id)!).length, 1);
});

test('leaving takes the whole house, unless another grown-up stays; the first house always stays', async (t) => {
  const { p, passes, family, dir } = setup(t);
  const ann = await family('ann');
  p.addChild(ann, 'Mia');
  const two = (await p.signUp(p.invite('grownup', { house: ann.house }), { email: 'al@x.org', name: 'Al', password: PW, agreed: true })) as Parent;
  assert.equal(two.house, ann.house);
  p.removeParent(ann.id);
  assert.equal(p.children(ann.house).length, 1);
  p.removeParent(two.id);
  assert.deepEqual([passes.list().length, p.houses().map((h) => h.id), fs.existsSync(path.join(dir, 'houses', ann.house))], [0, [HOME], false]);
  passes.create('Old card');
  const me = (await p.signUp(p.invite('grownup', { house: HOME }), { email: 'me@x.org', name: 'Me', password: PW, agreed: true })) as Parent;
  p.removeParent(me.id);
  assert.deepEqual([passes.list().length, p.houses().length], [1, 1]);
});
