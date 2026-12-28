import type Phaser from 'phaser';
import { clump, makeTexture, pen } from './sketch';

/**
 * Lava and falling water (decision 0038). Each picture repeats across, so pools join up and can flow.
 * `src/scenes/liquids.ts` moves them. Placeholders until the kids draw their own.
 */
export const LAVA_H = 100;
const W = 400;

export function drawLiquids(scene: Phaser.Scene) {
  const wave = (ctx: CanvasRenderingContext2D, y: number, h: number, k: number, turn: number, x0 = 0) => {
    for (let x = x0; x <= W; x += 4) ctx.lineTo(x, y + Math.sin((x / W) * Math.PI * 2 * k + turn) * h + Math.sin((x / W) * Math.PI * 2 * (k + 3) + turn * 2) * h * 0.35);
  };
  const band = (ctx: CanvasRenderingContext2D, y: number, h: number, k: number, turn: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.moveTo(0, LAVA_H);
    wave(ctx, y, h, k, turn);
    ctx.lineTo(W, LAVA_H); ctx.fill();
  };
  // the last rows stay empty: a picture that repeats lets its bottom peep out over its top
  const hem = (ctx: CanvasRenderingContext2D) => ctx.clearRect(0, LAVA_H - 6, W, 6);
  // behind: darker and slower
  makeTexture(scene, 'lava-back', W, LAVA_H, (_rc, ctx) => {
    band(ctx, 11, 5, 3, 1.2, '#8f1a10');
    band(ctx, 15, 5, 3, 1.2, '#d9481c');
    band(ctx, 30, 4, 2, 0.4, '#b92c12');
    hem(ctx);
  }, { grain: 0.18 });
  // in front: a bright skin, then deeper and redder, with hot swirls and dark crust floating on top
  makeTexture(scene, 'lava-front', W, LAVA_H, (rc, ctx) => {
    band(ctx, 14, 5, 4, 0, '#a3200f');
    band(ctx, 17.5, 5, 4, 0, '#fff0a0');
    band(ctx, 22, 5, 4, 0, '#ffc93a');
    band(ctx, 29, 5, 4, 0.2, '#ff9628');
    band(ctx, 41, 5, 3, 0.9, '#fb6a22');
    band(ctx, 58, 4, 3, 2, '#e4431a');
    band(ctx, 78, 4, 2, 1, '#bd2c14');
    const around = (x: number, r: number, draw: (x: number) => void) => { for (const dx of [-W, 0, W]) if (x + dx > -r && x + dx < W + r) draw(x + dx); };
    ctx.lineCap = 'round';
    for (const [x, y, l, c, t] of [[30, 38, 54, '#ffd65a', 4], [150, 34, 70, '#ffe27a', 3.5], [262, 40, 48, '#ffd65a', 4], [345, 35, 60, '#ffe27a', 3], [90, 54, 60, '#ff9d3a', 4], [210, 60, 74, '#ff9d3a', 4], [318, 56, 50, '#ff9d3a', 4], [40, 74, 64, '#f26426', 4], [170, 82, 58, '#f26426', 4], [290, 76, 70, '#f26426', 4]] as [number, number, number, string, number][]) {
      around(x, 90, (q) => { ctx.strokeStyle = c; ctx.lineWidth = t; ctx.beginPath(); ctx.moveTo(q, y); ctx.bezierCurveTo(q + l * 0.3, y - 7, q + l * 0.6, y + 8, q + l, y - 1); ctx.stroke(); });
    }
    for (const [x, y, w, h] of [[70, 33, 44, 11], [196, 36, 30, 9], [300, 31, 52, 12], [130, 64, 36, 10], [372, 62, 40, 11]]) {
      around(x, 40, (q) => {
        rc.ellipse(q, y + 2.5, w + 7, h + 6, pen({ fill: '#ffd24a', fillStyle: 'solid', stroke: 'none', roughness: 0.6, seed: x + 1 }));
        rc.ellipse(q, y, w, h, pen({ fill: '#7a2a1c', fillStyle: 'solid', stroke: '#551509', strokeWidth: 1.6, roughness: 0.9, seed: x + 1 }));
      });
    }
    hem(ctx);
  }, { grain: 0.16 });
  makeTexture(scene, 'lava-bubble', 48, 40, (rc) => {
    rc.path('M 5 36 C 3 14 14 5 24 5 C 34 5 45 14 43 36 Z', pen({ fill: '#ffb52e', fillStyle: 'solid', stroke: '#c93410', strokeWidth: 2, roughness: 0.6, bowing: 0.6 }));
    rc.path('M 13 24 C 13 16 17 12 22 11', pen({ stroke: '#fff6c4', strokeWidth: 3.4, roughness: 0.5 }));
  });
  makeTexture(scene, 'lava-drop', 20, 20, (rc) => { rc.circle(10, 10, 14, pen({ fill: '#ffb52e', fillStyle: 'solid', stroke: '#c93410', strokeWidth: 1.8, roughness: 0.6 })); });
  makeTexture(scene, 'ember', 12, 12, (_rc, ctx) => { ctx.fillStyle = '#ff8a2a'; ctx.beginPath(); ctx.arc(6, 6, 4.5, 0, 7); ctx.fill(); ctx.fillStyle = '#fff1a8'; ctx.beginPath(); ctx.arc(6, 6, 2.3, 0, 7); ctx.fill(); });

  // ---------- a waterfall: a soft sheet, and quicker streaks over it ----------
  const down = (ctx: CanvasRenderingContext2D, x: number, y: number, l: number, w: number, c: string) => {
    ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'round';
    for (const dy of [-200, 0, 200]) { ctx.beginPath(); ctx.moveTo(x, y + dy); ctx.quadraticCurveTo(x + 3, y + dy + l / 2, x, y + dy + l); ctx.stroke(); }
  };
  makeTexture(scene, 'fall-sheet', 132, 200, (_rc, ctx) => {
    const side = (y: number) => 9 + Math.sin((y / 200) * Math.PI * 2) * 3 + Math.sin((y / 200) * Math.PI * 6) * 1.6;
    const shape = (inset: number, fill: string) => {
      ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(side(0) + inset, 0);
      for (let y = 0; y <= 200; y += 4) ctx.lineTo(side(y) + inset, y);
      for (let y = 200; y >= 0; y -= 4) ctx.lineTo(132 - side(y + 70) - inset, y);
      ctx.fill();
    };
    shape(-3, '#4b96d6'); shape(0, '#a9e2ff'); shape(8, '#7ecbf8');
    for (const [x, y, l, w, c] of [[34, 20, 110, 11, '#93d7fc'], [62, 120, 120, 14, '#6dbdf2'], [92, 40, 90, 11, '#93d7fc'], [48, 150, 80, 8, '#5fb0ea'], [104, 130, 90, 8, '#6dbdf2']] as [number, number, number, number, string][]) down(ctx, x, y, l, w, c);
  }, { grain: 0.14 });
  makeTexture(scene, 'fall-streaks', 132, 200, (_rc, ctx) => {
    for (const [x, y, l, w] of [[24, 10, 70, 4], [40, 90, 60, 5.5], [57, 30, 40, 3.5], [70, 130, 66, 5], [86, 60, 50, 4], [101, 0, 74, 5], [112, 110, 44, 3.5], [30, 150, 36, 3]]) down(ctx, x, y, l, w, 'rgba(255,255,255,.92)');
  });
  makeTexture(scene, 'fall-foam', 90, 56, (rc) => { clump(rc, [[24, 34, 34], [46, 26, 42], [68, 34, 34], [46, 40, 66, 24]], '#f7fcff', '#7db9e4', 1.6); });
  makeTexture(scene, 'fall-pool', 260, 46, (rc) => {
    rc.ellipse(130, 24, 246, 38, pen({ fill: '#7ecbf8', fillStyle: 'solid', stroke: '#4b96d6', strokeWidth: 2.4, roughness: 0.8 }));
    for (const w of [200, 140]) rc.ellipse(130, 23, w, w * 0.14, pen({ stroke: '#e9f8ff', strokeWidth: 2.4, roughness: 0.9 }));
  }, { grain: 0.14 });
}
