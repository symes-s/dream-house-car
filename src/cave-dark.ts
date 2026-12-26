import type Phaser from 'phaser';

export type Lamp = { x: number; y: number; r: number };

/** The dark of a cave: one dim sheet over the view with a soft hole at every lamp. Half size, so an iPad stays quick. */
export class CaveDark {
  private sheet: Phaser.GameObjects.RenderTexture;
  private hole: Phaser.GameObjects.Image;
  private dark: number;
  private lamps: Lamp[];

  constructor(scene: Phaser.Scene, dark: number, lamps: Lamp[]) {
    this.dark = dark;
    this.lamps = lamps;
    const { width: w, height: h } = scene.scale;
    this.sheet = scene.add.renderTexture(0, 0, w / 2, h / 2).setOrigin(0).setScale(2).setScrollFactor(0).setDepth(6);
    this.hole = scene.make.image({ key: 'light' }, false);
  }

  update(cam: Phaser.Cameras.Scene2D.Camera, movers: Lamp[], tSec: number) {
    this.sheet.clear().fill(0x120c2b, this.dark);
    for (const l of [...this.lamps, ...movers]) {
      const x = l.x - cam.scrollX, y = l.y - cam.scrollY;
      if (x < -l.r || y < -l.r || x > cam.width + l.r || y > cam.height + l.r) continue;
      const r = l.r * (1 + 0.03 * Math.sin(tSec * 3 + l.x));
      this.sheet.erase(this.hole.setScale(r / 256), x / 2, y / 2);
    }
  }
}
