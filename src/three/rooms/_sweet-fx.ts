import * as THREE from 'three';

/** Shared bits for the two sweet rooms (ice cream shop + chocolate palace). */

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let star: THREE.CanvasTexture | undefined;
/** A soft four-point star for sparkles. */
export function starTexture() {
  return (star ??= canvasTex(64, 64, (g) => {
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(32, 2); g.lineTo(37, 27); g.lineTo(62, 32); g.lineTo(37, 37);
    g.lineTo(32, 62); g.lineTo(27, 37); g.lineTo(2, 32); g.lineTo(27, 27);
    g.closePath();
    g.fill();
  }));
}

let glow: THREE.CanvasTexture | undefined;
/** A big soft radial glow (for a halo behind something). */
export function glowTexture() {
  return (glow ??= canvasTex(128, 128, (g) => {
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 62);
    grd.addColorStop(0, 'rgba(255,240,170,1)');
    grd.addColorStop(0.5, 'rgba(255,200,80,0.45)');
    grd.addColorStop(1, 'rgba(255,200,80,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
  }));
}

let flow: THREE.CanvasTexture | undefined;
/** Tileable (vertically and horizontally) swirly chocolate. */
function flowBase() {
  return (flow ??= canvasTex(128, 256, (g) => {
    g.fillStyle = '#4a2112';
    g.fillRect(0, 0, 128, 256);
    const lines: [number, string, number][] = [[6, '#6a3319', 9], [5, '#8a4a25', 4], [4, '#37170b', 7]];
    for (const [k, col, wd] of lines) {
      for (let i = 0; i < 4; i++) {
        g.strokeStyle = col;
        g.lineWidth = wd;
        g.beginPath();
        const x0 = 16 + i * 32 + (k % 3) * 7;
        for (let y = 0; y <= 256; y += 8) {
          const x = x0 + Math.sin((y / 256) * Math.PI * 2 * (k % 3 + 1) + i) * 9;
          if (y === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
    }
    g.fillStyle = 'rgba(255,210,150,0.5)';
    for (let i = 0; i < 18; i++) g.fillRect((i * 37) % 128, (i * 71) % 256, 3, 14);
  }));
}

/** A glossy chocolate whose texture you scroll (`tex.offset.y += dt * speed`) to make it flow. */
export function chocolateFlow(repeatX: number, repeatY: number) {
  const tex = flowBase().clone();
  tex.needsUpdate = true;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  const material = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 });
  return { tex, material };
}

export type Sparkles = { points: THREE.Points; update: (dt: number, now: number, k: number) => void };

/** Twinkling stars drifting upwards inside a box. k (0..1) is how bright they are; 0 hides them. */
export function makeSparkles(
  count: number,
  box: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number },
  color: THREE.ColorRepresentation,
  size: number,
  rise = 0.3,
): Sparkles {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  const speed = new Float32Array(count);
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = rnd(box.x0, box.x1);
    pos[i * 3 + 1] = rnd(box.y0, box.y1);
    pos[i * 3 + 2] = rnd(box.z0, box.z1);
    phase[i] = Math.random() * 6.28;
    speed[i] = rise * rnd(0.5, 1.5);
  }
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(pos, 3);
  const colAttr = new THREE.BufferAttribute(col, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('color', colAttr);
  const mat = new THREE.PointsMaterial({
    size, map: starTexture(), vertexColors: true, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  const base = new THREE.Color(color);
  return {
    points,
    update(dt, now, k) {
      points.visible = k > 0.01;
      if (!points.visible) return;
      for (let i = 0; i < count; i++) {
        let y = pos[i * 3 + 1] + speed[i] * dt;
        if (y > box.y1) {
          y = box.y0;
          pos[i * 3] = rnd(box.x0, box.x1);
          pos[i * 3 + 2] = rnd(box.z0, box.z1);
        }
        pos[i * 3 + 1] = y;
        const b = k * (0.5 + 0.5 * Math.sin(now / 1000 * (2 + phase[i]) + phase[i] * 20));
        col[i * 3] = base.r * b;
        col[i * 3 + 1] = base.g * b;
        col[i * 3 + 2] = base.b * b;
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    },
  };
}
