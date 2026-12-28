/**
 * Lava that glows and bubbles, and waterfalls with foam and mist (decision 0038). Only looks: where the lava hurts you
 * is still decided in `src/level.ts`, and nothing here changes it. Only what is on the screen moves.
 */
import Phaser from 'phaser';
import { LAVA_H } from '../art/liquids';
import { calm, some } from '../calm';
import { sound } from '../sound/sound';

type Pool = { x: number; w: number; top: number; front: Phaser.GameObjects.TileSprite; back: Phaser.GameObjects.TileSprite; glow: Phaser.GameObjects.Image; wait: number; ember: number; bubbles: { pic: Phaser.GameObjects.Image; age: number; size: number }[] };
type Fall = { x: number; top: number; h: number; sheet: Phaser.GameObjects.TileSprite; streaks: Phaser.GameObjects.TileSprite; foam: Phaser.GameObjects.Image[]; wait: number; hot: boolean };
const GROW = 900, HOLD = 260;

export class Liquids {
  private pools: Pool[] = [];
  private falls: Fall[] = [];
  private drops?: Phaser.GameObjects.Particles.ParticleEmitter;
  private embers?: Phaser.GameObjects.Particles.ParticleEmitter;
  private spray?: Phaser.GameObjects.Particles.ParticleEmitter;
  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const tick = (_t: number, dt: number) => this.update(Math.min(dt, 50));
    scene.events.on(Phaser.Scenes.Events.UPDATE, tick);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, tick));
  }

  /** A pool of lava. `top` is where its picture starts, `h` how deep it is. */
  lava(x: number, top: number, w: number, h: number, depth = 0) {
    const s = this.scene;
    this.drops ??= s.add.particles(0, 0, 'lava-drop', { emitting: false, lifespan: 620, speedX: { min: -90, max: 90 }, speedY: { min: -230, max: -90 }, gravityY: 620, scale: { start: 0.75, end: 0.2 } }).setDepth(1);
    this.embers ??= s.add.particles(0, 0, 'ember', { emitting: false, lifespan: { min: 1300, max: 2300 }, speedX: { min: -16, max: 16 }, speedY: { min: -70, max: -30 }, scale: { start: 1, end: 0.2 }, alpha: { start: 1, end: 0 } }).setDepth(1);
    const deep = Math.min(h, LAVA_H);
    const glow = s.add.image(x + w / 2, top + 16, 'light').setTint(0xff7a1e).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(w + 180, 250).setDepth(depth - 1.5);
    const back = s.add.tileSprite(x, top - 5, w, Math.min(deep, 60), 'lava-back').setOrigin(0).setDepth(depth - 0.02);
    const front = s.add.tileSprite(x, top, w, deep, 'lava-front').setOrigin(0).setDepth(depth);
    front.tilePositionX = back.tilePositionX = x;
    const bubbles = Array.from({ length: Math.max(1, Math.min(4, Math.round(w / 190))) }, () => ({ pic: s.add.image(0, 0, 'lava-bubble').setOrigin(0.5, 0.9).setDepth(depth + 0.01).setVisible(false), age: -1, size: 1 }));
    this.pools.push({ x, w, top, front, back, glow, bubbles, wait: 300 + Math.random() * 900, ember: 0 });
  }

  /** `hot`: it lands in lava, so it makes steam and no pool. */
  waterfall(x: number, top: number, h: number, hot = false) {
    const s = this.scene;
    this.spray ??= s.add.particles(0, 0, 'light', { emitting: false, lifespan: { min: 700, max: 1300 }, speedX: { min: -60, max: 60 }, speedY: { min: -80, max: -20 }, gravityY: 40, scale: { start: 0.1, end: 0.3 }, alpha: { start: 0.55, end: 0 } }).setDepth(-3.5);
    if (!hot) s.add.image(x, top + h - 4, 'fall-pool').setDepth(-5.1);
    const sheet = s.add.tileSprite(x, top, 132, h, 'fall-sheet').setOrigin(0.5, 0).setDepth(-5);
    const streaks = s.add.tileSprite(x, top, 132, h, 'fall-streaks').setOrigin(0.5, 0).setDepth(-4.9);
    s.add.image(x, top + h - 34, 'light').setDisplaySize(250, 130).setAlpha(0.55).setDepth(-4.5);
    s.add.image(x, top + 2, 'fall-foam').setScale(1.45, 0.7).setDepth(-4);
    const foam = [-52, -18, 20, 54].map((dx, i) => s.add.image(x + dx, top + h - 2, 'fall-foam').setOrigin(0.5, 0.75).setScale(0.62 + (i % 2) * 0.14).setDepth(-4));
    this.falls.push({ x, top, h, sheet, streaks, foam, wait: 0, hot });
  }

  /** You touched it. */
  splat(x: number, y: number) { this.drops?.explode(some(16), x, y); }

  private update(dt: number) {
    const v = this.scene.cameras.main.worldView, t = this.scene.time.now, quiet = calm.on();
    const seen = (x0: number, x1: number, y0: number, y1: number) => x1 > v.x - 60 && x0 < v.right + 60 && y1 > v.y - 60 && y0 < v.bottom + 60;
    for (const p of this.pools) {
      if (!seen(p.x, p.x + p.w, p.top - 120, p.top + 80)) continue;
      const rise = Math.sin(t / 830 + p.x) * 2;
      p.front.tilePositionX = p.x + t * 0.022;
      p.back.tilePositionX = p.x - t * 0.012;
      p.front.y = p.top + rise;
      p.back.y = p.top - 5 - rise;
      p.glow.setAlpha(0.42 + (quiet ? 0 : Math.sin(t / 700 + p.x) * 0.07));
      p.wait -= dt;
      for (const b of p.bubbles) {
        if (b.age < 0) {
          if (p.wait > 0) continue;
          p.wait = 500 + Math.random() * 1100;
          b.age = 0;
          b.size = 0.45 + Math.random() * 0.6;
          b.pic.setPosition(p.x + 26 + Math.random() * (p.w - 52), 0).setVisible(true);
        }
        b.age += dt;
        const f = Math.min(1, b.age / GROW), swell = b.size * (1 - (1 - f) ** 2);
        b.pic.setScale(swell * (1 + Math.sin(b.age / 70) * 0.05), swell).setY(p.front.y + 24);
        b.pic.x += dt * -0.022; // it goes along with the lava
        if (b.age > GROW + HOLD || b.pic.x < p.x + 14) {
          b.age = -1;
          b.pic.setVisible(false);
          this.drops!.explode(some(4), b.pic.x, b.pic.y - 22 * b.size);
        }
      }
      if ((p.ember -= dt) < 0) {
        p.ember = (quiet ? 520 : 240) * (200 / Math.min(600, Math.max(200, p.w))) * (0.6 + Math.random() * 0.8);
        this.embers!.emitParticleAt(p.x + 10 + Math.random() * (p.w - 20), p.top + 14, 1);
      }
    }
    for (const f of this.falls) {
      if (!seen(f.x - 130, f.x + 130, f.top - 20, f.top + f.h + 40)) continue;
      sound.water(0.8 * Math.max(0, 1 - Math.abs(f.x - v.centerX) / 750), 0.35);
      f.sheet.tilePositionY = -t * 0.13;
      f.streaks.tilePositionY = -t * 0.3;
      f.foam.forEach((g, i) => { g.y = f.top + f.h - 2 + Math.sin(t / 190 + i * 1.9) * 2.5; g.scaleY = g.scaleX * (1 + Math.sin(t / 260 + i * 2.3) * 0.09); });
      if ((f.wait -= dt) < 0) { f.wait = (quiet ? 320 : 150) / (f.hot ? 2 : 1); this.spray!.emitParticleAt(f.x + (Math.random() - 0.5) * 130, f.top + f.h - 12, 1); }
    }
  }
}
