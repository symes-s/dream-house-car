/**
 * The 2D stick-figure kid, drawn from an Avatar (the same setting as the 3D model).
 * Canvas is 60 x 110: 14px of headroom on top for hats.
 */
import type { RoughCanvas } from 'roughjs/bin/canvas';
import type Phaser from 'phaser';
import type { Avatar } from '../avatar/avatar';
import { makeTexture, pen } from './sketch';
import { patternInk, resolveTop } from '../avatar/catalog.ts';

export const AVATAR_W = 60;
export const AVATAR_H = 110;
const T = 14; // headroom for hats
const INK = '#333';

/** Make the two walk-frame textures `${prefix}0` and `${prefix}1` for this avatar. */
export function makeAvatarTextures(scene: Phaser.Scene, prefix: string, a: Avatar) {
  for (const frame of [0, 1] as const) {
    makeTexture(scene, `${prefix}${frame}`, AVATAR_W, AVATAR_H, (rc, ctx) => drawAvatar2D(rc, ctx, a, frame), { grain: 0.12, sticker: 1.8 }); // a cream rim, so you never lose yourself in the leaves
  }
}

export function drawAvatar2D(rc: RoughCanvas, ctx: CanvasRenderingContext2D, a: Avatar, frame: 0 | 1) {
  const s = frame === 0 ? 6 : -6;
  const worn = resolveTop(a);
  const hx = 30, hy = 20 + T; // head center

  // hair that hangs behind the head
  if (a.hair === 'long') rc.rectangle(13, hy - 6, 34, 30, pen({ fill: a.hairColor, fillStyle: 'solid', strokeWidth: 2 }));
  if (worn.shape === 'hoodie') rc.circle(hx, hy + 2, 38, pen({ fill: worn.color, fillStyle: 'solid', strokeWidth: 2 }));

  // legs, shoes, and bottoms
  const hipY = 66 + T, footY = 92 + T;
  // underwear: always on, under everything else (can't be taken off)
  rc.rectangle(21, hipY - 3, 18, 6, pen({ fill: '#ffffff', fillStyle: 'solid', strokeWidth: 1.5 }));

  const legs: [number, number, number][] = [[24, 18 + s, footY], [36, 42 - s, footY]];
  for (const [x0, x1, y1] of legs) {
    rc.line(x0, hipY, x1, y1, pen());
    if (worn.shape !== 'dress') {
      if (a.bottom === 'pants') rc.line(x0, hipY, x0 + (x1 - x0) * 0.85, hipY + (y1 - hipY) * 0.85, pen({ stroke: a.bottomColor, strokeWidth: 7 }));
      const at = (t: number): [number, number] => [x0 + (x1 - x0) * t, hipY + (y1 - hipY) * t];
      if (a.bottom === 'jeans' || a.bottom === 'overalls') {
        rc.line(x0, hipY, ...at(0.85), pen({ stroke: a.bottomColor, strokeWidth: 8 }));
        const [cx, cy] = at(0.85), [bx, by] = at(0.7);
        rc.line(bx, by, cx, cy, pen({ stroke: shade(a.bottomColor), strokeWidth: 9, roughness: 0.4 })); // turned-up cuff
        const [sx, sy] = at(0.1), [ex, ey] = at(0.65);
        rc.line(sx + (x0 < 30 ? 3 : -3), sy, ex + (x0 < 30 ? 3 : -3), ey, pen({ stroke: shade(a.bottomColor), strokeWidth: 1.2, roughness: 0.3 })); // seam
      }
      if (a.bottom === 'stripy') {
        rc.line(x0, hipY, ...at(0.85), pen({ stroke: a.bottomColor, strokeWidth: 8 }));
        for (const t of [0.2, 0.4, 0.6, 0.8]) { const [px, py] = at(t); rc.line(px - 4, py, px + 4, py, pen({ stroke: '#fff', strokeWidth: 3, roughness: 0.3 })); }
      }
      if (a.bottom === 'leggings') {
        rc.line(x0, hipY, ...at(1), pen({ stroke: a.bottomColor, strokeWidth: 5 }));
        for (const t of [0.25, 0.55, 0.85]) { const [px, py] = at(t); rc.circle(px, py, 2.4, pen({ fill: '#fff', fillStyle: 'solid', stroke: '#fff', strokeWidth: 1, roughness: 0.3 })); }
      }
      if (a.bottom === 'shorts') rc.line(x0, hipY, x0 + (x1 - x0) * 0.4, hipY + (y1 - hipY) * 0.4, pen({ stroke: a.bottomColor, strokeWidth: 8 }));
    }
    rc.ellipse(x1 + (x1 < 30 ? -3 : 3), y1, 12, 6, pen({ fill: a.shoeColor, fillStyle: 'solid', strokeWidth: 2 }));
  }
  if (worn.shape !== 'dress' && a.bottom === 'skirt') rc.polygon([[16, hipY - 2], [44, hipY - 2], [50, hipY + 12], [10, hipY + 12]], pen({ fill: a.bottomColor, strokeWidth: 2 }));

  // arms
  const sleeve = worn.shape === 'longsleeve' ? pen({ stroke: worn.color, strokeWidth: 5 }) : pen();
  rc.line(20, 46 + T, 6, 58 + T + s, sleeve);
  rc.line(40, 46 + T, 54, 58 + T - s, sleeve);

  // top
  const bodyBottom = worn.shape === 'dress' ? 78 + T : 66 + T;
  const spread = worn.shape === 'dress' ? 22 : worn.shape === 'tank' || worn.shape === 'vest' ? 14 : 18;
  const body: [number, number][] = [[30, 34 + T], [30 - spread, bodyBottom], [30 + spread, bodyBottom]];
  rc.polygon(body, pen({ fill: worn.color, fillStyle: worn.shape === 'hoodie' ? 'solid' : 'hachure' }));
  const ink = patternInk(worn.color);
  if (worn.pattern === 'stripes') {
    for (const y of [48, 56, 63]) {
      const half = ((y - 34) / 32) * 18;
      rc.line(30 - half, y + T, 30 + half, y + T, pen({ stroke: ink, strokeWidth: 3, roughness: 0.5 }));
    }
  } else if (worn.pattern !== 'plain') {
    ctx.save();
    ctx.beginPath();
    body.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = ink;
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.85;
    const dots: [number, number][] = [[30, 50], [24, 58], [36, 58], [30, 66], [20, 66], [40, 66]];
    if (worn.pattern === 'checks') {
      ctx.lineWidth = 1.6;
      for (let x = 14; x < 48; x += 7) { ctx.beginPath(); ctx.moveTo(x, 34 + T); ctx.lineTo(x, bodyBottom); ctx.stroke(); }
      for (let y = 46; y < bodyBottom; y += 7) { ctx.beginPath(); ctx.moveTo(10, y); ctx.lineTo(50, y); ctx.stroke(); }
    } else if (worn.pattern === 'dots') {
      for (const [x, y] of dots) { ctx.beginPath(); ctx.arc(x, y + T, 2.4, 0, Math.PI * 2); ctx.fill(); }
    } else {
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const [x, y] of dots) ctx.fillText(worn.pattern === 'stars' ? '★' : '♥', x, y + T);
    }
    ctx.restore();
  }
  if (worn.shape === 'vest') rc.line(30, 36 + T, 30, bodyBottom, pen({ stroke: ink, strokeWidth: 2, roughness: 0.4 }));

  // overalls: a bib and two straps over the top
  if (worn.shape !== 'dress' && a.bottom === 'overalls') {
    const o = pen({ fill: a.bottomColor, fillStyle: 'solid', strokeWidth: 2 });
    rc.polygon([[22, 50 + T], [38, 50 + T], [41, 66 + T], [19, 66 + T]], o);
    rc.line(24, 50 + T, 25, 40 + T, pen({ stroke: a.bottomColor, strokeWidth: 4 }));
    rc.line(36, 50 + T, 35, 40 + T, pen({ stroke: a.bottomColor, strokeWidth: 4 }));
    rc.circle(30, 58 + T, 4, pen({ fill: '#ffd23f', fillStyle: 'solid', strokeWidth: 1 }));
  }

  // head
  rc.circle(hx, hy, 30, pen({ fill: a.skin, fillStyle: 'solid' }));
  drawFace(ctx, a, hx, hy);
  drawHair(rc, a, hx, hy);
  drawHat(rc, a, hx, hy);
}

/** A darker version of a #rrggbb color (stitching, cuffs). */
export function shade(hex: string, k = 0.65) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.round(v * k).toString(16).padStart(2, '0');
  return `#${c(n >> 16)}${c((n >> 8) & 255)}${c(n & 255)}`;
}

export function drawFace(ctx: CanvasRenderingContext2D, a: Avatar, hx: number, hy: number) {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  const ey = hy - 1;
  const eye = (x: number, kind: string) => {
    ctx.beginPath();
    if (kind === 'dots') { ctx.arc(x, ey, 1.8, 0, Math.PI * 2); ctx.fill(); }
    else if (kind === 'big') {
      ctx.fillStyle = '#fff'; ctx.arc(x, ey, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.fillStyle = INK; ctx.arc(x + 0.6, ey + 0.6, 1.6, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'happy') { ctx.arc(x, ey + 1.5, 2.8, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    else if (kind === 'sleepy') { ctx.moveTo(x - 3, ey); ctx.lineTo(x + 3, ey); ctx.stroke(); }
  };
  if (a.eyes === 'wink') { eye(hx - 5, 'dots'); eye(hx + 5, 'happy'); }
  else { eye(hx - 5, a.eyes); eye(hx + 5, a.eyes); }

  const my = hy + 6;
  ctx.beginPath();
  if (a.mouth === 'smile' || a.mouth === 'tongue') {
    ctx.arc(hx, my - 2, 4.5, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke();
    if (a.mouth === 'tongue') { ctx.beginPath(); ctx.fillStyle = '#ff7aa2'; ctx.arc(hx + 1, my + 2.6, 2, 0, Math.PI * 2); ctx.fill(); }
  } else if (a.mouth === 'grin') {
    ctx.fillStyle = '#fff'; ctx.moveTo(hx - 6, my - 1); ctx.quadraticCurveTo(hx, my + 6, hx + 6, my - 1); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (a.mouth === 'open') {
    ctx.fillStyle = '#7a2a3a'; ctx.ellipse(hx, my + 1, 2.6, 3.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function drawHair(rc: RoughCanvas, a: Avatar, hx: number, hy: number) {
  const hair = pen({ fill: a.hairColor, fillStyle: 'solid', strokeWidth: 2 });
  switch (a.hair) {
    case 'none': return;
    case 'spiky':
      rc.polygon([[hx - 16, hy - 2], [hx - 13, hy - 16], [hx - 7, hy - 9], [hx - 3, hy - 20], [hx + 2, hy - 10], [hx + 8, hy - 19], [hx + 10, hy - 8], [hx + 16, hy - 13], [hx + 16, hy - 2]], hair);
      return;
    case 'curly':
      for (const [dx, dy] of [[-12, -6], [-7, -13], [0, -16], [7, -13], [12, -6], [-15, 2], [15, 2]]) rc.circle(hx + dx, hy + dy, 11, hair);
      return;
    default:
      rc.arc(hx, hy - 4, 34, 26, Math.PI, Math.PI * 2, false, hair);
  }
  if (a.hair === 'pigtails') { rc.circle(hx - 18, hy + 2, 12, hair); rc.circle(hx + 18, hy + 2, 12, hair); }
  if (a.hair === 'bun') rc.circle(hx, hy - 19, 13, hair);
}

function drawHat(rc: RoughCanvas, a: Avatar, hx: number, hy: number) {
  const hat = pen({ fill: a.hatColor, fillStyle: 'solid', strokeWidth: 2 });
  switch (a.hat) {
    case 'cap':
      rc.arc(hx, hy - 6, 32, 26, Math.PI, Math.PI * 2, true, hat);
      rc.line(hx, hy - 6, hx + 22, hy - 5, pen({ stroke: a.hatColor, strokeWidth: 5 }));
      break;
    case 'crown':
      rc.polygon([[hx - 12, hy - 12], [hx - 12, hy - 26], [hx - 6, hy - 18], [hx, hy - 28], [hx + 6, hy - 18], [hx + 12, hy - 26], [hx + 12, hy - 12]], hat);
      break;
    case 'bow':
      rc.polygon([[hx + 8, hy - 14], [hx + 20, hy - 22], [hx + 20, hy - 6]], hat);
      rc.polygon([[hx + 8, hy - 14], [hx - 4, hy - 22], [hx - 4, hy - 6]], hat);
      break;
    case 'flower':
      for (let i = 0; i < 5; i++) {
        const t = (i / 5) * Math.PI * 2;
        rc.circle(hx + 11 + Math.cos(t) * 5, hy - 13 + Math.sin(t) * 5, 7, hat);
      }
      rc.circle(hx + 11, hy - 13, 5, pen({ fill: '#ffd23f', fillStyle: 'solid', strokeWidth: 1.5 }));
      break;
  }
}
