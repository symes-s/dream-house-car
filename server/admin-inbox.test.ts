import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createAdmin } from './admin.ts';
import { createPasses } from './passes.ts';
import { addRequest, readRequests } from './requests.ts';

const PASSWORD = 'a-long-test-password';

test('the inbox: closed without the password, shows a child\'s words safely, and keeps the answer', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'inbox-'));
  const before = { ...process.env };
  process.env.DATA_DIR = dir;
  for (const k of ['ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_API_KEY', 'DEEPSEEK_API_KEY', 'STUDIO_AI']) delete process.env[k]; // never a real model
  fs.mkdirSync(path.join(dir, 'drawings'));
  fs.writeFileSync(path.join(dir, 'drawings', 'cat.png'), 'PNG');
  fs.writeFileSync(path.join(dir, 'secret.txt'), 'no');
  const admin = createAdmin({ passes: createPasses({ file: path.join(dir, 'passes.json'), secret: 's'.repeat(32) }), secret: 's'.repeat(32), password: PASSWORD, drawings: () => path.join(dir, 'drawings'), notes: () => path.join(dir, 'ideas') });
  const server = http.createServer((q, r) => void admin.handle(q, r, new URL(q.url!, 'http://x')));
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  t.after(() => { server.close(); server.closeAllConnections(); process.env = before; });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  let cookie = '';
  const get = (p: string) => fetch(base + p, { headers: { cookie }, redirect: 'manual' });
  const post = (p: string, body: Record<string, string>, site = 'same-origin') => fetch(base + p, { method: 'POST', headers: { cookie, 'sec-fetch-site': site }, body: new URLSearchParams(body), redirect: 'manual' });

  const { id } = addRequest({ by: 'Kid', title: '<script>x</script> cat', where: 'Studio', words: 'a "cat" & <b>dog</b>', need: 'pets', drawing: 'cat.png' })!.request;
  const page = `/admin/requests/${id}`;
  for (const p of ['/admin/requests', page, `${page}/drawing`, `${page}/brief.md`]) assert.equal((await get(p)).status, 303, `${p} asks for the password`);
  assert.equal((await post(`${page}/answer`, { state: 'yes' })).status, 403);
  cookie = (await post('/admin/login', { password: PASSWORD })).headers.get('set-cookie')!.split(';')[0];

  assert.match(await (await get('/admin')).text(), /Requests \(1 new\)/);
  for (const p of ['/admin/requests', page]) {
    const html = await (await get(p)).text();
    assert.doesNotMatch(html, /<script|<b>dog/);
    assert.match(html, /&lt;script&gt;/);
  }
  assert.equal((await get(`${page}/drawing`)).headers.get('content-type'), 'image/png');
  assert.equal((await get(`${page}/brief.md`)).status, 404, 'no brief before a yes');
  assert.equal((await get('/admin/requests/../../secret.txt')).status, 404);
  assert.equal((await post(`${page}/answer`, { state: 'yes' }, 'cross-site')).status, 403, 'another site cannot answer');
  assert.equal((await post(`${page}/answer`, { state: 'yes', note: 'After dinner!' })).status, 303);
  assert.deepEqual([readRequests()[0].state, readRequests()[0].note], ['yes', 'After dinner!']);
  const b = await get(`${page}/brief.md`);
  assert.match(b.headers.get('content-disposition')!, /attachment/);
  assert.match(await b.text(), /After dinner!/);
  await post(`${page}/answer`, { state: 'exploded', note: 'x' });
  assert.equal(readRequests()[0].state, 'yes', 'only real answers count');

  fs.mkdirSync(path.join(dir, 'ideas'));
  fs.writeFileSync(path.join(dir, 'ideas', '2026-12-20-1.md'), '# Ideas\n\n## Pets: An owl\n\n> an owl that hoots\n\nHoots at night.\n');
  await post('/admin/requests/old', {});
  await post('/admin/requests/old', {});
  assert.deepEqual(readRequests().map((r) => r.title), ['An owl', '<script>x</script> cat'], 'bringing old ideas in twice adds them once');
  fs.writeFileSync(path.join(dir, 'requests.json'), '{{');
  assert.equal((await get('/admin/requests')).status, 500);
  assert.equal((await get('/admin')).status, 200, 'the players page still works');
});
