import test from 'node:test';
import assert from 'node:assert/strict';
import { viewHeight } from './view.ts';

test('the 2D view fills an iPad, and never shows less than a wide screen does', () => {
  assert.equal(viewHeight(1280, 720), 720);
  assert.equal(viewHeight(1180, 820), 889);
  assert.equal(viewHeight(1024, 768), 960);
  assert.equal(viewHeight(2400, 1000), 720); // very wide: bands at the sides, as before
  assert.equal(viewHeight(820, 1180), 960); // held upright
  assert.equal(viewHeight(0, 0), 720);
});
