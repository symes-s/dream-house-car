/** The real production server, end to end: two families, a visit, and nobody in the wrong house. Needs dist/ (a tiny one is made). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 18000 + (process.pid % 4000), BASE = `http://127.0.0.1:${PORT}`, PW = 'a good long one', ADMIN = 'a-long-test-password';

type Who = { cookies: Map<string, string>; get(p: string): Promise<Response>; post(p: string, body?: Record<string, string>, site?: string): Promise<Response>; json(p: string, body: unknown): Promise<Response>; header(): string };
function browser(): Who {
  const cookies = new Map<string, string>();
  const header = () => [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  const go = async (p: string, init: RequestInit) => {
    const r = await fetch(BASE + p, { ...init, redirect: 'manual', headers: { ...(init.headers as Record<string, string>), cookie: header() } });
    for (const c of r.headers.getSetCookie()) { const [, k, v] = /^([^=]+)=([^;]*)/.exec(c)!; if (/Max-Age=0/.test(c)) cookies.delete(k); else cookies.set(k, v); }
    return r;
  };
  return { cookies, header, get: (p) => go(p, {}), post: (p, body = {}, site = 'same-origin') => go(p, { method: 'POST', body: new URLSearchParams(body), headers: { 'sec-fetch-site': site } }),
    json: (p, body) => go(p, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }) };
}

test('two families on one server', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'));
  for (const d of ['app/dist', 'data']) fs.mkdirSync(path.join(dir, d), { recursive: true });
  for (const f of ['index', 'studio', 'avatar']) fs.writeFileSync(path.join(dir, `app/dist/${f}.html`), f);
  fs.symlinkSync(path.resolve('content'), path.join(dir, 'app/content'));
  fs.writeFileSync(path.join(dir, 'data/plan.json'), JSON.stringify({ rooms: [{ id: 'secret-den', name: 'Secret Den', size: 'big', things: [], next_to: [], build: { status: 'ready', seconds: 0, ready: '2026-01-01T00:00:00Z' } }] }));
  const server = spawn(process.execPath, [path.resolve('server/main.ts')], { cwd: path.join(dir, 'app'), stdio: ['ignore', 'ignore', 'pipe'],
    env: { PATH: process.env.PATH, HOME: process.env.HOME, PORT: String(PORT), DATA_DIR: path.join(dir, 'data'), SESSION_SECRET: 's'.repeat(40), ADMIN_PASSWORD: ADMIN, FAMILY_CODE: 'old-family-code' } });
  let err = '';
  server.stderr.on('data', (d) => (err += d));
  t.after(() => { server.kill('SIGKILL'); fs.rmSync(dir, { recursive: true, force: true }); });
  for (let i = 0; ; i++) { try { await fetch(`${BASE}/healthz`); break; } catch { if (i > 100) throw new Error(`no server: ${err}`); await new Promise((ok) => setTimeout(ok, 50)); } }

  const nobody = browser();
  assert.match(await (await nobody.get('/')).text(), /designed by kids/);
  assert.equal((await nobody.get('/privacy')).status, 200);
  for (const p of ['/play', '/api/design', '/houses']) assert.equal((await nobody.get(p)).status, 401, p);
  assert.equal((await nobody.get('/parents')).headers.get('location'), '/parents/login');
  assert.equal((await nobody.post('/admin/families/invite', { note: 'x' })).status, 403, 'only the one who runs it can invite a family');

  const admin = browser();
  await admin.post('/admin/login', { password: ADMIN });
  const linkIn = async (r: Response) => new URL(/(http[^<\s]*\/parents\/link\/[\w-]{32})/.exec(await r.text())![1]).pathname;
  const join = async (name: string) => {
    const who = browser(), link = await linkIn(await admin.post('/admin/families/invite', { note: name }));
    assert.match(await (await who.get(link)).text(), /Set up your family/);
    assert.match(await (await who.get(link)).text(), /Set up your family/, 'looking does not use it up');
    assert.equal((await who.post(link, { name, house: `${name} House`, email: `${name}@x.org`, password: PW, agreed: 'yes' }, 'cross-site')).status, 403);
    const made = await who.post(link, { name, house: `${name} House`, email: `${name}@x.org`, password: PW, agreed: 'yes' });
    assert.equal(made.headers.get('location'), '/parents');
    assert.match(made.headers.get('set-cookie')!, /HttpOnly.*SameSite=Lax/);
    assert.equal((await browser().get(link)).status, 410);
    return who;
  };
  const ann = await join('Ann'), bob = await join('Bob');
  const child = async (who: Who, name: string) => {
    const at = (await who.post('/parents/add', { name })).headers.get('location')!;
    const code = /class="code">([^<]+)</.exec(await (await who.get(at)).text())![1];
    const kid = browser();
    assert.equal((await kid.get(`/join?code=${code}`)).headers.get('location'), '/play');
    return { at, kid };
  };
  const mia = await child(ann, 'Mia'), leo = await child(bob, 'Leo');
  const old = browser();
  await old.get('/join?code=old-family-code');

  const rooms = async (k: Who) => (await (await k.get('/api/design')).json()).plan.rooms.map((r: any) => r.name);
  assert.deepEqual(await rooms(old), ['Secret Den'], 'the old card still opens the first house');
  assert.ok(!(await rooms(mia.kid)).includes('Secret Den'));
  const start = await rooms(leo.kid);
  assert.equal((await bob.get(mia.at)).status, 404, 'not somebody else\'s child');
  assert.equal((await bob.post(`${mia.at}/newcode`)).status, 404);
  leo.kid.cookies.set('dh_house', 'home');
  assert.deepEqual(await rooms(leo.kid), start, 'asking for another house by cookie does nothing');

  // a drawing and a wish stay in the house they were made in
  await mia.kid.json('/api/studio/answer', { sessionId: '1', designer: 'Mia', topic: 'Pets', question: 'Q', answer: 'a secret owl' });
  const houses = fs.readdirSync(path.join(dir, 'data/houses'));
  assert.equal(houses.filter((h) => fs.existsSync(path.join(dir, 'data/houses', h, 'ideas'))).length, 1);
  assert.ok(!fs.existsSync(path.join(dir, 'data/ideas')));

  // live play: the browser cannot pick the house, by name or by room id
  const seat = async (k: Who, how: string, options = {}) => { const r = await fetch(`${BASE}/colyseus/matchmake/${how}`, { method: 'POST', headers: { cookie: k.header(), 'content-type': 'application/json' }, body: JSON.stringify(options) }); return r.json() as Promise<any>; };
  const a = await seat(mia.kid, 'joinOrCreate/car'), b = await seat(leo.kid, 'joinOrCreate/car'), c = await seat(leo.kid, 'joinOrCreate/car', { house: 'home' });
  assert.ok(a.roomId && b.roomId, JSON.stringify([a, b]));
  assert.notEqual(a.roomId, b.roomId);
  assert.equal(c.roomId, b.roomId);

  // visiting
  const invite = await linkIn(await ann.post('/parents/invite', { kind: 'visit' }));
  assert.equal((await nobody.post(invite, {})).headers.get('location')!.startsWith('/parents/login?next='), true);
  const leoId = leo.at.split('/').pop()!;
  await bob.post(invite, { child: leoId });
  assert.deepEqual(await rooms(leo.kid), start);
  assert.equal((await leo.kid.get('/play')).status, 200, 'still only one house');
  const visit = /\/parents\/visit\/([a-f0-9]{12})\/yes/.exec(await (await ann.get('/parents')).text())![1];
  await ann.post(`/parents/visit/${visit}/yes`);
  assert.equal((await leo.kid.get('/play')).headers.get('location'), '/houses');
  const go = [...(await (await leo.kid.get('/houses')).text()).matchAll(/\/houses\?go=([a-f0-9]{12})">([^<]+)/g)];
  assert.deepEqual(go.map((m) => m[2]), ['Bob House', 'Ann House']);
  await leo.kid.get(`/houses?go=${go[1][1]}`);
  assert.equal((await leo.kid.get('/play')).status, 200);
  assert.equal((await seat(leo.kid, 'joinOrCreate/car')).roomId, a.roomId, 'now they play together');
  await ann.post(`/parents/visit/${visit}/end`);
  assert.equal((await seat(leo.kid, 'joinOrCreate/car')).roomId, b.roomId, 'and home again when it ends');

  // pausing a family, and leaving
  await admin.post(`/admin/families/pause/${go[0][1]}`);
  assert.equal((await leo.kid.get('/api/design')).status, 403);
  assert.equal((await bob.get('/parents')).headers.get('location'), '/parents/login');
  assert.equal((await ann.post('/parents/account/delete', { old: 'wrong', sure: 'yes' })).status, 400);
  assert.equal((await ann.post('/parents/account/delete', { old: PW, sure: 'yes' })).headers.get('location'), '/');
  assert.equal((await mia.kid.get('/api/design')).status, 401);
  assert.equal(fs.readdirSync(path.join(dir, 'data/houses')).length, 1);
  assert.doesNotMatch(err, /Error/);
});
