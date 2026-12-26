import type Phaser from 'phaser';
import { makeTexture, pen } from './sketch';

/** The adventure signpost beside the car (original line-art in the game's crayon style). */
export function drawAdventureArt(scene: Phaser.Scene) {
  makeTexture(scene, 'adventure-signpost', 200, 280, (rc) => {
    // a stout wooden post with a little grassy mound
    rc.ellipse(100, 268, 120, 24, pen({ fill: '#7bd66b', fillStyle: 'solid', stroke: '#2f7a3a', strokeWidth: 2 }));
    rc.rectangle(88, 50, 24, 215, pen({ fill: '#c98e52', fillStyle: 'solid', stroke: '#5a3a1c', strokeWidth: 3 }));
    // three arrow boards pointing off into the jungle
    const board = (y: number, dir: 1 | -1, fill: string) => {
      const x0 = dir === 1 ? 40 : 160;
      rc.polygon(
        [[x0, y], [x0 + dir * 100, y], [x0 + dir * 128, y + 20], [x0 + dir * 100, y + 40], [x0, y + 40]],
        pen({ fill, fillStyle: 'solid', stroke: '#5a3a1c', strokeWidth: 3 }),
      );
      rc.line(x0 + dir * 20, y + 20, x0 + dir * 90, y + 20, pen({ stroke: '#5a3a1c', strokeWidth: 2 }));
    };
    board(78, 1, '#ffd23f');
    board(128, -1, '#ff9ad5');
    board(178, 1, '#8fd3ff');
    // a star on top, and a curly vine round the post
    rc.polygon([[100, 4], [108, 26], [132, 26], [113, 40], [120, 62], [100, 49], [80, 62], [87, 40], [68, 26], [92, 26]], pen({ fill: '#fff6a8', fillStyle: 'solid', stroke: '#e0a92e', strokeWidth: 3 }));
    rc.curve([[92, 250], [112, 220], [90, 190], [112, 160], [90, 130]], pen({ stroke: '#2f7a3a', strokeWidth: 3 }));
    rc.circle(112, 160, 14, pen({ fill: '#ff7cba', fillStyle: 'solid', strokeWidth: 2 }));
  });
}
