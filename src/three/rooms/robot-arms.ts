import * as THREE from 'three';
import type { RoomKit } from './kit';
import { glossy } from '../style';
import type { Kind } from '../../avatar/catalog';

/**
 * The Doodle Make robot arms. Two jointed arms hang from rails in the TOP THIRD of the room
 * (rails at y 3.85; the room is 4 high). One takes your old item off, carries it to the machine;
 * the other fetches the new item from the machine's tray and puts it on.
 * Each arm is two bones solved with simple two-bone inverse kinematics.
 */
export type ArmsJob = {
  kind: Kind;
  oldColor: string;
  newColor: string;
  /** Called when the old item comes off (show the body in underwear). */
  undress(): void;
  /** Called when the new item goes on. */
  dress(): void;
};

const RAIL_Y = 3.85;
const BONE = 1.9; // each of the two bones
const BODY_Y: Record<Kind, number> = { top: 1.25, bottom: 0.8, hair: 1.95 }; // where on the mannequin the claws reach
const TOTAL = 5; // seconds for the whole dressing

type Key = [number, THREE.Vector3];
const ease = (x: number) => x * x * (3 - 2 * x);

function along(keys: Key[], t: number, out: THREE.Vector3) {
  if (t <= keys[0][0]) return out.copy(keys[0][1]);
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, a] = keys[i - 1];
      const [t1, b] = keys[i];
      return out.lerpVectors(a, b, ease((t - t0) / (t1 - t0)));
    }
  }
  return out.copy(keys[keys.length - 1][1]);
}

export function createRobotArms(
  kit: RoomKit,
  spot: { x: number; z: number },
  /** Where each machine's tray is (the claws reach there). */
  trays: Record<Kind, THREE.Vector3>,
) {
  const metal = glossy('#c9d3e6', 'soft');
  const dark = glossy('#3a3560', 'soft');
  const claw = glossy('#ffd23f', 'soft');

  // two long rails across the top of the room
  const railZ = [-0.8, 0.8];
  for (const z of railZ) kit.box(kit.w - 2, 0.12, 0.14, kit.cx, RAIL_Y + 0.02, z, dark);

  const makeArm = (rz: number) => {
    const g = new THREE.Group();
    const slider = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.4), dark);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 1), metal);
    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 1), metal);
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8), claw);
    const hand = new THREE.Group();
    hand.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.12), claw));
    for (const s of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.1), claw);
      f.position.set(s * 0.15, -0.14, 0);
      hand.add(f);
    }
    for (const m of [slider, upper, lower, elbow, hand]) { m.castShadow = true; g.add(m); }
    kit.group.add(g);
    return { rz, slider, upper, lower, elbow, hand, base: new THREE.Vector3(), tip: new THREE.Vector3() };
  };
  type Arm = ReturnType<typeof makeArm>;
  const A = makeArm(railZ[0]);
  const B = makeArm(railZ[1]);

  const limb = (m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) => {
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.lookAt(b);
    m.scale.z = Math.max(a.distanceTo(b), 0.01);
  };

  /** Put an arm's claw at `target` (its base slides along the rail to sit above it). */
  const pose = (arm: Arm, target: THREE.Vector3) => {
    arm.base.set(target.x, RAIL_Y - 0.1, arm.rz);
    const to = target.clone().sub(arm.base);
    const reach = Math.min(to.length(), BONE * 2 - 0.02);
    const dir = to.normalize();
    arm.tip.copy(arm.base).addScaledVector(dir, reach);
    const h = Math.sqrt(Math.max(BONE * BONE - (reach / 2) ** 2, 0));
    const bulge = new THREE.Vector3(0, 1, 0).addScaledVector(dir, -dir.y);
    if (bulge.lengthSq() < 1e-4) bulge.set(1, 0, 0);
    bulge.normalize();
    const mid = arm.base.clone().addScaledVector(dir, reach / 2).addScaledVector(bulge, h);
    arm.slider.position.set(arm.base.x, RAIL_Y - 0.02, arm.rz);
    limb(arm.upper, arm.base, mid);
    limb(arm.lower, mid, arm.tip);
    arm.elbow.position.copy(mid);
    arm.hand.position.copy(arm.tip);
  };

  const rest = (arm: Arm) => new THREE.Vector3(spot.x + (arm === A ? -1.4 : 1.4), 3.0, arm.rz);
  const tmp = new THREE.Vector3();

  // the garment the claws carry: a little colored cloth block
  const garment = (hand: THREE.Group) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.34, 0.1), glossy('#ffffff', 'soft').clone()); // own material: glossy() shares them, and we recolor this one
    m.position.y = -0.3;
    m.visible = false;
    hand.add(m);
    return m;
  };
  const gA = garment(A.hand);
  const gB = garment(B.hand);

  let job: ArmsJob | undefined;
  let t = 0;
  let resolve: (() => void) | undefined;
  let events: [number, () => void][] = [];
  let keysA: Key[] = [];
  let keysB: Key[] = [];

  const setColor = (m: THREE.Mesh, c: string) => ((m.material as THREE.MeshStandardMaterial | THREE.MeshToonMaterial).color.set(c));

  kit.frame((dt, now) => {
    if (!job) {
      // idle: sway gently up in the ceiling
      for (const arm of [A, B]) {
        const r = rest(arm);
        pose(arm, r.add(tmp.set(Math.sin(now / 900 + arm.rz) * 0.25, Math.sin(now / 700) * 0.08, 0)));
      }
      return;
    }
    t += dt;
    pose(A, along(keysA, t, tmp.set(0, 0, 0)).clone());
    pose(B, along(keysB, t, tmp.set(0, 0, 0)).clone());
    while (events.length && events[0][0] <= t) events.shift()![1]();
    if (t >= TOTAL) {
      const done = resolve;
      job = undefined;
      resolve = undefined;
      done?.();
    }
  });

  return {
    busy: () => job !== undefined,
    run(next: ArmsJob): Promise<void> {
      if (job) return Promise.resolve();
      job = next;
      t = 0;
      const body = new THREE.Vector3(spot.x - 0.4, BODY_Y[next.kind], 0);
      const bodyA = body.clone().setZ(-0.3);
      const bodyB = body.clone().setZ(0.3);
      const tray = trays[next.kind];
      const trayA = tray.clone().setY(1.5);
      const trayB = tray.clone().setY(1.0);
      keysA = [[0, rest(A)], [1.0, bodyA], [1.4, bodyA], [2.6, trayA], [3.0, trayA], [4.4, rest(A)]];
      keysB = [[0, rest(B)], [1.4, rest(B)], [2.4, trayB], [2.7, trayB], [3.9, bodyB], [4.2, bodyB], [5.0, rest(B)]];
      events = [
        [1.4, () => { job?.undress(); if (job) setColor(gA, job.oldColor); gA.visible = true; }],
        [2.4, () => { if (job) setColor(gB, job.newColor); gB.visible = true; }],
        [3.0, () => { gA.visible = false; }],
        [3.9, () => { job?.dress(); gB.visible = false; }],
      ];
      return new Promise<void>((r) => { resolve = r; });
    },
  };
}
