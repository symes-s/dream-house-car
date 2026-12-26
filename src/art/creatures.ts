/**
 * Eagles, dragons, the hidden desert rides and what they hide behind (decision 0025). Our own drawings, in the same
 * crayon as everything else. Every key can be replaced by a kid's drawing in public/drawings/drawings.json.
 */
import type Phaser from 'phaser';
import { DRAGON_COLORS, type DragonColor, type RideKind } from '../creatures';
import { clump, makeTexture, mix, pen, scribble, type Blob, type DrawFn } from './sketch';

type Rc = Parameters<DrawFn>[0];
const solid = (fill: string, stroke = '#333', strokeWidth = 2.6, extra = {}) => pen({ fill, fillStyle: 'solid', stroke, strokeWidth, roughness: 0.9, ...extra });
const eye = (rc: Rc, x: number, y: number, d: number) => {
  rc.circle(x, y, d, solid('#fff', '#333', 1.8));
  rc.circle(x + d * 0.14, y + d * 0.08, d * 0.45, solid('#333', '#333', 1));
};

export function drawCreatureArt(scene: Phaser.Scene) {
  drawEagle(scene);
  for (const c of DRAGON_COLORS) for (const pose of DRAGON_POSES) drawDragon(scene, c, pose);
  drawFire(scene);
  drawGate(scene);
  drawRides(scene);
  drawCovers(scene);
}

/**
 * A wedge-tailed eagle, Australia's biggest: nearly black, a rusty gold neck, a pale beak, feathered legs, and the long
 * pointed tail it is named for. It faces right. Frame 0 has its wings up, 1 has them down, and `dive` has them folded back.
 */
function drawEagle(scene: Phaser.Scene) {
  const brown = '#54392b', dark = '#38261f', gold = '#b8702f', ink = '#1f1512', foot = '#f0e2b8';
  for (const pose of ['0', '1', 'dive'] as const) {
    makeTexture(scene, `critter-eagle${pose === '0' ? '' : `-${pose}`}`, 170, 130, (rc) => {
      const far = pose === '0' ? [[96, 66], [80, 20], [54, 4], [56, 18], [40, 12], [46, 28], [32, 28], [42, 42], [60, 70]]
        : pose === '1' ? [[96, 60], [80, 106], [54, 126], [56, 110], [38, 116], [46, 100], [30, 100], [42, 86], [58, 58]]
        : [[108, 62], [66, 34], [16, 20], [30, 32], [8, 34], [28, 43], [8, 50], [32, 54], [64, 74]];
      const wing = (dx: number, fill: string) => rc.polygon(far.map(([x, y]) => [x + dx, y] as [number, number]), solid(fill, ink));
      wing(14, dark);
      // the tail: widens, then comes to a point
      rc.polygon([[60, 60], [30, 54], [3, 72], [28, 86], [58, 80]], solid(dark, ink));
      for (const [x, y] of [[28, 62], [22, 72], [28, 80]]) rc.line(54, 70, x, y, pen({ stroke: brown, strokeWidth: 1.8 }));
      rc.ellipse(84, 68, 82, 38, solid(brown, ink));
      // feathers all the way down the legs, then pale toes
      for (const x of [84, 98]) {
        rc.polygon([[x - 8, 82], [x + 8, 82], [x + 6, 97], [x + 1, 97]], solid(brown, ink, 2));
        for (const d of [-5, 2, 8]) rc.line(x + 4, 98, x + 4 + d, 105, pen({ stroke: foot, strokeWidth: 3 }));
      }
      wing(0, brown);
      rc.line(far[0][0] - 14, (far[0][1] + far[8][1]) / 2, (far[2][0] + far[5][0]) / 2 + 8, (far[2][1] + far[5][1]) / 2, pen({ stroke: '#a07a55', strokeWidth: 5, roughness: 1.4 }));
      clump(rc, [[122, 58, 40, 36], [108, 66, 32, 32]], brown, ink, 2);
      for (const [x, y] of [[104, 54], [110, 60], [103, 64], [111, 69], [105, 74]]) rc.line(x, y, x - 8, y + 5, pen({ stroke: gold, strokeWidth: 4.4, roughness: 0.8 }));
      rc.path('M 138 49 Q 162 50 160 73 Q 152 64 138 66 Z', solid('#efe3cc', ink, 2.2));
      rc.path('M 153 55 Q 162 60 160 73 Q 156 67 151 65 Z', solid('#6b6470', ink, 1.4));
      eye(rc, 128, 54, 12);
      rc.line(119, 45, 135, 50, pen({ stroke: ink, strokeWidth: 3.6, roughness: 0.4 }));
    }, { grain: 0.2, shade: 0.12, sticker: 1.6 });
  }
}

const DRAGON_POSES = ['walk', 'walk2', 'puff', 'fire', 'tired', 'happy'] as const;
const SKIN: Record<DragonColor, { skin: string; belly: string; wing: string; ink: string }> = {
  green: { skin: '#6cc763', belly: '#fdf0a6', wing: '#ffb04d', ink: '#24592f' },
  orange: { skin: '#f28a3c', belly: '#ffe6b0', wing: '#e2503f', ink: '#7a2f16' },
  purple: { skin: '#9a72e0', belly: '#ffd9ee', wing: '#4fd6c4', ink: '#3f2674' },
};

/** A round, grumpy, not-too-scary dragon, facing right with its feet on the bottom edge. */
function drawDragon(scene: Phaser.Scene, color: DragonColor, pose: (typeof DRAGON_POSES)[number]) {
  const { skin, belly, wing, ink } = SKIN[color];
  makeTexture(scene, `dragon-${color}-${pose}`, 340, 250, (rc, ctx) => {
    const puffed = pose === 'puff' ? 1.16 : pose === 'tired' ? 0.93 : 1;
    const [hx, hy] = { walk: [248, 82], walk2: [250, 86], puff: [230, 66], fire: [262, 104], tired: [262, 176], happy: [246, 80] }[pose];
    const line = (w = 3) => pen({ stroke: ink, strokeWidth: w, roughness: 0.8 });
    // far wing, tail with an arrow end, far legs
    const flap = pose === 'walk2' || pose === 'fire' ? 18 : pose === 'tired' ? 44 : 0;
    const wingAt = (dx: number, dy: number, fill: string) => {
      rc.path(`M ${142 + dx} ${118 + dy} Q ${110 + dx} ${40 + flap + dy} ${46 + dx} ${26 + flap + dy} Q ${66 + dx} ${54 + flap + dy} ${52 + dx} ${74 + flap + dy} Q ${80 + dx} ${76 + flap + dy} ${82 + dx} ${100 + flap + dy} Q ${108 + dx} ${96 + flap + dy} ${142 + dx} ${132 + dy} Z`, solid(fill, ink));
      for (const [x, y] of [[52, 74], [82, 100]]) rc.line(130 + dx, 108 + dy, x + dx + 4, y + flap + dy - 4, line(2));
    };
    wingAt(34, -4, mix(wing, ink, 0.3));
    rc.path('M 110 190 Q 40 214 26 160 L 44 156 Q 56 182 112 164 Z', solid(skin, ink));
    rc.polygon([[14, 166], [32, 126], [56, 158]], solid(wing, ink));
    const step = pose === 'walk2' ? 8 : 0;
    for (const x of [122 - step, 192 + step]) rc.path(`M ${x - 16} 190 L ${x - 18} 240 Q ${x} 250 ${x + 22} 241 L ${x + 14} 190 Z`, solid(mix(skin, ink, 0.24), ink));
    // neck and body as one shape, then the tummy
    const body: Blob[] = [[152, 168, 160 * puffed, 126 * puffed], [204, 160, 90 * puffed, 100 * puffed]];
    for (let i = 1; i <= 4; i++) body.push([206 + (hx - 214) * (i / 5), 150 + (hy - 146) * (i / 5), 74 - i * 5, 70 - i * 4]);
    clump(rc, body, skin, ink, 2.6);
    rc.ellipse(170, 182, 104 * puffed, 84 * puffed, solid(belly, mix(belly, ink, 0.35), 1.8));
    for (const y of [160, 178, 196]) rc.arc(170, y, 84 * puffed, 20, Math.PI * 0.12, Math.PI * 0.88, false, pen({ stroke: mix(belly, ink, 0.35), strokeWidth: 1.8 }));
    scribble(rc, [[134, 152, 104, 92]], mix(skin, '#ffffff', 0.4));
    for (const [x, y, d] of [[96, 178, 13], [108, 200, 9], [112, 150, 10]]) rc.circle(x, y, d, solid(mix(skin, ink, 0.22), mix(skin, ink, 0.3), 1));
    // spikes along the back
    for (const [x, y] of [[92, 124], [114, 108], [140, 101], [166, 100]]) rc.polygon([[x - 11, y + 12], [x + 1, y - 16], [x + 13, y + 8]], solid(wing, ink, 2.2));
    wingAt(0, 6, wing);
    for (const x of [142 + step, 212 - step]) {
      rc.path(`M ${x - 18} 190 L ${x - 18} 240 Q ${x} 250 ${x + 26} 241 L ${x + 16} 190 Z`, solid(skin, ink));
      for (const c of [0, 10, 20]) rc.line(x + c, 236, x + c + 3, 245, pen({ stroke: '#fff8dc', strokeWidth: 4 }));
    }
    // head
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate({ walk: 0, walk2: 0.05, puff: -0.35, fire: 0.05, tired: 0.3, happy: -0.05 }[pose]);
    for (const x of [-14, 8]) rc.path(`M ${x - 7} -24 Q ${x - 14} -48 ${x - 20} -56 Q ${x + 4} -50 ${x + 9} -26 Z`, solid('#fff3cf', ink, 2.2));
    if (pose === 'fire') {
      rc.path('M 4 12 Q 34 44 68 40 Q 74 30 60 22 L 14 4 Z', solid(skin, ink));
      rc.path('M 8 4 Q 36 34 62 32 L 66 4 Z', solid('#a3263a', ink, 2));
      for (const x of [26, 40, 54]) rc.polygon([[x - 5, 5], [x, 16], [x + 5, 5]], solid('#fff', ink, 1.4));
    }
    const cheeks: Blob[] = pose === 'puff' ? [[0, 0, 78, 64], [34, 8, 74, 56]] : [[0, 0, 72, 60], [38, pose === 'fire' ? -4 : 8, 66, pose === 'fire' ? 30 : 42]];
    clump(rc, cheeks, skin, ink, 2.6);
    if (pose === 'puff') { rc.circle(34, 14, 30, solid('#ff9d8a', '#ff9d8a', 1)); rc.circle(68, 8, 9, solid('#7a2f3a', ink, 2)); }
    rc.circle(58, pose === 'fire' ? -10 : -2, 6, solid(ink, ink, 1));
    if (pose === 'tired') {
      rc.arc(8, -8, 20, 14, 0, Math.PI, false, line(3.2));
      rc.path('M 50 24 Q 58 52 46 54 Q 36 50 40 24 Z', solid('#ff7f9f', '#a33a56', 2));
      rc.curve([[20, 22], [40, 27], [66, 18]], line(2.6));
    } else if (pose === 'happy') {
      rc.arc(8, -6, 20, 18, Math.PI, Math.PI * 2, false, line(3.4));
      rc.arc(38, 12, 48, 24, 0.1, Math.PI - 0.4, false, line(3));
      rc.circle(16, 14, 16, solid('#ff9d8a', '#ff9d8a', 1));
    } else {
      eye(rc, 10, -10, 21);
      rc.line(-6, -26, 22, -18, line(5));
      if (pose !== 'fire' && pose !== 'puff') { rc.curve([[20, 20], [42, 24], [66, 16]], line(2.6)); rc.polygon([[50, 22], [54, 32], [59, 20]], solid('#fff', ink, 1.4)); }
    }
    ctx.restore();
  }, { grain: 0.18, shade: 0.14, sticker: 2 });
}

/** Flames from the mouth outwards, pointing right. */
function drawFire(scene: Phaser.Scene) {
  makeTexture(scene, 'dragon-fire', 350, 140, (rc) => {
    rc.path('M 4 66 Q 60 34 120 38 Q 150 8 176 30 Q 214 4 232 28 Q 276 8 280 38 Q 330 40 344 72 Q 326 92 336 110 Q 296 108 280 128 Q 240 112 214 130 Q 180 112 150 122 Q 110 102 4 78 Z', solid('#ff8a2e', '#d8402a', 3));
    rc.path('M 20 70 Q 90 52 140 56 Q 176 38 200 54 Q 240 38 256 60 Q 296 62 304 80 Q 280 90 262 104 Q 220 96 190 104 Q 130 96 20 76 Z', solid('#ffc93c', '#ff9a2e', 1.5));
    rc.path('M 40 72 Q 110 62 160 70 Q 210 62 240 78 Q 200 90 150 86 Q 100 84 40 75 Z', solid('#fff6c0', '#fff6c0', 1));
  }, { grain: 0.12 });
}

/** One piece of the dragon's thorny wall. It repeats upwards for ever, so it is plain nobody goes over it. */
function drawGate(scene: Phaser.Scene) {
  makeTexture(scene, 'dragon-gate', 90, 200, (rc) => {
    const ink = '#4a2348', vine = '#8b4a80';
    for (const [a, b] of [[24, 64], [64, 24]]) rc.path(`M ${a - 9} -4 C ${a - 9} 50 ${b - 9} 50 ${b - 9} 100 S ${a - 9} 150 ${a - 9} 204 L ${a + 9} 204 C ${a + 9} 150 ${b + 9} 150 ${b + 9} 100 S ${a + 9} 50 ${a + 9} -4 Z`, solid(a < b ? vine : mix(vine, ink, 0.3), ink, 2.4, { roughness: 0.3 }));
    for (const [x, y, d] of [[10, 26, -1], [80, 30, 1], [76, 84, 1], [14, 104, -1], [82, 128, 1], [10, 172, -1], [80, 178, 1]]) rc.polygon([[x - d * 10, y - 7], [x + d * 8, y - 2], [x - d * 10, y + 8]], solid('#ffe9c9', ink, 1.8));
    for (const y of [50, 150]) rc.circle(45, y, 18, solid('#ff7a4d', '#a3322a', 2));
  }, { grain: 0.2 });
}

/** Three desert cars built out of whatever was lying around. They face right, wheels on the bottom edge. */
function drawRides(scene: Phaser.Scene) {
  const ink = '#4b3226', metal = '#c9b8a4', rust = '#c8693a';
  const wheel = (rc: Rc, x: number, r: number, studs = false) => {
    const y = 138 - r;
    if (studs) for (let a = 0; a < 8; a++) rc.line(x + Math.cos(a * 0.785) * (r - 3), y + Math.sin(a * 0.785) * (r - 3), x + Math.cos(a * 0.785) * (r + 1), y + Math.sin(a * 0.785) * (r + 1), pen({ stroke: ink, strokeWidth: 6 }));
    rc.circle(x, y, r * 2 - 4, solid('#4c4650', '#2a2530'));
    rc.circle(x, y, r, solid(metal, ink, 2.2));
    for (const a of [0.5, 2.6, 4.7]) rc.circle(x + Math.cos(a) * r * 0.28, y + Math.sin(a) * r * 0.28, 3.5, solid(ink, ink, 1));
  };
  const pole = (rc: Rc, x: number, top: number, from: number, c: string) => {
    rc.curve([[x, from], [x - 3, (top + from) / 2], [x - 1, top]], pen({ stroke: ink, strokeWidth: 3 }));
    rc.polygon([[x - 1, top], [x - 30, top + 9], [x - 1, top + 19]], solid(c, ink, 2));
  };
  const bolts = (rc: Rc, at: [number, number][]) => at.forEach(([x, y]) => rc.circle(x, y, 5, solid('#fff1d8', ink, 1.3)));
  const art: Record<RideKind, DrawFn> = {
    rhino: (rc) => {
      pole(rc, 36, 4, 66, '#ff5d4a');
      for (const y of [66, 78]) rc.path(`M 34 ${y} L 8 ${y - 8} L 6 ${y - 1} L 32 ${y + 8} Z`, solid('#8d8792', ink, 2));
      rc.path('M 20 112 L 26 74 L 72 70 L 84 84 L 134 86 L 146 112 Z', solid(rust, ink, 2.8));
      rc.path('M 92 88 L 130 90 L 136 104 L 92 104 Z', solid('#dcb27f', ink, 2));
      rc.line(30, 96, 84, 94, pen({ stroke: '#ffd27a', strokeWidth: 5 }));
      rc.path('M 138 96 Q 160 92 158 66 Q 168 100 144 114 Z', solid('#fff3cf', ink, 2.4)); // the horn
      bolts(rc, [[34, 84], [60, 80], [98, 96], [128, 97]]);
      wheel(rc, 44, 26); wheel(rc, 122, 24);
    },
    hopper: (rc) => {
      pole(rc, 30, 4, 74, '#3ab7c9');
      for (const [a, b, c, d] of [[44, 78, 62, 44], [62, 44, 98, 44], [98, 44, 112, 80]]) rc.line(a, b, c, d, pen({ stroke: ink, strokeWidth: 7, roughness: 0.5 }));
      for (const [a, b, c, d] of [[44, 78, 62, 44], [62, 44, 98, 44], [98, 44, 112, 80]]) rc.line(a, b, c, d, pen({ stroke: '#ffcf4d', strokeWidth: 3.6, roughness: 0.5 }));
      rc.path('M 20 100 Q 24 74 60 78 L 112 80 Q 150 84 152 104 Z', solid('#2fa7b8', ink, 2.8));
      rc.ellipse(140, 88, 15, 15, solid('#fff3a8', ink, 2.2));
      for (const y of [92]) rc.line(38, y, 120, y + 1, pen({ stroke: '#fff', strokeWidth: 4 }));
      for (const x of [40, 122]) for (let i = 0; i < 3; i++) rc.line(x - 6, 98 + i * 5, x + 6, 101 + i * 5, pen({ stroke: '#e6dcc8', strokeWidth: 3 }));
      wheel(rc, 38, 32, true); wheel(rc, 126, 32, true);
    },
    spiker: (rc) => {
      pole(rc, 26, 4, 70, '#ffcf4d');
      rc.path('M 14 114 L 14 72 L 96 70 L 100 92 L 142 94 L 148 114 Z', solid('#7d8f5a', ink, 2.8));
      rc.path('M 22 80 L 52 79 L 54 106 L 22 106 Z', solid(metal, ink, 2)); rc.path('M 60 79 L 88 78 L 92 106 L 62 106 Z', solid('#d98a4e', ink, 2));
      bolts(rc, [[27, 85], [48, 84], [27, 101], [49, 101], [66, 84], [84, 83], [67, 101], [87, 101]]);
      for (const x of [22, 38, 54, 70, 86]) rc.polygon([[x - 7, 72], [x, 54], [x + 7, 72]], solid('#fff1d8', ink, 2)); // spikes along the top
      for (const y of [98, 108]) rc.polygon([[144, y - 6], [162, y], [144, y + 6]], solid('#fff1d8', ink, 2));
      wheel(rc, 34, 23); wheel(rc, 82, 23); wheel(rc, 128, 23);
    },
  };
  for (const k of Object.keys(art) as RideKind[]) makeTexture(scene, `ride-${k}`, 172, 140, art[k], { grain: 0.22, shade: 0.12, sticker: 1.8 });
}

function drawCovers(scene: Phaser.Scene) {
  makeTexture(scene, 'cover-rock', 190, 124, (rc) => {
    const b: Blob[] = [[60, 86, 104, 84], [124, 78, 110, 100], [96, 60, 96, 84], [160, 100, 56, 52], [28, 104, 50, 44]];
    clump(rc, b, '#b9ada2', '#5e5149', 2.6);
    scribble(rc, b.slice(0, 3), '#ded5cb', '#94877c');
    rc.linearPath([[96, 30], [104, 52], [94, 66], [106, 88]], pen({ stroke: '#5e5149', strokeWidth: 2.2 }));
  }, { grain: 0.24, shade: 0.14 });
  makeTexture(scene, 'cover-bush', 190, 124, (rc) => {
    const b: Blob[] = [[46, 86, 82, 76], [98, 62, 100, 96], [146, 86, 82, 78], [96, 98, 150, 52]];
    clump(rc, b, '#4fae5a', '#1f6136', 2.6);
    scribble(rc, b.slice(0, 3), '#8fdc86', '#2f8a48');
    for (const [x, y] of [[50, 76], [92, 44], [128, 70], [158, 92], [84, 92]]) rc.circle(x, y, 12, solid('#ff6f91', '#a3324f', 1.8));
  }, { grain: 0.2 });
  makeTexture(scene, 'cover-scrap', 190, 124, (rc) => {
    const ink = '#4b3226';
    rc.polygon([[8, 122], [22, 60], [70, 52], [84, 122]], solid('#c8693a', ink));
    rc.polygon([[66, 122], [72, 22], [130, 14], [140, 122]], solid('#a9b0b5', ink));
    rc.polygon([[118, 122], [126, 62], [176, 72], [184, 122]], solid('#d9a35f', ink));
    rc.circle(52, 96, 50, solid('#4c4650', '#2a2530')); rc.circle(52, 96, 22, solid('#c9b8a4', ink, 2));
    for (const [x, y] of [[80, 34], [122, 28], [84, 110], [130, 108], [136, 74], [168, 80]]) rc.circle(x, y, 6, solid('#fff1d8', ink, 1.4));
    for (const y of [48, 66, 84]) rc.line(82, y, 130, y - 5, pen({ stroke: '#7f878d', strokeWidth: 3 }));
    rc.line(134, 98, 176, 96, pen({ stroke: '#8a5a2c', strokeWidth: 3 }));
  }, { grain: 0.24 });
}
