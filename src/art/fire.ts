import type Phaser from 'phaser';
import type { DragonColor } from '../creatures';
import { makeTexture, mix, pen } from './sketch';

/** Every dragon has fire of its own colour: a dark rim, the flame, and a bright middle (decision 0039). */
export const FIRE_LOOK: Record<DragonColor, { rim: string; flame: string; core: string; glow: number }> = {
  green: { rim: '#c93a1c', flame: '#ff8a2e', core: '#ffe680', glow: 0xff9a3a },
  orange: { rim: '#8c1430', flame: '#ff4b2b', core: '#ffbd3a', glow: 0xff5a2a },
  purple: { rim: '#4b1f9e', flame: '#c652ea', core: '#ffd6fb', glow: 0xc45aff },
};

export function drawFire(scene: Phaser.Scene) {
  for (const [color, { rim, flame, core }] of Object.entries(FIRE_LOOK)) {
    const solid = (fill: string, stroke = fill, strokeWidth = 1, seed = 3) => pen({ fill, fillStyle: 'solid', stroke, strokeWidth, roughness: 1, seed });
    // one lick of flame: round where it is hot (the middle of the picture), with a tip curling forwards and up
    [rim, flame, mix(flame, core, 0.55), core].forEach((c, n) => makeTexture(scene, `fire-${color}-${n}`, 140, 140, (rc) => {
      rc.path('M 44 54 C 58 38 88 40 96 14 C 112 30 116 44 108 58 C 118 56 124 50 128 42 C 132 72 112 104 74 102 C 38 100 28 72 44 54 Z', solid(c, c, 1, n + 2));
    }, { grain: n === 1 ? 0.12 : 0 }));
    // a tongue of flame standing on the ground, leaning the way the fire blows
    makeTexture(scene, `flame-${color}`, 84, 110, (rc) => {
      rc.path('M 8 106 Q -2 74 18 58 Q 20 72 28 74 Q 24 34 58 6 Q 52 36 66 48 Q 72 44 72 34 Q 88 66 76 106 Z', solid(flame, rim, 4));
      rc.path('M 24 106 Q 18 86 32 78 Q 38 60 52 46 Q 50 66 60 78 Q 68 90 62 106 Z', solid(core));
    }, { grain: 0.12 });
  }
  makeTexture(scene, 'scorch', 360, 26, (rc, ctx) => {
    ctx.fillStyle = 'rgba(48,28,30,.75)';
    for (const [x, w, h] of [[60, 104, 14], [130, 130, 18], [214, 140, 20], [296, 112, 14]]) { ctx.beginPath(); ctx.ellipse(x, 13, w / 2, h / 2, 0, 0, 7); ctx.fill(); }
    for (const [x, l] of [[56, 30], [112, 40], [176, 34], [232, 44], [290, 26]]) rc.line(x, 12, x + l, 14, pen({ stroke: '#ff8a3a', strokeWidth: 2.6, roughness: 1.8 }));
  }, { grain: 0.2 });
}
