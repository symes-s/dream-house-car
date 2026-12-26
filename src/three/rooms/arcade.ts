import * as THREE from 'three';
import type { Furnisher, RoomKit } from './kit';
import { glossy, roundedBox } from '../style';
import { playRacer } from '../minigames/racer';
import { playClaw, playWhack } from '../minigames/mini';

/**
 * The Arcade (a kid's idea: "Can there also be an arcade?" "A racing game!").
 * Arcade machines you can really play, a sit-in racing machine, a bouncy trampoline floor
 * "so you bounce from game to game", and a trophy full of ice cream that appears when you win the race.
 */

/** Remembered while the page is open, so the trophy is still there if the house is rebuilt. */
let wonTrophy = false;

type Draw = (c: CanvasRenderingContext2D, t: number) => void;
type Screen = { ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture; mat: THREE.MeshBasicMaterial; draw: Draw };

const FONT = '"Avenir Next Rounded","Arial Rounded MT Bold",ui-rounded,system-ui,sans-serif';

// ---------------------------------------------------------------- cached canvas things (reused on every rebuild)
const screens = new Map<string, Screen>();
const marquees = new Map<string, THREE.MeshBasicMaterial>();
const neonMats = new Map<string, THREE.MeshBasicMaterial>();
const poolMats = new Map<string, THREE.MeshBasicMaterial>();
let carpetMat: THREE.MeshStandardMaterial | undefined;
let matMat: THREE.MeshStandardMaterial | undefined;
let poolTex: THREE.CanvasTexture | undefined;

function canvasTex(w: number, h: number, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d')!;
  paint(c, w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, ctx: c };
}

function screen(id: string, draw: Draw): Screen {
  let s = screens.get(id);
  if (!s) {
    const { tex, ctx } = canvasTex(160, 120, () => {});
    tex.minFilter = THREE.LinearFilter;
    s = { ctx, tex, mat: new THREE.MeshBasicMaterial({ map: tex }), draw };
    draw(ctx, 0);
    tex.needsUpdate = true;
    screens.set(id, s);
  }
  return s;
}

function marquee(text: string, color: string) {
  const key = text + color;
  let m = marquees.get(key);
  if (!m) {
    const { tex } = canvasTex(512, 128, (c, w, h) => {
      const bg = c.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#1b1048');
      bg.addColorStop(1, '#2d1b78');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      c.font = `900 ${text.length > 11 ? 56 : text.length > 8 ? 64 : 76}px ${FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      c.lineWidth = 16;
      c.strokeStyle = color;
      c.globalAlpha = 0.45;
      c.strokeText(text, w / 2, h / 2 + 4);
      c.globalAlpha = 1;
      c.lineWidth = 7;
      c.strokeStyle = color;
      c.strokeText(text, w / 2, h / 2 + 4);
      c.fillStyle = '#ffffff';
      c.fillText(text, w / 2, h / 2 + 4);
      c.fillStyle = color;
      for (let i = 0; i < 12; i++) {
        c.beginPath();
        c.arc(14 + i * 44, 10, 5, 0, 7);
        c.arc(14 + i * 44, h - 10, 5, 0, 7);
        c.fill();
      }
    });
    m = new THREE.MeshBasicMaterial({ map: tex });
    marquees.set(key, m);
  }
  return m;
}

const neon = (color: string) => {
  let m = neonMats.get(color);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color });
    neonMats.set(color, m);
  }
  return m;
};

function poolMat(color: string) {
  let m = poolMats.get(color);
  if (!m) {
    poolTex ??= canvasTex(128, 128, (c, w, h) => {
      const gr = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.5, 'rgba(255,255,255,.35)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = gr;
      c.fillRect(0, 0, w, h);
    }).tex;
    m = new THREE.MeshBasicMaterial({ map: poolTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 });
    poolMats.set(color, m);
  }
  return m;
}

function carpet() {
  if (!carpetMat) {
    const { tex } = canvasTex(256, 256, (c, w, h) => {
      c.fillStyle = '#231a5c';
      c.fillRect(0, 0, w, h);
      let s = 12345;
      const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
      const cols = ['#ff5fb0', '#2fd3ff', '#ffd23f', '#6dff9c', '#a78bff'];
      for (let i = 0; i < 26; i++) {
        const x = rnd() * w;
        const y = rnd() * h;
        c.fillStyle = cols[i % cols.length];
        c.strokeStyle = cols[i % cols.length];
        c.lineWidth = 5;
        c.lineCap = 'round';
        c.save();
        c.translate(x, y);
        c.rotate(rnd() * 6.28);
        const kind = i % 4;
        if (kind === 0) {
          c.beginPath(); c.moveTo(-14, 0); c.lineTo(-7, -9); c.lineTo(0, 0); c.lineTo(7, -9); c.lineTo(14, 0); c.stroke();
        } else if (kind === 1) {
          c.beginPath(); c.arc(0, 0, 8, 0, 7); c.stroke();
        } else if (kind === 2) {
          c.beginPath(); c.moveTo(0, -11); c.lineTo(10, 8); c.lineTo(-10, 8); c.closePath(); c.fill();
        } else {
          c.fillRect(-7, -7, 14, 14);
        }
        c.restore();
      }
      // wrap around so the tile repeats without a seam showing
      c.globalAlpha = 0.5;
      c.drawImage(c.canvas, 0, 0);
      c.globalAlpha = 1;
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(5, 5);
    carpetMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, color: '#d8d0ff' });
  }
  return carpetMat;
}

function bounceMat() {
  if (!matMat) {
    const { tex } = canvasTex(256, 768, (c, w, h) => {
      const bg = c.createLinearGradient(0, 0, w, 0);
      bg.addColorStop(0, '#2a74ff');
      bg.addColorStop(0.5, '#4d9bff');
      bg.addColorStop(1, '#2a74ff');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(255,255,255,.35)';
      c.lineWidth = 3;
      c.setLineDash([10, 8]);
      for (let x = 32; x < w; x += 64) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
      for (let y = 32; y < h; y += 64) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
      c.setLineDash([]);
      for (const y of [h * 0.2, h * 0.5, h * 0.8]) {
        c.strokeStyle = '#fff6b0';
        c.lineWidth = 8;
        c.beginPath(); c.arc(w / 2, y, 70, 0, 7); c.stroke();
        c.fillStyle = '#ffd23f';
        c.beginPath(); c.arc(w / 2, y, 34, 0, 7); c.fill();
        c.fillStyle = '#2a74ff';
        c.font = `900 40px ${FONT}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('⬆', w / 2, y + 2);
      }
    });
    matMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
  }
  return matMat;
}

// ---------------------------------------------------------------- little screens
const drawRacer: Draw = (c, t) => {
  const sky = c.createLinearGradient(0, 0, 0, 60);
  sky.addColorStop(0, '#4aa8ff');
  sky.addColorStop(1, '#ffe9c7');
  c.fillStyle = sky;
  c.fillRect(0, 0, 160, 60);
  c.fillStyle = '#58d36b';
  c.fillRect(0, 58, 160, 62);
  for (let y = 60; y < 120; y += 3) {
    const k = (y - 58) / 62;
    const z = 1 / k;
    const par = Math.floor(z * 3 + t * 6) & 1;
    const half = k * 75;
    c.fillStyle = par ? '#ff5a8a' : '#fff';
    c.fillRect(80 - half * 1.15, y, half * 2.3, 3);
    c.fillStyle = par ? '#5a5ea0' : '#686cae';
    c.fillRect(80 - half, y, half * 2, 3);
  }
  c.fillStyle = '#ff4f7b';
  c.fillRect(66, 92, 28, 12);
  c.fillStyle = '#6a1bff';
  c.fillRect(71, 84, 18, 9);
  c.fillStyle = '#ffd23f';
  c.fillRect(64, 80, 32, 4);
  c.fillStyle = '#fff';
  c.font = `900 15px ${FONT}`;
  c.textAlign = 'center';
  c.fillText('100 MPH', 80, 16);
};

const drawSpace: Draw = (c, t) => {
  c.fillStyle = '#0c0a2e';
  c.fillRect(0, 0, 160, 120);
  c.fillStyle = '#fff';
  for (let i = 0; i < 24; i++) c.fillRect((i * 53) % 160, (i * 31 + t * 30 * (1 + (i % 3))) % 120, 2, 2);
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 5; i++) {
      const x = 22 + i * 26 + Math.sin(t * 1.5) * 8;
      const y = 14 + r * 20;
      c.fillStyle = ['#6dff9c', '#ff5fb0', '#ffd23f'][r];
      c.beginPath(); c.roundRect(x, y, 16, 12, 5); c.fill();
      c.fillStyle = '#0c0a2e';
      c.fillRect(x + 4, y + 4, 3, 3);
      c.fillRect(x + 9, y + 4, 3, 3);
    }
  }
  const sx = 80 + Math.sin(t * 1.1) * 50;
  c.fillStyle = '#2fd3ff';
  c.beginPath(); c.moveTo(sx, 88); c.lineTo(sx + 9, 108); c.lineTo(sx - 9, 108); c.closePath(); c.fill();
  c.fillStyle = '#fff6b0';
  c.fillRect(sx - 1, 64 - ((t * 60) % 24), 2, 8);
};

const drawWhack: Draw = (c, t) => {
  c.fillStyle = '#7a3fe0';
  c.fillRect(0, 0, 160, 120);
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < 3; i++) {
      const x = 28 + i * 52;
      const y = 40 + r * 44;
      const up = Math.max(0, Math.sin(t * 2.4 + i * 2.1 + r * 1.3));
      c.fillStyle = '#2a1100';
      c.beginPath(); c.ellipse(x, y + 12, 20, 8, 0, 0, 7); c.fill();
      c.fillStyle = '#fff';
      c.beginPath(); c.ellipse(x, y + 12 - up * 18, 12, 14 * Math.min(1, up + 0.1), 0, Math.PI, 0); c.fill();
    }
  }
  c.fillStyle = '#ffd23f';
  c.font = `900 15px ${FONT}`;
  c.textAlign = 'center';
  c.fillText('BONK-A-BUNNY', 80, 16);
};

const drawDance: Draw = (c, t) => {
  c.fillStyle = '#12082e';
  c.fillRect(0, 0, 160, 120);
  const cols = ['#ff5fb0', '#ffd23f', '#6dff9c', '#2fd3ff', '#a78bff'];
  for (let i = 0; i < 10; i++) {
    const h = 20 + (Math.sin(t * 5 + i) * 0.5 + 0.5) * 70;
    c.fillStyle = cols[i % cols.length];
    c.beginPath(); c.roundRect(10 + i * 14, 110 - h, 10, h, 4); c.fill();
  }
  c.fillStyle = '#fff';
  c.font = `900 14px ${FONT}`;
  c.textAlign = 'center';
  c.fillText('DANCE DANCE!', 80, 14);
};

// ---------------------------------------------------------------- the room
export const arcade: Furnisher = (kit) => {
  const { cx, w, group } = kit;
  const half = w / 2;
  const backX = cx + half - 0.1; // inside face of the back wall
  const clampZ = (z: number) => THREE.MathUtils.clamp(z, -half + 0.9, half - 0.9);

  const dark = glossy('#2b2f55');
  const darker = glossy('#1a1a38');
  const white = glossy('#fff7ee');
  const black = glossy('#15152b');

  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  /** A rounded block whose BOTTOM sits at y. */
  const rb = (bw: number, bh: number, bd: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group) =>
    put(roundedBox(bw, bh, bd), mat, x, y + bh / 2, z, parent);
  /** A flat, glowing strip (not shiny: it just glows). */
  const strip = (bw: number, bh: number, bd: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group) =>
    put(new THREE.BoxGeometry(bw, bh, bd), mat, x, y, z, parent);

  // ---- floor: a fun carpet and soft pools of coloured light
  const floor = put(new THREE.PlaneGeometry(w - 0.4, w - 0.4), carpet(), cx, 0.045, 0);
  floor.rotation.x = -Math.PI / 2;
  const pool = (x: number, z: number, size: number, color: string) => {
    const p = put(new THREE.PlaneGeometry(size, size), poolMat(color), x, 0.055, z);
    p.rotation.x = -Math.PI / 2;
  };

  // ---- neon strips (colours cycle in the frame function)
  const nA = neon('#ff5fb0');
  const nB = neon('#2fd3ff');
  const nC = neon('#ffd23f');
  for (const [i, m] of [nA, nB, nC].entries()) strip(0.1, 0.06, w - 0.6, m, cx + (i - 1) * w * 0.28, 3.86, 0);
  strip(w - 0.6, 0.07, 0.05, nB, cx, 3.38, -half + 0.12);
  strip(w - 0.6, 0.07, 0.05, nB, cx, 3.38, half - 0.12);
  strip(w - 0.6, 0.07, 0.05, nA, cx, 0.3, -half + 0.12);
  strip(w - 0.6, 0.07, 0.05, nA, cx, 0.3, half - 0.12);
  strip(0.05, 0.07, w - 0.6, nC, backX - 0.02, 3.38, 0);
  if (!kit.doorwayAhead) strip(0.05, 0.07, w - 0.6, nC, backX - 0.02, 0.3, 0);
  else for (const s of [-1, 1]) strip(0.05, 0.07, half - 1.5, nC, backX - 0.02, 0.3, s * (1.2 + (half - 1.5) / 2)); // not across the doorway

  // ---- pixel art on the side walls (a heart and a star)
  const pixels = (rows: string[], cell: number, color: string, x: number, y: number, z: number) => {
    const cells: [number, number][] = [];
    rows.forEach((r, ry) => [...r].forEach((ch, rx) => ch === '1' && cells.push([rx, ry])));
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(cell * 0.92, cell * 0.92, 0.06), neon(color), cells.length);
    const mt = new THREE.Matrix4();
    cells.forEach(([rx, ry], i) => {
      mt.makeTranslation(x + (rx - rows[0].length / 2) * cell, y + (rows.length - ry) * cell, z);
      im.setMatrixAt(i, mt);
    });
    group.add(im);
  };
  pixels(['0110110', '1111111', '1111111', '0111110', '0011100', '0001000'], 0.24, '#ff5fb0', cx + 1.2, 1.6, half - 0.13);
  pixels(['0001000', '0001000', '0011100', '1111111', '0111110', '0110110', '0100010'], 0.22, '#ffd23f', cx + 3.1, 1.6, -half + 0.13);

  // ---- signs
  const bigSign = kit.label('🕹 ARCADE 🕹', 3.4);
  bigSign.position.set(backX - 0.04, 3.28, -0.7);
  bigSign.rotation.y = -Math.PI / 2;
  group.add(bigSign);
  const southSign = kit.label('Win the race, win ice cream!', 3.2);
  southSign.position.set(cx - 1.2, 3.0, half - 0.12);
  southSign.rotation.y = Math.PI;
  group.add(southSign);
  const bounceSign = kit.label('Bouncy floor! Jump ⬆', 2.6);

  // ---- machine builders (everything faces -x, towards the doorway; built facing +z then turned)
  const place = (g: THREE.Group, ox: number, oz: number) => {
    g.position.set(ox, 0, oz);
    g.rotation.y = -Math.PI / 2;
    group.add(g);
  };

  const buttons = (parent: THREE.Object3D, cw: number, colors: string[]) => {
    const jx = -cw * 0.22;
    put(new THREE.CylinderGeometry(0.06, 0.07, 0.03, 16), black, jx, 0.05, 0, parent);
    put(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 8), glossy('#bbbbcc'), jx, 0.12, 0, parent);
    put(new THREE.SphereGeometry(0.045, 16, 12), glossy('#ff2d4d'), jx, 0.2, 0, parent);
    colors.forEach((col, i) => {
      put(new THREE.CylinderGeometry(0.05, 0.055, 0.04, 16), glossy(col, 'glow'), cw * 0.04 + i * 0.13, 0.06, 0.02 + (i % 2) * 0.09, parent);
    });
  };

  /** A standard stand-up cabinet. */
  const standUp = (o: { cw: number; body: string; hot: string; scr: Screen; title: string; buttonsCol: string[] }) => {
    const g = new THREE.Group();
    const body = glossy(o.body);
    rb(o.cw, 0.12, 0.95, dark, 0, 0, 0, g);
    rb(o.cw, 0.95, 0.9, body, 0, 0.12, 0, g);
    const deck = new THREE.Group();
    deck.position.set(0, 1.12, 0.46);
    deck.rotation.x = 0.3;
    put(roundedBox(o.cw - 0.04, 0.08, 0.5), darker, 0, 0, 0, deck);
    buttons(deck, o.cw, o.buttonsCol);
    g.add(deck);
    rb(o.cw, 0.9, 0.7, body, 0, 1.12, -0.1, g);
    rb(o.cw - 0.12, 0.72, 0.05, darker, 0, 1.2, 0.255, g);
    const sc = put(new THREE.PlaneGeometry(o.cw - 0.26, 0.6), o.scr.mat, 0, 1.55, 0.287, g);
    sc.rotation.x = -0.1;
    rb(o.cw, 0.34, 0.74, glossy(o.hot, 'soft'), 0, 2.02, -0.08, g);
    put(new THREE.PlaneGeometry(o.cw - 0.12, 0.26), marquee(o.title, o.hot), 0, 2.19, 0.295, g);
    for (const sx of [-1, 1]) strip(0.03, 1.6, 0.05, neon(o.hot), sx * (o.cw / 2 + 0.005), 1.0, 0.42, g);
    strip(0.14, 0.2, 0.02, neon('#ffd23f'), 0.3, 0.65, 0.455, g);
    return g;
  };

  const zs = { whack: clampZ(-4.2), claw: clampZ(-2.65), space: clampZ(-1.05), racer: clampZ(2.4), dance: clampZ(4.3) };
  const slot = backX - 0.5;
  const frontX = (depth: number) => slot - depth / 2 - 0.65;
  const bumpers: ((t: number, dt: number) => void)[] = [];

  // ================= Bonk-a-Bunny (whack-a-mole) =================
  {
    const g = new THREE.Group();
    const purple = glossy('#8f5bff');
    rb(1.1, 0.12, 1.0, dark, 0, 0, 0, g);
    rb(1.1, 0.78, 1.0, purple, 0, 0.12, 0, g);
    rb(1.1, 0.12, 1.0, glossy('#ffd23f'), 0, 0.9, 0, g);
    // back panel with the sign
    rb(1.1, 1.3, 0.14, purple, 0, 1.02, -0.43, g);
    rb(1.1, 0.34, 0.2, glossy('#ffd23f', 'soft'), 0, 2.32, -0.4, g);
    put(new THREE.PlaneGeometry(1.0, 0.26), marquee('BONK-A-BUNNY', '#ffd23f'), 0, 2.49, -0.295, g).rotation.y = 0;
    put(new THREE.PlaneGeometry(0.9, 0.7), screen('whack', drawWhack).mat, 0, 1.55, -0.355, g);
    const moles: THREE.Mesh[] = [];
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < 3; i++) {
        const hx = -0.3 + i * 0.3;
        const hz = -0.12 + r * 0.34;
        put(new THREE.CylinderGeometry(0.1, 0.1, 0.01, 16), black, hx, 1.025, hz, g);
        const m = put(new THREE.SphereGeometry(0.085, 14, 10), glossy('#b97a4a'), hx, 0.9, hz, g);
        m.scale.y = 1.15;
        put(new THREE.SphereGeometry(0.018, 8, 6), glossy('#ff7ac6'), 0, 0.0, 0.08, m);
        for (const ex of [-0.03, 0.03]) put(new THREE.SphereGeometry(0.012, 6, 6), black, ex, 0.03, 0.075, m);
        moles.push(m);
      }
    }
    // a big mallet leaning on the side
    const mallet = new THREE.Group();
    put(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 8), glossy('#d9a15b'), 0, 0.35, 0, mallet);
    const head = put(new THREE.CylinderGeometry(0.1, 0.1, 0.3, 14), glossy('#ff3d5e'), 0, 0.72, 0, mallet);
    head.rotation.z = Math.PI / 2;
    mallet.position.set(0.7, 0.0, 0.55);
    mallet.rotation.z = -0.22;
    g.add(mallet);
    place(g, slot, zs.whack);
    kit.solid(slot, zs.whack, 1.0, 1.35);
    pool(frontX(1.0), zs.whack, 1.8, '#8f5bff');
    kit.use({
      x: frontX(1.0) - 0.1, z: zs.whack, label: 'play Bonk-a-Bunny', keep: true,
      run: () => playWhack(kit, (s) => kit.toast(s >= 15 ? `${s} bunnies bonked! You're a champion! 🏆` : `You bonked ${s} bunnies! 🐰`)),
    });
    bumpers.push((t) => moles.forEach((m, i) => { m.position.y = 0.9 + Math.max(0, Math.sin(t * 2.4 + i * 2.1 + (i > 2 ? 1.3 : 0))) * 0.13 - 0.03; }));
  }

  // ================= Grabby Claw =================
  {
    const g = new THREE.Group();
    const pink = glossy('#ff5fb0');
    rb(1.3, 0.12, 1.0, dark, 0, 0, 0, g);
    rb(1.3, 0.95, 1.0, pink, 0, 0.12, 0, g);
    const deck = new THREE.Group();
    deck.position.set(0, 1.1, 0.5);
    deck.rotation.x = 0.28;
    put(roundedBox(1.26, 0.08, 0.34), darker, 0, 0, 0, deck);
    put(new THREE.CylinderGeometry(0.1, 0.11, 0.05, 20), glossy('#ff2d4d', 'glow'), -0.25, 0.06, 0, deck);
    put(new THREE.CylinderGeometry(0.05, 0.06, 0.03, 12), black, 0.25, 0.05, 0, deck);
    put(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 8), glossy('#bbbbcc'), 0.25, 0.12, 0, deck);
    put(new THREE.SphereGeometry(0.045, 12, 10), glossy('#ffd23f'), 0.25, 0.2, 0, deck);
    g.add(deck);
    // glass box with a cosy pile of plush toys
    rb(1.2, 1.3, 0.9, glossy('#d9f3ff', 'glass'), 0, 1.04, -0.05, g);
    for (const [px, pz] of [[-0.6, -0.5], [0.6, -0.5], [-0.6, 0.4], [0.6, 0.4]]) rb(0.06, 1.34, 0.06, pink, px, 1.04, pz, g);
    rb(1.3, 0.1, 1.0, pink, 0, 2.34, 0, g);
    const plush = ['#ff8fc7', '#ffd23f', '#6dff9c', '#8f7bff', '#ff9a4d', '#2fd3ff'];
    for (let i = 0; i < 12; i++) {
      const px = -0.4 + (i % 4) * 0.27 + ((i * 37) % 10) * 0.004;
      const pz = -0.3 + Math.floor(i / 4) * 0.28;
      const r = 0.1 + (i % 3) * 0.02;
      const b = put(new THREE.SphereGeometry(r, 12, 9), glossy(plush[i % 6], 'soft'), px, 1.12 + r - 0.02 + (i % 2) * 0.1, pz - 0.05, g);
      b.scale.y = 0.95;
      for (const ex of [-0.04, 0.04]) put(new THREE.SphereGeometry(0.014, 6, 6), black, ex, 0.02, r * 0.9, b);
    }
    rb(1.3, 0.34, 0.8, glossy('#ffd23f', 'soft'), 0, 2.44, 0, g);
    put(new THREE.PlaneGeometry(1.2, 0.26), marquee('GRABBY CLAW', '#ff5fb0'), 0, 2.61, 0.402, g);
    // the claw itself drifts about on its cable
    const railY = 2.28;
    const hub = new THREE.Group();
    put(new THREE.SphereGeometry(0.06, 12, 10), glossy('#c9ccec'), 0, 0, 0, hub);
    for (let i = 0; i < 3; i++) {
      const piv = new THREE.Group();
      piv.rotation.y = (i * Math.PI * 2) / 3;
      const prong = put(new THREE.CylinderGeometry(0.014, 0.01, 0.2, 6), glossy('#e6e8ff'), 0.075, -0.1, 0, piv);
      prong.rotation.z = 0.5;
      hub.add(piv);
    }
    const cable = put(new THREE.CylinderGeometry(0.01, 0.01, 1, 6), glossy('#6a6e8c'), 0, 0, 0, g);
    g.add(hub);
    place(g, slot, zs.claw);
    kit.solid(slot, zs.claw, 1.0, 1.45);
    pool(frontX(1.0), zs.claw, 2.0, '#ff5fb0');
    kit.use({
      x: frontX(1.0) - 0.1, z: zs.claw, label: 'play the claw machine', keep: true,
      run: () => playClaw(kit, (p) => kit.toast(p.length ? `You grabbed ${p.join(' ')}! 🦀` : 'So close! Try the claw again! 🦀')),
    });
    bumpers.push((t) => {
      const cyc = (t % 9) / 9;
      const down = cyc > 0.4 && cyc < 0.65 ? Math.sin(((cyc - 0.4) / 0.25) * Math.PI) : 0;
      const hx = Math.sin(t * 0.7) * 0.4;
      const hz = Math.cos(t * 0.45) * 0.25 - 0.05;
      const hy = railY - 0.3 - down * 0.6;
      hub.position.set(hx, hy, hz);
      cable.position.set(hx, (railY + hy) / 2, hz);
      cable.scale.y = railY - hy;
    });
  }

  // ================= Space blasters (just for looking and button-pressing) =================
  {
    const g = standUp({ cw: 0.95, body: '#2fb8ff', hot: '#2fd3ff', scr: screen('space', drawSpace), title: 'STAR BLAST', buttonsCol: ['#ff2d4d', '#ffd23f', '#6dff9c'] });
    place(g, slot, zs.space);
    kit.solid(slot, zs.space, 0.95, 0.95);
    pool(frontX(0.95), zs.space, 1.6, '#2fd3ff');
    kit.use({ x: frontX(0.95), z: zs.space, label: 'blast some stars', keep: true, run: () => kit.toast('Pew pew! Beep boop! ⭐') });
  }

  // ================= Dance machine, with real dance pads =================
  {
    const g = standUp({ cw: 0.95, body: '#3bd488', hot: '#6dff9c', scr: screen('dance', drawDance), title: 'DANCE DANCE', buttonsCol: ['#ff5fb0', '#ffd23f', '#2fd3ff'] });
    place(g, slot, zs.dance);
    kit.solid(slot, zs.dance, 0.95, 0.95);
    const px = frontX(0.95) + 0.35;
    const pads: [number, number, string][] = [[0, 0.34, '#ff5fb0'], [0, -0.34, '#ffd23f'], [0.34, 0, '#6dff9c'], [-0.34, 0, '#2fd3ff']];
    for (const [dx, dz, col] of pads) rb(0.3, 0.04, 0.3, glossy(col, 'glow'), px - 0.2 + dx, 0.04, zs.dance + dz);
    kit.use({ x: px - 0.2, z: zs.dance, label: 'dance on the dance pad', keep: true, run: () => kit.toast('Left, right, wiggle wiggle! 💃') });
  }

  // ================= The racing machine: the star of the room =================
  const racerOx = backX - 0.6;
  let wheel: THREE.Group | undefined;
  {
    const g = new THREE.Group();
    const red = glossy('#ff3d5e');
    const yellow = glossy('#ffd23f');
    const blue = glossy('#3b7bff');
    rb(1.8, 0.1, 2.5, dark, 0, 0, 0.6, g); // platform
    rb(1.5, 0.9, 0.8, red, 0, 0.1, -0.2, g);
    rb(1.6, 1.3, 0.8, red, 0, 1.0, -0.2, g);
    rb(1.5, 0.95, 0.05, darker, 0, 1.18, 0.215, g);
    const sc = put(new THREE.PlaneGeometry(1.36, 0.8), screen('racer', drawRacer).mat, 0, 1.65, 0.245, g);
    sc.rotation.x = -0.08;
    rb(1.7, 0.4, 0.9, yellow, 0, 2.3, -0.2, g);
    put(new THREE.PlaneGeometry(1.6, 0.31), marquee('RACE 100 MPH', '#ff3d5e'), 0, 2.5, 0.255, g);
    // spoiler on the roof
    for (const sx of [-0.55, 0.55]) rb(0.08, 0.3, 0.08, dark, sx, 2.7, -0.45, g);
    rb(1.9, 0.07, 0.36, blue, 0, 2.98, -0.45, g);
    // flame stripes down the sides
    for (const sx of [-1, 1]) {
      strip(0.03, 1.8, 0.06, neon('#ffd23f'), sx * 0.8, 1.05, 0.15, g);
      strip(0.03, 0.9, 0.06, neon('#ff9a4d'), sx * 0.8, 0.6, 0.15, g);
    }
    // dashboard, steering wheel, pedals
    const dash = new THREE.Group();
    dash.position.set(0, 1.0, 0.55);
    dash.rotation.x = 0.22;
    put(roundedBox(1.5, 0.1, 0.65), darker, 0, 0, 0, dash);
    for (const [i, col] of ['#ff2d4d', '#ffd23f', '#6dff9c'].entries()) put(new THREE.CylinderGeometry(0.045, 0.05, 0.04, 14), glossy(col, 'glow'), -0.5 + i * 0.14, 0.07, 0.1, dash);
    g.add(dash);
    put(new THREE.CylinderGeometry(0.03, 0.035, 0.34, 10), black, 0, 1.18, 0.62, g).rotation.x = -0.5;
    wheel = new THREE.Group();
    wheel.position.set(0, 1.34, 0.76);
    const tilt = new THREE.Group();
    tilt.rotation.x = -0.55;
    tilt.add(wheel);
    g.add(tilt);
    put(new THREE.TorusGeometry(0.2, 0.036, 10, 28), glossy('#15152b'), 0, 0, 0, wheel);
    put(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 14), glossy('#ffd23f'), 0, 0, 0, wheel).rotation.x = Math.PI / 2;
    for (const a of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
      const spoke = put(new THREE.BoxGeometry(0.38, 0.03, 0.03), black, 0, 0, 0, wheel);
      spoke.rotation.z = a;
    }
    for (const [px, col] of [[-0.22, '#6dff9c'], [0.22, '#ff3d5e']] as const) {
      const pedal = rb(0.14, 0.03, 0.2, glossy(col), px, 0.12, 0.95, g);
      pedal.rotation.x = 0.5;
    }
    // the seat: a plush bucket seat to climb into
    rb(0.34, 0.4, 0.4, dark, 0, 0.1, 1.38, g);
    rb(0.66, 0.16, 0.6, blue, 0, 0.5, 1.35, g);
    const back = rb(0.66, 0.74, 0.14, blue, 0, 0.58, 1.68, g);
    back.rotation.x = 0.15;
    rb(0.4, 0.22, 0.1, glossy('#ffd23f'), 0, 1.3, 1.74, g).rotation.x = 0.15;
    // bulb lights on the marquee
    for (const sx of [-0.8, 0.8]) put(new THREE.SphereGeometry(0.06, 10, 8), glossy('#fff6b0', 'glow'), sx, 2.68, 0.2, g);
    place(g, racerOx, zs.racer);
    kit.solid(racerOx - 0.55, zs.racer, 2.5, 1.9);
    pool(racerOx - 2.3, zs.racer, 3.0, '#ff3d5e');
    kit.use({
      x: racerOx - 2.2, z: zs.racer, label: 'play the racing game', keep: true, reach: 2.4,
      run: () => playRacer(kit, { onWin: win }),
    });
    bumpers.push((t) => {
      if (wheel) wheel.rotation.z = Math.sin(t * 1.3) * 0.45;
    });
  }

  // ================= Trampoline floor: bounce from game to game =================
  const tw = 3.0;
  const td = Math.min(8.4, w - 2.4);
  const tx = racerOx - 1.75 - 0.35 - tw / 2;
  const mw = tw - 0.6;
  const md = td - 0.6;
  const matGeo = new THREE.PlaneGeometry(mw, md, 10, 28);
  matGeo.rotateX(-Math.PI / 2);
  const basePos = (matGeo.attributes.position.array as Float32Array).slice();
  const matMesh = put(matGeo, bounceMat(), tx, 0.2, 0);
  {
    rb(tw, 0.12, td, dark, tx, 0.0, 0);
    // padded rim: alternating pink and yellow cushions
    const rimMats = [glossy('#ff5fb0'), glossy('#ffd23f')];
    const segs = 8;
    for (let i = 0; i < segs; i++) {
      const len = td / segs;
      const z = -td / 2 + len * (i + 0.5);
      rb(0.3, 0.22, len - 0.02, rimMats[i % 2], tx - tw / 2 + 0.15, 0.05, z);
      rb(0.3, 0.22, len - 0.02, rimMats[(i + 1) % 2], tx + tw / 2 - 0.15, 0.05, z);
    }
    for (let i = 0; i < 3; i++) {
      const len = (tw - 0.6) / 3;
      const x = tx - tw / 2 + 0.3 + len * (i + 0.5);
      rb(len - 0.02, 0.22, 0.3, rimMats[i % 2], x, 0.05, -td / 2 + 0.15);
      rb(len - 0.02, 0.22, 0.3, rimMats[(i + 1) % 2], x, 0.05, td / 2 - 0.15);
    }
    // little springs showing under the mat edge
    for (let i = 0; i < 10; i++) {
      for (const sx of [-1, 1]) {
        const t = put(new THREE.TorusGeometry(0.05, 0.012, 6, 10), glossy('#e6e8ff'), tx + sx * (mw / 2 + 0.01), 0.12, -md / 2 + (md / 9) * i);
        t.rotation.y = Math.PI / 2;
      }
    }
    kit.trampoline(tx, 0, tw - 0.2, td - 0.2, 1.35);
    pool(tx, 0, 3.6, '#2a74ff');
    bounceSign.position.set(tx, 2.7, -half + 0.12);
    group.add(bounceSign);
  }
  let prevHop = 0;
  let rippleAmp = 0;
  let rippleT = 0;
  let rx = 0;
  let rz = 0;
  const ripple = (px: number, pz: number) => {
    rx = px - tx;
    rz = pz;
    rippleAmp = 0.16;
    rippleT = 0;
  };
  const applyRipple = (dt: number) => {
    if (rippleAmp <= 0.002) {
      if (rippleAmp > 0) {
        rippleAmp = 0;
        (matGeo.attributes.position.array as Float32Array).set(basePos);
        matGeo.attributes.position.needsUpdate = true;
        matGeo.computeVertexNormals();
      }
      return;
    }
    rippleT += dt;
    rippleAmp *= Math.exp(-dt * 2.6);
    const arr = matGeo.attributes.position.array as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const x = basePos[i];
      const z = basePos[i + 2];
      const r = Math.hypot(x - rx, z - rz);
      arr[i + 1] = rippleAmp * Math.exp(-r * 0.8) * Math.cos(r * 6 - rippleT * 15);
    }
    matGeo.attributes.position.needsUpdate = true;
    matGeo.computeVertexNormals();
  };

  // ================= The ice cream trophy =================
  const pedX = cx - 2.5;
  const pedZ = -half + 1.1;
  const trophy = new THREE.Group();
  const iceBits = new THREE.Group();
  const emptySign = kit.label('Win the race to fill me!', 2.5);
  const fullSign = kit.label('🏆 ICE CREAM TROPHY 🍦', 3.0);
  {
    rb(0.9, 0.12, 0.9, glossy('#ff5fb0'), pedX, 0, pedZ);
    rb(0.7, 0.8, 0.7, glossy('#fff7ee'), pedX, 0.12, pedZ);
    for (let i = 0; i < 4; i++) rb(0.72, 0.1, 0.72, glossy(i % 2 ? '#ff5fb0' : '#2fd3ff'), pedX, 0.22 + i * 0.2, pedZ);
    rb(0.8, 0.07, 0.8, glossy('#ffd23f'), pedX, 0.92, pedZ);
    kit.solid(pedX, pedZ, 0.9, 0.9);
    pool(pedX, pedZ, 2.2, '#ffd23f');

    const gold = new THREE.MeshPhysicalMaterial({ color: '#ffc928', roughness: 0.22, metalness: 0.25, emissive: '#6b4300', emissiveIntensity: 0.35, clearcoat: 1, side: THREE.DoubleSide });
    trophy.position.set(pedX, 0.99, pedZ);
    trophy.scale.setScalar(1.25);
    const pts = [[0, 0], [0.2, 0], [0.22, 0.04], [0.09, 0.09], [0.06, 0.22], [0.14, 0.3], [0.26, 0.44], [0.31, 0.62], [0.29, 0.65], [0.0, 0.65]].map(([x, y]) => new THREE.Vector2(x, y));
    put(new THREE.LatheGeometry(pts, 24), gold, 0, 0, 0, trophy);
    for (const s of [-1, 1]) {
      const h = put(new THREE.TorusGeometry(0.13, 0.026, 8, 18, Math.PI), gold, s * 0.3, 0.47, 0, trophy);
      h.rotation.z = (s * Math.PI) / 2;
    }
    // the ice cream, piled high
    const scoop = (col: string, r: number, x: number, y: number, z: number) => put(new THREE.SphereGeometry(r, 16, 12), glossy(col, 'soft'), x, y, z, iceBits);
    scoop('#ff8fc7', 0.2, 0, 0.68, 0);
    scoop('#7dffd0', 0.17, -0.17, 0.66, 0.1);
    scoop('#7a4a2a', 0.17, 0.17, 0.66, 0.08);
    scoop('#ffe9a8', 0.17, 0.02, 0.8, -0.1);
    scoop('#ff8fc7', 0.15, 0, 0.93, 0.02);
    const cherry = put(new THREE.SphereGeometry(0.06, 12, 10), glossy('#ff1f4d'), 0.0, 1.07, 0.02, iceBits);
    put(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 5), glossy('#3a8f3a'), 0.02, 0.07, 0, cherry).rotation.z = -0.4;
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4;
      const sp = put(new THREE.BoxGeometry(0.04, 0.012, 0.012), glossy(['#ffffff', '#ffd23f', '#2fd3ff', '#ff3d5e', '#6dff9c'][i % 5]), Math.cos(a) * 0.17, 0.72 + (i % 6) * 0.07, Math.sin(a) * 0.15, iceBits);
      sp.rotation.set(i, a, i * 0.3);
    }
    for (const [dx, dz] of [[-0.14, -0.14], [0.2, -0.04]]) {
      const wafer = put(new THREE.BoxGeometry(0.04, 0.3, 0.012), glossy('#e8c07a', 'soft'), dx, 0.98, dz, iceBits);
      wafer.rotation.set(0.1, 0.4, dx > 0 ? -0.35 : 0.35);
    }
    trophy.add(iceBits);
    group.add(trophy);
    for (const s of [emptySign, fullSign]) {
      s.position.set(pedX, 2.6, -half + 0.12);
      group.add(s);
    }
    kit.use({
      x: pedX, z: pedZ, label: 'look at the trophy', keep: true, reach: 2.4,
      run: () => {
        if (!wonTrophy) return kit.toast('It is empty! Win the race to fill it with ice cream! 🏎️🍦');
        const yums = ['Mmm! Strawberry and mint! 🍓', 'Yum! Chocolate scoop! 🍫', 'So creamy! Sprinkles! 🍦', 'Brain freeze! Worth it! 🥶'];
        kit.toast(yums[Math.floor(Math.random() * yums.length)]);
        wobble = 1;
      },
    });
  }
  let wobble = 0;

  // ---- sprinkle shower when you win
  const confetti: { m: THREE.Mesh; vx: number; vy: number; vz: number }[] = [];
  const confGeo = new THREE.BoxGeometry(0.07, 0.025, 0.025);
  const confCols = ['#ff5fb0', '#ffd23f', '#2fd3ff', '#6dff9c', '#ffffff', '#a78bff'];
  for (let i = 0; i < 40; i++) {
    const m = new THREE.Mesh(confGeo, glossy(confCols[i % confCols.length]));
    m.visible = false;
    group.add(m);
    confetti.push({ m, vx: 0, vy: 0, vz: 0 });
  }
  let confettiT = 0;
  const shower = () => {
    confettiT = 2.4;
    for (const c of confetti) {
      c.m.visible = true;
      c.m.position.set(pedX + (Math.random() - 0.5) * 1.2, 1.6 + Math.random() * 0.5, pedZ + (Math.random() - 0.5) * 1.2);
      c.vx = (Math.random() - 0.5) * 1.6;
      c.vy = 1 + Math.random() * 2.2;
      c.vz = (Math.random() - 0.5) * 1.6;
    }
  };

  const refreshTrophy = () => {
    trophy.visible = wonTrophy;
    fullSign.visible = wonTrophy;
    emptySign.visible = !wonTrophy;
  };
  function win() {
    const first = !wonTrophy;
    wonTrophy = true;
    refreshTrophy();
    kit.toast('You won the Ice Cream Trophy! 🏆🍦 It is on the pedestal!');
    if (first) shower();
  }
  refreshTrophy();

  // ---- the frame loop: glowing lights, little screens, moles, the claw, the trophy and the bouncy mat
  let screenClock = 0;
  kit.frame((dt, now, player) => {
    const t = now / 1000;
    nA.color.setHSL((t * 0.08) % 1, 1, 0.62);
    nB.color.setHSL((t * 0.08 + 0.33) % 1, 1, 0.6);
    nC.color.setHSL((t * 0.08 + 0.66) % 1, 1, 0.6);
    screenClock += dt;
    if (screenClock > 0.1) {
      screenClock = 0;
      for (const s of screens.values()) {
        s.draw(s.ctx, t);
        s.tex.needsUpdate = true;
      }
    }
    for (const b of bumpers) b(t, dt);
    if (wonTrophy) {
      trophy.rotation.y += dt * 0.8;
      trophy.position.y = 0.99 + Math.sin(t * 2) * 0.03;
      wobble = Math.max(0, wobble - dt * 2);
      iceBits.scale.setScalar(1 + Math.sin(t * 40) * 0.05 * wobble);
    }
    if (confettiT > 0) {
      confettiT -= dt;
      for (const c of confetti) {
        c.vy -= 4 * dt;
        c.m.position.x += c.vx * dt;
        c.m.position.y = Math.max(0.06, c.m.position.y + c.vy * dt);
        c.m.position.z += c.vz * dt;
        c.m.rotation.x += dt * 6;
        c.m.rotation.y += dt * 4;
        if (c.m.position.y <= 0.06) c.vx = c.vz = 0;
        if (confettiT <= 0) c.m.visible = false;
      }
    }
    // the mat ripples when you land on it
    const hop = kit.jumping();
    const onMat = Math.abs(player.x - tx) < (tw - 0.2) / 2 && Math.abs(player.z) < (td - 0.2) / 2;
    if (onMat && prevHop > 0.12 && hop <= 0.02) ripple(player.x, player.z);
    prevHop = hop;
    applyRipple(dt);
    matMesh.position.y = 0.2;
  });
};
