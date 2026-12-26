import test from 'node:test';
import assert from 'node:assert/strict';
import { createSlowSearch } from './dressing-search.ts';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('results arrive after the delay, not before, with thinking on then off', async () => {
  const log: string[] = [];
  const s = createSlowSearch(40, (q) => log.push(`results:${q}`), (on) => log.push(`thinking:${on}`));
  s.submit('star');
  await wait(10);
  assert.deepEqual(log, ['thinking:true']);
  await wait(80);
  assert.deepEqual(log, ['thinking:true', 'thinking:false', 'results:star']);
});

test('a second search cancels the first', async () => {
  const results: string[] = [];
  const s = createSlowSearch(30, (q) => results.push(q), () => {});
  s.submit('red');
  await wait(10);
  s.submit('blue');
  await wait(80);
  assert.deepEqual(results, ['blue']);
});

test('cancel gives no results and turns thinking off', async () => {
  const log: string[] = [];
  const s = createSlowSearch(20, (q) => log.push(`results:${q}`), (on) => log.push(`thinking:${on}`));
  s.submit('x');
  s.cancel();
  await wait(60);
  assert.deepEqual(log, ['thinking:true', 'thinking:false']);
});
