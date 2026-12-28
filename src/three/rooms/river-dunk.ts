import * as THREE from 'three';
import type { RoomKit } from './kit';
import { Batch } from '../finish';
import { glossy } from '../style';
import { shared } from './_lbw-util';

/** What you see when you fall in: blue all round, bubbles, and four fish who did not expect you (decision 0036). */
const FISH = ['#ff9f1c', '#ff6fa5', '#ffd23f', '#7bdcb5'];

export function underwater(kit: RoomKit) {
  const all = new THREE.Group();
  all.visible = false;
  kit.group.add(all);
  // drawn over everything else, then the fish and bubbles over that
  const look = (color: THREE.ColorRepresentation, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, toneMapped: false });
  const add = (to: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, order: number, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.renderOrder = order;
    mesh.userData.noShadow = true;
    to.add(mesh);
    return mesh;
  };
  const blue = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false, depthWrite: false, vertexColors: true, toneMapped: false });
  const ball = shared('dunk-blue', () => {
    const g = new THREE.SphereGeometry(0.9, 24, 16), p = g.getAttribute('position'), c: number[] = [], deep = new THREE.Color('#1373b8'), light = new THREE.Color('#8fe3ff'), mix = new THREE.Color();
    for (let i = 0; i < p.count; i++) { mix.lerpColors(deep, light, (p.getY(i) / 0.9 + 1) / 2); c.push(mix.r, mix.g, mix.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    return g;
  });
  add(all, ball, blue, 20).onAfterRender = (r) => { r.clearDepth(); };

  const round = shared('dunk-ball', () => new THREE.SphereGeometry(1, 16, 12)), tail = shared('dunk-tail', () => new THREE.ConeGeometry(1, 1.4, 3).rotateZ(-Math.PI / 2)), mouth = shared('dunk-mouth', () => new THREE.TorusGeometry(1, 0.4, 8, 16).rotateY(Math.PI / 2));
  const white = look('#ffffff'), ink = look('#20242f'), lips = look('#d9465f');
  const fish = FISH.map((color, i) => {
    const f = new THREE.Group(), skin = look(color), dark = look(new THREE.Color(color).multiplyScalar(0.72));
    add(f, round, skin, 21).scale.set(0.12, 0.085, 0.05);
    add(f, tail, dark, 21, -0.15).scale.set(0.07, 0.075, 0.02);
    add(f, tail, dark, 21, -0.01, 0.09).scale.set(0.05, 0.04, 0.015);
    for (const z of [-1, 1]) { // very big eyes: it was not expecting you
      add(f, round, white, 21, 0.055, 0.035, z * 0.04).scale.setScalar(0.034);
      add(f, round, ink, 21, 0.062, 0.035, z * 0.068).scale.setScalar(0.014);
    }
    add(f, mouth, lips, 21, 0.118, -0.018).scale.setScalar(0.015);
    f.userData.turn = (i / FISH.length) * Math.PI * 2;
    all.add(f);
    return f;
  });
  const glass = look('#e8fbff', 0.55), bubbles = Array.from({ length: 26 }, (_, i) => {
    const b = add(all, round, glass, 22);
    b.scale.setScalar(0.008 + ((i * 7) % 5) * 0.004);
    return b;
  });

  return (deep: number, now: number, at: THREE.Vector3, quiet: boolean) => {
    all.visible = deep > 0.02;
    if (!all.visible) return;
    all.position.copy(at);
    blue.opacity = 0.9 * deep;
    const s = now / 1000, wide = 1 - deep; // they come in as you go under
    fish.forEach((f, i) => {
      const a = f.userData.turn - s * 0.75;
      f.position.set(Math.cos(a) * (0.55 + wide), Math.sin(s * 2 + i * 1.7) * 0.05 - 0.02, Math.sin(a) * (0.55 + wide));
      f.rotation.y = -a + Math.PI / 2 + (quiet ? 0 : Math.sin(s * 11 + i) * 0.12);
    });
    bubbles.forEach((b, i) => {
      const a = i * 2.4, up = (s * (0.45 + (i % 4) * 0.12) + i * 0.13) % 1;
      b.position.set(Math.cos(a) * 0.5, up * 1.2 - 0.6, Math.sin(a) * 0.5);
      b.visible = !quiet || i % 2 === 0;
    });
  };
}

/** A rubber duck. It climbs onto your tube when you come up, and stays for the ride. */
export function duck() {
  const g = new THREE.Group(), b = new Batch(), yellow = glossy('#ffd23f'), m = (x: number, y: number, z: number, sx: number, sy = sx, sz = sx) => new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeScale(sx, sy, sz));
  const round = shared('dunk-ball', () => new THREE.SphereGeometry(1, 16, 12));
  b.add(round, yellow, m(0, 0.06, 0, 0.12, 0.08, 0.09));
  b.add(round, yellow, m(-0.11, 0.1, 0, 0.045, 0.035, 0.04));
  b.add(round, yellow, m(0.055, 0.17, 0, 0.068));
  b.add(round, glossy('#ff8a2a'), m(0.13, 0.16, 0, 0.04, 0.016, 0.035));
  for (const z of [-1, 1]) b.add(round, glossy('#20242f'), m(0.1, 0.19, z * 0.038, 0.012));
  b.into(g, true);
  return g;
}
