/**
 * A level is data, not code. A parent (or a kid, with help) writes one of these in
 * `content/levels.ts` and the engine builds it.
 *
 * Coordinates are in pixels, origin top-left, y down. One ground cell is 200px wide.
 */
import type Phaser from 'phaser';
import { CAR_ROOM } from './art/car-model';
import { eagleAt, type DragonSpec, type RideSpec } from './creatures';
import type { GemColor } from './gems';
import { Liquids } from './scenes/liquids';
import { critterAt, joined, moverDrive, type CritterSpec, type MoverSpec } from './paths';
import { hashString, isCave, lookFor, rng, scatterDecor, type Look } from './theme';

export type Cloud = { x: number; y: number };
export type Wall = { x: number; y: number; w?: number; h?: number };

/** A platform that travels from (x,y) to (x+dx,y+dy) and back. `speed` is px/second. */
export type Mover = MoverSpec & { w?: number };
/** A jungle creature that walks x±range. Touch = back to the checkpoint; jump on its head = bop. */
/** An eagle flies at `y` and swoops `dive` pixels down (its shadow shows where). Bop it like the others. */
export type Critter = CritterSpec & { kind?: 'beetle' | 'slug' | 'eagle'; y?: number; dive?: number };
export type Gem = { color: GemColor; x: number; y: number };
/** A tall gem door standing at x (on the ground, or on `y`). Opens when she touches it holding the same colour. */
export type Door = { color: GemColor; x: number; y?: number; h?: number };
/** Solid rock, or a pool of lava: a rectangle from its top-left corner. */
export type Rock = { x: number; y: number; w: number; h: number };
/** A checkpoint on the ground at x, or standing at a height (caves and towers remember how high you are). */
export type Flag = number | { x: number; y: number };
/** A climbable vine hanging from `top` down to `bottom`. Hold up/jump to climb. */
export type Vine = { x: number; top: number; bottom: number };
/** A spring pad. `y` is the ground by default. */
export type Spring = { x: number; y?: number };
/** A rope bridge: a row of planks from x to x+w. */
export type Bridge = { x: number; y: number; w: number };
/** Waterfall scenery (ruins). */
export type Waterfall = { x: number; top: number; h: number };

export type Level = {
  name: string;
  /** 0 (her meadow) to 1 (deep alien jungle): how much foliage and which art. Default 0. */
  theme?: number;
  /** Level length in pixels. Defaults to 4000. */
  width?: number;
  /** Ground cell indices (0, 1, 2 …) that are missing, i.e. holes to jump. */
  groundGaps?: number[];
  /** Cells that have lava in the hole. Defaults to `groundGaps` (all of them). */
  lava?: number[];
  /** Missing ground cells that are just a deep fall, no lava. */
  noLava?: number[];
  clouds?: Cloud[];
  walls?: Wall[];
  /** Checkpoints: x on the ground, or {x, y} up a tower or down a cave. */
  flags?: Flag[];
  sparkles?: number;
  /** Sparkles in chosen places, as well as the `sparkles` spread along the way. */
  sparkleAt?: { x: number; y: number }[];
  // --- up and down (decision 0019) ---
  /** How far the world goes on below the ground, in pixels. */
  depth?: number;
  /** No grass row at all: the level is made of `rocks`. Needs `start`. */
  noGround?: boolean;
  /** Where you begin (your feet). Default: on the ground at the left. */
  start?: { x: number; y: number };
  /** Use this art instead of the one `theme` picks. */
  look?: Look;
  /** How dark it is, 0 (day) to 1. You, crystals, flags and lava light it up. */
  dark?: number;
  rocks?: Rock[];
  lavaPools?: Rock[];
  /** Ledges you can jump up through; `y` is the top. */
  ledges?: { x: number; y: number; w: number }[];
  /** Glowing crystals standing at y. */
  crystals?: { x: number; y: number }[];
  /** Clouds let you jump up through them, so a tall climb never bumps your head. */
  oneWay?: boolean;
  /** A little door to another main level (0-based). Visiting never loses your progress. */
  portals?: { x: number; y: number; to: number; label: string }[];
  /**
   * Where the Dream House Car waits. It only appears on the LAST level; on earlier levels this is
   * kept as data but ignored (her level 1 still remembers where it stood).
   */
  car?: { x: number; y: number };
  /** The gate to the next level (x on the ground, or give y for its base). */
  /** `to: 'car'` (the secret route) leads to the last level, just outside the Dream House Car. */
  exit?: { x: number; y?: number; to?: 'car' };
  /**
   * A hidden way into the secret route (see `secretLevels`). `hints` are faint twinkles leading to it.
   * There is deliberately no sign.
   */
  secretEntrance?: { x: number; y: number; hints?: { x: number; y: number }[] };
  movers?: Mover[];
  critters?: Critter[];
  /** Desert cars hiding behind things: find one, hop in, go faster and jump further. */
  rides?: RideSpec[];
  /** The boss, just before the end. Win it over and its gate opens. */
  dragon?: DragonSpec;
  gems?: Gem[];
  doors?: Door[];
  vines?: Vine[];
  springs?: Spring[];
  bridges?: Bridge[];
  waterfalls?: Waterfall[];
  /** Where the star sky and the candy planet live. */
  space?: { planetY?: number; label?: string };
  /**
   * The easy way out: a hard-to-reach cloud that teleports the player to the car.
   * `clouds` are the climbing steps; standing on `teleport` is what triggers it.
   * A teleport (not a bridge) means it still works when the car is on level 28.
   */
  shortcut?: { clouds: Cloud[]; teleport: Cloud };
  /** Hand-written signs: the fun way, and a warning about the shortcut. */
  signs?: { x: number; y: number; text: string }[];
};

export type BuiltMover = { sprite: Phaser.Physics.Arcade.Image; spec: Mover };
export type BuiltCritter = { sprite: Phaser.Physics.Arcade.Sprite; spec: Critter; y: number; alive: boolean; /** an eagle's, on the ground */ shadow?: Phaser.GameObjects.Image };
export type BuiltDoor = { id: string; color: GemColor; sprite: Phaser.Physics.Arcade.Sprite; label: Phaser.GameObjects.Image; opened?: boolean };

export type BuiltLevel = {
  solid: Phaser.Physics.Arcade.StaticGroup;
  lava: Phaser.Physics.Arcade.StaticGroup;
  liquids: Liquids;
  /** On levels without the car this is hidden, switched off and parked far away. */
  car: Phaser.Physics.Arcade.Sprite;
  hasCar: boolean;
  movers: BuiltMover[];
  critters: BuiltCritter[];
  gems: Phaser.Physics.Arcade.StaticGroup;
  doors: BuiltDoor[];
  vines: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  exit?: Phaser.Physics.Arcade.Sprite;
  portals: { sprite: Phaser.Physics.Arcade.Sprite; to: number }[];
  /** What lights up the dark, besides you. */
  lamps: Lamp[];
  secret?: Phaser.Physics.Arcade.Sprite;
  look: Look;
  flags: Phaser.GameObjects.Image[];
  sparkles: Phaser.Physics.Arcade.StaticGroup;
  width: number;
};

import { openEdges, sparkleSpots } from './levels/from-map.ts';
import { CRYSTAL_COLORS } from './art/caves';
import { GROUND_VARIANTS, TUFTS } from './art/ground';
import { PaperNote } from './art/paper';
import type { Lamp } from './cave-dark';
import { CELL, GROUND_TOP, WORLD_H as H } from './physics';
/** The top of the grass, where things stand. */
export { GROUND_TOP };

/** How wide a level really is: the one with the car always has room at its end for the widest car and the signpost. */
export const levelWidth = (level: Level, withCar = false) => Math.max(level.width ?? 4000, withCar && level.car ? level.car.x + CAR_ROOM : 0);

/**
 * Build the platforms, holes, lava, flags, sparkles and the car for one level.
 * The caller wires the colliders (it owns the player).
 */
export function buildLevel(scene: Phaser.Scene, level: Level, opts: { withCar?: boolean } = {}): BuiltLevel {
  const W = levelWidth(level, opts.withCar);
  const look = level.look ?? lookFor(level.theme);
  const jungle = look !== 'meadow';
  const cave = isCave(look);
  const lamps: Lamp[] = [];
  const solid = scene.physics.add.staticGroup();
  const liquids = new Liquids(scene);

  // Plants first, so everything else draws in front of them.
  if (jungle) {
    if (!cave) for (const d of scatterDecor(level.theme ?? 0, W, hashString(level.name), level.groundGaps ?? [], look)) {
      const plant = scene.add.image(d.x, GROUND_TOP + 6, `decor-${d.kind}`).setOrigin(0.5, 1).setScale(d.scale).setFlipX(d.flip).setDepth(d.layer === 0 ? -6 : -3);
      if (d.layer === 0) plant.setTint(0xd8e2f0); // further back
      if (!['pillar', 'bones', 'scrap-tower', 'cactus'].includes(d.kind)) scene.tweens.add({ targets: plant, angle: { from: -0.9, to: 0.9 }, duration: 2600 + (d.x % 900), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    for (const w of level.waterfalls ?? []) {
      const cell = Math.floor(w.x / CELL);
      liquids.waterfall(w.x, w.top, w.h, (level.lava ?? level.groundGaps ?? []).includes(cell) && !level.noLava?.includes(cell));
    }
  }
  const groundKey = jungle ? `ground-${look}` : 'ground';
  const platKey = jungle ? `platform-${look}` : 'platform';

  const gaps = new Set(level.groundGaps ?? []);
  // her own drawing of the ground is used as it is: no other versions of it, no grass drawn over it
  const hers = !!scene.cache.json.get('drawings')?.[groundKey];
  const cells = level.noGround ? 0 : Math.ceil(W / CELL);
  const plants = rng(hashString(level.name) + 1);
  for (let i = 0; i < cells; i++) {
    if (gaps.has(i)) continue;
    const n = Math.floor(plants() * GROUND_VARIANTS);
    const block = solid.create(i * CELL + CELL / 2, H - 40, groundKey) as Phaser.Physics.Arcade.Sprite;
    if (hers) continue;
    if (n) block.setTexture(`${groundKey}-${n}`);
    const x0 = i * CELL;
    if (i > 0 && gaps.has(i - 1)) scene.add.image(x0 - 9, H - 80, `edge-${look}`).setOrigin(0);
    if (i < cells - 1 && gaps.has(i + 1)) scene.add.image(x0 + CELL + 9, H - 80, `edge-${look}`).setOrigin(1, 0).setFlipX(true);
    for (let x = x0 + 14 + plants() * 60; x < x0 + CELL - 14; x += 38 + plants() * 95) {
      const t = scene.add.image(x, GROUND_TOP + 3, `tuft-${look}-${Math.floor(plants() * TUFTS)}`).setOrigin(0.5, 1).setScale(0.8 + plants() * 0.5).setFlipX(plants() < 0.5).setDepth(-1);
      scene.tweens.add({ targets: t, angle: { from: -4, to: 4 }, duration: 1500 + plants() * 900, delay: plants() * 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }

  // Lava sits in the holes, unless the level says a hole is just a long fall.
  const noLava = new Set(level.noLava ?? []);
  const lava = scene.physics.add.staticGroup();
  const herLava = !!scene.cache.json.get('drawings')?.lava; // her own drawing is used as it is
  const hot = (level.lava ?? [...gaps]).filter((i) => !noLava.has(i));
  for (const i of hot) {
    const l = lava.create(i * CELL + CELL / 2, H - 30, 'lava') as Phaser.Physics.Arcade.Sprite;
    l.body!.setSize(190, 40).setOffset(5, 20);
    l.setVisible(herLava);
  }
  if (!herLava) for (const [i, n] of joined(hot)) liquids.lava(i * CELL, H - 60, n * CELL, 60);

  if (level.rocks?.length) buildRocks(scene, level, look, solid);
  for (const p of level.lavaPools ?? []) {
    const deep = Math.min(p.h, 80);
    if (herLava) flow(scene, scene.add.tileSprite(p.x, p.y + p.h, p.w, deep, 'lava').setOrigin(0, 1).setDepth(-1));
    else liquids.lava(p.x, p.y + p.h - deep, p.w, deep, -1);
    const zone = scene.add.zone(p.x + p.w / 2, p.y + 25 + (p.h - 25) / 2, p.w - 10, p.h - 25);
    lava.add(zone);
    lamps.push({ x: p.x + p.w / 2, y: p.y + 60, r: Math.max(420, p.w * 1.5) });
  }
  for (const l of level.ledges ?? []) {
    scene.add.tileSprite(l.x, l.y - 4, l.w, 34, `ledge-${cave ? look : 'cave'}`).setOrigin(0);
    const zone = scene.add.zone(l.x + l.w / 2, l.y + 10, l.w, 20);
    solid.add(zone);
    throughFromBelow(zone);
  }
  (level.crystals ?? []).forEach((c, i) => {
    const n = i % CRYSTAL_COLORS.length;
    const color = parseInt(CRYSTAL_COLORS[n].slice(1), 16);
    const glow = scene.add.image(c.x, c.y - 50, 'light').setScale(1.5).setTint(color).setAlpha(0.45).setDepth(7).setBlendMode('ADD');
    scene.add.image(c.x, c.y + 4, `crystal-${n}`).setOrigin(0.5, 1).setScale(0.75 + ((i * 7) % 4) * 0.13).setFlipX(i % 2 === 1).setDepth(-2);
    scene.tweens.add({ targets: glow, alpha: 0.25, duration: 1300 + (i % 3) * 300, yoyo: true, repeat: -1 });
    lamps.push({ x: c.x, y: c.y - 50, r: 520 });
  });

  for (const { x, y } of level.clouds ?? []) {
    const c = solid.create(x, y, platKey) as Phaser.Physics.Arcade.Sprite;
    c.body!.setSize(160, 20).setOffset(10, 10);
    if (level.oneWay) throughFromBelow(c);
  }

  // Walls are still cloud art stretched, so a parent does not need new art to block a path.
  for (const { x, y, w = 40, h = 160 } of level.walls ?? []) {
    const wall = solid.create(x, y, platKey) as Phaser.Physics.Arcade.Sprite;
    wall.setDisplaySize(w, h).refreshBody();
  }

  const flags: Phaser.GameObjects.Image[] = [];
  for (const f of level.flags ?? []) {
    if (typeof f === 'number') flags.push(scene.add.image(f, H - 145, 'flag').setData('x', f));
    else {
      const img = scene.add.image(f.x, f.y, 'flag').setData({ x: f.x, y: f.y }).setDepth(-1);
      flags.push(img.setY(f.y - img.height / 2 + 6));
      lamps.push({ x: f.x, y: f.y - 70, r: 380 });
    }
  }

  const sparkles = scene.physics.add.staticGroup();
  sparkleSpots(level).forEach((at, i) => {
    const s = sparkles.create(at.x, at.y, 'sparkle');
    if (level.dark) lamps.push({ ...at, r: 150 });
    s.setData('i', i);
    scene.tweens.add({ targets: s, angle: 360, duration: 3000, repeat: -1 });
  });

  // The car only exists on the last level. Elsewhere it is a hidden, parked stand-in so the rest of
  // the scene never has to ask "is there a car?" (it is far away, so you are never "near" it).
  const hasCar = !!level.car && !!opts.withCar;
  const car = scene.physics.add.sprite(hasCar ? level.car!.x : -9999, hasCar ? level.car!.y : -9999, 'car');
  if (hasCar) {
    car.setY(level.car!.y + (360 - car.height) / 2); // the old picture was 360 tall: keep the wheels where they were
    car.setCollideWorldBounds(true).setDragX(600);
    fitCarBody(car);
  } else {
    car.setVisible(false).setActive(false);
    (car.body as Phaser.Physics.Arcade.Body).setAllowGravity(false).enable = false;
  }

  // The gate to the next level.
  let exit: Phaser.Physics.Arcade.Sprite | undefined;
  if (level.exit) {
    exit = scene.physics.add.sprite(level.exit.x, level.exit.y ?? GROUND_TOP + 6, 'exit-gate').setOrigin(0.5, 1);
    (exit.body as Phaser.Physics.Arcade.Body).setAllowGravity(false).setImmovable(true);
    exit.body!.setSize(120, 260).setOffset((exit.width - 120) / 2, exit.height - 260);
    exit.setDepth(-2);
    lamps.push({ x: level.exit.x, y: (level.exit.y ?? GROUND_TOP) - 150, r: 620 });
    scene.tweens.add({ targets: exit, alpha: 0.85, duration: 900, yoyo: true, repeat: -1 });
  }

  const portals = (level.portals ?? []).map((p) => {
    const sprite = scene.physics.add.sprite(p.x, p.y, 'cave-door').setOrigin(0.5, 1).setDepth(-2);
    (sprite.body as Phaser.Physics.Arcade.Body).setAllowGravity(false).setImmovable(true);
    sprite.body!.setSize(60, 110).setOffset(45, 65);
    new PaperNote(scene, p.x, p.y - 210, p.label, { kind: 'taped' });
    return { sprite, to: p.to };
  });

  // The secret way in: a small leafy doorway, and a few faint twinkles that a curious player may follow.
  let secret: Phaser.Physics.Arcade.Sprite | undefined;
  if (level.secretEntrance) {
    const e = level.secretEntrance;
    secret = scene.physics.add.sprite(e.x, e.y, 'secret-portal');
    (secret.body as Phaser.Physics.Arcade.Body).setAllowGravity(false).setImmovable(true);
    secret.setDepth(-2).setAlpha(0.75);
    scene.tweens.add({ targets: secret, alpha: 0.45, duration: 1400, yoyo: true, repeat: -1 });
    (e.hints ?? []).forEach((h, i) => {
      const t = scene.add.image(h.x, h.y, 'sparkle').setScale(0.3).setAlpha(0.2).setDepth(-2);
      scene.tweens.add({ targets: t, alpha: 0.7, duration: 1100, delay: i * 250, yoyo: true, repeat: -1 });
    });
  }

  // Rope bridges: planks you can stand on.
  for (const b of level.bridges ?? []) {
    for (let px = b.x; px < b.x + b.w; px += 160) {
      const plank = solid.create(px + 80, b.y, 'bridge') as Phaser.Physics.Arcade.Sprite;
      plank.body!.setSize(160, 16).setOffset(0, 4);
    }
  }

  // Moving platforms: kinematic, driven by velocity so a rider is carried along.
  const movers: BuiltMover[] = (level.movers ?? []).map((spec) => {
    const m = scene.physics.add.image(spec.x, spec.y, 'mover');
    m.setDisplaySize(spec.w ?? 170, 36);
    (m.body as Phaser.Physics.Arcade.Body).setAllowGravity(false).setImmovable(true);
    m.body!.setSize(m.width, 20).setOffset(0, 6);
    return { sprite: m, spec };
  });

  // Critters.
  const critters: BuiltCritter[] = (level.critters ?? []).map((spec) => {
    const y = spec.y ?? GROUND_TOP - 24;
    const sprite = scene.physics.add.sprite(spec.x, y, `critter-${spec.kind ?? 'beetle'}`);
    (sprite.body as Phaser.Physics.Arcade.Body).setAllowGravity(false).setImmovable(true);
    sprite.body!.setSize(sprite.width * 0.8, sprite.height * 0.75).setOffset(sprite.width * 0.1, sprite.height * 0.25);
    const shadow = spec.kind === 'eagle' ? scene.add.image(0, 0, 'light').setTint(0x2a1a4a).setDepth(0.2).setVisible(false) : undefined;
    return { sprite, spec, y, alive: true, shadow };
  });

  // Gem keys and gem doors.
  const gems = scene.physics.add.staticGroup();
  for (const g of level.gems ?? []) {
    const gem = gems.create(g.x, g.y, `gem-${g.color}`) as Phaser.Physics.Arcade.Sprite;
    gem.setData('color', g.color);
    lamps.push({ x: g.x, y: g.y, r: 340 });
    scene.tweens.add({ targets: gem, scale: 1.15, duration: 700, yoyo: true, repeat: -1 });
  }
  const doors: BuiltDoor[] = (level.doors ?? []).map((d, i) => {
    const h = d.h ?? 520;
    const base = d.y ?? GROUND_TOP + 6;
    lamps.push({ x: d.x, y: base - h / 2, r: 360 });
    const sprite = solid.create(d.x, base - h / 2, 'door') as Phaser.Physics.Arcade.Sprite;
    sprite.setDisplaySize(70, h).refreshBody();
    const label = scene.add.image(d.x, base - h / 2, `gem-${d.color}`).setScale(1.6).setDepth(1);
    return { id: `${d.color}${i}`, color: d.color, sprite, label };
  });

  const vines = scene.physics.add.staticGroup();
  for (const v of level.vines ?? []) {
    const h = v.bottom - v.top;
    scene.add.tileSprite(v.x, v.top + h / 2, 36, h, 'vine').setDepth(-1);
    const zone = vines.create(v.x, v.top + h / 2, 'vine') as Phaser.Physics.Arcade.Sprite;
    zone.setVisible(false).setDisplaySize(60, h).refreshBody();
  }

  const springs = scene.physics.add.staticGroup();
  for (const sp of level.springs ?? []) springs.create(sp.x, sp.y ?? GROUND_TOP - 6, 'spring');

  // The shortcut: a few clouds up and off to the side, not a bridge across the way.
  for (const c of level.shortcut?.clouds ?? []) {
    const p = solid.create(c.x, c.y, 'shortcut-cloud').setDisplaySize(260, 50) as Phaser.Physics.Arcade.Sprite;
    p.refreshBody();
    p.body!.setSize(240, 20).setOffset(5, 10);
  }

  for (const s of level.signs ?? []) {
    new PaperNote(scene, s.x, s.y, s.text, { kind: 'taped' }).setAngle(((s.x * 7) % 5) - 2).setDepth(level.dark ? 6.5 : 0); // read it even in the dark
  }

  return { solid, lava, liquids, car, hasCar, movers, critters, gems, doors, vines, springs, exit, portals, lamps, secret, look, flags, sparkles, width: W };
}

/** Lava creeps sideways and heaves a little. */
function flow(scene: Phaser.Scene, pool: Phaser.GameObjects.TileSprite) {
  scene.tweens.add({ targets: pool, tilePositionX: 200, duration: 9000, repeat: -1 });
  scene.tweens.add({ targets: pool, y: pool.y + 4, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
}

/** You can jump up through it and land on top. */
function throughFromBelow(o: Phaser.GameObjects.GameObject) {
  const c = (o.body as Phaser.Physics.Arcade.StaticBody).checkCollision;
  c.down = c.left = c.right = false;
}

/** Rock you can stand on, with moss along the open tops and stone icicles under the open undersides. */
function buildRocks(scene: Phaser.Scene, level: Level, look: Look, solid: Phaser.Physics.Arcade.StaticGroup) {
  const rocks = level.rocks!;
  const art = isCave(look) ? look : 'cave';
  for (const r of rocks) {
    // tiles line up with the world, so two rocks side by side look like one
    scene.add.tileSprite(r.x, r.y, r.w, r.h, `rock-${art}`).setOrigin(0).setTilePosition(r.x % 200, r.y % 200).setDepth(-4);
    solid.add(scene.add.zone(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h));
  }
  const rand = rng(hashString(level.name));
  // ink down the open sides, a little wobbly like the rest of the drawing (sides are tops of the cave turned over)
  const turned = rocks.map((r) => ({ x: r.y, y: r.x, w: r.h, h: r.w }));
  const ink = scene.add.graphics().setDepth(-3).lineStyle(5, art === 'crystal' ? 0x38326b : 0x5a4133);
  for (const e of [...openEdges(turned, 'top'), ...openEdges(turned, 'bottom')]) {
    if (e.y <= 0 || e.y >= (level.width ?? 4000)) continue;
    ink.beginPath().moveTo(e.y, e.x);
    for (let y = e.x + 25; y < e.x + e.w; y += 25) ink.lineTo(e.y + (rand() - 0.5) * 5, y);
    ink.lineTo(e.y, e.x + e.w).strokePath();
  }
  for (const t of openEdges(rocks, 'top')) scene.add.tileSprite(t.x, t.y - 7, t.w, 34, `rocktop-${art}`).setOrigin(0).setTilePosition(t.x % 200, 0).setDepth(-3);
  for (const b of openEdges(rocks, 'bottom')) {
    for (let x = b.x + 40 + rand() * 80; x < b.x + b.w - 30; x += 90 + rand() * 170) {
      scene.add.image(x, b.y - 3, `icicle-${art}`).setOrigin(0.5, 0).setScale(0.45 + rand() * 0.55).setDepth(-5);
    }
  }
}

/** The car's hit box: the building and wheels, not the roof flowers. Call again after the picture changes. */
export function fitCarBody(car: Phaser.Physics.Arcade.Sprite) {
  car.body!.setSize(car.width * 0.95, car.height * 0.6).setOffset(car.width * 0.025, car.height * 0.4);
}

/** Glide every moving platform along its path. `tSec` is seconds since the level began. */
export function updateMovers(built: BuiltLevel, tSec: number) {
  for (const { sprite, spec } of built.movers) {
    // follow the slope of the path with a small clamped pull; snap if far off (after a pause or on the first frame)
    const d = moverDrive(spec, tSec, sprite.x, sprite.y);
    if (d.snap) {
      sprite.setPosition(d.x, d.y);
      (sprite.body as Phaser.Physics.Arcade.Body).reset(d.x, d.y);
    }
    sprite.setVelocity(d.vx, d.vy);
  }
}

/**
 * Call after moving a creature by hand. Its hit box follows, and the physics is told this is not a movement of its own:
 * otherwise it adds the same step again, and anything fast ends up far from where it should be.
 */
export function placed(sprite: Phaser.Physics.Arcade.Sprite) {
  const b = sprite.body as Phaser.Physics.Arcade.Body;
  b.updateFromGameObject();
  b.prev.copy(b.position);
  b.prevFrame.copy(b.position);
}

/** Walk every living critter along its patrol. Moves it directly, since nothing pushes it. */
export function updateCritters(built: BuiltLevel, tSec: number) {
  for (const c of built.critters) {
    if (!c.alive) continue;
    if (c.spec.kind === 'eagle') { fly(c, tSec); continue; }
    const at = critterAt(c.spec, tSec);
    c.sprite.setPosition(at.x, c.y + Math.sin(tSec * 8 + c.spec.x) * 2).setFlipX(at.dir < 0);
    placed(c.sprite);
  }
}

/** An eagle: wings beating, then a shadow on the ground, then the swoop. */
function fly(c: BuiltCritter, tSec: number) {
  const e = eagleAt({ ...c.spec, y: c.y }, tSec);
  const bob = e.mood === 'glide' ? Math.sin(tSec * 5 + c.spec.x) * 5 : 0;
  c.sprite.setTexture(e.mood === 'swoop' ? 'critter-eagle-dive' : Math.floor(tSec * (e.mood === 'warn' ? 9 : 4)) % 2 ? 'critter-eagle-1' : 'critter-eagle');
  c.sprite.setPosition(e.x, e.y + bob).setFlipX(e.dir < 0).setAngle(e.mood === 'swoop' ? e.dir * 14 : 0);
  placed(c.sprite);
  const on = e.mood !== 'glide';
  c.shadow!.setVisible(on);
  if (on) c.shadow!.setPosition(e.low.x, e.low.y + 42).setDisplaySize(230 + Math.sin(tSec * 12) * 24, 44).setAlpha(1);
}
