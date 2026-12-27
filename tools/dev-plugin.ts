/**
 * Dev server plugin: makes `npm run dev` behave like the production server (server/main.ts),
 * minus the QR-card gate.
 *
 *   /play, /studio     the game and the Design Studio;  /avatar  edit your look
 *   /api/design        shared design;  /api/levels/extra  the Level Forge's adventures;  /api/studio/*  Doodle
 *   /colyseus/*        live multiplayer, on Vite's own port
 *   /welcome, /privacy, /parents   the public website and parent accounts (decision 0028)
 *   /admin (open, no login) and /join: pass management and sign-in, so they can be tried locally
 *
 * Studio data stays in the repo in dev (see server/studio.ts). After changing files in
 * server/, restart `npm run dev` (Colyseus keeps one game server per process).
 */
import type { Plugin } from 'vite';
import { handleStudio, designResponse, send, setOnDesignChange, initBuilds, setPromptExtra, DRAWINGS_DIR, SESSIONS_DIR } from '../server/studio.ts';
import { studio as content } from '../content/studio.ts';
import { getGameServer } from '../server/game-server.ts';
import { CarRoom } from '../server/car-room.ts';
import { createPasses, createJoin, devPassesFile, scanPage } from '../server/passes.ts';
import { createAdmin } from '../server/admin.ts';
import { createFamilies } from '../server/admin-families.ts';
import { createParents } from '../server/parents.ts';
import { createParentPages } from '../server/parent-pages.ts';
import { frontPage, privacyPage } from '../server/site.ts';
import { whoAnswers } from '../server/ai.ts';
import { HOME, inHouse } from '../server/house.ts';
import { extraLevelsResponse } from '../server/level-forge.ts';
import crypto from 'node:crypto';
import path from 'node:path';

export function devServer(): Plugin {
  return {
    name: 'dream-house-dev-server',
    apply: 'serve',
    async configureServer(server) {
      const game = await getGameServer();
      setOnDesignChange(() => CarRoom.notifyDesignChange());
      initBuilds();
      setPromptExtra(content.promptExtra); // rooms left mid-build (or never built) get finished

      const secret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
      const passes = createPasses({ file: devPassesFile(), secret, familyCode: process.env.FAMILY_CODE });
      const join = createJoin(passes, { secure: false });
      const parents = createParents({ file: path.join(process.cwd(), '.forge-dev/parents.json'), secret, passes });
      const parentPages = createParentPages({ parents, passes, dev: true, publicUrl: process.env.PUBLIC_URL });
      // no gate in dev: without a card (or with an old one) you are in the first house
      const houseFor = (cookie: string) => { const pass = passes.passFor({ headers: { cookie } }); return (pass && parents.houseNow(pass, cookie)) ?? HOME; };
      CarRoom.houseFor = houseFor;
      const admin = createAdmin({ passes, secret, dev: true, publicUrl: process.env.PUBLIC_URL, drawings: DRAWINGS_DIR, notes: SESSIONS_DIR, families: createFamilies({ parents, dev: true, publicUrl: process.env.PUBLIC_URL }) });

      server.httpServer?.on('upgrade', (req, socket, head) => {
        if (game.handles(req.url)) game.upgrade(req, socket, head); // Vite's own HMR socket is left alone
      });

      server.middlewares.use((req, res, next) => inHouse(houseFor(req.headers.cookie ?? ''), () => {
        const p = (req.url ?? '/').split('?')[0];
        const page = (body: string) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(body); };
        if (p === '/welcome') return page(frontPage(process.env.KIT_URL));
        if (p === '/privacy') return page(privacyPage(whoAnswers()));
        if (p === '/parents' || p.startsWith('/parents/')) return void parentPages.handle(req, res, new URL(req.url ?? '/', 'http://local')).catch(next);
        const pass = passes.passFor(req);
        if (p === '/houses' && pass) return parentPages.houses(req, res, new URL(req.url ?? '/', 'http://local'), pass);
        if (p === '/play' && pass && parentPages.mustPick(req, pass)) return void res.writeHead(302, { Location: '/houses' }).end();
        if (p === '/scan') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return void res.end(scanPage([process.env.PUBLIC_URL, process.env.OLD_URLS])); }
        if (p === '/join') return join(req, res, new URL(req.url ?? '/', 'http://local'));
        if (p === '/admin' || p.startsWith('/admin/')) return void admin.handle(req, res, new URL(req.url ?? '/', 'http://local'));
        if (p === '/') {
          res.writeHead(302, { Location: '/play' });
          return res.end();
        }
        if (p === '/play' || p === '/play/') req.url = '/index.html';
        else if (p === '/studio' || p === '/studio/') req.url = '/studio.html';
        else if (p === '/avatar' || p === '/avatar/') req.url = '/avatar.html';
        else if (p === '/api/design' && req.method === 'GET') return send(res, 200, designResponse());
        else if (p === '/api/levels/extra' && req.method === 'GET') return send(res, 200, extraLevelsResponse());
        else if (p.startsWith('/api/studio/')) return void handleStudio(req, res, p.slice('/api/studio'.length), server.config.logger);
        else if (game.handles(req.url)) return game.request(req, res);
        next();
      }));
    },
  };
}
