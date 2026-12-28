import Phaser from 'phaser';
import { config, design, fetchDesign, type Room } from '../game-config';
import { buildLevel, fitCarBody, levelWidth, updateCritters, updateMovers, GROUND_TOP, type BuiltLevel, type Level } from '../level';
import { GemState, GEM_HEX, type GemColor } from '../gems';
import { isBop } from '../paths';
import { PHYSICS, SPRING_BOOST, VINE } from '../physics';
import { levelTitle, loadLevel, befriendDragon, friendlyDragons, migrateLevels, nextLevel, saveBest, saveLevel } from '../progress';
import { adventureBySlot, adventureIndex, adventureStates, extraAdventures, isAdventureIndex, loadFinished, saveFinished, type Adventure } from '../extra-levels';
import { openAdventurePanel } from '../adventure-panel';
import { isCave, lookFor, type Look } from '../theme';
import { caveSky } from '../art/caves';
import { CaveDark } from '../cave-dark';
import { sparkleSpots } from '../levels/from-map';
import { MAX_FALL } from '../levels/walk';
import { BACKDROP_H, drawBackdrop, LAYERS, type OpenLook } from '../art/backdrop';
import { FONT, paperButton, PaperNote } from '../art/paper';
import { DRAGON_THING, ridden } from '../creatures';
import { Dragon } from './dragon';
import { FEET, Rides, rideTexture, SEAT } from './rides';
import { FRIEND, Lively, type By } from './lively';
import { viewHeight } from './view';
import { elsewhereNotes, EXTRA_BASE, sameLevel, thingsOnLevel } from '../net/keys';
import { drawCar, rocketsOf } from '../art/car';
import { levels, secretLevels } from '@content/levels';
import { Inside3D } from '../three/Inside3D';
import { Multiplayer, myName, type Friend } from '../net/multiplayer';
import { makeAvatarTextures } from '../art/avatar2d';
import { loadAvatar } from '../avatar/store';
import { climb } from '../sound/moments';
import { sound } from '../sound/sound';
import { calm } from '../calm';

const H = 720;
/** Main levels come first; the hidden route's levels sit after them and are never part of normal progress. */
const allLevels = [...levels, ...secretLevels];
const MAIN = levels.length;

/** localStorage, or nothing if the browser will not give it to us (private mode). */
function safeStorage(): Storage | undefined {
  try { return window.localStorage; } catch { return undefined; }
}

type Keys = Record<'left' | 'right' | 'up' | 'a' | 'd' | 'w' | 'space' | 'e' | 'q', Phaser.Input.Keyboard.Key>;

export class PlayScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private car!: Phaser.Physics.Arcade.Sprite;
  /** One for each rocket. */
  private flames: Phaser.GameObjects.Image[] = [];
  private paper!: Phaser.GameObjects.TileSprite;
  private hint!: PaperNote;
  private lively!: Lively;
  private score!: Phaser.GameObjects.Text;
  private keys!: Keys;
  private driving = false;
  private nearCar = false;
  /** On-screen buttons for iPad / touch screens. */
  private touch = { left: false, right: false, up: false };
  private carBtn?: Phaser.GameObjects.Image;
  private houseBtn?: Phaser.GameObjects.Image;
  /** the 2D side-scroller's on-screen buttons: hidden while inside the 3D house, which has its own */
  private touchBtns: Phaser.GameObjects.Image[] = [];
  private sparkles = 0;
  private walkTimer = 0;
  private airJumpsLeft = 0;
  /** How many sparkles in a quick row, and when the last one was. */
  private starRun = 0;
  private starAt = -9999;
  private inside!: Inside3D;
  /** Playing together: friends in the same shared car. */
  private net!: Multiplayer;
  private friends = new Map<string, { sprite: Phaser.GameObjects.Sprite; label: Phaser.GameObjects.Text; ride: Phaser.GameObjects.Image; target: Friend }>();
  private stars: (Phaser.Physics.Arcade.Sprite | undefined)[] = [];
  private starsGone = new Set<number>();
  private who!: Phaser.GameObjects.Text;
  private isInside = false;
  /** Rooms already announced, and a timer that notices finished builds in either mode. */
  private readyIds = new Set<string>();
  private settingsOverlay?: string;
  private buildWatch?: ReturnType<typeof setInterval>;
  private toastTimer?: ReturnType<typeof setTimeout>;
  /** Lava + hearts (Design Studio, 2026-12-09). */
  private hearts = config.player.hearts;
  private heartPics: Phaser.GameObjects.Image[] = [];
  /** Where you come back to (the middle of your body). */
  private checkpoint = { x: 120, y: H - 200 };
  private start = { x: 120, y: H - 200 };
  /** The bottom of this level's world. */
  private floorY = H;
  private dark?: CaveDark;
  private flags: Phaser.GameObjects.Image[] = [];
  private hurtUntil = 0;
  private spaceSky!: Phaser.GameObjects.Rectangle;
  /** Which level of the content pack is being played. */
  private levelIndex = 0;
  /** The daredevil shortcut can only fire once. */
  private shortcutUsed = false;
  /** Where the shortcut lands you: the top gold cloud. */
  private shortcutAt?: { x: number; y: number };
  // --- jungle levels (decision 0013) ---
  private built!: BuiltLevel;
  private gemState = new GemState();
  private gemText!: Phaser.GameObjects.Text;
  /** Seconds on a clock every player shares, so moving platforms and critters agree on every screen. */
  private levelT = 0;
  private ending = false;
  private rides!: Rides;
  private dragon?: Dragon;
  /** A dragon's side gives you a push: for a moment you slide away. */
  private pushed = { until: 0, vx: 0 };
  private vineTouch = false;
  private onVine = false;
  /** Touching a vine right now (jump + a direction leaps off it), and when she may grab one again after a leap. */
  private byVine = false;
  private grabAfter = 0;
  private doorToastAt = 0;
  private backdrop: { pic: Phaser.GameObjects.TileSprite; slide: number; sink: number; y: number }[] = [];
  private clouds: Phaser.GameObjects.Image[] = [];
  /** Friends' last known poses. Kept across level changes (the scene restarts between levels, the room does not). */
  private friendData = new Map<string, Friend>();

  constructor() {
    super('play');
  }

  /** Which level: handed over by a restart, else `?level=N` (1-based, for testing), else the saved one. */
  init(data?: { levelIndex?: number; spawnX?: number }) {
    const store = safeStorage();
    migrateLevels(store, levels.length);
    const q = Number(new URLSearchParams(location.search).get('level'));
    const fromUrl = q >= 1 && !this.started ? q - 1 : undefined;
    this.levelIndex = this.playable(data?.levelIndex ?? fromUrl ?? loadLevel(store, levels.length));
    this.spawnX = data?.spawnX;
    this.started = true;
    if (fromUrl !== undefined) saveLevel(store, this.levelIndex);
  }
  private started = false;

  /** A level index we can really play: a main/hidden level, or an adventure the server sent. Anything else is clamped. */
  private playable(i: number): number {
    if (isAdventureIndex(i) && adventureBySlot(i - EXTRA_BASE)) return i;
    return Math.min(allLevels.length - 1, Math.max(0, Math.floor(i) || 0));
  }
  /** The level data for an index (main, hidden, or an adventure from the Level Forge). */
  private levelAt(i: number): Level {
    return isAdventureIndex(i) ? adventureBySlot(i - EXTRA_BASE)!.level : allLevels[i];
  }
  /**
   * Movement numbers. Inside generated adventures they are always the DEFAULTS (src/physics.ts), the
   * same ones the validator judged the level by, so a Doodle tweak (jump 400, no flaps, heavy gravity)
   * can never make a stored adventure impossible. Everywhere else her Studio choices apply.
   */
  private phys() {
    const you = this.isAdventure()
      ? { speed: PHYSICS.speed, jump: PHYSICS.jump, airJumps: PHYSICS.airJumps, airJumpPower: PHYSICS.airJumpPower }
      : { speed: config.player.speed, jump: config.player.jump, airJumps: config.player.airJumps, airJumpPower: config.player.airJumpPower };
    return this.rides?.riding ? ridden(you) : you;
  }
  private isAdventure() { return isAdventureIndex(this.levelIndex); }
  // --- adventure signpost (decision 0015) ---
  private panelOpen = false;
  private closePanel?: () => void;
  private signpost?: Phaser.GameObjects.Image;
  private signHint?: PaperNote;
  private nearSign = false;
  /** Where to appear when a level starts somewhere other than the beginning (the secret route's end). */
  private spawnX?: number;

  /** Jump straight to a level (saves it too). Handy from the console: game.scene.getScene('play').goToLevel(3) */
  goToLevel(i: number) {
    const idx = this.playable(i);
    if (idx < MAIN) saveBest(safeStorage(), idx, MAIN); // the hidden route is never "your level"
    this.scene.restart({ levelIndex: idx });
  }

  create() {
    const tall = viewHeight(window.innerWidth, window.innerHeight);
    if (tall !== this.scale.height) this.scale.setGameSize(this.scale.width, tall); // fill the screen: an iPad shows more sky
    const level = this.levelAt(this.levelIndex);
    const isFinal = this.levelIndex === MAIN - 1;
    // a restart reuses this scene object, so start every level from a clean slate
    this.driving = false; this.nearCar = false; this.sparkles = 0; this.stars = []; this.starsGone = new Set(); this.starAt = -9999;
    this.hearts = config.player.hearts; this.hurtUntil = 0; this.shortcutUsed = false;
    this.gemState = new GemState(); this.levelT = 0; this.ending = false; this.vineTouch = false; this.onVine = false; this.byVine = false; this.grabAfter = 0;
    this.isInside = false; this.carSig = ''; this.readyIds = new Set(); this.friends = new Map(); this.backdrop = []; this.clouds = []; this.heartPics = []; this.touchBtns = [];
    this.touch = { left: false, right: false, up: false };
    this.physics.world.gravity.y = this.isAdventure() ? PHYSICS.gravity : config.world.gravity;
    this.panelOpen = false; this.closePanel = undefined; this.signpost = undefined; this.signHint = undefined; this.nearSign = false;
    const W = levelWidth(level, isFinal);
    const depth = level.depth ?? 0;
    this.floorY = H + depth;
    this.start = level.start ? { x: level.start.x, y: level.start.y - 60 } : { x: 120, y: H - 200 };
    this.checkpoint = { ...this.start };
    this.dark = undefined;
    // a deep level has no floor under it: fall out and you are back at the flag
    this.physics.world.setBounds(0, -2000, W, this.floorY + 2000 + (depth ? 400 : 0));
    this.cameras.main.setBounds(0, level.noGround ? 0 : -2000, W, this.floorY + (level.noGround ? 0 : 2000));

    this.paper = this.add.tileSprite(0, 0, this.scale.width, this.scale.height, 'paper').setOrigin(0).setScrollFactor(0).setDepth(-30);
    const look = level.look ?? lookFor(level.theme);
    this.addBackdrop(look);
    this.spaceSky = this.add.rectangle(-200, -200, this.scale.width + 400, this.scale.height + 400, 0x1b1640).setOrigin(0).setScrollFactor(0).setAlpha(0);
    if (!isCave(look)) this.add.image(180, 120, 'sun').setScrollFactor(0.1);

    // --- space: rocket the car up high to find the candy planet ---
    if (isFinal && level.car) { // only where the car is: you cannot fly without it
      for (let i = 0; i < 60; i++) this.add.image(Phaser.Math.Between(0, W), Phaser.Math.Between(-1950, -700), 'space-star').setScale(Phaser.Math.FloatBetween(0.6, 1.4));
      const planetY = level.space?.planetY ?? -1650;
      const planet = this.add.image(W / 2, planetY, 'candy-planet');
      this.tweens.add({ targets: planet, angle: 360, duration: 60000, repeat: -1 });
      if (level.space?.label) this.add.text(W / 2, planetY + 250, level.space.label, { fontFamily: FONT, fontSize: '40px', color: '#fff6a8' }).setOrigin(0.5);
    }

    // --- the level comes from content/levels.ts, so a parent can add more ---
    const built: BuiltLevel = buildLevel(this, level, { withCar: isFinal });
    this.built = built;
    const solid = built.solid;
    this.car = built.car;
    this.flags = built.flags;
    built.sparkles.getChildren().forEach((s) => { this.stars[(s as Phaser.Physics.Arcade.Sprite).getData('i') as number] = s as Phaser.Physics.Arcade.Sprite; });
    this.flames = [];

    // --- the player ---
    this.player = this.physics.add.sprite(this.start.x, this.start.y, 'player0');
    this.player.setCollideWorldBounds(true);
    if (level.depth) (this.player.body as Phaser.Physics.Arcade.Body).setMaxVelocityY(MAX_FALL); // a long drop never skips a ledge
    this.player.body!.setSize(36, 90).setOffset(12, 18); // the texture has headroom for hats
    if (this.spawnX !== undefined) { this.player.setPosition(this.spawnX, H - 200); this.checkpoint = { x: this.spawnX, y: H - 200 }; this.spawnX = undefined; }

    // The shortcut: the top gold cloud teleports you to the car.
    // (Older level files had `shortcut` as a plain list of clouds; take its last one.)
    const sc = Array.isArray(level.shortcut) ? level.shortcut.at(-1) : level.shortcut?.teleport;
    this.shortcutAt = sc;

    this.physics.add.collider(this.player, solid);
    for (const m of built.movers) this.physics.add.collider(this.player, m.sprite);
    this.physics.add.overlap(this.player, built.critters.map((c) => c.sprite), (_p, cs) => this.touchCritter(cs as Phaser.Physics.Arcade.Sprite));
    this.physics.add.overlap(this.player, built.gems, (_p, g) => this.takeGem(g as Phaser.Physics.Arcade.Sprite));
    this.physics.add.overlap(this.player, built.vines, () => { this.vineTouch = true; });
    this.physics.add.overlap(this.player, built.springs, (_p, sp) => this.boing(sp as Phaser.Physics.Arcade.Sprite));
    if (built.exit) this.physics.add.overlap(this.player, built.exit, () => this.levelDone());
    for (const p of built.portals) this.physics.add.overlap(this.player, p.sprite, () => this.takePortal(p.to));
    if (built.secret) this.physics.add.overlap(this.player, built.secret, () => this.enterSecret());
    this.physics.add.collider(this.car, solid);
    this.physics.add.overlap(this.player, built.lava, () => this.hitLava());
    this.physics.add.overlap(this.player, built.sparkles, (_p, s) => {
      const i = (s as Phaser.Physics.Arcade.Sprite).getData('i') as number;
      this.net.collectStar(this.levelIndex, i); // together: the server makes it disappear for everyone on this level
      this.removeStar(i, 'me');
    });

    this.lively = new Lively(this, this.player, look);
    this.pushed = { until: 0, vx: 0 };
    this.rides = new Rides(this, this.player, level.rides ?? [], solid, built.lava, this.floorY);
    this.dragon = level.dragon && new Dragon(this, level.dragon, this.player, this.lively, friendlyDragons(safeStorage()).includes(level.dragon.name), {
      bopped: (i) => this.net.bopCritter(this.levelIndex, DRAGON_THING + i),
      scorched: () => this.oops('🔥 Hot, hot, hot! Jump over the fire or get behind it.'),
      shoved: (dir) => { this.pushed = { until: this.time.now + 260, vx: dir * 420 }; },
      say: (msg) => this.toast(msg),
      won: (by) => {
        befriendDragon(safeStorage(), level.dragon!.name);
        if (by !== 'before' && !calm.on()) this.cameras.main.shake(260, 0.006);
        this.toast(`💚 ${level.dragon!.name} is your friend now! The gate is open.`);
      },
    });
    this.follow();
    if (level.dark) this.dark = new CaveDark(this, level.dark, built.lamps);

    // --- UI ---
    const ui = { fontFamily: FONT, color: '#333', fontSize: '28px', stroke: '#fffde8', strokeThickness: 6 };
    this.add.image(36, 36, 'sparkle').setScrollFactor(0).setDepth(9);
    this.score = this.add.text(64, 16, `0 / ${this.sparkleTotal()}`, ui).setScrollFactor(0).setDepth(9);
    this.who = this.add.text(20, 56, '', { ...ui, fontSize: '22px' }).setScrollFactor(0).setDepth(9);
    this.drawHearts();
    this.gemText = this.add.text(this.scale.width - 20, 104, '', { ...ui, fontSize: '30px' }).setOrigin(1, 0).setScrollFactor(0).setDepth(9);
    this.add.text(this.scale.width - 20, 16, config.car.name, ui).setOrigin(1, 0).setScrollFactor(0).setDepth(9);
    this.hint = new PaperNote(this, this.scale.width / 2, this.scale.height - 34, this.runHint(), { size: 23, pad: 14 }).pin(9);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys({
      left: 'LEFT', right: 'RIGHT', up: 'UP', a: 'A', d: 'D', w: 'W', space: 'SPACE', e: 'E', q: 'Q',
    }) as Keys;

    // Key events (not polling) so even a super-quick tap is never missed.
    for (const key of ['SPACE', 'UP', 'W']) kb.on(`keydown-${key}`, (e: KeyboardEvent) => !e.repeat && this.jump());
    kb.on('keydown-E', () => this.hopInOrOut());
    kb.on('keydown-Q', () => this.goInside());

    if (this.sys.game.device.input.touch) this.addTouchControls();

    if (!this.inside) { // made once: the 3D house outlives level changes
      this.inside = new Inside3D(document.getElementById('three')!, () => {
        this.isInside = false;
        makeAvatarTextures(this, 'player', loadAvatar()); // a new outfit from Doodle Make shows up right away
        this.player.setTexture('player0'); // let go of the old picture: drawing a deleted one stops the whole game
        this.touch = { left: false, right: false, up: false };
        for (const b of this.touchBtns) b.setVisible(true); // car/house buttons re-hide themselves in update()
        this.scene.resume();
        this.input.keyboard!.resetKeys();
      });

      // Inside the house the 2D scene is paused, so the 3D view reports where I am instead.
      this.inside.onMove = (at) => {
        const me = this.driving ? this.car : this.player;
        this.net?.sendPose({ x: me.x, y: me.y, flip: me.flipX, mode: 'inside', frame: 0, level: this.levelIndex, inside: at });
      };
    }

    if (isFinal && level.car) this.addSignpost(level.car.x, this.built.width);
    this.startMultiplayer();
    this.applySharedWorld();
    this.showBuiltRooms();
    // Keep watching while inside the 3D house too: the scene is paused there, but a plain
    // timer still runs, so a build that finishes while she's inside still lands and pings her.
    this.buildWatch = setInterval(() => void this.checkBuilds(), 3000);
    this.events.once('shutdown', () => { clearInterval(this.buildWatch); sound.rumble(false); });
    this.showLevelCard(this.levelIndex < MAIN ? levelTitle(this.levelIndex, level.name) : `✨ ${level.name} ✨`);
  }

  private sparkleTotal() {
    const l = this.levelAt(this.levelIndex);
    return sparkleSpots(l).length;
  }

  /** Down in a cave you need to see below you as well as above, and the view keeps up with a drop. */
  private follow() {
    const deep = !!this.levelAt(this.levelIndex).depth;
    this.cameras.main.startFollow(this.driving ? this.car : this.player, true, 0.1, deep ? 0.2 : 0.1, 0, deep ? 20 : 120);
  }

  /** The cave door near the car: a way back to an earlier level. */
  private takePortal(to: number) {
    if (this.ending || this.driving) return;
    this.ending = true;
    this.cameras.main.fadeOut(500, 20, 12, 40);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.goToLevel(to));
  }

  private runHint() {
    const goal = this.levelIndex === MAIN - 1 ? 'find the Dream House Car!' : this.isAdventure() ? 'find the gate to get back to the car!' : 'find the gate to the next level!';
    return this.sys.game.device.input.touch ? `◀ ▶ run · ⬆ jump · ${goal}` : `← → to run · Space to jump · ${goal}`;
  }

  /** A short title card, big enough to read aloud: "Level 3: Deep Jungle". It never stops you moving. */
  private showLevelCard(title: string) {
    const { width: w, height: h } = this.scale;
    const card = new PaperNote(this, w / 2, h / 2 - 90, title, { size: 56, kind: 'taped', pad: 44 }).pin(40).setAngle(-1.5).setScale(0.7);
    this.tweens.add({ targets: card, scale: 1, duration: 450, ease: 'Back.easeOut' });
    this.tweens.add({ targets: card, alpha: 0, y: card.y - 60, delay: 2300, duration: 500, ease: 'Sine.easeIn', onComplete: () => card.destroy() });
  }

  /** A crayon sky and layers of hills and trees that slide slower than the world (parallax). */
  private addBackdrop(look: Look) {
    const { width: w, height: h } = this.scale;
    if (look === 'cave' || look === 'crystal') {
      this.add.rectangle(0, 0, w, h, Phaser.Display.Color.HexStringToColor(caveSky(look)).color).setOrigin(0).setScrollFactor(0).setDepth(-20);
      (['far', 'mid'] as const).forEach((l, i) => this.backdrop.push({ pic: this.add.tileSprite(0, 0, w, h, `bg-${look}-${l}`).setOrigin(0).setScrollFactor(0).setDepth(-19 + i), slide: [0.12, 0.3][i], sink: 0, y: 0 }));
      return;
    }
    drawBackdrop(this, look as OpenLook);
    // a little see-through, so the notebook lines still show: this is a drawing on paper
    const sky = this.add.tileSprite(0, 0, w, h, `bg-${look}-sky`).setOrigin(0).setScrollFactor(0).setDepth(-20).setAlpha(0.86);
    sky.setTileScale(1, h / 960);
    this.backdrop.push({ pic: sky, slide: 0.03, sink: 0, y: 0 });
    LAYERS.forEach((l, i) => this.backdrop.push({
      pic: this.add.tileSprite(0, h - BACKDROP_H, w, BACKDROP_H, `bg-${look}-${l}`).setOrigin(0).setScrollFactor(0).setDepth(-18 + i),
      slide: [0.1, 0.24, 0.45][i], sink: [0.1, 0.2, 0.36][i], y: h - BACKDROP_H,
    }));
    for (let i = 0; i < 5; i++) this.clouds.push(this.add.image(i * 330 + 90, 90 + ((i * 97) % 190), `sky-cloud-${i % 2}`).setScrollFactor(0).setDepth(-19).setAlpha(0.8).setScale(0.75 + (i % 3) * 0.22));
  }

  /** Slide the far-away things along with the camera. */
  private moveBackdrop() {
    const cam = this.cameras.main, cave = isCave(this.built.look);
    const up = Math.max(0, H - this.scale.height - cam.scrollY); // climb, and the hills sink away below
    for (const b of this.backdrop) {
      b.pic.tilePositionX = cam.scrollX * b.slide;
      if (cave) b.pic.tilePositionY = cam.scrollY * b.slide;
      else b.pic.y = b.y + up * b.sink;
    }
    const span = this.scale.width + 300;
    this.clouds.forEach((c, i) => { c.x = Phaser.Math.Wrap(i * 330 + this.time.now * (0.004 + (i % 3) * 0.002) - cam.scrollX * 0.06, 0, span) - 150; });
  }

  // ---------- jungle things ----------

  /** Run into a critter and you go back to the checkpoint; land on its head and it is bopped away. */
  private touchCritter(sprite: Phaser.Physics.Arcade.Sprite) {
    const c = this.built.critters.find((k) => k.sprite === sprite);
    if (!c || !c.alive || this.driving || this.ending) return;
    const pb = this.player.body as Phaser.Physics.Arcade.Body;
    const cb = sprite.body as Phaser.Physics.Arcade.Body;
    const eagle = c.spec.kind === 'eagle';
    const rammed = this.rides.riding && !eagle; // a ride just bumps beetles and slugs out of the way
    if (rammed || isBop(pb.bottom, pb.velocity.y, cb.top, cb.height)) {
      this.net.bopCritter(this.levelIndex, this.built.critters.indexOf(c));
      if (!rammed) this.player.setVelocityY(-440);
      this.removeCritter(this.built.critters.indexOf(c), 'me');
      const star = this.add.image(sprite.x, sprite.y - 20, 'puff');
      this.tweens.add({ targets: star, y: star.y - 60, alpha: 0, duration: 500, onComplete: () => star.destroy() });
    } else this.oops(eagle ? '🪶 Swoosh! Watch for its shadow, or jump on its back.' : 'Oops! Back to the flag. Jump on its head!');
  }

  private oops(msg: string) {
    if (this.time.now < this.hurtUntil || this.driving || this.ending) return;
    this.hurtUntil = this.time.now + 1200;
    this.toast(msg);
    this.sendBackToFlag();
  }

  /** Stand at the last flag (your ride comes too, and sits a bit taller). */
  private toFlag() {
    this.pushed.until = 0;
    this.player.setPosition(this.checkpoint.x, this.checkpoint.y - (this.rides.riding ? SEAT + 4 : 0)).setVelocity(0, 0);
  }

  private sendBackToFlag() {
    this.toFlag();
    sound.play('back');
    if (!calm.on()) this.cameras.main.shake(160, 0.008);
    this.blink(4);
  }

  /** You blink for a moment: nothing can hurt you. Calm: one slow fade. */
  private blink(times: number) {
    this.tweens.add({ targets: this.player, alpha: calm.on() ? 0.5 : 0.2, duration: calm.on() ? 500 : 120, yoyo: true, repeat: calm.on() ? 0 : times, onComplete: () => this.player.setAlpha(1) });
  }

  private takeGem(g: Phaser.Physics.Arcade.Sprite) {
    const color = g.getData('color') as GemColor;
    this.gemState.collect(color);
    sound.play('gem');
    this.lively.ring(g.x, g.y, { red: 0xff4d5e, blue: 0x3a8dff, green: 0x2fbf71, yellow: 0xffc21f }[color]);
    // it flies up to where your gems are kept
    const view = this.cameras.main.worldView, zoom = this.cameras.main.zoom;
    const fly = this.add.image((g.x - view.x) * zoom, (g.y - view.y) * zoom, g.texture.key).setScrollFactor(0).setDepth(10);
    this.tweens.add({ targets: fly, x: this.scale.width - 40, y: 120, scale: 0.6, duration: 620, ease: 'Cubic.easeInOut', onComplete: () => fly.destroy() });
    g.destroy();
    const names: Record<GemColor, string> = { red: 'red', blue: 'blue', green: 'green', yellow: 'yellow' };
    this.toast(`💎 You got the ${names[color]} gem!`);
    this.gemText.setText(this.gemState.list().map((c) => ({ red: '🔴', blue: '🔵', green: '🟢', yellow: '🟡' })[c]).join(' '));
  }

  /** Walk up to a door with its gem and it opens (for everyone on the level). */
  private checkDoors() {
    this.built.doors.forEach((d, i) => {
      if (d.opened || !d.sprite.active || Math.abs(this.player.x - d.sprite.x) > 110 || Math.abs(this.player.y - d.sprite.y) > d.sprite.displayHeight / 2 + 60) return;
      if (this.gemState.tryOpen(d.id, d.color)) {
        this.net.openDoor(this.levelIndex, i);
        this.openDoor(i, 'me');
      } else if (this.time.now > this.doorToastAt) {
        this.doorToastAt = this.time.now + 2500;
        this.toast(`🚪 This door needs the ${d.color} gem`);
      }
    });
  }

  private openDoor(i: number, by: By) {
    const d = this.built.doors[i];
    if (!d || d.opened || !d.sprite.active) return;
    d.opened = true;
    this.tweens.add({ targets: [d.sprite, d.label], alpha: 0, scaleY: 0.2, duration: 400, onComplete: () => { d.sprite.destroy(); d.label.destroy(); } });
    d.sprite.disableBody(false, false); // let her walk through straight away
    if (this.shows(by, d.sprite.x, d.sprite.y)) {
      sound.play('door', { volume: by === 'me' ? 1 : FRIEND });
      for (const up of [-120, 0, 120]) this.lively.burst(d.sprite.x, d.sprite.y + up);
    }
    this.toast(by !== 'me' ? '🚪 A friend opened the door!' : '🚪 The door swings open!');
  }

  private boing(spring: Phaser.Physics.Arcade.Sprite) {
    const pb = this.player.body as Phaser.Physics.Arcade.Body;
    if (this.driving || pb.velocity.y < 0 || pb.bottom > spring.y + 20) return;
    this.player.setVelocityY(-SPRING_BOOST);
    sound.play('spring');
    this.lively.ring(spring.x, spring.y);
    this.tweens.add({ targets: spring, scaleY: 0.6, duration: 90, yoyo: true });
  }

  // ---------- the adventure signpost (decision 0015) ----------

  /** Beside the car, once the Level Forge has made at least one adventure. Tap it, or press Down / S next to it. */
  private addSignpost(carX: number, levelWidth: number) {
    if (!extraAdventures().length) return;
    const x = Math.min(levelWidth - 190, carX + this.car.width / 2 + 80); // past the car's end, however wide the house has grown
    const post = this.add.image(x, GROUND_TOP + 8, 'adventure-signpost').setOrigin(0.5, 1).setDepth(-2).setInteractive({ useHandCursor: true });
    post.on('pointerdown', () => this.openSignpost());
    this.tweens.add({ targets: post, angle: 2, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.signpost = post;
    this.signHint = new PaperNote(this, x, GROUND_TOP - 305, '✨ New adventures! ✨', { kind: 'taped' }).setDepth(-1);
    this.tweens.add({ targets: this.signHint, y: this.signHint.y - 10, duration: 900, yoyo: true, repeat: -1 });
    const kb = this.input.keyboard!;
    for (const key of ['DOWN', 'S']) kb.on(`keydown-${key}`, () => { if (this.nearSign) this.openSignpost(); });
  }

  private reachedCar() { return loadLevel(safeStorage(), levels.length) >= MAIN - 1; }

  private openSignpost() {
    if (this.panelOpen || this.driving || this.ending) return;
    const list: Adventure[] = extraAdventures();
    const slots = list.map((a) => a.slot);
    const states = adventureStates(slots, loadFinished(safeStorage(), slots), this.reachedCar());
    this.panelOpen = true;
    this.physics.pause();
    this.touch = { left: false, right: false, up: false };
    this.closePanel = openAdventurePanel(this, list, states, (a) => this.startAdventure(a), () => {
      this.panelOpen = false;
      this.closePanel = undefined;
      this.physics.resume();
    });
  }

  /** Off on an adventure: the title card shows, the gate at the end brings you back to the car. */
  private startAdventure(a: Adventure) {
    if (this.ending) return;
    this.ending = true;
    if (!calm.on()) this.cameras.main.flash(300, 255, 255, 255);
    this.cameras.main.fadeOut(500, 255, 253, 232);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart({ levelIndex: adventureIndex(a.slot) }));
  }

  /** The gate: save that the next level is reached, then fade over to it. The secret route's gate leads to the car. */
  private levelDone() {
    if (this.ending || this.driving) return;
    const to = this.levelAt(this.levelIndex).exit?.to;
    let target: number | null;
    let spawnX: number | undefined;
    const adventure = this.isAdventure();
    if (to === 'car' || adventure) {
      target = MAIN - 1;
      spawnX = (levels[target].car?.x ?? 400) - 190; // just outside the Dream House Car
    } else {
      target = this.levelIndex < MAIN ? nextLevel(this.levelIndex, MAIN) : null;
    }
    if (target === null) return;
    this.ending = true;
    sound.play('levelDone');
    for (const dx of [-70, 0, 70]) this.lively.burst(this.player.x + dx, this.player.y - 40 - Math.abs(dx) / 3);
    if (adventure) {
      // An adventure is finished: remember it (the next one opens), and come back to the car. The main progress stays at the car.
      const slots = extraAdventures().map((a) => a.slot);
      const done = saveFinished(safeStorage(), this.levelIndex - EXTRA_BASE, slots);
      this.toast(slots.some((sl) => !done.has(sl)) ? '🌟 Adventure done! A new one is open at the signpost!' : '🌟 Adventure done! You are back at the car!');
    } else {
      saveBest(safeStorage(), target, MAIN);
      this.toast('🌟 You made it through!');
    }
    this.cameras.main.fadeOut(700, 255, 253, 232);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart({ levelIndex: target, spawnX }));
  }

  /** The hidden way in, high above level 1's spawn. Not saved as progress. */
  private enterSecret() {
    if (this.ending || this.driving) return;
    this.ending = true;
    if (!calm.on()) this.cameras.main.flash(300, 255, 255, 255);
    this.cameras.main.fadeOut(500, 255, 253, 232);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart({ levelIndex: MAIN }));
  }

  /** The rooms the server has finished building. */
  private builtRooms(): Room[] {
    return design.rooms.filter((r) => r.build?.status === 'ready');
  }

  /** What the outside car was last drawn from: it is redrawn when the floorplan changes. */
  private carSig = '';

  /** Redraw the car from the plan when it changed (unless her own drawing of the car is in use). True if it changed. */
  private refreshCar(rooms: Room[]): boolean {
    const sig = JSON.stringify(rooms.map((r) => [r.id, r.name, r.size, r.floor, r.height, r.things, r.icon, r.look?.wall]));
    if (sig === this.carSig) return false;
    const first = this.carSig === '';
    this.carSig = sig;
    if (first || this.cache.json.get('drawings')?.car) return true; // BootScene drew it already, or her own drawing is the car
    const c = this.car;
    const bottom = c.y + c.height / 2;
    drawCar(this, rooms);
    c.setTexture('car');
    c.setY(bottom - c.height / 2);
    fitCarBody(c);
    return true;
  }

  /** What stands inside the rooms: the house follows when somebody lays one out (decision 0022). */
  private insideSig = '';
  private insideChanged(rooms: Room[]): boolean {
    const sig = JSON.stringify(rooms.map((r) => [r.id, r.inside, r.look]));
    const changed = sig !== this.insideSig;
    this.insideSig = sig;
    return changed;
  }

  private showBuiltRooms() {
    const rooms = this.builtRooms();
    this.insideChanged(rooms);
    this.refreshCar(rooms);
    rooms.forEach((r) => this.readyIds.add(r.id));
    this.inside.setRooms(rooms);
  }

  /** The newest change made at the blueprint desk that we know of. */
  private lastChange?: string;
  /** A friend changed the house at the blueprint desk: say who and what. */
  private sayWhoChanged() {
    const c = design.changes[0];
    const before = this.lastChange;
    this.lastChange = c?.at ?? '';
    if (before !== undefined && c && c.at !== before && c.by !== myName()) this.toastDom(`📐 ${c.by} ${c.what}`);
  }

  /** Poll the shared design: new finished rooms appear (and say so) in 2D or inside the house. */
  private async checkBuilds() {
    const fresh = await fetchDesign();
    if (!fresh) return;
    const overlay = JSON.stringify(fresh.settings ?? {});
    if (this.settingsOverlay === undefined) this.settingsOverlay = overlay;
    else if (overlay !== this.settingsOverlay) {
      this.settingsOverlay = overlay;
      this.showDesignToast(); // settings are baked in at start: offer the reload
    }

    this.sayWhoChanged();
    const rooms = this.builtRooms();
    const inside = this.insideChanged(rooms);
    const changed = this.refreshCar(rooms) || inside; // a room moved floors or grew taller: the car and the house follow
    const news = rooms.filter((r) => !this.readyIds.has(r.id));
    if (!news.length) {
      if (changed) this.inside.setRooms(rooms);
      return;
    }
    news.forEach((r) => this.readyIds.add(r.id));
    this.inside.setRooms(rooms);
    const names = news.map((r) => r.name).join(' and ');
    const who = `${names} ${news.length > 1 ? 'are' : 'is'}`;
    this.toastDom(this.isInside ? `🏠 ${who} ready! Look to your right — new rooms are through the door` : `🏠 ${who} ready! Go inside the house and have a look`);
  }

  /** A message over the game that works in 2D and inside the 3D house. */
  private toastDom(msg: string) {
    const el = document.getElementById('game-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), 7000);
  }

  // ---------- playing together ----------

  private startMultiplayer() {
    this.events.once('shutdown', () => this.friends.clear());
    for (const [id, f] of this.friendData) this.addFriend(id, f); // after a level change the sprites are new, the friends are not
    if (this.net) return; // one connection for the whole session, not one per level
    this.net = new Multiplayer({
      friendJoined: (id, f) => {
        this.friendData.set(id, f);
        this.addFriend(id, f);
        this.inside.setFriend(id, f);
        this.updateWho();
      },
      friendMoved: (id, f) => {
        const before = this.friendData.get(id);
        this.friendData.set(id, f);
        if (before !== undefined && (before.level !== f.level || before.mode !== f.mode)) this.updateWho();
        const fr = this.friends.get(id);
        if (fr) fr.target = f;
        this.inside.setFriend(id, f);
      },
      friendLeft: (id) => {
        this.inside.removeFriend(id);
        this.friendData.delete(id);
        const fr = this.friends.get(id);
        fr?.sprite.destroy();
        fr?.label.destroy();
        fr?.ride.destroy();
        for (const k of [0, 1]) if (this.textures.exists(`friend-${id}-${k}`)) this.textures.remove(`friend-${id}-${k}`);
        this.friends.delete(id);
        this.updateWho();
      },
      starGone: (level, i, before) => { if (level === this.levelIndex && this.sceneLive()) this.removeStar(i, before ? 'before' : 'friend'); },
      critterBopped: (level, i, before) => { if (level === this.levelIndex && this.sceneLive()) this.removeCritter(i, before ? 'before' : 'friend'); },
      doorOpened: (level, i, before) => { if (level === this.levelIndex && this.sceneLive()) this.openDoor(i, before ? 'before' : 'friend'); },
      designChanged: () => void this.checkBuilds(),
    });
    void this.net.connect(myName());
  }

  /** True while the scene is being created or running (not mid-restart, when new objects would be lost). */
  private sceneLive() {
    const st = this.sys.settings.status;
    return st >= Phaser.Scenes.CREATING && st <= Phaser.Scenes.PAUSED;
  }

  private addFriend(id: string, f: Friend) {
    if (!this.sceneLive() || this.friends.has(id)) return; // mid-restart: create() adds them from friendData
    makeAvatarTextures(this, `friend-${id}-`, f.avatar);
    const sprite = this.add.sprite(f.x, f.y, `friend-${id}-0`).setDepth(1);
    const label = this.add
      .text(f.x, f.y - 78, f.name, { fontFamily: FONT, fontSize: '20px', color: '#333', backgroundColor: '#fffde8', padding: { x: 6, y: 2 } })
      .setOrigin(0.5).setDepth(2);
    const ride = this.add.image(f.x, f.y, 'ride-rhino').setDepth(1.1).setVisible(false);
    this.friends.set(id, { sprite, label, ride, target: f });
    this.updateWho();
  }

  /** A sparkle is gone (you got it, or a friend did). The count is shared: it's a team. */
  private removeStar(i: number, by: By) {
    if (this.starsGone.has(i)) return;
    this.starsGone.add(i);
    const star = this.stars[i];
    if (star && this.shows(by, star.x, star.y)) {
      this.lively.burst(star.x, star.y);
      if (by === 'me') {
        this.starRun = this.time.now - this.starAt < 900 ? this.starRun + 1 : 0; // quick ones climb a scale
        this.starAt = this.time.now;
        sound.play('sparkle', { up: climb(this.starRun) });
        this.lively.word(star.x, star.y - 26, '+1');
      } else sound.play('sparkle', { volume: FRIEND });
    }
    star?.destroy();
    this.stars[i] = undefined;
    this.sparkles = this.starsGone.size;
    this.score.setText(`${this.sparkles} / ${this.sparkleTotal()}`);
  }

  /** Is it worth a fuss? Yours always is, a friend's only if you can see it, and never what happened before you came. */
  private shows(by: By, x: number, y: number) {
    return by === 'me' || (by === 'friend' && !this.isInside && this.cameras.main.worldView.contains(x, y));
  }

  private updateWho() {
    const all = [...this.friendData.values()];
    const here = sameLevel(all, this.levelIndex).filter((f) => f.mode !== 'inside').map((f) => f.name);
    const lines = [];
    if (here.length) lines.push(`👫 with ${here.join(', ')}`);
    lines.push(...elsewhereNotes(all, this.levelIndex, MAIN));
    this.who.setText(lines.join('\n'));
  }

  /** Catch up with what friends already did on this level: sparkles gone, critters bopped, doors open. */
  private applySharedWorld() {
    const g = this.net.gone;
    for (const i of thingsOnLevel(g.stars, this.levelIndex)) this.removeStar(i, 'before');
    for (const i of thingsOnLevel(g.bops, this.levelIndex)) this.removeCritter(i, 'before');
    for (const i of thingsOnLevel(g.doors, this.levelIndex)) this.openDoor(i, 'before');
  }

  private removeCritter(i: number, by: By) {
    if (i >= DRAGON_THING) return void this.dragon?.loseHeart(i - DRAGON_THING, this.isInside && by === 'friend' ? 'before' : by);
    const c = this.built.critters[i];
    if (!c || !c.alive) return;
    c.alive = false;
    c.shadow?.destroy();
    if (this.shows(by, c.sprite.x, c.sprite.y)) {
      const eagle = c.spec.kind === 'eagle';
      sound.play(eagle ? 'bopEagle' : 'bop', { volume: by === 'me' ? 1 : FRIEND });
      if (eagle) this.lively.drift(c.sprite.x, c.sprite.y, 'feather');
      this.lively.ring(c.sprite.x, c.sprite.y);
      this.lively.burst(c.sprite.x, c.sprite.y);
    }
    this.tweens.add({ targets: c.sprite, scaleY: 0.1, scaleX: 1.4, alpha: 0, duration: 260, onComplete: () => c.sprite.destroy() });
  }

  private showDesignToast() {
    const t = new PaperNote(this, this.scale.width / 2, 140, '🎨 Someone changed the design! Tap here to see it', { pad: 30 }).pin(20);
    t.bg.setInteractive().on('pointerdown', () => location.reload());
    this.time.delayedCall(12000, () => t.destroy());
  }

  /** Smoothly move friends toward where the server says they are, and tell everyone where we are. */
  private updateFriends() {
    for (const [id, { sprite, label, ride, target: f }] of this.friends) {
      sprite.x += (f.x - sprite.x) * 0.3;
      sprite.y += (f.y - sprite.y) * 0.3;
      sprite.setFlipX(f.flip).setTexture(`friend-${id}-${f.frame ? 1 : 0}`);
      const here = f.level === this.levelIndex;
      sprite.setVisible(f.mode === 'walk' && here);
      const car = rideTexture(f.ride);
      ride.setVisible(!!car && sprite.visible);
      if (car) ride.setTexture(car).setPosition(sprite.x + (f.flip ? -8 : 8), sprite.y + FEET + SEAT - 68).setFlipX(f.flip);
      label.setVisible(here && f.mode !== 'inside').setPosition(sprite.x, sprite.y - 78).setText(f.mode === 'drive' ? `${f.name} 🚗` : f.mode === 'inside' ? `${f.name} 🏠` : f.name);
    }
    const me = this.driving ? this.car : this.player;
    this.net.sendPose({
      x: me.x, y: me.y, flip: me.flipX,
      mode: this.isInside ? 'inside' : this.driving ? 'drive' : 'walk',
      frame: this.player.texture.key === 'player1' ? 1 : 0, level: this.levelIndex, ride: this.driving ? 0 : this.rides.code,
    });
  }

  update(_t: number, dt: number) {
    const k = this.keys;
    const t = this.touch;
    const left = k.left.isDown || k.a.isDown || t.left;
    const right = k.right.isDown || k.d.isDown || t.right;
    const up = k.up.isDown || k.w.isDown || k.space.isDown || t.up;

    this.paper.tilePositionX = this.cameras.main.scrollX * 0.3;
    this.levelT = Date.now() / 1000;
    updateMovers(this.built, this.levelT);
    updateCritters(this.built, this.levelT);
    this.rides.update();
    this.dragon?.update(this.levelT);
    this.checkDoors();
    this.moveBackdrop();
    this.lively.update(dt, !this.driving && left !== right);
    this.dark?.update(this.cameras.main, [{ x: this.player.x, y: this.player.y, r: 560 }], this.levelT);
    // the higher you fly, the darker the sky: space!
    // (treetops and towers are not space: only where you can fly, and her level 1 as it always was)
    if (!this.levelAt(this.levelIndex).oneWay || this.built.hasCar) this.spaceSky.setAlpha(Phaser.Math.Clamp((H - this.scale.height - this.cameras.main.scrollY - 200) / 900, 0, 0.92));
    for (const f of this.flags) {
      const fx = f.getData('x') as number, fy = f.getData('y') as number | undefined;
      // a flag up high or down deep has to be touched; one on the grass counts when you pass it
      const there = fy === undefined ? this.player.x > fx : Math.abs(this.player.x - fx) < 60 && Math.abs(this.player.y - (fy - 60)) < 90;
      if (f.texture.key === 'flag' && there) {
        f.setTexture('flag-on');
        this.checkpoint = { x: fx, y: fy === undefined ? H - 200 : fy - 60 };
        sound.play('flag');
        this.lively.burst(fx, (fy ?? GROUND_TOP) - 100);
        this.toast('🚩 Checkpoint!');
      }
    }
    // Standing on the top gold cloud takes you to the car. Checked every frame, so a
    // landing is never missed, and it needs you to be on your feet, not flying past.
    const sc = this.shortcutAt;
    if (sc && !this.shortcutUsed && !this.driving && this.player.body!.blocked.down &&
        Math.abs(this.player.x - sc.x) < 110 && Math.abs(this.player.y - (sc.y - 55)) < 90) {
      this.takeShortcut();
    }

    // beside it or in front of it, however tall the house has grown
    const nearCar = Math.abs(this.player.x - this.car.x) < Math.max(260, this.car.width / 2 + 20) && Math.abs(this.player.y - this.car.y) < this.car.height / 2 + 60;

    this.nearCar = nearCar;
    this.nearSign = !!this.signpost && !this.panelOpen && Math.abs(this.player.x - this.signpost.x) < 150 && Math.abs(this.player.y - GROUND_TOP) < 160;
    const nearRide = !!this.rides.near();
    const found = this.rides.discovered();
    if (found) this.toast(`🏁 You found the ${found}!`);
    this.carBtn?.setVisible(nearCar || this.driving || nearRide || this.rides.riding);
    this.houseBtn?.setVisible(nearCar || this.driving);
    if (this.driving) this.updateCar(left, right, up);
    else this.updatePlayer(left, right, up, dt);
    this.updateFriends();

    const tap = this.sys.game.device.input.touch;
    if (this.driving) this.hint.setText(tap ? 'hold ⬆ for ROCKETS · 🚗 hop out · 🏠 go inside' : '← → drive · hold Space for ROCKETS · E hop out · Q go inside');
    else if (this.rides.riding) this.hint.setText(tap ? `${this.rides.name}! Go fast, jump far · 🚗 hop out` : `${this.rides.name}! Go fast, jump far · E hop out`);
    else if (this.nearSign) this.hint.setText(tap ? '📜 Tap the signpost to see new adventures!' : 'Down / S or click the signpost: new adventures!');
    else if (nearCar) this.hint.setText(tap ? '🚗 hop in the car!   🏠 go inside the house!' : 'E: hop in the car!   Q: go inside the house!');
    else if (nearRide) this.hint.setText(tap ? '🚗 hop in and zoom!' : 'E: hop in and zoom!');
    else this.hint.setText(this.runHint());
  }

  private updatePlayer(left: boolean, right: boolean, up: boolean, dt: number) {
    const p = this.player;
    const onGround = p.body!.blocked.down;
    const ph = this.phys();
    const riding = this.rides.riding;
    p.setVelocityX(this.time.now < this.pushed.until ? this.pushed.vx : left ? -ph.speed : right ? ph.speed : 0);
    if (left) p.setFlipX(true);
    if (right) p.setFlipX(false);
    if (onGround) this.airJumpsLeft = ph.airJumps;

    // hold jump while falling = float down slowly (jetpack glide)
    const glide = config.player.glideFallSpeed;
    if (up && glide > 0 && p.body!.velocity.y > glide) p.setVelocityY(glide);

    // Vines: hold up / jump to climb, let go and you slide down slowly. No new button needed.
    const body = p.body as Phaser.Physics.Arcade.Body;
    this.byVine = this.vineTouch && !riding && this.time.now >= this.grabAfter; // no climbing in a car
    if (this.byVine) {
      body.setAllowGravity(false);
      p.setVelocityY(up ? -VINE.climb : VINE.slide);
      this.airJumpsLeft = ph.airJumps; // a vine is as good as the ground: all your flaps come back
      this.onVine = up;
    } else {
      body.setAllowGravity(true);
      if (this.onVine) { p.setVelocityY(-VINE.hop); this.onVine = false; } // a little hop over the top of the vine
    }
    this.vineTouch = false;

    // simple two-frame walk wobble
    if (riding) {
      p.setTexture('player0');
      if ((left || right) && Math.random() < 0.22) this.lively.puff(p.x + (p.flipX ? 70 : -70), body.bottom - 14, 1);
    } else if ((left || right) && onGround) {
      this.walkTimer += dt;
      p.setTexture(Math.floor(this.walkTimer / 150) % 2 ? 'player1' : 'player0');
    }
    if (p.y > this.floorY + 100) { this.toFlag(); sound.play('back'); } // fell out of the world: back to the flag
  }

  private updateCar(left: boolean, right: boolean, up: boolean) {
    const c = this.car;
    if (left) c.setVelocityX(-config.car.flySpeed);
    if (right) c.setVelocityX(config.car.flySpeed);
    if (left) c.setFlipX(true);
    if (right) c.setFlipX(false);

    if (up) c.setVelocityY(Math.max(c.body!.velocity.y - 40, -config.car.flySpeed));
    // The rockets live under the car and replace the wheels in flight.
    const flying = up || !c.body!.blocked.down;
    const wanted = flying && this.textures.exists('car-flying') ? 'car-flying' : 'car';
    if (c.texture.key !== wanted) c.setTexture(wanted);
    this.fireRockets(up);
    sound.rumble(up);
    this.player.setPosition(c.x, c.y - 60);
  }

  /** Every rocket has its own flame, and now and then a puff of smoke. */
  private fireRockets(on: boolean) {
    const c = this.car;
    const at = rocketsOf(this.builtRooms(), c.width);
    while (this.flames.length < at.length) this.flames.push(this.add.image(0, 0, 'flame').setOrigin(0.5, 0).setDepth(-0.5));
    this.flames.forEach((f, i) => {
      f.setVisible(on && i < at.length);
      if (!f.visible) return;
      const flicker = Math.sin(this.time.now / 45 + i * 2.1) * 0.12 + Math.random() * 0.12;
      f.setPosition(c.x + (c.flipX ? -at[i] : at[i]), c.y + c.height / 2 - 14).setScale(0.44 + flicker * 0.3, 0.92 + flicker);
    });
    if (on && Math.random() < 0.25) this.lively.puff(c.x + at[Math.floor(Math.random() * at.length)], c.y + c.height / 2 + 50, 1);
  }

  /** Jump from the ground, or flap in the air if there are air jumps left. */
  private jump() {
    if (this.driving || !this.scene.isActive() || this.panelOpen) return;
    const p = this.player;
    if (this.byVine && !p.body!.blocked.down) {
      const k = this.keys, t = this.touch;
      if (!(k.left.isDown || k.a.isDown || t.left || k.right.isDown || k.d.isDown || t.right)) return; // climbing already moves you
      // jump and a direction: leap off the vine, and don't catch it again on the way
      this.grabAfter = this.time.now + 300;
      this.byVine = this.onVine = this.vineTouch = false;
      p.setVelocityY(-this.phys().jump);
      sound.play('jump');
    } else if (p.body!.blocked.down) {
      p.setVelocityY(-this.phys().jump);
      sound.play('jump');
    } else if (this.airJumpsLeft > 0) {
      this.airJumpsLeft--;
      p.setVelocityY(-this.phys().airJumpPower);
      sound.play('flap', { up: 2 * Math.max(0, Math.min(6, this.phys().airJumps - this.airJumpsLeft - 1)) });
      const puff = this.add.image(p.x, p.y + 50, 'puff');
      this.tweens.add({ targets: puff, y: puff.y + 40, alpha: 0, scale: 1.6, duration: 450, onComplete: () => puff.destroy() });
      if (!this.rides.riding) this.tweens.add({ targets: p, angle: p.flipX ? -360 : 360, duration: 350, onComplete: () => p.setAngle(0) });
    }
  }

  // ---------- lava and hearts ----------

  private drawHearts() {
    const max = config.player.hearts;
    this.heartPics.forEach((p) => p.destroy());
    this.heartPics = Array.from({ length: max }, (_, i) => this.add.image(this.scale.width - 40 - (max - 1 - i) * 42, 78, i < this.hearts ? 'heart' : 'heart-empty').setScrollFactor(0).setDepth(9));
  }

  /** The heart you lost breaks in two, and the halves drop away. */
  private crackHeart(i: number) {
    const x = this.scale.width - 40 - (config.player.hearts - 1 - i) * 42;
    for (const side of [-1, 1]) {
      const half = this.add.image(x, 78, 'heart').setScrollFactor(0).setDepth(10);
      half.setCrop(side < 0 ? 0 : half.width / 2, 0, half.width / 2, half.height);
      this.tweens.add({ targets: half, x: x + side * 22, y: 150, angle: side * 50, alpha: 0, duration: 800, ease: 'Quad.easeIn', onComplete: () => half.destroy() });
    }
  }

  private hitLava() {
    if (this.driving || this.time.now < this.hurtUntil) return;
    this.hurtUntil = this.time.now + 1500;
    this.hearts--;
    sound.play('lava');
    this.built.liquids.splat(this.player.x, (this.player.body as Phaser.Physics.Arcade.Body).bottom - 8);
    this.crackHeart(this.hearts);
    if (this.hearts <= 0) {
      // out of hearts: back to the very start with all your hearts. Try again!
      this.hearts = config.player.hearts;
      this.checkpoint = { ...this.start };
      this.rides.goHome();
      for (const f of this.flags) f.setTexture('flag');
      this.toast('💥 Out of hearts! Back to the start. You can do it!');
    } else {
      this.toast('🔥 Ouch, lava! You lost a heart.');
    }
    this.drawHearts();
    this.toFlag();
    if (!calm.on()) this.cameras.main.shake(200, 0.01);
    this.blink(5);
  }

  private toast(msg: string) {
    const t = new PaperNote(this, this.scale.width / 2, 145, msg, { size: 30, pad: 22 }).pin(20).setScale(0.8);
    this.tweens.add({ targets: t, scale: 1, duration: 260, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, alpha: 0, delay: 1800, duration: 500, onComplete: () => t.destroy() });
  }

  /** The daredevil way: land on the high cloud, stand next to the car. */
  private takeShortcut() {
    if (this.shortcutUsed || this.driving) return;
    this.shortcutUsed = true;
    if (this.built.hasCar) this.player.setPosition(this.car.x - 200, this.car.y + 110);
    else this.player.setPosition((this.built.exit?.x ?? this.player.x) - 200, GROUND_TOP - 60); // no car here: land by the gate
    this.player.setVelocity(0, 0);
    if (!calm.on()) this.cameras.main.flash(280, 255, 255, 255);
    this.toast('✨ Whoosh! You took the daredevil way.');
  }

  private hopInOrOut() {
    if (!this.scene.isActive() || this.panelOpen || this.ending) return;
    const was = this.driving || this.rides.riding;
    if (this.rides.riding) this.rides.hopOut();
    else if (this.nearCar || this.driving) this.toggleDriving();
    else if (this.rides.hopIn()) this.lively.burst(this.player.x, this.player.y);
    const is = this.driving || this.rides.riding;
    if (is !== was) sound.play(is ? 'hopIn' : 'hopOut');
  }

  private goInside() {
    if (!(this.nearCar || this.driving)) return;
    this.rides.hopOut();
    this.isInside = true;
    sound.rumble(false);
    this.updateFriends(); // let friends see the 🏠 before the scene pauses
    for (const b of this.touchBtns) b.setVisible(false);
    this.touch = { left: false, right: false, up: false };
    this.scene.pause();
    this.inside.enter();
  }

  /** Big, chunky, kid-thumb-sized buttons. Only shown on touch screens. */
  private addTouchControls() {
    this.input.addPointer(3); // allow running + jumping at the same time
    const { width: w, height: h } = this.scale;
    const btn = (x: number, y: number, icon: string) => paperButton(this, x, y, icon);
    const hold = (b: Phaser.GameObjects.Image, key: keyof PlayScene['touch']) => {
      b.on('pointerdown', () => (this.touch[key] = true));
      for (const ev of ['pointerup', 'pointerout']) b.on(ev, () => (this.touch[key] = false));
    };
    const bl = btn(90, h - 90, 'left'), br = btn(230, h - 90, 'right'), bu = btn(w - 90, h - 90, 'up').on('pointerdown', () => this.jump());
    hold(bl, 'left');
    hold(br, 'right');
    hold(bu, 'up');
    const car = btn(w - 230, h - 90, '🚗').on('pointerdown', () => this.hopInOrOut());
    const house = btn(w - 370, h - 90, '🏠').on('pointerdown', () => this.goInside());
    this.carBtn = car;
    this.houseBtn = house;
    this.touchBtns = [bl, br, bu, car, house];
    this.hint.setPosition(570, h - 34); // on the ground between the buttons, never over you
  }

  private toggleDriving() {
    this.driving = !this.driving;
    this.player.setVisible(!this.driving);
    (this.player.body as Phaser.Physics.Arcade.Body).enable = !this.driving;
    this.follow();
    if (!this.driving) {
      this.fireRockets(false);
      sound.rumble(false);
      this.player.setPosition(this.car.x - 200, this.car.y - 60).setVelocity(0, 0);
    }
  }
}
