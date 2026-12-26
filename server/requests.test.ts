import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { addRequest, brief, changeRequest, grownUpNews, ideasInNotes, noNames, parseSorted, readRequests, sortRequest } from './requests.ts';

const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'req-')), 'requests.json');
const pet = { by: 'Kid', title: 'A pet cat', where: 'Design Studio', words: 'keep it as a pet', need: 'A cat that follows the player' };

test('a request is kept in the exact words, and asking again adds to it instead of making another', () => {
  const f = tmp();
  assert.deepEqual(readRequests(f), []);
  const a = addRequest(pet, f)!;
  assert.equal(a.again, false);
  assert.equal(addRequest({ ...pet, title: 'a PET cat!', words: 'It follows me everywhere!' }, f)!.again, true);
  const list = readRequests(f);
  assert.equal(list.length, 1);
  assert.deepEqual(list[0].words, ['keep it as a pet', 'It follows me everywhere!']);
  assert.equal(fs.statSync(f).mode & 0o777, 0o600);
  changeRequest(a.request.id, { state: 'done' }, f);
  assert.equal(addRequest(pet, f)!.again, false, 'once it is done, asking again is a new request');
});

test('a full inbox drops finished requests, never open ones; a broken file is not written over', () => {
  const f = tmp();
  for (let i = 0; i < 300; i++) addRequest({ ...pet, title: `thing ${i}`, words: `please number ${i} thing` }, f);
  assert.equal(addRequest({ ...pet, title: 'one more', words: 'one more please yes' }, f), undefined);
  const last = readRequests(f).at(-1)!;
  changeRequest(last.id, { state: 'done' }, f);
  assert.ok(addRequest({ ...pet, title: 'one more', words: 'one more please yes' }, f));
  assert.equal(readRequests(f).length, 300);
  assert.ok(!readRequests(f).some((r) => r.id === last.id));
  fs.writeFileSync(f, '[{');
  assert.throws(() => addRequest(pet, f));
  assert.equal(fs.readFileSync(f, 'utf8'), '[{');
});

test('the helper answer is checked before it is kept', async () => {
  const good = '{"kind":"engine","size":"big","why":"Pets are new.","plan":["A cat walks behind you", 7],"question":""}';
  assert.deepEqual(parseSorted('Sure!\n```json\n' + good + '\n```'), { kind: 'engine', size: 'big', why: 'Pets are new.', plan: ['A cat walks behind you'] });
  assert.equal(parseSorted('{"kind":"rm -rf","why":"x"}'), undefined);
  assert.equal(parseSorted('no json'), undefined);
  const f = tmp();
  const { request } = addRequest(pet, f)!;
  let sent = '';
  assert.equal(await sortRequest(request.id, async (_s, m) => { sent = String(m[0].content); return { text: good }; }, f), true);
  assert.match(sent, /keep it as a pet/);
  assert.doesNotMatch(sent, /Kid"/, 'the name typed in the Studio is not sent');
  assert.equal(readRequests(f)[0].sorted!.kind, 'engine');
  assert.equal(await sortRequest(request.id, async () => ({ text: 'hmm' }), f), false);
  assert.equal(readRequests(f)[0].sorted!.kind, 'engine', 'a bad answer leaves the last good one');
});

test('Doodle hears what the grown-up answered, and never that a yes is built', () => {
  const f = tmp(), now = new Date('2026-12-26T12:00:00Z');
  const ids = ['cat', 'dog', 'owl', 'fox'].map((t) => addRequest({ ...pet, title: t, words: `I want a ${t} please` }, f, now)!.request.id);
  changeRequest(ids[0], { state: 'done', note: 'Look by the river' }, f, now);
  changeRequest(ids[1], { state: 'yes' }, f, now);
  changeRequest(ids[2], { state: 'later' }, f, new Date('2026-11-01'));
  const news = grownUpNews(readRequests(f), now);
  assert.match(news, /really in the game: "cat" \(the grown-up says: "Look by the river"\)/);
  assert.match(news, /NOT built yet: "dog"/);
  assert.doesNotMatch(news, /owl/, 'old answers fade');
  assert.match(news, /Waiting.*"fox"/);
  assert.equal(grownUpNews([], now), '');
});

test('the brief quotes the words, says who decides, and leaves out the name', () => {
  const f = tmp();
  const { request } = addRequest({ ...pet, by: 'Zebedee' }, f)!;
  const b = brief(request);
  assert.match(b, /> keep it as a pet/);
  assert.match(b, /Never merge, push or deploy/);
  assert.doesNotMatch(b, /Zebedee/);
});

test('older Studio notes give up their ideas, but not planned rooms or levels', () => {
  const md = `---\ndescription: Ideas Kid came up with in the Design Studio, in her own words.\n---\n\n# Ideas\n\n> **She said:** hi\n
## Pets: A cat that follows you\n\n> And keep it as a pet\n\nA cat that walks behind the player.\n
## Rooms: Cat Room (big)\n\n> a cat room\n\nThings: cats.\n
## Rooms: Lazy River\n\n> a boat that sails\n\nA boat that moves by itself.\n
## Adventures: jelly rain\n\n> it rains jelly\n`;
  assert.deepEqual(ideasInNotes(md).map((r) => [r.by, r.where, r.title, r.words, r.need]), [
    ['Kid', 'Pets', 'A cat that follows you', 'And keep it as a pet', 'A cat that walks behind the player.'],
    ['Kid', 'Rooms', 'Lazy River', 'a boat that sails', 'A boat that moves by itself.'],
  ]);
});

test('names stay out of the notes that travel, and long titles end at a whole word', () => {
  assert.equal(noNames("Zoe wants Zoe's cat, not a zoetrope", ['Zoe']), "the player wants the player's cat, not a zoetrope");
  assert.equal(noNames('a (big) cat', ['(', '', 'a']), 'a (big) cat', 'one letter is not a name, and odd ones do no harm');
  const f = tmp();
  const { request } = addRequest({ ...pet, by: 'Zoe', title: 'A robot for Zoe that drives itself all around the room picking things up and chatting on its own', need: 'Zoe wants a robot' }, f)!;
  assert.ok(request.title.length <= 81 && request.title.endsWith('…') && !/Zoe/.test(request.title), request.title);
  assert.equal(request.need, 'the player wants a robot');
});
