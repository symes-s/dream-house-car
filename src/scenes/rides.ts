/**
 * The hidden desert cars (decision 0025). Each waits behind a rock, a bush or some scrap with just a bumper and a flag
 * showing. Every player finds their own: a friend driving one off never leaves you without.
 */
import Phaser from 'phaser';
import { RIDE_NAMES, RIDE_KINDS, type RideKind, type RideSpec } from '../creatures';
import { GROUND_TOP } from '../physics';

/** How far up you sit, in pixels: your hit box reaches down to the wheels. */
export const SEAT = 38;
/** From the middle of a player's picture down to their shoes. */
export const FEET = 52;
/** Just above the ground: started any lower, it would sink in. */
const PARKED = GROUND_TOP - 78;
type Ride = { spec: RideSpec; sprite: Phaser.Physics.Arcade.Sprite; home: number; found: boolean };

export class Rides {
  readonly list: Ride[] = [];
  private on?: Ride;
  private scene: Phaser.Scene;
  private player: Phaser.Physics.Arcade.Sprite;
  private floor: number;
  private bump = 0;

  constructor(scene: Phaser.Scene, player: Phaser.Physics.Arcade.Sprite, specs: RideSpec[], solid: Phaser.Physics.Arcade.StaticGroup, lava: Phaser.Physics.Arcade.StaticGroup, floor: number) {
    this.scene = scene;
    this.player = player;
    this.floor = floor;
    for (const spec of specs) {
      const home = spec.x + 56; // the front bumper pokes out of the right-hand side
      const sprite = scene.physics.add.sprite(home, PARKED, `ride-${spec.kind}`).setDepth(-0.6);
      sprite.body!.setSize(120, 60).setOffset(26, 78);
      sprite.setDragX(500);
      const ride: Ride = { spec, sprite, home, found: false };
      scene.physics.add.collider(sprite, solid);
      scene.physics.add.overlap(sprite, lava, () => this.goHome(ride));
      scene.add.image(spec.x, GROUND_TOP + 6, `cover-${spec.behind}`).setOrigin(0.5, 1).setDepth(-0.4);
      // now and then the flag end gives a little wiggle, for sharp eyes
      scene.tweens.add({ targets: sprite, angle: { from: -1.6, to: 1.6 }, duration: 110, yoyo: true, repeat: 3, repeatDelay: 0, loop: -1, loopDelay: 3200, onUpdate: () => { if (ride === this.on || ride.found) sprite.setAngle(0); } });
      this.list.push(ride);
    }
    // after the physics has moved you, so the car never trails behind
    const stick = () => this.stick();
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, stick);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.POST_UPDATE, stick));
  }

  get riding() { return !!this.on; }
  /** For friends' screens: 0 on foot, else which kind + 1. */
  get code() { return this.on ? RIDE_KINDS.indexOf(this.on.spec.kind) + 1 : 0; }
  get name() { return this.on ? RIDE_NAMES[this.on.spec.kind] : ''; }

  /** The ride you could hop into. */
  near(): Ride | undefined {
    if (this.on) return undefined;
    return this.list.find((r) => Math.abs(r.sprite.x - this.player.x) < 125 && Math.abs(r.sprite.y - this.player.y) < 110);
  }

  /** The first time you come close to one: its name, once. */
  discovered(): string | undefined {
    const r = this.near();
    if (!r || r.found) return undefined;
    r.found = true;
    return RIDE_NAMES[r.spec.kind];
  }

  hopIn() {
    const r = this.near();
    if (!r) return false;
    this.on = r;
    (r.sprite.body as Phaser.Physics.Arcade.Body).enable = false;
    r.sprite.setDepth(0.5).setAngle(0);
    this.player.body!.setSize(84, 90 + SEAT).setOffset(-12, 18);
    this.player.setPosition(r.sprite.x, Math.min(this.player.y, r.sprite.y) - SEAT);
    this.stick();
    return true;
  }

  hopOut() {
    const r = this.on;
    if (!r) return;
    this.on = undefined;
    const p = this.player;
    r.sprite.setDepth(-0.3).setAngle(0);
    const b = r.sprite.body as Phaser.Physics.Arcade.Body;
    b.enable = true;
    b.reset(p.x, p.y + SEAT + FEET - 72);
    p.body!.setSize(36, 90).setOffset(12, 18);
    p.setVelocityY(-260);
  }

  /** Back behind its rock, for next time. */
  goHome(r = this.on) {
    if (!r) return;
    if (r === this.on) this.hopOut();
    r.sprite.setFlipX(false).setDepth(-0.6);
    (r.sprite.body as Phaser.Physics.Arcade.Body).reset(r.home, PARKED);
  }

  update() {
    for (const r of this.list) if (r !== this.on && r.sprite.y > this.floor + 60) this.goHome(r);
  }

  private stick() {
    const r = this.on;
    if (!r) return;
    const p = this.player, b = p.body as Phaser.Physics.Arcade.Body;
    const moving = Math.abs(b.velocity.x) > 10;
    this.bump += moving ? 0.5 : 0.25;
    r.sprite.setFlipX(p.flipX).setPosition(p.x + (p.flipX ? -8 : 8), p.y + SEAT + FEET - 68 + Math.sin(this.bump) * (moving ? 1.6 : 0.8));
    // nose up on the way up, nose down on the way down
    const tip = b.blocked.down ? 0 : Phaser.Math.Clamp(b.velocity.y / 45, -14, 12);
    r.sprite.setAngle(Phaser.Math.Linear(r.sprite.angle, p.flipX ? -tip : tip, 0.2));
    r.sprite.setAlpha(p.alpha);
  }
}

/** The picture for a friend's ride, or nothing if they are on foot. */
export const rideTexture = (code: number): string | undefined => (RIDE_KINDS[code - 1] ? `ride-${RIDE_KINDS[code - 1] as RideKind}` : undefined);
