import test from 'node:test';
import assert from 'node:assert/strict';
import { deepseekBody } from './ai.ts';

const tool = { name: 't', description: 'd', schema: { type: 'object', properties: {} } };

test('no tools means no tools and no tool_choice in the request (the Level Forge path)', () => {
  const b = deepseekBody([{ role: 'user', content: 'hi' }], 'sys', [], false, 100);
  assert.ok(!('tool_choice' in b) && !('tools' in b));
  assert.equal(b.max_tokens, 100);
  assert.equal(deepseekBody([], 'sys', [], true, 100).hasOwnProperty('tool_choice'), false);
});

test('with tools the choice is auto, or required when forced (Doodle)', () => {
  assert.equal((deepseekBody([], 's', [tool], false, 1) as any).tool_choice, 'auto');
  assert.equal((deepseekBody([], 's', [tool], true, 1) as any).tool_choice, 'required');
});
