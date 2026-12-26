import * as THREE from 'three';
import type { Furnisher } from './kit';
import { glossy } from '../style';
import { cyl, loft, makeBurst, put, rand, ring, shared, sided, sphere } from './_lbw-util';

/**
 * Waterpark: a pool, a tower with a rope ladder and a giant twisty water slide into the pool,
 * and a GIANT SPLASH BUCKET that slowly fills, wobbles, and tips over (every 10 seconds).
 * Stand in the blue ring under it if you dare!
 */
export const waterpark: Furnisher = (kit) => {
  const { cx, w } = kit;
  const half = w / 2;
  const BUCKET_EVERY = 30; // her words: "It tips every 30 seconds!"

  // ---------- the pool ----------
  const pcx = cx + 3.3;
  const pcz = -3.2;
  const PS = 3.4;
  const WATER_Y = 0.56;
  const rimCols = ['#ff6fa5', '#ffd23f', '#7bdcb5', '#8ecbff'];
  kit.box(PS, 0.1, PS, pcx, 0, pcz, glossy('#bdeeff', 'soft'));
  for (let k = 0; k < 4; k++) {
    const off = -PS / 2 + 0.425 + k * 0.85;
    kit.box(0.85, 0.7, 0.3, pcx + off, 0, pcz - PS / 2, glossy(rimCols[k]));
    kit.box(0.85, 0.7, 0.3, pcx + off, 0, pcz + PS / 2, glossy(rimCols[(k + 2) % 4]));
    kit.box(0.3, 0.7, 0.85, pcx - PS / 2, 0, pcz + off, glossy(rimCols[(k + 1) % 4]));
    kit.box(0.3, 0.7, 0.85, pcx + PS / 2, 0, pcz + off, glossy(rimCols[(k + 3) % 4]));
  }
  const PW = PS - 0.3;
  const wg = new THREE.PlaneGeometry(PW, PW, 20, 20);
  wg.rotateX(-Math.PI / 2);
  const wpos = wg.attributes.position as THREE.BufferAttribute;
  const water = new THREE.Mesh(
    wg,
    new THREE.MeshPhysicalMaterial({ color: '#25b4ff', transparent: true, opacity: 0.74, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.05 }),
  );
  put(kit, water, pcx, WATER_Y, pcz);
  // a pool ring and a duck, bobbing about
  const floatie = new THREE.Group();
  {
    const r1 = ring(kit, 0.34, 0.12, glossy('#ff5a5f'), 0, 0, 0);
    const r2 = ring(kit, 0.34, 0.125, glossy('#ffffff'), 0, 0, 0);
    r2.scale.set(1, 1, 0.45);
    kit.group.remove(r1, r2);
    floatie.add(r1, r2);
    r1.position.set(0, 0, 0);
    r2.position.set(0, 0, 0);
    kit.group.add(floatie);
  }
  const duck = new THREE.Group();
  {
    const yel = glossy('#ffd93d');
    const body = new THREE.Mesh(shared('sph|0.18', () => new THREE.SphereGeometry(0.18, 16, 12)), yel);
    body.scale.set(1.2, 0.85, 1);
    const head = new THREE.Mesh(shared('sph|0.18', () => new THREE.SphereGeometry(0.18, 16, 12)), yel);
    head.scale.setScalar(0.65);
    head.position.set(0.17, 0.2, 0);
    const beak = new THREE.Mesh(shared('cone|beak', () => new THREE.ConeGeometry(0.05, 0.12, 8)), glossy('#ff8c1a'));
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(0.31, 0.19, 0);
    duck.add(body, head, beak);
    kit.group.add(duck);
  }
  let agit = 0; // how churned up the water is (0..1)
  let sx = 0;
  let sz = 0; // where the last splash landed, relative to the pool

  // ripple rings, reused
  const ripples: { m: THREE.Mesh; age: number }[] = [];
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(
      shared('ripple', () => new THREE.RingGeometry(0.82, 1, 36)),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
    );
    m.rotation.x = -Math.PI / 2;
    m.userData.noShadow = true;
    m.visible = false;
    kit.group.add(m);
    ripples.push({ m, age: 9 });
  }
  let rnext = 0;
  const ripple = (x: number, z: number, delay = 0) => {
    const r = ripples[rnext++ % ripples.length];
    r.m.position.set(x, WATER_Y + 0.02, z);
    r.age = -delay;
  };

  const dropGeo = new THREE.SphereGeometry(0.5, 8, 6);
  const dropMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15, transparent: true, opacity: 0.85 });
  const poolDrops = makeBurst(kit, { count: 70, geo: dropGeo, mat: dropMat, gravity: 9, floorY: WATER_Y });
  const floorDrops = makeBurst(kit, { count: 200, geo: dropGeo, mat: dropMat, gravity: 9, floorY: 0.05 });

  /** Something landed in the pool at (x, z): ripples, drops and bigger waves. */
  const poolSplash = (x: number, z: number, big = 1) => {
    ripple(x, z);
    ripple(x, z, 0.18);
    ripple(x, z, 0.36);
    agit = Math.min(1, agit + 0.7 * big);
    sx = x - pcx;
    sz = z - pcz;
    for (let i = 0; i < 26 * big; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = rand(0.4, 1.6);
      poolDrops.emit(x, WATER_Y, z, Math.cos(a) * s, rand(2.5, 5.5) * big, Math.sin(a) * s, 1.2, rand(0.08, 0.16), '#aee6ff');
    }
  };

  // ---------- the tower, rope ladder and the giant twisty slide ----------
  const tx = cx - 3.9;
  const tz = -4.4;
  const TS = 1.6;
  const DECK = 2.0;
  const post = glossy('#ff6fa5');
  const deck = glossy('#ffd23f');
  const white = glossy('#fffdf5', 'soft');
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) kit.box(0.16, 3.3, 0.16, tx + a * (TS / 2 - 0.08), 0, tz + b * (TS / 2 - 0.08), post);
  }
  kit.box(TS, 0.12, TS, tx, DECK - 0.12, tz, deck);
  kit.box(TS + 0.1, 0.14, TS + 0.1, tx, 3.2, tz, deck);
  // flag on top
  cyl(kit, 0.02, 0.5, white, tx, 3.34, tz, 6);
  {
    const flag = new THREE.Mesh(shared('flag', () => new THREE.ConeGeometry(0.14, 0.4, 3)), glossy('#3ec6f0'));
    flag.rotation.z = -Math.PI / 2;
    put(kit, flag, tx + 0.2, 3.7, tz);
  }
  // rails around the deck (gaps for the ladder on the south side and the slide on the east)
  const rail = glossy('#3ec6f0');
  kit.box(TS, 0.34, 0.06, tx, DECK, tz - TS / 2 + 0.03, rail);
  kit.box(0.06, 0.34, TS, tx - TS / 2 + 0.03, DECK, tz, rail);
  kit.box(0.7, 0.34, 0.06, tx + 0.45, DECK, tz + TS / 2 - 0.03, rail);
  kit.box(0.06, 0.34, 0.35, tx + TS / 2 - 0.03, DECK, tz - 0.62, rail);
  kit.box(0.06, 0.34, 0.45, tx + TS / 2 - 0.03, DECK, tz + 0.58, rail);
  kit.solid(tx, tz, TS, TS);

  // the rope ladder hangs from the south edge of the deck
  const lx = tx - 0.4;
  const rope = glossy('#f2d29b', 'soft');
  const wood = glossy('#c97f3a');
  const top = new THREE.Vector3(0, DECK - 0.05, tz + TS / 2);
  const bot = new THREE.Vector3(0, 0.06, tz + TS / 2 + 0.7);
  for (const dx of [-0.24, 0.24]) {
    const a = top.clone(); a.x = lx + dx;
    const b = bot.clone(); b.x = lx + dx;
    const len = a.distanceTo(b);
    const m = new THREE.Mesh(shared(`rope|${len.toFixed(3)}`, () => new THREE.CylinderGeometry(0.018, 0.018, len, 6)), rope);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    kit.group.add(m);
  }
  for (let k = 0; k < 7; k++) {
    const t = (k + 0.5) / 7;
    const r = cyl(kit, 0.032, 0.5, wood, lx, 0, top.z + (bot.z - top.z) * t, 8);
    r.rotation.z = Math.PI / 2;
    r.position.y = top.y + (bot.y - top.y) * t;
  }

  // the slide: out of the tower, round and round, then into the pool
  const HC = new THREE.Vector3(cx + 0.0, 0, -3.7);
  const HR = 0.85;
  const sp: THREE.Vector3[] = [
    new THREE.Vector3(tx + 0.9, DECK, tz - 0.1),
    new THREE.Vector3(cx - 1.6, DECK - 0.02, HC.z - HR),
  ];
  const STEPS = 18;
  for (let i = 0; i <= STEPS; i++) {
    const th = 1.5 * Math.PI + (i / STEPS) * 2 * Math.PI;
    sp.push(new THREE.Vector3(HC.x + Math.cos(th) * HR, 1.95 - (i / STEPS) * 1.0, HC.z + Math.sin(th) * HR));
  }
  sp.push(new THREE.Vector3(cx + 0.9, 0.86, HC.z - HR), new THREE.Vector3(cx + 1.8, 0.76, HC.z - HR + 0.2), new THREE.Vector3(cx + 2.4, 0.7, HC.z - HR + 0.35));
  const curve = new THREE.CatmullRomCurve3(sp, false, 'centripetal');
  kit.group.add(new THREE.Mesh(
    loft(curve, [[-0.56, 0.36], [-0.5, 0.36], [-0.46, 0.08], [-0.38, 0], [0.38, 0], [0.46, 0.08], [0.5, 0.36], [0.56, 0.36]], 120),
    sided('#3ec6f0'),
  ));
  // moving water on the slide
  const flowTex = (() => {
    const cv = document.createElement('canvas');
    cv.width = 64; cv.height = 64;
    const g = cv.getContext('2d');
    if (g) {
      g.fillStyle = '#6fd3ff';
      g.fillRect(0, 0, 64, 64);
      g.strokeStyle = 'rgba(255,255,255,0.85)';
      g.lineWidth = 6;
      g.lineCap = 'round';
      for (const y of [12, 36, 56]) {
        g.beginPath();
        g.moveTo(4, y);
        g.quadraticCurveTo(24, y + 10, 44, y - 4);
        g.stroke();
      }
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  })();
  const slideWater = new THREE.Mesh(
    loft(curve, [[-0.42, 0.03], [0.42, 0.03]], 120, 0.6),
    new THREE.MeshPhysicalMaterial({ map: flowTex, transparent: true, opacity: 0.8, roughness: 0.1, clearcoat: 1, side: THREE.DoubleSide }),
  );
  slideWater.userData.noShadow = true;
  kit.group.add(slideWater);
  // a pole in the middle and legs under the last lap
  cyl(kit, 0.1, 2.2, white, HC.x, 0, HC.z, 12);
  {
    let picked = 0;
    for (let i = 0; i <= 60 && picked < 6; i += 1) {
      const p = curve.getPointAt(0.45 + (i / 60) * 0.5);
      if (p.y < 1.2 && i % 8 === 0) {
        cyl(kit, 0.05, p.y - 0.1, white, p.x, 0, p.z, 8);
        picked++;
      }
    }
  }

  // ---------- the GIANT SPLASH BUCKET ----------
  const bxc = cx - 2.9;
  const bzc = -2.85;
  const BY = 2.95;
  const ZONE_Z = -1.7;
  const ZONE_R = 1.0;
  // the frame it hangs from
  cyl(kit, 0.09, 3.7, post, bxc - 0.95, 0, bzc, 10);
  cyl(kit, 0.09, 3.7, post, bxc + 0.95, 0, bzc, 10);
  {
    const bar = kit.box(2.2, 0.16, 0.16, bxc, 3.7, bzc, deck);
    bar.userData.noShadow = true;
    for (const s of [-1, 1]) kit.box(0.06, 0.8, 0.06, bxc + s * 0.76, BY, bzc, white);
  }
  const bucket = new THREE.Group();
  const bodyMat = sided('#ff5a5f');
  bucket.add(new THREE.Mesh(shared('bucket-body', () => new THREE.CylinderGeometry(0.65, 0.5, 0.9, 28, 1, true)), bodyMat));
  const bottom = new THREE.Mesh(shared('bucket-bottom', () => new THREE.CylinderGeometry(0.5, 0.5, 0.05, 28)), bodyMat);
  bottom.position.y = -0.45;
  bucket.add(bottom);
  const rimM = new THREE.Mesh(shared('bucket-rim', () => new THREE.TorusGeometry(0.65, 0.05, 8, 28)), glossy('#fffdf5'));
  rimM.rotation.x = Math.PI / 2;
  rimM.position.y = 0.45;
  bucket.add(rimM);
  const stripe = new THREE.Mesh(shared('bucket-stripe', () => new THREE.TorusGeometry(0.575, 0.045, 8, 28)), glossy('#ffd23f'));
  stripe.rotation.x = Math.PI / 2;
  bucket.add(stripe);
  for (const s of [-1, 1]) {
    const pin = new THREE.Mesh(shared('bucket-pin', () => new THREE.CylinderGeometry(0.05, 0.05, 0.2, 8)), glossy('#9aa5b8'));
    pin.rotation.z = Math.PI / 2;
    pin.position.x = s * 0.7;
    bucket.add(pin);
  }
  const bucketWaterGeo = new THREE.CylinderGeometry(0.6, 0.5, 0.8, 24);
  bucketWaterGeo.translate(0, 0.4, 0);
  const bucketWater = new THREE.Mesh(bucketWaterGeo, new THREE.MeshPhysicalMaterial({ color: '#25b4ff', transparent: true, opacity: 0.85, roughness: 0.08, clearcoat: 1 }));
  bucketWater.position.y = -0.4;
  bucketWater.userData.noShadow = true;
  bucket.add(bucketWater);
  put(kit, bucket, bxc, BY, bzc);

  // the splash zone on the floor: a ring that glows, and a puddle that grows
  const zoneMat = new THREE.MeshBasicMaterial({ color: 0x4fc3ff, transparent: true, opacity: 0.4 });
  const zone = ring(kit, ZONE_R, 0.04, zoneMat, bxc, 0.07, ZONE_Z);
  zone.userData.noShadow = true;
  const puddleMat = new THREE.MeshBasicMaterial({ color: 0x4fc3ff, transparent: true, opacity: 0, depthWrite: false });
  const puddle = new THREE.Mesh(shared('puddle', () => new THREE.CircleGeometry(ZONE_R + 0.15, 32)), puddleMat);
  puddle.rotation.x = -Math.PI / 2;
  puddle.userData.noShadow = true;
  put(kit, puddle, bxc, 0.065, ZONE_Z);
  // a little sign so it reads without words: "stand here, get wet"
  {
    const s = kit.label('SPLASH ZONE', 1.6);
    s.rotation.y = Math.PI / 2;
    put(kit, s, cx - half + 0.3, 2.4, ZONE_Z);
  }

  // ---------- lounge chairs, umbrella, beach ball ----------
  const chair = (x: number, z: number, col: string) => {
    const g = new THREE.Group();
    const c = glossy(col, 'soft');
    const frame = glossy('#fffdf5');
    const seat = new THREE.Mesh(shared('chair-seat', () => new THREE.BoxGeometry(0.7, 0.1, 1.0)), c);
    seat.position.set(0, 0.34, 0.15);
    const back = new THREE.Mesh(shared('chair-back', () => new THREE.BoxGeometry(0.7, 0.1, 0.8)), c);
    back.position.set(0, 0.62, -0.62);
    back.rotation.x = 0.9;
    g.add(seat, back);
    for (const a of [-0.3, 0.3]) {
      for (const b of [-0.28, 0.62]) {
        const leg = new THREE.Mesh(shared('chair-leg', () => new THREE.CylinderGeometry(0.03, 0.03, 0.3, 6)), frame);
        leg.position.set(a, 0.15, b);
        g.add(leg);
      }
    }
    put(kit, g, x, 0.05, z);
    kit.solid(x, z, 0.8, 1.4);
  };
  chair(cx + 1.0, 3.7, '#ff8fb1');
  chair(cx + 2.4, 3.7, '#ffd23f');
  chair(cx + 3.8, 3.7, '#7bdcb5');
  {
    const ux = cx + 3.1;
    const uz = 3.2;
    cyl(kit, 0.03, 2.3, white, ux, 0.05, uz, 8);
    const can = new THREE.Mesh(shared('umb', () => new THREE.ConeGeometry(1.3, 0.5, 12, 1, true)), sided('#ff6b6b'));
    put(kit, can, ux, 2.55, uz);
    sphere(kit, 0.07, glossy('#ffd23f'), ux, 2.83, uz);
    cyl(kit, 0.2, 0.4, glossy('#ffffff', 'soft'), ux, 0.05, uz + 1.0, 16);
    cyl(kit, 0.05, 0.14, glossy('#ff9f1c'), ux, 0.45, uz + 1.0, 10, 0.07);
  }
  {
    const bx = cx - 1.5;
    const bz = 3.6;
    sphere(kit, 0.3, glossy('#ffffff'), bx, 0.36, bz);
    for (const [i, col] of ['#ff5a5f', '#3ec6f0', '#ffd23f'].entries()) {
      const r = ring(kit, 0.3 * Math.cos(0.5), 0.03, glossy(col), bx, 0.36, bz);
      r.rotation.set(i * 1.05, i * 0.7, 0);
    }
    kit.solid(bx, bz, 0.7, 0.7);
  }

  // ---------- doing things ----------
  let pl: THREE.Vector3 | undefined;
  let onDeck = false;
  let busy = false;
  const inTower = (p: THREE.Vector3) => Math.abs(p.x - tx) < TS / 2 + 0.15 && Math.abs(p.z - tz) < TS / 2 + 0.15;

  kit.use({
    x: lx, z: tz + TS / 2 + 1.35, label: 'climb the rope ladder', keep: true, reach: 1.3,
    run: () => {
      if (!pl || busy) return;
      if (onDeck) { kit.toast('You are already at the top! Walk to the slide.'); return; }
      busy = true;
      kit.ride(
        [pl.clone(), new THREE.Vector3(lx, 2.0, top.z + 0.55), new THREE.Vector3(lx, 3.0, top.z + 0.15), new THREE.Vector3(lx, 1.6 + DECK, tz - 0.1)],
        2.0,
        () => {
          busy = false;
          onDeck = true;
          kit.lift(DECK);
          kit.toast('Up the rope ladder! Walk to the slide and press the button.');
        },
      );
    },
  });

  kit.use({
    x: tx + 0.6, z: tz, label: 'go down the giant water slide', keep: true, reach: 1.4,
    run: () => {
      if (!pl || busy) return;
      if (!onDeck) { kit.toast('Climb the rope ladder to the top first!'); return; }
      busy = true;
      const path: THREE.Vector3[] = [pl.clone()];
      const n = 60;
      for (let i = 0; i <= n; i++) {
        const p = curve.getPointAt(i / n);
        path.push(new THREE.Vector3(p.x, p.y + 0.8, p.z));
      }
      path.push(new THREE.Vector3(pcx - 0.6, 1.6, pcz - 0.9));
      kit.ride(path, 5.5, () => {
        busy = false;
        onDeck = false;
        kit.lift(0);
        poolSplash(pcx - 0.6, pcz - 0.9, 1.4);
        kit.toast('WHEEEE! SPLOOSH! Into the pool!');
      });
    },
  });

  // jump in from the side: a big cannonball splash
  kit.use({
    x: pcx - 0.5, z: -1.0, label: 'cannonball into the pool', keep: true, reach: 0.9,
    run: () => {
      if (!pl || busy) return;
      busy = true;
      const x = pcx - 0.5;
      kit.ride(
        [pl.clone(), new THREE.Vector3(x, 2.5, pcz + 1.9), new THREE.Vector3(x, 2.7, pcz + 1.0), new THREE.Vector3(x, 1.6, pcz + 0.2)],
        1.2,
        () => {
          busy = false;
          poolSplash(x, pcz + 0.2, 1.2);
          kit.toast('CANNONBALL! SPLASH!');
        },
      );
    },
  });

  // ---------- every frame ----------
  const ease = (t: number) => t * t * (3 - 2 * t);
  let cycle = -1;
  let warned = false;
  let soaked = false;
  let acc = 0;
  const F = BUCKET_EVERY / 10;
  const T_WOBBLE = 6.3 * F;
  const T_TIP = 7.3 * F;
  const T_POUR = 8.0 * F;
  const T_BACK = 9.5 * F;
  const TIP = 2.0;

  kit.frame((dt, now, player) => {
    pl = player;
    const t = now / 1000;
    if (onDeck && !busy && !inTower(player)) {
      onDeck = false;
      kit.lift(0);
    }

    // moving water on the slide
    flowTex.offset.x -= dt * 1.4;

    // pool waves
    agit = Math.max(0, agit - dt * 0.45);
    for (let i = 0; i < wpos.count; i++) {
      const x = wpos.getX(i);
      const z = wpos.getZ(i);
      const r = Math.hypot(x - sx, z - sz);
      const y = 0.012 * (Math.sin(x * 2.4 + t * 1.8) + Math.cos(z * 2.9 + t * 1.5)) + agit * 0.06 * Math.sin(r * 7 - t * 9) * Math.exp(-r * 0.5);
      wpos.setY(i, y);
    }
    wpos.needsUpdate = true;
    wg.computeVertexNormals();
    floatie.position.set(pcx - 0.8, WATER_Y + 0.05 + Math.sin(t * 1.7) * 0.025, pcz + 0.8 + Math.sin(t * 0.5) * 0.15);
    floatie.rotation.z = Math.sin(t * 1.3) * 0.05;
    duck.position.set(pcx + 0.9 + Math.cos(t * 0.4) * 0.5, WATER_Y + 0.1 + Math.sin(t * 2.1) * 0.02, pcz - 0.2 + Math.sin(t * 0.4) * 0.5);
    duck.rotation.y = -t * 0.4 + Math.PI;

    for (const r of ripples) {
      r.age += dt;
      if (r.age < 0) { r.m.visible = false; continue; }
      const k = r.age / 1.4;
      r.m.visible = k < 1;
      if (!r.m.visible) continue;
      r.m.scale.setScalar(0.2 + k * 1.7);
      (r.m.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - k);
    }

    // the bucket
    const c = Math.floor(t / BUCKET_EVERY);
    if (c !== cycle) { cycle = c; warned = false; soaked = false; }
    const u = t % BUCKET_EVERY;
    let angle = 0;
    let level = 0;
    if (u < T_WOBBLE) {
      level = u / T_WOBBLE;
    } else if (u < T_TIP) {
      level = 1;
      const k = (u - T_WOBBLE) / (T_TIP - T_WOBBLE);
      angle = Math.sin(u * 28) * 0.04 * (0.5 + k);
    } else if (u < T_POUR) {
      level = 1;
      angle = ease((u - T_TIP) / (T_POUR - T_TIP)) * TIP;
    } else if (u < T_BACK) {
      angle = TIP;
      level = 1 - (u - T_POUR) / (T_BACK - T_POUR);
    } else {
      angle = TIP * (1 - ease((u - T_BACK) / (BUCKET_EVERY - T_BACK)));
    }
    bucket.rotation.x = angle;
    bucketWater.scale.y = Math.max(0.001, level);
    bucketWater.visible = level > 0.01;

    const dz = player.z - ZONE_Z;
    const dx = player.x - bxc;
    const under = Math.hypot(dx, dz) < ZONE_R + 0.1;
    const wobbling = u >= T_WOBBLE && u < T_TIP;
    const pouring = angle > 0.9 && level > 0.02;

    zoneMat.opacity = wobbling ? 0.5 + 0.5 * Math.sin(u * 18) : pouring ? 0.9 : 0.4;
    puddleMat.opacity += ((pouring ? 0.5 : 0) - puddleMat.opacity) * Math.min(1, dt * (pouring ? 5 : 1.2));

    if (wobbling && under && !warned) {
      warned = true;
      kit.toast('Uh oh... the giant bucket is about to tip!');
    }
    if (pouring) {
      // water from the lip of the bucket
      acc += dt * 150;
      const lipY = 0.45 * Math.cos(angle) - 0.65 * Math.sin(angle);
      const lipZ = 0.45 * Math.sin(angle) + 0.65 * Math.cos(angle);
      while (acc >= 1) {
        acc -= 1;
        floorDrops.emit(
          bxc + rand(-0.4, 0.4), BY + lipY, bzc + lipZ,
          rand(-0.15, 0.15), rand(-0.6, 0.2), rand(0.9, 1.5) * (0.4 + 0.6 * level),
          1.4, rand(0.1, 0.2), '#7fd8ff',
        );
      }
      if (under && !soaked) {
        soaked = true;
        kit.toast('SPLASH! You got soaked by the giant bucket!');
      }
    } else {
      acc = 0;
    }
  });
};
