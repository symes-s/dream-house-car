/**
 * What is far behind the level (decision 0023): a crayon sky over the notebook paper, then hills, a line of
 * trees and a row of bushes. The further away, the paler, so the things you jump on always stand out.
 * Only the look being played is kept in memory.
 */
import type Phaser from 'phaser';
import { clump, makeTexture, mix, pen, scribble, type Blob } from './sketch';
import { rng, type Look } from '../theme';

export type OpenLook = Exclude<Look, 'cave' | 'crystal'>;
type Air = { high: string; low: string; far: string; mid: string; near: string };

const AIR: Record<OpenLook, Air> = {
  meadow: { high: '#a9dcf8', low: '#fff3d6', far: '#b5dcc3', mid: '#94cf8f', near: '#77c06c' },
  edge:   { high: '#a8dfe6', low: '#f6f7cf', far: '#a9d8b4', mid: '#7fc384', near: '#5caf63' },
  deep:   { high: '#8fd3c4', low: '#e6f5c4', far: '#8ccaa2', mid: '#5fac7c', near: '#3f9263' },
  ruins:  { high: '#a5d3dd', low: '#f8ecd0', far: '#a3cdc4', mid: '#7db3a4', near: '#5a9585' },
  alien:  { high: '#a48ae8', low: '#ffd3ea', far: '#b39cec', mid: '#8f74d8', near: '#7056c2' },
  desert: { high: '#8fd0e8', low: '#ffe3b0', far: '#f3c49a', mid: '#eaa36c', near: '#e0b264' },
};

const W = 1280;
/** The pictures are this tall and stand on the bottom of the screen. */
export const BACKDROP_H = 560;
export const LAYERS = ['far', 'mid', 'near'] as const;

/** A wavy line that meets itself at both ends. */
const wave = (x: number, seed: number) =>
  Math.sin((x / W) * Math.PI * 2 + seed) * 0.55 + Math.sin((x / W) * Math.PI * 6 + seed * 2.3) * 0.3 + Math.sin((x / W) * Math.PI * 10 + seed * 4.1) * 0.15;

export function drawBackdrop(scene: Phaser.Scene, look: OpenLook) {
  if (scene.textures.exists(`bg-${look}-far`)) return;
  for (const other of Object.keys(AIR)) for (const l of [...LAYERS, 'sky']) if (scene.textures.exists(`bg-${other}-${l}`)) scene.textures.remove(`bg-${other}-${l}`);
  const a = AIR[look];
  const rand = rng(look.length * 977 + 5);

  makeTexture(scene, `bg-${look}-sky`, 640, 960, (_rc, ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, a.high);
    g.addColorStop(0.85, a.low);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // broad strokes from the side of the crayon, wrapping round the sides
    ctx.lineCap = 'round';
    for (let i = 0; i < 90; i++) {
      const x = rand() * w, y = rand() * h, len = 90 + rand() * 190;
      ctx.strokeStyle = rand() < 0.6 ? 'rgba(255,255,255,.13)' : `${a.high}40`;
      ctx.lineWidth = 8 + rand() * 18;
      for (const dx of [-w, 0, w]) { ctx.beginPath(); ctx.moveTo(x + dx, y); ctx.lineTo(x + dx + len, y - len * 0.22); ctx.stroke(); }
    }
    if (look === 'alien') for (let i = 0; i < 40; i++) { ctx.fillStyle = 'rgba(255,250,210,.8)'; ctx.beginPath(); ctx.arc(rand() * w, rand() * h * 0.6, 1 + rand() * 2.4, 0, 7); ctx.fill(); }
  }, { grain: 0.06 });

  /** The mist that lies low between the layers. */
  const mist = (ctx: CanvasRenderingContext2D, from: number, strength: number) => {
    const g = ctx.createLinearGradient(0, from, 0, BACKDROP_H - 60);
    g.addColorStop(0, `${a.low}00`);
    g.addColorStop(1, `${a.low}${Math.round(strength * 255).toString(16).padStart(2, '0')}`);
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, BACKDROP_H);
    ctx.restore();
  };
  const round = (blobs: Blob[]): Blob[] => blobs.flatMap(([x, y, w, h]) => [-W, 0, W].filter((d) => x + d > -w && x + d < W + w).map((d): Blob => [x + d, y, w, h]));

  makeTexture(scene, `bg-${look}-far`, W, BACKDROP_H, (rc, ctx) => {
    for (const [base, size, seed, k] of [[150, 80, 1.2, 0.35], [235, 60, 4, 0]] as const) {
      const fill = mix(a.far, a.low, k);
      const top = (x: number) => base + wave(x, seed) * size;
      ctx.beginPath();
      ctx.moveTo(0, BACKDROP_H);
      for (let x = 0; x <= W; x += 8) ctx.lineTo(x, top(x));
      ctx.lineTo(W, BACKDROP_H);
      ctx.fillStyle = fill;
      ctx.fill();
      // crayon shading that follows the slope, and one soft line along the top
      ctx.lineCap = 'round';
      ctx.strokeStyle = mix(fill, '#ffffff', 0.3);
      for (let i = 0; i < 70; i++) {
        const x = 20 + rand() * (W - 80), y = top(x) + 14 + rand() * 150;
        ctx.lineWidth = 2 + rand() * 4;
        ctx.globalAlpha = 0.35;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 34, y - 16 + (top(x + 34) - top(x))); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = mix(fill, '#3b4a6b', 0.28);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let x = -8; x <= W + 8; x += 8) ctx.lineTo(x, top(x) + (rand() - 0.5) * 1.6);
      ctx.stroke();
    }
    if (look === 'ruins') for (const [x, h] of [[210, 120], [300, 80], [870, 140], [960, 105], [1050, 70]]) {
      rc.rectangle(x, 250 - h, 34, h + 40, pen({ fill: mix(a.far, '#8d9c98', 0.35), fillStyle: 'solid', stroke: mix(a.far, '#3b4a6b', 0.35), strokeWidth: 2 }));
      rc.rectangle(x - 7, 242 - h, 48, 12, pen({ fill: mix(a.far, '#8d9c98', 0.25), fillStyle: 'solid', stroke: mix(a.far, '#3b4a6b', 0.35), strokeWidth: 2 }));
    }
    mist(ctx, 200, 0.75);
  }, { grain: 0.09 });

  makeTexture(scene, `bg-${look}-mid`, W, BACKDROP_H, (rc, ctx) => {
    const ink = mix(a.mid, '#2c3a5c', 0.3), light = mix(a.mid, '#ffffff', 0.32), trunk = mix(a.mid, '#6b4a3a', 0.4);
    ctx.fillStyle = a.mid;
    ctx.fillRect(0, 400, W, BACKDROP_H - 400);
    const n = look === 'meadow' ? 6 : 10;
    if (look === 'desert') for (const [x, w, y] of [[150, 200, 250], [330, 120, 320], [640, 260, 285], [980, 170, 235], [1130, 130, 325]]) { // flat-topped red rocks
      rc.polygon([[x - w / 2 - 26, 440], [x - w / 2 + 6, y + 40], [x - w / 2 + 2, y], [x + w / 2, y + 4], [x + w / 2 - 4, y + 46], [x + w / 2 + 30, 440]], pen({ fill: mix(a.mid, '#c65f3c', 0.22), fillStyle: 'solid', stroke: ink, strokeWidth: 2.2 }));
      for (const d of [26, 58, 96]) if (y + d < 400) rc.line(x - w / 2 + 6, y + d, x + w / 2 - 6, y + d + 4, pen({ stroke: light, strokeWidth: 4 }));
    } else for (let i = 0; i < n; i++) {
      const x = (i + 0.15 + rand() * 0.5) * (W / n), y = 285 + rand() * 70, s = 0.75 + rand() * 0.5;
      for (const dx of [-W, 0, W]) rc.polygon([[x + dx - 9 * s, 430], [x + dx - 6 * s, y], [x + dx + 6 * s, y], [x + dx + 11 * s, 430]], pen({ fill: trunk, fillStyle: 'solid', stroke: ink, strokeWidth: 2, seed: i + 1 }));
      if (look === 'alien' && i % 2) { // giant mushrooms on the skyline
        const cap = mix(a.mid, '#ff8fcf', 0.38);
        for (const dx of [-W, 0, W]) {
          rc.arc(x + dx, y + 14, 150 * s, 120 * s, Math.PI, Math.PI * 2, true, pen({ fill: cap, fillStyle: 'solid', stroke: ink, strokeWidth: 2.5, seed: i + 1 }));
          rc.arc(x + dx, y + 14, 112 * s, 84 * s, Math.PI * 1.1, Math.PI * 1.45, false, pen({ stroke: mix(cap, '#ffffff', 0.45), strokeWidth: 4, seed: i + 1 }));
        }
        continue;
      }
      const b = round([[x - 38 * s, y + 6, 92 * s], [x + 40 * s, y + 4, 96 * s], [x, y - 34 * s, 112 * s], [x + 4 * s, y + 18 * s, 100 * s]]);
      clump(rc, b, mix(a.mid, i % 2 ? a.near : a.far, 0.25), ink, 1.6);
      scribble(rc, b, light);
    }
    const low = round(Array.from({ length: 13 }, (_, i): Blob => [(i + rand() * 0.4) * (W / 13), 412 + rand() * 16, 130, 74]));
    clump(rc, low, a.mid, ink, 1.4);
    ctx.fillStyle = a.mid;
    ctx.fillRect(0, 420, W, BACKDROP_H - 420);
    scribble(rc, low, light);
    mist(ctx, 330, 0.6);
  }, { grain: 0.11 });

  makeTexture(scene, `bg-${look}-near`, W, BACKDROP_H, (rc, ctx) => {
    const ink = mix(a.near, '#22304f', 0.35), light = mix(a.near, '#ffffff', 0.35);
    const b = round(Array.from({ length: 11 }, (_, i): Blob => { const w = 120 + rand() * 90; return [(i + rand() * 0.6) * (W / 11), 486 + rand() * 18, w, w * 0.62]; }));
    clump(rc, b, a.near, ink, 1.8);
    ctx.fillStyle = a.near;
    ctx.fillRect(0, 492, W, BACKDROP_H - 492);
    scribble(rc, b, light, mix(a.near, ink, 0.4));
    mist(ctx, 440, 0.35);
  }, { grain: 0.14 });
}

/** Clouds to drift across the sky. Pale, so nobody tries to stand on them. */
export function drawSkyThings(scene: Phaser.Scene) {
  ([[[60, 62, 90, 52], [112, 44, 100, 74], [168, 60, 96, 56]], [[48, 46, 70, 44], [92, 38, 84, 56]]] as Blob[][]).forEach((b, i) =>
    makeTexture(scene, `sky-cloud-${i}`, 230, 100, (rc) => { clump(rc, b, '#ffffff', '#c6d6ea', 1.4); scribble(rc, b, '#ffffff', '#dfe8f4'); }, { grain: 0.1 }));
}
