import type Phaser from 'phaser';
import { makeTexture, pen } from './sketch';

/**
 * Art for kid-designed Design Studio ideas (2026-12-09): lava, checkpoint flags, the candy planet.
 * Placeholders until she draws her own (see /add-drawing).
 */
export function drawHerIdeas(scene: Phaser.Scene) {
  // Lava: "Level 1 needs something tricky to jump over!" -> "Lava"
  makeTexture(scene, 'lava', 200, 60, (rc, ctx) => {
    // every wave repeats across the picture, so pools join up and can flow
    const band = (y: number, h: number, k: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath(); ctx.moveTo(0, 60);
      for (let x = 0; x <= 200; x += 4) ctx.lineTo(x, y + Math.sin((x / 200) * Math.PI * 2 * k + y) * h);
      ctx.lineTo(200, 60); ctx.fill();
    };
    band(12, 4, 2, '#b3200e');
    band(15, 4, 2, '#ffd84d');
    band(20, 4, 2, '#ff9a2e');
    band(29, 4, 3, '#ff6a24');
    band(44, 3, 2, '#e23c17');
    for (const [x, y, r] of [[34, 38, 14], [92, 30, 10], [150, 42, 16], [118, 50, 8], [70, 52, 9]]) rc.circle(x, y, r, pen({ fill: '#ffc83f', fillStyle: 'solid', strokeWidth: 1.8, stroke: '#c93410', roughness: 0.8 }));
  }, { grain: 0.18 });

  // Checkpoint flag (grey until you reach it, then green)
  for (const [key, color] of [['flag', '#c9c4d6'], ['flag-on', '#3ecf7a']] as const) {
    makeTexture(scene, key, 70, 130, (rc) => {
      rc.line(12, 8, 12, 126, pen({ strokeWidth: 6, stroke: '#6b4426' }));
      rc.line(11, 10, 11, 124, pen({ strokeWidth: 2, stroke: '#c98e52' }));
      rc.path('M 14 10 Q 32 4 44 14 Q 54 21 66 18 Q 58 32 64 46 Q 48 50 38 42 Q 26 36 14 46 Z', pen({ fill: color, fillStyle: 'solid', strokeWidth: 2.6, roughness: 0.8, stroke: key === 'flag' ? '#6d6880' : '#1c7a45' }));
      if (key === 'flag-on') rc.polygon([[36, 15], [39, 23], [47, 24], [41, 29], [43, 37], [36, 32], [29, 36], [31, 28], [25, 23], [33, 23]], pen({ fill: '#fff6a8', fillStyle: 'solid', stroke: '#1c7a45', strokeWidth: 1.2, roughness: 0.4 }));
      rc.circle(12, 6, 9, pen({ fill: '#ffd23f', fillStyle: 'solid', strokeWidth: 1.8 }));
    }, { grain: 0.18, sticker: 1.6 });
  }

  // Candy planet: "Whoa, the car zooms into space! What do you find up there?" -> "A candy planet"
  makeTexture(scene, 'candy-planet', 420, 420, (rc) => {
    rc.circle(210, 210, 360, pen({ fill: '#ff9ad5', fillStyle: 'solid' }));
    rc.circle(210, 210, 360, pen({ fill: '#ffffff', fillStyle: 'hachure', hachureGap: 22, stroke: 'none' }));
    // lollipops and gumdrops on top
    const sweets: [number, number, string][] = [[140, 120, '#7be0ff'], [270, 100, '#ffe14d'], [320, 220, '#9b6bff'], [120, 260, '#6fe39a'], [230, 300, '#ff6f61']];
    for (const [x, y, c] of sweets) {
      rc.circle(x, y, 54, pen({ fill: c, fillStyle: 'solid' }));
      rc.arc(x, y, 30, 30, 0, Math.PI * 1.6, false, pen({ stroke: '#ffffff', strokeWidth: 4 }));
    }
  });

  makeTexture(scene, 'space-star', 24, 24, (rc) => {
    rc.polygon([[12, 1], [15, 9], [23, 12], [15, 15], [12, 23], [9, 15], [1, 12], [9, 9]], pen({ fill: '#fff6a8', fillStyle: 'solid', strokeWidth: 1.5 }));
  });
}
