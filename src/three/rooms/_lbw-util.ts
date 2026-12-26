import * as THREE from 'three';
import type { RoomKit } from './kit';

/** Small shared helpers for the lounge, bedroom and waterpark furnishers. */

const geos = new Map<string, THREE.BufferGeometry>();
/** A geometry made once and reused (the room rebuild won't dispose it). */
export function shared<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  let g = geos.get(key) as T | undefined;
  if (!g) {
    g = make();
    g.userData.shared = true;
    geos.set(key, g);
  }
  return g;
}

export function put<T extends THREE.Object3D>(kit: RoomKit, o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z);
  kit.group.add(o);
  return o;
}

/** A cylinder (or cone when rTop differs) standing on y, added to the room. */
export function cyl(kit: RoomKit, r: number, h: number, mat: THREE.Material, x: number, y: number, z: number, seg = 20, rTop = r) {
  const g = shared(`cyl|${r}|${rTop}|${h}|${seg}`, () => new THREE.CylinderGeometry(rTop, r, h, seg));
  return put(kit, new THREE.Mesh(g, mat), x, y + h / 2, z);
}

/** A sphere (optionally squashed) centred on y. */
export function sphere(kit: RoomKit, r: number, mat: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) {
  const g = shared(`sph|${r}`, () => new THREE.SphereGeometry(r, 20, 14));
  const m = put(kit, new THREE.Mesh(g, mat), x, y, z);
  m.scale.set(sx, sy, sz);
  return m;
}

/** A torus lying flat (a ring on the floor) unless you rotate it. */
export function ring(kit: RoomKit, R: number, r: number, mat: THREE.Material, x: number, y: number, z: number) {
  const g = shared(`tor|${R}|${r}`, () => new THREE.TorusGeometry(R, r, 12, 36));
  const m = put(kit, new THREE.Mesh(g, mat), x, y, z);
  m.rotation.x = Math.PI / 2;
  return m;
}

const sidedCache = new Map<string, THREE.MeshPhysicalMaterial>();
/** A glossy material you can see from both sides (slides, buckets). */
export function sided(color: THREE.ColorRepresentation, opacity = 1) {
  const key = `${new THREE.Color(color).getHexString()}|${opacity}`;
  let m = sidedCache.get(key);
  if (!m) {
    m = new THREE.MeshPhysicalMaterial({
      color, side: THREE.DoubleSide, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15,
      ...(opacity < 1 ? { transparent: true, opacity } : {}),
    });
    sidedCache.set(key, m);
  }
  return m;
}

/**
 * Sweep a 2D profile along a curve: a slide channel. Profile points are [sideways, up] metres.
 * UVs: u runs along the slide (every `uvLen` metres = 1), v across it.
 */
export function loft(curve: THREE.Curve<THREE.Vector3>, profile: [number, number][], segs: number, uvLen = 1) {
  const up = new THREE.Vector3(0, 1, 0);
  const len = curve.getLength();
  const n = profile.length;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    const side = new THREE.Vector3().crossVectors(tan, up).normalize();
    const lift = new THREE.Vector3().crossVectors(side, tan).normalize();
    for (let j = 0; j < n; j++) {
      const [s, u] = profile[j];
      pos.push(p.x + side.x * s + lift.x * u, p.y + side.y * s + lift.y * u, p.z + side.z * s + lift.z * u);
      uv.push((t * len) / uvLen, j / (n - 1));
    }
    if (i < segs) {
      for (let j = 0; j < n - 1; j++) {
        const a = i * n + j;
        const b = a + n;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export type Burst = {
  /** Fire one particle. Size is its scale; colour optional (needs a white-ish material). */
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color?: THREE.ColorRepresentation): void;
};

/** A pool of flying bits (splash drops, confetti) drawn as ONE InstancedMesh. */
export function makeBurst(kit: RoomKit, o: { count: number; geo: THREE.BufferGeometry; mat: THREE.Material; gravity: number; floorY?: number; spin?: boolean }): Burst {
  const N = o.count;
  const mesh = new THREE.InstancedMesh(o.geo, o.mat, N);
  mesh.frustumCulled = false;
  mesh.userData.noShadow = true;
  const P = new Float32Array(N * 3);
  const V = new Float32Array(N * 3);
  const life = new Float32Array(N);
  const max = new Float32Array(N);
  const size = new Float32Array(N);
  const alive = new Uint8Array(N);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  dummy.scale.setScalar(0);
  dummy.updateMatrix();
  for (let i = 0; i < N; i++) {
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, col.set('#ffffff'));
  }
  kit.group.add(mesh);
  let next = 0;
  let live = 0;
  const floorY = o.floorY ?? 0.02;

  kit.frame((dt, now) => {
    if (!live) return;
    live = 0;
    let dirty = false;
    for (let i = 0; i < N; i++) {
      if (!alive[i]) continue;
      life[i] -= dt;
      const k = i * 3;
      V[k + 1] -= o.gravity * dt;
      P[k] += V[k] * dt;
      P[k + 1] += V[k + 1] * dt;
      P[k + 2] += V[k + 2] * dt;
      if (life[i] <= 0 || (P[k + 1] < floorY && V[k + 1] < 0)) {
        alive[i] = 0;
        dummy.scale.setScalar(0);
        dummy.position.set(0, -50, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        dirty = true;
        continue;
      }
      live++;
      const f = Math.min(1, life[i] / 0.35, (max[i] - life[i]) / 0.08 + 0.2);
      dummy.position.set(P[k], P[k + 1], P[k + 2]);
      dummy.scale.setScalar(size[i] * f);
      if (o.spin) dummy.rotation.set(now / 300 + i, now / 220 + i * 2, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      dirty = true;
    }
    if (dirty) mesh.instanceMatrix.needsUpdate = true;
  });

  return {
    emit(x, y, z, vx, vy, vz, lifeS, sz, color) {
      const i = next;
      next = (next + 1) % N;
      const k = i * 3;
      P[k] = x; P[k + 1] = y; P[k + 2] = z;
      V[k] = vx; V[k + 1] = vy; V[k + 2] = vz;
      life[i] = max[i] = lifeS;
      size[i] = sz;
      alive[i] = 1;
      live++;
      if (color !== undefined) {
        mesh.setColorAt(i, col.set(color));
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },
  };
}

export const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Any geometry + material, added to the room at x, y, z. */
export function mesh(kit: RoomKit, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) {
  return put(kit, new THREE.Mesh(geo, mat), x, y, z);
}
