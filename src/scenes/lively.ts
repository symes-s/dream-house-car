/**
 * Small movements that make the drawing feel alive (decision 0023): you squash and stretch, kick up dust and cast a
 * shadow; the air has petals or fireflies in it. Only looks: nothing here changes where you are or what you can reach.
 */
import Phaser from 'phaser';
import { FONT } from '../art/paper';
import { some } from '../calm';
import { sound } from '../sound/sound';
import { isCave, type Look } from '../theme';

/** Who did it: you, a friend just now, or somebody before you got here. */
export type By = 'me' | 'friend' | 'before';
/** How loud a friend's sounds are. */
export const FRIEND = 1 / 3;

export class Lively {
  private scene: Phaser.Scene;
  private who: Phaser.Physics.Arcade.Sprite;
  private shadow: Phaser.GameObjects.Image;
  private dust: Phaser.GameObjects.Particles.ParticleEmitter;
  private pop: Phaser.GameObjects.Particles.ParticleEmitter;
  /** How stretched you are: above 0 is tall and thin, below is short and wide. A little spring pulls it back. */
  private stretch = 0;
  private speed = 0;
  private wasDown = true;
  private fall = 0;
  private stride = 0;
  private step = 0;

  constructor(scene: Phaser.Scene, who: Phaser.Physics.Arcade.Sprite, look: Look) {
    this.scene = scene;
    this.who = who;
    this.shadow = scene.add.image(0, 0, 'light').setTint(0x2a1a4a).setDisplaySize(70, 14).setAlpha(0);
    this.dust = scene.add.particles(0, 0, 'puff', { emitting: false, lifespan: 420, speedX: { min: -70, max: 70 }, speedY: { min: -50, max: -10 }, scale: { start: 0.34, end: 0.08 }, alpha: { start: 0.85, end: 0 } }).setDepth(1);
    this.pop = scene.add.particles(0, 0, 'sparkle', { emitting: false, lifespan: 520, speed: { min: 90, max: 210 }, scale: { start: 0.42, end: 0 }, rotate: { min: 0, max: 360 }, gravityY: 260 }).setDepth(2);
    this.air(look);
    // Drawn squashed, but put back straight after: the hit box must never change.
    const draw = () => this.pose(), undo = () => this.unpose();
    scene.events.on(Phaser.Scenes.Events.PRE_RENDER, draw);
    scene.events.on(Phaser.Scenes.Events.RENDER, undo);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off(Phaser.Scenes.Events.PRE_RENDER, draw);
      scene.events.off(Phaser.Scenes.Events.RENDER, undo);
    });
  }

  /** A burst of little stars. */
  burst(x: number, y: number) { this.pop.explode(some(7), x, y); }
  /** A ring that grows and fades. Drawn over things, and nothing can bump into it. */
  ring(x: number, y: number, color = 0xff8a1f) {
    const r = this.scene.add.image(x, y, 'ring').setTint(color).setScale(0.45).setDepth(2);
    this.scene.tweens.add({ targets: r, scale: 1.5, alpha: 0, duration: 420, ease: 'Quad.easeOut', onComplete: () => r.destroy() });
  }
  /** A little word that floats up and is gone, like +1. */
  word(x: number, y: number, text: string) {
    const t = this.scene.add.text(x, y, text, { fontFamily: FONT, fontSize: '30px', color: '#333', stroke: '#fffde8', strokeThickness: 6 }).setOrigin(0.5).setDepth(8);
    this.scene.tweens.add({ targets: t, y: y - 48, alpha: 0, duration: 700, ease: 'Quad.easeOut', onComplete: () => t.destroy() });
  }
  puff(x: number, y: number, n = 5) { this.dust.explode(some(n), x, y); }
  /** Something drifts out and away: feathers down, hearts up. */
  drift(x: number, y: number, what: 'feather' | 'heart', n = 8) {
    const up = what === 'heart';
    const p = this.scene.add.particles(x, y, what, { emitting: false, lifespan: 1300, speedX: { min: -130, max: 130 }, speedY: up ? { min: -210, max: -90 } : { min: -150, max: -20 }, gravityY: up ? -20 : 170, rotate: up ? 0 : { min: 0, max: 360 }, scale: { start: up ? 0.7 : 1.1, end: up ? 0.3 : 0.7 }, alpha: { start: 1, end: 0 } }).setDepth(2);
    p.explode(some(n));
    this.scene.time.delayedCall(1500, () => p.destroy());
  }

  update(dt: number, walking: boolean) {
    const body = this.who.body as Phaser.Physics.Arcade.Body;
    const down = body.blocked.down || body.touching.down;
    const feet = { x: body.center.x, y: body.bottom };
    if (down && !this.wasDown && this.fall > 160) {
      this.speed = -Math.min(5.5, this.fall / 130);
      this.puff(feet.x, feet.y - 4, this.fall > 500 ? 8 : 4);
      if (this.fall > 800) sound.play('land'); // an ordinary jump lands softly
    }
    if (!down && this.wasDown && body.velocity.y < -100) { this.speed = 4; this.puff(feet.x, feet.y - 4, 3); }
    this.wasDown = down;
    this.fall = Math.max(0, body.velocity.y);
    const s = Math.min(0.033, dt / 1000);
    this.speed += (-this.stretch * 260 - this.speed * 17) * s;
    this.stretch = Phaser.Math.Clamp(this.stretch + this.speed * s, -0.24, 0.24);
    this.stride = walking && down ? this.stride + dt : 0;
    if (this.stride > 0 && (this.step += dt) > 240) { this.step = 0; this.puff(feet.x, feet.y - 4, 1); }
    this.shadow.setPosition(feet.x, feet.y + 1).setVisible(body.enable && this.who.visible);
    this.shadow.setAlpha(Phaser.Math.Linear(this.shadow.alpha, down ? 0.42 : 0, 0.35));
  }

  private kept?: { x: number; y: number; sx: number; sy: number; angle: number };
  private pose() {
    const w = this.who;
    if (!w.active || this.kept) return;
    this.kept = { x: w.x, y: w.y, sx: w.scaleX, sy: w.scaleY, angle: w.angle };
    const breath = this.wasDown && !this.stride ? Math.sin(this.scene.time.now / 420) * 0.012 : 0;
    const tall = 1 + this.stretch + breath, feet = 52; // from the middle of the picture down to the shoes
    w.setScale(this.kept.sx * (1 - (this.stretch + breath) * 0.8), this.kept.sy * tall);
    w.y += feet * (1 - tall) - Math.abs(Math.sin(this.stride / 95)) * 3;
    if (this.stride) w.angle += Math.sin(this.stride / 95) * 2.5;
  }
  private unpose() {
    if (!this.kept) return;
    const { x, y, sx, sy, angle } = this.kept;
    this.kept = undefined;
    if (this.who.active) this.who.setPosition(x, y).setScale(sx, sy).setAngle(angle);
  }

  /** Petals by day, fireflies in the deep jungle, dust underground. Just a few. */
  private air(look: Look) {
    const { width, height } = this.scene.scale;
    const glow = look === 'alien' || look === 'crystal' || look === 'deep';
    const zone = { x: { min: 0, max: width }, y: { min: 0, max: height * 0.85 } };
    const cfg = glow || isCave(look)
      ? { ...zone, lifespan: 6000, frequency: 420, speedX: { min: -14, max: 14 }, speedY: { min: -16, max: 6 }, scale: { min: 0.05, max: 0.1 }, alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, t: number) => Math.sin(t * Math.PI) * (glow ? 0.95 : 0.4) }, tint: look === 'alien' ? [0xffe98a, 0x9dfff0, 0xffb3de] : look === 'crystal' ? [0xbff4ff, 0xffc4f0] : look === 'deep' ? [0xfff3a0, 0xe8ff9a] : [0xfff2d8] }
      : { ...zone, y: { min: -30, max: height * 0.5 }, lifespan: 9000, frequency: 800, speedX: { min: -46, max: -18 }, speedY: { min: 14, max: 34 }, rotate: { start: 0, end: 300 }, scale: { min: 0.7, max: 1.1 }, alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, t: number) => Math.min(1, Math.sin(t * Math.PI) * 2) * 0.8 } };
    this.scene.add.particles(0, 0, glow || isCave(look) ? 'light' : 'petal', cfg).setScrollFactor(0).setDepth(isCave(look) ? 6.5 : -1).fastForward(6000);
  }
}
