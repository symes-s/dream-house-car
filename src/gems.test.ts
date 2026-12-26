import test from 'node:test';
import assert from 'node:assert/strict';
import { GemState } from './gems.ts';

test('a door stays shut without its gem, and opens with it', () => {
  const g = new GemState();
  assert.equal(g.tryOpen('d1', 'red'), false);
  assert.equal(g.collect('red'), true);
  assert.equal(g.collect('red'), false);
  assert.equal(g.tryOpen('d1', 'blue'), false);
  assert.equal(g.tryOpen('d1', 'red'), true);
  assert.equal(g.isOpen('d1'), true);
});

test('gems are kept, so a second door of the same colour opens too', () => {
  const g = new GemState();
  g.collect('green');
  assert.equal(g.tryOpen('a', 'green'), true);
  assert.equal(g.tryOpen('b', 'green'), true);
  assert.deepEqual(g.list(), ['green']);
});
