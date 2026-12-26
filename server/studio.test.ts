import test from 'node:test';
import assert from 'node:assert/strict';
import { countUserTurns, hintOnTurn, setPromptExtra, STUDIO_TOOLS, systemPrompt } from './studio.ts';
import { INSIDE_TOOLS, insidePrompt } from './inside.ts';
import { insideOf } from '../src/inside/rules.ts';
import type { Room } from '../src/game-config.ts';

test('Doodle hints about one turn in four, never at the start', () => {
  const hints = Array.from({ length: 12 }, (_, i) => i + 1).filter(hintOnTurn);
  assert.deepEqual(hints, [3, 7, 11]);
  assert.ok(!hintOnTurn(0) && !hintOnTurn(1));
});

test('the prompt teases sometimes: only when it is a hint turn, and never spoils', () => {
  const quiet = systemPrompt('Kid', { hintNow: false });
  const loud = systemPrompt('Kid', { hintNow: true, teaser: 'Something hums in the ferns...' });
  assert.match(quiet, /do NOT mention the new adventures/);
  assert.match(loud, /MAY drop one playful hint/);
  assert.match(loud, /somewhere past the glowing jungle/);
  assert.match(loud, /Something hums in the ferns/);
  assert.doesNotMatch(quiet, /Something hums/);
  assert.match(loud, /Never name what is in it/);
  assert.match(loud, /extra fun stuff might be a good idea/);
  assert.match(loud, /ONE small question/);
  assert.match(loud, /save_level_idea/);
});

test('Doodle keeps the old rules: borrow mechanics, never characters; one question at a time', () => {
  const p = systemPrompt('Kid', { hintNow: true });
  assert.match(p, /Borrow the mechanic, never the characters, names, or art of another game/);
  assert.match(p, /Ask one question at a time/);
  assert.match(p, /suggest_replies/);
});

test('the hint rhythm keeps going past 30 turns (counted over the whole conversation)', () => {
  const turns = (n: number) => Array.from({ length: n * 2 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user' }));
  assert.equal(countUserTurns(turns(40)), 40);
  const hinting = [38, 39, 40, 41, 42, 43].filter((n) => hintOnTurn(countUserTurns(turns(n))));
  assert.deepEqual(hinting, [39, 43], 'one in four, not every turn and not never');
  assert.equal(countUserTurns(undefined), 0);
});

test('Doodle knows the only way to reach the grown-ups', () => {
  const p = systemPrompt('Kid', { hintNow: false });
  assert.match(p, /save_idea with needs_grownup true, every time/);
  assert.match(p, /Never promise they will say yes/);
});

test('Doodle never guesses whether a player is a girl or a boy, or their age', () => {
  const gendered = /\b(she|her|hers|herself|he|him|his|himself|girl's|boy's|7-year-old)\b/i;
  setPromptExtra('');
  const den = { id: 'den', name: 'Den', size: 'normal', purpose: '', things: ['a bed'], trouble: '', next_to: [] } as unknown as Room;
  for (const text of [systemPrompt('Kid', { hintNow: true, teaser: 'x' }), insidePrompt(den, insideOf(den)), JSON.stringify([STUDIO_TOOLS, INSIDE_TOOLS])]) {
    const found = text.split(/[.\n]/).filter((l) => gendered.test(l));
    assert.deepEqual(found, []);
  }
  assert.match(systemPrompt('Kid', { hintNow: true }), /never guess whether/);
});

test('what a family says about its own player reaches Doodle', () => {
  setPromptExtra('Robin loves trains.');
  assert.match(systemPrompt('Robin', { hintNow: false }), /Robin loves trains/);
  setPromptExtra('');
});
