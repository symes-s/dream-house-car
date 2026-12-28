/**
 * The polished finish for a room (decision 0021): plank floor, wallpaper over panelling, skirting,
 * real windows with sky, curtains and a warm lamp. Still smooth toy blocks, only better dressed.
 *
 * Everything here is cheap on an iPad: a few big textures, shared and cached, and painted-on soft
 * shadows instead of more lights.
 */
import * as THREE from 'three';
import type { Room } from '../game-config';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shade as mix } from '../inside/pieces.ts';
import { realRoomKey } from '../rooms-known';
import { glossy, roundedBox } from './style';

/** Where a window goes: how far along the wall (a fraction of the room, 0 = the middle) and which long wall (-1 far, 1 near). */
type Spot = [number, -1 | 1];
export type Mood = {
  wall: string; stripe: string; panel: string; trim: string; curtain: string; lamp: string;
  /** The floor's colour, and a second one for checks. */
  plank: string; plank2?: string;
  pattern?: 'stripes' | 'dots' | 'stars' | 'waves' | 'diamonds';
  floor?: 'planks' | 'checks';
  ceiling?: string;
  /** Dark outside, and a dimmer room. */
  night?: boolean;
  /** how warm the lamp is, 0-1 */
  glow: number;
  windows?: Spot[];
  /** Where the hanging lamp is, in metres from the middle. Leave it out where you bounce or something hangs there. */
  lampAt?: [number, number];
  /** The room builds its own walls and floor, this far in from the plain ones. */
  ownWalls?: number;
};

const TWO: Spot[] = [[-0.27, -1], [0.27, -1]];
/** The mood of each room that is built for real. Written-down rooms get one made from their name. */
const MOODS: Record<string, Mood> = {
  blueprint: { wall: '#cfe3f3', stripe: '#bcd6ec', panel: '#f6f1e6', trim: '#fffaf0', plank: '#c98f5a', curtain: '#ffb54d', lamp: '#ffd9a0', glow: 1, windows: TWO, lampAt: [0, -0.6] },
  // the first room you walk into
  lobby: { wall: '#ffe6a8', stripe: '#ffdc8c', panel: '#fff6e0', trim: '#fffaf0', plank: '#c08452', curtain: '#ff7a8a', lamp: '#ffd9a0', glow: 1, windows: [[-0.29, -1], [0.29, -1], [0.29, 1]], lampAt: [0, -1.5] },
  // a candy-striped parlour
  iceCreamShop: { wall: '#ffd3e4', stripe: '#fff3ec', panel: '#c9f2e2', trim: '#fffaf5', plank: '#fff1dc', plank2: '#ffb3cf', floor: 'checks', curtain: '#6fd9b8', lamp: '#ffe0b8', glow: 0.9, windows: [[-0.3, 1], [0.03, 1]], lampAt: [-1.6, 0.4] },
  // a palace at candle time
  chocolatePalace: { wall: '#5a2c1a', stripe: '#4a2314', panel: '#4a2314', trim: '#ffc83a', plank: '#e0b070', curtain: '#d9365e', lamp: '#ffc070', ceiling: '#ffe9cf', glow: 1.3, windows: [[-0.267, -1], [0.267, -1], [0, 1]], lampAt: [0, 0.6], ownWalls: 0.05 },
  // a bright playroom in the clouds
  kidsLounge: { wall: '#c6ecdc', stripe: '#ffffff', pattern: 'dots', panel: '#fff6e0', trim: '#fffaf0', plank: '#e2b277', curtain: '#ff8a7a', lamp: '#fff0c8', glow: 0.7, windows: [[-0.27, 1], [0.27, 1]] },
  // dark, so the machines glow
  arcade: { wall: '#3d3278', stripe: '#7a68d8', pattern: 'stars', panel: '#2c2560', trim: '#5646a8', plank: '#2c2560', curtain: '#ff5fb0', lamp: '#b79aff', ceiling: '#292252', glow: 0.6 },
  // sea colours and wet tiles
  waterpark: { wall: '#a9e4ee', stripe: '#86d3e4', pattern: 'waves', panel: '#e9fbff', trim: '#ffffff', plank: '#c8f1f5', plank2: '#8edbe6', floor: 'checks', curtain: '#ffd23f', lamp: '#e8fbff', glow: 0.6, windows: [[-0.27, 1], [0.27, 1], [0.27, -1]] },
  // a sunny afternoon at the pool
  lazyRiver: { wall: '#bfe8f5', stripe: '#a5dcee', pattern: 'waves', panel: '#f3fcff', trim: '#ffffff', plank: '#ffe9c2', plank2: '#ffd99a', floor: 'checks', curtain: '#ff9f6e', lamp: '#fff3d6', glow: 0.8, windows: TWO },
  // bedtime
  bigBedroom: { wall: '#b9b4ec', stripe: '#fff3b0', pattern: 'stars', panel: '#ece8ff', trim: '#fbf8ff', plank: '#b27a55', curtain: '#6f63cf', lamp: '#ffcf94', ceiling: '#8f88d6', glow: 1.1, windows: [[0.2, -1], [0.13, 1]], lampAt: [-1.2, 2.2] },
  // a dressing room in a smart shop
  doodleMake: { wall: '#f9d5e6', stripe: '#f2bcd6', pattern: 'diamonds', panel: '#fff4f8', trim: '#fffafc', plank: '#fbf3ff', plank2: '#d9c6f5', floor: 'checks', curtain: '#9b7cf0', lamp: '#ffe2c4', glow: 0.8, windows: [[-0.16, -1], [-0.16, 1]] },
  // a sunny garage
  couchMobile: { wall: '#ffd98a', stripe: '#ffcb66', pattern: 'diamonds', panel: '#e9eef7', trim: '#fffdf8', plank: '#d5dbe8', plank2: '#b7c0d4', floor: 'checks', curtain: '#ff5a6e', lamp: '#fff0d0', glow: 0.8, windows: [[-0.2, -1], [-0.2, 1]], lampAt: [-1.6, 0] },
  lift: { wall: '#c5d3e8', stripe: '#b4c5de', panel: '#eef3fb', trim: '#fffdf8', plank: '#a9845f', curtain: '#5b98d6', lamp: '#fff0d0', glow: 0.6 },
  hall: { wall: '#f6e3c5', stripe: '#efd6b0', panel: '#fff8ea', trim: '#fffaf0', plank: '#c08452', curtain: '#6fb8a0', lamp: '#ffd9a0', glow: 0.9, windows: [[0, 1]], lampAt: [0, 0] },
  gallery: { wall: '#dce8cf', stripe: '#cddcba', panel: '#fbf8ea', trim: '#fffaf0', plank: '#c08452', curtain: '#ff9f6e', lamp: '#ffd9a0', glow: 0.9, windows: [[0, 1]], lampAt: [0, 0] },
};
export const LOBBY = MOODS.lobby;

const made = new Map<string, Mood>();
/** A gentle mood for a room somebody named: the same name always gets the same one. */
function moodFromName(name: string): Mood {
  let m = made.get(name);
  if (!m) {
    let n = 0;
    for (const ch of name) n = (n * 31 + ch.charCodeAt(0)) % 3600;
    const h = n / 3600;
    const col = (hue: number, sat: number, light: number) => `#${new THREE.Color().setHSL(hue % 1, sat, light).getHexString()}`;
    m = {
      wall: col(h, 0.55, 0.85), stripe: col(h, 0.5, 0.79), pattern: (['stripes', 'dots', 'waves', 'diamonds'] as const)[n % 4],
      panel: '#fbf6ea', trim: '#fffaf0', plank: '#c98f5a', curtain: col(h + 0.45, 0.6, 0.65), lamp: '#ffd9a0', glow: 0.9, windows: TWO, lampAt: [0, 0],
    };
    made.set(name, m);
  }
  return m;
}
export function moodOf(room: Room): Mood {
  const built = MOODS[realRoomKey(room.id, room.name) ?? ''];
  const m = built ?? moodFromName(room.name), l = room.look; // colours chosen before the room was built for real still win
  if (!l) return m;
  // their own colours (the room sheet, decision 0022)
  return {
    ...m,
    ...(l.wall ? { wall: l.wall, stripe: mix(l.wall, parseInt(l.wall.slice(3, 5), 16) > 110 ? -0.08 : 0.16) } : {}),
    ...(l.floor ? { plank: l.floor, plank2: mix(l.floor, 0.45) } : {}),
    ...(l.pattern ? { pattern: l.pattern } : {}),
    ...(l.tiles !== undefined ? { floor: l.tiles ? 'checks' as const : 'planks' as const, plank2: mix(l.floor ?? m.plank, 0.45) } : {}),
    ...(l.night ? { night: true } : {}),
  };
}

const textures = new Map<string, THREE.CanvasTexture>();
function paint(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  let t = textures.get(key);
  if (!t) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d')!, w, h);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    textures.set(key, t);
  }
  return t;
}
const mats = new Map<string, THREE.Material>();
const keep = <M extends THREE.Material>(key: string, make: () => M): M => {
  if (!mats.has(key)) mats.set(key, make());
  return mats.get(key) as M;
};
const shade = (color: string, by: number) => { const c = new THREE.Color(color); c.offsetHSL(0, 0, by); return `#${c.getHexString()}`; };

/** Planks, two metres of them to a tile. */
const planks = (color: string) => paint(`planks|${color}`, 512, 512, (ctx, w, h) => {
  let s = 5;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const rows = 8, ph = h / rows;
  for (let r = 0; r < rows; r++) {
    const cut = r % 2 ? w * 0.3 : w * 0.75;
    for (const [x0, x1] of [[cut - w, cut], [cut, cut + w]]) {
      ctx.fillStyle = shade(color, (rand() - 0.5) * 0.07);
      ctx.fillRect(x0, r * ph, x1 - x0, ph);
      ctx.strokeStyle = 'rgba(70,35,10,.10)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const y = r * ph + 8 + rand() * (ph - 16);
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.bezierCurveTo(x0 + (x1 - x0) * 0.3, y + 6, x0 + (x1 - x0) * 0.6, y - 6, x1, y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(60,30,10,.38)';
      ctx.fillRect(x1 - 1.5, r * ph, 3, ph);
    }
    ctx.fillStyle = 'rgba(60,30,10,.38)';
    ctx.fillRect(0, r * ph - 1, w, 2.5);
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    ctx.fillRect(0, r * ph + 2, w, 2);
  }
});

const wallpaper = (m: Mood) => paint(`paper|${m.pattern ?? 'stripes'}|${m.wall}|${m.stripe}`, 256, 256, (ctx, w, h) => {
  ctx.fillStyle = m.wall;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = ctx.strokeStyle = m.stripe;
  const dot = (x: number, y: number, r: number) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
  const star = (x: number, y: number, r: number) => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    ctx.closePath();
    ctx.fill();
  };
  switch (m.pattern ?? 'stripes') {
    case 'dots':
      for (const [x, y] of [[64, 64], [192, 192]]) dot(x, y, 17);
      ctx.globalAlpha = 0.55;
      for (const [x, y] of [[192, 64], [64, 192]]) dot(x, y, 9);
      break;
    case 'stars':
      star(58, 62, 20); star(186, 190, 20);
      ctx.globalAlpha = 0.55;
      star(190, 56, 10); star(66, 200, 10); dot(124, 126, 4); dot(12, 128, 4);
      break;
    case 'waves':
      ctx.lineWidth = 10;
      for (let y = 32; y < h; y += 64) {
        ctx.beginPath();
        for (let x = -8; x <= w + 8; x += 8) ctx.lineTo(x, y + Math.sin((x / w) * Math.PI * 4) * 11);
        ctx.stroke();
      }
      break;
    case 'diamonds':
      for (const [x, y] of [[64, 64], [192, 64], [64, 192], [192, 192]]) { ctx.beginPath(); ctx.moveTo(x, y - 44); ctx.lineTo(x + 32, y); ctx.lineTo(x, y + 44); ctx.lineTo(x - 32, y); ctx.fill(); }
      break;
    default:
      ctx.fillRect(0, 0, w / 4, h);
      ctx.fillRect(w / 2, 0, w / 4, h);
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      for (const [x, y] of [[w * 0.375, h * 0.25], [w * 0.875, h * 0.75]]) for (let i = 0; i < 4; i++) dot(x + Math.cos((i * Math.PI) / 2) * 7, y + Math.sin((i * Math.PI) / 2) * 7, 6);
  }
});

/** Shiny square tiles, two colours. */
const checks = (a: string, b: string) => paint(`checks|${a}|${b}`, 256, 256, (ctx, w) => {
  const k = w / 2;
  for (let i = 0; i < 4; i++) {
    const x = (i % 2) * k, y = Math.floor(i / 2) * k;
    ctx.fillStyle = (i % 2) === Math.floor(i / 2) ? a : b;
    ctx.fillRect(x, y, k, k);
    ctx.strokeStyle = 'rgba(60,50,80,.14)';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, k, k);
    ctx.strokeStyle = 'rgba(255,255,255,.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 4, y + 4, k - 8, k - 8);
  }
});

/** What is outside: sky, soft clouds, round hills. */
const sky = () => paint('sky', 512, 384, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#5db7f5');
  g.addColorStop(0.75, '#d3f0ff');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const blob = (x: number, y: number, r: number, c: string) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
  blob(420, 70, 34, '#fff3b8');
  for (const [x, y, k] of [[110, 90, 1], [300, 140, 0.75], [470, 180, 0.6]]) for (const [dx, dy, r] of [[-34, 6, 22], [0, -6, 32], [36, 6, 24], [0, 12, 26]]) blob(x + dx * k, y + dy * k, r * k, 'rgba(255,255,255,.92)');
  blob(90, 470, 190, '#8fd07a');
  blob(400, 500, 220, '#74bf68');
  blob(250, 520, 180, '#a3dc86');
});

/** The same hills, asleep. */
const nightSky = () => paint('night', 512, 384, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#131a4a');
  g.addColorStop(1, '#4a4f9c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const blob = (x: number, y: number, r: number, c: string) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
  for (let i = 0; i < 46; i++) blob((i * 137) % w, (i * 71) % 250, 1.4 + (i % 4), i % 3 ? '#ffffff' : '#ffe9a8');
  blob(410, 84, 40, '#fff6cf');
  blob(394, 72, 36, '#1e2558');
  blob(90, 470, 190, '#2c5a55');
  blob(400, 500, 220, '#244a4c');
  blob(250, 520, 180, '#37695c');
});

/** The painted-on soft shadow that makes furniture sit on the floor. */
const softSpot = () => paint('spot', 128, 128, (ctx) => {
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
  g.addColorStop(0, 'rgba(40,20,10,.55)');
  g.addColorStop(0.6, 'rgba(40,20,10,.25)');
  g.addColorStop(1, 'rgba(40,20,10,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
});

export function groundShadow(group: THREE.Object3D, x: number, z: number, w: number, d: number, y = 0.045) {
  const m = new THREE.Mesh(keepGeo('spot', () => new THREE.PlaneGeometry(1, 1)), keep('spot', () => new THREE.MeshBasicMaterial({ map: softSpot(), transparent: true, depthWrite: false })));
  m.scale.set(w * 1.45, d * 1.45, 1);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  group.add(m);
}

/** A flat face with a texture that repeats every so many metres. */
function face(group: THREE.Object3D, w: number, h: number, map: THREE.CanvasTexture, metres: number, key: string) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / metres, (uv.getY(i) * h) / metres);
  const mesh = new THREE.Mesh(g, keep(key, () => new THREE.MeshStandardMaterial({ map, roughness: 0.75, envMapIntensity: 0.6 })));
  group.add(mesh);
  return mesh;
}

/** Many still blocks drawn as one mesh per material: a dressed room costs a handful of draws, not a hundred. */
export class Batch {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(geo: THREE.BufferGeometry, mat: THREE.Material, at: THREE.Matrix4) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(at);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat)!.push(g);
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) {
    this.add(roundedBox(w, h, d), mat, new THREE.Matrix4().makeTranslation(x, y + h / 2, z));
  }
  into(group: THREE.Object3D, shadows = false) {
    for (const [mat, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), mat);
      for (const g of list) g.dispose();
      mesh.userData.noShadow = !shadows;
      group.add(mesh);
    }
  }
}

/**
 * Dress a room's bare walls and floor. The house has already built the blocks behind them.
 * `behind`/`ahead`: is there a doorway in the wall you come in through, and in the far one?
 * `posters`: a window makes way for a poster hung over it (x from the middle of the room).
 */
export function finishRoom(group: THREE.Object3D, m: Mood, cx: number, w: number, H: number, doorway: { behind: boolean; ahead: boolean }, posters: { x: number; near: boolean; half: number }[] = []) {
  const trim = glossy(m.trim, 'soft'), panel = glossy(m.panel, 'soft');
  const batch = new Batch();
  const box = batch.box.bind(batch);
  box(w - 0.2, 0.04, w - 0.2, cx, H - 0.05, 0, glossy(m.ceiling ?? m.trim, 'soft'));

  const paper = wallpaper(m), key = `wall|${m.pattern}|${m.wall}|${m.stripe}`;
  const RAIL = 1.05;
  if (!m.ownWalls) {
    const tiled = m.floor === 'checks';
    const map = tiled ? checks(m.plank, m.plank2 ?? m.plank) : planks(m.plank);
    const floor = face(group, w - 0.2, w - 0.2, map, tiled ? 1.6 : 2, `floor|${m.plank}|${m.plank2}`);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(cx, 0.03, 0);
    // the two long walls are the outside of the car: they have the windows
    for (const side of [-1, 1]) {
      const z = side * (w / 2 - 0.115);
      const p = face(group, w - 0.2, H - RAIL, paper, 1.6, key);
      p.position.set(cx, RAIL + (H - RAIL) / 2, z);
      p.rotation.y = side < 0 ? 0 : Math.PI;
      box(w - 0.2, RAIL, 0.05, cx, 0, z, panel);
      box(w - 0.2, 0.09, 0.12, cx, RAIL - 0.04, z, trim);
      box(w - 0.2, 0.22, 0.12, cx, 0, z, trim);
      box(w - 0.2, 0.16, 0.16, cx, H - 0.2, z, trim);
      const n = Math.max(2, Math.floor(w / 1.4));
      for (let i = 0; i < n; i++) box((w - 0.4) / n - 0.24, RAIL - 0.5, 0.05, cx - w / 2 + 0.2 + ((i + 0.5) * (w - 0.4)) / n, 0.32, z - side * 0.03, trim);
    }
  }
  // the two end walls: the same, either side of the doorway (the last room of a row has one closed end)
  for (const end of [-1, 1]) {
    const x = cx + end * (w / 2 - 0.115);
    const open = end < 0 ? doorway.behind : doorway.ahead;
    if (open && end > 0) { // this side of the next room's door frame
      for (const side of [-1, 1]) box(0.12 + (m.ownWalls ?? 0) * 2, 2.75, 0.16, x, 0, side * 1.1, trim);
      box(0.12 + (m.ownWalls ?? 0) * 2, 0.16, 2.36, x, 2.6, 0, trim);
    }
    if (m.ownWalls) continue;
    const len = open ? (w - 2.56) / 2 : w - 0.2;
    if (open) {
      const over = face(group, 2.6, H - 2.76, paper, 1.6, key);
      over.position.set(x, 2.76 + (H - 2.76) / 2, 0);
      over.rotation.y = -end * (Math.PI / 2);
    }
    for (const side of open ? [-1, 1] : [0]) {
      const z = side * (1.18 + len / 2);
      const p = face(group, len, H - RAIL, paper, 1.6, key);
      p.position.set(x, RAIL + (H - RAIL) / 2, z);
      p.rotation.y = -end * (Math.PI / 2);
      box(0.05, RAIL, len, x, 0, z, panel);
      box(0.12, 0.09, len, x, RAIL - 0.04, z, trim);
      box(0.12, 0.22, len, x, 0, z, trim);
    }
    box(0.16, 0.16, w - 0.2, x, H - 0.2, 0, trim);
  }

  // windows: a narrow room has space for one on each wall that has any
  const narrow = w < 7.5;
  const spots = narrow ? [...new Set((m.windows ?? []).map(([, side]) => side))].map((side): Spot => [0, side]) : m.windows ?? [];
  const wide = m.ownWalls ? 1.7 : Math.min(2.2, w - 1.9);
  for (const [at, side] of spots) {
    if (posters.some((p) => p.near === side > 0 && Math.abs(p.x - at * w) < p.half + wide / 2 + 0.25)) continue;
    windowOn(group, batch, m, cx + at * w, side * (w / 2 - (m.ownWalls ?? 0)), side, wide);
  }
  batch.into(group);
  if (m.lampAt) hangingLamp(group, m, cx + m.lampAt[0], 2.95, m.lampAt[1], H);
}

/** A window you can see out of, on a long wall (`side` -1 = the far wall, 1 = the near one). */
function windowOn(group: THREE.Object3D, batch: Batch, m: Mood, x: number, wallZ: number, side: -1 | 1, w: number, h = 1.7) {
  const at = new THREE.Matrix4().makeRotationY(side < 0 ? 0 : Math.PI).setPosition(x, 2.25, wallZ - side * 0.13);
  const view = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m.night ? keep('night', () => new THREE.MeshBasicMaterial({ map: nightSky(), toneMapped: false })) : keep('sky', () => new THREE.MeshBasicMaterial({ map: sky(), toneMapped: false })));
  view.position.set(x, 2.25, wallZ - side * 0.16);
  view.rotation.y = side < 0 ? 0 : Math.PI;
  group.add(view);
  const white = glossy(m.trim, 'soft'), cloth = glossy(m.curtain, 'soft');
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material, local: THREE.Matrix4) => batch.add(geo, mat, local.premultiply(at));
  const bar = (bw: number, bh: number, bd: number, bx: number, by: number, bz: number) => part(roundedBox(bw, bh, bd), white, new THREE.Matrix4().makeTranslation(bx, by, bz));
  bar(w + 0.24, 0.14, 0.16, 0, h / 2 + 0.05, 0.06);
  bar(0.14, h + 0.1, 0.16, -w / 2 - 0.05, 0, 0.06);
  bar(0.14, h + 0.1, 0.16, w / 2 + 0.05, 0, 0.06);
  bar(w + 0.5, 0.1, 0.34, 0, -h / 2 - 0.06, 0.14); // the sill
  bar(0.06, h, 0.08, 0, 0, 0.05);
  bar(w, 0.06, 0.08, 0, 0.12, 0.05);
  // curtains: soft folds, held open
  const fold = keepGeo('fold', () => new THREE.CapsuleGeometry(0.085, 1.75, 4, 10));
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) part(fold, cloth, new THREE.Matrix4().makeTranslation(s * (w / 2 + 0.08 + i * 0.125), -0.05, 0.2 + (i % 2) * 0.05));
  const rod = keepGeo('rod', () => new THREE.CylinderGeometry(0.035, 0.035, 1, 12).rotateZ(Math.PI / 2));
  part(rod, glossy('#b98a4a'), new THREE.Matrix4().makeScale(w + 1.5, 1, 1).setPosition(0, h / 2 + 0.24, 0.22));
  if (m.night) return;
  // the patch of sun it throws on the floor
  const patch = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.1, 2.4), keep('sunpatch', () => new THREE.MeshBasicMaterial({ color: '#fff0b8', map: softLight(), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })));
  patch.rotation.x = -Math.PI / 2;
  patch.position.set(x, 0.066, wallZ - side * 1.9);
  group.add(patch);
}

const softLight = () => paint('softlight', 128, 128, (ctx) => {
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,.8)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
});

const geos = new Map<string, THREE.BufferGeometry>();
/** Geometry shared between rebuilds (the house must not throw it away). */
export function keepGeo<G extends THREE.BufferGeometry>(key: string, make: () => G): G {
  if (!geos.has(key)) { const g = make(); g.userData.shared = true; geos.set(key, g); }
  return geos.get(key) as G;
}

/** A hanging lamp with a soft halo. The house's one moving lamp light (Inside3D) shines from it. */
function hangingLamp(group: THREE.Object3D, m: Mood, x: number, y: number, z: number, H: number) {
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, H - y, 8), glossy('#4a3a2a', 'soft'));
  cord.position.set(x, (H + y) / 2, z);
  const hood = new THREE.Mesh(keepGeo('hood', () => new THREE.LatheGeometry([[0.05, 0.3], [0.12, 0.28], [0.3, 0.14], [0.42, 0], [0.4, 0], [0.28, 0.12], [0.1, 0.25]].map(([a, b]) => new THREE.Vector2(a, b)), 28)), glossy(m.curtain));
  hood.position.set(x, y, z);
  const bulb = new THREE.Mesh(keepGeo('bulb', () => new THREE.SphereGeometry(0.13, 16, 12)), keep(`bulb|${m.lamp}`, () => new THREE.MeshBasicMaterial({ color: m.lamp, toneMapped: false })));
  bulb.position.set(x, y + 0.02, z);
  const halo = new THREE.Sprite(keep(`halo|${m.lamp}`, () => new THREE.SpriteMaterial({ map: softLight(), color: m.lamp, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })));
  halo.position.copy(bulb.position);
  halo.scale.setScalar(1.5);
  for (const o of [cord, hood, bulb]) o.userData.noShadow = true;
  group.add(cord, hood, bulb, halo);
}
