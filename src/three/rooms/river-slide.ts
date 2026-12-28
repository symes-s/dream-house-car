import * as THREE from 'three';
import type { RoomKit } from './kit';
import { calm } from '../../calm';
import { roomHeight } from '../floors.ts';
import { realRoomKey } from '../../rooms-known.ts';
import { Batch } from '../finish';
import { glossy } from '../style';
import { makeWater } from '../water';
import { sound } from '../../sound/sound';
import { SLIDE, makeSlide } from '../slide.ts';
import type { River } from '../river.ts';
import { loft, shared, sided } from './_lbw-util';

/**
 * The tower and the long slide into the Lazy River (decision 0035). Its shape is in ../slide.ts.
 * `land` puts you in a tube on the river.
 */
export type SlideKit = { riding: () => boolean };

/** Somebody has just gone into the slide on the floor above: the river room carries them on down when it is built. */
let fromAbove = false;

export function riverSlide(kit: RoomKit, river: River, hooks: { busy: () => boolean; setBusy: (b: boolean) => void; land: (s: number) => void }): SlideKit {
  const { cx, w } = kit, slide = makeSlide(w, river), { tower } = slide, still = new Batch(), mat4 = () => new THREE.Matrix4();
  const arriving = fromAbove;
  fromAbove = false;
  const v = (p: { x: number; y: number; z: number }) => new THREE.Vector3(cx + p.x, p.y, p.z);

  // ---------- the tower ----------
  const wood = glossy('#ffd9a8', 'soft'), post = glossy('#8ecbff'), rail = glossy('#fffdf5'), D = SLIDE.deck;
  const x0 = tower.x - tower.w / 2, x1 = tower.x + tower.w / 2, z0 = tower.z - tower.d / 2, z1 = tower.z + tower.d / 2;
  const pole = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) => {
    const d = b.clone().sub(a), long = d.length();
    still.add(new THREE.CylinderGeometry(r, r, long, 12), m, mat4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
  };
  const at = (x: number, y: number, z: number) => new THREE.Vector3(cx + x, y, z);
  for (const x of [x0 + 0.08, x1 - 0.08]) for (const z of [z0 + 0.08, z1 - 0.08]) pole(at(x, 0, z), at(x, D + 1, z), 0.08, post);
  for (let i = 0; i < 5; i++) still.box(tower.w / 5 - 0.02, 0.12, tower.d, cx + x0 + (i + 0.5) * (tower.w / 5), D - 0.12, tower.z, wood);
  for (const y of [1.6, 3.2]) { pole(at(x0 + 0.08, y, z1 - 0.08), at(x1 - 0.08, y, z1 - 0.08), 0.045, post); pole(at(x1 - 0.08, y, z0 + 0.08), at(x1 - 0.08, y, z1 - 0.08), 0.045, post); }
  // a rail along the front, with a gap for the ladder; the slide leaves by the open side
  const gap = tower.ladder + 0.36;
  for (const y of [0.5, 0.95]) pole(at(gap, D + y, z1 - 0.08), at(x1 - 0.08, D + y, z1 - 0.08), 0.045, rail);
  pole(at(gap, D, z1 - 0.08), at(gap, D + 0.97, z1 - 0.08), 0.045, rail);
  // the rope ladder
  const rope = glossy('#d9a066', 'soft'), lz = z1 + 0.06;
  for (const s of [-0.26, 0.26]) pole(at(tower.ladder + s, 0.05, lz), at(tower.ladder + s, D + 0.9, lz), 0.03, rope);
  for (let i = 0; i < 14; i++) pole(at(tower.ladder - 0.26, 0.3 + i * 0.35, lz), at(tower.ladder + 0.26, 0.3 + i * 0.35, lz), 0.035, glossy(['#ff6fa5', '#ffd23f', '#7bdcb5'][i % 3]));
  // flags on top
  for (const [i, x] of [x0 + 0.08, x1 - 0.08].entries()) {
    pole(at(x, D + 1, z1 - 0.08), at(x, D + 1.9, z1 - 0.08), 0.025, rail);
    still.add(new THREE.ConeGeometry(0.17, 0.42, 3).rotateZ(-Math.PI / 2).scale(1, 1, 0.15), glossy(i ? '#ffd23f' : '#ff5a5f'), mat4().makeTranslation(cx + x + 0.23, D + 1.72, z1 - 0.08));
  }

  // ---------- the slide ----------
  const pts = Array.from({ length: 121 }, (_, i) => v(slide.at((i / 120) * slide.long)));
  const curve = new THREE.CatmullRomCurve3(pts), segs = 220, H = SLIDE.half;
  curve.arcLengthDivisions = 600;
  const cup: [number, number][] = Array.from({ length: 11 }, (_, i) => { const a = (i / 10 - 0.5) * Math.PI; return [Math.sin(a) * H, (1 - Math.cos(a)) * SLIDE.side]; });
  const chute = new THREE.Mesh(loft(curve, cup, segs), sided('#ff6fa5'));
  kit.group.add(chute);
  const rim = (s: number): [number, number][] => Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return [s * H + Math.cos(a) * 0.055, SLIDE.side + Math.sin(a) * 0.055]; });
  for (const s of [-1, 1]) kit.group.add(new THREE.Mesh(loft(curve, rim(s), segs), sided('#ffd23f')));
  for (const d of [0, slide.long]) { // round ends on the rails
    const p = slide.at(d), q = slide.at(d ? d - 0.1 : 0.1), l = Math.hypot(q.x - p.x, q.z - p.z);
    for (const k of [-H, H]) still.add(new THREE.SphereGeometry(0.075, 12, 10), glossy('#ffd23f'), mat4().makeTranslation(cx + p.x + ((q.z - p.z) / l) * k, p.y + SLIDE.side, p.z - ((q.x - p.x) / l) * k));
  }
  const stream = makeWater({ long: slide.long, across: 0.62, ripple: 0.6, side: THREE.DoubleSide });
  const wet = new THREE.Mesh(loft(curve, [[-0.3, 0.085], [0, 0.045], [0.3, 0.085]], segs, curve.getLength()), stream.material);
  wet.userData.noShadow = true;
  kit.group.add(wet);
  // poles on the island hold it up
  for (let d = 5; d < slide.long - 1; d += 4.1) {
    const p = slide.at(d), q = river.at(river.nearest(p.x, p.z).s, -1.2);
    pole(at(q.x, 0.55, q.z), at(q.x, p.y - 0.14, q.z), 0.06, post);
    pole(at(q.x, p.y - 0.14, q.z), at(p.x, p.y - 0.07, p.z), 0.05, post);
  }
  still.into(kit.group, true);
  kit.solid(cx + tower.x, tower.z, tower.w, tower.d);
  const sign = kit.label('Long slide!', 1.15);
  sign.position.set(cx + tower.ladder + 0.92, 2.35, z1 + 0.05);
  kit.group.add(sign);

  // ---------- up, and down ----------
  const eyes = D + 1.6, foot = tower.foot;
  let me: THREE.Vector3 | undefined, down = false, stand = { x: 0, z: 0 };
  const whoosh = (from: THREE.Vector3) => {
    if (down) return;
    down = true;
    hooks.setBusy(true);
    kit.choose();
    kit.float();
    const { path, seconds, s } = slide.way(calm.on() ? SLIDE.calm : SLIDE.seconds), way = path.map(v);
    const go = () => kit.ride(way, seconds, () => { down = false; hooks.land(s); });
    if (from.distanceTo(way[0]) > 0.05) kit.ride([from.clone(), way[0]], 0.5, go);
    else go();
    kit.toast('Wheeeee!');
  };
  const climbDown = () => {
    if (hooks.busy() || !me) return;
    hooks.setBusy(true);
    kit.choose();
    kit.float();
    kit.ride([me.clone(), at(tower.ladder, eyes, z1 + 0.45), at(tower.ladder, 3.4, z1 + 0.5), at(foot.x, 1.6, foot.z)], 2, () => hooks.setBusy(false));
  };
  const top = () => {
    hooks.setBusy(false);
    stand = { x: tower.x, z: tower.z };
    kit.float({
      step: (dt, wish) => { // a few steps about on the deck, never off it
        stand.x = Math.max(x0 + 0.4, Math.min(x1 - 0.3, stand.x + wish.x * 1.6 * dt));
        stand.z = Math.max(z0 + 0.4, Math.min(z1 - 0.4, stand.z + wish.z * 1.6 * dt));
        return { x: cx + stand.x, y: eyes, z: stand.z };
      },
      out: { x: cx + foot.x, z: foot.z },
    });
    kit.choose([{ label: '🛝 Whoosh down!', run: () => { if (!hooks.busy() && me) whoosh(me); } }, { label: '🪜 Climb back down', run: climbDown }]);
  };
  kit.use({
    x: cx + foot.x, z: foot.z, label: 'climb up to the long slide', keep: true, reach: 1.3,
    run: () => {
      if (hooks.busy() || !me) return;
      hooks.setBusy(true);
      kit.ride([me.clone(), at(tower.ladder, 1.7, z1 + 0.5), at(tower.ladder, 3.4, z1 + 0.5), at(tower.ladder, eyes, z1 + 0.45), at(tower.x, eyes, tower.z)], calm.on() ? 3.4 : 2.6, top);
    },
  });

  let first = true;
  kit.frame((dt, _now, player) => {
    me = player;
    stream.flow(dt, dt * 2.6);
    if (down) sound.water(1, 1);
    if (first && arriving) whoosh(v({ ...slide.at(0), y: slide.at(0).y + SLIDE.eyes }));
    first = false;
  });
  return { riding: () => down };
}

/** The way in from the floor above, on the balcony of a room that has a long slide. */
export function slideMouth(kit: RoomKit) {
  const { cx, w, room, floors } = kit, below = floors.rooms.find((r) => room.id === `void-${floors.current}-${r.id}`);
  if (!below || realRoomKey(below.id, below.name) !== 'lazyRiver' || roomHeight(below) < 2 || (below.floor ?? 0) !== floors.current - 1) return;
  const x = cx - w / 2 + 1.25, z = -w / 2 + 2.6, still = new Batch(), m = () => new THREE.Matrix4();
  // a big pipe that goes down through the floor
  const pipe = new THREE.CatmullRomCurve3([new THREE.Vector3(x, 1.15, z), new THREE.Vector3(x, 1.05, z - 0.5), new THREE.Vector3(x, 0.5, z - 1), new THREE.Vector3(x, -0.9, z - 1.25)]);
  kit.group.add(new THREE.Mesh(loft(pipe, Array.from({ length: 21 }, (_, i): [number, number] => [Math.cos((i / 20) * Math.PI * 2) * 0.72, Math.sin((i / 20) * Math.PI * 2) * 0.72]), 24), sided('#ff6fa5')));
  still.add(shared('mouth-ring', () => new THREE.TorusGeometry(0.76, 0.11, 14, 40)), glossy('#ffd23f'), m().makeTranslation(x, 1.15, z));
  for (const s of [-1, 1]) still.add(new THREE.CylinderGeometry(0.07, 0.09, 1.1, 12), glossy('#8ecbff'), m().makeTranslation(x + s * 0.78, 0.55, z));
  still.box(1.3, 0.22, 0.45, x, 0, z + 0.3, glossy('#ffd9a8', 'soft'));
  still.into(kit.group, true);
  kit.solid(x, z - 0.6, 1.7, 1.8);
  const sign = kit.label('Long slide!', 1.5);
  sign.position.set(x, 2.35, z + 0.05);
  kit.group.add(sign);
  let me: THREE.Vector3 | undefined, gone = false;
  kit.frame((_dt, _now, player) => { me = player; });
  kit.use({
    x, z: z + 0.95, label: `whoosh down to the ${below.name}`, keep: true, reach: 1.5,
    run: () => {
      if (!me || gone) return;
      gone = true;
      kit.ride([me.clone(), new THREE.Vector3(x, 1.45, z + 0.2), new THREE.Vector3(x, 1.2, z - 0.5), new THREE.Vector3(x, 0.45, z - 1.05)], 0.9, () => {
        fromAbove = true;
        floors.go(floors.current - 1);
        fromAbove = false;
      });
    },
  });
}
