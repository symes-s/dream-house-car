import * as THREE from 'three';
import type { Furnisher } from './kit';
import { glossy } from '../style';
import { cyl, makeBurst, mesh, put, rand, sphere } from './_lbw-util';

/**
 * Kids Lounge: "A trampoline floor!" (top of the tower).
 * A big springy mat floor to bounce on, beanbags and a couch, a skyline window, and a
 * "how high can you go?" wall: bounce high enough to reach the star and confetti falls!
 */
export const kidsLounge: Furnisher = (kit) => {
  const { cx, w } = kit;
  const half = w / 2;
  const S = Math.max(2.4, Math.min(6.6, w - 4.4)); // the mat floor is S x S, in the middle
  const cell = S / 4;
  const POWER = 1.2; // ~2.2 m up: nearly to the ceiling, never through it

  // ---------- the trampoline floor ----------
  const matColors = ['#ff6fa5', '#3ec6f0', '#ffd23f'];
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const mat = glossy(matColors[(i + j) % 3], 'soft');
      kit.box(cell - 0.05, 0.12, cell - 0.05, cx - S / 2 + cell * (i + 0.5), 0.03, -S / 2 + cell * (j + 0.5), mat);
    }
  }
  // a dark frame under the mats and soft padded edges (gaps left at the doorway and the east door strip)
  kit.box(S + 0.1, 0.06, S + 0.1, cx, 0, 0, glossy('#2d3a7a', 'soft'));
  const pad = glossy('#3f55e0', 'soft');
  const padStripe = glossy('#ffffff', 'soft');
  const pe = S / 2 + 0.22;
  for (const sgn of [-1, 1]) {
    kit.box(S + 0.9, 0.34, 0.44, cx, 0, sgn * pe, pad);
    kit.box(S + 0.5, 0.05, 0.12, cx, 0.34, sgn * pe, padStripe);
  }
  const seg = (S - 2.8) / 2;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      kit.box(0.44, 0.34, seg, cx + sx * pe, 0, sz * (1.4 + seg / 2), pad);
      kit.box(0.12, 0.05, seg - 0.2, cx + sx * pe, 0.34, sz * (1.4 + seg / 2), padStripe);
    }
  }
  kit.trampoline(cx, 0, S, S, POWER);

  // ---------- beanbags, couch, toys ----------
  const bean = (x: number, z: number, color: string, s = 1) => {
    const m = glossy(color, 'soft');
    sphere(kit, 0.62 * s, m, x, 0.4 * s, z, 1, 0.68, 1);
    sphere(kit, 0.2 * s, m, x, 0.78 * s, z + 0.1, 1, 0.6, 1); // the squishy top knot
    kit.solid(x, z, 1.1 * s, 1.1 * s);
  };
  bean(cx - 4.2, -4.4, '#ff8fb1');
  bean(cx + 3.9, -4.5, '#7bdcb5', 1.1);
  bean(cx - 3.9, 4.5, '#ffd23f', 1.1);
  bean(cx - 2.4, 4.7, '#8ecbff', 0.85);
  bean(cx + 4.0, 4.3, '#c79bff');

  // the couch, in front of the window
  {
    const zc = -4.6;
    const body = glossy('#ff6b6b', 'soft');
    const cush = glossy('#ff9a8f', 'soft');
    kit.box(3.4, 0.5, 1.0, cx, 0, zc, body);
    kit.box(3.4, 0.7, 0.3, cx, 0.3, zc - 0.42, body);
    kit.box(0.34, 0.75, 1.0, cx - 1.7, 0, zc, body);
    kit.box(0.34, 0.75, 1.0, cx + 1.7, 0, zc, body);
    for (const dx of [-0.8, 0.8]) kit.box(1.4, 0.2, 0.7, cx + dx, 0.5, zc + 0.08, cush);
    sphere(kit, 0.2, glossy('#ffd23f', 'soft'), cx - 1.1, 0.85, zc + 0.05, 1, 1, 0.45); // a cushion
    sphere(kit, 0.2, glossy('#7bdcb5', 'soft'), cx + 1.15, 0.85, zc + 0.05, 1, 1, 0.45);
    kit.solid(cx, zc, 3.4, 1.0);
  }
  // a stack of ABC blocks and a toy chest
  {
    const bz = 4.75;
    const bx = cx + 1.6;
    kit.box(0.6, 0.6, 0.6, bx, 0, bz, glossy('#ff6fa5'));
    kit.box(0.6, 0.6, 0.6, bx + 0.65, 0, bz, glossy('#3ec6f0'));
    kit.box(0.6, 0.6, 0.6, bx + 0.3, 0.6, bz, glossy('#ffd23f'));
    kit.solid(bx + 0.3, bz, 1.3, 0.7);
    const cx2 = cx - 0.3;
    kit.box(1.3, 0.7, 0.8, cx2, 0, bz, glossy('#6a5acd'));
    kit.box(1.4, 0.14, 0.9, cx2, 0.7, bz, glossy('#ffd23f'));
    sphere(kit, 0.2, glossy('#ff6fa5'), cx2 + 0.2, 0.98, bz, 1, 1, 1); // a toy peeking out
    kit.solid(cx2, bz, 1.4, 0.9);
  }

  // ---------- bunting along the ceiling ----------
  {
    const flags = 22;
    const geo = new THREE.ConeGeometry(0.17, 0.4, 3);
    const inst = new THREE.InstancedMesh(geo, glossy('#ffffff', 'soft'), flags * 2);
    inst.userData.noShadow = true;
    const d = new THREE.Object3D();
    const pal = ['#ff6fa5', '#3ec6f0', '#ffd23f', '#7bdcb5', '#c79bff'];
    let n = 0;
    for (const z of [-half + 0.45, half - 0.45]) {
      for (let i = 0; i < flags; i++) {
        const t = i / (flags - 1);
        const x = cx - half + 0.7 + t * (w - 1.5);
        d.position.set(x, 3.7 - 0.25 * (1 - (2 * t - 1) ** 2) - 0.2, z);
        d.rotation.set(Math.PI, 0, 0);
        d.updateMatrix();
        inst.setMatrixAt(n, d.matrix);
        inst.setColorAt(n, new THREE.Color(pal[i % pal.length]));
        n++;
      }
    }
    kit.group.add(inst);
  }

  // ---------- skyline window (top of the tower!) ----------
  {
    const zw = -half + 0.3;
    const W = Math.min(5.6, w - 3);
    const H = 2.4;
    const y0 = 1.0;
    const cv = document.createElement('canvas');
    cv.width = 8; cv.height = 128;
    const g = cv.getContext('2d');
    if (g) {
      const gr = g.createLinearGradient(0, 0, 0, 128);
      gr.addColorStop(0, '#4fb6ff');
      gr.addColorStop(0.7, '#bfe8ff');
      gr.addColorStop(1, '#ffe9c9');
      g.fillStyle = gr;
      g.fillRect(0, 0, 8, 128);
    }
    const sky = new THREE.CanvasTexture(cv);
    sky.colorSpace = THREE.SRGBColorSpace;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: sky }));
    put(kit, back, cx, y0 + H / 2, zw);
    // sun
    put(kit, new THREE.Mesh(new THREE.CircleGeometry(0.28, 24), new THREE.MeshBasicMaterial({ color: 0xfff1a8 })), cx + W * 0.3, y0 + H * 0.78, zw + 0.01);
    // far and near buildings
    const bPal = ['#7c8cf8', '#9b7cf0', '#5fa8e8', '#6fc3b5', '#ff9aa8'];
    const wins = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.07, 0.09), new THREE.MeshBasicMaterial({ color: 0xfff3b0 }), 90);
    wins.userData.noShadow = true;
    let wn = 0;
    const wd = new THREE.Object3D();
    const nb = 9;
    for (let i = 0; i < nb; i++) {
      const bw = (W / nb) * rand(0.9, 1.25);
      const bh = rand(0.5, 1.5) * (i % 2 ? 1 : 0.7);
      const bx = cx - W / 2 + bw / 2 + (i * (W - bw)) / (nb - 1);
      const near = i % 2 === 0;
      const dz = near ? 0.16 : 0.06;
      const m = mesh(kit, new THREE.BoxGeometry(bw, bh, 0.1), glossy(bPal[i % bPal.length], 'soft'), bx, y0 + bh / 2, zw + dz);
      m.userData.noShadow = true;
      if (near) {
        for (let r = 0; r < 4 && wn < 90; r++) {
          for (let c = 0; c < 2 && wn < 90; c++) {
            if ((r * 3 + c * 5 + i) % 3 === 0) continue;
            const wy = 0.18 + r * 0.26;
            if (wy > bh - 0.1) continue;
            wd.position.set(bx + (c - 0.5) * 0.2, y0 + wy, zw + dz + 0.06);
            wd.updateMatrix();
            wins.setMatrixAt(wn++, wd.matrix);
          }
        }
      }
    }
    wins.count = wn;
    kit.group.add(wins);
    // drifting clouds
    const clouds: THREE.Group[] = [];
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Group();
      for (const [dx, dy, r] of [[-0.18, 0, 0.14], [0, 0.05, 0.19], [0.2, 0, 0.14]]) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), cloudMat);
        s.position.set(dx, dy, 0);
        s.scale.z = 0.3;
        s.userData.noShadow = true;
        c.add(s);
      }
      put(kit, c, cx - W / 2 + i * (W / 3), y0 + H * (0.62 + 0.1 * (i % 2)), zw + 0.02);
      clouds.push(c);
    }
    kit.frame((dt) => {
      for (const [i, c] of clouds.entries()) {
        c.position.x += dt * (0.06 + i * 0.02);
        if (c.position.x > cx + W / 2 + 0.3) c.position.x = cx - W / 2 - 0.3;
      }
    });
    // frame, sill, and a cross bar
    const fr = glossy('#fffdf5', 'soft');
    const fz = zw + 0.12;
    kit.box(W + 0.4, 0.2, 0.3, cx, y0 - 0.2, fz, fr);
    kit.box(W + 0.4, 0.2, 0.3, cx, y0 + H, fz, fr);
    kit.box(0.2, H + 0.2, 0.3, cx - W / 2 - 0.1, y0, fz, fr);
    kit.box(0.2, H + 0.2, 0.3, cx + W / 2 + 0.1, y0, fz, fr);
    kit.box(0.1, H, 0.2, cx, y0, fz, fr);
    kit.box(W, 0.1, 0.2, cx, y0 + H * 0.5, fz, fr);
  }

  // ---------- how high can you go? ----------
  {
    const xb = cx + half - 0.28; // east wall, away from the door strip and its window
    const zb = 3.1;
    const rot = -Math.PI / 2; // faces into the room (west)
    const board = kit.box(0.1, 3.7, 1.0, xb + 0.04, 0.2, zb, glossy('#fffdf5', 'soft'));
    board.userData.noShadow = true;
    const N = 9;
    const lit: THREE.Material[] = [];
    const dim: THREE.Material[] = [];
    const segs: THREE.Mesh[] = [];
    for (let i = 0; i < N; i++) {
      const col = new THREE.Color().setHSL(0.02 + (i / N) * 0.62, 0.9, 0.6);
      lit.push(glossy(col, 'glow'));
      dim.push(glossy(col.clone().multiplyScalar(0.35), 'soft'));
      segs.push(kit.box(0.14, 0.26, 0.62, xb - 0.02, 0.7 + i * 0.3, zb, dim[i]));
    }
    // the star at the top
    const sh = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.14 : 0.32;
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      if (i === 0) sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else sh.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const starGeo = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 });
    const starDim = glossy('#6b5d1f', 'soft');
    const starLit = glossy('#ffe14a', 'glow');
    const star = put(kit, new THREE.Mesh(starGeo, starDim), xb - 0.12, 3.66, zb);
    const STAR = 0.85;
    star.rotation.y = rot;
    star.userData.noShadow = true;
    // a little marker for your best bounce
    const bestDot = sphere(kit, 0.07, glossy('#ffffff', 'glow'), xb - 0.14, 0.83, zb - 0.42);
    bestDot.visible = false;
    const sign = kit.label('HOW HIGH?', 1.6);
    sign.rotation.y = rot;
    put(kit, sign, xb - 0.05, 0.38, zb);

    const confetti = makeBurst(kit, {
      count: 90, geo: new THREE.BoxGeometry(0.1, 0.02, 0.06), mat: glossy('#ffffff', 'soft'), gravity: 2.2, floorY: 0.03, spin: true,
    });
    const cheers = ['WOW! You reached the star!', 'Super bouncy! You touched the star!', 'Sky high! You did it!'];
    let shown = 0; // how high the lights show, easing down
    let best = 0;
    let lastCheer = -99;
    let told = false;
    let ci = 0;
    kit.frame((dt, now, player) => {
      const t = now / 1000;
      const hop = kit.jumping();
      shown = Math.max(hop, shown - dt * 1.4);
      for (let i = 0; i < N; i++) segs[i].material = shown >= 0.2 * (i + 1) ? lit[i] : dim[i];
      const starOn = shown >= 1.95;
      star.material = starOn ? starLit : starDim;
      star.rotation.y = rot + (starOn ? Math.sin(t * 6) * 0.5 : Math.sin(t) * 0.12);
      star.scale.setScalar(STAR * (starOn ? 1 + Math.sin(t * 10) * 0.08 : 1));
      if (hop > best) {
        best = hop;
        bestDot.visible = best >= 0.2;
        bestDot.position.y = 0.83 + (Math.min(Math.max(best, 0.2), 1.8) / 0.2 - 1) * 0.3;
      }
      const onMat = Math.abs(player.x - cx) < S / 2 && Math.abs(player.z) < S / 2;
      if (!told && onMat && hop > 0.9) {
        told = true;
        kit.toast('Boing boing! Can you reach the star?');
      }
      if (hop >= 1.95 && t - lastCheer > 5) {
        lastCheer = t;
        kit.toast(cheers[ci++ % cheers.length]);
        for (let i = 0; i < 80; i++) {
          confetti.emit(cx + rand(-S / 2, S / 2), rand(3.2, 3.9), rand(-S / 2, S / 2), rand(-0.4, 0.4), rand(-0.5, 0.5), rand(-0.4, 0.4), rand(2.2, 3.2), rand(0.7, 1.4),
            new THREE.Color().setHSL(Math.random(), 0.9, 0.6));
        }
      }
    });
  }

  // ---------- a little extra shine: soft lights ----------
  {
    const lampM = glossy('#fff2b0', 'glow');
    for (const [x, z] of [[-4.6, -4.6], [4.6, -4.6], [-4.6, 4.6], [4.6, 4.6]] as const) {
      const px = cx + Math.max(-half + 0.7, Math.min(half - 0.7, x));
      const pz = Math.max(-half + 0.7, Math.min(half - 0.7, z));
      cyl(kit, 0.05, 0.9, glossy('#fffdf5', 'soft'), px, 3.1, pz, 8);
      sphere(kit, 0.2, lampM, px, 3.05, pz);
    }
  }
};
