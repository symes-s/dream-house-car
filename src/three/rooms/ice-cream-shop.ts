import * as THREE from 'three';
import type { Furnisher } from './kit';
import { cssColor, glossy } from '../style';
import { chocolateFlow, glowTexture, makeSparkles } from './_sweet-fx';

/** Invented flavours: [name, colour]. */
const FLAVOURS: [string, string][] = [
  ['Rainbow Unicorn Giggles', '#ff9ad5'],
  ['Bubblegum Zoom', '#ff6fb5'],
  ['Mint Choc Meteor', '#7fe0c0'],
  ['Blueberry Cloud', '#8fb0ff'],
  ['Banana Sunshine', '#ffe36e'],
  ['Cookie Dough Dragon', '#d9a066'],
  ['Grape Galaxy', '#b07cff'],
  ['Orange Zoomies', '#ffa24a'],
  ['Pickle Party Pop', '#9ad65a'],
  ['Strawberry Swirl Surprise', '#ff7a8a'],
];

function menuTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#2f1a3a';
  g.fillRect(0, 0, 512, 512);
  g.fillStyle = '#ffe9a8';
  g.font = 'bold 54px sans-serif';
  g.textAlign = 'center';
  g.fillText('FLAVOURS', 256, 70);
  g.textAlign = 'left';
  g.font = 'bold 31px sans-serif';
  FLAVOURS.slice(0, 8).forEach(([name, col], i) => {
    const y = 125 + i * 48;
    g.fillStyle = col;
    g.beginPath();
    g.arc(46, y - 10, 15, 0, 7);
    g.fill();
    g.fillStyle = '#fffdf5';
    g.fillText(name, 76, y);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const iceCreamShop: Furnisher = (kit) => {
  const { cx, w, group } = kit;
  const L = cx - w / 2; // the wall you come in through
  const E = cx + w / 2; // the far wall (the secret door is in it)
  const doorX = kit.door?.x ?? E;
  const add = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => {
    o.position.set(x, y, z);
    group.add(o);
    return o;
  };
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => add(new THREE.Mesh(g, m), x, y, z);

  const gold = glossy('#ffc83a');
  const white = kit.tex('#fffdf5', 'solid');
  const cone = glossy('#e8b86a', 'soft');

  // ---------- the chocolate river (flows from a pipe in the north wall to a drain in the south) ----------
  const riverX = doorX - 2.6;
  const riverW = 2.2;
  const zEnd = w / 2 - 0.1;
  const river = chocolateFlow(1, 5);
  const riverGeo = new THREE.PlaneGeometry(riverW, zEnd * 2);
  riverGeo.rotateX(-Math.PI / 2);
  mesh(riverGeo, river.material, riverX, 0.07, 0);
  // banks
  for (const s of [-1, 1]) {
    kit.box(0.28, 0.16, zEnd * 2, riverX + s * (riverW / 2 + 0.14), 0, 0, kit.tex('#c98a52', 'solid'));
  }
  // you can't wade through it: only the bridge crosses
  const gap = 0.95;
  for (const s of [-1, 1]) {
    kit.solid(riverX, s * (gap + zEnd) / 2, riverW, zEnd - gap, false);
  }
  // the bridge: a wide plank deck with candy-cane posts
  kit.box(riverW + 1.3, 0.14, 1.7, riverX, 0.12, 0, kit.tex('#f2c98a', 'cross-hatch'));
  for (const s of [-1, 1]) {
    for (const px of [-1, -0.33, 0.33, 1].map((f) => riverX + f * (riverW / 2 + 0.3))) {
      kit.box(0.12, 0.7, 0.12, px, 0.26, s * 0.78, kit.tex(px > riverX ? '#ff5a7a' : '#fffdf5', 'shiny'));
    }
    kit.box(riverW + 1.2, 0.1, 0.1, riverX, 0.9, s * 0.78, kit.tex('#ff5a7a', 'shiny'));
  }
  // the pipe it pours out of, and a falling stream
  kit.box(0.9, 0.8, 0.8, riverX, 2.5, -zEnd + 0.2, gold);
  const fallGeo = new THREE.CylinderGeometry(0.24, 0.3, 2.45, 14, 1, true);
  const fall = chocolateFlow(2, 2);
  mesh(fallGeo, fall.material, riverX, 1.25, -zEnd + 0.9);
  // a drain grille at the south end
  kit.box(riverW * 0.8, 0.05, 0.3, riverX, 0.07, zEnd - 0.2, kit.tex('#2b2b34', 'solid'));
  kit.use({
    x: riverX - 1.9, z: -2.6, reach: 2.4, keep: true, label: 'taste the chocolate river',
    run: () => kit.toast('Mmm! Warm, sweet and super chocolatey.'),
  });

  // ---------- the secret door: glows and sparkles when you get close ----------
  let glowMat: THREE.MeshStandardMaterial | undefined;
  let halo: THREE.MeshBasicMaterial | undefined;
  let sparks: ReturnType<typeof makeSparkles> | undefined;
  if (kit.door) {
    const dx = doorX - 0.22;
    glowMat = new THREE.MeshStandardMaterial({ color: '#ffd45a', emissive: new THREE.Color('#ffb81f'), emissiveIntensity: 0.3, roughness: 0.3 });
    kit.box(0.12, 3.05, 0.17, dx, 0, -1.32, glowMat);
    kit.box(0.12, 3.05, 0.17, dx, 0, 1.32, glowMat);
    kit.box(0.12, 0.17, 2.8, dx, 2.95, 0, glowMat);
    halo = new THREE.MeshBasicMaterial({
      map: glowTexture(), transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const haloMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), halo);
    haloMesh.rotation.y = -Math.PI / 2;
    haloMesh.userData.noShadow = true;
    add(haloMesh, doorX - 0.2, 1.6, 0);
    sparks = makeSparkles(50, { x0: doorX - 1.1, x1: doorX - 0.2, y0: 0.1, y1: 3.4, z0: -1.7, z1: 1.7 }, '#ffe9a0', 0.2, 0.5);
    group.add(sparks.points);
  }

  // ---------- the shop ----------
  // counter, along the north wall
  const counterX = L + 3.9;
  const counterZ = -3.6;
  kit.box(4.6, 1.0, 1.2, counterX, 0, counterZ, kit.tex('#ff9ad5', 'shiny'));
  kit.box(4.9, 0.1, 1.5, counterX, 1.0, counterZ, white);
  kit.solid(counterX, counterZ, 4.9, 1.5);
  // tubs of ice cream under a glass sneeze-guard
  const tubGeo = new THREE.CylinderGeometry(0.26, 0.22, 0.22, 16);
  const scoopGeo = new THREE.SphereGeometry(0.25, 16, 10, 0, Math.PI * 2, 0, Math.PI / 1.6);
  FLAVOURS.slice(0, 7).forEach(([, col], i) => {
    const tx = counterX - 1.9 + i * 0.63;
    mesh(tubGeo, glossy('#e9f1ff'), tx, 1.21, counterZ);
    mesh(scoopGeo, glossy(col, 'soft'), tx, 1.3, counterZ);
  });
  const glassMat = glossy('#cfeeff', 'glass');
  const pane = kit.box(4.7, 0.62, 0.05, counterX, 1.1, counterZ + 0.62, glassMat);
  pane.rotation.x = -0.28;
  pane.castShadow = false;
  kit.box(4.7, 0.05, 0.9, counterX, 1.74, counterZ + 0.1, glassMat).castShadow = false;
  // cones in a jar, a bell and a cherry jar
  for (let i = 0; i < 4; i++) {
    const c = mesh(new THREE.ConeGeometry(0.1, 0.34, 10), cone, counterX - 2.3 + i * 0.07, 1.27, counterZ - 0.45 + (i % 2) * 0.1);
    c.rotation.z = (i - 1.5) * 0.12;
  }
  mesh(new THREE.SphereGeometry(0.1, 12, 8), glossy('#ff3355'), counterX + 2.2, 1.17, counterZ - 0.3);
  // menu board on the wall behind
  const menuX = L + 2.9;
  kit.box(2.9, 1.9, 0.08, menuX, 1.75, -w / 2 + 0.2, kit.tex('#ffc83a', 'solid'));
  const menu = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.7), new THREE.MeshBasicMaterial({ map: menuTexture() }));
  menu.userData.noShadow = true;
  add(menu, menuX, 2.7, -w / 2 + 0.25);
  // stools
  for (const sx of [counterX - 1.5, counterX - 0.5, counterX + 0.5]) {
    mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.55, 8), kit.tex('#cfd3dc', 'shiny'), sx, 0.3, counterZ + 1.3);
    mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.14, 16), kit.tex(kit.hue('stool' + sx, 0.7), 'shiny'), sx, 0.62, counterZ + 1.3);
  }
  // little cafe tables with stools, south side
  for (const [tx, tz, col] of [[L + 3, 3.3, '#7fe0c0'], [L + 6, 4.1, '#ffe36e']] as const) {
    mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.8, 8), white, tx, 0.4, tz);
    mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 20), kit.tex(col, 'shiny'), tx, 0.82, tz);
    mesh(new THREE.ConeGeometry(0.9, 0.35, 12), kit.tex('#ff6fb5', 'shiny'), tx, 2.2, tz);
    mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 6), white, tx, 1.5, tz);
    kit.solid(tx, tz, 1.2, 1.2);
    for (const a of [0.8, 3.1, 5.2]) {
      mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 12), kit.tex('#ff9ad5', 'shiny'), tx + Math.cos(a) * 1.0, 0.5, tz + Math.sin(a) * 1.0);
    }
  }
  // bunting across the ceiling
  const flagGeo = new THREE.ConeGeometry(0.16, 0.34, 4);
  flagGeo.rotateX(Math.PI);
  const flagCount = 22;
  const flags = new THREE.InstancedMesh(flagGeo, glossy('#ffffff', 'soft'), flagCount * 2);
  const m4 = new THREE.Matrix4();
  const tint = new THREE.Color();
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < flagCount; i++) {
      const fx = L + 0.6 + (i / (flagCount - 1)) * (w - 1.2);
      const sag = Math.sin((i / (flagCount - 1)) * Math.PI) * 0.35;
      m4.makeTranslation(fx, 3.6 - sag, r === 0 ? -2.3 : 2.3);
      flags.setMatrixAt(r * flagCount + i, m4);
      flags.setColorAt(r * flagCount + i, tint.set(cssColor(kit.hue('flag' + i, 0.8))));
    }
  }
  flags.castShadow = false;
  group.add(flags);

  // ---------- the ice cream machine ----------
  const mx = counterX + 3.35;
  const mz = -w / 2 + 0.85;
  kit.box(0.95, 1.1, 0.95, mx, 0, mz, kit.tex('#6fd2ff', 'shiny'));
  kit.box(0.8, 0.7, 0.8, mx, 1.1, mz, kit.tex('#fffdf5', 'shiny'));
  mesh(new THREE.SphereGeometry(0.4, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), glossy('#ff9ad5'), mx, 1.8, mz);
  mesh(new THREE.ConeGeometry(0.1, 0.3, 10), glossy('#ffe36e'), mx, 1.15, mz + 0.5).rotation.x = Math.PI;
  for (const [lx, c] of [[-0.25, '#ff4d6d'], [0, '#ffe36e'], [0.25, '#4dd2a6']] as const) {
    mesh(new THREE.SphereGeometry(0.06, 10, 8), glossy(c, 'glow'), mx + lx, 0.7, mz + 0.49);
  }
  kit.solid(mx, mz, 0.95, 0.95);

  // the cone you get: floats in front of the counter
  const treat = new THREE.Group();
  const treatCone = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.42, 12), cone);
  treatCone.rotation.x = Math.PI;
  treatCone.position.y = -0.1;
  treat.add(treatCone);
  const scoopBig = new THREE.SphereGeometry(0.17, 14, 10);
  const scoopA = new THREE.Mesh(scoopBig, glossy('#ffffff', 'soft'));
  scoopA.position.y = 0.16;
  const scoopB = new THREE.Mesh(scoopBig, glossy('#ffffff', 'soft'));
  scoopB.position.y = 0.4;
  scoopB.scale.setScalar(0.85);
  const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), glossy('#ff3355'));
  cherry.position.y = 0.58;
  treat.add(scoopA, scoopB, cherry);
  treat.visible = false;
  const treatBase = new THREE.Vector3(counterX + 1.4, 1.6, counterZ + 1.4);
  treat.position.copy(treatBase);
  group.add(treat);
  let treatLife = 0;
  let grow = 0;
  let lastFlavour = -1;
  const pick = () => {
    let i = Math.floor(Math.random() * FLAVOURS.length);
    if (i === lastFlavour) i = (i + 1) % FLAVOURS.length;
    lastFlavour = i;
    return FLAVOURS[i];
  };
  kit.use({
    x: mx - 0.5, z: mz + 1.4, reach: 2.2, keep: true, label: 'make an ice cream',
    run: () => {
      const [name, col] = pick();
      const [, col2] = pick();
      scoopA.material = glossy(col, 'soft');
      scoopB.material = glossy(col2, 'soft');
      treat.visible = true;
      grow = 0;
      treatLife = 12;
      kit.toast(`Whirr, swirl... one ${name} cone!`);
    },
  });

  // ---------- per-frame: river flow, door glow, sparkles, floating cone ----------
  let k = 0;
  kit.frame((dt, now, p) => {
    river.tex.offset.y += dt * 0.35;
    fall.tex.offset.y += dt * 1.1;

    if (kit.door && glowMat && halo && sparks) {
      const d = Math.hypot(p.x - doorX, p.z);
      const near = THREE.MathUtils.clamp((8.5 - d) / 6.5, 0, 1);
      const target = kit.door.isOpen() ? 0 : 0.12 + 0.88 * near;
      k += (target - k) * Math.min(1, dt * 4);
      const pulse = 0.5 + 0.5 * Math.sin(now / 220);
      glowMat.emissiveIntensity = 0.25 + k * (1.4 + 0.5 * pulse);
      halo.opacity = k * (0.5 + 0.2 * pulse);
      sparks.update(dt, now, k);
    }

    if (treat.visible) {
      treatLife -= dt;
      grow = Math.min(1, grow + dt * 3);
      treat.scale.setScalar(Math.max(0.001, grow * Math.min(1, Math.max(0, treatLife))));
      treat.position.y = treatBase.y + Math.sin(now / 400) * 0.06;
      treat.rotation.y += dt * 1.2;
      if (treatLife <= 0) treat.visible = false;
    }
  });
};
