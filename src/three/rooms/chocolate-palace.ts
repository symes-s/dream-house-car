import * as THREE from 'three';
import type { Furnisher } from './kit';
import { glossy } from '../style';
import { chocolateFlow, makeSparkles } from './_sweet-fx';

function waffleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f0c36e';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#c98c38';
  g.fillRect(7, 7, 50, 50);
  g.fillStyle = '#a9702a';
  g.fillRect(11, 11, 42, 42);
  g.fillStyle = 'rgba(255,230,160,0.55)';
  g.fillRect(7, 7, 50, 3);
  g.fillRect(7, 7, 3, 50);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export const chocolatePalace: Furnisher = (kit) => {
  const { cx, w, group } = kit;
  const L = cx - w / 2;
  const E = cx + w / 2;
  const H = w / 2 - 0.1; // inner face of the north/south walls
  const add = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => {
    o.position.set(x, y, z);
    group.add(o);
    return o;
  };
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => add(new THREE.Mesh(g, m), x, y, z);
  const choc = glossy('#4a2314');
  const gold = glossy('#ffc83a');
  const cream = glossy('#fff6ee', 'soft');

  // ---------- waffle floor ----------
  const waffle = waffleTexture();
  const mkWaffle = (rx: number, ry: number) => {
    const t = waffle.clone();
    t.needsUpdate = true;
    t.repeat.set(rx, ry);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
  };
  const floorGeo = new THREE.PlaneGeometry(w - 0.4, w - 0.4);
  floorGeo.rotateX(-Math.PI / 2);
  mesh(floorGeo, mkWaffle((w - 0.4) / 0.8, (w - 0.4) / 0.8), cx, 0.05, 0).receiveShadow = true;

  // ---------- chocolate walls with gold trim ----------
  const pz = H - 0.03; // panel centre: just inside the wall
  const px0 = L + 0.13;
  const px1 = E - 0.13;
  kit.box(w - 0.4, 3.9, 0.05, cx, 0, -pz, choc);
  kit.box(w - 0.4, 3.9, 0.05, cx, 0, pz, choc);
  const sideLen = H - 1.4;
  for (const s of [-1, 1]) {
    kit.box(0.05, 3.9, sideLen, px0, 0, s * (1.4 + sideLen / 2), choc); // the entrance wall, leaving the doorway
    kit.box(0.05, 3.9, sideLen + 0.22, px1, 0, s * (1.18 + (sideLen + 0.22) / 2), choc); // the far wall, the same
  }
  const over = kit.doorwayAhead ? 2.74 : 0; // above the doorway, or right down to the floor when there is none
  kit.box(0.05, 3.9 - over, 2.4, px1, over, 0, choc);
  const trim = (len: number, x: number, z: number, y: number, h: number, alongX: boolean) =>
    kit.box(alongX ? len : 0.1, h, alongX ? 0.1 : len, x, y, z, gold);
  for (const [y, h] of [[0.0, 0.25], [3.68, 0.22]] as const) {
    trim(w - 0.4, cx, -pz + 0.03, y, h, true);
    trim(w - 0.4, cx, pz - 0.03, y, h, true);
    for (const s of [-1, 1]) {
      trim(sideLen, px0 - 0.03 + 0.06, s * (1.4 + sideLen / 2), y, h, false);
      trim(sideLen + 0.2, px1 - 0.03, s * (1.2 + (sideLen + 0.2) / 2), y, h, false);
    }
  }

  if (kit.doorwayAhead) trim(2.5, px1 - 0.03, 0, 3.68, 0.22, false); // over the doorway
  trim(2.9, px0 + 0.03, 0, 3.68, 0.22, false);

  // ---------- marshmallow columns (instanced, with gold feet and caps) ----------
  const segGeo = new THREE.CapsuleGeometry(0.32, 0.14, 3, 12);
  const colX = [L + 1.6, L + 5.5, L + 9.5, L + 13.4];
  const segs = new THREE.InstancedMesh(segGeo, glossy('#ffffff', 'soft'), colX.length * 2 * 5);
  const m4 = new THREE.Matrix4();
  const rot = new THREE.Quaternion();
  const col = new THREE.Color();
  const tints = ['#fff6ee', '#ffc9de', '#fff0c0', '#d6f2ff'];
  let n = 0;
  for (const sz of [-1, 1]) {
    for (const x of colX) {
      kit.box(0.95, 0.25, 0.95, x, 0, sz * (H - 0.55), gold);
      kit.box(0.95, 0.25, 0.95, x, 3.45, sz * (H - 0.55), gold);
      for (let i = 0; i < 5; i++) {
        rot.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 0.7 + x);
        m4.compose(new THREE.Vector3(x, 0.64 + i * 0.6, sz * (H - 0.55)), rot, new THREE.Vector3(1 + (i % 2) * 0.05, 1, 1 + (i % 2) * 0.05));
        segs.setMatrixAt(n, m4);
        segs.setColorAt(n, col.set(tints[(i + (n % 2)) % tints.length]));
        n++;
      }
    }
  }
  group.add(segs);

  // ---------- the chocolate fountain ----------
  const fx = cx;
  const fz = -3.5;
  const flowA = chocolateFlow(6, 1);
  const flowB = chocolateFlow(4, 1);
  const flowTop = chocolateFlow(1, 1);
  const flowPool = chocolateFlow(3, 3);
  mesh(new THREE.CylinderGeometry(1.45, 1.5, 0.45, 28), gold, fx, 0.225, fz);
  const pool = new THREE.CircleGeometry(1.3, 28);
  pool.rotateX(-Math.PI / 2);
  mesh(pool, flowPool.material, fx, 0.47, fz);
  mesh(new THREE.CylinderGeometry(0.24, 0.3, 1.5, 12), gold, fx, 1.2, fz);
  mesh(new THREE.CylinderGeometry(0.85, 0.7, 0.22, 24), gold, fx, 1.1, fz);
  mesh(new THREE.CylinderGeometry(0.52, 0.42, 0.22, 20), gold, fx, 1.85, fz);
  mesh(new THREE.SphereGeometry(0.17, 12, 10), gold, fx, 2.1, fz);
  const mkCurtain = (rt: number, rb: number, h: number, y: number, flow: ReturnType<typeof chocolateFlow>) => {
    const m = mesh(new THREE.CylinderGeometry(rt, rb, h, 24, 1, true), flow.material, fx, y, fz);
    (m.material as THREE.Material).side = THREE.DoubleSide;
    m.userData.noShadow = true;
  };
  mkCurtain(0.5, 0.58, 0.55, 1.55, flowB);
  mkCurtain(0.84, 0.95, 0.62, 0.78, flowA);
  mkCurtain(0.1, 0.1, 0.2, 2.0, flowTop);
  // a fire bowl beside it, for toasting
  const bowlX = fx + 2.3;
  mesh(new THREE.CylinderGeometry(0.4, 0.28, 0.3, 14), gold, bowlX, 0.55, fz);
  mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.4, 8), gold, bowlX, 0.2, fz);
  const flameMat = new THREE.MeshBasicMaterial({ color: '#ffb02e' });
  const flame = mesh(new THREE.ConeGeometry(0.22, 0.6, 10), flameMat, bowlX, 0.98, fz);
  const flame2 = mesh(new THREE.ConeGeometry(0.12, 0.4, 10), new THREE.MeshBasicMaterial({ color: '#fff0a0' }), bowlX, 0.9, fz);
  flame.userData.noShadow = flame2.userData.noShadow = true;
  kit.solid(fx, fz, 2.9, 2.9);
  kit.solid(bowlX, fz, 0.8, 0.8);

  // toast a marshmallow: a marshmallow on a stick appears and turns golden brown
  const stick = new THREE.Group();
  stick.add(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.4, 6), glossy('#a0662d')));
  const mallowMat = new THREE.MeshPhysicalMaterial({ color: '#fff6ee', roughness: 0.65, clearcoat: 0.1 });
  const mallow = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.08, 3, 10), mallowMat);
  mallow.position.y = 0.7;
  stick.add(mallow);
  stick.rotation.z = Math.PI / 2 - 0.5;
  stick.position.set(bowlX - 0.6, 1.1, fz + 1.3);
  stick.rotation.y = 0.45;
  stick.visible = false;
  group.add(stick);
  let toastT = -1;
  const white = new THREE.Color('#fff6ee');
  const brown = new THREE.Color('#c0732b');
  kit.use({
    x: bowlX, z: fz + 1.5, reach: 2.6, keep: true, label: 'toast a marshmallow',
    run: () => { toastT = 0; stick.visible = true; mallowMat.color.copy(white); },
  });
  const toasts = ['Golden and gooey!', 'Yummy! Crispy outside, squishy inside.', 'Perfectly toasty!', 'So melty! Marshmallow magic.'];

  // ---------- giant bouncy marshmallows ----------
  const bounceGeo = new THREE.CapsuleGeometry(0.7, 0.2, 4, 16);
  for (const [bx, bz, c] of [[L + 4.2, 3.9, '#ffc9de'], [cx, 5.1, '#fff6ee'], [L + 10.6, 3.5, '#fff0c0']] as const) {
    const m = mesh(bounceGeo, glossy(c, 'soft'), bx, 0.5, bz);
    m.scale.set(1, 0.55, 1);
    mesh(new THREE.TorusGeometry(0.55, 0.05, 6, 20), gold, bx, 0.02 + 0.05, bz).rotation.x = Math.PI / 2;
    kit.trampoline(bx, bz, 1.6, 1.6, 1.1);
  }

  // ---------- the waffle throne ----------
  const tx = E - 1.7;
  const tz = 3.6;
  const wTop = mkWaffle(2, 2);
  const waffleBox = (bw: number, bh: number, bd: number, x: number, y: number, z: number) => kit.box(bw, bh, bd, x, y, z, wTop);
  waffleBox(1.2, 0.5, 1.2, tx, 0.05, tz);
  waffleBox(0.28, 2.4, 1.4, tx + 0.6, 0.05, tz);
  kit.box(0.9, 0.22, 0.2, tx - 0.05, 0.55, tz - 0.7, gold);
  kit.box(0.9, 0.22, 0.2, tx - 0.05, 0.55, tz + 0.7, gold);
  kit.box(0.3, 0.12, 1.5, tx + 0.6, 2.45, tz, gold);
  for (const dz of [-0.6, 0, 0.6]) {
    mesh(new THREE.SphereGeometry(0.11, 10, 8), glossy('#ff3355'), tx + 0.6, 2.67, tz + dz);
  }
  kit.solid(tx, tz, 1.4, 1.4);
  let seated = false;
  kit.use({
    x: tx - 1.1, z: tz, reach: 2.2, keep: true, label: 'sit on the waffle throne',
    run: () => { seated = true; kit.lift(0.5); kit.toast('You rule the Chocolate Palace!'); },
  });

  // ---------- dessert tables ----------
  const instanced = (geo: THREE.BufferGeometry, specs: { x: number; y: number; z: number; c: string; s?: number; rx?: number }[]) => {
    const im = new THREE.InstancedMesh(geo, glossy('#ffffff'), specs.length);
    specs.forEach((sp, i) => {
      rot.setFromAxisAngle(new THREE.Vector3(1, 0, 0), sp.rx ?? 0);
      m4.compose(new THREE.Vector3(sp.x, sp.y, sp.z), rot, new THREE.Vector3().setScalar(sp.s ?? 1));
      im.setMatrixAt(i, m4);
      im.setColorAt(i, col.set(sp.c));
    });
    group.add(im);
    return im;
  };
  const cupBase: Parameters<typeof instanced>[1] = [];
  const cupFrost: typeof cupBase = [];
  const cherries: typeof cupBase = [];
  const donutBase: typeof cupBase = [];
  const donutIcing: typeof cupBase = [];
  const popHeads: typeof cupBase = [];
  const popSticks: typeof cupBase = [];
  const candies = ['#ff6fb5', '#7fe0c0', '#ffe36e', '#8fb0ff', '#ffa24a', '#b07cff'];
  const tables: [number, number][] = [[L + 3.5, -H + 0.9], [L + 11.5, -H + 0.9], [L + 3.5, H - 0.9], [L + 11.5, H - 0.9]];
  const eats = ['Yum! A rainbow sprinkle cupcake!', 'Nom nom! A jam-filled donut!', 'Mmm, a giant lollipop lick!', 'Delicious! A slice of strawberry cake!', 'Crunch! A waffle with syrup!'];
  tables.forEach(([x, z], ti) => {
    const sz = z < 0 ? 1 : -1; // direction towards the room's middle
    kit.box(2.8, 0.8, 1.1, x, 0, z, kit.tex('#ff9ad5', 'shiny'));
    kit.box(3.0, 0.1, 1.3, x, 0.8, z, whiteMat(kit));
    kit.solid(x, z, 3.0, 1.3);
    const top = 0.9;
    // cupcakes
    for (let i = 0; i < 3; i++) {
      const px = x - 1.1 + i * 0.4;
      cupBase.push({ x: px, y: top + 0.07, z: z + sz * 0.3, c: candies[(i + ti) % 6] });
      cupFrost.push({ x: px, y: top + 0.2, z: z + sz * 0.3, c: '#fff6ee' });
      cherries.push({ x: px, y: top + 0.36, z: z + sz * 0.3, c: '#ff3355' });
    }
    // donuts
    for (let i = 0; i < 3; i++) {
      const px = x + 0.5 + i * 0.4;
      donutBase.push({ x: px, y: top + 0.07, z: z + sz * 0.3, c: '#e0a560', rx: Math.PI / 2 });
      donutIcing.push({ x: px, y: top + 0.1, z: z + sz * 0.3, c: candies[(i * 2 + ti) % 6], rx: Math.PI / 2, s: 0.92 });
    }
    // lollipops standing in a row
    for (let i = 0; i < 4; i++) {
      const px = x - 1.2 + i * 0.28;
      popSticks.push({ x: px, y: top + 0.2, z: z - sz * 0.35, c: '#fffdf5' });
      popHeads.push({ x: px, y: top + 0.5, z: z - sz * 0.35, c: candies[(i + ti * 2) % 6] });
    }
    // a layer cake (three tiers and a cherry) and a waffle stack
    const cakeX = x + 0.1;
    ['#ffc9de', '#fffdf5', '#9b5a2c'].forEach((c, i) => {
      mesh(new THREE.CylinderGeometry(0.38 - i * 0.04, 0.38 - i * 0.04, 0.16, 18), glossy(c, 'soft'), cakeX, top + 0.08 + i * 0.17, z - sz * 0.28);
    });
    mesh(new THREE.SphereGeometry(0.06, 8, 6), glossy('#ff3355'), cakeX, top + 0.58, z - sz * 0.28);
    for (let i = 0; i < 4; i++) {
      mesh(new THREE.BoxGeometry(0.44, 0.07, 0.44), i % 2 ? glossy('#e3b062', 'soft') : glossy('#c98c38', 'soft'), x + 1.0, top + 0.04 + i * 0.075, z - sz * 0.28);
    }
    mesh(new THREE.SphereGeometry(0.1, 8, 6), glossy('#f4d27a'), x + 1.0, top + 0.34, z - sz * 0.28);
    kit.use({
      x, z: z + sz * 1.7, reach: 2.2, keep: true, label: 'eat a dessert',
      run: () => kit.toast(eats[Math.floor(Math.random() * eats.length)]),
    });
  });
  instanced(new THREE.CylinderGeometry(0.13, 0.09, 0.14, 12), cupBase);
  instanced(new THREE.SphereGeometry(0.14, 12, 8), cupFrost);
  instanced(new THREE.SphereGeometry(0.045, 8, 6), cherries);
  instanced(new THREE.TorusGeometry(0.15, 0.07, 8, 16), donutBase);
  instanced(new THREE.TorusGeometry(0.15, 0.055, 8, 16), donutIcing);
  instanced(new THREE.SphereGeometry(0.14, 12, 8).scale(1, 1, 0.3), popHeads);
  instanced(new THREE.CylinderGeometry(0.015, 0.015, 0.4, 6), popSticks);

  // giant lollipops in the corners
  for (const [lx, lz, c] of [[E - 0.7, -H + 0.6, '#ff6fb5'], [L + 0.7, H - 0.6, '#7fe0c0']] as const) {
    mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 8), whiteMat(kit), lx, 0.9, lz);
    const head = mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 24), glossy(c), lx, 2.05, lz);
    head.rotation.x = Math.PI / 2;
    const swirl = mesh(new THREE.TorusGeometry(0.3, 0.05, 6, 20), glossy('#fffdf5'), lx, 2.05, lz + 0.07);
    swirl.userData.noShadow = true;
  }

  // ---------- sparkle ----------
  const sparks = makeSparkles(90, { x0: L + 0.6, x1: E - 0.6, y0: 0.3, y1: 3.6, z0: -H + 0.4, z1: H - 0.4 }, '#ffe6a0', 0.16, 0.25);
  group.add(sparks.points);

  // ---------- per-frame ----------
  kit.frame((dt, now, p) => {
    flowA.tex.offset.y += dt * 0.8;
    flowB.tex.offset.y += dt * 0.9;
    flowTop.tex.offset.y += dt * 1.4;
    flowPool.tex.offset.x += dt * 0.05;
    flame.scale.set(1 + Math.sin(now / 90) * 0.12, 1 + Math.sin(now / 70) * 0.15, 1);
    flame2.scale.y = 1 + Math.sin(now / 55) * 0.2;
    sparks.update(dt, now, 1);

    if (seated && Math.hypot(p.x - tx, p.z - tz) > 2.8) { seated = false; kit.lift(0); }

    if (toastT >= 0) {
      toastT += dt;
      mallowMat.color.copy(white).lerp(brown, Math.min(1, toastT / 2.2));
      stick.position.y = 1.1 + Math.sin(toastT * 4) * 0.02;
      if (toastT > 2.2 && toastT - dt <= 2.2) kit.toast(toasts[Math.floor(Math.random() * toasts.length)]);
      if (toastT > 4) { toastT = -1; stick.visible = false; }
    }
  });
};

const whiteMat = (kit: Parameters<Furnisher>[0]) => kit.tex('#fffdf5', 'solid');
