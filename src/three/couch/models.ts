/** Draws a couch design with three.js: flat-shaded low-poly parts plus a chunky dark outline. */
import * as THREE from 'three';
import { couchById, type CouchDesign } from './couches.ts';
import { buildAvatar3D } from '../../avatar/avatar3d.ts';
import type { Avatar } from '../../avatar/avatar.ts';
import { BODY_COLOURS, CUSHION_COLOURS, colourById } from './upgrades.ts';

const outlineMat = new THREE.MeshBasicMaterial({ color: '#2a1d3a', side: THREE.BackSide });
const geos = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  sphere: new THREE.SphereGeometry(1, 14, 10),
};
const matCache = new Map<string, THREE.MeshLambertMaterial>();
const mat = (hex: string) => {
  let m = matCache.get(hex);
  if (!m) matCache.set(hex, (m = new THREE.MeshLambertMaterial({ color: hex })));
  return m;
};
const wheelGeo = new THREE.CylinderGeometry(1, 1, 0.5, 14).rotateZ(Math.PI / 2);

export type CouchModel = THREE.Group & { userData: { spinner: THREE.Group; wheels: THREE.Mesh[]; bubble: THREE.Mesh; design: CouchDesign; rider?: { body: THREE.Group; armL?: THREE.Object3D; armR?: THREE.Object3D } } };

export function pose(r: { body: THREE.Group; armL?: THREE.Object3D; armR?: THREE.Object3D }, how: 'drive' | 'cheer', lean: number) {
  r.body.rotation.z = lean;
  const up = how === 'cheer';
  if (r.armL) { r.armL.rotation.x = up ? -2.9 : -1.15; r.armL.rotation.z = up ? -0.35 : -0.15; }
  if (r.armR) { r.armR.rotation.x = up ? -2.9 : -1.15; r.armR.rotation.z = up ? 0.35 : 0.15; }
}

export function buildCouch(designId: string, bodyId: string, cushionId: string, rider?: Avatar): CouchModel {
  const d = couchById(designId);
  const body = colourById(BODY_COLOURS, bodyId).hex;
  const cushion = colourById(CUSHION_COLOURS, cushionId).hex;
  const colours = { body, cushion, trim: '#ffd23f', dark: '#3b2f4f' };
  const root = new THREE.Group() as CouchModel;
  const spinner = new THREE.Group(); // the bit that spins when hit
  root.add(spinner);
  const add = (shape: 'box' | 'cyl' | 'sphere', p: number[], s: number[], hex: string, rot?: number[]) => {
    const g = new THREE.Group();
    g.position.set(p[0], p[1], p[2]);
    if (rot) g.rotation.set(rot[0], rot[1], rot[2]);
    const sc = shape === 'cyl' ? [s[0], s[1], s[0]] : shape === 'box' ? s : s;
    const m = new THREE.Mesh(geos[shape], mat(hex));
    m.scale.set(sc[0], sc[1], sc[2]);
    const o = new THREE.Mesh(geos[shape], outlineMat);
    o.scale.set(sc[0] + 0.1, sc[1] + 0.1, sc[2] + 0.1);
    if (shape === 'box') o.scale.set(sc[0] * 1.07 + 0.04, sc[1] * 1.07 + 0.04, sc[2] * 1.07 + 0.04);
    g.add(o, m);
    spinner.add(g);
    return g;
  };
  for (const p of d.parts) add(p.shape, p.p, p.s, colours[p.slot], p.rot);
  let riderRef: CouchModel['userData']['rider'];
  // the driver: her avatar, sitting down (smaller, legs hidden in the cushion), or a blob if none
  if (rider) {
    const av = buildAvatar3D(rider);
    av.scale.setScalar(1.0);
    // hips (0.62 tall on the avatar) sit on the cushion; the couch back reaches about her waist
    av.position.set(d.seat[0], d.seat[1] + 0.1 - 0.62 * 0.86, d.seat[2] + 0.12);
    const pivot = new THREE.Group(); // lean into turns around the hips
    pivot.position.set(d.seat[0], d.seat[1] + 0.1, d.seat[2] + 0.12);
    av.position.set(0, -0.62 * 1.0, 0);
    pivot.add(av);
    spinner.add(pivot);
    riderRef = { body: pivot, armL: av.getObjectByName('armL') ?? undefined, armR: av.getObjectByName('armR') ?? undefined };
    pose(riderRef, 'drive', 0);
  } else {
    add('sphere', [d.seat[0], d.seat[1] + 0.75, d.seat[2]], [0.28, 0.3, 0.28], '#ffcf9f');
    add('box', [d.seat[0], d.seat[1] + 0.3, d.seat[2]], [0.5, 0.55, 0.35], '#ff6fb5');
  }
  // steering wheel
  const sw = add('cyl', d.wheel, [0.22, 0.05, 0.22], '#3b2f4f', [-0.9, 0, 0]);
  sw.name = 'wheel';
  const wheels: THREE.Mesh[] = [];
  for (const w of d.wheels) {
    const m = new THREE.Mesh(wheelGeo, mat('#2d2540'));
    m.scale.set(1, w.r, w.r);
    m.position.set(w.x, w.r, w.z);
    const hub = new THREE.Mesh(wheelGeo, mat('#ffd23f'));
    hub.scale.set(1.06, 0.55, 0.55);
    m.add(hub);
    root.add(m);
    wheels.push(m);
  }
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(d.size * 1.15, 14, 10), new THREE.MeshBasicMaterial({ color: '#9fe3ff', transparent: true, opacity: 0.35 }));
  bubble.position.y = d.size * 0.7;
  bubble.visible = false;
  root.add(bubble);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(d.size * 0.9, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.25 }));
  shadow.position.y = 0.04;
  root.add(shadow);
  root.userData = { spinner, wheels, bubble, design: d, rider: riderRef };
  return root;
}
