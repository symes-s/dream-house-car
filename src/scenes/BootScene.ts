import Phaser from 'phaser';
import { drawWorld } from '../art/world';
import { drawCar, drawFlame } from '../art/car';
import { design } from '../game-config';
import { drawHerIdeas } from '../art/her-ideas';
import { drawJungleArt } from '../art/jungle';
import { drawLiquids } from '../art/liquids';
import { drawCaveArt } from '../art/caves';
import { drawCreatureArt } from '../art/creatures';
import { drawAdventureArt } from '../art/adventure';
import { drawContentArt } from '@content/art';

/**
 * Draws all the code-made art, then loads any of HER drawings listed in
 * public/drawings/drawings.json. A drawing with the same key as a built-in
 * texture (e.g. "car", "player0", "sparkle") replaces it.
 *
 * Photos of paper drawings work: near-white pixels are made transparent.
 */
export class BootScene extends Phaser.Scene {
  /** "car": "car.png"  or  "car": { "file": "car.jpg", "whiteCutoff": 180 } for greyer photos */
  private drawings: Record<string, string | { file: string; whiteCutoff?: number }> = {};

  constructor() {
    super('boot');
  }

  preload() {
    this.load.json('drawings', 'drawings/drawings.json');
  }

  create() {
    drawWorld(this);
    drawCar(this, design.rooms.filter((r) => r.build?.status === 'ready')); // the outside shows the floorplan
    drawFlame(this);
    drawHerIdeas(this);
    drawJungleArt(this);
    drawLiquids(this);
    drawCaveArt(this);
    drawCreatureArt(this);
    drawAdventureArt(this);
    drawContentArt(this); // your own art wins

    this.drawings = this.cache.json.get('drawings') ?? {};
    const entries = Object.entries(this.drawings).filter(([k]) => !k.startsWith('_'));
    if (entries.length === 0) return this.scene.start('play');

    if (this.drawings.car && !this.drawings['car-flying']) this.textures.remove('car-flying'); // her own car flies as she drew it
    for (const [key, d] of entries) this.load.image(`raw-${key}`, `drawings/${typeof d === 'string' ? d : d.file}`);
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      for (const [key, d] of entries) {
        if (this.textures.exists(`raw-${key}`)) this.useDrawing(key, typeof d === 'string' ? 215 : (d.whiteCutoff ?? 215));
      }
      this.scene.start('play');
    });
    this.load.start();
  }

  /** Paper photo -> transparent sprite, scaled to the size of the built-in art it replaces. */
  private useDrawing(key: string, cutoff: number) {
    const img = this.textures.get(`raw-${key}`).getSourceImage() as HTMLImageElement;
    const target = this.textures.exists(key) ? this.textures.get(key).getSourceImage() : img;
    const scale = Math.min(target.width / img.width, target.height / img.height);
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h);
    for (let i = 0; i < data.data.length; i += 4) {
      const [r, g, b] = [data.data[i], data.data[i + 1], data.data[i + 2]];
      if (r > cutoff && g > cutoff && b > cutoff) data.data[i + 3] = 0;
    }
    ctx.putImageData(data, 0, 0);

    if (this.textures.exists(key)) this.textures.remove(key);
    this.textures.addCanvas(key, canvas);
  }
}
