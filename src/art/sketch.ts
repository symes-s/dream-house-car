import rough from 'roughjs';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import type Phaser from 'phaser';
import { config } from '../game-config';

export type DrawFn = (rc: RoughCanvas, ctx: CanvasRenderingContext2D, w: number, h: number) => void;

/** Shared crayon-ish defaults for every rough.js shape. */
export const pen = (extra: Record<string, unknown> = {}) => ({
  roughness: config.roughness,
  bowing: 1.5,
  strokeWidth: 3,
  stroke: '#333',
  fillStyle: 'hachure', // scribbly crayon fill; try 'cross-hatch', 'zigzag', 'solid'
  hachureGap: 6,
  fillWeight: 2.5,
  ...extra,
});

/** Mix two #rrggbb colours: 0 is all `a`, 1 is all `b`. */
export function mix(a: string, b: string, t: number): string {
  const at = (hex: string, s: number) => (parseInt(hex.slice(1), 16) >> s) & 255;
  return `#${[16, 8, 0].map((s) => Math.round(at(a, s) + (at(b, s) - at(a, s)) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** The last touch on a drawing (decision 0023). `grain`: how much paper shows through the crayon. `shade`: light on top, shadow below. `sticker`: a cream rim, in pixels, so it stands out. */
export type Finish = { grain?: number; shade?: number; sticker?: number };

let toothTile: HTMLCanvasElement | undefined;
/** The tooth of the paper: little specks and slanted streaks where the crayon skipped. Wraps on every side. */
function tooth(): HTMLCanvasElement {
  if (toothTile) return toothTile;
  const S = 200;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  let n = 77;
  const rand = () => ((n = (n * 16807) % 2147483647) / 2147483647);
  ctx.lineCap = 'round';
  for (let i = 0; i < 1500; i++) {
    const x = rand() * S, y = rand() * S, len = 1 + rand() * 7;
    ctx.strokeStyle = rand() < 0.62 ? `rgba(255,255,255,${0.35 + rand() * 0.65})` : `rgba(40,30,60,${0.2 + rand() * 0.45})`;
    ctx.lineWidth = 0.6 + rand() * 1.1;
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
      if (x + dx < -10 || x + dx > S + 10 || y + dy < -10 || y + dy > S + 10) continue;
      ctx.beginPath();
      ctx.moveTo(x + dx, y + dy);
      ctx.lineTo(x + dx + len, y + dy - len * 0.8);
      ctx.stroke();
    }
  }
  return (toothTile = c);
}

export function finish(canvas: HTMLCanvasElement, { grain = 0.2, shade = 0, sticker = 0 }: Finish) {
  const ctx = canvas.getContext('2d')!;
  const { width: w, height: h } = canvas;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-atop'; // only where something is drawn
  if (shade) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, `rgba(255,255,255,${shade})`);
    g.addColorStop(0.45, 'rgba(255,255,255,0)');
    g.addColorStop(0.55, 'rgba(50,30,90,0)');
    g.addColorStop(1, `rgba(50,30,90,${shade})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  if (grain) {
    ctx.globalAlpha = grain;
    ctx.fillStyle = ctx.createPattern(tooth(), 'repeat')!;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
  }
  if (sticker) {
    const shape = document.createElement('canvas');
    shape.width = w;
    shape.height = h;
    const s = shape.getContext('2d')!;
    s.drawImage(canvas, 0, 0);
    s.globalCompositeOperation = 'source-in';
    s.fillStyle = '#fffdf0';
    s.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-over';
    for (let i = 0; i < 12; i++) ctx.drawImage(shape, Math.cos((i / 6) * Math.PI) * sticker, Math.sin((i / 6) * Math.PI) * sticker);
  }
  ctx.restore();
  return canvas;
}

/** Draw something with rough.js onto a canvas and register it as a Phaser texture. */
export function makeTexture(scene: Phaser.Scene, key: string, w: number, h: number, draw: DrawFn, last: Finish = {}) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(rough.canvas(canvas), ctx, w, h);
  finish(canvas, last);
  scene.textures.addCanvas(key, canvas);
  return key;
}

/** Round shapes that grow into one: a single ink line round the outside, none where they overlap. */
export type Blob = [x: number, y: number, w: number, h?: number];
export function clump(rc: RoughCanvas, blobs: Blob[], fill: string, ink: string, line = 3) {
  const solid = (extra: Record<string, unknown>) => pen({ fill, fillStyle: 'solid', roughness: 1.1, ...extra });
  blobs.forEach(([x, y, w, h = w], i) => rc.ellipse(x, y, w, h, solid({ fill: ink, stroke: ink, strokeWidth: line * 1.6, seed: i + 1 })));
  blobs.forEach(([x, y, w, h = w], i) => rc.ellipse(x, y, w, h, solid({ stroke: fill, strokeWidth: 0.6, seed: i + 1 })));
}

/** Scribbled crayon light on the upper left of each blob, and shadow on the lower right. */
export function scribble(rc: RoughCanvas, blobs: Blob[], light: string, dark?: string) {
  for (const [x, y, w, h = w] of blobs) {
    const o = { roughness: 1.4, strokeWidth: Math.max(1.5, w * 0.03) };
    for (const k of [0.74, 0.56]) rc.arc(x, y, w * k, h * k, Math.PI * 1.05, Math.PI * 1.5, false, pen({ ...o, stroke: light }));
    if (dark) rc.arc(x, y, w * 0.78, h * 0.78, Math.PI * 0.1, Math.PI * 0.45, false, pen({ ...o, stroke: dark }));
  }
}

/** Same idea but returns a raw canvas (used for three.js textures). */
export function makeCanvas(w: number, h: number, draw: DrawFn) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(rough.canvas(canvas), canvas.getContext('2d')!, w, h);
  return canvas;
}
