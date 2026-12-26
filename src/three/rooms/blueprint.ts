import * as THREE from 'three';
import type { Furnisher } from './kit';
import { glossy, roundedBox } from '../style';
import { groundShadow, keepGeo } from '../finish';
import { houseRows, roomHeight } from '../floors';
import { cellColor } from '../../art/car-model.ts';
import type { Room } from '../../game-config';
import { myName } from '../../net/multiplayer';
import { openSheet } from '../../blueprint/sheet';

/** The sheet on the desk and the big one on the wall show the house as it really is. */
let planPicture: THREE.CanvasTexture | undefined;
function drawPlan(rooms: Room[]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 640;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1f5fa8';
  ctx.fillRect(0, 0, 1024, 640);
  ctx.strokeStyle = 'rgba(255,255,255,.14)';
  for (let i = 0; i < 1024; i += 32) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 640); ctx.moveTo(0, i); ctx.lineTo(1024, i); ctx.stroke(); }
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, 988, 604);
  const floors = houseRows(rooms);
  const widest = Math.max(20, ...floors.map((f) => f.reduce((a, r) => a + r.w, 0)));
  const k = 900 / widest, h = Math.min(130, 480 / Math.max(1, floors.length));
  floors.forEach((cells, floor) => {
    let x = 62;
    const y = 560 - floor * h;
    ctx.lineWidth = 4;
    for (const cell of cells) {
      const w = cell.w * k;
      if (cell.kind === 'room') {
        const up = h * roomHeight(cell.room);
        ctx.fillStyle = cellColor(cell.room.name);
        ctx.globalAlpha = 0.75;
        ctx.fillRect(x + 3, y - up + 3, w - 6, up - 6);
        ctx.globalAlpha = 1;
        ctx.strokeRect(x + 3, y - up + 3, w - 6, up - 6);
      } else if (cell.kind === 'lift') { ctx.strokeRect(x + 3, y - h + 3, w - 6, h - 6); ctx.beginPath(); ctx.moveTo(x + 3, y - 3); ctx.lineTo(x + w - 3, y - h + 3); ctx.stroke(); }
      x += w;
    }
  });
  for (const wx of [250, 774]) { ctx.beginPath(); ctx.arc(wx, 590, 24, 0, 7); ctx.fillStyle = '#1f5fa8'; ctx.fill(); ctx.stroke(); }
  planPicture?.dispose();
  planPicture = new THREE.CanvasTexture(c);
  planPicture.colorSpace = THREE.SRGBColorSpace;
  planPicture.anisotropy = 8;
  return planPicture;
}

/**
 * The Blueprint Room (decision 0020): a big drawing desk by the window. Sit down and the view becomes
 * the sheet of paper (src/blueprint/sheet.ts). The first room with the polished finish (0021).
 */
export const blueprint: Furnisher = (kit) => {
  const { cx, w, group } = kit;
  const wood = glossy('#b97a45', 'soft'), dark = glossy('#8a5630', 'soft'), cream = glossy('#fff6e3', 'soft'), brass = glossy('#e0a93f');
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const picture = new THREE.MeshStandardMaterial({ map: drawPlan(kit.floors.rooms), roughness: 0.8 });
  const far = -w / 2;

  // --- a round rug, with a border ---
  put(keepGeo('bp-rug', () => new THREE.CylinderGeometry(2.7, 2.7, 0.03, 48)), glossy('#f6e2b8', 'soft'), cx, 0.05, -0.7);
  put(keepGeo('bp-rug2', () => new THREE.CylinderGeometry(2.4, 2.4, 0.03, 48)), glossy('#3f7fc4', 'soft'), cx, 0.06, -0.7);
  put(keepGeo('bp-rug3', () => new THREE.CylinderGeometry(2.05, 2.05, 0.03, 48)), glossy('#5b98d6', 'soft'), cx, 0.07, -0.7);

  // --- the drawing desk ---
  const desk = new THREE.Group();
  desk.position.set(cx, 0, -1.7);
  group.add(desk);
  groundShadow(group, cx, -1.7, 3.4, 1.9, 0.095);
  for (const sx of [-1.35, 1.35]) {
    for (const sz of [-0.55, 0.55]) {
      const leg = put(keepGeo('bp-leg', () => new THREE.CylinderGeometry(0.075, 0.05, 0.95, 14)), dark, sx, 0.475, sz, desk);
      leg.rotation.set(sz * -0.12, 0, sx * 0.06);
    }
    put(roundedBox(0.1, 0.1, 1.1), wood, sx, 0.4, 0, desk);
  }
  put(roundedBox(3.1, 0.14, 1.5), wood, 0, 0.98, 0, desk);
  const board = new THREE.Group();
  board.position.set(0, 1.16, 0.02);
  board.rotation.x = 0.2; // tipped towards the stool
  desk.add(board);
  put(roundedBox(2.7, 0.08, 1.35), cream, 0, 0, 0, board);
  const sheet = put(new THREE.PlaneGeometry(1.95, 1.2), picture, 0, 0.05, 0, board);
  sheet.rotation.x = -Math.PI / 2;
  for (const [px, pz] of [[-0.92, -0.55], [0.92, -0.55], [-0.92, 0.55], [0.92, 0.55]]) put(keepGeo('bp-pin', () => new THREE.SphereGeometry(0.035, 12, 8)), glossy('#ff5a6e'), px, 0.07, pz, board);
  const ruler = put(roundedBox(0.95, 0.025, 0.13), glossy('#ffd23f'), 0.55, 0.075, 0.42, board);
  ruler.rotation.y = 0.18;
  const pencil = put(keepGeo('bp-pencil', () => new THREE.CylinderGeometry(0.025, 0.025, 0.42, 6)), glossy('#ff8a3d'), -0.45, 0.085, 0.36, board);
  pencil.rotation.set(Math.PI / 2, 0, 0.9);
  // pencils in a pot
  const pot = put(keepGeo('bp-pot', () => new THREE.CylinderGeometry(0.12, 0.1, 0.24, 20)), glossy('#ff7ac6'), 1.42, 1.17, -0.5, desk);
  ['#ff5a6e', '#ffd23f', '#43c59e', '#5b6bff', '#b06bff'].forEach((c, i) => {
    const p = put(keepGeo('bp-stick', () => new THREE.CylinderGeometry(0.018, 0.018, 0.36, 6)), glossy(c), Math.cos(i * 1.26) * 0.05, 0.16, Math.sin(i * 1.26) * 0.05, pot);
    p.rotation.set(Math.sin(i * 1.26) * 0.25, 0, -Math.cos(i * 1.26) * 0.25);
  });
  // the bendy lamp
  const lamp = new THREE.Group();
  lamp.position.set(-1.38, 1.05, -0.5);
  desk.add(lamp);
  put(keepGeo('bp-base', () => new THREE.CylinderGeometry(0.16, 0.18, 0.06, 24)), brass, 0, 0.03, 0, lamp);
  const arm1 = put(keepGeo('bp-arm', () => new THREE.CylinderGeometry(0.022, 0.022, 0.62, 10)), brass, 0.09, 0.34, 0, lamp);
  arm1.rotation.z = -0.3;
  const arm2 = put(keepGeo('bp-arm', () => new THREE.CylinderGeometry(0.022, 0.022, 0.62, 10)), brass, 0.41, 0.78, 0.04, lamp);
  arm2.rotation.z = -0.95;
  put(keepGeo('bp-joint', () => new THREE.SphereGeometry(0.045, 14, 10)), brass, 0.18, 0.63, 0, lamp);
  const head = put(keepGeo('bp-head', () => new THREE.ConeGeometry(0.19, 0.24, 24, 1, true)), glossy('#ff5a6e'), 0.7, 0.92, 0.08, lamp);
  head.rotation.z = 0.25;
  (head.material as THREE.Material).side = THREE.DoubleSide;
  put(keepGeo('bp-bulb', () => new THREE.SphereGeometry(0.08, 14, 10)), glossy('#fff2c4', 'glow'), 0.72, 0.85, 0.08, lamp);
  // a stool to sit on
  groundShadow(group, cx, -0.25, 0.8, 0.8, 0.095);
  put(keepGeo('bp-seat', () => new THREE.CylinderGeometry(0.36, 0.33, 0.13, 32)), glossy('#ff7ac6', 'soft'), cx, 0.66, -0.25);
  put(keepGeo('bp-post', () => new THREE.CylinderGeometry(0.05, 0.05, 0.6, 14)), brass, cx, 0.33, -0.25);
  put(keepGeo('bp-foot', () => new THREE.CylinderGeometry(0.28, 0.3, 0.05, 28)), brass, cx, 0.1, -0.25);

  // --- the house in blocks, on its own table: it is built from the real plan ---
  const tx = cx + w * 0.3, tz = w * 0.27;
  groundShadow(group, tx, tz, 2.7, 1.3);
  kit.box(2.6, 0.1, 1.2, tx, 0.72, tz, wood);
  for (const sx of [-1.1, 1.1]) for (const sz of [-0.42, 0.42]) put(keepGeo('bp-tleg', () => new THREE.CylinderGeometry(0.06, 0.045, 0.72, 12)), dark, tx + sx, 0.36, tz + sz);
  const model = new THREE.Group();
  model.position.set(tx, 1.06, tz);
  group.add(model);
  const floors = houseRows(kit.floors.rooms);
  const widest = Math.max(20, ...floors.map((f) => f.reduce((a, r) => a + r.w, 0)));
  const k = 2.2 / widest, fh = 0.26;
  floors.forEach((cells, floor) => {
    let x = -1.1;
    for (const c of cells) {
      const cw = c.w * k;
      const up = c.kind === 'room' ? roomHeight(c.room) : 1;
      if (c.kind === 'room' || c.kind === 'lift') put(roundedBox(Math.max(0.05, cw - 0.02), fh * up - 0.02, 0.5), glossy(c.kind === 'lift' ? '#fffdf5' : cellColor(c.room.name)), x + cw / 2, floor * fh + (fh * up) / 2, 0, model);
      x += cw;
    }
  });
  put(roundedBox(2.36, 0.07, 0.62), glossy('#ff6fae'), 0, -0.04, 0, model);
  for (const wx of [-0.75, 0.75]) for (const wz of [-0.3, 0.3]) {
    const wheel = put(keepGeo('bp-wheel', () => new THREE.CylinderGeometry(0.13, 0.13, 0.08, 24)), glossy('#333a4d'), wx, -0.1, wz, model);
    wheel.rotation.x = Math.PI / 2;
  }
  kit.solid(tx, tz, 2.6, 1.2, false);

  // --- shelves of rolled-up plans, by the near wall ---
  const sx = cx - w * 0.24, sz = w / 2 - 0.42;
  groundShadow(group, sx, sz, 2.7, 0.7);
  for (const y of [0.05, 0.75, 1.45, 2.1]) kit.box(2.6, 0.07, 0.5, sx, y, sz, wood);
  for (const dx of [-1.3, 1.3]) kit.box(0.08, 2.15, 0.52, sx + dx, 0.03, sz, dark);
  const roll = keepGeo('bp-roll', () => new THREE.CylinderGeometry(0.085, 0.085, 0.46, 18));
  const tints = ['#5b98d6', '#fffdf5', '#8fc1ee', '#ffd9a0', '#fffdf5'];
  for (let i = 0; i < 9; i++) {
    const r = put(roll, glossy(tints[i % tints.length], 'soft'), sx - 1.08 + (i % 6) * 0.19 + (i > 5 ? 0.095 : 0), 0.91 + (i > 5 ? 0.155 : 0), sz);
    r.rotation.x = Math.PI / 2;
  }
  ['#ff7ac6', '#43c59e', '#ffd23f', '#5b6bff', '#ff8a3d', '#b06bff', '#43c59e'].forEach((c, i) => {
    const book = kit.box(0.12, 0.46 - (i % 3) * 0.05, 0.34, sx - 1.05 + i * 0.145, 1.52, sz, glossy(c, 'soft'));
    if (i === 6) book.rotation.z = -0.2;
  });
  put(keepGeo('bp-globe', () => new THREE.SphereGeometry(0.22, 28, 20)), glossy('#4db4e6'), sx + 0.75, 1.78, sz);
  // the room box, with something peeking out
  const bx = sx + 0.55;
  kit.box(0.85, 0.42, 0.42, bx, 0.12, sz, glossy('#d9a868', 'soft'));
  const tag = kit.label('Room box', 0.7);
  tag.position.set(bx, 0.34, sz - 0.225);
  tag.rotation.y = Math.PI;
  group.add(tag);
  kit.solid(sx, sz, 2.7, 0.6, false);

  // --- the big plan, framed, between the windows of the near wall ---
  const frame = put(roundedBox(2.5, 1.65, 0.09), wood, cx + w * 0.22, 2.25, w / 2 - 0.17);
  const art = put(new THREE.PlaneGeometry(2.25, 1.4), picture, 0, 0, -0.05, frame);
  art.rotation.y = Math.PI;

  // --- a big leafy plant in the corner ---
  const px = cx + w / 2 - 0.95, pz = far + 0.95;
  groundShadow(group, px, pz, 0.9, 0.9);
  put(keepGeo('bp-tub', () => new THREE.CylinderGeometry(0.34, 0.25, 0.52, 28)), glossy('#ff8a5c', 'soft'), px, 0.29, pz);
  put(keepGeo('bp-soil', () => new THREE.CylinderGeometry(0.3, 0.3, 0.03, 24)), glossy('#5a3a24', 'soft'), px, 0.55, pz);
  const leaf = keepGeo('bp-leaf', () => { const g = new THREE.SphereGeometry(0.3, 18, 12); g.scale(0.55, 1.5, 0.12); g.translate(0, 0.45, 0); return g; });
  for (let i = 0; i < 11; i++) {
    const l = put(leaf, glossy(i % 2 ? '#3fae6a' : '#5cc884', 'soft'), px, 0.6, pz);
    l.rotation.set(0.35 + (i % 3) * 0.22, i * 2.4, 0, 'YXZ');
  }
  kit.solid(px, pz, 0.7, 0.7, false);

  kit.solid(cx, -1.7, 3.1, 1.5, false);
  kit.use({
    x: cx, z: -0.5, label: 'sit down and draw the house', keep: true, reach: 2.4,
    run: () => { openSheet(kit, { by: myName(), toast: kit.toast }); },
  });
};
