/** Builds a track's 3D world (road ribbon, kerbs, scenery) from its spline data. */
import * as THREE from 'three';
import { bounds, pointAt, project, type Track, type Theme } from './track.ts';

const THEMES: Record<Theme, { sky: string; ground: string; road: string; kerbA: string; kerbB: string; fog: string }> = {
  garden: { sky: '#8fd6ff', ground: '#7fd46a', road: '#c9b48c', kerbA: '#ff5f7e', kerbB: '#ffffff', fog: '#cdeeff' },
  candy: { sky: '#ffc4e8', ground: '#ffe3f1', road: '#b57cff', kerbA: '#ff6fb5', kerbB: '#fff6b0', fog: '#ffe0f2' },
  jungle: { sky: '#9fe0c0', ground: '#3f9a52', road: '#a37a4d', kerbA: '#ffd23f', kerbB: '#4b2f1a', fog: '#b9ecd0' },
};

function rng(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A hand-scribbled paper texture for the ground, so it reads as crayon not plastic. */
function scribble(base: string, seed: number) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  const r = rng(seed);
  for (let i = 0; i < 260; i++) {
    g.strokeStyle = `rgba(0,0,0,${0.03 + r() * 0.05})`;
    g.lineWidth = 1 + r() * 2;
    const x = r() * 256;
    const y = r() * 256;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (r() - 0.5) * 22, y + (r() - 0.5) * 22);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export type World = { group: THREE.Group; sky: THREE.Color; fog: THREE.Color; boxMeshes: THREE.Object3D[]; update(t: number): void };

export function buildWorld(track: Track): World {
  const th = THEMES[track.def.theme];
  const group = new THREE.Group();
  const B = bounds(track);
  const cx = (B.minX + B.maxX) / 2;
  const cz = (B.minZ + B.maxZ) / 2;

  const gtex = scribble(th.ground, track.def.seed);
  gtex.repeat.set(60, 60);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: gtex }));
  ground.position.set(cx, -0.02, cz);
  group.add(ground);

  // road ribbon with kerbs, built from the samples
  const N = track.samples.length;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const road = new THREE.Color(th.road);
  const kA = new THREE.Color(th.kerbA);
  const kB = new THREE.Color(th.kerbB);
  const push = (x: number, y: number, z: number, c: THREE.Color) => { pos.push(x, y, z); col.push(c.r, c.g, c.b); };
  for (let i = 0; i <= N; i++) {
    const s = track.samples[i % N];
    const nx = -s.tz;
    const nz = s.tx;
    const stripe = Math.floor(i / 2) % 2 === 0 ? kA : kB;
    const shade = road.clone().multiplyScalar(0.94 + 0.06 * ((i >> 2) % 2));
    const rows: [number, number, THREE.Color, number][] = [
      [-s.w - 1.6, 0.03, stripe, 0], [-s.w, 0.03, stripe, 0], [-s.w, 0.05, shade, 0], [s.w, 0.05, shade, 0], [s.w, 0.03, stripe, 0], [s.w + 1.6, 0.03, stripe, 0],
    ];
    for (const [o, y, c] of rows) push(s.x + nx * o, y, s.z + nz * o, c);
  }
  for (let i = 0; i < N; i++) {
    const a = i * 6;
    const b = (i + 1) * 6;
    for (let k = 0; k < 5; k++) idx.push(a + k, b + k, a + k + 1, a + k + 1, b + k, b + k + 1);
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  rg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  rg.setIndex(idx);
  rg.computeVertexNormals();
  const roadMesh = new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  group.add(roadMesh);

  // start line: a checkered strip across the road
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 16;
  const cg = cv.getContext('2d')!;
  for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { cg.fillStyle = (i + j) % 2 ? '#fff' : '#222'; cg.fillRect(i * 8, j * 8, 8, 8); }
  const ct = new THREE.CanvasTexture(cv);
  ct.magFilter = THREE.NearestFilter;
  const p0 = pointAt(track, 0);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(p0.w * 2, 2.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: ct }));
  line.position.set(p0.x, 0.07, p0.z);
  line.rotation.y = Math.atan2(p0.tx, p0.tz) + Math.PI / 2;
  // plane's long axis is x; rotate so it lies across the road
  line.rotation.y = Math.atan2(p0.tx, p0.tz);
  group.add(line);
  // an arch over the start
  const archMat = new THREE.MeshLambertMaterial({ color: '#ff5f7e' });
  for (const side of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 8, 8), archMat);
    pole.position.set(p0.x - p0.tz * side * (p0.w + 2), 4, p0.z + p0.tx * side * (p0.w + 2));
    group.add(pole);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(p0.w * 2 + 5, 1.6, 0.5), new THREE.MeshBasicMaterial({ map: ct }));
  bar.position.set(p0.x, 8, p0.z);
  bar.rotation.y = Math.atan2(p0.tx, p0.tz) + Math.PI / 2;
  bar.rotation.y = Math.atan2(p0.tx, p0.tz) + Math.PI / 2 - Math.PI / 2;
  group.add(bar);

  // scenery: instanced props scattered away from the road
  const r = rng(track.def.seed);
  const props: { geo: THREE.BufferGeometry; mat: THREE.Material; ys: number; items: THREE.Matrix4[] }[] = [];
  const mk = (geo: THREE.BufferGeometry, hex: string) => { const e = { geo, mat: new THREE.MeshLambertMaterial({ color: hex }), ys: 0, items: [] as THREE.Matrix4[] }; props.push(e); return e; };
  const kinds: { trunk?: ReturnType<typeof mk>; top: ReturnType<typeof mk>; top2?: ReturnType<typeof mk>; h: number }[] = [];
  if (track.def.theme === 'garden') {
    kinds.push({ trunk: mk(new THREE.CylinderGeometry(0.4, 0.55, 3, 7), '#8a5a33'), top: mk(new THREE.SphereGeometry(2.8, 8, 6), '#3fae4a'), h: 3.5 });
    kinds.push({ top: mk(new THREE.SphereGeometry(0.8, 6, 5), '#ff7ac6'), h: 0.6 });
    kinds.push({ top: mk(new THREE.BoxGeometry(1.2, 1.4, 6), '#fff6e5'), h: 0.7 });
  } else if (track.def.theme === 'candy') {
    kinds.push({ trunk: mk(new THREE.CylinderGeometry(0.25, 0.25, 4, 6), '#fff'), top: mk(new THREE.SphereGeometry(2, 10, 8), '#ff5fb0'), h: 4.5 });
    kinds.push({ top: mk(new THREE.SphereGeometry(1.8, 8, 6), '#7ee8c2'), h: 0.6 });
    kinds.push({ top: mk(new THREE.ConeGeometry(1.6, 3.4, 8), '#ffd23f'), h: 1.7 });
  } else {
    kinds.push({ trunk: mk(new THREE.CylinderGeometry(0.35, 0.5, 6, 6), '#6b4528'), top: mk(new THREE.ConeGeometry(3.6, 2.2, 6), '#1f8f45'), top2: mk(new THREE.ConeGeometry(2.6, 2, 6), '#2fb85a'), h: 6 });
    kinds.push({ top: mk(new THREE.DodecahedronGeometry(1.8), '#8a8a8a'), h: 0.8 });
    kinds.push({ top: mk(new THREE.ConeGeometry(1.4, 3, 5), '#ff7a3d'), h: 1.5 });
  }
  const tmp = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  let placed = 0;
  for (let tries = 0; tries < 2600 && placed < 520; tries++) {
    const x = B.minX - 90 + r() * (B.maxX - B.minX + 180);
    const z = B.minZ - 90 + r() * (B.maxZ - B.minZ + 180);
    const pr = project(track, x, z);
    if (pr.dist < pr.w + 12) continue;
    const k = kinds[Math.floor(r() * kinds.length)];
    const sc = 0.7 + r() * 0.9;
    q.setFromEuler(new THREE.Euler(0, r() * 6.28, 0));
    if (k.trunk) {
      k.trunk.items.push(tmp.compose(new THREE.Vector3(x, 1.5 * sc, z), q, new THREE.Vector3(sc, sc, sc)).clone());
      k.top.items.push(tmp.compose(new THREE.Vector3(x, k.h * sc + (track.def.theme === 'jungle' ? 0 : 1), z), q, new THREE.Vector3(sc, sc, sc)).clone());
      k.top2?.items.push(tmp.compose(new THREE.Vector3(x, (k.h + 1.6) * sc, z), q, new THREE.Vector3(sc, sc, sc)).clone());
    } else {
      k.top.items.push(tmp.compose(new THREE.Vector3(x, k.h * sc, z), q, new THREE.Vector3(sc, sc, sc)).clone());
    }
    placed++;
  }
  for (const p of props) {
    if (!p.items.length) continue;
    const im = new THREE.InstancedMesh(p.geo, p.mat, p.items.length);
    p.items.forEach((m, i) => im.setMatrixAt(i, m));
    group.add(im);
  }

  const boxMeshes: THREE.Object3D[] = [];
  return {
    group, sky: new THREE.Color(th.sky), fog: new THREE.Color(th.fog), boxMeshes,
    update(t) { for (const b of boxMeshes) { b.rotation.y = t * 1.6; b.position.y = 1.1 + Math.sin(t * 3 + b.id) * 0.18; } },
  };
}
