/** Draws pieces on a 2D canvas from their shapes: on the paper, and as a little picture for the tray. */
import { colorOf, kindOf, partColor, partsOf, pointsOf, shade, tip, type P3, type Part, type Piece } from './pieces.ts';

type P2 = [number, number];
/** The outline around some points. */
function hull(points: P2[]): P2[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (l: P2[]) => { const h: P2[] = []; for (const q of l) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(p), ...half(p.reverse())];
}
function trace(ctx: CanvasRenderingContext2D, l: P2[]) {
  l.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

const FACES: [P3, number[]][] = [[[1, 0, 0], [4, 5, 7, 6]], [[-1, 0, 0], [0, 1, 3, 2]], [[0, 1, 0], [2, 3, 7, 6]], [[0, -1, 0], [0, 1, 5, 4]], [[0, 0, 1], [1, 3, 7, 5]], [[0, 0, -1], [0, 2, 6, 4]]];

type Seen = { part: Part; at: P3[] };
/** Worked out once for each way a piece is turned. */
const shapesOf = new WeakMap<Part[], Map<string, Seen[]>>();
/** What lies on top of or in front of something is drawn after it; the rest goes by how near it is. */
function backToFront(list: Seen[], near: (p: P3) => number): Seen[] {
  const all = list.map((s) => {
    const [x, y, z] = [0, 1, 2].map((i) => { const v = s.at.map((p) => p[i]); return [Math.min(...v), Math.max(...v)]; });
    return { s, x, y, z, depth: s.at.reduce((a, p) => a + near(p), 0) / s.at.length };
  }).sort((a, b) => a.depth - b.depth);
  const apart = (a: number[], b: number[]) => a[0] >= b[1] || b[0] >= a[1];
  const above = (a: number[], b: number[]) => a[1] > b[1] && a[0] >= b[0];
  const onTop = (a: number[], b: number[]) => a[1] > b[1] && a[0] > b[0];
  type A = (typeof all)[number];
  const after = (a: A, b: A) => !apart(a.x, b.x) && ((!apart(a.z, b.z) && onTop(a.y, b.y)) || (!apart(a.y, b.y) && above(a.z, b.z) && !onTop(b.y, a.y)));
  const out: Seen[] = [];
  while (all.length) {
    const i = Math.max(0, all.findIndex((a) => !all.some((b) => b !== a && after(a, b) && !after(b, a))));
    out.push(all.splice(i, 1)[0].s);
  }
  return out;
}

/** Every shape of a piece, back to front. `flat` puts a point on the paper; `eye` points at whoever is looking. */
function paint(ctx: CanvasRenderingContext2D, piece: Piece, turn: number, flat: (p: P3) => P2, eye: P3, line: number) {
  const own = colorOf(piece), to = { ry: turn };
  const near = (p: P3) => p[0] * eye[0] + p[1] * eye[1] + p[2] * eye[2];
  const key = `${turn}|${eye[1]}`, parts = partsOf(piece);
  let kept = shapesOf.get(parts);
  if (!kept) shapesOf.set(parts, (kept = new Map()));
  let shapes = kept.get(key);
  if (!shapes) kept.set(key, (shapes = backToFront(parts.map((part) => ({ part, at: pointsOf(part).map((q) => tip(q, to)) })), near)));
  ctx.lineJoin = 'round';
  ctx.lineWidth = line;
  for (const { part, at } of shapes) {
    const c = partColor(part.c, own);
    ctx.strokeStyle = shade(c, -0.45);
    if (part.s === 'box') {
      for (const [normal, corners] of FACES) {
        const n = tip(tip(normal, part), to);
        if (near(n) <= 0.01) continue; // we see its back
        ctx.beginPath();
        trace(ctx, corners.map((i) => flat(at[i])));
        ctx.fillStyle = shade(c, n[1] > 0.5 ? 0.22 : n[0] > 0.3 ? -0.16 : 0);
        ctx.fill();
        ctx.stroke();
      }
      continue;
    }
    const outline = hull(at.map(flat));
    ctx.beginPath();
    trace(ctx, outline);
    if (part.s === 'ring') { // its hole
      const mid: P3 = [0, 1, 2].map((i) => at.reduce((a, p) => a + p[i], 0) / at.length) as P3;
      trace(ctx, hull(at.map((p) => flat([mid[0] + (p[0] - mid[0]) * 0.66, p[1], mid[2] + (p[2] - mid[2]) * 0.66]))));
    }
    ctx.fillStyle = c;
    ctx.fill('evenodd');
    ctx.stroke();
    if (part.s === 'cylinder' && !part.rx && !part.rz) { // its top
      ctx.beginPath();
      trace(ctx, hull(at.filter((_, i) => i % 2).map(flat)));
      ctx.fillStyle = shade(c, 0.22);
      ctx.fill();
      ctx.stroke();
    } else if (part.s === 'ball') { // a little shine
      const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]), a = Math.min(...xs), b = Math.max(...xs), t = Math.min(...ys), u = Math.max(...ys);
      ctx.fillStyle = 'rgba(255,255,255,.4)';
      ctx.beginPath();
      ctx.ellipse(a + (b - a) * 0.36, t + (u - t) * 0.3, (b - a) * 0.13, (u - t) * 0.1, -0.5, 0, 7);
      ctx.fill();
    }
  }
}

/** On the paper, a metre up is drawn this far towards the far wall, so you can see what a thing is. */
export const UP = 0.3;
/**
 * On the paper, seen from above and a little from the front, with its middle at the canvas origin.
 * `k` = pixels in a metre. Its place on the floor is true to size. Things on the near wall lie face up.
 */
export function drawOnPaper(ctx: CanvasRenderingContext2D, piece: Piece, k: number, lift = 0) {
  const nearWall = !!kindOf(piece)?.wall && piece.turn === 4, s = piece.scale * k;
  const low = nearWall ? Math.min(...partsOf(piece).map((p) => p.y)) : 0;
  paint(ctx, piece, nearWall ? 0 : piece.turn * 45, ([x, y, z]) => [x * s, (z - (y - low) * UP) * s - lift * UP * k], [0, 1, UP], Math.max(1, k * 0.018));
}

/** At an angle, filling a square of `size` pixels from the canvas origin. */
function drawSide(ctx: CanvasRenderingContext2D, piece: Piece, size: number) {
  const up = 0.42, turn = kindOf(piece)?.wall ? 0 : -30 /* a picture faces you */, flat = ([x, y, z]: P3): P2 => [x, -y * Math.cos(up) + z * Math.sin(up)];
  const all = partsOf(piece).flatMap((part) => pointsOf(part).map((q) => flat(tip(q, { ry: turn }))));
  const x0 = Math.min(...all.map((p) => p[0])), x1 = Math.max(...all.map((p) => p[0])), y0 = Math.min(...all.map((p) => p[1])), y1 = Math.max(...all.map((p) => p[1]));
  const k = (size * 0.86) / Math.max(x1 - x0, y1 - y0, 0.6);
  paint(ctx, piece, turn, (p) => { const [x, y] = flat(p); return [size / 2 + (x - (x0 + x1) / 2) * k, size / 2 + (y - (y0 + y1) / 2) * k]; }, [0, Math.sin(up), Math.cos(up)], Math.max(1, size * 0.012));
}

/** A little picture of a piece on its own canvas. */
export function pictureOf(piece: Piece, size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size * 2;
  const ctx = c.getContext('2d')!;
  ctx.scale(2, 2);
  drawSide(ctx, piece, size);
  return c;
}
