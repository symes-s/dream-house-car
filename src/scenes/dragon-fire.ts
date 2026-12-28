/**
 * A dragon's breath (decision 0039): sparks rush into its mouth, flames pour out and run along the ground, and then it
 * coughs smoke. Only looks: where the fire is hot is `fireBox` in `src/creatures.ts`, and the flames fill exactly that.
 */
import Phaser from 'phaser';
import { FIRE_LOOK } from '../art/fire';
import { calm, some } from '../calm';
import { FIRE, flameAt, flamesOut, type DragonColor, type DragonNow } from '../creatures';
import { GROUND_TOP } from '../physics';

const BLOBS = 20, TONGUES = 9, SPARKS = 10;
/** Where its mouth is, out from its middle and up from the ground. */
const MOUTH = { puff: { out: 127, up: 190 }, tired: { out: 140, up: 40 } };

export class DragonFire {
  private scene: Phaser.Scene;
  /** One behind the other: the dark rim, the flame, and two brighter middles. So they melt into one shape. */
  private layers: Phaser.GameObjects.Image[][];
  private tongues: Phaser.GameObjects.Image[];
  private sparks: Phaser.GameObjects.Image[];
  private glow: Phaser.GameObjects.Image;
  private scorch: Phaser.GameObjects.Image;
  private embers: Phaser.GameObjects.Particles.ParticleEmitter;
  private smoke: Phaser.GameObjects.Particles.ParticleEmitter;
  /** A kid's own drawing of the fire is used as it is. */
  private hers?: Phaser.GameObjects.Image;
  private emberIn = 0;
  private smokeIn = 0;
  private last = 0;

  constructor(scene: Phaser.Scene, color: DragonColor) {
    this.scene = scene;
    const look = FIRE_LOOK[color], pic = (key: string, depth: number) => scene.add.image(0, 0, key).setDepth(depth).setVisible(false);
    this.scorch = pic('scorch', 0.05);
    this.glow = pic('light', 0.9).setTint(look.glow).setBlendMode(Phaser.BlendModes.ADD);
    this.tongues = Array.from({ length: TONGUES }, () => pic(`flame-${color}`, 0.95).setOrigin(0.5, 1));
    this.layers = [0, 1, 2, 3].map((n) => Array.from({ length: BLOBS }, () => pic(`fire-${color}-${n}`, 1 + n / 100)));
    this.sparks = Array.from({ length: SPARKS }, () => pic(`fire-${color}-1`, 1));
    this.embers = scene.add.particles(0, 0, `fire-${color}-1`, { emitting: false, lifespan: { min: 500, max: 1100 }, speedX: { min: -40, max: 40 }, speedY: { min: -190, max: -70 }, scale: { start: 0.09, end: 0.02 }, alpha: { start: 1, end: 0 } }).setDepth(1.05);
    this.smoke = scene.add.particles(0, 0, 'puff', { emitting: false, lifespan: { min: 800, max: 1300 }, speedX: { min: -22, max: 22 }, speedY: { min: -95, max: -45 }, scale: { start: 0.35, end: 0.95 }, alpha: { start: 0.85, end: 0 }, tint: [0x8d8794, 0xb5b0ba] }).setDepth(1.06);
    if (scene.cache.json.get('drawings')?.['dragon-fire']) this.hers = pic('dragon-fire', 1);
  }

  /** `x` is the middle of the dragon, `dir` the way it faces. */
  update(now: DragonNow, dir: 1 | -1, t: number) {
    const { x, mood, into } = now, v = this.scene.cameras.main.worldView, dt = Math.min(0.05, Math.max(0, t - this.last));
    this.last = t;
    if (x + 560 < v.x || x - 560 > v.right) return this.hide();
    const quiet = calm.on(), out = flamesOut(now), at = (o: number) => x + dir * o;

    if (this.hers) {
      this.hers.setVisible(mood === 'fire').setFlipX(dir < 0).setPosition(at(FIRE.from + FIRE.reach / 2), GROUND_TOP - FIRE.h / 2 - 8).setDisplaySize(FIRE.reach + 20, FIRE.h + 30);
    } else {
      for (let i = 0; i < BLOBS; i++) {
        const k = (i / BLOBS + t * 1.9) % 1, f = flameAt(k), on = !!out && k >= out.from && k <= out.to;
        // some licks ride high and some low, and no two are the same size: that makes the ragged edge
        const row = [0.35, -0.3, 0.05][i % 3], r = f.r * (0.72 + 0.1 * Math.sin(i * 5.1) + 0.05 * Math.sin(t * 17 + i * 1.7));
        const px = at(f.out), py = GROUND_TOP - f.up + f.r * row + Math.sin(t * 13 + i * 2.4) * 4 * k, turn = dir * (0.35 - 0.5 * k + 0.22 * Math.sin(t * 11 + i * 2.2));
        this.layers.forEach((layer, n) => {
          const size = n === 0 ? r + 4 : n === 1 ? r : n === 2 ? r * (0.82 - k * 0.2) : r * (0.6 - k * 0.38);
          layer[i].setVisible(on).setPosition(px, py + (n > 1 ? r * 0.1 : 0)).setScale(size / 34).setFlipX(dir < 0).setRotation(turn);
        });
      }
      this.tongues.forEach((g, i) => {
        const k = i / (TONGUES - 1), o = 98 + k * (FIRE.from + FIRE.reach - 112), lick = 0.78 + 0.22 * Math.sin(t * 15 + i * 2.1);
        g.setVisible(!!out && k >= out.from && k <= out.to).setPosition(at(o), GROUND_TOP + 5).setScale((0.95 + (i % 3) * 0.12) * dir, (i === 0 ? 0.75 : 1.05) * lick);
      });
    }

    // breathing in: sparks rush to its mouth, and it glows brighter and brighter
    const puffing = mood === 'puff', full = puffing ? Math.min(1, into / 1.2) : 0;
    this.sparks.forEach((s, i) => {
      const k = (i / SPARKS + t * 1.3) % 1, a = i * 2.4 + 0.5, far = (1 - k) * 125;
      s.setVisible(puffing && !(quiet && i % 2)).setPosition(at(MOUTH.puff.out + Math.abs(Math.cos(a)) * far), GROUND_TOP - MOUTH.puff.up + Math.sin(a) * far * 0.8).setScale((0.04 + k * 0.08) * (0.5 + full * 0.5)).setAlpha(Math.min(1, k * 2.5));
    });
    this.glow.setVisible(puffing || !!out);
    if (puffing && !out) this.glow.setPosition(at(MOUTH.puff.out), GROUND_TOP - MOUTH.puff.up).setDisplaySize(60 + full * 130, 60 + full * 130).setAlpha(0.25 + full * 0.5);
    else if (out) this.glow.setPosition(at(260), GROUND_TOP - 55).setDisplaySize(620, 330).setAlpha((out.to - out.from) * (0.42 + (quiet ? 0 : Math.sin(t * 19) * 0.05)));

    // the ground stays burnt for a little while
    const burnt = mood === 'fire' ? Math.min(1, into / 0.6) : mood === 'tired' ? Math.max(0, 1 - into / 2.4) : 0;
    this.scorch.setVisible(burnt > 0).setAlpha(burnt * 0.9).setPosition(at(FIRE.from + FIRE.reach / 2 + 8), GROUND_TOP + 7).setFlipX(dir < 0);

    if (mood === 'fire' && (this.emberIn -= dt) < 0) {
      this.emberIn = quiet ? 0.12 : 0.045;
      const f = flameAt(0.15 + Math.random() * 0.85);
      this.embers.emitParticleAt(at(f.out), GROUND_TOP - f.up - f.r * 0.5, 1);
    }
    if (mood === 'tired' && into < 1.7 && (this.smokeIn -= dt) < 0) {
      this.smokeIn = quiet ? 0.36 : 0.2;
      this.smoke.emitParticleAt(at(MOUTH.tired.out + 10), GROUND_TOP - MOUTH.tired.up, 1);
    }
  }

  /** Somebody got toasted here. */
  toast(x: number, y: number) {
    this.smoke.explode(some(8), x, y);
    this.embers.explode(some(10), x, y);
  }

  hide() {
    for (const p of [...this.layers.flat(), ...this.tongues, ...this.sparks, this.glow, this.scorch]) p.setVisible(false);
    this.hers?.setVisible(false);
  }
}
