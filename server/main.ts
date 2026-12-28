/**
 * Production server (runs on the homelab, behind a Cloudflare Tunnel).
 *
 *   node server/main.ts        (Node 26 runs TypeScript directly; build the client first: npm run build)
 *
 * One port serves everything:
 *   /play, /studio, /avatar   the game, the Design Studio, and the edit-your-look page (from dist/)
 *   /api/design               the shared design (settings + room blueprint)
 *   /api/levels/extra         the Level Forge's generated adventures (decision 0015)
 *   /api/studio/*             Doodle (Claude, via the key broker)
 *   /colyseus/*               live multiplayer (Colyseus)
 *   /drawings/studio/*        drawings shared in the Studio (from DATA_DIR)
 *   /join?code=...            the QR card link (or type the code at /join): lets this device in
 *   /, /welcome, /privacy     the public website (site.ts); / goes to the game for a device with a card
 *   /parents                  parent accounts: children, cards, visits (decision 0028)
 *   /houses                   a child who may visit picks a house
 *   /admin                    the person who runs it: players, cards (PDF), families, the inbox; needs ADMIN_PASSWORD
 *   /healthz                  for monitoring (no login)
 *
 * The game, its data and Doodle need the pass cookie set by /join (one pass per player, see passes.ts).
 * See deploy/README.md and design/decisions/0004-hosting-accounts-multiplayer.md.
 */
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { getGameServer } from './game-server.ts';
import { CarRoom } from './car-room.ts';
import { handleStudio, designResponse, send, setOnDesignChange, initBuilds, setPromptExtra, DRAWINGS_DIR, SESSIONS_DIR } from './studio.ts';
import { studio as content } from '../content/studio.ts';
import { createPasses, createJoin, page, SCAN_BUTTON, scanPage } from './passes.ts';
import { createAdmin } from './admin.ts';
import { createFamilies } from './admin-families.ts';
import { createParents } from './parents.ts';
import { createParentPages } from './parent-pages.ts';
import { frontPage, privacyPage } from './site.ts';
import { inHouse } from './house.ts';
import { whoAnswers } from './ai.ts';
import { extraLevelsResponse } from './level-forge.ts';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.HOST ?? '127.0.0.1';
/** Only used once, to seed the "Family card" pass the first time the server starts. */
const FAMILY_CODE = process.env.FAMILY_CODE ?? '';
const SESSION_SECRET = process.env.SESSION_SECRET ?? '';

if (!process.env.DATA_DIR) fail('DATA_DIR is not set.');
if (SESSION_SECRET.length < 32) fail('SESSION_SECRET must be set (32+ characters).');
if (!fs.existsSync(path.join(DIST, 'index.html'))) fail('dist/ is missing: run npm run build first.');
fs.mkdirSync(process.env.DATA_DIR!, { recursive: true });

function fail(msg: string): never {
  console.error(`[dreamhouse] ${msg}`);
  process.exit(1);
}

const log = { warn: (m: string) => console.warn(m) };

// ---------- player passes (decision 0009) ----------

const passes = createPasses({ file: path.join(process.env.DATA_DIR!, 'passes.json'), secret: SESSION_SECRET, familyCode: FAMILY_CODE });
const join = createJoin(passes, { secure: true });
const publicUrl = process.env.PUBLIC_URL;
const parents = createParents({ file: path.join(process.env.DATA_DIR!, 'parents.json'), secret: SESSION_SECRET, passes });
const parentPages = createParentPages({ parents, passes, publicUrl });
/** The house a visitor's card opens now. Decided here from the card, never by the browser. */
const houseFor = (cookie: string) => {
  const pass = passes.passFor({ headers: { cookie } });
  return pass && parents.houseNow(pass, cookie);
};
CarRoom.houseFor = houseFor;
const admin = createAdmin({ passes, secret: SESSION_SECRET, password: process.env.ADMIN_PASSWORD ?? '', publicUrl, drawings: DRAWINGS_DIR, notes: SESSIONS_DIR, families: createFamilies({ parents, publicUrl }) });
if (!admin.enabled) console.warn('[dreamhouse] ADMIN_PASSWORD is not set (12+ characters): /admin is off.');

// ---------- static files ----------

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
};

/** Serve a file from inside `base` only (no ../ escapes, no dotfiles). */
function serveFile(res: ServerResponse, base: string, rel: string, cache: string) {
  const file = path.resolve(base, '.' + path.posix.normalize('/' + rel));
  if (!file.startsWith(base + path.sep) || /(^|[\\/])\./.test(path.relative(base, file))) return false;
  let stat: fs.Stats;
  try { stat = fs.statSync(file); } catch { return false; }
  if (!stat.isFile()) return false;
  res.writeHead(200, {
    'Content-Type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': cache,
  });
  pipeline(fs.createReadStream(file), res, () => {}); // closes the file when the visitor leaves halfway (.pipe does not)
  return true;
}

function html(res: ServerResponse, status: number, body: string) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

function securityHeaders(req: IncomingMessage, res: ServerResponse) {
  const host = String(req.headers.host ?? '').replace(/[^a-z0-9.:-]/gi, '');
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:", `connect-src 'self' wss://${host}`, "media-src 'self' blob:",
    "worker-src 'self' blob:", "frame-ancestors 'none'", "base-uri 'none'", "form-action 'self'", "object-src 'none'",
  ].join('; '));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'microphone=(self), camera=(self), geolocation=()');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
}

// ---------- the server ----------

const game = await getGameServer();
setOnDesignChange(() => CarRoom.notifyDesignChange());
initBuilds();
setPromptExtra(content.promptExtra); // rooms left mid-build (or never built) get finished

const server = http.createServer((req, res) => {
  // Nothing a visitor sends may stop the server: an error nobody catches would (decision 0037).
  answer(req, res).catch((e) => {
    console.warn(`[dreamhouse] ${(e as Error).message}`);
    if (!res.headersSent) html(res, 500, page('Oops', '<p>Something went wrong.</p>')); else res.end();
  });
});

async function answer(req: IncomingMessage, res: ServerResponse) {
  securityHeaders(req, res);
  const url = URL.parse(req.url ?? '/', 'http://local');
  if (!url) return html(res, 400, page('Hmm', '<p>That is not an address.</p>')); // "//", say
  const p = url.pathname;

  if (p === '/healthz') return void res.end('ok');
  if (p === '/join') return join(req, res, url);
  // The camera page and its two scripts are open to everyone: you need them to get a pass in the first place.
  if (p === '/scan') return html(res, 200, scanPage([publicUrl, process.env.OLD_URLS]));
  if (['/scan/jsQR.js', '/scan/scan.js'].includes(p) && serveFile(res, DIST, p, 'no-cache')) return;
  // Grown-ups' pages have their own password; a grown-up's computer may have no player pass.
  if (p === '/admin' || p.startsWith('/admin/')) return void admin.handle(req, res, url).catch(() => { if (!res.headersSent) html(res, 500, page('Oops', '<p>Something went wrong.</p>')); else res.end(); });
  const sorry = () => { if (!res.headersSent) html(res, 500, page('Oops', '<p>Something went wrong.</p>')); else res.end(); };
  if (p === '/parents' || p.startsWith('/parents/')) return void parentPages.handle(req, res, url).catch(sorry);
  if (p === '/welcome') return html(res, 200, frontPage(process.env.KIT_URL));
  if (p === '/privacy') return html(res, 200, privacyPage(whoAnswers()));
  if (p.startsWith('/site/') && serveFile(res, DIST, p, 'public, max-age=86400')) return;
  // Browsers fetch the manifest and home-screen icon without cookies; they reveal nothing.
  if (['/manifest.webmanifest', '/icon.svg', '/icon-180.png'].includes(p) && serveFile(res, DIST, p, 'no-cache')) return;
  const pass = passes.passFor(req);
  if (!pass) {
    if (p === '/') return html(res, 200, frontPage(process.env.KIT_URL));
    if (p.startsWith('/api/') || game.handles(p)) return send(res, 401, { error: 'scan your card' });
    return html(res, 401, page('Dream House Car', `<h1>🏠🚗✨</h1><p>Scan your Dream House Car card to come in!</p>${SCAN_BUTTON}<p style="font-size:20px">No camera? <a href="/join">Type your code instead</a></p>`));
  }

  const house = parents.houseNow(pass, req.headers.cookie ?? '');
  if (!house) { // the whole family is paused
    if (p.startsWith('/api/') || game.handles(p)) return send(res, 403, { error: 'resting' });
    return html(res, 403, page('Resting', '<h1>😴</h1><p>This house is resting. Ask a grown-up.</p>'));
  }
  if (p === '/houses') return parentPages.houses(req, res, url, pass);
  if (['/play', '/studio'].includes(p) && parentPages.mustPick(req, pass)) return void res.writeHead(302, { Location: '/houses', 'Cache-Control': 'no-store' }).end();
  return inHouse(house, () => gameRoutes(req, res, p));
}

/** Everything behind the card. Runs inside the player's house: all files read and written are that house's. */
function gameRoutes(req: IncomingMessage, res: ServerResponse, p: string) {
  if (p === '/' ) { res.writeHead(302, { Location: '/play' }); return void res.end(); }
  if (p === '/play' || p === '/play/') return void serveFile(res, DIST, 'index.html', 'no-cache');
  if (p === '/studio' || p === '/studio/') return void serveFile(res, DIST, 'studio.html', 'no-cache');
  if (p === '/avatar' || p === '/avatar/') return void serveFile(res, DIST, 'avatar.html', 'no-cache');
  if (p === '/api/design' && req.method === 'GET') return send(res, 200, designResponse());
  if (p === '/api/levels/extra' && req.method === 'GET') return send(res, 200, extraLevelsResponse());
  if (p.startsWith('/api/studio/')) return handleStudio(req, res, p.slice('/api/studio'.length), log);
  if (game.handles(p)) return game.request(req, res);
  if (p.startsWith('/drawings/studio/') && serveFile(res, DRAWINGS_DIR(), p.slice('/drawings/studio/'.length), 'private, max-age=86400')) return;
  if (!['/index.html', '/studio.html', '/avatar.html'].includes(p) && serveFile(res, DIST, p, p.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache')) return;
  html(res, 404, page('Not here', '<h1>🙈</h1><p>Nothing here. <a href="/play">Go play!</a></p>'));
}

server.on('upgrade', (req, socket, head) => {
  if (!game.handles(req.url) || !houseFor(req.headers.cookie ?? '')) return socket.destroy();
  game.upgrade(req, socket, head);
});

server.headersTimeout = 15_000;
server.requestTimeout = 30_000;
server.listen(PORT, HOST, () => console.log(`[dreamhouse] listening on http://${HOST}:${PORT}`));

for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, async () => {
    try { passes.flush(); } catch { /* "last used" times are nice-to-have */ }
    server.close();
    await game.shutdown().catch(() => {});
    process.exit(0);
  });
}
