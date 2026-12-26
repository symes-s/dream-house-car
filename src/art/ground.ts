/**
 * What you stand on (decision 0023): ground that joins up instead of a row of boxes, torn edges at the holes,
 * tufts and flowers along the top, and the floating platforms. Sizes are the same as ever: hit boxes depend on them.
 */
import type Phaser from 'phaser';
import { clump, makeTexture, mix, pen, scribble, type Blob } from './sketch';
import { rng } from '../theme';
import type { OpenLook } from './backdrop';

export type Palette = { top: string; topEdge: string; soil: string; plat: string; platEdge: string };

export const PALETTE: Record<OpenLook, Palette> = {
  meadow: { top: '#7fd35f', topEdge: '#3f8a35', soil: '#c79a68', plat: '#ffffff', platEdge: '#7aa7d9' },
  edge:   { top: '#6fcf5a', topEdge: '#35803a', soil: '#b9895c', plat: '#c89a62', platEdge: '#7a5430' },
  deep:   { top: '#3db458', topEdge: '#1d6e34', soil: '#8a6044', plat: '#52c96c', platEdge: '#1d6e34' },
  ruins:  { top: '#74c283', topEdge: '#3d7a50', soil: '#a3b0a5', plat: '#bcc8ba', platEdge: '#5a6c5e' },
  alien:  { top: '#4de2c5', topEdge: '#2f8f94', soil: '#5a4596', plat: '#ff8cc4', platEdge: '#8a2f78' },
  desert: { top: '#f7cf7e', topEdge: '#b4763a', soil: '#d9925a', plat: '#c4b6a8', platEdge: '#5b4336' },
};
export const GROUND_VARIANTS = 3;
export const TUFTS = 4;

const W = 200, H = 80, TAU = Math.PI * 2;
/** The bottom of the grass: droopy, and the same at both ends so blocks join. */
const fringe = (x: number) => 25 + Math.sin((x / W) * TAU * 3 + 1) * 3 + Math.sin((x / W) * TAU * 5) * 2.5 + Math.max(0, Math.sin((x / W) * TAU * 2 + 0.6)) * 5;
const crown = (x: number) => 7 + Math.sin((x / W) * TAU * 4) * 0.9;

/** One stretch of ground: soil, stones and grass between two x positions of the same picture. */
function earth(ctx: CanvasRenderingContext2D, p: Palette, x0: number, x1: number) {
  const run = (f: (x: number) => number) => { for (let x = x0; x <= x1; x += 2) ctx.lineTo(x, f(x)); };
  ctx.fillStyle = p.soil;
  ctx.fillRect(x0, 12, x1 - x0, H - 12);
  ctx.fillStyle = mix(p.soil, '#3a2540', 0.16); // deeper down it is darker
  ctx.beginPath(); ctx.moveTo(x0, H); run((x) => 58 + Math.sin((x / W) * TAU * 2 + 2) * 4); ctx.lineTo(x1, H); ctx.fill();
  ctx.fillStyle = mix(p.soil, '#3a2540', 0.26); // the shadow under the grass
  ctx.beginPath(); ctx.moveTo(x0, 10); run((x) => fringe(x) + 5); ctx.lineTo(x1, 10); ctx.fill();
  ctx.fillStyle = p.top;
  ctx.beginPath(); run(crown); for (let x = x1; x >= x0; x -= 2) ctx.lineTo(x, fringe(x)); ctx.fill();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = mix(p.top, '#ffffff', 0.45); // sun along the top
  ctx.lineWidth = 3;
  ctx.beginPath(); run((x) => crown(x) + 4); ctx.stroke();
  ctx.strokeStyle = p.topEdge;
  ctx.lineWidth = 2.6;
  ctx.beginPath(); run(crown); ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath(); run(fringe); ctx.stroke();
}

export function drawGround(scene: Phaser.Scene, look: OpenLook) {
  const p = PALETTE[look], base = look === 'meadow' ? 'ground' : `ground-${look}`;
  const crack = mix(p.soil, '#2f2036', 0.42), pale = mix(p.soil, '#ffffff', 0.28);
  for (let v = 0; v < GROUND_VARIANTS; v++) {
    makeTexture(scene, v ? `${base}-${v}` : base, W, H, (rc, ctx) => {
      const rand = rng(v * 31 + look.length);
      earth(ctx, p, 0, W);
      if (look === 'ruins') { // old blocks
        rc.line(-4, 54, 204, 54, pen({ stroke: crack, strokeWidth: 2, roughness: 0.6, bowing: 0 }));
        for (const [x, y] of [[60 + v * 20, 36], [130 + v * 12, 56], [30 + v * 14, 56]]) rc.line(x, y, x, y + 20, pen({ stroke: crack, strokeWidth: 2 }));
      } else {
        for (let i = 0; i < 4; i++) {
          const x = 24 + i * 44 + rand() * 18, y = 44 + rand() * 24, w = 10 + rand() * 14;
          rc.ellipse(x, y, w, w * 0.65, pen({ fill: pale, fillStyle: 'solid', stroke: crack, strokeWidth: 1.6 }));
        }
      }
      for (let i = 0; i < 12; i++) { // slanted crayon strokes
        const x = 12 + rand() * 170, y = 42 + rand() * 32;
        ctx.strokeStyle = i % 2 ? pale : crack;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 9 + rand() * 8, y - 7); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (look === 'alien') for (const x of [38 + v * 20, 128 + v * 14]) rc.circle(x, 62, 8, pen({ fill: '#ffe98a', fillStyle: 'solid', stroke: '#e0a92e', strokeWidth: 1.5 }));
    }, { grain: 0.26 });
  }
  // where the ground stops: a rounded grassy lip and an inked side (turn it over for the other end)
  makeTexture(scene, `edge-${look}`, 26, H, (_rc, ctx) => {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(26, 0); ctx.lineTo(26, H); ctx.lineTo(8, H);
    ctx.bezierCurveTo(4, 60, 12, 48, 7, 34);
    ctx.bezierCurveTo(-1, 30, 0, 8, 14, 5);
    ctx.closePath();
    ctx.clip();
    earth(ctx, p, 0, 26);
    ctx.restore();
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = p.topEdge;
    ctx.beginPath(); ctx.moveTo(26, 6.5); ctx.lineTo(14, 6); ctx.bezierCurveTo(1, 9, 1, 29, 8, 33); ctx.stroke();
    ctx.strokeStyle = crack;
    ctx.beginPath(); ctx.moveTo(8, 34); ctx.bezierCurveTo(12, 48, 5, 60, 9, H); ctx.stroke();
  }, { grain: 0.26 });
  drawTufts(scene, look, p);
}

/** Little things that grow along the top and sway. They stand on y = 40. */
function drawTufts(scene: Phaser.Scene, look: OpenLook, p: Palette) {
  const flowers = { meadow: ['#ff7cba', '#ffd23f'], edge: ['#ffffff', '#ff9a4d'], deep: ['#ff6f91', '#ffd23f'], ruins: ['#b9a2ff', '#ffffff'], alien: ['#ffe98a', '#ff8cc4'], desert: ['#ff8a6b', '#fff3cf'] }[look];
  for (let v = 0; v < TUFTS; v++) {
    makeTexture(scene, `tuft-${look}-${v}`, 48, 42, (rc, ctx) => {
      const rand = rng(v * 71 + look.length * 7);
      ctx.lineCap = 'round';
      for (const [stroke, lw] of [[p.topEdge, 5], [mix(p.top, '#ffffff', 0.12), 2.6]] as const) {
        const r = rng(v + 9);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        for (let i = 0; i < 6; i++) {
          const lean = (i - 2.5) * 5 + (r() - 0.5) * 4, tall = 12 + r() * 11;
          ctx.beginPath(); ctx.moveTo(24 + (i - 2.5) * 3, 41); ctx.quadraticCurveTo(24 + lean * 0.6, 41 - tall * 0.6, 24 + lean * 1.3, 41 - tall); ctx.stroke();
        }
      }
      if (v < 2) {
        const x = 24 + (rand() - 0.5) * 10, c = flowers[v];
        rc.line(24, 40, x, 14, pen({ stroke: p.topEdge, strokeWidth: 2.4, roughness: 0.8 }));
        const petals: Blob[] = Array.from({ length: 5 }, (_, i) => [x + Math.cos((i / 5) * TAU) * 5, 12 + Math.sin((i / 5) * TAU) * 5, 8]);
        clump(rc, petals, c, mix(c, '#4a2a4a', 0.55), 1.1);
        rc.circle(x, 12, 5, pen({ fill: c === '#ffd23f' ? '#ff9a4d' : '#ffd23f', fillStyle: 'solid', strokeWidth: 0.8, roughness: 0.5 }));
      }
    }, { grain: 0.18 });
  }
}

export function drawPlatform(scene: Phaser.Scene, look: OpenLook) {
  const p = PALETTE[look], ink = p.platEdge, light = mix(p.plat, '#ffffff', 0.45), dark = mix(p.plat, ink, 0.35);
  makeTexture(scene, look === 'meadow' ? 'platform' : `platform-${look}`, 180, 50, (rc, ctx) => {
    if (look === 'meadow') cloudShelf(rc, '#ffffff', '#6f9ed4', '#d5e6f8');
    else if (look === 'edge') { // a mossy log
      rc.rectangle(12, 11, 158, 28, pen({ fill: p.plat, fillStyle: 'solid', stroke: ink, strokeWidth: 2.6, roughness: 1 }));
      for (const [y, a, b] of [[20, 44, 118], [27, 62, 158], [33, 34, 100]]) rc.line(a, y, b, y, pen({ stroke: dark, strokeWidth: 2 }));
      rc.ellipse(16, 25, 22, 29, pen({ fill: '#ecca95', fillStyle: 'solid', stroke: ink, strokeWidth: 2.4, roughness: 0.9 }));
      rc.ellipse(16, 25, 10, 14, pen({ stroke: ink, strokeWidth: 1.4 }));
      clump(rc, [[60, 11, 44, 11], [92, 10, 40, 12], [146, 11, 38, 11]], PALETTE.edge.top, PALETTE.edge.topEdge, 1.4);
    } else if (look === 'deep') { // a giant leaf
      rc.path('M 4 26 Q 40 4 92 8 Q 146 8 176 26 Q 140 44 90 43 Q 38 44 4 26 Z', pen({ fill: p.plat, fillStyle: 'solid', stroke: ink, strokeWidth: 2.8, roughness: 0.9 }));
      rc.path('M 14 25 Q 50 9 92 12 Q 140 12 166 25 Z', pen({ fill: light, fillStyle: 'solid', stroke: 'none', roughness: 0.6 }));
      rc.curve([[10, 27], [60, 25], [120, 26], [170, 27]], pen({ stroke: ink, strokeWidth: 2.4, roughness: 0.6 }));
      for (const x of [40, 68, 96, 124, 150]) { rc.line(x, 26, x - 15, 15, pen({ stroke: ink, strokeWidth: 1.4, roughness: 0.7 })); rc.line(x, 27, x - 15, 38, pen({ stroke: ink, strokeWidth: 1.4, roughness: 0.7 })); }
    } else if (look === 'ruins') { // a mossy stone slab
      rc.rectangle(5, 11, 170, 30, pen({ fill: p.plat, fillStyle: 'solid', stroke: ink, strokeWidth: 2.6, roughness: 1 }));
      for (const x of [62, 122]) rc.line(x, 14, x + 2, 41, pen({ stroke: ink, strokeWidth: 1.8 }));
      for (const [x, y] of [[26, 30], [84, 28], [146, 31]]) rc.linearPath([[x, y - 6], [x + 7, y], [x + 4, y + 6]], pen({ stroke: dark, strokeWidth: 1.6 }));
      clump(rc, [[30, 11, 56, 12], [70, 10, 40, 10], [128, 11, 60, 13], [160, 11, 28, 10], [40, 18, 10, 18], [140, 18, 9, 20]], '#6cbf7c', '#3d7a50', 1.4);
    } else if (look === 'desert') { // two old metal sheets bolted together
      rc.polygon([[4, 12], [98, 9], [96, 40], [7, 38]], pen({ fill: p.plat, fillStyle: 'solid', stroke: ink, strokeWidth: 2.6, roughness: 0.9 }));
      rc.polygon([[88, 11], [176, 10], [172, 39], [86, 42]], pen({ fill: '#d07a48', fillStyle: 'solid', stroke: ink, strokeWidth: 2.6, roughness: 0.9 }));
      for (const x of [24, 44, 64]) rc.line(x, 16, x - 2, 35, pen({ stroke: dark, strokeWidth: 3 }));
      for (const [x, y] of [[94, 17], [93, 34], [166, 17], [163, 33], [13, 18], [15, 32]]) rc.circle(x, y, 5, pen({ fill: '#fff1d8', fillStyle: 'solid', stroke: ink, strokeWidth: 1.3 }));
    } else { // a mushroom cap, seen from the side
      rc.path('M 5 30 Q 12 7 90 7 Q 168 7 175 30 Q 150 40 90 40 Q 30 40 5 30 Z', pen({ fill: p.plat, fillStyle: 'solid', stroke: ink, strokeWidth: 2.8, roughness: 0.9 }));
      rc.path('M 12 32 Q 90 25 168 32 Q 140 39 90 39 Q 40 39 12 32 Z', pen({ fill: '#ffe3f1', fillStyle: 'solid', stroke: ink, strokeWidth: 1.6, roughness: 0.7 }));
      ctx.fillStyle = '#e79cc6';
      for (const x of [40, 60, 80, 100, 120, 140]) ctx.fillRect(x, 32, 1.6, 5);
      for (const [x, y, w] of [[42, 18, 16], [88, 14, 20], [134, 19, 14]]) rc.ellipse(x, y, w, w * 0.6, pen({ fill: '#fff', fillStyle: 'solid', stroke: ink, strokeWidth: 1.4 }));
    }
  }, { grain: 0.2, shade: look === 'meadow' ? 0 : 0.2 });
}

/** A fluffy cloud, flat enough to stand on. */
function cloudShelf(rc: Parameters<typeof clump>[0], fill: string, ink: string, shadow: string) {
  const b: Blob[] = [[30, 29, 46, 28], [62, 23, 56, 32], [98, 22, 62, 32], [132, 25, 52, 30], [154, 31, 42, 24], [90, 34, 130, 20]];
  clump(rc, b, fill, ink, 2);
  rc.curve([[24, 36], [60, 40], [100, 39], [150, 38]], pen({ stroke: shadow, strokeWidth: 5, roughness: 1 }));
  scribble(rc, b.slice(1, 4), mix(fill, ink, 0.18));
}

/** The golden cloud of the daredevil shortcut. */
export function drawGoldCloud(scene: Phaser.Scene) {
  makeTexture(scene, 'shortcut-cloud', 180, 50, (rc) => cloudShelf(rc, '#ffe9a8', '#d8962a', '#f6c65c'), { grain: 0.18 });
}
