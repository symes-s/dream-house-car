import * as THREE from 'three';
import type { Furnisher } from './kit';
import { calm, some } from '../../calm';
import { Batch } from '../finish';
import { BOAT, RIVER, ahead, apart, boatAt, makeRiver, meet, poolBlocks, type Afloat, type Visit } from '../river.ts';
import { snackBoat } from '@content/snacks';
import { POWERS, eat, type Snack } from '../../snacks.ts';
import { build } from './pieces3d';
import { roomHeight } from '../floors.ts';
import { SLIDE } from '../slide.ts';
import { riverSlide } from './river-slide';
import { STOP, dip, pace, stopping, wobble } from '../river-stop.ts';
import { duck, underwater } from './river-dunk';
import { glossy } from '../style';
import { makeBurst, put, rand, shared } from './_lbw-util';

/**
 * Lazy River (decision 0032): hop in a tube and the water carries you round the island while you look about.
 * The river's shape and how it carries you are in ../river.ts.
 */
const TUBES = ['#ff5a5f', '#ffd23f', '#7bdcb5', '#b79aff', '#ff9f1c'];
const RIM = ['#ff6fa5', '#ffd23f', '#7bdcb5', '#8ecbff'];
const PITCH = 0.42; // how far apart the stripes on a tube are

/** A flat ring or a filled shape between two edges, `u` running round it. */
function band(out: { x: number; z: number }[], inner: { x: number; z: number }[], repeat: number): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], n = out.length;
  for (let i = 0; i <= n; i++) {
    const a = inner[i % n], b = out[i % n];
    pos.push(a.x, 0, a.z, b.x, 0, b.z);
    uv.push((i / n) * repeat, 0, (i / n) * repeat, 1);
    if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Painted water: soft streaks that run along the river. */
let waterLook: THREE.CanvasTexture | undefined;
function streaks() {
  if (waterLook) return waterLook;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#35b9f1';
  g.fillRect(0, 0, 256, 256);
  g.lineCap = 'round';
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {
    const x = r() * 256, y = 10 + r() * 236, l = 30 + r() * 70;
    g.strokeStyle = i % 3 ? 'rgba(255,255,255,.34)' : 'rgba(20,130,200,.35)';
    g.lineWidth = 3 + r() * 6;
    for (const dx of [-256, 0, 256]) {
      g.beginPath();
      g.moveTo(x + dx, y);
      g.quadraticCurveTo(x + dx + l / 2, y + 9, x + dx + l, y);
      g.stroke();
    }
  }
  waterLook = new THREE.CanvasTexture(c);
  waterLook.colorSpace = THREE.SRGBColorSpace;
  waterLook.wrapS = waterLook.wrapT = THREE.RepeatWrapping;
  waterLook.anisotropy = 8;
  return waterLook;
}

/** A rubber ring with white stripes, its middle at the water. */
function tube(color: string) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(shared('river-tube', () => new THREE.TorusGeometry(0.44, 0.16, 14, 36).rotateX(Math.PI / 2)), glossy(color)));
  const stripe = shared('river-stripe', () => new THREE.TorusGeometry(0.44, 0.166, 14, 6, PITCH).rotateX(Math.PI / 2));
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(stripe, glossy('#ffffff'));
    m.rotation.y = (i * Math.PI) / 2;
    g.add(m);
  }
  return g;
}

export const lazyRiver: Furnisher = (kit) => {
  const { cx, w } = kit, river = makeRiver(w);
  const half = RIVER.width / 2;
  const mat4 = () => new THREE.Matrix4();

  // ---------- the pool: a rim of coloured blocks, the water, the island ----------
  const still = new Batch();
  const edge = river.edge(half + RIVER.edge / 2, 44);
  edge.forEach((p, i) => {
    const q = edge[(i + 1) % edge.length], long = Math.hypot(q.x - p.x, q.z - p.z) + 0.04;
    still.add(new THREE.BoxGeometry(long, RIVER.rim + (i % 2) * 0.03, RIVER.edge), glossy(RIM[i % 4]), mat4().makeRotationY(-Math.atan2(p.tz, p.tx)).setPosition(cx + p.x, (RIVER.rim + (i % 2) * 0.03) / 2, p.z));
  });
  const sand = river.edge(-half), shape = (pts: { x: number; z: number }[]) => new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, -p.z)));
  const mound = (inset: number, h: number, y: number, color: string) => {
    const g = new THREE.ExtrudeGeometry(shape(river.edge(-half - inset, 60)), { depth: h, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.06, bevelSegments: 2 }).rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, glossy(color, 'soft'));
    m.position.set(cx, y, 0);
    kit.group.add(m);
  };
  mound(0.08, 0.5, 0, '#ffe2a6');
  mound(0.55, 0.12, 0.52, '#8edb72');
  kit.raised.push({ x: cx, z: river.mid, w: (RIVER.a - half) * 1.5 * river.k, d: (RIVER.b - half) * 1.5 * river.k, y: 0.68 });

  const flow = streaks();
  const water = new THREE.Mesh(
    band(river.edge(half + 0.02), sand, Math.round(river.length / 2.4)),
    new THREE.MeshPhysicalMaterial({ map: flow, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08 }),
  );
  water.userData.noShadow = true;
  put(kit, water, cx, RIVER.water, 0);

  // a palm tree, leaning a little
  const px = cx - 0.7 * river.k, pz = river.mid - 0.75 * river.k, trunk = glossy('#b98350', 'soft'), leaf = glossy('#3fb56b', 'soft');
  let top = new THREE.Vector3(px, 0.6, pz);
  for (let i = 0; i < 7; i++) {
    still.add(new THREE.CylinderGeometry(0.13 - i * 0.008, 0.17 - i * 0.008, 0.36, 12), trunk, mat4().makeRotationZ(-0.04 * i).setPosition(top.x, top.y + 0.17, top.z));
    top = top.clone().add(new THREE.Vector3(0.012 * i, 0.33, 0));
  }
  for (let i = 0; i < 8; i++) {
    const turn = (i / 8) * Math.PI * 2;
    for (const [out, droop, size] of [[0.42, 0.15, 1], [1.05, 0.62, 0.8]]) {
      const m = mat4().makeRotationY(turn).multiply(mat4().makeTranslation(out, 0.12 - droop * 0.42, 0)).multiply(mat4().makeRotationZ(-droop)).multiply(mat4().makeScale(0.42 * size, 0.045, 0.16 * size));
      still.add(new THREE.SphereGeometry(1, 12, 8), leaf, mat4().makeTranslation(top.x, top.y, top.z).multiply(m));
    }
  }
  for (const [dx, dz] of [[0.14, 0.05], [-0.1, 0.13], [0, -0.15]]) still.add(new THREE.SphereGeometry(0.1, 12, 10), trunk, mat4().makeTranslation(top.x + dx, top.y - 0.08, top.z + dz));

  // the steps up to the water, with a rail each side
  const { x: sx, z: sz } = river.steps, wood = glossy('#ffd9a8', 'soft'), rail = glossy('#fffdf5');
  const front = Math.max(...edge.map((p) => p.z)) + RIVER.edge / 2;
  still.box(1.5, 0.2, 0.5, cx + sx, 0, front + 0.28, wood);
  still.box(1.5, 0.4, 0.26, cx + sx, 0, front + 0.14, wood);
  for (const s of [-1, 1]) {
    still.add(new THREE.TorusGeometry(0.3, 0.035, 10, 20, Math.PI), rail, mat4().makeRotationY(Math.PI / 2).setPosition(cx + sx + s * 0.78, RIVER.rim + 0.12, front));
    still.add(new THREE.CylinderGeometry(0.035, 0.035, 0.75, 10), rail, mat4().makeTranslation(cx + sx + s * 0.78, 0.36, front + 0.3));
  }
  still.into(kit.group, true);
  for (const [x, z, bw, d] of poolBlocks(river)) kit.solid(cx + x, z, bw, d, false);

  // ---------- tubes ----------
  const float = (t: THREE.Object3D, x: number, z: number, now: number, n: number) => {
    const bob = calm.on() ? 0 : Math.sin(now / 620 + n * 2.1) * 0.018;
    t.position.set(x, RIVER.water + 0.06 + bob, z);
  };
  // empty ones drift round too
  const empty = TUBES.slice(1, 4).map((c) => kit.group.add(tube(c)) && kit.group.children[kit.group.children.length - 1]);
  let places = empty.map((_, i) => ((i + 0.5) * river.length) / empty.length);
  // friends sit in one: it is worked out from where they are
  const theirs: THREE.Group[] = [];
  const mine = tube(TUBES[0]);
  mine.visible = false;
  kit.group.add(mine);

  const drops = makeBurst(kit, {
    count: 70, geo: shared('river-drop', () => new THREE.SphereGeometry(0.5, 8, 6)), gravity: 9, floorY: RIVER.water,
    mat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15, transparent: true, opacity: 0.85 }),
  });
  const splash = (x: number, z: number, big: number) => {
    for (let i = 0; i < some(Math.round(30 * big)); i++) {
      const a = Math.random() * Math.PI * 2, s = rand(0.9, 2);
      drops.emit(x + Math.cos(a) * 0.75, RIVER.water, z + Math.sin(a) * 0.75, Math.cos(a) * s, rand(1.4, 3.2) * big, Math.sin(a) * s, 1, rand(0.03, 0.07), '#c8efff');
    }
  };

  // ---------- the snack boat ----------
  const boat = new THREE.Group(), driver = build(snackBoat.driver.parts, snackBoat.color);
  boat.add(build(snackBoat.hull, snackBoat.color), driver);
  driver.position.set(0.62, 0.36, 0);
  const food = snackBoat.snacks.map((s) => { const g = build(s.parts, snackBoat.color); boat.add(g); return g; });
  boat.scale.setScalar(BOAT.size);
  kit.group.add(boat);
  let visit: Visit = { left: 0, had: false }, eaten: string[] = [];
  const offer = () => {
    food.forEach((g, i) => { g.visible = !eaten.includes(snackBoat.snacks[i].id); });
    kit.choose(visit.left > 0 ? snackBoat.snacks.filter((s) => !eaten.includes(s.id)).map((s) => ({ label: `${s.icon} ${s.name}`, run: () => munch(s) })) : undefined);
  };
  const munch = (s: Snack) => {
    if (visit.left <= 0 || eaten.includes(s.id)) return;
    eaten.push(s.id);
    kit.toast(eat(s.power) ? `Yum! ${s.icon} You get ${POWERS[s.power]} in your next race!` : `Yum! ${s.icon} You already have ${POWERS[s.power]} for your next race.`);
    offer();
  };
  const boatLeaves = () => { visit = { left: 0, had: true }; offer(); };

  // ---------- floating ----------
  let me: Afloat | undefined, busy = false, at: THREE.Vector3 | undefined, time = 0, splashed = 0;
  const eyes = RIVER.water + RIVER.eyes;
  // the river stops now and then, and in you go: `fall` is true from when it stops until it flows again
  let stop: number | undefined, fall = false, since = 0;
  const under = underwater(kit), friend = duck();
  friend.visible = false;
  kit.group.add(friend);
  /** Watch the clock: has the river just stopped, and have you just gone in or come up? */
  const watchRiver = () => {
    const was = stop;
    stop = stopping(Date.now());
    if (stop === undefined || !me) { fall = false; return; }
    const p = whereAmI(), passed = (t: number) => (was ?? 0) < t && stop! >= t;
    // the boat has hold of you, or you have only just got in: you stay dry
    if (was === undefined && stop < 1 && visit.left <= 0 && time - since > 1500) { fall = true; kit.toast('Glug… glug… uh-oh. The river stopped!'); }
    if (!fall) return;
    if (passed(STOP.under)) splash(p.x, p.z, 2);
    if (passed(STOP.up)) { splash(p.x, p.z, 1.6); friend.visible = true; kit.toast('PFFFT! Ha ha! You fell in! And you found a duck.'); }
  };
  const out = { x: cx + sx, z: sz };
  const whereAmI = () => { const p = river.at(me!.s, me!.u); return { x: cx + p.x, z: p.z }; };

  /** You are in the water, in a tube, `s` along the river. */
  const afloat = (s: number, big: number, say: string) => {
    busy = false;
    me = { s, u: 0, v: 0 };
    visit = { left: 0, had: false };
    since = time;
    kit.float({
      step: (dt, wish, jump) => {
        const before = visit.left > 0, m = meet(river.drift(me!, dt * pace(stop), wish), me!, fall ? { left: 0, had: true } : visit, boatAt(Date.now(), river.length), dt, river.length);
        me = m.me;
        visit = m.visit;
        if (!before && visit.left > 0) { eaten = []; offer(); kit.toast(`${snackBoat.driver.name} is here with the snack boat! Pick a snack.`); }
        else if (before && visit.left <= 0) boatLeaves();
        const q = whereAmI();
        const deep = fall ? dip(stop) : 0, wob = fall && !calm.on() ? wobble(stop) : 0;
        if (jump && !deep && time - splashed > 500) { splashed = time; splash(q.x, q.z, 1); }
        return { ...q, y: eyes + (calm.on() ? 0 : Math.sin(time / 620) * 0.012) + Math.sin(time / 55) * 0.02 * wob - deep * (eyes - 0.3) };
      },
      out,
    });
    const p = river.at(s);
    splash(cx + p.x, p.z, big);
    kit.toast(say);
  };
  // a room two floors tall has a tower and a long slide
  const slide = roomHeight(kit.room) > 1 ? riverSlide(kit, river, flow, {
    busy: () => busy, setBusy: (b) => { busy = b; }, land: (s) => afloat(s, 2, 'SPLASH! You landed in a tube. Float round and go again!'),
  }) : undefined;

  kit.use({
    x: cx + sx, z: sz, label: 'hop in a tube', keep: true, reach: 1.6,
    run: () => {
      if (!at || busy) return;
      busy = true;
      const s = river.landing, p = river.at(s);
      kit.ride([at.clone(), new THREE.Vector3(cx + p.x, 1.9, (at.z + p.z) / 2), new THREE.Vector3(cx + p.x, eyes, p.z)], 0.9, () => afloat(s, 1.2, 'Ahhh. The river carries you! Push to steer, jump to splash.'));
    },
  });
  kit.use({
    x: cx + sx, z: front - half, label: 'hop out', keep: true, reach: 1.9, afloat: true,
    run: () => {
      if (!at || !me || busy || (fall && dip(stop) > 0)) return;
      busy = true;
      me = undefined;
      friend.visible = false;
      boatLeaves();
      kit.float();
      kit.ride([at.clone(), new THREE.Vector3((at.x + out.x) / 2, 1.9, (at.z + out.z) / 2), new THREE.Vector3(out.x, 1.6, out.z)], 0.9, () => { busy = false; });
    },
  });

  kit.frame((dt, now, player) => {
    at = player;
    time = now;
    watchRiver();
    under(me && fall ? dip(stop) : 0, now, player, calm.on());
    const run = pace(stop);
    flow.offset.x -= (dt * run * RIVER.speed * Math.round(river.length / 2.4)) / river.length;
    places = apart(places.map((s) => s + RIVER.speed * run * dt), me?.s, river.length);
    const bs = boatAt(Date.now(), river.length), b = river.at(bs, BOAT.lane);
    boat.position.set(cx + b.x, RIVER.water - 0.08 + (calm.on() ? 0 : Math.sin(now / 700) * 0.012), b.z);
    boat.rotation.y = -Math.atan2(b.tz, b.tx);
    driver.rotation.y += ((visit.left > 0 ? Math.PI / 2 : 0) - driver.rotation.y) * Math.min(1, dt * 4); // smiles at you
    if (visit.left <= 0 && eaten.length && (!me || Math.abs(ahead(me.s, bs, river.length)) > 3)) { eaten = []; offer(); }
    empty.forEach((t, i) => {
      const room = Math.max(0, 1 - Math.max(0, Math.abs(ahead(places[i], bs, river.length)) - 1.1) / 1.2), lane = i % 2 ? 0.3 : -0.3;
      const p = river.at(places[i], lane + (BOAT.beside - lane) * room * room * (3 - 2 * room)); // out of the boat's way
      float(t, cx + p.x, p.z, now, i + 1);
    });
    mine.visible = !!me || !!slide?.riding();
    if (!me) mine.position.set(player.x, player.y - SLIDE.eyes + 0.2, player.z); // whooshing down in it
    if (me) {
      const p = whereAmI(), r = river.at(me.s), wob = fall && !calm.on() ? wobble(stop) : 0;
      float(mine, p.x, p.z, now, 0);
      mine.rotation.x = Math.sin(now / 90) * 0.13 * wob + (fall ? dip(stop) * 0.5 : 0);
      friend.position.set(p.x + r.tx * 0.46, mine.position.y + 0.13, p.z + r.tz * 0.46);
      friend.rotation.y = -Math.atan2(r.tz, r.tx) + Math.PI; // it looks at you
    }
    let n = 0;
    for (const f of kit.friends?.() ?? []) {
      const sliding = !!slide && f.at.y > 0.3 && f.at.y < SLIDE.deck - 0.4;
      if ((f.at.y > -0.15 && !sliding) || river.nearest(f.at.x - cx, f.at.z).far > half) continue; // on their feet, or somewhere else
      theirs[n] ??= kit.group.add(tube(TUBES[(n + 1) % TUBES.length])) && (kit.group.children[kit.group.children.length - 1] as THREE.Group);
      theirs[n].visible = true;
      if (sliding) theirs[n].position.set(f.at.x, f.at.y + 1.8 - SLIDE.eyes, f.at.z);
      else float(theirs[n], f.at.x, f.at.z, now, n + 5);
      n++;
    }
    for (; n < theirs.length; n++) theirs[n].visible = false;
  });
};
