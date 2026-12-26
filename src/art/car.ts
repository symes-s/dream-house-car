import type Phaser from 'phaser';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import { config, type Room } from '../game-config';
import { clump, finish, makeCanvas, makeTexture, mix, pen } from './sketch';
import { carModel, SIDE_LEFT, WHEEL_BAND, type CarCell, type CarModel, type Icon } from './car-model';

const INK = '#3b3560', WALL = '#c4479b', FLOOR = '#7a4fd0';
const RAINBOW = ['#ff5b5b', '#ff9a3d', '#ffd83d', '#4fc06a', '#4db8ff', '#8a5fe0', '#ff6fc0'];
const flat = (fill: string, extra: Record<string, unknown> = {}) => pen({ fill, fillStyle: 'solid', stroke: INK, strokeWidth: 2, roughness: 0.9, ...extra });

/**
 * The Dream House Car, drawn in code FROM THE PLAN (decisions 0012 and 0024): a dollhouse on wheels with the
 * front wall off, one storey per floor, a cell for every room with its furniture in it, a rainbow slide down the
 * side into a pool, a sunny roof, the driver's dome and the hot tub on its arm. Geometry comes from car-model.ts.
 * Two pictures: `car` on its wheels, and `car-flying` with a rocket in each wheel's place.
 * Once she draws her own on paper, drop the photo in public/drawings/car.png
 * and it will replace this one automatically (see BootScene).
 */
export function drawCar(scene: Phaser.Scene, rooms: Room[] = []) {
  const m = carModel(rooms);
  for (const flying of [false, true]) {
    makeTexture(scene, flying ? 'car-flying' : 'car', m.width, m.height, (rc, ctx) => paintCar(rc, ctx, m, flying && config.car.features.includes('rockets')), { grain: 0.13, sticker: 2 });
  }
}

function paintWheel(rc: RoughCanvas, x: number, y: number, i: number) {
  rc.circle(x, y, 50, flat('#3a3a4c', { strokeWidth: 3 }));
  rc.circle(x, y, 33, flat('#f4f1ff', { strokeWidth: 1.8 }));
  for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 4 + i; rc.line(x - Math.cos(a) * 15, y - Math.sin(a) * 15, x + Math.cos(a) * 15, y + Math.sin(a) * 15, pen({ stroke: INK, strokeWidth: 1.8, roughness: 0.6 })); }
  rc.circle(x, y, 12, flat(RAINBOW[i % RAINBOW.length], { strokeWidth: 1.8 }));
}

/**
 * The car in pieces, big, for the website's front page (decision 0030): the body without its wheels, the wheels in a
 * strip (60px each), and where everything goes. Not used by the game; how to redraw it is in the decision.
 */
export function carInPieces(rooms: Room[], scale = 2) {
  const m = carModel(rooms);
  const top = m.height - WHEEL_BAND;
  const paint = (w: number, h: number, draw: (rc: RoughCanvas, ctx: CanvasRenderingContext2D) => void) =>
    finish(makeCanvas(w * scale, h * scale, (rc, ctx) => { ctx.scale(scale, scale); draw(rc, ctx); }), { grain: 0.13, sticker: 2 * scale });
  return {
    body: paint(m.width, m.height, (rc, ctx) => paintCar(rc, ctx, m, false, false)),
    wheels: paint(m.wheels.length * 60, 60, (rc) => m.wheels.forEach((_, i) => paintWheel(rc, i * 60 + 30, 30, i))),
    data: {
      w: m.width, h: m.height, wheels: m.wheels.map(Math.round),
      rooms: m.cells.filter((c) => c.kind === 'room').map((c) => ({ name: c.name, x: Math.round(SIDE_LEFT + c.x), y: top - (c.floor + c.floors) * m.storeyH, w: Math.round(c.w), h: c.floors * m.storeyH })),
    },
  };
}

/** Where the flames come out, from the picture's middle, for a car `w` wide. Her own drawing gets four, spread out. */
export function rocketsOf(rooms: Room[], w: number): number[] {
  const m = carModel(rooms);
  return m.width === w ? m.wheels.map((x) => x - w / 2) : [-0.3, -0.1, 0.1, 0.3].map((f) => f * w);
}

function paintCar(rc: RoughCanvas, ctx: CanvasRenderingContext2D, m: CarModel, flying: boolean, wheels = true) {
  const c = config.car;
  const has = (f: string) => c.features.includes(f);
  const left = SIDE_LEFT, right = left + m.bodyW, bottom = m.height - WHEEL_BAND;
  const drawn = m.storeys + (m.mystery ? 1 : 0);
  const top = bottom - drawn * m.storeyH;
  const rowY = (floor: number) => bottom - floor * m.storeyH; // the floor line under a storey

  paintSlide(rc, ctx, left, top, bottom);
  if (has('hot tub')) paintHotTub(rc, right, bottom - m.storeyH * 1.05, c.hotTubColor);
  paintRoof(rc, left, right, top, has('chimney'));

  // --- the shell: a soft rounded block, like a dollhouse with the front wall off ---
  const r = 18;
  const shell = `M ${left} ${top} L ${right} ${top} L ${right} ${bottom - r} Q ${right} ${bottom} ${right - r} ${bottom} L ${left + r} ${bottom} Q ${left} ${bottom} ${left} ${bottom - r} Z`;
  rc.path(shell, flat('#fffaf0', { stroke: 'none' }));

  // --- the rooms, where the plan puts them, each with its things in it ---
  ctx.save();
  ctx.clip(new Path2D(shell));
  for (const cell of m.cells) {
    const x = left + cell.x, y = rowY(cell.floor + cell.floors), h = cell.floors * m.storeyH, w = cell.w;
    if (w < 4) continue;
    if (cell.kind === 'lift') {
      rc.rectangle(x, y, w, h, flat('#aab3cc', { stroke: '#5d678c' }));
      rc.line(x + w / 2, y, x + w / 2, y + h, pen({ stroke: '#5d678c', strokeWidth: 2 }));
      if (cell.floor === 0) rc.rectangle(x + w * 0.16, y + h * 0.28, w * 0.68, h * 0.66, flat('#ffe98a'));
      continue;
    }
    ctx.fillStyle = cell.color;
    ctx.fillRect(x, y, w, h);
    // felt-tip strokes on the wallpaper, and a floor to stand on
    ctx.strokeStyle = mix(cell.color, '#ffffff', 0.4);
    ctx.lineWidth = 3;
    for (let sx = x - h; sx < x + w; sx += 13) { ctx.beginPath(); ctx.moveTo(Math.max(x, sx), y + h - Math.max(0, x - sx)); ctx.lineTo(Math.min(x + w, sx + h), y + Math.max(0, sx + h - x - w)); ctx.stroke(); }
    ctx.fillStyle = mix(cell.color, '#6b4426', 0.45);
    ctx.fillRect(x, y + h - 9, w, 9);
    if (cell.kind === 'room') furnish(rc, ctx, cell, x, y, w, h, m.storeyH);
    rc.line(x, y, x, y + h, pen({ stroke: WALL, strokeWidth: 4, roughness: 0.9 }));
    rc.line(x + w, y, x + w, y + h, pen({ stroke: WALL, strokeWidth: 4, roughness: 0.9 }));
  }
  ctx.restore();
  // floor lines in fat felt-tip, but not across the middle of a tall room
  for (let f = 0; f <= m.storeys; f++) {
    const through = m.cells.filter((k) => k.kind === 'room' && k.floor < f && k.floor + k.floors > f).map((k) => [left + k.x, left + k.x + k.w]).sort((a, b) => a[0] - b[0]);
    let from = left;
    for (const [a, b] of [...through, [right, right]]) { if (a - from > 4) rc.line(from, rowY(f), a, rowY(f), pen({ stroke: FLOOR, strokeWidth: 5 })); from = b; }
  }

  // the end of a floor where nobody has put a room yet
  for (let f = 0; f < m.storeys; f++) {
    const end = Math.max(0, ...m.cells.filter((k) => k.floor <= f && k.floor + k.floors > f).map((k) => k.x + k.w));
    if (m.bodyW - end > 40) rc.rectangle(left + end + 9, rowY(f + 1) + 10, m.bodyW - end - 18, m.storeyH - 20, pen({ fill: '#efe8ff', hachureGap: 11, fillWeight: 1.6, stroke: '#b9a6ee', strokeWidth: 2.5, strokeLineDash: [10, 9] }));
  }
  // --- the "?" storey: the floor nobody has built yet ---
  if (m.mystery) {
    const y = rowY(m.storeys + 1);
    rc.rectangle(left + 9, y + 9, m.bodyW - 18, m.storeyH - 18, pen({ stroke: '#b9a6ee', strokeWidth: 2.5, strokeLineDash: [10, 9] }));
    ctx.font = `bold ${Math.round(m.storeyH * 0.62)}px "Comic Sans MS", "Chalkboard SE", sans-serif`;
    ctx.fillStyle = '#a48ae8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of [0.25, 0.5, 0.75]) ctx.fillText('?', left + m.bodyW * f, y + m.storeyH / 2 + 2);
  }
  rc.path(shell, pen({ stroke: c.roofColor, strokeWidth: 6, roughness: 1 }));

  // --- the chassis, then wheels on the ground or rockets in the air ---
  rc.path(`M ${left - 8} ${bottom + 2} L ${right + 14} ${bottom + 2} Q ${right + 24} ${bottom + 10} ${right + 12} ${bottom + 20} L ${left - 6} ${bottom + 20} Q ${left - 16} ${bottom + 10} ${left - 8} ${bottom + 2} Z`, flat(c.bodyColor, { strokeWidth: 3 }));
  rc.circle(right + 14, bottom + 10, 18, flat('#fff3a0', { strokeWidth: 2.4 }));
  for (const [i, x] of m.wheels.entries()) {
    if (flying) {
      const y = bottom + 18;
      rc.path(`M ${x - 13} ${y} L ${x + 13} ${y} L ${x + 13} ${y + 28} L ${x - 13} ${y + 28} Z`, flat('#f6f7ff', { strokeWidth: 2.6 }));
      rc.rectangle(x - 13, y + 5, 26, 7, flat(RAINBOW[i % RAINBOW.length], { strokeWidth: 1.6 }));
      rc.polygon([[x - 13, y + 12], [x - 24, y + 32], [x - 13, y + 28]], flat(RAINBOW[i % RAINBOW.length]));
      rc.polygon([[x + 13, y + 12], [x + 24, y + 32], [x + 13, y + 28]], flat(RAINBOW[i % RAINBOW.length]));
      rc.polygon([[x - 8, y + 28], [x + 8, y + 28], [x + 13, y + 38], [x - 13, y + 38]], flat('#6b7288'));
    } else if (wheels) paintWheel(rc, x, m.height - 28, i);
  }
}

/** A rainbow slide from the roof, out and down into a paddling pool that rides along. */
function paintSlide(rc: RoughCanvas, ctx: CanvasRenderingContext2D, left: number, top: number, bottom: number) {
  const P = [[left + 4, top + 10], [left - 74, top + 6], [left - 118, top + (bottom - top) * 0.62], [left - 58, bottom - 12]];
  const at = (t: number) => [0, 1].map((k) => (1 - t) ** 3 * P[0][k] + 3 * (1 - t) ** 2 * t * P[1][k] + 3 * (1 - t) * t * t * P[2][k] + t ** 3 * P[3][k]);
  const run = (a: number, b: number, w: number, color: string) => {
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) { const [x, y] = at(a + ((b - a) * i) / 12); ctx.lineTo(x, y); }
    ctx.stroke();
  };
  for (const t of [0.45, 0.7]) { const [x, y] = at(t); rc.line(x, y, left, y + 14, pen({ stroke: INK, strokeWidth: 4 })); }
  ctx.lineCap = 'round';
  run(0, 1, 31, INK);
  ctx.lineCap = 'butt';
  const n = 9;
  for (let i = 0; i < n; i++) run(i / n, (i + 1.04) / n, 24, RAINBOW[i % RAINBOW.length]);
  for (let i = 1; i < n; i++) run(i / n - 0.004, i / n + 0.004, 26, INK);
  run(0.02, 0.98, 5, 'rgba(255,255,255,.55)');
  const y = bottom - 8;
  rc.path(`M ${left - 112} ${y} L ${left - 8} ${y} L ${left - 16} ${y + 27} L ${left - 104} ${y + 27} Z`, flat('#ffffff', { strokeWidth: 3 }));
  rc.ellipse(left - 60, y + 1, 100, 13, flat('#5cc4ff', { stroke: '#2a7fc0' }));
  clump(rc, [[left - 74, y - 5, 16, 12], [left - 60, y - 9, 18, 16], [left - 46, y - 5, 16, 12]], '#ffffff', '#6fb6e6', 1.2);
}

/** Sun loungers under stripy umbrellas, a roof pool, the chimney, and the dome where the driver sits. */
function paintRoof(rc: RoughCanvas, left: number, right: number, top: number, chimney: boolean) {
  const w = right - left, domeW = Math.min(190, w * 0.4), dx = right - domeW;
  // the dome: seat, steering wheel, flowers on top
  rc.path(`M ${dx} ${top} C ${dx + 6} ${top - 104} ${right - 4} ${top - 104} ${right} ${top} Z`, flat('#dff4ff', { stroke: config.car.roofColor, strokeWidth: 5 }));
  const mid = dx + domeW * 0.5;
  rc.path(`M ${mid - 44} ${top - 3} L ${mid - 44} ${top - 42} Q ${mid - 34} ${top - 50} ${mid - 26} ${top - 40} L ${mid - 24} ${top - 18} L ${mid - 2} ${top - 18} L ${mid - 2} ${top - 3} Z`, flat('#ff8fc7'));
  rc.line(mid + 34, top - 2, mid + 22, top - 28, pen({ stroke: INK, strokeWidth: 3.4 }));
  rc.circle(mid + 20, top - 32, 27, pen({ stroke: INK, strokeWidth: 3.6, roughness: 0.8 }));
  for (const a of [0.3, 1.35, 2.4]) rc.line(mid + 20 - Math.cos(a) * 12, top - 32 - Math.sin(a) * 12, mid + 20 + Math.cos(a) * 12, top - 32 + Math.sin(a) * 12, pen({ stroke: INK, strokeWidth: 2 }));
  for (const [i, f] of [0.32, 0.5, 0.68].entries()) {
    const x = dx + domeW * f, y = top - (i === 1 ? 78 : 73);
    rc.line(x, y + 2, x, y - 14, pen({ stroke: '#3c9455', strokeWidth: 3 }));
    clump(rc, Array.from({ length: 5 }, (_, k) => [x + Math.cos(k * 1.257) * 5.5, y - 20 + Math.sin(k * 1.257) * 5.5, 9] as [number, number, number]), ['#ff7cba', '#b28cff', '#ff9a4d'][i], INK, 1.1);
    rc.circle(x, y - 20, 6, flat('#ffe14d', { strokeWidth: 1 }));
  }
  // the sun deck: as much as fits
  let x = left + 34;
  const end = dx - 6;
  const lounger = () => {
    rc.linearPath([[x, top - 34], [x + 14, top - 14], [x + 50, top - 14]], pen({ stroke: '#a5482f', strokeWidth: 5 }));
    for (const lx of [x + 18, x + 46]) rc.line(lx, top - 13, lx, top - 2, pen({ stroke: '#a5482f', strokeWidth: 3.4 }));
    const ux = x + 62;
    rc.line(ux, top - 2, ux, top - 66, pen({ stroke: '#7a4a2c', strokeWidth: 4 }));
    for (let i = 0; i < 6; i++) { // one stripe of the umbrella after another
      const a0 = Math.PI * (1 + i / 6), a1 = Math.PI * (1 + (i + 1) / 6), at = (a: number) => `${ux + Math.cos(a) * 36} ${top - 62 + Math.sin(a) * 27}`;
      rc.path(`M ${ux} ${top - 62} L ${at(a0)} Q ${ux + Math.cos((a0 + a1) / 2) * 38} ${top - 62 + Math.sin((a0 + a1) / 2) * 29} ${at(a1)} Z`, flat(RAINBOW[i], { strokeWidth: 1.6, roughness: 0.5 }));
    }
    x += 112;
  };
  const pool = () => {
    rc.path(`M ${x - 6} ${top - 25} L ${x + 80} ${top - 25} L ${x + 76} ${top - 2} L ${x - 2} ${top - 2} Z`, flat('#ffffff', { strokeWidth: 3 }));
    rc.ellipse(x + 37, top - 25, 80, 12, flat('#5cc4ff', { stroke: '#2a7fc0' }));
    x += 100;
  };
  const stack = () => {
    rc.rectangle(x, top - 46, 26, 45, flat('#d9765a', { strokeWidth: 2.6 }));
    for (const y of [top - 32, top - 18]) rc.line(x, y, x + 26, y, pen({ stroke: '#8f3f2c', strokeWidth: 1.6 }));
    rc.rectangle(x - 4, top - 53, 34, 9, flat('#b85a42'));
    x += 48;
  };
  if (end - x > 94) lounger();
  if (chimney && end - x > 34) stack();
  if (end - x > 84) pool();
  if (end - x > 94) lounger();
}

function paintHotTub(rc: RoughCanvas, right: number, y: number, water: string) {
  rc.line(right, y, right + 112, y, pen({ stroke: INK, strokeWidth: 5 }));
  rc.line(right, y + 36, right + 36, y, pen({ stroke: INK, strokeWidth: 4 }));
  rc.path(`M ${right + 40} ${y - 14} Q ${right + 44} ${y + 26} ${right + 76} ${y + 26} Q ${right + 108} ${y + 26} ${right + 112} ${y - 14} Z`, flat('#fffdf5', { strokeWidth: 3 }));
  rc.ellipse(right + 76, y - 14, 70, 15, flat(water, { stroke: '#2a8db5' }));
  for (const [dx, dy, d] of [[60, -20, 9], [74, -25, 12], [90, -19, 8], [82, -36, 7]]) rc.circle(right + dx, y + dy, d, flat('#ffffff', { stroke: '#6fc0e6', strokeWidth: 1.4 }));
  const ux = right + 46;
  rc.line(ux, y - 14, ux, y - 66, pen({ stroke: '#7a4a2c', strokeWidth: 3.6 }));
  for (let i = 0; i < 4; i++) rc.polygon([[ux, y - 84], [ux - 32 + i * 16, y - 56], [ux - 16 + i * 16, y - 56]], flat(i % 2 ? '#ffffff' : '#ff5b5b', { strokeWidth: 1.8, roughness: 0.6 }));
}

type Thing = { w: number; draw: (x: number, y: number, u: number) => void };

/** Stand a room's things along its floor, as many as fit. `u` is a storey, so a thing is about that tall. */
function furnish(rc: RoughCanvas, ctx: CanvasRenderingContext2D, cell: CarCell, x: number, y: number, w: number, h: number, storey: number) {
  const box = (fill: string, x0: number, y0: number, bw: number, bh: number) => rc.rectangle(x0, y0, bw, bh, flat(fill, { strokeWidth: 1.8, roughness: 0.7 }));
  const dot = (fill: string, cx: number, cy: number, dw: number, dh = dw) => rc.ellipse(cx, cy, dw, dh, flat(fill, { strokeWidth: 1.6, roughness: 0.7 }));
  const leg = (x0: number, y0: number, x1: number, y1: number, stroke = '#7a4a2c', strokeWidth = 3) => rc.line(x0, y0, x1, y1, pen({ stroke, strokeWidth, roughness: 0.7 }));
  const T: Record<string, Thing> = {
    bed: { w: 0.95, draw: (a, b, u) => { box('#7a4fd0', a, b - u * 0.56, u * 0.09, u * 0.56); box('#7a4fd0', a + u * 0.82, b - u * 0.36, u * 0.08, u * 0.36); box('#ffffff', a + u * 0.09, b - u * 0.32, u * 0.73, u * 0.17); box('#ff8fc7', a + u * 0.34, b - u * 0.36, u * 0.48, u * 0.22); dot('#ffffff', a + u * 0.22, b - u * 0.37, u * 0.24, u * 0.13); } },
    lamp: { w: 0.32, draw: (a, b, u) => { leg(a + u * 0.14, b, a + u * 0.14, b - u * 0.48); rc.polygon([[a, b - u * 0.44], [a + u * 0.28, b - u * 0.44], [a + u * 0.2, b - u * 0.68], [a + u * 0.08, b - u * 0.68]], flat('#ffe14d', { strokeWidth: 1.8 })); } },
    table: { w: 1.05, draw: (a, b, u) => {
      for (const [s, d] of [[a + u * 0.06, 1], [a + u * 0.92, -1]]) { leg(s, b, s, b - u * 0.5); leg(s, b - u * 0.24, s + d * u * 0.18, b - u * 0.24); leg(s + d * u * 0.18, b - u * 0.24, s + d * u * 0.18, b); }
      leg(a + u * 0.49, b, a + u * 0.49, b - u * 0.36); leg(a + u * 0.28, b - u * 0.37, a + u * 0.7, b - u * 0.37, '#7a4a2c', 4);
      const cx = a + u * 0.49, y0 = b - u * 0.4; // a burger, naturally
      dot('#e9a050', cx, y0 - u * 0.02, u * 0.28, u * 0.08); box('#7a4426', cx - u * 0.14, y0 - u * 0.1, u * 0.28, u * 0.05); box('#6cc05a', cx - u * 0.15, y0 - u * 0.14, u * 0.3, u * 0.04); rc.arc(cx, y0 - u * 0.13, u * 0.3, u * 0.24, Math.PI, Math.PI * 2, true, flat('#f2b36b', { strokeWidth: 1.6 }));
    } },
    cone: { w: 0.42, draw: (a, b, u) => { rc.polygon([[a + u * 0.04, b - u * 0.42], [a + u * 0.34, b - u * 0.42], [a + u * 0.19, b]], flat('#f0b765')); dot('#ff9ad5', a + u * 0.11, b - u * 0.5, u * 0.22); dot('#fff3c4', a + u * 0.27, b - u * 0.5, u * 0.22); dot('#8a5638', a + u * 0.19, b - u * 0.65, u * 0.22); } },
    cake: { w: 0.62, draw: (a, b, u) => { box('#ff9ad5', a, b - u * 0.26, u * 0.52, u * 0.26); box('#fff3c4', a + u * 0.08, b - u * 0.46, u * 0.36, u * 0.2); box('#b58cff', a + u * 0.16, b - u * 0.62, u * 0.2, u * 0.16); dot('#ff5b5b', a + u * 0.26, b - u * 0.67, u * 0.1); } },
    pool: { w: 1.25, draw: (a, b, u) => { rc.path(`M ${a} ${b - u * 0.3} L ${a + u * 1.12} ${b - u * 0.3} Q ${a + u * 1.08} ${b} ${a + u * 0.9} ${b} L ${a + u * 0.2} ${b} Q ${a + u * 0.04} ${b} ${a} ${b - u * 0.3} Z`, flat('#5cc4ff', { stroke: '#2a7fc0', strokeWidth: 2.4 })); rc.curve([[a + u * 0.12, b - u * 0.18], [a + u * 0.34, b - u * 0.23], [a + u * 0.56, b - u * 0.17], [a + u * 0.8, b - u * 0.23], [a + u, b - u * 0.18]], pen({ stroke: '#ffffff', strokeWidth: 2.4 })); dot('#ffe14d', a + u * 0.56, b - u * 0.36, u * 0.26, u * 0.13); } },
    slide: { w: 0.8, draw: (a, b, u) => { leg(a + u * 0.08, b, a + u * 0.08, b - u * 0.72); leg(a + u * 0.24, b, a + u * 0.24, b - u * 0.72); for (const k of [0.18, 0.36, 0.54]) leg(a + u * 0.08, b - u * k, a + u * 0.24, b - u * k, '#7a4a2c', 2); rc.curve([[a + u * 0.2, b - u * 0.7], [a + u * 0.42, b - u * 0.4], [a + u * 0.58, b - u * 0.1], [a + u * 0.74, b - u * 0.05]], pen({ stroke: '#ff5b5b', strokeWidth: 6 })); } },
    arcade: { w: 0.48, draw: (a, b, u) => { rc.path(`M ${a} ${b} L ${a} ${b - u * 0.74} L ${a + u * 0.32} ${b - u * 0.74} L ${a + u * 0.3} ${b - u * 0.42} L ${a + u * 0.4} ${b - u * 0.32} L ${a + u * 0.36} ${b} Z`, flat('#5b6bff', { strokeWidth: 2.2 })); box('#c8fff2', a + u * 0.06, b - u * 0.64, u * 0.2, u * 0.18); dot('#ff5b5b', a + u * 0.28, b - u * 0.38, u * 0.08); box('#ffe14d', a + u * 0.02, b - u * 0.74, u * 0.29, u * 0.07); } },
    couch: { w: 0.95, draw: (a, b, u) => { box('#ff9a4d', a + u * 0.08, b - u * 0.44, u * 0.7, u * 0.28); box('#ff7a3d', a, b - u * 0.3, u * 0.14, u * 0.26); box('#ff7a3d', a + u * 0.72, b - u * 0.3, u * 0.14, u * 0.26); box('#ffb87a', a + u * 0.13, b - u * 0.22, u * 0.6, u * 0.16); } },
    rail: { w: 1, draw: (a, b, u) => { leg(a + u * 0.04, b, a + u * 0.04, b - u * 0.72, '#8d94aa'); leg(a + u * 0.88, b, a + u * 0.88, b - u * 0.72, '#8d94aa'); leg(a + u * 0.02, b - u * 0.72, a + u * 0.9, b - u * 0.72, '#8d94aa', 4); ['#ff5b9c', '#4db8ff', '#ffd83d'].forEach((k, i) => { const cx = a + u * (0.2 + i * 0.26); rc.polygon([[cx - u * 0.06, b - u * 0.68], [cx + u * 0.06, b - u * 0.68], [cx + u * 0.05, b - u * 0.5], [cx + u * 0.12, b - u * 0.22], [cx - u * 0.12, b - u * 0.22], [cx - u * 0.05, b - u * 0.5]], flat(k, { strokeWidth: 1.8 })); }); } },
    mirror: { w: 0.42, draw: (a, b, u) => { leg(a + u * 0.08, b, a + u * 0.16, b - u * 0.2); leg(a + u * 0.28, b, a + u * 0.2, b - u * 0.2); rc.ellipse(a + u * 0.18, b - u * 0.42, u * 0.32, u * 0.58, flat('#dff6ff', { stroke: '#e0a92e', strokeWidth: 3.4 })); } },
    plant: { w: 0.42, draw: (a, b, u) => { clump(rc, [[a + u * 0.1, b - u * 0.42, u * 0.24], [a + u * 0.27, b - u * 0.42, u * 0.24], [a + u * 0.18, b - u * 0.56, u * 0.28]], '#58b86a', '#2f6b45', 1.4); rc.polygon([[a + u * 0.06, b - u * 0.28], [a + u * 0.31, b - u * 0.28], [a + u * 0.26, b], [a + u * 0.11, b]], flat('#ff8a5c', { strokeWidth: 1.8 })); } },
    balloons: { w: 0.55, draw: (a, b, u) => { ['#ff5b5b', '#ffd83d', '#4db8ff'].forEach((k, i) => { const cx = a + u * (0.1 + i * 0.16), cy = b - u * (0.62 + (i % 2) * 0.12); leg(cx, cy, a + u * 0.26, b, INK, 1.4); dot(k, cx, cy, u * 0.2, u * 0.24); }); } },
    star: { w: 0.56, draw: (a, b, u) => { const cx = a + u * 0.24, cy = b - u * 0.36; rc.polygon(Array.from({ length: 10 }, (_, i): [number, number] => { const q = u * (i % 2 ? 0.12 : 0.27), t = (Math.PI / 5) * i - Math.PI / 2; return [cx + Math.cos(t) * q, cy + Math.sin(t) * q]; }), flat('#ffd23f')); } },
  };
  const sets: Record<Icon, string[]> = {
    bed: ['bed', 'lamp', 'plant'], food: ['table', 'cone', 'cake'], pool: ['pool', 'slide', 'plant'],
    game: ['arcade', 'couch', 'arcade', 'balloons'], dress: ['rail', 'mirror', 'plant'], star: ['star', 'plant', 'balloons', 'lamp'],
  };
  const list = sets[cell.icon].map((k) => T[k]), base = y + h - 7;
  // choose what fits, then share out the space left over
  const u = Math.min(storey * 0.98, (w - 10) / list[0].w); // the first thing says what the room is, so it always fits
  const row: Thing[] = [list[0]];
  let used = list[0].w * u;
  for (let i = 1, missed = 0; missed < list.length && row.length < 9; i++) {
    const t = list[i % list.length];
    if (used + t.w * u > w - 10) { missed++; continue; }
    missed = 0; row.push(t); used += t.w * u;
  }
  const gap = (w - used) / (row.length + 1);
  let at = x + gap;
  for (const t of row) { t.draw(at + t.w * u * 0.04, base, u); at += t.w * u + gap; }
  // up by the ceiling: bunting, and in a tall room some lamps on long strings
  const n = Math.max(2, Math.floor(w / 24));
  if (cell.floors > 1) for (let i = 0; i < Math.floor(w / 70); i++) { const cx = x + (i + 0.5) * (w / Math.floor(w / 70)), len = storey * (0.4 + (i % 2) * 0.3); leg(cx, y, cx, y + len, INK, 1.6); dot('#ffe98a', cx, y + len + 9, 20); }
  for (let i = 0; i < n; i++) { const fx = x + 6 + (i * (w - 12)) / n; rc.polygon([[fx, y + 5], [fx + 11, y + 5], [fx + 5.5, y + 15]], flat(RAINBOW[(i + cell.name.length) % RAINBOW.length], { strokeWidth: 1, roughness: 0.5 })); }
  void ctx;
}

/** A small picture of what a room is, centred on (cx, cy), about `s` pixels across. */
export function drawIcon(rc: RoughCanvas, ctx: CanvasRenderingContext2D, icon: Icon, cx: number, cy: number, s: number) {
  const o = { strokeWidth: 2, roughness: 1 };
  const h = s / 2;
  switch (icon) {
    case 'bed':
      rc.rectangle(cx - h, cy - h * 0.1, s, h * 0.8, pen({ ...o, fill: '#b06bff', fillStyle: 'solid' }));
      rc.ellipse(cx - h * 0.55, cy - h * 0.25, h * 0.7, h * 0.4, pen({ ...o, fill: '#fff', fillStyle: 'solid' }));
      rc.line(cx - h, cy + h * 0.7, cx - h, cy + h, pen(o));
      rc.line(cx + h, cy + h * 0.7, cx + h, cy + h, pen(o));
      break;
    case 'food':
      rc.ellipse(cx, cy - h * 0.4, s, h * 0.9, pen({ ...o, fill: '#f2b36b', fillStyle: 'solid' }));
      rc.rectangle(cx - h, cy - h * 0.05, s, h * 0.28, pen({ ...o, fill: '#6bbf59', fillStyle: 'solid' }));
      rc.rectangle(cx - h, cy + h * 0.25, s, h * 0.3, pen({ ...o, fill: '#8b5a3c', fillStyle: 'solid' }));
      rc.ellipse(cx, cy + h * 0.7, s, h * 0.5, pen({ ...o, fill: '#f2b36b', fillStyle: 'solid' }));
      break;
    case 'pool':
      rc.ellipse(cx, cy, s, h * 1.1, pen({ ...o, fill: '#8fd8ff', fillStyle: 'solid', stroke: '#2a8db5' }));
      rc.linearPath([[cx - h * 0.6, cy], [cx - h * 0.3, cy - 4], [cx, cy], [cx + h * 0.3, cy - 4], [cx + h * 0.6, cy]], pen({ ...o, stroke: '#2a8db5' }));
      break;
    case 'game':
      rc.rectangle(cx - h, cy - h * 0.5, s, h, pen({ ...o, fill: '#5b6bff', fillStyle: 'solid' }));
      rc.circle(cx + h * 0.4, cy, h * 0.4, pen({ ...o, fill: '#ff6b6b', fillStyle: 'solid' }));
      rc.line(cx - h * 0.7, cy, cx - h * 0.1, cy, pen({ ...o, stroke: '#fff' }));
      rc.line(cx - h * 0.4, cy - h * 0.3, cx - h * 0.4, cy + h * 0.3, pen({ ...o, stroke: '#fff' }));
      break;
    case 'dress':
      rc.polygon(
        [[cx - h * 0.4, cy - h], [cx + h * 0.4, cy - h], [cx + h, cy - h * 0.4], [cx + h * 0.6, cy - h * 0.1], [cx + h * 0.4, cy - h * 0.3], [cx + h * 0.4, cy + h], [cx - h * 0.4, cy + h], [cx - h * 0.4, cy - h * 0.3], [cx - h * 0.6, cy - h * 0.1], [cx - h, cy - h * 0.4]],
        pen({ ...o, fill: '#ff8fc7', fillStyle: 'solid' }),
      );
      break;
    default: {
      const pts: [number, number][] = [];
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? h : h * 0.45;
        const a = (Math.PI / 5) * i - Math.PI / 2;
        pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
      }
      rc.polygon(pts, pen({ ...o, fill: '#ffd23f', fillStyle: 'solid' }));
    }
  }
  void ctx;
}

/** A wobbly flame, drawn separately so each rocket's own can flicker while flying. */
export function drawFlame(scene: Phaser.Scene) {
  return makeTexture(scene, 'flame', 90, 70, (rc) => {
    const c = config.car.rocketFlameColor;
    rc.path('M 20 2 Q 12 24 26 40 Q 32 48 34 60 Q 40 54 44 68 Q 50 54 56 58 Q 56 46 64 38 Q 78 22 70 2 Z', pen({ fill: c, fillStyle: 'solid', stroke: '#e0503a', strokeWidth: 2.4, roughness: 0.9 }));
    rc.path('M 32 2 Q 28 20 38 32 Q 44 40 45 50 Q 48 38 54 30 Q 62 18 58 2 Z', pen({ fill: mix(c, '#fff3a8', 0.75), fillStyle: 'solid', stroke: 'none', roughness: 0.8 }));
  });
}
