import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { createCalm, some } from './calm.ts';

const box = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

test('calm follows the device until somebody chooses, and then remembers', () => {
  const s = box();
  assert.equal(createCalm(s, () => true).on(), true);
  assert.equal(createCalm(s, () => false).on(), false);
  createCalm(s, () => true).set(false);
  assert.equal(createCalm(s, () => true).on(), false);
  assert.equal(createCalm(undefined, () => false).on(), false); // private browsing: still works
});

test('calm halves the bursts, but never to nothing', () => {
  assert.deepEqual([1, 5, 8].map((n) => some(n, true)), [1, 3, 4]);
  assert.equal(some(7, false), 7);
});

test('every shake and flash in the side scroller goes through the calm check', () => {
  const files = ['PlayScene.ts', 'dragon.ts', 'rides.ts', 'lively.ts'].map((f) => fs.readFileSync(`src/scenes/${f}`, 'utf8')).join('\n');
  for (const [line] of files.matchAll(/^.*(cameras\.main|cam)\.(shake|flash)\(.*$/gm)) assert.match(line, /calm\.on\(\)/, line.trim());
});
