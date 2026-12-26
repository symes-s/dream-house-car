/**
 * Draw a level with letters. Each letter is a 100px square, so a cave is a picture you can read:
 *
 *   #  rock          -  a ledge you can jump up through     ~  lava
 *   S  start         F  checkpoint flag                     E  gate to the next level
 *   *  sparkle       |  climbing vine                       o  spring
 *   b  beetle        s  glow-slug                           c  crystal (glows in the dark)
 *   1 2 3 4  red, blue, green, yellow gem                   R B G Y  the door for that gem
 *   .  or a space: air
 *
 * Things that stand (S F E o b s c and doors) stand on the bottom of their square, so put rock or a
 * ledge underneath. Pure: no Phaser. Decision 0019.
 */
import type { Level, Rock } from '../level.ts';
import type { GemColor } from '../gems.ts';

export const TILE = 100;
const SCREEN = 720;
const GEMS: Record<string, GemColor> = { 1: 'red', 2: 'blue', 3: 'green', 4: 'yellow' };
const DOORS: Record<string, GemColor> = { R: 'red', B: 'blue', G: 'green', Y: 'yellow' };
const KNOWN = '#-~SFE*|obsc1234RBGY. ';

/** Join squares into as few rectangles as possible: along each row, then down matching rows. */
export function mergeCells(rows: string[], ch: string): Rock[] {
  const done: Rock[] = [];
  let open: Rock[] = [];
  rows.forEach((row, r) => {
    const runs: Rock[] = [];
    for (let c = 0; c < row.length; c++) {
      if (row[c] !== ch) continue;
      let e = c;
      while (row[e + 1] === ch) e++;
      runs.push({ x: c * TILE, y: r * TILE, w: (e - c + 1) * TILE, h: TILE });
      c = e;
    }
    const next: Rock[] = [];
    for (const run of runs) {
      const above = open.find((o) => o.x === run.x && o.w === run.w);
      if (above) { above.h += TILE; next.push(above); open = open.filter((o) => o !== above); } else next.push(run);
    }
    done.push(...open);
    open = next;
  });
  return [...done, ...open];
}

export function fromMap(map: string, extra: Omit<Level, 'width' | 'depth' | 'noGround' | 'rocks'>): Level {
  const lines = map.replace(/^\n/, '').replace(/\s+$/, '').split('\n');
  const cols = Math.max(...lines.map((l) => l.length));
  const rows = lines.map((l) => l.padEnd(cols, '.'));
  const out: Level = {
    oneWay: true, ...extra,
    width: cols * TILE, depth: Math.max(0, rows.length * TILE - SCREEN), noGround: true, rocks: mergeCells(rows, '#'),
  };
  const push = <K extends keyof Level>(k: K, item: unknown) => { ((out as Record<string, unknown>)[k] ??= []) as unknown[]; (out[k] as unknown[]).push(item); };
  rows.forEach((row, r) => [...row].forEach((ch, c) => {
    if (!KNOWN.includes(ch)) throw new Error(`${extra.name}: "${ch}" at row ${r + 1}, column ${c + 1} is not a map letter`);
    const x = c * TILE + TILE / 2, base = (r + 1) * TILE;
    if (ch === 'S') out.start = { x, y: base };
    else if (ch === 'F') push('flags', { x, y: base });
    else if (ch === 'E') out.exit = { ...out.exit, x, y: base };
    else if (ch === '*') push('sparkleAt', { x, y: base - 50 });
    else if (ch === 'o') push('springs', { x, y: base - 12 });
    else if (ch === 'b' || ch === 's') push('critters', { x, y: base - 24, range: 110, kind: ch === 'b' ? 'beetle' : 'slug', phase: (c % 5) / 5 });
    else if (ch === 'c') push('crystals', { x, y: base });
    else if (GEMS[ch]) push('gems', { color: GEMS[ch], x, y: base - 50 });
  }));
  for (const [ch, color] of Object.entries(DOORS)) for (const d of mergeCells(rows, ch)) push('doors', { color, x: d.x + TILE / 2, y: d.y + d.h, h: d.h });
  for (const v of mergeCells(rows, '|')) push('vines', { x: v.x + TILE / 2, top: v.y, bottom: v.y + v.h });
  for (const l of mergeCells(rows, '~')) push('lavaPools', l);
  // ledges are the level's normal platforms: 160px of standing room, the top level with the square's top
  for (const l of mergeCells(rows, '-')) push('ledges', { x: l.x, y: l.y, w: l.w });
  return out;
}

/** Where every sparkle is: `sparkles` of them spread along the ground path, then the hand-placed ones. */
export function sparkleSpots(l: Level): { x: number; y: number }[] {
  const n = l.sparkles ?? 0, W = l.width ?? 4000;
  return [...Array.from({ length: n }, (_, i) => ({ x: 400 + i * ((W - 1200) / n), y: 250 + (i % 3) * 120 })), ...(l.sparkleAt ?? [])];
}

/** The parts of each rock's top (or underside) that have air next to them: where moss and icicles go. */
export function openEdges(rocks: Rock[], side: 'top' | 'bottom'): { x: number; y: number; w: number }[] {
  const out: { x: number; y: number; w: number }[] = [];
  for (const r of rocks) {
    const y = side === 'top' ? r.y : r.y + r.h;
    let parts: [number, number][] = [[r.x, r.x + r.w]];
    for (const o of rocks) {
      if (o === r || (side === 'top' ? !(o.y < y && o.y + o.h >= y) : !(o.y <= y && o.y + o.h > y))) continue;
      parts = parts.flatMap(([a, b]) => ([[a, Math.min(b, o.x)], [Math.max(a, o.x + o.w), b]] as [number, number][]).filter(([p, q]) => q > p));
    }
    for (const [a, b] of parts) out.push({ x: a, y, w: b - a });
  }
  return out;
}
