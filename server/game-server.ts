/**
 * Colyseus, mounted under /colyseus on whatever HTTP server we already have
 * (Vite's in dev, server/main.ts in production). One port for everything.
 *
 * Colyseus wants to own an http.Server, so we give it a private one that never listens,
 * and forward /colyseus requests and WebSocket upgrades to it with the prefix removed.
 */
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import { Server, matchMaker } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { CarRoom } from './car-room.ts';

export const PREFIX = '/colyseus';

export type GameServer = {
  handles(url: string | undefined): boolean;
  request(req: IncomingMessage, res: ServerResponse): void;
  upgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void;
  shutdown(): Promise<void>;
};

let instance: Promise<GameServer> | undefined;

/** One per process (Vite can reload its config; Colyseus's matchmaker is a singleton). */
export function getGameServer(): Promise<GameServer> {
  return (instance ??= create());
}

async function create(): Promise<GameServer> {
  // Same-origin only: no CORS headers, so other websites can't call the matchmaker.
  (matchMaker.controller as { DEFAULT_CORS_HEADERS: Record<string, string> }).DEFAULT_CORS_HEADERS = {};
  matchMaker.controller.getCorsHeaders = () => ({});

  const hidden = http.createServer();
  const transport = new WebSocketTransport({ server: hidden, pingInterval: 5000, pingMaxRetries: 3 });
  const server = new Server({ transport, greet: false, gracefullyShutdown: false });
  server.define('car', CarRoom).filterBy(['house']); // one live game per house
  await server.serverless();

  const strip = (req: IncomingMessage) => {
    req.url = req.url!.slice(PREFIX.length) || '/';
  };
  return {
    handles: (url) => !!url && (url === PREFIX || url.startsWith(PREFIX + '/') || url.startsWith(PREFIX + '?')),
    request(req, res) {
      strip(req);
      hidden.emit('request', req, res);
    },
    upgrade(req, socket, head) {
      strip(req);
      hidden.emit('upgrade', req, socket, head);
    },
    shutdown: () => server.gracefullyShutdown(false),
  };
}
