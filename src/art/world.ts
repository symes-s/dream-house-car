import type Phaser from 'phaser';
import { config } from '../game-config';
import { clump, makeTexture, mix, pen } from './sketch';
import { drawGoldCloud } from './ground';
import { makeAvatarTextures } from './avatar2d';
import { loadAvatar } from '../avatar/store';

/** Every procedural drawing besides the car. Swap any of these for her real drawings later. */
export function drawWorld(scene: Phaser.Scene) {
  // Notebook-paper background tile
  makeTexture(scene, 'paper', 256, 256, (rc, ctx, w, h) => {
    ctx.fillStyle = config.world.paperColor;
    ctx.fillRect(0, 0, w, h);
    for (let y = 32; y < h; y += 32) rc.line(0, y, w, y, pen({ stroke: config.world.lineColor, strokeWidth: 1.5, roughness: 0.6 }));
  }, { grain: 0 });

  // Stick-figure kid (two walk frames), drawn from this player's avatar (/avatar page)
  makeAvatarTextures(scene, 'player', loadAvatar());

  // A golden cloud: the daredevil shortcut, so it stands out from the normal ones
  drawGoldCloud(scene);

  // Dream sparkle collectible
  makeTexture(scene, 'sparkle', 40, 40, (rc) => {
    const pts: [number, number][] = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 18 : 8;
      const a = (Math.PI / 5) * i - Math.PI / 2;
      pts.push([20 + Math.cos(a) * r, 20 + Math.sin(a) * r]);
    }
    const c = config.world.sparkleColor;
    rc.polygon(pts, pen({ fill: c, fillStyle: 'solid', strokeWidth: 2, roughness: 0.8, stroke: mix(c, '#2a2050', 0.65) }));
    rc.line(16, 13, 14, 19, pen({ stroke: '#fff', strokeWidth: 2.4, roughness: 0.4 }));
  }, { grain: 0.14, shade: 0.25, sticker: 1.8 });

  // Little puff cloud for air jumps
  makeTexture(scene, 'puff', 70, 40, (rc) => {
    clump(rc, [[20, 23, 26, 22], [36, 18, 30, 26], [51, 23, 24, 20]], '#ffffff', '#9fb3cc', 1.4);
  });

  // A ring that grows where something got bopped (white, so it can be tinted)
  makeTexture(scene, 'ring', 120, 120, (rc) => rc.circle(60, 60, 104, pen({ stroke: '#ffffff', strokeWidth: 7, roughness: 1.4 })));

  // An eagle's feather
  makeTexture(scene, 'feather', 30, 14, (rc) => { rc.path('M 2 8 Q 12 0 28 5 Q 18 14 2 8 Z', pen({ fill: '#4a3527', fillStyle: 'solid', stroke: '#2b1e16', strokeWidth: 1.2, roughness: 0.5 })); rc.line(4, 8, 24, 6, pen({ stroke: '#c98e52', strokeWidth: 1.2, roughness: 0.4 })); });

  // A petal on the breeze
  makeTexture(scene, 'petal', 18, 14, (rc) => rc.path('M 2 9 Q 6 1 16 4 Q 13 13 2 9 Z', pen({ fill: '#ffb3d4', fillStyle: 'solid', stroke: '#d97aa8', strokeWidth: 1.2, roughness: 0.5 })));

  // Sun
  makeTexture(scene, 'sun', 160, 160, (rc) => {
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI / 6) * i, out = i % 2 ? 68 : 76, at = (r: number, d: number): [number, number] => [80 + Math.cos(a + d) * r, 80 + Math.sin(a + d) * r];
      rc.polygon([at(50, -0.13), at(out, 0), at(50, 0.13)], pen({ fill: '#ffc83a', fillStyle: 'solid', stroke: '#e08a1e', strokeWidth: 2, roughness: 0.9 }));
    }
    rc.circle(80, 80, 84, pen({ fill: '#ffd94f', fillStyle: 'solid', stroke: '#d98a1e', strokeWidth: 3 }));
    rc.arc(80, 80, 62, 62, Math.PI * 1.05, Math.PI * 1.45, false, pen({ stroke: '#fff3b8', strokeWidth: 6 }));
  }, { grain: 0.2 });

  // Hearts for the top of the screen
  for (const [key, fill] of [['heart', '#ff5f7e'], ['heart-empty', '#fffdf0']] as const) {
    makeTexture(scene, key, 44, 40, (rc) => {
      rc.path('M 22 36 C 4 24 3 8 13 6 C 19 5 22 11 22 13 C 22 11 26 5 32 6 C 41 8 40 24 22 36 Z', pen({ fill, fillStyle: 'solid', stroke: '#8f2743', strokeWidth: 2.4, roughness: 0.8 }));
      if (key === 'heart') rc.arc(14, 14, 10, 10, Math.PI, Math.PI * 1.6, false, pen({ stroke: '#ffd3dc', strokeWidth: 3, roughness: 0.4 }));
    }, { grain: 0.16, sticker: 2 });
  }
}
