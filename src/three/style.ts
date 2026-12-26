import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * The inside-the-car look: "Like smooth 3D blocks" (Design Studio 2026-12-12),
 * glossy toy blocks with rounded shiny edges. Inside the car first; outside stays crayon.
 */

const mats = new Map<string, THREE.MeshPhysicalMaterial>();

/** A shiny plastic-toy material. Cached per colour + finish, so reuse is cheap. */
export function glossy(color: THREE.ColorRepresentation, finish: 'shiny' | 'soft' | 'glow' | 'glass' = 'shiny') {
  const key = `${new THREE.Color(color).getHexString()}|${finish}`;
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshPhysicalMaterial({
      color,
      roughness: finish === 'soft' ? 0.65 : 0.28,
      clearcoat: finish === 'soft' ? 0.1 : 1,
      clearcoatRoughness: 0.15,
      ...(finish === 'glow' ? { emissive: new THREE.Color(color), emissiveIntensity: 0.9 } : {}),
      ...(finish === 'glass' ? { transparent: true, opacity: 0.45, roughness: 0.05 } : {}),
    });
    mats.set(key, m);
  }
  return m;
}

const geos = new Map<string, THREE.BufferGeometry>();

/** A box with rounded edges (radius scales with the smallest side). Shared geometry: don't dispose. */
export function roundedBox(w: number, h: number, d: number) {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}`;
  let g = geos.get(key);
  if (!g) {
    const r = Math.min(0.12, Math.min(w, h, d) * 0.25);
    g = new RoundedBoxGeometry(w, h, d, 3, r);
    g.userData.shared = true;
    geos.set(key, g);
  }
  return g;
}

/** Turn a CSS colour (including "hsl(h s% l%)") into something THREE.Color understands. */
export function cssColor(fill: string) {
  const m = /^hsl\(\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%\s*\)$/.exec(fill);
  return m ? `hsl(${m[1]}, ${m[2]}%, ${m[3]}%)` : fill;
}
