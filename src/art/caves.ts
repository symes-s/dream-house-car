/** Underground art (decision 0019): rock, icicles of stone, glowing crystals and the light they give. */
import type Phaser from 'phaser';
import { clump, makeTexture, mix, pen } from './sketch';

export const CRYSTAL_COLORS = ['#4de2ff', '#ff7ce0', '#8dff9a', '#ffd86b'] as const;
type CaveLook = 'cave' | 'crystal';
const ROCK: Record<CaveLook, { fill: string; crack: string; top: string; topEdge: string; back: string; far: string; mid: string }> = {
  cave:    { fill: '#8a6a55', crack: '#6b4f3e', top: '#a9c46a', topEdge: '#66803a', back: '#d9c3a8', far: '#c4a98b', mid: '#ab8b70' },
  crystal: { fill: '#5b5596', crack: '#443e78', top: '#8f86e0', topEdge: '#5a51ad', back: '#b9b0ea', far: '#968bd3', mid: '#766bb8' },
};
export const caveSky = (l: CaveLook) => ROCK[l].back;

export function drawCaveArt(scene: Phaser.Scene) {
  for (const look of ['cave', 'crystal'] as const) {
    const p = ROCK[look];
    makeTexture(scene, `rock-${look}`, 200, 200, (rc, ctx) => {
      ctx.fillStyle = p.fill;
      ctx.fillRect(0, 0, 200, 200);
      // cracks and pebbles kept clear of the edges, so tiles join without a seam
      for (const [x, y, w, h] of [[45, 40, 54, 30], [140, 70, 60, 40], [60, 130, 66, 38], [150, 160, 44, 26]]) {
        rc.ellipse(x, y, w, h, pen({ fill: mix(p.fill, '#ffffff', 0.09), fillStyle: 'solid', stroke: p.crack, strokeWidth: 2 }));
        rc.arc(x, y, w * 0.74, h * 0.7, Math.PI * 1.05, Math.PI * 1.5, false, pen({ stroke: mix(p.fill, '#ffffff', 0.28), strokeWidth: 3 }));
      }
      for (const [a, b, c, d] of [[96, 20, 112, 44], [20, 86, 42, 98], [104, 104, 120, 122], [92, 176, 112, 184]]) rc.line(a, b, c, d, pen({ stroke: p.crack, strokeWidth: 2.5 }));
    });
    makeTexture(scene, `rocktop-${look}`, 200, 34, (rc) => {
      rc.rectangle(-12, 6, 224, 14, pen({ fill: p.top, fillStyle: 'solid', stroke: p.topEdge, roughness: 0.6, bowing: 0 }));
      clump(rc, [[30, 18, 34, 18], [56, 17, 30, 12], [92, 18, 38, 20], [150, 18, 44, 18], [172, 17, 26, 12]], p.top, p.topEdge, 1.4);
      rc.line(8, 9, 192, 9, pen({ stroke: mix(p.top, '#ffffff', 0.4), strokeWidth: 2.4, roughness: 0.8 }));
    });
    makeTexture(scene, `ledge-${look}`, 100, 34, (rc) => {
      rc.rectangle(2, 4, 96, 18, pen({ fill: look === 'cave' ? '#d9a35f' : '#b9f0ff', fillStyle: 'solid', stroke: look === 'cave' ? '#7a5430' : '#3f8fb8' }));
      rc.line(16, 13, 84, 13, pen({ stroke: look === 'cave' ? '#7a5430' : '#3f8fb8', strokeWidth: 1.5 }));
    });
    makeTexture(scene, `icicle-${look}`, 60, 110, (rc) => {
      rc.polygon([[4, 0], [56, 0], [32, 104]], pen({ fill: p.fill, fillStyle: 'solid', stroke: p.crack }));
      rc.line(24, 8, 30, 70, pen({ stroke: p.crack, strokeWidth: 1.5 }));
    });
    // far walls: long hanging shards that wrap both ways, so the picture has no cut edges
    for (const [layer, fill, seed, n, size] of [['far', p.far, 7, 9, 150], ['mid', p.mid, 23, 6, 105]] as const) {
      makeTexture(scene, `bg-${look}-${layer}`, 1280, 720, (rc) => {
        let s = seed as number;
        const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
        for (let i = 0; i < n; i++) {
          const x = (i + rand() * 0.5) * (1280 / n), y = rand() * 720, w = size * (0.6 + rand() * 0.6), h = 150 + rand() * 150;
          for (const dx of [-1280, 0, 1280]) for (const dy of [-720, 0, 720]) {
            const at = (px: number, py: number): [number, number] => [x + dx + px, y + dy + py];
            rc.polygon([at(0, -h * 0.55), at(w * 0.42, -h * 0.2), at(w * 0.3, h * 0.2), at(w * 0.06, h), at(-w * 0.28, h * 0.25), at(-w * 0.46, -h * 0.15)],
              pen({ fill, fillStyle: 'solid', stroke: fill, roughness: 0.6 }));
          }
        }
      });
    }
    const plat = `platform-${look}`;
    makeTexture(scene, plat, 180, 50, (rc) => rc.rectangle(6, 10, 168, 30, pen({ fill: p.top, fillStyle: 'solid', stroke: p.topEdge })));
    makeTexture(scene, `ground-${look}`, 200, 80, (rc) => rc.rectangle(2, 6, 196, 70, pen({ fill: p.fill, fillStyle: 'solid', stroke: p.crack })));
  }
  CRYSTAL_COLORS.forEach((c, i) => makeTexture(scene, `crystal-${i}`, 130, 150, (rc) => {
    const shard = (x: number, w: number, h: number, lean: number) => {
      rc.polygon([[x - w / 2, 146], [x - w / 2 + lean, 146 - h * 0.75], [x + lean * 1.4, 146 - h], [x + w / 2 + lean, 146 - h * 0.72], [x + w / 2, 146]], pen({ fill: c, fillStyle: 'solid', stroke: '#fff', strokeWidth: 3 }));
      rc.line(x, 140, x + lean * 1.3, 146 - h * 0.8, pen({ stroke: '#fff', strokeWidth: 2 }));
    };
    shard(32, 26, 70, -10);
    shard(98, 28, 82, 12);
    shard(64, 38, 136, 0);
  }));
  makeTexture(scene, 'cave-door', 150, 180, (rc) => {
    rc.ellipse(75, 105, 126, 150, pen({ fill: '#8a6a55', fillStyle: 'solid', stroke: '#4a3527', strokeWidth: 4 }));
    rc.ellipse(75, 116, 86, 116, pen({ fill: '#241a33', fillStyle: 'solid', stroke: '#4a3527' }));
    rc.polygon([[52, 172], [58, 120], [70, 104], [80, 124], [84, 172]], pen({ fill: '#4de2ff', fillStyle: 'solid', stroke: '#fff', strokeWidth: 2 }));
  });
  // a soft round light: white in the middle, nothing at the rim
  makeTexture(scene, 'light', 256, 256, (_rc, ctx) => {
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }, { grain: 0 });
}
