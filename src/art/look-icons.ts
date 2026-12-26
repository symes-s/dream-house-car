/**
 * Flat pictures of single items (a shirt, some pants, a hairstyle) for the Doodle Make picker.
 * Just the item: nobody wearing it. Drawn in a 120 x 120 box with the same crayon look.
 */
import type { RoughCanvas } from 'roughjs/bin/canvas';
import type { Look } from '../avatar/catalog';
import { patternInk } from '../avatar/catalog';
import { shade } from './avatar2d';
import { pen } from './sketch';

export const ICON_SIZE = 120;

type Pt = [number, number];
type Part = { poly: Pt[] } | { circle: [number, number, number] };

const TEE: Pt[] = [[34, 16], [50, 12], [70, 12], [86, 16], [112, 44], [98, 60], [86, 50], [86, 106], [34, 106], [34, 50], [22, 60], [8, 44]];
const LONG: Pt[] = [[34, 16], [50, 12], [70, 12], [86, 16], [114, 70], [100, 78], [86, 50], [86, 106], [34, 106], [34, 50], [20, 78], [6, 70]];
const TANK: Pt[] = [[40, 12], [50, 12], [60, 34], [70, 12], [80, 12], [86, 42], [84, 106], [36, 106], [34, 42]];
const DRESS: Pt[] = [[44, 12], [52, 12], [60, 26], [68, 12], [76, 12], [84, 46], [112, 108], [8, 108], [36, 46]];
const PANTS: Pt[] = [[32, 10], [88, 10], [92, 112], [64, 112], [60, 42], [56, 112], [28, 112]];
const LEGGINGS: Pt[] = [[36, 10], [84, 10], [82, 112], [64, 112], [60, 42], [56, 112], [38, 112]];
const SHORTS: Pt[] = [[30, 24], [90, 24], [98, 82], [64, 82], [60, 52], [56, 82], [22, 82]];
const SKIRT: Pt[] = [[38, 26], [82, 26], [108, 94], [12, 94]];

function parts(l: Look): Part[] {
  switch (l.shape) {
    case 'tshirt': case 'vest': return [{ poly: l.shape === 'vest' ? TANK : TEE }];
    case 'longsleeve': return [{ poly: LONG }];
    case 'hoodie': return [{ circle: [60, 22, 22] }, { poly: LONG }];
    case 'tank': return [{ poly: TANK }];
    case 'dress': return [{ poly: DRESS }];
    case 'pants': case 'jeans': return [{ poly: PANTS }];
    case 'overalls': return [{ poly: PANTS }, { poly: [[40, 10], [80, 10], [78, 2], [70, 2], [70, 6], [50, 6], [50, 2], [42, 2]] }];
    case 'leggings': return [{ poly: LEGGINGS }];
    case 'shorts': return [{ poly: SHORTS }];
    case 'skirt': return [{ poly: SKIRT }];
    case 'short': return [{ circle: [60, 62, 40] }];
    case 'long': return [{ circle: [60, 50, 38] }, { poly: [[22, 50], [98, 50], [104, 112], [16, 112]] }];
    case 'pigtails': return [{ circle: [60, 56, 36] }, { circle: [18, 76, 15] }, { circle: [102, 76, 15] }];
    case 'bun': return [{ circle: [60, 66, 36] }, { circle: [60, 24, 17] }];
    case 'curly': return [[60, 24], [36, 36], [84, 36], [24, 60], [96, 60], [38, 80], [82, 80], [60, 62]].map(([x, y]): Part => ({ circle: [x, y, 20] }));
    default: return [ // spiky
      { circle: [60, 78, 34] },
      { poly: [[26, 70], [30, 22], [46, 54], [60, 10], [74, 54], [90, 22], [94, 70]] },
    ];
  }
}

export function drawLookIcon(rc: RoughCanvas, ctx: CanvasRenderingContext2D, look: Look) {
  const ps = parts(look);
  const style = pen({ fill: look.color, fillStyle: 'solid', strokeWidth: 2.4 });
  for (const p of ps) {
    if ('poly' in p) rc.polygon(p.poly, style);
    else rc.circle(p.circle[0], p.circle[1], p.circle[2] * 2, style);
  }

  // the pattern, clipped to the item
  if (look.pattern !== 'plain') {
    ctx.save();
    ctx.beginPath();
    for (const p of ps) {
      if ('poly' in p) { p.poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }
      else { ctx.moveTo(p.circle[0] + p.circle[2], p.circle[1]); ctx.arc(p.circle[0], p.circle[1], p.circle[2], 0, Math.PI * 2); }
    }
    ctx.clip();
    const ink = patternInk(look.color);
    ctx.fillStyle = ink;
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.85;
    ctx.lineCap = 'round';
    const grid = (f: (x: number, y: number) => void, step = 24) => { for (let y = 14; y < 120; y += step) for (let x = (y / step) % 2 ? 14 : 2; x < 130; x += step) f(x, y); };
    switch (look.pattern) {
      case 'stripes': ctx.lineWidth = 5; for (let y = 14; y < 120; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(120, y); ctx.stroke(); } break;
      case 'dots': grid((x, y) => { ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill(); }); break;
      case 'checks': ctx.lineWidth = 3; for (let v = 8; v < 124; v += 16) { ctx.beginPath(); ctx.moveTo(v, 0); ctx.lineTo(v, 120); ctx.moveTo(0, v); ctx.lineTo(120, v); ctx.stroke(); } break;
      case 'stars': case 'hearts': case 'sparkly':
        ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        grid((x, y) => ctx.fillText(look.pattern === 'hearts' ? '♥' : '★', x, y), 26);
        break;
      case 'streaked': ctx.lineWidth = 4; for (let x = -20; x < 140; x += 18) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 40, 120); ctx.stroke(); } break;
      case 'rainbow':
        ['#ff6fae', '#ffb020', '#7bd66b', '#5fb8ff', '#b07bff'].forEach((c, i) => { ctx.fillStyle = c; ctx.globalAlpha = 0.9; ctx.fillRect(0, 70 + i * 10, 120, 10); });
        break;
    }
    ctx.restore();
  }

  // little details so each shape reads as itself
  const line = (a: Pt, b: Pt, w = 2) => rc.line(a[0], a[1], b[0], b[1], pen({ stroke: shade(look.color), strokeWidth: w, roughness: 0.6 }));
  if (look.shape === 'vest') line([60, 34], [60, 106]);
  if (look.shape === 'hoodie') { rc.rectangle(44, 74, 32, 20, pen({ stroke: shade(look.color), strokeWidth: 2 })); line([52, 38], [52, 56]); line([68, 38], [68, 56]); }
  if (look.shape === 'jeans') { line([30, 100], [58, 100], 3); line([62, 100], [90, 100], 3); line([32, 12], [88, 12], 2); }
  if (look.shape === 'pants') line([32, 18], [88, 18]);
  if (look.shape === 'overalls') { rc.rectangle(44, 8, 32, 26, pen({ stroke: shade(look.color), strokeWidth: 2 })); rc.circle(46, 12, 5, pen({ fill: '#ffd23f', fillStyle: 'solid', strokeWidth: 1 })); rc.circle(74, 12, 5, pen({ fill: '#ffd23f', fillStyle: 'solid', strokeWidth: 1 })); }
  if (look.shape === 'longsleeve') { line([6, 70], [20, 78], 3); }
}
