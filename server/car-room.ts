/**
 * One shared Dream House Car = one Colyseus room. Up to 8 kids.
 *
 * Movement is sent by each game (smooth on a slow iPad) and the server only sanity-checks it.
 * Shared things are decided here: a sparkle can only be collected once, by whoever got it first.
 */
import { Room, validate, type Client } from '@colyseus/core';
import { z } from 'zod';
import { HOME, houseId } from './house.ts';
import { CarState, NetPlayer } from '../src/net/schema.ts';
import { parseAvatar, cleanName } from '../src/avatar/avatar.ts';
import { RIDE_KINDS } from '../src/creatures.ts';
import { MAX_LEVELS, MAX_THINGS, thingKey } from '../src/net/keys.ts';

const COLORS = ['#ff6fae', '#5fb8ff', '#7bd66b', '#ffb020', '#b07bff', '#ff7a59', '#2ec4b6', '#f9d71c'];

const pose = z.object({
  x: z.number().finite().min(-200).max(20000),
  y: z.number().finite().min(-3000).max(6000),
  flip: z.boolean(),
  mode: z.enum(['walk', 'drive', 'inside']),
  frame: z.number().int().min(0).max(1),
  level: z.number().int().min(0).max(MAX_LEVELS - 1).optional(),
  ride: z.number().int().min(0).max(RIDE_KINDS.length).optional(),
  /** Inside the 3D house: metres, and the way they face (radians). */
  inside: z.object({
    x: z.number().finite().min(-50).max(400),
    y: z.number().finite().min(-5).max(20),
    z: z.number().finite().min(-50).max(50),
    yaw: z.number().finite().min(-100).max(100),
  }).optional(),
});
const thing = z.object({ level: z.number().int().min(0).max(MAX_LEVELS - 1), i: z.number().int().min(0).max(MAX_THINGS - 1) });

export class CarRoom extends Room<{ state: CarState }> {
  maxClients = 8;
  /** Poses arrive ~15/s; anything far above that is a broken or hostile client. */
  maxMessagesPerSecond = 40;
  /** Send changes to everyone 20 times a second. */
  patchRate = 50;
  state = new CarState();

  messages = {
    pose: validate(pose, (client: Client, m: z.infer<typeof pose>) => {
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      p.x = Math.round(m.x);
      p.y = Math.round(m.y);
      p.flip = m.flip;
      p.mode = m.mode;
      p.frame = m.frame;
      p.level = m.level ?? 0;
      p.ride = m.ride ?? 0;
      if (m.inside) {
        const r = (n: number) => Math.round(n * 100) / 100;
        p.ix = r(m.inside.x);
        p.iy = r(m.inside.y);
        p.iz = r(m.inside.z);
        p.yaw = r(m.inside.yaw);
      }
    }),
    star: validate(thing, (client: Client, m: z.infer<typeof thing>) => this.markOnce(client, this.state.stars, m)),
    bop: validate(thing, (client: Client, m: z.infer<typeof thing>) => this.markOnce(client, this.state.bops, m)),
    door: validate(thing, (client: Client, m: z.infer<typeof thing>) => this.markOnce(client, this.state.doors, m)),
  };

  /** A shared thing (sparkle, bopped critter, opened door) can only happen once, for everyone. */
  private markOnce(client: Client, map: { get(k: string): boolean | undefined; set(k: string, v: boolean): unknown }, m: { level: number; i: number }) {
    const key = thingKey(m.level, m.i);
    const player = this.state.players.get(client.sessionId);
    if (map.get(key) || !player || player.level !== m.level) return;
    map.set(key, true);
  }

  private house = HOME;
  /** Which house does this visitor's card open? Set by the server at startup (undefined = no valid card). */
  static houseFor: (cookie: string) => string | undefined = () => HOME;

  /** Runs before a room is picked: whatever house the browser asked for is replaced by the one on the card. */
  static async onAuth(_token: string, options: { house?: string }, context: { headers: unknown }) {
    const house = CarRoom.houseFor(new Headers(context.headers as HeadersInit).get('cookie') ?? '');
    if (!house) return false;
    options.house = house;
    return true;
  }

  onJoin(client: Client, options?: { name?: string; avatar?: string; house?: string }) {
    if (options?.house !== this.house) throw new Error('another house'); // asked for a room by its id
    const used = new Set([...this.state.players.values()].map((p) => p.color));
    const p = new NetPlayer();
    const look = parseAvatar(options?.avatar);
    p.name = cleanName(options?.name) || look.name || 'Friend';
    p.avatar = JSON.stringify({ ...look, name: p.name });
    p.color = COLORS.find((c) => !used.has(c)) ?? COLORS[0];
    p.x = 120;
    p.y = 520;
    p.flip = false;
    p.mode = 'walk';
    p.frame = 0;
    p.level = 0;
    p.ride = 0;
    p.ix = p.iy = p.iz = p.yaw = 0;
    this.state.players.set(client.sessionId, p);
  }

  /** iPads drop the connection when the app goes to the background: hold their spot for a bit. */
  onDrop(client: Client) {
    // A drop during join (or a page reload) can't be held: allowReconnection rejects, and an
    // unhandled rejection would kill the whole game server for everyone.
    this.allowReconnection(client, 60).catch(() => this.state.players.delete(client.sessionId));
  }

  onLeave(client: Client) {
    this.state.players.delete(client.sessionId);
  }

  /** Tell everyone the design changed (a friend changed a color in the Studio, say). */
  static notifyDesignChange() {
    for (const room of CarRoom.live) if (room.house === houseId()) room.broadcast('design', {});
  }
  static live = new Set<CarRoom>();
  onCreate(options?: { house?: string }) {
    this.house = options?.house ?? HOME;
    CarRoom.live.add(this);
  }
  onDispose() {
    CarRoom.live.delete(this);
  }
}
