/** Pure movement maths for moving platforms and patrolling critters. */

/** 0 → 1 → 0 triangle wave: `t` seconds into a trip that takes `period` seconds one way. */
export function pingPong(t: number, period: number): number {
  if (period <= 0) return 0;
  const p = (((t / period) % 2) + 2) % 2; // 0..2
  return p <= 1 ? p : 2 - p;
}

/** Ease the ends a little so platforms slow at the turn (kinder to land on). */
export function smooth(u: number): number {
  return u * u * (3 - 2 * u);
}

export type MoverSpec = { x: number; y: number; dx?: number; dy?: number; speed?: number; phase?: number };

/** Length of the path in pixels. */
export function pathLength(m: MoverSpec): number {
  return Math.hypot(m.dx ?? 0, m.dy ?? 0);
}

/** Where a moving platform is `t` seconds after the level started. Speed is px/second. */
export function moverAt(m: MoverSpec, t: number): { x: number; y: number } {
  const len = pathLength(m);
  const speed = m.speed ?? 90;
  if (len === 0 || speed <= 0) return { x: m.x, y: m.y };
  const u = smooth(pingPong(t + (m.phase ?? 0) * (len / speed), len / speed));
  return { x: m.x + (m.dx ?? 0) * u, y: m.y + (m.dy ?? 0) * u };
}

export type CritterSpec = { x: number; range: number; speed?: number; phase?: number };

/** x position and facing (+1 right / -1 left) of a patrolling critter at time `t` seconds. */
export function critterAt(c: CritterSpec, t: number): { x: number; dir: 1 | -1 } {
  const speed = c.speed ?? 70;
  const span = c.range * 2;
  if (span <= 0 || speed <= 0) return { x: c.x, dir: 1 };
  const trip = span / speed;
  const tt = t + (c.phase ?? 0) * trip;
  const u = pingPong(tt, trip);
  const forward = (((tt / trip) % 2) + 2) % 2 <= 1;
  return { x: c.x - c.range + span * u, dir: forward ? 1 : -1 };
}

/** Did the player land on top of the critter (a bop) rather than run into its side? */
export function isBop(playerBottom: number, playerVy: number, critterTop: number, critterHeight: number): boolean {
  return playerVy > 0 && playerBottom <= critterTop + critterHeight * 0.6;
}

/** How fast (px/second) a moving platform is going at time `t`: the slope of its path. */
export function moverVelocity(m: MoverSpec, t: number): { x: number; y: number } {
  const h = 0.02;
  const a = moverAt(m, t - h);
  const b = moverAt(m, t + h);
  return { x: (b.x - a.x) / (2 * h), y: (b.y - a.y) / (2 * h) };
}

export const MOVER_SNAP_PX = 24;
export const MOVER_PULL_MAX = 60;

/** How to drive a platform sitting at (px,py): snap if far off its path, else path velocity plus a clamped pull back. */
export function moverDrive(m: MoverSpec, t: number, px: number, py: number): { snap: boolean; x: number; y: number; vx: number; vy: number } {
  const at = moverAt(m, t);
  const v = moverVelocity(m, t);
  const gx = at.x - px, gy = at.y - py;
  if (Math.hypot(gx, gy) > MOVER_SNAP_PX) return { snap: true, x: at.x, y: at.y, vx: v.x, vy: v.y };
  const c = (g: number) => Math.max(-MOVER_PULL_MAX, Math.min(MOVER_PULL_MAX, g * 4));
  return { snap: false, x: at.x, y: at.y, vx: v.x + c(gx), vy: v.y + c(gy) };
}

/** Holes that are side by side make one pool: [first, how many]. */
export function joined(cells: number[]): [number, number][] {
  const out: [number, number][] = [];
  for (const c of [...new Set(cells)].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && last[0] + last[1] === c) last[1]++;
    else out.push([c, 1]);
  }
  return out;
}
