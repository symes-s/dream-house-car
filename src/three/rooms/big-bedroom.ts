import * as THREE from 'three';
import type { Furnisher } from './kit';
import { glossy } from '../style';
import { cyl, loft, rand, sided, sphere } from './_lbw-util';

/**
 * Big Bedroom: "A bunk bed with a slide that goes down from the top bunk" and
 * "the slide lands in the little ball pit".
 * Climb the ladder, walk to the end of the top bunk, whoosh down the slide, SPLASH into the balls.
 */
export const bigBedroom: Furnisher = (kit) => {
  const { cx, w } = kit;
  const half = w / 2;

  // ---------- the bunk bed (north-west corner) ----------
  const bx = cx - 3.85;
  const bz = -4.8;
  const BL = 2.1; // length (x)
  const BW = 1.1; // width (z)
  const TOP = 2.07; // top of the upper mattress
  const wood = glossy('#e8a15a');
  const woodDark = glossy('#c97f3a');
  const sheet = glossy('#8ecbff', 'soft');
  const blanket1 = glossy('#ff8fb1', 'soft');
  const blanket2 = glossy('#ffd23f', 'soft');
  const pillow = glossy('#ffffff', 'soft');

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) kit.box(0.14, 2.75, 0.14, bx + sx * (BL / 2 - 0.07), 0, bz + sz * (BW / 2 - 0.07), woodDark);
  }
  // lower bunk
  kit.box(BL, 0.12, BW, bx, 0.35, bz, wood);
  kit.box(BL - 0.1, 0.2, BW - 0.1, bx, 0.47, bz, sheet);
  kit.box(1.2, 0.08, BW - 0.14, bx + 0.4, 0.67, bz, blanket1);
  kit.box(0.5, 0.13, 0.7, bx - 0.7, 0.67, bz, pillow);
  // upper bunk
  kit.box(BL, 0.12, BW, bx, 1.75, bz, wood);
  kit.box(BL - 0.1, 0.2, BW - 0.1, bx, 1.87, bz, sheet);
  kit.box(1.2, 0.08, BW - 0.14, bx + 0.4, 2.07, bz, blanket2);
  kit.box(0.5, 0.13, 0.7, bx - 0.7, 2.07, bz, pillow);
  // guard rails on the top bunk (open at the ladder and at the slide)
  kit.box(BL, 0.24, 0.07, bx, 2.1, bz - BW / 2 + 0.04, wood);
  kit.box(BL, 0.07, 0.07, bx, 2.5, bz - BW / 2 + 0.04, woodDark);
  kit.box(0.07, 0.24, BW, bx - BL / 2 + 0.04, 2.1, bz, wood);
  kit.box(0.07, 0.07, BW, bx - BL / 2 + 0.04, 2.5, bz, woodDark);
  kit.box(0.8, 0.24, 0.07, bx + 0.6, 2.1, bz + BW / 2 - 0.04, wood);
  kit.box(0.8, 0.07, 0.07, bx + 0.6, 2.5, bz + BW / 2 - 0.04, woodDark);
  // a teddy waiting up there
  {
    const fur = glossy('#c68a54', 'soft');
    const tx = bx - 0.1;
    const tz = bz - 0.3;
    sphere(kit, 0.14, fur, tx, TOP + 0.14, tz);
    sphere(kit, 0.1, fur, tx, TOP + 0.34, tz);
    sphere(kit, 0.04, fur, tx - 0.07, TOP + 0.42, tz);
    sphere(kit, 0.04, fur, tx + 0.07, TOP + 0.42, tz);
    sphere(kit, 0.025, glossy('#2b3550'), tx, TOP + 0.33, tz + 0.09);
  }
  kit.solid(bx, bz, BL, BW);

  // the ladder on the south side
  const ux = bx - 0.6;
  const lz = bz + BW / 2 + 0.07;
  kit.box(0.07, 2.1, 0.07, ux - 0.22, 0, lz, woodDark);
  kit.box(0.07, 2.1, 0.07, ux + 0.22, 0, lz, woodDark);
  for (let k = 0; k < 6; k++) {
    const r = cyl(kit, 0.032, 0.5, wood, ux, 0.3 + k * 0.3, lz, 8);
    r.rotation.z = Math.PI / 2;
  }

  // ---------- the slide ----------
  const pts = ([
    [-2.75, 2.0, -4.8], [-1.9, 1.85, -4.6], [-1.0, 1.6, -4.0], [-0.35, 1.3, -3.2],
    [0.55, 1.0, -2.55], [1.5, 0.82, -2.75], [2.2, 0.62, -3.2],
  ] as const).map(([x, y, z]) => new THREE.Vector3(cx + x, y, z));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  kit.group.add(new THREE.Mesh(
    loft(curve, [[-0.56, 0.34], [-0.5, 0.34], [-0.46, 0.07], [-0.38, 0], [0.38, 0], [0.46, 0.07], [0.5, 0.34], [0.56, 0.34]], 48),
    sided('#ff6b6b'),
  ));
  kit.group.add(new THREE.Mesh(loft(curve, [[-0.4, 0.02], [0.4, 0.02]], 48), sided('#ffd23f')));
  for (const t of [0.3, 0.55, 0.78, 0.96]) {
    const p = curve.getPointAt(t);
    cyl(kit, 0.05, p.y - 0.1, glossy('#fffdf5', 'soft'), p.x, 0, p.z, 8);
  }

  // ---------- the little ball pit ----------
  const px = cx + 2.0;
  const pz = -3.2;
  const PS = 3.4;
  const wallCols = ['#ff6fa5', '#3ec6f0', '#ffd23f', '#7bdcb5'];
  kit.box(PS, 0.08, PS, px, 0, pz, glossy('#3a8ee6', 'soft'));
  kit.box(PS + 0.3, 0.6, 0.3, px, 0, pz - PS / 2, glossy(wallCols[0], 'soft'));
  kit.box(PS + 0.3, 0.6, 0.3, px, 0, pz + PS / 2, glossy(wallCols[1], 'soft'));
  kit.box(0.3, 0.6, PS, px - PS / 2, 0, pz, glossy(wallCols[2], 'soft'));
  kit.box(0.3, 0.6, PS, px + PS / 2, 0, pz, glossy(wallCols[3], 'soft'));

  const BALLS = 380;
  const R = 0.15;
  const inner = PS / 2 - 0.35;
  const ballPal = ['#ff4d4d', '#ff9f1c', '#ffd93d', '#52d681', '#3ec6f0', '#8a6cff', '#ff6fa5'];
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(R, 12, 8), glossy('#ffffff'), BALLS);
  balls.frustumCulled = false;
  const hx = new Float32Array(BALLS), hy = new Float32Array(BALLS), hz = new Float32Array(BALLS);
  const ox = new Float32Array(BALLS), oy = new Float32Array(BALLS), oz = new Float32Array(BALLS);
  const vx = new Float32Array(BALLS), vy = new Float32Array(BALLS), vz = new Float32Array(BALLS);
  const awake = new Uint8Array(BALLS);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < BALLS; i++) {
    hx[i] = px + rand(-inner, inner);
    hz[i] = pz + rand(-inner, inner);
    hy[i] = 0.08 + R + Math.random() * 0.3;
    dummy.position.set(hx[i], hy[i], hz[i]);
    dummy.updateMatrix();
    balls.setMatrixAt(i, dummy.matrix);
    balls.setColorAt(i, tint.set(ballPal[i % ballPal.length]));
  }
  kit.group.add(balls);

  /** Balls near (x, z) pop up and scatter, then settle back. */
  const splash = (x: number, z: number, power: number) => {
    const reach = 1.5;
    for (let i = 0; i < BALLS; i++) {
      const dx = hx[i] + ox[i] - x;
      const dz = hz[i] + oz[i] - z;
      const d = Math.hypot(dx, dz);
      if (d > reach) continue;
      const s = (1 - d / reach) * power;
      vy[i] = (2 + Math.random() * 3.5) * s + 0.5;
      const k = (2.4 * s) / (d + 0.2);
      vx[i] = dx * k + rand(-0.5, 0.5);
      vz[i] = dz * k + rand(-0.5, 0.5);
      awake[i] = 1;
    }
  };

  // ---------- the room around them ----------
  // a round rug, a dresser with a lamp, a toy chest, and glow-in-the-dark stars on the ceiling
  cyl(kit, 1.6, 0.03, glossy('#ffd9ec', 'soft'), cx - 1.2, 0.04, 2.8, 36);
  cyl(kit, 1.1, 0.03, glossy('#fff0a8', 'soft'), cx - 1.2, 0.07, 2.8, 36);
  {
    const dz = half - 0.5;
    const dxp = cx - 3.2;
    kit.box(2.0, 0.9, 0.7, dxp, 0, dz, glossy('#9b7cf0'));
    for (let r = 0; r < 3; r++) {
      kit.box(1.8, 0.24, 0.05, dxp, 0.1 + r * 0.28, dz - 0.36, glossy('#c9b6ff'));
      sphere(kit, 0.05, glossy('#ffd23f'), dxp, 0.22 + r * 0.28, dz - 0.4);
    }
    cyl(kit, 0.12, 0.08, glossy('#fffdf5', 'soft'), dxp + 0.6, 0.9, dz, 14);
    cyl(kit, 0.04, 0.3, glossy('#fffdf5', 'soft'), dxp + 0.6, 0.98, dz, 8);
    cyl(kit, 0.2, 0.28, glossy('#fff2b0', 'glow'), dxp + 0.6, 1.25, dz, 16, 0.12);
    kit.solid(dxp, dz, 2.0, 0.7);
    // a toy chest
    const tcx = cx + 0.4;
    kit.box(1.1, 0.6, 0.7, tcx, 0, dz, glossy('#3ec6f0'));
    kit.box(1.2, 0.12, 0.8, tcx, 0.6, dz, glossy('#ffd23f'));
    sphere(kit, 0.18, glossy('#ff6fa5'), tcx - 0.2, 0.86, dz);
    kit.solid(tcx, dz, 1.2, 0.8);
  }
  {
    const stars = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.1), glossy('#fff6a8', 'glow'), 32);
    stars.userData.noShadow = true;
    const d = new THREE.Object3D();
    for (let i = 0; i < 32; i++) {
      d.position.set(cx + rand(-half + 0.5, half - 0.5), 3.96, rand(-half + 0.5, half - 0.5));
      d.rotation.set(rand(0, 3), rand(0, 3), 0);
      d.scale.set(1, 1, 0.3).multiplyScalar(rand(0.6, 1.3));
      d.updateMatrix();
      stars.setMatrixAt(i, d.matrix);
    }
    kit.group.add(stars);
  }

  // ---------- doing things ----------
  let pl: THREE.Vector3 | undefined;
  let onTop = false;
  let busy = false;
  let inPit = false;
  let told = false;

  const inBunk = (p: THREE.Vector3) => Math.abs(p.x - bx) < BL / 2 + 0.1 && Math.abs(p.z - bz) < BW / 2 + 0.15;
  const inPitArea = (p: THREE.Vector3) => Math.abs(p.x - px) < PS / 2 - 0.1 && Math.abs(p.z - pz) < PS / 2 - 0.1;

  kit.frame((dt, _now, player) => {
    pl = player;
    // never stay lifted once you walk off the bunk
    if (onTop && !busy && !inBunk(player)) {
      onTop = false;
      kit.lift(0);
    }
    // wading into the ball pit makes the balls wobble a little
    if (!busy) {
      const nowIn = inPitArea(player);
      if (nowIn && !inPit) {
        splash(player.x, player.z, 0.45);
        if (!told) { told = true; kit.toast('Squish! So many balls!'); }
      }
      inPit = nowIn;
    }
    // balls flying and settling
    let dirty = false;
    for (let i = 0; i < BALLS; i++) {
      if (!awake[i]) continue;
      dirty = true;
      vy[i] -= 14 * dt;
      oy[i] += vy[i] * dt;
      ox[i] += vx[i] * dt;
      oz[i] += vz[i] * dt;
      const wx = hx[i] + ox[i];
      const wz = hz[i] + oz[i];
      if (Math.abs(wx - px) > inner) { ox[i] = px + Math.sign(wx - px) * inner - hx[i]; vx[i] *= -0.3; }
      if (Math.abs(wz - pz) > inner) { oz[i] = pz + Math.sign(wz - pz) * inner - hz[i]; vz[i] *= -0.3; }
      if (oy[i] <= 0 && vy[i] < 0) {
        oy[i] = 0;
        vy[i] *= -0.35;
        vx[i] *= 0.6;
        vz[i] *= 0.6;
        if (vy[i] < 0.7) {
          vy[i] = 0;
          vx[i] = 0;
          vz[i] = 0;
          // drift back toward its spot, then sleep
          ox[i] *= 0.9;
          oz[i] *= 0.9;
          if (Math.abs(ox[i]) + Math.abs(oz[i]) < 0.02) { ox[i] = 0; oz[i] = 0; awake[i] = 0; }
        }
      }
      dummy.position.set(hx[i] + ox[i], hy[i] + oy[i], hz[i] + oz[i]);
      dummy.updateMatrix();
      balls.setMatrixAt(i, dummy.matrix);
    }
    if (dirty) balls.instanceMatrix.needsUpdate = true;
  });

  kit.use({
    x: ux, z: bz + BW / 2 + 1.0, label: 'climb to the top bunk', keep: true, reach: 1.5,
    run: () => {
      if (!pl || busy) return;
      if (onTop) { kit.toast('You are already up here! Walk to the slide.'); return; }
      busy = true;
      kit.ride(
        [pl.clone(), new THREE.Vector3(ux, 1.9, bz + BW / 2 + 0.55), new THREE.Vector3(ux, 2.8, bz + 0.45), new THREE.Vector3(ux, 1.6 + 2.05, bz)],
        1.7,
        () => {
          busy = false;
          onTop = true;
          kit.lift(2.05);
          kit.toast('You made it to the top bunk! Walk to the slide and press the button.');
        },
      );
    },
  });

  kit.use({
    x: bx + 0.55, z: bz, label: 'go down the slide', keep: true, reach: 1.4,
    run: () => {
      if (!pl || busy) return;
      if (!onTop) { kit.toast('Climb the ladder to the top bunk first!'); return; }
      busy = true;
      const path: THREE.Vector3[] = [pl.clone()];
      const n = 30;
      for (let i = 0; i <= n; i++) {
        const p = curve.getPointAt(i / n);
        path.push(new THREE.Vector3(p.x, p.y + 0.85, p.z));
      }
      path.push(new THREE.Vector3(px, 1.6, pz));
      kit.ride(path, 3.4, () => {
        busy = false;
        onTop = false;
        inPit = true;
        kit.lift(0);
        splash(px, pz, 1.5);
        splash(px + 0.2, pz - 0.2, 1);
        kit.toast('WHEEEE! SPLASH into the balls!');
      });
    },
  });

};
