/**
 * The 3D kid, built from the same Avatar as the 2D stick figure.
 * Blocky like the inside of the house, with an ink outline so it still looks drawn.
 * About 1.7 units tall, feet at y = 0, facing +z.
 */
import * as THREE from 'three';
import type { Avatar } from './avatar';
import { drawFace, shade } from '../art/avatar2d';
import { patternInk, resolveTop } from './catalog.ts';

const INK = 0x333333;

function mat(color: string | THREE.Texture) {
  return typeof color === 'string'
    ? new THREE.MeshToonMaterial({ color })
    : new THREE.MeshToonMaterial({ map: color });
}

/** A mesh with a crayon-ish outline. */
function part(geo: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], x: number, y: number, z: number) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), new THREE.LineBasicMaterial({ color: INK }));
  m.add(edges);
  return m;
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

function faceTexture(a: Avatar) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = a.skin;
  ctx.fillRect(0, 0, 128, 128);
  ctx.save();
  // drawFace is tuned for a 30px round head centered at (hx, hy); scale it up to fill the cube face.
  ctx.translate(64, 60);
  ctx.scale(4.4, 4.4);
  drawFace(ctx, a, 0, 0);
  ctx.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function spotsTexture(color: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#ffffff';
  for (const [x, y] of [[16, 12], [48, 28], [16, 44], [48, 60], [48, 0]]) { ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A canvas pattern in white over `color`: stripes, dots, stars, checks, hearts. */
function patternTexture(pattern: string, color: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = patternInk(color);
  ctx.strokeStyle = patternInk(color);
  const marks: [number, number][] = [[16, 16], [48, 16], [16, 48], [48, 48]];
  if (pattern === 'stripes') for (let y = 6; y < 64; y += 16) ctx.fillRect(0, y, 64, 6);
  else if (pattern === 'dots') for (const [x, y] of marks) { ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill(); }
  else if (pattern === 'stars' || pattern === 'hearts') {
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [x, y] of marks) ctx.fillText(pattern === 'stars' ? '★' : '♥', x, y);
  } else if (pattern === 'checks') {
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) ctx.fillRect(i * 16, j * 16, 16, 16);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function stripesTexture(color: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#ffffff';
  for (let y = 6; y < 64; y += 16) ctx.fillRect(0, y, 64, 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * `bare` shows the body with an item taken off (the Doodle Make robot arms use it).
 * Underwear is always there and can never be taken off.
 */
export type Bare = { top?: boolean; bottom?: boolean; hair?: boolean };

export function buildAvatar3D(avatar: Avatar, bare: Bare = {}): THREE.Group {
  const a: Avatar = { ...avatar };
  if (bare.top) { a.top = 'tshirt'; a.topColor = '#ffffff'; a.topLook = ''; }
  if (bare.bottom) { (a as { bottom: string }).bottom = 'bare'; a.bottomLook = ''; }
  if (bare.hair) { a.hair = 'none'; a.hairLook = ''; }
  const g = new THREE.Group();
  const skin = mat(a.skin);
  const worn = resolveTop(a);
  const top = worn.pattern === 'plain' ? mat(worn.color) : mat(patternTexture(worn.pattern, worn.color));
  const hair = mat(a.hairColor);
  const hat = mat(a.hatColor);

  // legs (0 .. 0.62) and shoes
  const legsOn = worn.shape !== 'dress';
  const stripyMat = a.bottom === 'stripy' ? mat(stripesTexture(a.bottomColor)) : undefined;
  const spotsMat = a.bottom === 'leggings' ? mat(spotsTexture(a.bottomColor)) : undefined;
  for (const x of [-0.12, 0.12]) {
    g.add(part(box(0.2, 0.12, 0.3), mat(a.shoeColor), x, 0.06, 0.03));
    if (legsOn && (a.bottom === 'jeans' || a.bottom === 'overalls')) {
      g.add(part(box(0.19, 0.5, 0.21), mat(a.bottomColor), x, 0.37, 0));
      g.add(part(box(0.215, 0.1, 0.235), mat(shade(a.bottomColor)), x, 0.17, 0)); // cuff
    } else if (legsOn && a.bottom === 'stripy') g.add(part(box(0.19, 0.5, 0.21), stripyMat!, x, 0.37, 0));
    else if (legsOn && a.bottom === 'leggings') g.add(part(box(0.17, 0.5, 0.19), spotsMat!, x, 0.37, 0));
    else if (worn.shape !== 'dress' && a.bottom === 'pants') g.add(part(box(0.19, 0.5, 0.21), mat(a.bottomColor), x, 0.37, 0));
    else if (worn.shape !== 'dress' && a.bottom === 'shorts') {
      g.add(part(box(0.17, 0.26, 0.19), skin, x, 0.25, 0));
      g.add(part(box(0.2, 0.24, 0.22), mat(a.bottomColor), x, 0.5, 0));
    } else g.add(part(box(0.17, 0.5, 0.19), skin, x, 0.37, 0));
  }
  if (worn.shape === 'dress') g.add(part(new THREE.CylinderGeometry(0.27, 0.4, 0.42, 8), top, 0, 0.55, 0));
  else if (a.bottom === 'skirt') g.add(part(new THREE.CylinderGeometry(0.27, 0.36, 0.26, 8), mat(a.bottomColor), 0, 0.56, 0));

  // underwear: always on, under everything else
  g.add(part(box(0.54, 0.14, 0.32), mat('#ffffff'), 0, 0.66, 0));

  // body (0.62 .. 1.17) and arms
  const slim = worn.shape === 'tank' || worn.shape === 'vest';
  g.add(part(box(slim ? 0.44 : 0.52, 0.55, 0.3), top, 0, 0.895, 0));
  if (worn.shape === 'vest') g.add(part(box(0.1, 0.55, 0.02), mat(shade(worn.color)), 0, 0.895, 0.16)); // front opening
  if (legsOn && a.bottom === 'overalls') {
    const o = mat(a.bottomColor);
    g.add(part(box(0.53, 0.14, 0.31), o, 0, 0.69, 0)); // waistband
    g.add(part(box(0.32, 0.3, 0.04), o, 0, 0.84, 0.16)); // bib
    g.add(part(new THREE.SphereGeometry(0.035, 8, 6), mat('#ffd23f'), 0, 0.88, 0.19));
    for (const x of [-0.12, 0.12]) {
      g.add(part(box(0.07, 0.4, 0.04), o, x, 0.98, 0.16)); // front strap
      g.add(part(box(0.07, 0.4, 0.04), o, x, 0.98, -0.16)); // back strap
    }
  }
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.34, 1.14, 0);
    const sleeved = worn.shape !== 'tank' && worn.shape !== 'vest' && !bare.top;
    arm.add(part(box(0.15, 0.36, 0.17), sleeved ? top : skin, 0, -0.18, 0));
    if (worn.shape === 'longsleeve') arm.add(part(box(0.155, 0.12, 0.175), top, 0, -0.34, 0)); // sleeve runs down over the wrist
    arm.add(part(box(0.13, 0.14, 0.15), skin, 0, -0.43, 0));
    arm.rotation.z = side * 0.12;
    arm.name = side < 0 ? 'armL' : 'armR';
    g.add(arm);
  }
  if (worn.shape === 'hoodie') g.add(part(box(0.5, 0.42, 0.14), top, 0, 1.38, -0.28));

  // head (1.17 .. 1.65), face on the front
  const faceMats = [skin, skin, skin, skin, mat(faceTexture(a)), skin]; // +x -x +y -y +z -z
  const head = part(box(0.48, 0.48, 0.48), faceMats, 0, 1.41, 0);
  head.name = 'head';
  g.add(head);
  addHair(g, a, hair);
  addHat(g, a, hat);
  return g;
}

function addHair(g: THREE.Group, a: Avatar, hair: THREE.Material) {
  if (a.hair === 'none') return;
  const H = 1.41; // head center
  if (a.hair === 'curly') {
    for (const [x, y, z] of [[-0.18, 0.26, 0.12], [0, 0.3, 0.14], [0.18, 0.26, 0.12], [-0.2, 0.24, -0.12], [0, 0.3, -0.1], [0.2, 0.24, -0.12], [-0.27, 0.08, -0.05], [0.27, 0.08, -0.05], [0, 0.12, -0.27]]) {
      g.add(part(new THREE.IcosahedronGeometry(0.13, 0), hair, x, H + y, z));
    }
    return;
  }
  // a cap of hair on top, plus the back of the head
  g.add(part(box(0.52, 0.12, 0.52), hair, 0, H + 0.28, 0));
  g.add(part(box(0.52, 0.32, 0.08), hair, 0, H + 0.08, -0.27));
  if (a.hair === 'long') {
    g.add(part(box(0.54, 0.62, 0.1), hair, 0, H - 0.12, -0.28));
    for (const x of [-0.28, 0.28]) g.add(part(box(0.08, 0.5, 0.36), hair, x, H - 0.02, -0.06));
  }
  if (a.hair === 'pigtails') for (const x of [-0.36, 0.36]) g.add(part(new THREE.IcosahedronGeometry(0.13, 0), hair, x, H + 0.02, -0.08));
  if (a.hair === 'bun') g.add(part(new THREE.IcosahedronGeometry(0.15, 0), hair, 0, H + 0.42, -0.06));
  if (a.hair === 'spiky') {
    for (const [x, z] of [[-0.15, 0.1], [0.05, 0.12], [0.18, -0.05], [-0.08, -0.14], [0.12, 0.0]]) {
      g.add(part(new THREE.ConeGeometry(0.08, 0.24, 4), hair, x, H + 0.44, z));
    }
  }
}

function addHat(g: THREE.Group, a: Avatar, hat: THREE.Material) {
  const top = 1.41 + 0.36;
  switch (a.hat) {
    case 'cap':
      g.add(part(box(0.54, 0.14, 0.54), hat, 0, top, 0));
      g.add(part(box(0.5, 0.04, 0.24), hat, 0, top - 0.06, 0.36));
      break;
    case 'crown':
      g.add(part(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 8, 1, true), hat, 0, top + 0.02, 0));
      for (let i = 0; i < 5; i++) {
        const t = (i / 5) * Math.PI * 2;
        g.add(part(new THREE.ConeGeometry(0.05, 0.14, 4), hat, Math.cos(t) * 0.2, top + 0.14, Math.sin(t) * 0.2));
      }
      break;
    case 'bow':
      for (const x of [-0.1, 0.1]) {
        const c = part(new THREE.ConeGeometry(0.09, 0.18, 4), hat, 0.2 + x, top - 0.02, 0);
        c.rotation.z = x < 0 ? -Math.PI / 2 : Math.PI / 2;
        g.add(c);
      }
      break;
    case 'flower':
      for (let i = 0; i < 5; i++) {
        const t = (i / 5) * Math.PI * 2;
        g.add(part(new THREE.SphereGeometry(0.06, 8, 6), hat, 0.2 + Math.cos(t) * 0.07, top - 0.02 + Math.sin(t) * 0.07, 0.18));
      }
      g.add(part(new THREE.SphereGeometry(0.05, 8, 6), mat('#ffd23f'), 0.2, top - 0.02, 0.2));
      break;
  }
}

/** Free GPU memory when swapping avatars. */
export function disposeAvatar3D(g: THREE.Object3D) {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const x of mats) {
      (x as THREE.MeshToonMaterial).map?.dispose();
      x.dispose();
    }
  });
}
