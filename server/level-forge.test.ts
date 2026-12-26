import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  acceptedLevels, buildPrompt, checkGuards, cleanText, difficultyFor, extractJson, fakeAsk, forgeLevel, forgePaths, parseModelOutput,
  nextSlot, parseStore, pendingTeaser, readStore, recentFalls, recentIdeas, runForge, schemaDocs, slotOf, TOO_MANY_FALLS, type Ask, type ForgeContent,
} from './level-forge.ts';
import { levels } from '../content/levels.ts';
import { validateLevel } from '../src/levels/validate.ts';

const content: ForgeContent = { world: 'A tiny test world.', rules: ['Be kind.'], themes: [{ at: 0, name: 'calm' }, { at: 1, name: 'wild' }] };
const NOW = new Date('2026-12-22T03:05:00Z');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'forge-'));
const dirPaths = (d: string) => forgePaths({ DATA_DIR: d }, d);
const fakeLevelText = async () => (await fakeAsk()('', [], 1000)).text;

test('guards: end date, maximum, and the 40-hour gap', () => {
  const base = { now: NOW, until: '2027-01-21', max: 16, count: 3, lastRun: null, minHours: 40 };
  assert.deepEqual(checkGuards(base), { go: true });
  assert.deepEqual(checkGuards({ ...base, now: new Date('2027-01-21T23:00:00Z') }), { go: true }, 'the last day still runs');
  assert.match((checkGuards({ ...base, now: new Date('2027-01-22T03:00:00Z') }) as any).reason, /FORGE_UNTIL/);
  assert.match((checkGuards({ ...base, count: 16 }) as any).reason, /FORGE_MAX/);
  assert.match((checkGuards({ ...base, max: 99, count: 20 }) as any).reason, /FORGE_MAX 20/, 'never more than the slots the game has');
  assert.match((checkGuards({ ...base, lastRun: '2026-12-21T03:00:00Z' }) as any).reason, /needs 40h/);
  assert.deepEqual(checkGuards({ ...base, lastRun: '2026-12-20T03:00:00Z' }), { go: true }, '48 hours is fine');
  assert.deepEqual(checkGuards({ ...base, lastRun: 'garbage' }), { go: true });
});

test('difficulty rises gently, never brutally, and eases after many falls', () => {
  const scores = [0, 5, 10, 15].map((n) => difficultyFor(n, 16).score);
  assert.deepEqual([...scores].sort((a, b) => a - b), scores);
  assert.ok(scores[0] <= 2.5 && scores.at(-1)! <= 6.1);
  const eased = difficultyFor(8, 16, TOO_MANY_FALLS + 5);
  assert.ok(eased.eased && eased.score < difficultyFor(8, 16, 2).score);
  assert.match(eased.guidance, /fell a lot/);
  assert.equal(recentFalls(undefined, ['g1']), undefined, 'no stats: skip');
  assert.equal(recentFalls({ levels: { g1: { plays: 2, falls: 50 } } }, ['g1']), undefined, 'too few plays to say');
  assert.equal(recentFalls({ levels: { g1: { plays: 4, falls: 40 } } }, ['g1']), 10);
});

test('the prompt holds the schema, examples, her ideas, the levels so far and the difficulty', () => {
  const p = buildPrompt({
    content, examples: [levels[levels.length - 1]], ideas: ['I want a lava slide'], levelIdeas: ['a level with giant mushrooms'],
    previous: [{ name: 'First Trail', theme: 0.3, teaser: 'a hum in the ferns' }], difficulty: difficultyFor(1, 16),
  });
  assert.match(p.system, /A tiny test world/);
  assert.match(p.system, /LEVEL SCHEMA/);
  assert.match(p.system, /groundGaps/);
  assert.match(p.system, /HOW FAR THE PLAYER CAN REACH/);
  assert.match(p.system, /Be kind\./);
  assert.match(p.user, /level number 2/);
  assert.match(p.user, /0: calm; 1: wild/);
  assert.match(p.user, /I want a lava slide/);
  assert.match(p.user, /giant mushrooms/);
  assert.match(p.user, /"First Trail" \(theme 0\.3\)/);
  assert.ok(p.user.includes(JSON.stringify(levels[levels.length - 1])), 'the example is included as data');
  assert.match(p.user, /difficulty \d/);
  assert.ok(p.system.length + p.user.length < 14000, 'short enough to be cheap');
  // nothing about her game in the engine's own text
  assert.doesNotMatch(schemaDocs(), /\bKid\b|Dream House/i);
  // a first level has nothing before it
  assert.match(buildPrompt({ content, examples: [], ideas: [], levelIdeas: [], previous: [], difficulty: difficultyFor(0, 16) }).user, /none yet/);
});

test('the schema docs quote the real jump reach', () => {
  assert.match(schemaDocs(), /up to about 199px UP/);
});

test('parsing: fences, chatter, broken JSON, missing parts', async () => {
  const text = await fakeLevelText();
  assert.equal(extractJson('x {"a": {"b": "}"}} y'), '{"a": {"b": "}"}}');
  const ok = parseModelOutput('Here you go:\n```json\n' + text + '\n```');
  assert.ok(ok.ok && ok.level.width === 4400 && ok.teaser.length > 0);
  assert.equal(parseModelOutput('no json here').ok, false);
  assert.match((parseModelOutput('{"name": "x", "level": {') as any).error, /No JSON|did not parse/);
  assert.match((parseModelOutput('{"name":"x","level":{"name":"x"}}') as any).error, /teaser/);
  const dirty = parseModelOutput('{"name":"<b>Hi</b>\\nthere","teaser":"a {tease}","level":{"name":"n","signs":[{"x":1,"y":2,"text":"hi <script>"}]}}');
  assert.ok(dirty.ok);
  if (dirty.ok) {
    assert.doesNotMatch(dirty.name + dirty.teaser + dirty.level.signs![0].text, /[<>{}\n]/);
  }
  assert.equal(cleanText('a\u0000b   c', 10), 'a b c');
});

test('the canned fake level is valid', async () => {
  const p = parseModelOutput(await fakeLevelText());
  assert.ok(p.ok);
  if (p.ok) assert.deepEqual(validateLevel(p.level, { generated: true }), { ok: true, errors: [] });
});

test('forgeLevel: accepts a valid level at once', async () => {
  let calls = 0;
  const ask: Ask = async () => { calls++; return { text: await fakeLevelText(), tokens: 900 }; };
  const r = await forgeLevel(ask, { system: 's', user: 'u' });
  assert.ok(r.ok);
  assert.equal(calls, 1);
  assert.equal(r.tokens, 900);
});

test('forgeLevel: feeds the validator errors back and succeeds on the second try', async () => {
  const seen: string[] = [];
  const good = await fakeLevelText();
  const bad = JSON.stringify({ name: 'Bad', teaser: 'oops', level: { name: 'Bad', width: 4400, groundGaps: [6, 7, 8, 9], flags: [1000], exit: { x: 4200 } } });
  let n = 0;
  const ask: Ask = async (_s, messages) => { seen.push(messages.map((m) => m.content).join('\n---\n')); return { text: ++n === 1 ? bad : good, tokens: 500 }; };
  const r = await forgeLevel(ask, { system: 's', user: 'u' });
  assert.ok(r.ok && r.attempts === 2);
  assert.match(seen[1], /rejected/);
  assert.match(seen[1], /too wide/);
  assert.match(seen[1], /checkpoint/);
});

test('forgeLevel: gives up after 3 attempts and reports the problems', async () => {
  let calls = 0;
  const r = await forgeLevel(async () => { calls++; return { text: 'sorry, no', tokens: 100 }; }, { system: 's', user: 'u' });
  assert.equal(calls, 3);
  assert.ok(!r.ok);
  if (!r.ok) assert.match(r.errors.join(' '), /No JSON/);
});

test('forgeLevel: stops at the token cap, and survives a model error', async () => {
  let calls = 0;
  const costly: Ask = async () => { calls++; return { text: 'nope', tokens: 40_000 }; };
  const r = await forgeLevel(costly, { system: 's', user: 'u' }, { tokenCap: 50_000 });
  assert.equal(calls, 2, 'the third attempt would pass the cap');
  assert.ok(!r.ok && /token cap/.test(r.errors.join()));
  const limits: number[] = [];
  await forgeLevel(async (_s, _m, max) => { limits.push(max); return { text: 'x', tokens: 3000 }; }, { system: 's', user: 'u' }, { tokenCap: 7000, answerTokens: 4000 });
  assert.deepEqual(limits, [4000, 4000, 1000], 'each answer is also capped by what is left');
  const boom = await forgeLevel(async () => { throw new Error('503'); }, { system: 's', user: 'u' });
  assert.ok(!boom.ok && /model error: 503/.test(boom.errors[0]));
});

test('runForge: writes one level to the generated file and nothing else, then waits 40h', async () => {
  const dir = tmp();
  const paths = dirPaths(dir);
  let calls = 0;
  const ask = fakeAsk();
  const counting: Ask = (...a) => { calls++; return ask(...a); };
  const run = (now: Date, env: Record<string, string> = {}) => runForge({ now, env, content, examples: [levels[levels.length - 1]], ask: counting, paths });

  const first = await run(NOW);
  assert.ok(first.ran && first.added);
  assert.match(first.line, /added g1/);
  assert.deepEqual(fs.readdirSync(dir), ['levels-generated.json'], 'only the one file is written');
  const store = readStore(paths.generated);
  assert.equal(store.levels.length, 1);
  assert.ok(store.levels[0].createdAt && store.levels[0].name && store.levels[0].teaser && store.levels[0].level.width === 4400);
  assert.equal(store.lastRun, NOW.toISOString());

  const tooSoon = await run(new Date(NOW.getTime() + 24 * 3600_000));
  assert.ok(!tooSoon.ran);
  assert.match(tooSoon.line, /needs 40h/);
  assert.equal(calls, 1, 'no model call when the guard says no');

  const second = await run(new Date(NOW.getTime() + 48 * 3600_000));
  assert.match(second.line, /added g2/);
  assert.deepEqual(readStore(paths.generated).levels.map((l) => l.id), ['g1', 'g2']);

  const late = await run(new Date('2027-02-01T03:00:00Z'));
  assert.ok(!late.ran && /FORGE_UNTIL/.test(late.line));
  const capped = await run(new Date('2027-01-10T03:00:00Z'), { FORGE_MAX: '2' });
  assert.ok(!capped.ran && /FORGE_MAX/.test(capped.line));
  assert.equal(calls, 2);
});

test('runForge: a failed night is recorded so the timer does not hammer the model', async () => {
  const dir = tmp();
  const paths = dirPaths(dir);
  const r = await runForge({ now: NOW, env: {}, content, examples: [], ask: async () => ({ text: 'nope', tokens: 10 }), paths });
  assert.ok(r.ran && !r.added);
  assert.match(r.line, /no level this run/);
  const store = readStore(paths.generated);
  assert.equal(store.levels.length, 0);
  assert.equal(store.lastRun, NOW.toISOString());
});

test('runForge reads her ideas and the saved level ideas into the prompt', async () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, 'ideas'));
  fs.writeFileSync(path.join(dir, 'ideas', '2026-12-20-1.md'), '---\ntype: Studio Session\n---\n> **She said:** the lava should be pink\nDoodle: ok\n> **They said:** a hidden mushroom door\n');
  fs.writeFileSync(path.join(dir, 'level-ideas.json'), JSON.stringify([{ at: 'x', her_words: 'a level where it rains jelly' }]));
  let prompt = '';
  await runForge({ now: NOW, env: {}, content, examples: [], paths: dirPaths(dir), ask: async (_s, m) => { prompt = m[0].content; return { text: 'x', tokens: 1 }; } });
  assert.match(prompt, /the lava should be pink/);
  assert.match(prompt, /a hidden mushroom door/);
  assert.match(prompt, /rains jelly/);
  assert.deepEqual(recentIdeas(path.join(dir, 'nope')), []);
});

test('stored levels: ids give stable slots, bad ones are skipped, the file survives junk', async () => {
  const good = JSON.parse(await fakeLevelText()).level;
  const store = parseStore(JSON.stringify({ version: 1, lastRun: null, levels: [
    { id: 'g1', createdAt: 'a', name: 'One', teaser: 'one', level: good },
    { id: 'g2', createdAt: 'b', name: 'Broken', teaser: 'bad', level: { ...good, groundGaps: [6, 7, 8, 9, 10] } },
    { id: 'g3', createdAt: 'c', name: 'Three <b>', teaser: 'three', level: good },
    { id: 'nope', createdAt: 'd', name: 'Bad id', teaser: '', level: good },
    { id: 'g3', createdAt: 'e', name: 'Dupe', teaser: '', level: good },
    { id: 'g99', createdAt: 'f', name: 'Past the last slot', teaser: '', level: good },
  ] }));
  const a = acceptedLevels(store);
  assert.deepEqual(a.map((x) => [x.id, x.slot]), [['g1', 0], ['g3', 2]], 'g2 stays slot 1 forever; it is just skipped');
  assert.equal(a[1].name, 'Three b');
  assert.equal(slotOf('g12'), 11);
  assert.equal(slotOf('x1'), -1);
  assert.deepEqual(parseStore('not json').levels, []);
  assert.deepEqual(parseStore('{"levels": 5}').levels, []);
});

test('the pending teaser is the first adventure she has not finished, by slot', () => {
  const l = [{ slot: 0, teaser: 'a' }, { slot: 2, teaser: 'b' }];
  assert.equal(pendingTeaser(l, new Set()), 'a');
  assert.equal(pendingTeaser(l, new Set([0])), 'b');
  assert.equal(pendingTeaser(l, new Set([2])), 'a', 'finishing a later one does not skip an earlier one');
  assert.equal(pendingTeaser(l, new Set([0, 2])), undefined);
  assert.equal(pendingTeaser([], new Set()), undefined);
});

test('a level that is not an object is a failed attempt, not a crash', async () => {
  for (const level of ['"hi"', '5', 'null', '[1,2]', 'true']) {
    const p = parseModelOutput(`{"name":"x","teaser":"y","level":${level}}`);
    assert.ok(!p.ok, level);
  }
  // a model that answers with junk twice and gold once still works, and nothing throws
  let n = 0;
  const good = await fakeLevelText();
  const r = await forgeLevel(async () => ({ text: ++n < 3 ? '{"name":"x","teaser":"y","level":7}' : good, tokens: 10 }), { system: 's', user: 'u' });
  assert.ok(r.ok && r.attempts === 3);
});

test('slots only go up: deleting a level never lets its slot (and keys) be reused', async () => {
  const dir = tmp();
  const paths = dirPaths(dir);
  const day = (i: number) => new Date(NOW.getTime() + i * 48 * 3600_000);
  const run = (i: number) => runForge({ now: day(i), env: { FORGE_MAX: '10' }, content, examples: [], ask: fakeAsk(), paths });
  assert.match((await run(0)).line, /added g1/);
  assert.match((await run(1)).line, /added g2/);
  assert.match((await run(2)).line, /added g3/);
  // delete the LAST level by hand: g3 must not come back
  const s = readStore(paths.generated);
  s.levels = s.levels.filter((g) => g.id !== 'g3');
  fs.writeFileSync(paths.generated, JSON.stringify(s));
  assert.match((await run(3)).line, /added g4/);
  // delete a middle one: its slot is not refilled either
  const s2 = readStore(paths.generated);
  s2.levels = s2.levels.filter((g) => g.id !== 'g2');
  fs.writeFileSync(paths.generated, JSON.stringify(s2));
  assert.match((await run(4)).line, /added g5/);
  assert.deepEqual(readStore(paths.generated).levels.map((g) => g.id), ['g1', 'g4', 'g5']);
  assert.equal(readStore(paths.generated).issued, 5);
  // an old file with no counter still works: it counts from what exists
  assert.equal(nextSlot(parseStore(JSON.stringify({ levels: [{ id: 'g3', level: {} }] }))), 3);
});

test('level ideas are kept in her words for the forge, newest last, capped', () => {
  const dir = tmp();
  const file = path.join(dir, 'level-ideas.json');
  // import lazily so the top of the file stays readable
  return import('./level-forge.ts').then(({ addLevelIdea, readLevelIdeas }) => {
    addLevelIdea(file, { her_words: 'a level with a giant sneezing statue', idea: 'sneezing statue obstacle' }, NOW);
    addLevelIdea(file, { her_words: 'bouncy <mushrooms>', idea: '' }, NOW);
    assert.deepEqual(readLevelIdeas(file), ['a level with a giant sneezing statue', 'bouncy mushrooms']);
    for (let i = 0; i < 60; i++) addLevelIdea(file, { her_words: `idea ${i}` }, NOW);
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).length, 40);
    assert.equal(readLevelIdeas(file).at(-1), 'idea 59');
  });
});
