/**
 * The jungle art for levels 2-4 and 8. Original drawings, same crayon / line style as the rest of the
 * game (rough.js through `pen`). Borrowing the feel of old chunky jungle platformers only: no
 * one else's characters, creatures or art.
 */
import type Phaser from 'phaser';
import { clump, makeTexture, mix, pen, scribble, type Blob } from './sketch';
import { GEM_COLORS, GEM_HEX } from '../gems';
import { drawSkyThings, type OpenLook } from './backdrop';
import { drawGround, drawPlatform, PALETTE } from './ground';

type Rc = Parameters<typeof clump>[0];

export function drawJungleArt(scene: Phaser.Scene) {
  for (const look of Object.keys(PALETTE) as OpenLook[]) {
    drawGround(scene, look);
    drawPlatform(scene, look);
  }
  drawSkyThings(scene);
  drawMover(scene);
  drawBridge(scene);
  drawCritters(scene);
  drawGems(scene);
  drawDoor(scene);
  drawVineAndSpring(scene);
  drawGate(scene);
  drawSecretPortal(scene);
  drawDecor(scene);
}

function drawMover(scene: Phaser.Scene) {
  makeTexture(scene, 'mover', 180, 40, (rc) => {
    rc.rectangle(4, 12, 172, 22, pen({ fill: '#d9a35f', fillStyle: 'solid', stroke: '#7a5430' }));
    for (const x of [44, 90, 136]) rc.line(x, 12, x, 34, pen({ stroke: '#7a5430', strokeWidth: 1.5 }));
    rc.circle(14, 8, 10, pen({ fill: '#ffd23f', fillStyle: 'solid', strokeWidth: 2 })); // rope knots
    rc.circle(166, 8, 10, pen({ fill: '#ffd23f', fillStyle: 'solid', strokeWidth: 2 }));
  });
}

function drawBridge(scene: Phaser.Scene) {
  makeTexture(scene, 'bridge', 160, 60, (rc) => {
    rc.line(0, 6, 160, 6, pen({ stroke: '#7a5430', strokeWidth: 3 })); // hand rope
    for (const x of [0, 80, 160]) rc.line(x, 6, x, 26, pen({ stroke: '#7a5430', strokeWidth: 2 }));
    rc.rectangle(4, 22, 70, 14, pen({ fill: '#d9a35f', fillStyle: 'solid', stroke: '#7a5430', strokeWidth: 2.5 }));
    rc.rectangle(84, 22, 70, 14, pen({ fill: '#c8914c', fillStyle: 'solid', stroke: '#7a5430', strokeWidth: 2.5 }));
    rc.line(0, 40, 160, 40, pen({ stroke: '#7a5430', strokeWidth: 2.5 }));
  });
}

function drawCritters(scene: Phaser.Scene) {
  const eye = (rc: Rc, x: number, y: number, d: number) => {
    rc.circle(x, y, d, pen({ fill: '#fff', fillStyle: 'solid', strokeWidth: 1.8, roughness: 0.6 }));
    rc.circle(x + d * 0.12, y + d * 0.1, d * 0.36, pen({ fill: '#333', fillStyle: 'solid', strokeWidth: 1, roughness: 0.3 }));
  };
  // A round leaf-beetle: shiny orange shell, little legs, two feelers and a friendly-grumpy face.
  makeTexture(scene, 'critter-beetle', 80, 60, (rc) => {
    for (const x of [20, 38, 56]) rc.line(x, 42, x - 5, 56, pen({ strokeWidth: 4 }));
    rc.line(58, 16, 66, 4, pen({ strokeWidth: 2.4 }));
    rc.line(66, 18, 75, 8, pen({ strokeWidth: 2.4 }));
    rc.ellipse(62, 32, 28, 28, pen({ fill: '#7a4a3a', fillStyle: 'solid', strokeWidth: 2.4, roughness: 0.9 }));
    rc.ellipse(34, 29, 58, 44, pen({ fill: '#ff8a3d', fillStyle: 'solid', strokeWidth: 2.6, roughness: 0.9 }));
    rc.arc(34, 29, 44, 32, Math.PI * 1.1, Math.PI * 1.5, false, pen({ stroke: '#ffd0a1', strokeWidth: 4 }));
    rc.curve([[36, 8], [40, 28], [36, 50]], pen({ strokeWidth: 1.8 }));
    for (const [x, y] of [[22, 34], [28, 20], [48, 22], [48, 38]]) rc.circle(x, y, 7, pen({ fill: '#b8441f', fillStyle: 'solid', stroke: '#b8441f', strokeWidth: 1 }));
    eye(rc, 60, 28, 9); eye(rc, 70, 29, 8);
    rc.line(55, 21, 63, 24, pen({ strokeWidth: 2.2, roughness: 0.5 }));
    rc.line(67, 25, 74, 22, pen({ strokeWidth: 2.2, roughness: 0.5 }));
    rc.line(61, 39, 69, 38, pen({ strokeWidth: 2, roughness: 0.6 }));
  }, { grain: 0.2, shade: 0.18, sticker: 1.6 });
  // A glow-slug for the alien jungle: long purple body, two stalk eyes, a bright spot.
  makeTexture(scene, 'critter-slug', 90, 60, (rc) => {
    rc.line(68, 22, 73, 8, pen({ strokeWidth: 3 }));
    rc.line(60, 22, 57, 8, pen({ strokeWidth: 3 }));
    clump(rc, [[44, 45, 78, 22], [28, 40, 44, 26], [64, 34, 32, 34]], '#b98bff', '#4b2f7d', 2);
    scribble(rc, [[30, 40, 42, 26], [64, 34, 30, 32]], '#e4d0ff');
    for (const [x, y, r] of [[16, 42, 8], [30, 36, 10], [45, 41, 8]]) rc.circle(x, y, r, pen({ fill: '#fff6a8', fillStyle: 'solid', strokeWidth: 1.4, stroke: '#e0a92e', roughness: 0.6 }));
    eye(rc, 73, 8, 11); eye(rc, 57, 8, 11);
    rc.arc(70, 36, 12, 8, Math.PI * 0.1, Math.PI * 0.8, false, pen({ strokeWidth: 2, roughness: 0.5 }));
  }, { grain: 0.18, sticker: 1.6 });
}

function drawGems(scene: Phaser.Scene) {
  for (const c of GEM_COLORS) {
    const hex = GEM_HEX[c], ink = mix(hex, '#2a1a3a', 0.6);
    makeTexture(scene, `gem-${c}`, 44, 52, (rc) => {
      const face = (pts: [number, number][], fill: string) => rc.polygon(pts, pen({ fill, fillStyle: 'solid', stroke: ink, strokeWidth: 1.4, roughness: 0.5 }));
      face([[22, 4], [14, 18], [4, 18]], mix(hex, '#ffffff', 0.55));
      face([[22, 4], [30, 18], [14, 18]], mix(hex, '#ffffff', 0.35));
      face([[22, 4], [40, 18], [30, 18]], hex);
      face([[4, 18], [14, 18], [22, 48]], mix(hex, '#ffffff', 0.2));
      face([[14, 18], [30, 18], [22, 48]], hex);
      face([[30, 18], [40, 18], [22, 48]], mix(hex, '#2a1a3a', 0.25));
      rc.polygon([[22, 4], [40, 18], [22, 48], [4, 18]], pen({ stroke: ink, strokeWidth: 2.4, roughness: 0.7  }));
    }, { grain: 0.12, sticker: 2 });
  }
}

function drawDoor(scene: Phaser.Scene) {
  makeTexture(scene, 'door', 70, 200, (rc) => {
    rc.rectangle(3, 3, 64, 194, pen({ fill: '#8f9a8c', fillStyle: 'solid', stroke: '#454f45', strokeWidth: 4 }));
    for (let y = 40; y < 200; y += 40) rc.line(3, y, 67, y, pen({ stroke: '#454f45', strokeWidth: 2 }));
  });
}

function drawVineAndSpring(scene: Phaser.Scene) {
  makeTexture(scene, 'vine', 36, 120, (rc) => {
    rc.curve([[18, 0], [8, 30], [28, 60], [10, 90], [18, 120]], pen({ stroke: '#2f7a3a', strokeWidth: 6, roughness: 0.7 }));
    rc.curve([[17, 0], [7, 30], [27, 60], [9, 90], [17, 120]], pen({ stroke: '#7fd98a', strokeWidth: 1.8, roughness: 0.7 }));
    for (const [x, y, d] of [[9, 26, 1], [26, 58, -1], [11, 86, 1], [16, 8, -1]] as const) {
      rc.path(`M ${x} ${y} Q ${x + d * 6} ${y - 11} ${x + d * 17} ${y - 5} Q ${x + d * 11} ${y + 7} ${x} ${y} Z`, pen({ fill: '#74d67c', fillStyle: 'solid', stroke: '#2f7a3a', strokeWidth: 1.8, roughness: 0.6 }));
    }
  });
  makeTexture(scene, 'spring', 80, 60, (rc) => {
    rc.rectangle(6, 48, 68, 10, pen({ fill: '#7a5430', fillStyle: 'solid', strokeWidth: 3 }));
    rc.curve([[14, 46], [66, 38], [14, 30], [66, 22], [14, 14]], pen({ stroke: '#d03d6e', strokeWidth: 5 }));
    rc.ellipse(40, 8, 64, 14, pen({ fill: '#ffd23f', fillStyle: 'solid', strokeWidth: 3 }));
  });
}

function drawGate(scene: Phaser.Scene) {
  makeTexture(scene, 'exit-gate', 260, 340, (rc) => {
    // a leafy stone arch with a swirly glowing way through
    rc.ellipse(130, 190, 150, 270, pen({ fill: '#fff6a8', fillStyle: 'solid', stroke: '#e0a92e', strokeWidth: 2 }));
    for (const [w, h, c] of [[118, 214, '#ffe98a'], [84, 156, '#fff9d0'], [48, 92, '#ffffff']] as const) rc.ellipse(130, 190, w, h, pen({ fill: c, fillStyle: 'solid', stroke: '#ffd23f', strokeWidth: 3, roughness: 1.2 }));
    rc.rectangle(18, 60, 50, 276, pen({ fill: '#a9b3a6', fillStyle: 'solid', stroke: '#454f45', strokeWidth: 4 }));
    rc.rectangle(192, 60, 50, 276, pen({ fill: '#a9b3a6', fillStyle: 'solid', stroke: '#454f45', strokeWidth: 4 }));
    rc.rectangle(8, 20, 244, 54, pen({ fill: '#a9b3a6', fillStyle: 'solid', stroke: '#454f45', strokeWidth: 4 }));
    for (const y of [120, 180, 240, 296]) for (const x of [20, 194]) rc.line(x, y, x + 46, y + 2, pen({ stroke: '#6f7c6f', strokeWidth: 2 }));
    for (const x of [70, 190]) rc.line(x, 24, x, 70, pen({ stroke: '#6f7c6f', strokeWidth: 2 }));
    clump(rc, [[26, 70, 46, 30], [66, 78, 40, 26], [104, 76, 36, 22], [158, 78, 44, 26], [200, 72, 48, 30], [234, 66, 34, 28], [30, 24, 40, 20], [206, 22, 52, 20]], '#6cc87a', '#2f7a3a', 2);
    rc.curve([[48, 70], [34, 150], [56, 230], [38, 320]], pen({ stroke: '#2f7a3a', strokeWidth: 4 }));
    rc.circle(130, 44, 30, pen({ fill: '#ff7cba', fillStyle: 'solid', strokeWidth: 3 })); // a flower on top
  });
}

/** Plants stand a little back from the path: softer ink than the things you can touch. */
function drawDecor(scene: Phaser.Scene) {
  const INK = '#2f6b45', LEAF = '#58b86a', LIGHT = '#8fdb8e', DARK = '#3c9455';
  const soft = { grain: 0.15 };
  const leaf = (rc: Rc, x: number, y: number, a: number, len: number, w: number, fill = LEAF) => {
    const c = Math.cos(a), s = Math.sin(a), at = (u: number, v: number) => `${x + c * u - s * v} ${y + s * u + c * v}`;
    rc.path(`M ${at(0, 0)} Q ${at(len * 0.45, -w)} ${at(len, 0)} Q ${at(len * 0.45, w)} ${at(0, 0)} Z`, pen({ fill, fillStyle: 'solid', stroke: INK, strokeWidth: 2.2, roughness: 0.8 }));
    rc.path(`M ${at(3, 0)} L ${at(len * 0.85, 0)}`, pen({ stroke: mix(fill, INK, 0.5), strokeWidth: 1.4, roughness: 0.7 }));
  };
  makeTexture(scene, 'decor-tree', 310, 560, (rc, ctx) => {
    ctx.translate(15, 30); // room for the leafy top and sides
    rc.path('M 104 524 Q 132 470 132 330 L 128 210 L 172 210 L 168 330 Q 168 470 202 524 Q 176 512 154 520 Q 128 510 104 524 Z', pen({ fill: '#a8754a', fillStyle: 'solid', stroke: '#5a3a1c', strokeWidth: 3, roughness: 1 }));
    for (const [x, a, b] of [[142, 250, 400], [152, 300, 480], [161, 240, 380], [146, 430, 505]]) rc.line(x, a, x + 3, b, pen({ stroke: '#7d5230', strokeWidth: 2.4 }));
    rc.ellipse(152, 350, 16, 24, pen({ fill: '#6b4426', fillStyle: 'solid', stroke: '#5a3a1c', strokeWidth: 2 }));
    const back: Blob[] = [[60, 170, 130], [225, 168, 130], [140, 220, 190, 100]];
    clump(rc, back, DARK, INK, 2.4);
    const b: Blob[] = [[80, 130, 140], [204, 124, 146], [140, 66, 150], [140, 156, 150, 110]];
    clump(rc, b, LEAF, INK, 2.4);
    scribble(rc, b, LIGHT, DARK);
    for (const [x, y] of [[92, 100], [186, 86], [150, 160], [226, 146], [58, 164]]) rc.circle(x, y, 17, pen({ fill: '#ff8fc4', fillStyle: 'solid', stroke: '#a8447a', strokeWidth: 1.8 }));
  }, soft);
  makeTexture(scene, 'decor-fern', 200, 130, (rc) => {
    for (const [i, a] of [-1.25, 1.25, -0.8, 0.8, -0.35, 0.35, 0].entries()) {
      const x = 100 + Math.sin(a) * 88, y = 126 - Math.cos(a) * 108;
      rc.curve([[100, 128], [100 + Math.sin(a) * 34, 74 + Math.abs(a) * 10], [x, y]], pen({ stroke: INK, strokeWidth: 3, roughness: 0.7 }));
      for (const t of [0.35, 0.55, 0.75, 0.94]) {
        const px = 100 + (x - 100) * t, py = 128 + (y - 128) * t - Math.sin(t * Math.PI) * 6, len = 30 - t * 14, dir = Math.atan2(y - 128, x - 100);
        leaf(rc, px, py, dir - 0.85, len, 6, i % 2 ? LEAF : LIGHT);
        leaf(rc, px, py, dir + 0.85, len, 6, i % 2 ? LEAF : LIGHT);
      }
    }
  }, soft);
  makeTexture(scene, 'decor-giant-leaf', 300, 300, (rc) => {
    rc.curve([[150, 300], [146, 230], [152, 130]], pen({ stroke: INK, strokeWidth: 8, roughness: 0.8 }));
    leaf(rc, 150, 190, -2.75, 140, 44, DARK);
    leaf(rc, 150, 190, -0.4, 140, 44, DARK);
    leaf(rc, 150, 170, -2.2, 150, 46, LEAF);
    leaf(rc, 150, 170, -0.94, 150, 46, LEAF);
    leaf(rc, 151, 165, -1.57, 158, 44, LIGHT);
  }, soft);
  makeTexture(scene, 'decor-hanging-vine', 80, 300, (rc) => {
    rc.curve([[40, 300], [24, 220], [56, 140], [30, 60], [40, 10]], pen({ stroke: INK, strokeWidth: 5 }));
    for (const [x, y, a] of [[30, 250, -2.6], [36, 190, -0.4], [52, 140, -2.7], [40, 90, -0.3], [32, 50, -2.5], [40, 14, -1.2]]) leaf(rc, x, y, a, 32, 10);
  }, soft);
  makeTexture(scene, 'decor-pillar', 140, 340, (rc) => {
    const ink = '#5a6c5e', stone = '#c3cec1';
    rc.rectangle(32, 34, 76, 306, pen({ fill: stone, fillStyle: 'solid', stroke: ink, strokeWidth: 3, roughness: 1 }));
    for (const x of [50, 70, 90]) rc.line(x, 60, x, 330, pen({ stroke: '#93a294', strokeWidth: 3 }));
    for (const y of [130, 232]) rc.line(32, y, 108, y + 2, pen({ stroke: ink, strokeWidth: 2 }));
    rc.linearPath([[92, 150], [80, 172], [94, 190], [84, 214]], pen({ stroke: ink, strokeWidth: 2 }));
    rc.rectangle(14, 12, 112, 28, pen({ fill: '#d3dcd0', fillStyle: 'solid', stroke: ink, strokeWidth: 3, roughness: 1 }));
    clump(rc, [[36, 14, 50, 18], [84, 12, 60, 18], [112, 18, 26, 20], [30, 30, 14, 30], [96, 28, 12, 34]], '#6cbf7c', '#3d7a50', 1.8);
    rc.curve([[40, 40], [32, 110], [48, 180], [38, 240]], pen({ stroke: '#2f7a3a', strokeWidth: 3.5 }));
    for (const [x, y, a] of [[34, 90, -2.6], [40, 140, 0.3], [46, 190, 2.7]]) leaf(rc, x, y, a, 22, 7);
  }, soft);
  makeTexture(scene, 'decor-mushroom', 240, 300, (rc) => {
    const ink = '#9a3f86';
    rc.path('M 92 300 Q 112 220 104 130 L 138 130 Q 132 220 152 300 Z', pen({ fill: '#fbeeda', fillStyle: 'solid', stroke: '#9a7050', strokeWidth: 2.8, roughness: 0.9 }));
    for (const x of [116, 126]) rc.line(x, 180, x + 2, 288, pen({ stroke: '#dcc4a4', strokeWidth: 3 }));
    rc.path('M 8 134 Q 14 34 120 32 Q 226 34 232 134 Q 190 158 120 158 Q 50 158 8 134 Z', pen({ fill: '#ff93c8', fillStyle: 'solid', stroke: ink, strokeWidth: 3, roughness: 1 }));
    rc.path('M 20 138 Q 120 116 220 138 Q 180 156 120 156 Q 60 156 20 138 Z', pen({ fill: '#ffdcee', fillStyle: 'solid', stroke: ink, strokeWidth: 2, roughness: 0.8 }));
    for (const x of [52, 76, 100, 124, 148, 172, 192]) rc.line(120 + (x - 120) * 0.7, 132, x, 150, pen({ stroke: '#e79cc6', strokeWidth: 2, roughness: 0.6 }));
    rc.arc(120, 128, 190, 160, Math.PI * 1.1, Math.PI * 1.42, false, pen({ stroke: '#ffc9e4', strokeWidth: 7 }));
    for (const [x, y, r] of [[72, 92, 30], [130, 64, 36], [184, 98, 26], [104, 110, 14]]) rc.ellipse(x, y, r, r * 0.8, pen({ fill: '#fff8fc', fillStyle: 'solid', stroke: ink, strokeWidth: 1.8 }));
  }, soft);
  makeTexture(scene, 'decor-glowplant', 120, 220, (rc, ctx) => {
    rc.curve([[60, 220], [40, 150], [76, 90], [60, 40]], pen({ stroke: '#7a4fd0', strokeWidth: 5 }));
    for (const [x, y, c] of [[60, 34, '#4de2c5'], [34, 110, '#fff6a8'], [82, 80, '#ff7cba'], [44, 170, '#4de2c5']] as const) {
      const g = ctx.createRadialGradient(x, y, 4, x, y, 30);
      g.addColorStop(0, `${c}cc`);
      g.addColorStop(1, `${c}00`);
      ctx.fillStyle = g;
      ctx.fillRect(x - 30, y - 30, 60, 60);
      clump(rc, Array.from({ length: 6 }, (_, i): Blob => [x + Math.cos(i * 1.047) * 9, y + Math.sin(i * 1.047) * 9, 14]), c, mix(c, '#4a2a7a', 0.6), 1.3);
      rc.circle(x, y, 12, pen({ fill: '#fff', fillStyle: 'solid', strokeWidth: 1, stroke: mix(c, '#4a2a7a', 0.4) }));
    }
  }, { grain: 0.14 });
  const cactus = '#5fae62', prick = '#2c6b3f';
  makeTexture(scene, 'decor-cactus', 150, 230, (rc) => {
    const arm = (d: string) => rc.path(d, pen({ fill: cactus, fillStyle: 'solid', stroke: prick, strokeWidth: 2.8, roughness: 0.9 }));
    arm('M 56 230 L 54 50 Q 74 14 96 50 L 96 230 Z');
    arm('M 58 160 Q 14 160 16 112 L 16 92 Q 26 76 36 92 L 36 112 Q 36 134 58 134 Z');
    arm('M 94 134 Q 138 134 136 86 L 136 66 Q 126 50 116 66 L 116 86 Q 116 108 94 108 Z');
    for (const x of [66, 76, 86]) rc.line(x, 56, x, 224, pen({ stroke: '#8fd08a', strokeWidth: 2.4 }));
    for (const [x, y] of [[54, 90], [96, 70], [54, 190], [96, 170], [16, 104], [136, 78], [54, 130], [96, 206]]) { rc.line(x - 6, y - 4, x + 6, y + 2, pen({ stroke: prick, strokeWidth: 1.8 })); }
    clump(rc, Array.from({ length: 6 }, (_, i): Blob => [75 + Math.cos(i * 1.047) * 9, 26 + Math.sin(i * 1.047) * 7, 13]), '#ff8fb8', '#a8447a', 1.4);
  }, soft);
  makeTexture(scene, 'decor-bones', 200, 90, (rc) => {
    const bone = pen({ fill: '#fff6e2', fillStyle: 'solid', stroke: '#8d7358', strokeWidth: 2.4, roughness: 0.9 });
    for (const [x, h] of [[90, 60], [116, 72], [142, 66], [166, 48]]) rc.path(`M ${x} 90 Q ${x - 14} ${90 - h} ${x + 16} ${84 - h} Q ${x - 2} ${92 - h * 0.8} ${x + 9} 90 Z`, bone);
    rc.path('M 14 88 Q 4 56 34 48 Q 66 46 70 70 L 66 88 Z', bone);
    rc.circle(38, 66, 13, pen({ fill: '#8d7358', fillStyle: 'solid', stroke: '#6b543e', strokeWidth: 1.5 }));
    for (const x of [22, 34, 46, 58]) rc.line(x, 78, x, 88, pen({ stroke: '#8d7358', strokeWidth: 1.8 }));
  }, soft);
  makeTexture(scene, 'decor-scrap-tower', 150, 300, (rc) => {
    const old = '#6b4a38';
    for (const [a, b, c, d] of [[30, 300, 62, 40], [120, 300, 88, 40], [38, 230, 112, 170], [112, 230, 40, 170], [48, 150, 100, 100], [102, 150, 50, 100]]) rc.line(a, b, c, d, pen({ stroke: old, strokeWidth: 5 }));
    for (let i = 0; i < 6; i++) { const t = i * 1.047; rc.polygon([[75, 46], [75 + Math.cos(t) * 46, 46 + Math.sin(t) * 42], [75 + Math.cos(t + 0.55) * 44, 46 + Math.sin(t + 0.55) * 40]], pen({ fill: i % 2 ? '#d07a48' : '#c4b6a8', fillStyle: 'solid', stroke: old, strokeWidth: 2 })); }
    rc.circle(75, 46, 14, pen({ fill: '#ffcf4d', fillStyle: 'solid', stroke: old, strokeWidth: 2 }));
  }, soft);
  makeTexture(scene, 'decor-waterfall', 120, 200, (rc) => {
    rc.rectangle(10, -20, 100, 240, pen({ fill: '#9bdcff', fillStyle: 'solid', stroke: '#4f9bdc', strokeWidth: 2.5, roughness: 0.6, bowing: 0 }));
    for (const [x, a, b] of [[26, 10, 90], [44, 60, 180], [62, 20, 120], [80, 90, 190], [96, 30, 100], [30, 130, 185]]) rc.line(x, a, x, b, pen({ stroke: x % 4 ? '#fff' : '#6fc0f0', strokeWidth: 3.5 }));
  });
  makeTexture(scene, 'decor-splash', 200, 80, (rc) => {
    clump(rc, [[46, 46, 50], [100, 40, 60], [152, 46, 50], [100, 56, 150, 34]], '#f1faff', '#6aaede', 1.8);
  });
}

/** The hidden way in: a small leafy doorway with a soft glow. */
function drawSecretPortal(scene: Phaser.Scene) {
  makeTexture(scene, 'secret-portal', 90, 120, (rc) => {
    rc.ellipse(45, 62, 60, 96, pen({ fill: '#fff6a8', fillStyle: 'solid', stroke: '#e0a92e', strokeWidth: 2 }));
    rc.ellipse(45, 62, 80, 112, pen({ stroke: '#2f7a3a', strokeWidth: 3  }));
    for (const [x, y] of [[8, 40], [82, 70], [14, 96], [76, 24]]) rc.ellipse(x, y, 22, 12, pen({ fill: '#5fcf6a', fillStyle: 'solid', stroke: '#2f7a3a', strokeWidth: 2 }));
  });
}
