/**
 * A dragon is the boss of a level (decision 0025). It strolls, puffs itself up, breathes fire, and is then out of puff:
 * that is when you jump on its head. Three times, and it is your friend and opens the gate. Everyone on the level
 * shares its hearts. Being scorched only sends you back to the flag beside it, as often as you like.
 */
import Phaser from 'phaser';
import { DRAGON_GATE_H, DRAGON_HEARTS, DRAGON_SIZE, dragonAt, fireBox, flamesOut, touches, type DragonMood, type DragonSpec } from '../creatures';
import { placed } from '../level';
import { isBop } from '../paths';
import { GROUND_TOP } from '../physics';
import { PaperNote } from '../art/paper';
import { sound } from '../sound/sound';
import { DragonFire } from './dragon-fire';
import { FRIEND, type By, type Lively } from './lively';

export type DragonEvents = {
  /** You jumped on its head: tell friends which heart is gone. */
  bopped(heart: number): void;
  scorched(): void;
  shoved(dir: 1 | -1): void;
  say(msg: string): void;
  won(by: By): void;
};

export class Dragon {
  private scene: Phaser.Scene;
  private spec: DragonSpec;
  private player: Phaser.Physics.Arcade.Sprite;
  private lively: Lively;
  private on: DragonEvents;
  private sprite: Phaser.Physics.Arcade.Sprite;
  private fire: DragonFire;
  private loveAt = 0;
  private gate?: { pic: Phaser.GameObjects.TileSprite; wall: Phaser.GameObjects.Zone };
  private hearts: Phaser.GameObjects.Image[] = [];
  private lost = new Set<number>();
  private mood: DragonMood = 'stroll';
  private dir: 1 | -1 = -1;
  /** It has just been bopped: once per rest, so it is three turns of dodging and not three quick bounces. */
  private dizzy = false;
  private sayAt = 0;
  friendly = false;

  constructor(scene: Phaser.Scene, spec: DragonSpec, player: Phaser.Physics.Arcade.Sprite, lively: Lively, friendly: boolean, on: DragonEvents) {
    this.scene = scene; this.spec = spec; this.player = player; this.lively = lively; this.on = on;
    this.sprite = scene.physics.add.sprite(spec.x, GROUND_TOP + 6, this.pic('walk')).setOrigin(0.5, 1).setDepth(-0.2);
    (this.sprite.body as Phaser.Physics.Arcade.Body).setAllowGravity(false).setImmovable(true);
    this.sprite.body!.setSize(DRAGON_SIZE.w, DRAGON_SIZE.h).setOffset((this.sprite.width - DRAGON_SIZE.w) / 2, this.sprite.height - DRAGON_SIZE.h);
    this.fire = new DragonFire(scene, spec.color ?? 'green');
    new PaperNote(scene, spec.x, GROUND_TOP - 400, spec.name, { kind: 'taped' }).setDepth(-1);
    if (friendly) { this.befriend(); return; }
    this.hearts = Array.from({ length: DRAGON_HEARTS }, () => scene.add.image(0, 0, 'heart').setDepth(2));
    const wall = scene.add.zone(spec.gate, GROUND_TOP - DRAGON_GATE_H / 2, 60, DRAGON_GATE_H);
    scene.physics.add.existing(wall, true);
    scene.physics.add.collider(player, wall);
    const pic = scene.add.tileSprite(spec.gate, GROUND_TOP + 6, 90, DRAGON_GATE_H, 'dragon-gate').setOrigin(0.5, 1).setDepth(-1);
    this.gate = { pic, wall };
    scene.physics.add.overlap(player, this.sprite, () => this.touch());
  }

  private pic(pose: string) { return `dragon-${this.spec.color ?? 'green'}-${pose}`; }

  update(t: number) {
    const s = this.sprite;
    if (this.friendly) {
      s.setFlipX(this.player.x < s.x);
      if (t > this.loveAt) { // now it breathes hearts
        if (this.loveAt && this.close()) this.lively.drift(s.x + (this.player.x < s.x ? -1 : 1) * 130, GROUND_TOP - 160, 'heart', 3);
        this.loveAt = t + 5;
      }
      return;
    }
    const now = dragonAt(this.spec, t);
    if (now.mood !== this.mood) {
      this.mood = now.mood;
      this.dizzy = false;
      if (now.mood === 'puff') this.dir = this.player.x < now.x ? -1 : 1; // it takes aim, then sticks to it: time to move
      if (now.mood === 'puff' && this.close()) sound.play('dragonPuff');
      if (now.mood === 'fire' && this.close()) sound.play('dragonFire');
      if (now.mood === 'tired' && this.close()) this.say('😮‍💨 It ran out of puff! Jump on its head!');
    }
    if (now.mood === 'stroll') this.dir = now.dir;
    const dizzy = this.dizzy;
    s.setPosition(now.x + (dizzy ? Math.sin(t * 40) * 4 : 0), GROUND_TOP + 6).setFlipX(this.dir < 0);
    s.setTexture(this.pic(now.mood === 'stroll' ? (Math.floor(t * 4) % 2 ? 'walk2' : 'walk') : now.mood === 'puff' && flamesOut(now) ? 'fire' : now.mood));
    s.setScale(1, now.mood === 'puff' ? 1 + Math.sin(t * 22) * 0.015 : 1 + Math.sin(t * (now.mood === 'tired' ? 7 : 3)) * 0.012);
    placed(s);
    this.hearts.forEach((h, i) => h.setPosition(now.x + (i - 1) * 40, GROUND_TOP - 262 + Math.sin(t * 3 + i) * 3));

    this.fire.update(now, this.dir, t);
    if (now.mood === 'fire') {
      const f = fireBox(now.x, GROUND_TOP, this.dir);
      const b = this.player.body as Phaser.Physics.Arcade.Body;
      if (b.enable && touches(f, { x1: b.left, x2: b.right, y1: b.top, y2: b.bottom })) {
        const { x, y } = this.player;
        this.on.scorched();
        if (this.player.x !== x || this.player.y !== y) this.toasted(x, y);
      }
    }
  }

  /** Back at the flag, sooty all over. It wears off. */
  private toasted(x: number, y: number) {
    this.fire.toast(x, y);
    this.player.setTint(0x6e6266);
    this.fire.toast(this.player.x, this.player.y - 20);
    this.scene.time.delayedCall(1300, () => this.player.clearTint());
  }

  private close() { return Math.abs(this.player.x - this.sprite.x) < 700; }
  private say(msg: string) {
    if (this.scene.time.now < this.sayAt) return;
    this.sayAt = this.scene.time.now + 2600;
    this.on.say(msg);
  }

  private touch() {
    if (this.friendly) return;
    const p = this.player, pb = p.body as Phaser.Physics.Arcade.Body, b = this.sprite.body as Phaser.Physics.Arcade.Body;
    if (isBop(pb.bottom, pb.velocity.y, b.top, b.height)) {
      p.setVelocityY(-560);
      if (this.dizzy) return;
      if (this.mood !== 'tired') return void this.say('💨 Not yet! Wait until it runs out of puff.');
      const heart = [0, 1, 2].find((i) => !this.lost.has(i))!;
      this.on.bopped(heart);
      this.loseHeart(heart, 'me');
    } else if (pb.velocity.y >= 0 || pb.bottom > b.top + b.height * 0.6) this.on.shoved(p.x < this.sprite.x ? -1 : 1);
  }

  /** Also called when a friend did it, and to catch up on a level friends are already playing. */
  loseHeart(i: number, by: By) {
    if (this.friendly || this.lost.has(i) || i < 0 || i >= DRAGON_HEARTS) return;
    this.lost.add(i);
    const left = DRAGON_HEARTS - this.lost.size;
    this.dizzy = true;
    const heard = by === 'me' || (by === 'friend' && this.close());
    if (heard) {
      sound.play('dragonBop', { volume: by === 'me' ? 1 : FRIEND });
      this.lively.burst(this.sprite.x, GROUND_TOP - 170);
      this.lively.ring(this.sprite.x, GROUND_TOP - 170);
    }
    this.hearts.forEach((h, k) => h.setTexture(k < left ? 'heart' : 'heart-empty'));
    this.sayAt = 0; // good news never waits its turn
    if (left) this.say(left === 1 ? '⭐ Bop! Just one more!' : '⭐ Bop! Two more!');
    else {
      this.befriend();
      if (heard) {
        sound.play('dragonFriend', { volume: by === 'me' ? 1 : FRIEND });
        this.lively.drift(this.sprite.x, GROUND_TOP - 200, 'heart', 12);
      }
      this.on.won(by);
    }
  }

  private befriend() {
    this.friendly = true;
    this.fire.hide();
    for (const h of this.hearts) h.destroy();
    this.sprite.setTexture(this.pic('happy')).setScale(1).setPosition(this.sprite.x, GROUND_TOP + 6);
    (this.sprite.body as Phaser.Physics.Arcade.Body).enable = false;
    this.scene.tweens.add({ targets: this.sprite, scaleY: 1.03, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const love = this.scene.add.image(this.sprite.x, GROUND_TOP - 255, 'heart').setDepth(2);
    this.scene.tweens.add({ targets: love, y: love.y - 18, scale: 1.25, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    if (!this.gate) return;
    const { pic, wall } = this.gate;
    wall.destroy(); // walk through straight away
    this.gate = undefined;
    this.scene.tweens.add({ targets: pic, alpha: 0, scaleX: 0.2, duration: 700, onComplete: () => pic.destroy() });
    for (let i = 0; i < 5; i++) this.lively.burst(pic.x, GROUND_TOP - 60 - i * 90);
  }
}
