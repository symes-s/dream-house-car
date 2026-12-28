import * as THREE from 'three';
import { inputMode, type InputMode } from './input-mode';
import { TouchControls } from './touch-controls';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { config, type Room } from '../game-config';
import { makeCanvas, pen } from '../art/sketch';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { furnisherFor, type Floating, type RoomKit, type Use } from './rooms';
import { LIFT_WIDTH, layoutFloor, liftX, parseFloor, roomHeight } from './floors';
import { keepOutOfWalls, roomsInSight } from './walls';
import { furnishPieces } from './rooms/pieces3d';
import { footprint, kindOf } from '../inside/pieces.ts';
import { insideOf, snap } from '../inside/rules.ts';
import { LOBBY, finishRoom, groundShadow, moodOf } from './finish';
import { cssColor, glossy, roundedBox } from './style';
import { buildAvatar3D, disposeAvatar3D } from '../avatar/avatar3d';
import type { Avatar } from '../avatar/avatar';
import type { InsidePose } from '../net/schema';

/**
 * First-person "inside the Dream House Car" mode.
 * Smooth, glossy toy blocks with rounded edges, as she asked ("Like smooth 3D blocks",
 * Design Studio 2026-12-12, "Inside the car first"). The outside 2D world stays crayon.
 *
 * Rooms are a list of boxes: easy for her to describe ("put a slide here!").
 */
export class Inside3D {
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(70, 1, 0.1, 100);
  private controls?: PointerLockControls;
  private keys = new Set<string>();
  private running = false;
  private last = 0;
  private touchDevice = false;
  /** Chosen once per visit in enter(): touch never uses pointer lock, desktop never shows touch controls. */
  private mode: InputMode = 'desktop';
  private touchControls?: TouchControls;
  /** Touch screens redraw the shadows a few times a second, not every frame. */
  private shadowAge = 1;
  /** Touch: left half of screen = walk joystick, right half = look around. */
  private touchMove = { x: 0, y: 0 };
  private look = new THREE.Euler(0, 0, 0, 'YXZ');
  /** Rooms the server built from her blueprint. */
  private roomsGroup = new THREE.Group();
  private eastWall?: THREE.Mesh;
  private bounds = { xMin: -5.6, xMax: 5.6, zMin: -5.6, zMax: 5.6 };
  private ready: Room[] = [];
  /** The floor the rooms were last built for. */
  private builtFloor = 0;
  /** Which floor is built right now (0 = G). Every visit to the house starts on G. */
  private floor = 0;
  /** Things you can walk up to and use (doors, the toy box). */
  private interactables: (Use & { room?: boolean; password?: string })[] = [];
  /** Per-frame hooks and walk-blockers from the built rooms (cleared on every rebuild). */
  private frameFns: ((dt: number, now: number, player: THREE.Vector3) => void)[] = [];
  private solids: { x: number; z: number; w: number; d: number }[] = [];
  /** Eyes above standing height (bouncing, climbing): eased towards liftTarget. */
  private liftTarget = 0;
  private liftNow = 0;
  /** Being carried along a slide. */
  private riding?: { path: THREE.Vector3[]; t: number; seconds: number; done?: () => void };
  /** Being carried by a river, for as long as you like. */
  private floating?: Floating;
  /** A minigame has the screen: no walking, looking or using. */
  private paused = false;
  private sun?: THREE.DirectionalLight;
  /** Each built room's x range and how far you can walk across it (a giant room is wider than the car). */
  private spans: { x0: number; x1: number; half: number; id: string; group: THREE.Group; glow: number; color: string; night: boolean }[] = [];
  /** One warm lamp for the whole house: it shines in the polished room you are in (more lights would be slow). */
  private lamp = new THREE.PointLight('#ffd9a0', 0, 16, 1.6);
  /** Jumping: height above the ground under you, and its speed. Trampolines bounce you higher. */
  private hop = 0;
  private vy = 0;
  private wantJump = false;
  private trampolines: { x: number; z: number; w: number; d: number; power: number }[] = [];
  /** Closed doors block the way until they are opened. */
  private doors: { x: number; open: boolean }[] = [];
  private useEl?: HTMLElement | null;
  private passForm?: HTMLFormElement | null;
  private passInput?: HTMLInputElement | null;
  private passMsg?: HTMLElement | null;
  private hintEl?: HTMLElement | null;
  private nearUse?: (typeof this.interactables)[number];

  /** Where I am, every frame while inside (the game sends it to friends). */
  onMove?: (pose: InsidePose) => void;
  /** Friends inside the house with me, drawn as their 3D avatars with a name tag. */
  private friends = new Map<string, { model: THREE.Group; target: InsidePose; here: boolean; placed: boolean; name: string; avatar: Avatar }>();
  private friendsGroup = new THREE.Group();

  constructor(private host: HTMLElement, private onExit: () => void) {
    this.scene.add(this.friendsGroup);
  }

  /** A friend joined or moved. They only show while they are inside the house too. */
  setFriend(id: string, f: { name: string; avatar: Avatar; mode: string; inside: InsidePose }) {
    let fr = this.friends.get(id);
    if (!fr) {
      const model = buildAvatar3D(f.avatar);
      model.traverse((o) => { o.castShadow = true; });
      const tag = this.label(f.name || 'Friend', 1.1);
      tag.position.y = 2.05;
      tag.userData.billboard = true;
      model.add(tag);
      this.friendsGroup.add(model);
      fr = { model, target: f.inside, here: false, placed: false, name: f.name, avatar: f.avatar };
      this.friends.set(id, fr);
    }
    fr.target = f.inside;
    fr.here = f.mode === 'inside';
    if (!fr.here) fr.placed = false; // next time they come in, appear where they are (no gliding across the house)
  }

  removeFriend(id: string) {
    const fr = this.friends.get(id);
    if (!fr) return;
    this.friendsGroup.remove(fr.model);
    disposeAvatar3D(fr.model);
    this.friends.delete(id);
  }

  enter() {
    this.mode = inputMode();
    this.touchDevice = this.mode === 'touch';
    document.body.classList.toggle('nav-touch', this.touchDevice);
    document.body.classList.toggle('nav-desktop', !this.touchDevice);
    if (!this.renderer) {
      this.build();
      this.setRooms(this.ready); // rooms assigned before the house was built still get their doorway
    } else if (this.floor !== 0) {
      this.floor = 0;
      this.riding = undefined; // you left half-way down a slide
      this.setRooms(this.ready); // a new visit starts on G
    }
    this.host.classList.add('active');
    this.resize();
    this.running = true;
    this.last = performance.now();
    // Bound per visit, so the Q that opens the house can't also close it: a listener added
    // while an event is being dispatched is not called for that same event.
    addEventListener('keydown', this.onKeyDown);
    addEventListener('keyup', this.onKeyUp);
    requestAnimationFrame(this.loop);
    // Look mode straight away: enter() runs inside the keypress that opened the house,
    // so the browser allows pointer lock without a separate click.
    if (this.mode === 'desktop') this.controls?.lock();
    this.paintHint();
  }

  private paintHint() {
    const keys = this.hintEl?.querySelector('.keys');
    if (keys) {
      keys.textContent = document.pointerLockElement
        ? 'WASD to walk · Space to jump · E to use · Q to go back outside'
        : 'Click to look around · WASD to walk · Space to jump · E to use · Q to go back outside';
    }
    const touch = this.hintEl?.querySelector('.touch');
    if (touch) touch.textContent = 'Left thumb: walk · Right thumb: drag to look';
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.running) return;
    if (this.paused) return; // the minigame has its own keys
    if (this.dialogOpen) {
      if (e.code === 'Escape') this.closePassword();
      return; // typing the password must not walk or leave the house
    }
    if (e.code === 'KeyQ') return this.exit();
    if (e.code === 'KeyE') return this.useNearest();
    const pick = /^(?:Digit|Numpad)([1-3])$/.exec(e.code);
    if (pick && this.choices[+pick[1] - 1]) return this.choices[+pick[1] - 1].run();
    if (e.code === 'Space') { e.preventDefault(); this.wantJump = true; return; }
    this.keys.add(e.code);
  };

  /** Use whatever is in reach: open a door, open the toy box. A locked door asks first. */
  private useNearest() {
    const it = this.nearUse;
    if (!it || this.paused || this.riding) return;
    if (it.password) return this.askPassword(it);
    if (!it.keep) this.interactables = this.interactables.filter((x) => x !== it);
    it.run();
    this.nearUse = undefined;
    this.useEl?.classList.remove('on');
  }

  private choices: { label: string; run: () => void }[] = [];
  private pickEl?: HTMLElement;
  /** Big buttons to pick from. Number keys work too, because the mouse is busy looking round. */
  private choose(options: { label: string; run: () => void }[] = []) {
    this.choices = options.slice(0, 3);
    if (!this.pickEl) {
      if (!options.length) return;
      this.pickEl = document.createElement('div');
      this.pickEl.id = 'three-pick';
      this.host.append(this.pickEl);
    }
    this.pickEl.replaceChildren(...this.choices.map((c, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = this.touchDevice ? c.label : `${i + 1}: ${c.label}`;
      b.addEventListener('click', () => { if (!this.paused && !this.dialogOpen) c.run(); });
      return b;
    }));
  }

  private pending?: (typeof this.interactables)[number];
  private dialogOpen = false;

  private askPassword(it: (typeof this.interactables)[number]) {
    this.pending = it;
    this.dialogOpen = true;
    this.keys.clear();
    this.useEl?.classList.remove('on');
    if (this.passMsg) this.passMsg.textContent = '';
    if (this.passInput) this.passInput.value = '';
    this.passForm?.classList.add('on');
    // focus brings up the on-screen keyboard on an iPad
    setTimeout(() => this.passInput?.focus(), 40);
  }

  private tryPassword() {
    const it = this.pending;
    if (!it) return;
    const said = (this.passInput?.value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const want = (it.password ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!said || said !== want) {
      if (this.passMsg) this.passMsg.textContent = 'Not that one — try again!';
      if (this.passInput) this.passInput.value = '';
      return;
    }
    it.run();
    this.interactables = this.interactables.filter((x) => x !== it);
    this.nearUse = undefined;
    this.closePassword();
  }

  private closePassword() {
    this.dialogOpen = false;
    this.pending = undefined;
    this.passForm?.classList.remove('on');
    this.passInput?.blur();
  }

  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);

  private exit() {
    this.running = false;
    removeEventListener('keydown', this.onKeyDown);
    removeEventListener('keyup', this.onKeyUp);
    // PointerLockControls.unlock() assumes exitPointerLock exists, and throws inside an
    // event handler on browsers/contexts without it, leaving the house open and the game
    // frozen behind it. Releasing it ourselves and staying alive is the safe version.
    try { this.controls?.unlock(); } catch { document.exitPointerLock?.(); }
    this.host.classList.remove('active');
    this.useEl?.classList.remove('on');
    this.choose();
    this.closePassword();
    this.keys.clear();
    this.touchControls?.reset();
    document.body.classList.remove('nav-touch', 'nav-desktop');
    this.onExit();
  }

  private build() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    // iPad: fewer pixels and calmer shadows keep the view smooth, so a finger drag turns the view right away.
    // (At 2x on a retina iPad the house is ~4 million pixels, with ~1000 blocks casting shadows every frame.)
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.touchDevice ? 1.5 : 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = !this.touchDevice; // touch: redrawn a few times a second instead (see loop)
    // a soft studio environment, so the glossy blocks have something to shine with
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    this.host.prepend(this.renderer.domElement);
    // deeper colours: a touch less light on the lens keeps them from washing out
    this.renderer.toneMappingExposure = 0.74;
    this.scene.background = new THREE.Color('#bfe6ff');
    this.camera.position.set(0, 1.6, 4);

    this.controls = new PointerLockControls(this.camera, this.renderer.domElement);
    this.renderer.domElement.addEventListener('click', () => { if (this.mode === 'desktop') this.controls!.lock(); });

    this.touchControls = new TouchControls(this.host, {
      onMove: (x, y) => { this.touchMove = { x, y }; },
      onLook: (dx, dy) => {
        this.look.setFromQuaternion(this.camera.quaternion);
        this.look.y -= dx * 0.005;
        this.look.x = THREE.MathUtils.clamp(this.look.x - dy * 0.005, -1.4, 1.4);
        this.camera.quaternion.setFromEuler(this.look);
      },
    });
    this.host.querySelector('#three-exit')?.addEventListener('click', () => this.exit());
    this.useEl = this.host.querySelector('#three-use');
    this.useEl?.addEventListener('click', () => this.useNearest());
    this.passForm = this.host.querySelector('#three-pass');
    this.passInput = this.host.querySelector('#three-pass-input');
    this.passMsg = this.host.querySelector('#three-pass-msg');
    // Phaser captures game keys (E, A, Space, WASD…) on the whole window and cancels them, which
    // made "pickle party" impossible to type. Keys typed in the box stay in the box.
    for (const type of ['keydown', 'keyup', 'keypress'] as const) {
      this.passInput?.addEventListener(type, (e) => {
        e.stopPropagation();
        if (type === 'keydown' && e.code === 'Escape') this.closePassword();
      });
    }
    this.passForm?.addEventListener('submit', (e) => { e.preventDefault(); this.tryPassword(); });
    this.host.querySelector('#three-pass-cancel')?.addEventListener('click', () => this.closePassword());
    this.host.querySelector('#three-jump')?.addEventListener('pointerdown', (e) => { e.preventDefault(); this.wantJump = true; });
    this.hintEl = document.getElementById('three-hint');
    document.addEventListener('pointerlockchange', () => this.paintHint());

    addEventListener('resize', () => this.resize());

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xd8c8a8, 1.3));
    // a sun through the roof, casting soft shadows (follows you: see loop())
    this.sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = this.sun.shadow.camera.bottom = -12;
    this.sun.shadow.camera.right = this.sun.shadow.camera.top = 12;
    this.sun.shadow.camera.far = 40;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun, this.sun.target, this.lamp);

    const tex = (fill: string, style = 'hachure') => this.tex(fill, style);
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(roundedBox(w, h, d), mat);
      m.position.set(x, y + h / 2, z);
      this.scene.add(m);
      return m;
    };

    // --- the room: floor, walls, ceiling ---
    box(12, 0.1, 12, 0, -0.1, 0, tex('#e8c79a', 'zigzag'));
    box(12, 4, 0.2, 0, 0, -6, tex(config.car.bodyColor));
    box(12, 4, 0.2, 0, 0, 6, tex(config.car.bodyColor));
    box(0.2, 4, 12, -6, 0, 0, tex('#fff3c4'));
    this.eastWall = box(0.2, 4, 12, 6, 0, 0, tex('#fff3c4')); // opens onto her built rooms
    box(12, 0.2, 12, 0, 4, 0, tex(config.car.roofColor, 'cross-hatch'));

    finishRoom(this.scene, LOBBY, 0, 12, 4, { behind: false, ahead: true });
    groundShadow(this.scene, -3.5, -5, 3, 1.2);
    groundShadow(this.scene, 4, -4, 2.2, 3);
    groundShadow(this.scene, 0, -5.2, 1.2, 1.2);
    groundShadow(this.scene, 3.5, 3.5, 3, 3);
    groundShadow(this.scene, -3.5, 4.6, 4, 1);

    // --- furniture you can use ---
    // The couch says something nice when you sit on it.
    const couch = box(3, 0.8, 1.2, -3.5, 0, -5, tex('#ff6fae'));
    this.interactables.push({
      x: -3.5, z: -4.2, label: 'sit on the couch',
      run: () => { this.toast('Cozy! This is the best couch on four wheels.'); couch.userData.wiggle = 1; },
    });
    // The bed is where you have a lie down (and the lights go dim for a moment).
    const bed = box(2.2, 0.6, 3, 4, 0, -4, tex('#9bd8ff'));
    this.interactables.push({
      x: 4, z: -2.6, label: 'lie on the bed',
      run: () => { this.toast('Zzz… five more minutes.'); this.dimFor(1200); bed.userData.wiggle = 1; },
    });
    const toyBox = box(1.2, 1.2, 1.2, 0, 0, -5.2, tex('#ffd23f', 'dots')); // toy box
    const lid = box(1.34, 0.16, 1.34, 0, 1.2, -5.2, tex('#e8b81f'));
    this.interactables.push({
      x: 0, z: -5.2, label: 'open the toy box',
      run: () => {
        lid.userData.slideTo = lid.position.y + 0.55;
        lid.userData.slideZ = lid.position.z - 0.55;
        const prize = new THREE.Mesh(new THREE.SphereGeometry(0.16), new THREE.MeshLambertMaterial({ color: 0xffe066 }));
        prize.position.set(0, 1.5, -5.2);
        this.scene.add(prize);
      },
    });

    // hot tub: a tub with blue bubbling water
    box(3, 0.7, 3, 3.5, 0, 3.5, tex('#b07a4a'));
    const water = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 2.6), new THREE.MeshLambertMaterial({ color: config.car.hotTubColor }));
    water.position.set(3.5, 0.7, 3.5);
    this.scene.add(water);
    for (let i = 0; i < 8; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.08), new THREE.MeshLambertMaterial({ color: 0xffffff }));
      b.position.set(3.5 + (Math.random() - 0.5) * 2, 0.8, 3.5 + (Math.random() - 0.5) * 2);
      b.userData.bubble = Math.random() * 10;
      this.scene.add(b);
    }

    this.interactables.push({
      x: 3.5, z: 2.4, label: 'jump in the hot tub',
      run: () => this.toast('Splash! The bubbles tickle.'),
    });

    this.buildIceCreamShop(tex, box);
    this.scene.add(this.roomsGroup);
    this.castShadows(this.scene);
  }

  /**
   * A material for a colour. Kept the old name and the `style` argument so callers did not
   * change: 'solid' is soft (matte), everything else is the glossy toy-block finish.
   */
  private tex(fill: string, style = 'hachure'): THREE.Material {
    return glossy(cssColor(fill), style === 'solid' ? 'soft' : 'shiny');
  }

  /**
   * Build her blueprint rooms east of the house, one after another, each with a doorway
   * and a labelled prop for every thing she asked for. Called again when a build finishes.
   */
  /** The lift took you to another floor: build that floor and stand you in the middle of its lift. */
  goToFloor(n: number) {
    if (parseFloor(n) === undefined) return; // not a real floor (0-9): stay where you are
    this.floor = n;
    this.riding = undefined;
    this.setRooms(this.ready);
    this.camera.position.x = liftX(this.ready) + LIFT_WIDTH / 2;
    this.camera.position.z = 0;
    this.hop = 0;
    this.vy = 0;
  }

  /** Every room of the house (all floors). Builds the floor you are on. */
  setRooms(rooms: Room[]) {
    // the house can change around you (a friend at the blueprint desk): stay in the room you are in
    const was = this.spans.find((s) => this.camera.position.x >= s.x0 && this.camera.position.x < s.x1);
    const wasFloor = this.builtFloor;
    if (this.floating) { // the river you were on is gone: stand beside it
      this.camera.position.x = this.floating.out.x;
      this.camera.position.z = this.floating.out.z;
      this.floating = undefined;
    }
    this.choose();
    this.builtFloor = this.floor;
    this.ready = rooms;
    this.shadowAge = 1; // new rooms: redraw the shadows on the next frame
    this.interactables = this.interactables.filter((i) => !i.room);
    this.doors = [];
    this.frameFns = [];
    this.solids = [];
    this.trampolines = [];
    this.spans = [];
    this.liftTarget = 0;
    for (const child of [...this.roomsGroup.children]) {
      child.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g && !g.userData.shared) g.dispose(); });
      this.roomsGroup.remove(child);
    }
    this.bounds = { xMin: -5.6, xMax: 5.6, zMin: -5.6, zMax: 5.6 };
    if (this.eastWall) this.eastWall.visible = rooms.length === 0;

    let x = 6;
    // this floor's cells: rooms, halls and the lift (src/three/floors.ts)
    const laidOut = layoutFloor(rooms, this.floor);
    for (const [index, { room, w }] of laidOut.entries()) {
      const cx = x + w / 2;
      const here = new THREE.Group(); // everything in this room, so it can be hidden when you cannot see it
      this.roomsGroup.add(here);
      const H = 4 * roomHeight(room); // a tall room's walls and ceiling stand across its floors
      const wallMat = this.tex(this.hue(room.name, 0.35), 'zigzag');
      const trimMat = this.tex('#fffdf5', 'solid');
      const add = (bw: number, bh: number, bd: number, bx: number, by: number, bz: number, m: THREE.Material) => {
        const mesh = new THREE.Mesh(roundedBox(bw, bh, bd), m);
        mesh.position.set(bx, by + bh / 2, bz);
        here.add(mesh);
        return mesh;
      };

      // the plain blocks: floor and ceiling
      const mood = moodOf(room); // its colours, patterns, windows and lamp (src/three/finish.ts)
      add(w, 0.1, w, cx, -0.1, 0, this.tex('#e8c79a', 'zigzag'));
      add(w, 0.2, w, cx, H, 0, this.tex(config.car.roofColor, 'cross-hatch'));

      // walls
      add(w, H, 0.2, cx, 0, -w / 2, wallMat);
      add(w, H, 0.2, cx, 0, w / 2, wallMat);

      const last = index === laidOut.length - 1;
      const posters = insideOf(room).pieces.filter((p) => kindOf(p)?.photo).map((p) => { const q = snap(p, w), f = footprint(q); return { x: q.x, near: q.z > 0, half: (f.x1 - f.x0) / 2 }; });
      finishRoom(here, mood, cx, w, H, { behind: true, ahead: !last }, posters);
      const furnish = furnisherFor(room);
      if (!furnish && !room.inside) add(w * 0.55, 0.03, w * 0.55, cx, 0.03, 0, this.tex(this.hue(room.name + ' rug', 0.55), 'solid')); // until somebody lays it out

      // the wall you come in through, with a doorway in the middle
      const side = (w - 2.2) / 2;
      // Two rooms share each wall: each builds its own half of it, in its own colour, with the same doorway.
      const endWall = (wx: number, doorway: boolean) => {
        if (!doorway) return void add(0.1, H, w, wx, 0, 0, wallMat);
        add(0.1, H, side, wx, 0, -(w / 2 - side / 2), wallMat);
        add(0.1, H, side, wx, 0, w / 2 - side / 2, wallMat);
        add(0.1, H - 2.6, 2.2, wx, 2.6, 0, wallMat); // over the door
      };
      endWall(cx - w / 2 + 0.05, true);
      endWall(cx + w / 2 - 0.05, !last);

      // a white door frame, so the doorway reads as a door
      add(0.34, 2.75, 0.16, cx - w / 2, 0, -1.1, trimMat);
      add(0.34, 2.75, 0.16, cx - w / 2, 0, 1.1, trimMat);
      add(0.34, 0.16, 2.36, cx - w / 2, 2.6, 0, trimMat);

      // the room's name, above the door and facing in
      const sign = this.label(room.name, Math.min(4, w * 0.6));
      sign.position.set(cx - w / 2 + 0.22, 3.35, 0);
      sign.rotation.y = Math.PI / 2;
      here.add(sign);

      // A door in her list becomes a real door, and a password she set really locks it.
      let secretDoor: RoomKit['door'];
      const doorThing = room.things.find((t) => /door|gate/i.test(t));
      const password = room.password ?? room.things.map((t) => /password\s*[:=]\s*(.+)$/i.exec(t)?.[1]).find(Boolean);
      if (doorThing) {
        const doorX = index < laidOut.length - 1 ? cx + w / 2 : cx - w / 2;
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.9, 2.4), this.tex('#b5743f', 'cross-hatch'));
        panel.position.set(doorX, 1.45, 0);
        here.add(panel);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.1), new THREE.MeshLambertMaterial({ color: 0xffd23f }));
        knob.position.set(-0.2, -0.05, 0.85); // child of the door, so it opens with it
        panel.add(knob);
        const door = { x: doorX, open: false };
        this.doors.push(door);
        secretDoor = { x: doorX, mesh: panel, isOpen: () => door.open };
        this.interactables.push({
          room: true, x: doorX - 1.2, z: 0,
          label: password ? `unlock the ${doorThing}` : `open the ${doorThing}`,
          password,
          run: () => { door.open = true; panel.userData.slideTo = panel.position.y + 3.4; },
        });
      }

      // A room that has been built for real furnishes itself; the rest get labelled props.
      this.spans.push({ x0: cx - w / 2, x1: cx + w / 2, half: w / 2 - 0.6, id: room.id, group: here, glow: mood.glow, color: mood.lamp, night: !!mood.night });
      const kit: RoomKit = { ...this.kit(room, cx, w, here), door: secretDoor, doorwayAhead: !last };
      const before = this.solids.length;
      furnish?.(kit);
      // and whatever the players put in it (decision 0022)
      if (furnish ? room.inside?.length : true) furnishPieces(kit, this.solids.slice(before).map((b) => ({ x: b.x - cx, z: b.z, w: b.w, d: b.d })));

      x += w;
      this.bounds.xMax = cx + w / 2 - 0.8;
    }
    this.castShadows(this.roomsGroup);
    if (was && wasFloor === this.floor) {
      const now = this.spans.find((s) => s.id === was.id);
      if (now) this.camera.position.x += now.x0 - was.x0;
      else { // that room is not on this floor any more: step out into the lift
        this.camera.position.x = liftX(rooms) + LIFT_WIDTH / 2;
        this.camera.position.z = 0;
      }
    }
  }

  /** Every block casts and catches soft shadows (labels and glowing things don't cast). */
  private castShadows(root: THREE.Object3D) {
    root.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      const flat = (o as THREE.Mesh).geometry.type === 'PlaneGeometry';
      o.castShadow = !flat && !o.userData.noShadow;
      o.receiveShadow = true;
    });
  }

  /** The toolbox a room furnisher builds with (see rooms/kit.ts). */
  private kit(room: RoomKit['room'], cx: number, w: number, group: THREE.Group): Omit<RoomKit, 'doorwayAhead'> {
    return {
      room, cx, w, group, host: this.host, raised: [],
      friends: () => [...this.friends.values()].filter((f) => f.here).map((f) => ({ name: f.name, avatar: f.avatar, at: f.model.position })),
      floors: { rooms: this.ready, current: this.floor, go: (f) => this.goToFloor(f) },
      box: (bw, bh, bd, bx, by, bz, m) => {
        const mesh = new THREE.Mesh(roundedBox(bw, bh, bd), m);
        mesh.position.set(bx, by + bh / 2, bz);
        group.add(mesh);
        return mesh;
      },
      tex: (fill, style) => this.tex(fill, style),
      label: (text, width) => this.label(text, width),
      hue: (word, sat) => this.hue(word, sat),
      use: (u) => this.interactables.push({ ...u, room: true }),
      frame: (fn) => this.frameFns.push(fn),
      toast: (msg) => this.toast(msg),
      lift: (h) => { this.liftTarget = h; },
      ride: (path, seconds, done) => { this.riding = { path, t: 0, seconds, done }; this.camera.position.copy(path[0]); this.keys.clear(); },
      float: (f) => {
        if (!group.parent) { // this room has been rebuilt since: stand beside the water
          if (f) { this.camera.position.x = f.out.x; this.camera.position.z = f.out.z; }
          return;
        }
        this.floating = f;
        this.hop = this.vy = this.liftNow = this.liftTarget = 0;
        this.wantJump = false;
      },
      choose: (options) => { if (group.parent) this.choose(options); },
      solid: (sx, sz, sw, sd, shadow = true) => {
        this.solids.push({ x: sx, z: sz, w: sw, d: sd });
        if (shadow) groundShadow(group, sx, sz, sw, sd, 0.062);
      },
      trampoline: (tx, tz, tw, td, power = 1) => this.trampolines.push({ x: tx, z: tz, w: tw, d: td, power }),
      jumping: () => this.hop,
      pause: () => {
        this.paused = true;
        this.keys.clear();
        this.touchMove = { x: 0, y: 0 };
        this.touchControls?.reset();
        this.host.classList.add('paused');
        this.useEl?.classList.remove('on');
        this.nearUse = undefined;
        try { this.controls?.unlock(); } catch { document.exitPointerLock?.(); }
        return () => { this.paused = false; this.host.classList.remove('paused'); this.last = performance.now(); };
      },
    };
  }

  /** Say something over the 3D view for a moment. */
  private toastEl?: HTMLElement | null;
  private toast(msg: string) {
    this.toastEl ??= document.getElementById('game-toast');
    if (!this.toastEl) return;
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl?.classList.remove('show'), 4000);
  }
  private toastTimer?: ReturnType<typeof setTimeout>;

  /** The room's light drops for a moment (used by the bed). */
  private dimFor(ms: number) {
    const light = this.scene.children.find((o) => o instanceof THREE.HemisphereLight) as THREE.HemisphereLight | undefined;
    if (!light) return;
    const before = light.intensity;
    light.intensity = before * 0.25;
    setTimeout(() => (light.intensity = before), ms);
  }

  /** A hand-drawn sign with a word on it. */
  private label(text: string, width: number) {
    const canvas = makeCanvas(512, 128, (_rc, ctx, w, h) => {
      // a smooth rounded sign (the crayon look stays outside)
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#3a4a6b';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.roundRect(6, 6, w - 12, h - 12, 36);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2b3550';
      ctx.font = 'bold 60px "Avenir Next Rounded", "Arial Rounded MT Bold", "Chalkboard SE", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const words = text.slice(0, 40), wide = ctx.measureText(words).width; // a long one gets smaller letters
      if (wide > w - 60) ctx.font = ctx.font.replace('60px', `${Math.floor((60 * (w - 60)) / wide)}px`);
      ctx.fillText(words, w / 2, h / 2);
    });
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Mesh(new THREE.PlaneGeometry(width, width / 4), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.6 }));
  }

  /** A stable kid-friendly colour per word. */
  private hue(word: string, sat: number) {
    let h = 0;
    for (const ch of word) h = (h * 31 + ch.charCodeAt(0)) % 360;
    return `hsl(${h} ${sat * 100}% 70%)`;
  }

  /**
   * Design Studio idea (2026-12-09): the BEST room is "An ice cream shop",
   * and the first thing you see is "A chocolate river". Lives in the front-left corner.
   */
  private chocolate?: THREE.CanvasTexture;
  private buildIceCreamShop(
    tex: (fill: string, style?: string) => THREE.Material,
    box: (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => THREE.Mesh,
  ) {
    // the chocolate river flows across the floor (its swirls move: see loop())
    this.chocolate = new THREE.CanvasTexture(
      makeCanvas(256, 128, (rc, ctx, w, h) => {
        ctx.fillStyle = '#6b3a1e';
        ctx.fillRect(0, 0, w, h);
        for (let x = 10; x < w; x += 60) rc.arc(x, 64, 50, 30, 0, Math.PI, false, pen({ stroke: '#a8673d', strokeWidth: 5 }));
        for (let x = 40; x < w; x += 60) rc.arc(x, 30, 30, 18, Math.PI, Math.PI * 2, false, pen({ stroke: '#4a2510', strokeWidth: 4 }));
      }),
    );
    this.chocolate.colorSpace = THREE.SRGBColorSpace;
    this.chocolate.wrapS = this.chocolate.wrapT = THREE.RepeatWrapping;
    this.chocolate.repeat.set(4, 1);
    const river = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.06, 1.4), new THREE.MeshLambertMaterial({ map: this.chocolate }));
    river.position.set(-2.2, 0.02, 0.6);
    this.scene.add(river);

    // the counter, with ice cream cones on top
    box(4, 1, 1, -3.5, 0, 4.6, tex('#ffd1e8', 'zigzag'));
    const scoops = ['#ff9ad5', '#fff3c4', '#7be0ff', '#a8673d', '#6fe39a'];
    scoops.forEach((c, i) => {
      const x = -5 + i * 0.75;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.45, 12), new THREE.MeshLambertMaterial({ color: 0xe0a95f }));
      cone.rotation.x = Math.PI;
      cone.position.set(x, 1.23, 4.6);
      const scoop = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), new THREE.MeshLambertMaterial({ color: c }));
      scoop.position.set(x, 1.55, 4.6);
      this.scene.add(cone, scoop);
    });

    // the sign
    const sign = new THREE.CanvasTexture(
      makeCanvas(512, 128, (rc, ctx, w, h) => {
        ctx.fillStyle = '#fffaf0';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#ff9ad5';
        ctx.beginPath();
        ctx.roundRect(6, 6, w - 12, h - 12, 36);
        ctx.fill();
        ctx.fillStyle = '#2b2733';
        ctx.font = 'bold 54px "Avenir Next Rounded", "Arial Rounded MT Bold", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🍦 Ice Cream Shop', w / 2, h / 2);
      }),
    );
    sign.colorSpace = THREE.SRGBColorSpace;
    const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.9), new THREE.MeshLambertMaterial({ map: sign }));
    signMesh.position.set(-3.5, 2.9, 5.82);
    signMesh.rotation.y = Math.PI;
    this.scene.add(signMesh);
  }

  private resize() {
    if (!this.renderer) return;
    this.renderer.setSize(innerWidth, innerHeight);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  private loop = (now: number) => {
    if (!this.running || !this.renderer || !this.controls) return;
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;

    const p = this.camera.position;
    const before = { x: p.x, z: p.z };
    if (this.riding) {
      // Down the slide: follow the path, then land where it ends.
      const r = this.riding;
      r.t = Math.min(1, r.t + dt / r.seconds);
      const f = r.t * (r.path.length - 1);
      const i = Math.min(r.path.length - 2, Math.floor(f));
      p.lerpVectors(r.path[i], r.path[i + 1], f - i);
      if (r.t >= 1) {
        this.riding = undefined;
        this.liftNow = Math.max(0, p.y - 1.6);
        r.done?.();
      }
    } else if (this.floating) {
      // On the river: it carries you, and you push whichever way you are looking.
      const k = this.keys, on = (...c: string[]) => (c.some((q) => k.has(q)) ? 1 : 0), go = !this.paused && !this.dialogOpen;
      const fwd = go ? on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') - this.touchMove.y : 0;
      const side = go ? on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + this.touchMove.x : 0;
      const yaw = this.look.setFromQuaternion(this.camera.quaternion).y, much = Math.max(1, Math.hypot(fwd, side));
      const at = this.floating.step(dt, { x: (-Math.sin(yaw) * fwd + Math.cos(yaw) * side) / much, z: (-Math.cos(yaw) * fwd - Math.sin(yaw) * side) / much }, go && this.wantJump);
      this.wantJump = false;
      p.set(at.x, at.y, at.z);
    } else if (!this.paused) {
      const speed = 4 * dt;
      const k = this.keys;
      if (k.has('KeyW') || k.has('ArrowUp')) this.controls.moveForward(speed);
      if (k.has('KeyS') || k.has('ArrowDown')) this.controls.moveForward(-speed);
      if (k.has('KeyA') || k.has('ArrowLeft')) this.controls.moveRight(-speed);
      if (k.has('KeyD') || k.has('ArrowRight')) this.controls.moveRight(speed);
      this.controls.moveForward(-this.touchMove.y * speed);
      this.controls.moveRight(this.touchMove.x * speed);
      // Furniture is solid: slide along it rather than through it.
      const inside = (x: number, z: number) => this.solids.some((b) => Math.abs(x - b.x) < b.w / 2 + 0.3 && Math.abs(z - b.z) < b.d / 2 + 0.3);
      if (inside(p.x, p.z)) {
        if (!inside(before.x, p.z)) p.x = before.x;
        else if (!inside(p.x, before.z)) p.z = before.z;
        else if (!inside(before.x, before.z)) { p.x = before.x; p.z = before.z; }
      }
      this.liftNow += (this.liftTarget - this.liftNow) * Math.min(1, dt * 8);
      // Jump (Space or the ⬆ button). Landing on a trampoline throws you back up, higher.
      const tramp = this.trampolines.find((t) => Math.abs(p.x - t.x) < t.w / 2 && Math.abs(p.z - t.z) < t.d / 2);
      if (this.wantJump && this.hop <= 0.001) this.vy = tramp ? 7 * tramp.power : 4.6;
      this.wantJump = false;
      if (this.hop > 0 || this.vy > 0) {
        this.vy -= 16 * dt;
        this.hop += this.vy * dt;
        if (this.hop <= 0) {
          this.hop = 0;
          // a trampoline keeps you bouncing (a little lower each time) until you jump again
          this.vy = tramp && -this.vy > 2.5 ? -this.vy * 0.82 : 0;
        }
      }
      p.y = 1.6 + this.liftNow + this.hop;
    }
    p.x = THREE.MathUtils.clamp(p.x, this.bounds.xMin, this.bounds.xMax);
    // The walls between rooms (and between the lobby and the first room) have a doorway in the middle.
    // Anywhere else the wall stops you (you slide along it); it never lets you through or moves you sideways.
    keepOutOfWalls(p, before, this.spans.map((s) => s.x0));
    const span = this.spans.find((s) => p.x >= s.x0 && p.x < s.x1);
    const half = span ? span.half : this.bounds.zMax;
    p.z = THREE.MathUtils.clamp(p.z, -half, half);

    // A closed door is a real door: you cannot walk through it.
    for (const d of this.doors) {
      if (d.open) continue;
      if (Math.abs(p.x - d.x) < 0.55 && Math.abs(p.z) < 1.2) p.x = d.x + (p.x >= d.x ? 0.55 : -0.55);
    }

    // Whatever is within reach: show "E: open the …" and let E (or the button) use it.
    let near: (typeof this.interactables)[number] | undefined;
    let best = Infinity;
    if (!this.paused && !this.riding && !this.dialogOpen) {
      for (const it of this.interactables) {
        if (!!it.afloat !== !!this.floating) continue;
        const d = Math.hypot(p.x - it.x, p.z - it.z);
        if (d < (it.reach ?? 2.6) && d < best) { best = d; near = it; }
      }
    }
    if (near !== this.nearUse) {
      this.nearUse = near;
      if (this.useEl) {
        this.useEl.textContent = near ? (this.touchDevice ? `✋ ${near.label}` : `✋ E: ${near.label}`) : '✋ Use';
        this.useEl.classList.toggle('on', !!near);
      }
    }

    this.scene.traverse((o) => {
      if (typeof o.userData.bubble === 'number') o.position.y = 0.8 + Math.abs(Math.sin(now / 400 + o.userData.bubble)) * 0.3;
      if (o.userData.wiggle) {
        o.userData.wiggle = Math.max(0, o.userData.wiggle - dt * 2);
        o.scale.y = 1 + Math.sin(now / 60) * 0.06 * o.userData.wiggle;
      }
      if (o.userData.slideTo !== undefined) o.position.y += (o.userData.slideTo - o.position.y) * Math.min(1, dt * 5);
      if (o.userData.slideZ !== undefined) o.position.z += (o.userData.slideZ - o.position.z) * Math.min(1, dt * 5);
    });

    if (this.chocolate) this.chocolate.offset.x -= dt * 0.25; // the river flows
    for (const fn of this.frameFns) fn(dt, now, p);

    // Tell friends where I am, and move friends towards where they are (feet on the floor, eyes at 1.6).
    this.look.setFromQuaternion(this.camera.quaternion);
    this.onMove?.({ x: p.x, y: p.y - 1.6, z: p.z, yaw: this.look.y });
    for (const fr of this.friends.values()) {
      const m = fr.model;
      m.visible = fr.here;
      if (!fr.here) continue;
      const t = fr.target;
      const k = fr.placed ? Math.min(1, dt * 10) : 1;
      fr.placed = true;
      m.position.x += (t.x - m.position.x) * k;
      m.position.y += (t.y - m.position.y) * k;
      m.position.z += (t.z - m.position.z) * k;
      // the avatar's face is on its +z side; a camera with yaw 0 looks towards -z
      let dy = t.yaw + Math.PI - m.rotation.y;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      m.rotation.y += dy * k;
      const tag = m.children.find((c) => c.userData.billboard);
      if (tag) tag.rotation.y = Math.atan2(p.x - m.position.x, p.z - m.position.z) - m.rotation.y;
    }
    const glow = span?.glow ?? LOBBY.glow;
    this.lamp.position.set(span ? (span.x0 + span.x1) / 2 : 0, 2.7, -0.6);
    this.lamp.color.set(span?.color ?? LOBBY.lamp);
    this.renderer.toneMappingExposure += ((span?.night ? 0.5 : 0.74) - this.renderer.toneMappingExposure) * Math.min(1, dt * 3);
    this.lamp.intensity += (glow * 9 - this.lamp.intensity) * Math.min(1, dt * 4);
    this.sun?.position.set(p.x + 4, 14, p.z + 3);
    this.sun?.target.position.set(p.x, 0, p.z);

    if (this.touchDevice) {
      this.shadowAge += dt;
      if (this.shadowAge > 0.16) { this.renderer.shadowMap.needsUpdate = true; this.shadowAge = 0; }
    }
    roomsInSight(p, this.spans.map((s) => s.x0), this.doors.filter((d) => !d.open).map((d) => d.x)).forEach((on, i) => { this.spans[i].group.visible = on; });
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(this.loop);
  };
}
