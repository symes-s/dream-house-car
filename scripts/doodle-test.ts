/**
 * Doodle smoke test: boots the Design Studio route on a spare port with whatever provider
 * .env.local (or the environment) selects, and checks tools, drawings, the notebook and the
 * live game-setting write. Costs a few real AI turns.
 *
 *   node scripts/doodle-test.ts
 *
 * The game starts on port 5199, so a running `npm run dev` is left alone. DATA_DIR points
 * at a temp folder, so her real settings, blueprint and notes are never touched.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import zlib from 'node:zlib';
import { loadEnv } from 'vite';
import { handleStudio, designResponse, send } from '../server/studio.ts';

// Same .env.local the dev server reads (see vite.config.ts), so the test checks the real config.
for (const [k, v] of Object.entries(loadEnv('development', process.cwd(), ['ANTHROPIC_', 'DEEPSEEK_', 'STUDIO_']))) process.env[k] ??= v;

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'doodle-test-'));
process.env.DATA_DIR = dataDir;

const log = { warn: (m: string) => console.warn(`  [server] ${m}`) };
const server = http.createServer((req, res) => {
  const p = (req.url ?? '/').split('?')[0];
  if (p === '/api/design') return send(res, 200, designResponse());
  if (p.startsWith('/api/studio/')) return void handleStudio(req, res, p.slice('/api/studio'.length), log);
  send(res, 404, { error: 'not found' });
});
await new Promise<void>((r) => server.listen(5199, '127.0.0.1', r));
const base = `http://127.0.0.1:5199`;

let failed = 0;
const check = (ok: boolean, what: string, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failed++;
};

try {
  const status = await (await fetch(`${base}/api/studio/status`)).json();
  check(status.ai === true, 'AI is configured', `provider=${status.provider}`);

  const newSession = String(Date.now());
  const ask = async (turns: any[]) => {
    const started = Date.now();
    const r = await fetch(`${base}/api/studio/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: newSession, designer: 'Test Kid', turns }) });
    const text = await r.text();
    if (!r.ok) throw new Error(`${r.status} ${text}`);
    console.log(`      (${((Date.now() - started) / 1000).toFixed(1)}s)`);
    return JSON.parse(text);
  };

  // 1. A normal design decision: must set a setting in the real game file, save an idea, offer chips.
  const turns = [{ role: 'user', text: 'Make the rocket flames purple!' }];
  const one = await ask(turns);
  check(!!one.reply, 'turn 1 has a spoken reply', one.reply.slice(0, 90));
  check(one.changes.some((c: any) => c.setting === 'car.rocketFlameColor'), 'turn 1 changed the flame colour', JSON.stringify(one.changes));
  check(one.suggestions.length > 0, 'turn 1 offered quick replies', JSON.stringify(one.suggestions));
  const written = JSON.parse(fs.readFileSync(path.join(dataDir, 'design-settings.json'), 'utf8'));
  check(/^#[0-9a-f]{6}$/.test(written.car?.rocketFlameColor ?? ''), 'the setting reached the game file', written.car?.rocketFlameColor);

  // 2. A room: writes the blueprint.
  turns.push({ role: 'assistant', text: one.reply });
  turns.push({ role: 'user', text: 'Make a giant slime room where you slide down and it is slimy.' });
  const two = await ask(turns);
  check(!!two.reply, 'turn 2 has a spoken reply', two.reply.slice(0, 90));
  const plan = JSON.parse(fs.readFileSync(path.join(dataDir, 'dream-house-plan.json'), 'utf8'));
  check(plan.rooms?.some((r: any) => /slime/i.test(r.name)), 'turn 2 saved the Slime Room', plan.rooms?.map((r: any) => `${r.name} (${r.size})`).join(', '));

  // 3. A drawing: image input must be understood.
  turns.push({ role: 'assistant', text: two.reply });
  turns.push({ role: 'user', text: 'Here is my drawing of the slime room!', image: pngDataUrl() });
  const three = await ask(turns);
  check(!!three.reply, 'turn 3 looks at the drawing', three.reply.slice(0, 90));
  check(fs.existsSync(path.join(dataDir, 'drawings')), 'the drawing was saved');

  const answers = fs.readFileSync(path.join(dataDir, 'ideas', `${newSession}.md`), 'utf8');
  check(/She said|slime|Slime/i.test(answers), 'the notebook recorded the session');
} catch (e) {
  check(false, 'test run', (e as Error).message);
} finally {
  await new Promise((r) => server.close(r));
  fs.rmSync(dataDir, { recursive: true, force: true });
  console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
  process.exit(failed ? 1 : 0);
}

/** An 8x8 red square, enough to prove images arrive. */
function pngDataUrl() {
  const chunk = (t: string, d: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(d.length);
    const body = Buffer.concat([Buffer.from(t), d]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(8, 0); ihdr.writeUInt32BE(8, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.concat(Array.from({ length: 8 }, () => Buffer.concat([Buffer.from([0]), Buffer.from(Array(8 * 3).fill(0) .map((_, i) => (i % 3 === 0 ? 255 : 0)))])));
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  return `data:image/png;base64,${png.toString('base64')}`;
}