import * as THREE from 'three';
import type { RoomKit } from './kit';
import { glossy, roundedBox } from '../style';
import { Batch, groundShadow, keepGeo } from '../finish';
import { makeBurst, rand } from './_lbw-util';
import { POSTER, colorOf, doesOf, footprint, kindOf, nameOf, partColor, partsOf, tip, type Part, type Piece, type P3 } from '../../inside/pieces.ts';
import { blockOf, insideOf, isSolid, restsAt, snap, wayIsClear, type Block } from '../../inside/rules.ts';

/**
 * Builds what stands inside a room (decision 0022) from its pieces, and makes each one do its thing.
 * `there` is the furniture the room already has, measured for real: whatever the plan says, a piece
 * that would trap somebody can be walked through instead.
 */
const geoOf = (p: Part): THREE.BufferGeometry => {
  switch (p.s) {
    case 'ball': return keepGeo('in-ball', () => new THREE.SphereGeometry(0.5, 22, 16));
    case 'cylinder': return keepGeo('in-cyl', () => new THREE.CylinderGeometry(0.5, 0.5, 1, 40));
    case 'cone': return keepGeo('in-cone', () => new THREE.ConeGeometry(0.5, 1, 26));
    case 'ring': return keepGeo('in-ring', () => new THREE.TorusGeometry(0.42, 0.08, 12, 30).rotateX(Math.PI / 2).scale(1, 1 / 0.16, 1));
    default: return roundedBox(p.w, p.h, p.d);
  }
};
const D = Math.PI / 180;

/** A poster's photo with its name and who took it. Until it has loaded (or if it cannot) the frame is empty. */
const photos = new Map<string, THREE.MeshStandardMaterial>();
function photoOf(p: { image: string; title: string; credit: string }) {
  let m = photos.get(p.image);
  if (m) return m;
  photos.set(p.image, (m = new THREE.MeshStandardMaterial({ roughness: 0.55, visible: false })));
  const mat = m, img = new Image();
  img.onerror = () => photos.delete(p.image); // try again next time the room is built
  img.onload = () => {
    const c = document.createElement('canvas'), g = c.getContext('2d')!;
    c.width = 512;
    c.height = Math.round((512 * POSTER.h) / POSTER.w);
    const band = 100, h = c.height - band, k = Math.max(512 / img.width, h / img.height);
    g.fillStyle = '#fff6e3';
    g.fillRect(0, 0, 512, c.height);
    g.drawImage(img, (img.width - 512 / k) / 2, 0, 512 / k, h / k, 0, 0, 512, h);
    g.textAlign = 'center';
    g.fillStyle = '#333a4d';
    g.font = 'bold 50px "Comic Sans MS", "Chalkboard SE", system-ui, sans-serif';
    g.fillText(p.title, 256, h + 52, 480);
    g.font = '21px system-ui, sans-serif';
    g.fillText(p.credit, 256, h + 84, 480);
    mat.map = new THREE.CanvasTexture(c);
    mat.map.colorSpace = THREE.SRGBColorSpace;
    mat.map.anisotropy = 8;
    mat.visible = mat.needsUpdate = true;
  };
  img.src = p.image;
  return m;
}

function shapeAt(p: Part): THREE.Matrix4 {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((p.rx ?? 0) * D, (p.ry ?? 0) * D, (p.rz ?? 0) * D));
  if (p.s !== 'box') m.scale(new THREE.Vector3(p.w, p.h, p.d));
  return m.setPosition(p.x, p.y + p.h / 2, p.z);
}

/** The parts as joined-up meshes, one per colour, in a group you can move. */
export function build(parts: Part[], own: string, lit = false): THREE.Group {
  const g = new THREE.Group(), batch = new Batch();
  for (const p of parts) batch.add(geoOf(p), glossy(partColor(p.c, own), lit && p.glow ? 'glow' : p.s === 'box' ? 'soft' : 'shiny'), shapeAt(p));
  batch.into(g, true);
  return g;
}

export function furnishPieces(kit: RoomKit, there: Block[]) {
  const { cx, w, group } = kit, inner = insideOf(kit.room);
  if (!inner.pieces.length) return;
  const pieces = inner.pieces.map((p) => snap(p, w));
  const blocks = [...there];
  const still = new Batch(); // everything that never moves is drawn together
  const sparkles = makeBurst(kit, { count: 40, geo: keepGeo('in-spark', () => new THREE.OctahedronGeometry(0.5)), mat: new THREE.MeshBasicMaterial({ toneMapped: false }), gravity: 4, spin: true });
  let sitting: Piece | undefined, me: THREE.Vector3 | undefined;
  kit.frame((_dt, _now, player) => {
    me = player;
    if (sitting && Math.hypot(player.x - cx - sitting.x, player.z - sitting.z) > 0.6) { sitting = undefined; kit.lift(0); } // got up
  });

  for (const p of pieces) {
    const f = footprint(p), does = doesOf(p), own = colorOf(p), x = cx + p.x, b = blockOf(p);
    const y = Math.max(restsAt(p, pieces), ...kit.raised.filter((r) => Math.abs(x - r.x) < r.w / 2 && Math.abs(p.z - r.z) < r.d / 2).map((r) => r.y));
    const pop = (n: number) => { for (let i = 0; i < n; i++) sparkles.emit(x, y + f.top, p.z, rand(-1.2, 1.2), rand(1.5, 3.2), rand(-1.2, 1.2), 1.3, rand(0.07, 0.15), ['#ffd23f', '#ff7ac6', '#7fd3f2', '#5cc884'][i % 4]); };
    if (does === 'bounce') kit.trampoline(x, p.z, Math.max(0.9, b.w), Math.max(0.9, b.d), 1 + (p.scale - 1) * 0.3);
    if (isSolid(p) && wayIsClear(w, [...blocks, b], [], kit.doorwayAhead)) { blocks.push(b); kit.solid(cx + b.x, b.z, b.w, b.d); }
    else if (f.top > 0.22 && !kindOf(p)?.wall && !y) groundShadow(group, cx + b.x, b.z, b.w, b.d, 0.062);
    if (p.kind === 'parcel') {
      const tag = kit.label(nameOf(p), 1.35);
      tag.position.set(x, f.top + 0.5, p.z);
      tag.rotation.y = p.turn * 45 * D;
      group.add(tag);
    }

    const all = kindOf(p)?.photo ? partsOf(p).slice(0, 2) : partsOf(p), lids = does === 'open' ? all.filter((q) => q.lid) : [];
    const place = new THREE.Matrix4().makeRotationY(p.turn * 45 * D).scale(new THREE.Vector3(p.scale, p.scale, p.scale)).setPosition(x, y + 0.035, p.z);
    // only the shining parts change when it is switched, so only those are built twice
    const shining = does === 'light' ? (all.some((q) => q.glow) ? all.filter((q) => q.glow) : all) : [];
    const alone = does === 'spin' || (does === 'open' && !lids.length) || does === 'bounce';
    const put = (g: THREE.Group) => { g.applyMatrix4(place); group.add(g); return g; };
    if (!alone) for (const q of all) if (!lids.includes(q) && !shining.includes(q)) still.add(geoOf(q), glossy(partColor(q.c, own), q.s === 'box' ? 'soft' : 'shiny'), shapeAt(q).premultiply(place));
    const photo = kindOf(p)?.photo;
    if (photo) {
      const m = new THREE.Mesh(keepGeo('in-photo', () => new THREE.PlaneGeometry(POSTER.w, POSTER.h).translate(0, POSTER.y + POSTER.h / 2, 0.06)), photoOf(photo));
      m.applyMatrix4(place);
      group.add(m);
    }
    const reach = Math.max(1.7, Math.max(b.w, b.d) / 2 + 1.1), name = nameOf(p);
    const use = (label: string, run: () => void) => kit.use({ x: cx + b.x, z: b.z, label, keep: true, reach, run });

    if (does === 'open') {
      const lid = put(build(lids.length ? lids : all, own));
      let open = false;
      const shut = lid.position.y;
      kit.frame((dt) => { lid.position.y += ((open ? shut + (lids.length ? 0.35 : 0.15) * p.scale : shut) - lid.position.y) * Math.min(1, dt * 7); });
      use(`open the ${name}`, () => { open = !open; if (open) { pop(18); kit.toast(p.says || `Surprise! Sparkles in the ${name}! ✨`); } });
    } else if (does === 'light') {
      const off = put(build(shining, own)), on = put(build(shining.map((q) => ({ ...q, glow: true })), own, true));
      const halo = new THREE.Sprite(haloLook());
      const c = shining;
      const mid: P3 = [0, 1, 2].map((i) => c.reduce((a, q) => a + [q.x, q.y + q.h / 2, q.z][i], 0) / c.length) as P3;
      const [hx, hy, hz] = tip(mid, { ry: p.turn * 45 });
      halo.position.set(x + hx * p.scale, y + hy * p.scale, p.z + hz * p.scale);
      halo.scale.setScalar(Math.max(0.5, Math.min(2.6, 1.4 + f.top * 0.5, halo.position.y * 1.9))); // never down into the floor
      if (!kindOf(p)?.wall) group.add(halo); // on a wall it would be cut in half
      let lit = true;
      const show = () => { off.visible = !lit; on.visible = halo.visible = lit; };
      show();
      use(`switch the ${name} on or off`, () => { lit = !lit; show(); if (p.says) kit.toast(p.says); });
    } else if (does === 'spin') {
      const g = put(build(all, own));
      let fast = 0;
      kit.frame((dt) => { fast = Math.max(0.6, fast - dt * 2.5); g.rotation.y += fast * dt; });
      use(`spin the ${name}`, () => { fast = 14; if (p.says) kit.toast(p.says); });
    } else if (does === 'bounce') {
      const g = put(build(all, own)), rest = g.position.y;
      const jumps = f.top > 0.3; // a ball hops too, a trampoline stays put
      kit.frame((_dt, now, player) => { if (jumps) g.position.y = rest + (Math.hypot(player.x - x, player.z - p.z) < 2.2 ? Math.abs(Math.sin(now / 260)) * 0.45 : 0); });
    } else if (does === 'sit') {
      const seat = (kindOf(p)?.seat ?? Math.min(0.7, f.top / p.scale)) * p.scale;
      use(`sit on the ${name}`, () => {
        if (!me) return;
        kit.lift(seat - 0.45);
        kit.ride([me.clone(), new THREE.Vector3(x, 1.6 + seat - 0.45, p.z)], 0.6, () => { sitting = p; });
        if (p.says) kit.toast(p.says);
      });
    } else if (does === 'slide') {
      const at = (a: number, h: number, c: number) => { const [u, , v] = tip([a * p.scale, 0, c * p.scale], { ry: p.turn * 45 }); return new THREE.Vector3(x + u, 1.1 + h * p.scale, p.z + v); };
      use(`go down the ${name}`, () => { if (me) kit.ride([me.clone(), at(0, 0.5, -1.6), at(0, 1.6, -1.2), at(0, 1.6, -0.75), at(0, 0.85, 0.3), at(0, 0.45, 1.25), at(0, 0.5, 1.7)], 3.2, () => kit.toast('Wheeee!')); });
    } else if (does === 'say') {
      use(/^(cat|dog|robot|teddy)$/.test(p.kind) ? `say hello to the ${name}` : kindOf(p)?.photo ? `look at the ${name}` : `try the ${name}`, () => { pop(5); kit.toast(`${name[0].toUpperCase()}${name.slice(1)}: ${p.says || kindOf(p)?.says || 'Hello!'}`); });
    }
  }
  still.into(group, true);
}

let halo: THREE.SpriteMaterial | undefined;
function haloLook() {
  if (!halo) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d')!, g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,226,160,.75)');
    g.addColorStop(1, 'rgba(255,226,160,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    halo = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  }
  return halo;
}
