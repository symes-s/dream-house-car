/**
 * Player passes (decision 0009): one sign-in code per player, kept in DATA_DIR/passes.json.
 *
 * Server-only, so: `.ts` import extensions and erasable TypeScript only (no enums, parameter properties, namespaces).
 *
 * The sign-in cookie `dh_pass` is `<id>.<hmac(SESSION_SECRET, 'pass:' + id + ':' + code)>`, so pausing a pass,
 * giving it a new code, or deleting it signs out only that player's devices.
 * LEGACY: the old single-card cookie `dh_pass=<64 hex>` (= hmac(SESSION_SECRET, 'pass:' + FAMILY_CODE)) is still
 * accepted while the 'family' pass exists, is not paused, and FAMILY_CODE still matches its code.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { HOME } from './house.ts';

export type Pass = {
  id: string;
  name: string;
  code: string;
  created: string;
  lastUsed?: string;
  paused: boolean;
  /** The house this player belongs to (house.ts). Missing = the first one. */
  house?: string;
};

export const COOKIE = 'dh_pass';
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const CANONICAL = /^[23456789A-HJKMNP-Z]{12}$/;

export const hmacHex = (secret: string, data: string) => crypto.createHmac('sha256', secret).update(data).digest('hex');

export const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/** Uppercase, and drop everything that is not A-Z or 0-9 (dashes, spaces, ...). */
export const normaliseCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

export function newCode(): string {
  let s = '';
  for (let i = 0; i < 12; i++) s += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return s;
}

/** `K7PM-Q2XR-9HTD` for our own codes; any other code (the old family code) is shown as it is. */
export function showCode(code: string): string {
  return CANONICAL.test(code) ? `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8)}` : code;
}

/** 1-24 characters: letters, numbers, spaces. Returns undefined if nothing is left. */
export function cleanName(s: unknown): string | undefined {
  const n = String(s ?? '').replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24).trim();
  return n || undefined;
}

export function devPassesFile() {
  return path.join(os.tmpdir(), 'dreamhouse-dev-passes.json');
}

export type Passes = ReturnType<typeof createPasses>;

export function createPasses(opts: { file: string; secret: string; familyCode?: string }) {
  const { file, secret } = opts;
  const familyEnv = opts.familyCode ?? '';
  let passes: Pass[] = [];
  const touched = new Map<string, number>();
  let dirty = false;
  let timer: NodeJS.Timeout | undefined;

  function load() {
    let raw: string | undefined;
    try { raw = fs.readFileSync(file, 'utf8'); } catch { raw = undefined; }
    if (raw === undefined) {
      if (familyEnv) {
        passes = [{ id: 'family', name: 'Family card', code: familyEnv, created: new Date().toISOString(), paused: false }];
        save();
      }
      return;
    }
    const data = JSON.parse(raw); // a corrupt file stops startup: never silently drop everybody's passes
    if (!Array.isArray(data)) throw new Error(`${file} is not a list`);
    passes = data.filter((p): p is Pass => !!p && typeof p.id === 'string' && typeof p.name === 'string' && typeof p.code === 'string')
      .map((p) => ({ id: p.id, name: p.name, code: p.code, created: String(p.created ?? ''), lastUsed: p.lastUsed ? String(p.lastUsed) : undefined, paused: p.paused === true, ...(typeof p.house === 'string' && p.house !== HOME ? { house: p.house } : {}) }));
  }

  function save() {
    dirty = false;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(passes, null, 2) + '\n', { mode: 0o600 });
    fs.chmodSync(tmp, 0o600);
    fs.renameSync(tmp, file);
  }

  load();

  const cookieValue = (p: Pass) => `${p.id}.${hmacHex(secret, `pass:${p.id}:${p.code}`)}`;
  const get = (id: string) => passes.find((p) => p.id === id);

  function legacyValid() {
    const fam = get('family');
    return !!familyEnv && !!fam && !fam.paused && fam.code === familyEnv;
  }
  const legacyValue = familyEnv ? hmacHex(secret, `pass:${familyEnv}`) : '';

  function touch(p: Pass) {
    const now = Date.now();
    if (now - (touched.get(p.id) ?? 0) < 60_000) return; // at most once a minute per pass
    touched.set(p.id, now);
    p.lastUsed = new Date(now).toISOString();
    dirty = true;
    if (!timer) {
      timer = setTimeout(() => { timer = undefined; if (dirty) try { save(); } catch { /* try again next time */ } }, 60_000);
      timer.unref();
    }
  }

  /** The pass this request's cookie belongs to, if it is valid and not paused. */
  function passFor(req: { headers: { cookie?: string } }): Pass | undefined {
    const m = /(?:^|;\s*)dh_pass=([^;\s]*)/.exec(req.headers.cookie ?? '');
    if (!m) return undefined;
    const v = m[1];
    if (/^[a-f0-9]{64}$/.test(v)) {
      if (legacyValue && legacyValid() && same(v, legacyValue)) {
        const fam = get('family')!;
        touch(fam);
        return fam;
      }
      return undefined;
    }
    const parts = /^([a-f0-9]{16}|family)\.([a-f0-9]{64})$/.exec(v);
    if (!parts) return undefined;
    const p = get(parts[1]);
    if (!p || p.paused) return undefined;
    if (!same(parts[2], hmacHex(secret, `pass:${p.id}:${p.code}`).toString())) return undefined;
    touch(p);
    return p;
  }

  /** Which pass does this typed or scanned code belong to? Paused ones are reported too. */
  function lookup(input: string): Pass | undefined {
    const norm = normaliseCode(input);
    let found: Pass | undefined;
    for (const p of passes) {
      // our own 12-character codes are forgiving (case, dashes, spaces); the old family code must match exactly
      const candidate = CANONICAL.test(p.code) ? norm : input;
      if (candidate && same(candidate, p.code) && !found) found = p;
    }
    return found;
  }

  function unique(): string {
    for (;;) {
      const c = newCode();
      if (!passes.some((p) => p.code === c)) return c;
    }
  }

  return {
    file,
    cookieValue,
    passFor,
    lookup,
    list: () => passes.map((p) => ({ ...p })),
    get: (id: string) => { const p = get(id); return p ? { ...p } : undefined; },
    create(name: string, house = HOME): Pass | undefined {
      const n = cleanName(name);
      if (!n) return undefined;
      const p: Pass = { id: crypto.randomBytes(8).toString('hex'), name: n, code: unique(), created: new Date().toISOString(), paused: false, ...(house !== HOME ? { house } : {}) };
      passes.push(p);
      save();
      return { ...p };
    },
    rename(id: string, name: string) {
      const p = get(id); const n = cleanName(name);
      if (!p || !n) return false;
      p.name = n; save(); return true;
    },
    newCode(id: string) {
      const p = get(id);
      if (!p) return false;
      p.code = unique(); save(); return true;
    },
    setPaused(id: string, paused: boolean) {
      const p = get(id);
      if (!p) return false;
      p.paused = paused; save(); return true;
    },
    remove(id: string) {
      const i = passes.findIndex((p) => p.id === id);
      if (i < 0) return false;
      passes.splice(i, 1); save(); return true;
    },
    flush() { if (dirty) save(); },
  };
}

// ---------- /join (shared by the production server and the dev server) ----------

/** Wrong-code attempts per IP per 10 minutes. Cloudflare passes the real IP. */
export function clientIp(req: IncomingMessage) {
  return String(req.headers['cf-connecting-ip'] ?? req.socket.remoteAddress ?? '?');
}

export function makeLimiter(max: number, windowMs: number) {
  const attempts = new Map<string, { n: number; until: number }>();
  return {
    /** Count one try; true when the caller has gone over the limit. Counted per visitor, or per `key` (an account, say). */
    tooMany(req: IncomingMessage, key = clientIp(req)) {
      const now = Date.now();
      if (attempts.size > 2000) for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
      const a = attempts.get(key);
      if (!a || a.until < now) { attempts.set(key, { n: 1, until: now + windowMs }); return false; }
      return ++a.n > max;
    },
    clear(req: IncomingMessage, key = clientIp(req)) { attempts.delete(key); },
  };
}

export const page = (title: string, body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#fdf8ec;color:#333;
font:24px "Chalkboard SE","Comic Sans MS",system-ui,sans-serif;text-align:center;padding:24px;box-sizing:border-box}
.card{background:#fffde8;border:3px solid #333;border-radius:20px;padding:32px 40px;max-width:520px}
h1{font-size:40px;margin:0 0 12px}
input[type=text]{font:inherit;font-size:32px;width:100%;box-sizing:border-box;padding:14px;border:3px solid #333;border-radius:14px;text-align:center;letter-spacing:2px;margin:12px 0}
button{font:inherit;font-size:30px;min-height:88px;width:100%;border:3px solid #333;border-radius:20px;background:#ffd94a;cursor:pointer}
a{color:#06c}a.btn{display:block;box-sizing:border-box;font-size:30px;line-height:88px;min-height:88px;border:3px solid #333;border-radius:20px;background:#ffd94a;color:#333;text-decoration:none;margin:12px 0}
video{width:100%;border:3px solid #333;border-radius:16px;background:#000;margin:8px 0}[hidden]{display:none!important}</style></head><body><div class="card">${body}</div></body></html>`;

function sendHtml(res: ServerResponse, status: number, body: string, headers: Record<string, string> = {}) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}

/** The big camera button for the sign-in pages. */
/** Just the origins ("https://a.example"), dropping anything that is not a web address. */
function origins(sites: (string | undefined)[]) {
  const out = new Set<string>();
  for (const s of sites.flatMap((x) => (x ?? '').split(','))) {
    try { const u = new URL(s.trim()); if (/^https?:$/.test(u.protocol)) out.add(u.origin); } catch { /* not an address */ }
  }
  return [...out];
}

export const SCAN_BUTTON = '<a class="btn" href="/scan">📷 Scan my card</a>';

/** /scan: the camera page. Open to everyone (no pass yet); its scripts are /scan/jsQR.js and /scan/scan.js.
 *  `sites`: every address this game has had (PUBLIC_URL, OLD_URLS), so a card printed for one works at another. */
export const scanPage = (sites: (string | undefined)[] = []) => page('Scan your card', `<h1>📷</h1><p id="msg" data-sites="${origins(sites).join(' ')}">Opening the camera…</p>
<video id="v" playsinline muted hidden></video>
<button id="start" type="button" hidden>📷 Open the camera</button>
<p style="font-size:20px"><a href="/join">Type your code instead</a></p>
<script src="/scan/jsQR.js"></script><script src="/scan/scan.js"></script>`);

const FORM = page('Dream House Car', `<h1>🏠🚗✨</h1>${SCAN_BUTTON}<p>Or type the code on your card.</p>
<form method="get" action="/join"><input type="text" name="code" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="64" placeholder="XXXX-XXXX-XXXX" aria-label="Your code" required>
<button type="submit">Come in!</button></form>`);

/** Create the /join handler. `secure` = the cookie is Secure (production). */
export function createJoin(passes: Passes, opts: { secure: boolean }) {
  const limiter = makeLimiter(10, 10 * 60_000);
  return function join(req: IncomingMessage, res: ServerResponse, url: URL) {
    const code = url.searchParams.get('code') ?? '';
    if (code === '') return sendHtml(res, 200, FORM);
    if (limiter.tooMany(req)) return sendHtml(res, 429, page('Slow down', '<h1>🐢</h1><p>Too many tries. Wait a few minutes.</p>'));
    const pass = code.length <= 200 ? passes.lookup(code) : undefined;
    if (!pass) return sendHtml(res, 403, page('Hmm', '<h1>🤔</h1><p>That card didn’t work. Ask a grown-up for a new one.</p><p><a href="/join">Try typing the code</a></p>'));
    if (pass.paused) return sendHtml(res, 403, page('Resting', '<h1>😴</h1><p>This card is resting. Ask a grown-up.</p><p><a href="/join">Try another code</a></p>'));
    limiter.clear(req);
    res.writeHead(302, {
      'Set-Cookie': [`${COOKIE}=${passes.cookieValue(pass)}; Path=/; Max-Age=31536000; HttpOnly;${opts.secure ? ' Secure;' : ''} SameSite=Lax`, 'dh_house=; Path=/; Max-Age=0'],
      Location: '/play',
      'Cache-Control': 'no-store',
    });
    res.end();
  };
}
