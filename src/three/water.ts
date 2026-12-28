import * as THREE from 'three';

/**
 * The one look for all water in the house (decision 0038): a net of light that drifts, foam along the banks, lighter
 * where it is shallow, and little ripples that catch the light. Drawn by the graphics chip, so it costs next to nothing.
 */
export type WaterLook = {
  /** How big it is in metres: along the way it runs, and across. */
  long: number;
  across: number;
  /** It goes round and meets itself, so the pattern has to join up. */
  loop?: boolean;
  /** Foam along the two banks, or all the way round. */
  foam?: 'banks' | 'round';
  opacity?: number;
  /** How bumpy: 1 is a calm river. */
  ripple?: number;
  deep?: THREE.ColorRepresentation;
  shallow?: THREE.ColorRepresentation;
  side?: THREE.Side;
};
export type Water = { material: THREE.MeshPhysicalMaterial; /** Move on: `metres` is how far the current went. */ flow: (dt: number, metres: number) => void };

const TILE = 2.4; // metres of water in one picture

let picture: THREE.DataTexture | undefined;
/** Red: a net of light. Green: soft hills. Blue and alpha: which way the hills lean. It repeats on every side. */
function net() {
  if (picture) return picture;
  const S = 256, N = 6, TAU = Math.PI * 2, data = new Uint8Array(S * S * 4);
  let seed = 41;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const dots = Array.from({ length: N * N }, () => [0.12 + r() * 0.76, 0.12 + r() * 0.76]);
  const hills = [[1, 2, 0.3], [2, -1, 1.7], [3, 2, 4.1], [-2, 3, 2.6], [4, -3, 5.2]];
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = i / S, y = j / S;
    // nearest two dots: light gathers where they are equally far
    const gx = x * N + Math.sin(y * TAU * 2) * 0.12, gy = y * N + Math.sin(x * TAU * 2) * 0.12;
    let a = 9, b = 9;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
      const cx = Math.floor(gx) + u, cy = Math.floor(gy) + v, d = dots[((cy + N) % N) * N + ((cx + N) % N)];
      const q = Math.hypot(cx + d[0] - gx, cy + d[1] - gy);
      if (q < a) { b = a; a = q; } else if (q < b) b = q;
    }
    let h = 0, dx = 0, dy = 0;
    for (const [m, n, turn] of hills) {
      const w = (m * x + n * y) * TAU + turn;
      h += Math.sin(w); dx += Math.cos(w) * m; dy += Math.cos(w) * n;
    }
    const at = (j * S + i) * 4;
    data[at] = byte(Math.max(0, 1 - (b - a) * 2.4) ** 2);
    data[at + 1] = byte(0.5 + h / 8);
    data[at + 2] = byte(0.5 + dx / 24);
    data[at + 3] = byte(0.5 + dy / 24);
  }
  picture = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  picture.wrapS = picture.wrapT = THREE.RepeatWrapping;
  picture.magFilter = THREE.LinearFilter;
  picture.minFilter = THREE.LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.anisotropy = 4;
  picture.needsUpdate = true;
  return picture;
}

/** The shape needs `uv` running 0 to 1 along the water and 0 to 1 across it. */
export function makeWater({ long, across, loop, foam = 'banks', opacity = 1, ripple = 1, deep = '#1595e0', shallow = '#5fd6fa', side = THREE.FrontSide }: WaterLook): Water {
  const tiles = new THREE.Vector2(loop ? Math.max(1, Math.round(long / TILE)) : long / TILE, across / TILE);
  const move = new THREE.Vector4(0, 0, 0.37, 0.61);
  const mine = {
    wNet: { value: net() }, wTiles: { value: tiles }, wMove: { value: move }, wSize: { value: new THREE.Vector2(foam === 'round' ? long : 1e4, across) },
    wDeep: { value: new THREE.Color(deep) }, wShallow: { value: new THREE.Color(shallow) }, wRipple: { value: ripple },
  };
  const material = new THREE.MeshPhysicalMaterial({ roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.06, transparent: opacity < 1, opacity, side });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, mine);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWater;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvWater = uv;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vWater;
uniform sampler2D wNet; uniform vec2 wTiles, wSize; uniform vec4 wMove; uniform vec3 wDeep, wShallow; uniform float wRipple;`)
      .replace('#include <map_fragment>', `vec2 wAt = vWater * wTiles;
vec4 wA = texture2D(wNet, wAt + wMove.xy), wB = texture2D(wNet, wAt + wMove.zw);
vec2 wIn = min(vWater, 1.0 - vWater) * wSize;
float wEdge = min(wIn.x, wIn.y), wLight = clamp(wA.r * wB.r * 1.5 + max(wA.r, wB.r) * 0.2, 0.0, 1.0);
float wHill = (wA.g + wB.g) * 0.5, wRag = (wA.g - wB.g) * 0.09 + (wA.r - 0.3) * 0.03;
float wFoam = 1.0 - smoothstep(0.055, 0.075, wEdge + wRag);
wFoam = max(wFoam, 0.6 * (1.0 - smoothstep(0.01, 0.022, abs(wEdge + wRag * 1.6 - 0.16))));
vec3 wCol = mix(wShallow, wDeep, smoothstep(0.0, 0.5, wEdge) * (0.55 + 0.6 * (1.0 - wHill)));
wCol = mix(wCol, vec3(0.86, 0.98, 1.0), wLight * 0.75);
diffuseColor.rgb = mix(wCol, vec3(1.0), wFoam);
diffuseColor.a = mix(diffuseColor.a, 1.0, max(wFoam, wLight * 0.4));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
vec2 wLean = (wA.ba + wB.ba - 1.0) * wRipple * (1.0 - wFoam);
normal = normalize(normal + mat3(viewMatrix) * vec3(wLean.x, 0.0, wLean.y) * 0.32);`)
      .replace('#include <clearcoat_normal_fragment_begin>', 'vec3 clearcoatNormal = normal;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.75, 0.95, 1.0) * wLight * 0.12;');
  };
  const wrap = (v: number) => v - Math.floor(v);
  return {
    material,
    // two nets, one a little quicker: where they cross, the light twinkles
    flow: (dt, metres) => {
      const along = metres / TILE;
      move.set(wrap(move.x - along * 0.88 + dt * 0.012), wrap(move.y + dt * 0.017), wrap(move.z - along * 1.1 - dt * 0.014), wrap(move.w - dt * 0.021));
    },
  };
}
