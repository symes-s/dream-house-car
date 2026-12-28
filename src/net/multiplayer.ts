/**
 * Playing together: joins the shared Dream House Car room (Colyseus) and reports
 * friends coming and going, where they are, and which sparkles are gone.
 * If the server can't be reached, the game simply stays single-player.
 */
import { Client, Callbacks, type Room } from '@colyseus/sdk';
import { CarState, type InsidePose, type NetPlayer, type PoseMessage } from './schema';
import { parseThingKey } from './keys';
import { parseAvatar, type Avatar } from '../avatar/avatar';
import { loadAvatar } from '../avatar/store';

export type Friend = { name: string; color: string; x: number; y: number; flip: boolean; mode: string; frame: number; level: number; ride: number; avatar: Avatar; inside: InsidePose };

export type Handlers = {
  friendJoined(id: string, f: Friend): void;
  friendMoved(id: string, f: Friend): void;
  friendLeft(id: string): void;
  /** A shared thing happened on some level (key "level:index"). The scene ignores other levels. */
  starGone(level: number, i: number, before: boolean): void;
  critterBopped(level: number, i: number, before: boolean): void;
  doorOpened(level: number, i: number, before: boolean): void;
  designChanged(): void;
};

/** Name from the avatar page (or the Studio), or ?name= for testing two tabs. */
export function myName(): string {
  return new URLSearchParams(location.search).get('name') || loadAvatar().name || 'Friend';
}

const plain = (p: NetPlayer): Friend => ({
  name: p.name, color: p.color, x: p.x, y: p.y, flip: p.flip, mode: p.mode, frame: p.frame, level: p.level ?? 0, ride: p.ride ?? 0, avatar: parseAvatar(p.avatar),
  inside: { x: p.ix ?? 0, y: p.iy ?? 0, z: p.iz ?? 0, yaw: p.yaw ?? 0 },
});

export class Multiplayer {
  private room?: Room<any, CarState>;
  private last = '';
  /** Everything shared that has already happened, so a new level can catch up. */
  readonly gone = { stars: new Set<string>(), bops: new Set<string>(), doors: new Set<string>() };

  constructor(private on: Handlers) {}

  get connected() {
    return !!this.room;
  }
  get mySessionId() {
    return this.room?.sessionId;
  }

  async connect(name: string) {
    try {
      const client = new Client(`${location.origin}/colyseus`);
      const room = await client.joinOrCreate('car', { name, avatar: JSON.stringify(loadAvatar()) }, CarState);
      this.room = room;
      const cb = Callbacks.get<CarState>(room);
      cb.onAdd('players', (p: NetPlayer, id: string) => {
        if (id === room.sessionId) return;
        this.on.friendJoined(id, plain(p));
        cb.onChange(p, () => this.on.friendMoved(id, plain(p)));
      });
      cb.onRemove('players', (_p: NetPlayer, id: string) => this.on.friendLeft(id));
      // the first thing the server sends is everything that already happened: no fuss about that
      let before = true;
      room.onStateChange.once(() => { before = false; });
      const watch = (name: 'stars' | 'bops' | 'doors', set: Set<string>, fire: (level: number, i: number, before: boolean) => void) =>
        cb.onAdd(name, (_v: boolean, key: string) => {
          set.add(key);
          const k = parseThingKey(key);
          if (k) fire(k.level, k.i, before);
        });
      watch('stars', this.gone.stars, (l, i, b) => this.on.starGone(l, i, b));
      watch('bops', this.gone.bops, (l, i, b) => this.on.critterBopped(l, i, b));
      watch('doors', this.gone.doors, (l, i, b) => this.on.doorOpened(l, i, b));
      room.onMessage('design', () => this.on.designChanged());
      room.onLeave(() => (this.room = undefined));
    } catch (e) {
      console.info('[multiplayer] playing solo:', (e as Error).message);
    }
  }

  /** Called every frame; only sends when something changed, at most ~15 times a second. */
  private lastSent = 0;
  sendPose(pose: PoseMessage) {
    if (!this.room) return;
    const now = performance.now();
    if (now - this.lastSent < 66) return;
    const i = pose.inside;
    const at = i ? `${i.x.toFixed(2)},${i.y.toFixed(2)},${i.z.toFixed(2)},${i.yaw.toFixed(2)}` : '';
    const key = `${Math.round(pose.x)},${Math.round(pose.y)},${pose.flip},${pose.mode},${pose.frame},${pose.level ?? 0},${pose.ride ?? 0},${at}`;
    if (key === this.last) return;
    this.last = key;
    this.lastSent = now;
    this.room.send('pose', pose);
  }

  collectStar(level: number, i: number) {
    this.room?.send('star', { level, i });
  }
  bopCritter(level: number, i: number) {
    this.room?.send('bop', { level, i });
  }
  openDoor(level: number, i: number) {
    this.room?.send('door', { level, i });
  }
}
