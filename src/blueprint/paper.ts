/** Where everything is on the blueprint paper, and where a dragged room would land. Pure and tested. */
import type { Room } from '../game-config.ts';
import { LIFT_WIDTH, MAX_FLOOR, ROOM_WIDTH, START_X, houseRows, liftX, roomHeight } from '../three/floors.ts';
import { SIZES, isFull, onFloor, type House, type Size } from './edits.ts';

export type Rect = { x: number; y: number; w: number; h: number };
export type Paper = {
  /** One per floor, the ground floor lowest. */
  rows: (Rect & { floor: number })[];
  rooms: (Rect & { room: Room; floor: number })[];
  halls: Rect[];
  lift: Rect;
  /** The strip under the house where put-away rooms wait. */
  box: Rect;
  boxed: (Rect & { room: Room })[];
  /** Pixels in a metre. */
  scale: number;
  /** Floors that do not fit on the screen (scroll to see them). */
  hidden: number;
};

const ROW_MIN = 84, ROW_MAX = 150, LABEL = 92, GAP = 14, BOX_H = 104, CARD = 132;

export function layoutPaper(h: House, area: Rect, scroll = 0): Paper {
  const floors = houseRows(h.rooms);
  const count = Math.min(MAX_FLOOR + 1, Math.max(1, floors.length) + 1); // one empty floor on top to build up into
  const tall = area.h - BOX_H - GAP;
  const rowH = Math.max(ROW_MIN, Math.min(ROW_MAX, tall / count));
  const hidden = Math.max(0, count - Math.floor(tall / rowH + 1e-6));
  const from = Math.max(0, Math.min(hidden, scroll));
  const bottom = area.y + tall;
  const widest = Math.max(START_X + 30, liftX(h.rooms) + LIFT_WIDTH, ...floors.map((cells) => START_X + cells.reduce((a, c) => a + c.w, 0))) - START_X;
  const left = area.x + LABEL;
  const scale = Math.min(24, (area.w - LABEL) / widest);
  const top = (floor: number) => bottom - (floor - from + 1) * rowH;
  const rows = Array.from({ length: count }, (_, floor) => ({ floor, x: left, y: top(floor), w: widest * scale, h: rowH }))
    .filter((r) => r.floor >= from && r.y >= area.y - 1);
  const shown = (floor: number) => rows.some((r) => r.floor === floor);
  const rooms: Paper['rooms'] = [];
  const halls: Rect[] = [];
  floors.forEach((cells, floor) => {
    let x = left;
    for (const c of cells) {
      const w = c.w * scale;
      if (c.kind === 'room') {
        const up = roomHeight(c.room);
        // a tall room is one box across its floors, cut off where the screen ends
        const seen = Array.from({ length: up }, (_, i) => floor + i).filter(shown);
        if (seen.length) rooms.push({ room: c.room, floor, x, y: top(seen[seen.length - 1]), w, h: seen.length * rowH });
      } else if (c.kind === 'hall' && shown(floor)) halls.push({ x, y: top(floor), w, h: rowH });
      x += w;
    }
  });
  const liftRows = rows.filter((r) => r.floor < Math.max(1, floors.length));
  const ly = Math.min(bottom, ...liftRows.map((r) => r.y));
  const lift = { x: left + (liftX(h.rooms) - START_X) * scale, y: ly, w: LIFT_WIDTH * scale, h: bottom - ly };
  const box = { x: area.x, y: bottom + GAP, w: area.w, h: BOX_H };
  const step = Math.min(CARD + 10, (box.w - 150) / Math.max(1, h.box.length));
  const boxed = h.box.map((room, i) => ({ room, x: box.x + 140 + i * step, y: box.y + 10, w: Math.min(CARD, Math.max(60, step - 10)), h: BOX_H - 20 }));
  return { rows, rooms, halls, lift, box, boxed, scale, hidden };
}

const holds = (r: Rect, x: number, y: number, slack = 0) => x >= r.x - slack && x <= r.x + r.w + slack && y >= r.y && y <= r.y + r.h;

/** The room under a finger. Thin rooms get some help: the nearest one within `slack` counts. */
export function roomAt(p: Paper, x: number, y: number, slack = 0): Room | undefined {
  const all = [...p.rooms, ...p.boxed];
  const exact = all.find((r) => holds(r, x, y));
  if (exact) return exact.room;
  const near = all.filter((r) => holds(r, x, y, slack)).sort((a, b) => Math.abs(a.x + a.w / 2 - x) - Math.abs(b.x + b.w / 2 - x));
  return near[0]?.room;
}

export type Drop = { floor: number; index: number; full: boolean; /** where the room would slot in */ x: number; row: Rect } | 'box' | undefined;

/** Where a room would land if it were let go here. */
export function dropAt(p: Paper, h: House, id: string | undefined, x: number, y: number): Drop {
  if (y >= p.box.y - 6) return id ? 'box' : undefined;
  const row = p.rows.find((r) => y >= r.y && y < r.y + r.h) ?? (p.rows.length && y < p.rows[p.rows.length - 1].y ? p.rows[p.rows.length - 1] : undefined);
  if (!row) return undefined;
  const others = p.rooms.filter((r) => r.floor === row.floor && r.room.id !== id).sort((a, b) => a.x - b.x);
  const before = others.filter((r) => r.x + r.w / 2 < x);
  // the list's order, not the screen's: on upper floors they are the same because the layout keeps it
  const list = onFloor(h.rooms, row.floor).filter((r) => r.id !== id);
  const last = before[before.length - 1];
  const index = last ? list.findIndex((r) => r.id === last.room.id) + 1 : 0;
  return { floor: row.floor, index, full: isFull(h.rooms.filter((r) => r.id !== id), row.floor), x: last ? last.x + last.w : row.x, row };
}

/** A box drawn on empty paper, as a room: how wide, how many floors tall, and where. */
export function boxToRoom(p: Paper, h: House, a: { x: number; y: number }, b: { x: number; y: number }): { size: Size; height: number; floor: number; index: number; full: boolean } | undefined {
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
  if (x1 - x0 < 24 || y1 - y0 < 24) return undefined;
  const metres = (x1 - x0) / p.scale;
  const size = SIZES.reduce((best, s) => (Math.abs(ROOM_WIDTH[s] - metres) < Math.abs(ROOM_WIDTH[best] - metres) ? s : best));
  // a row counts when a good part of it is inside the box, so a wobbly line does not make a tall room
  const crossed = p.rows.filter((r) => Math.min(y1, r.y + r.h) - Math.max(y0, r.y) > r.h * 0.4);
  const base = crossed[0] ?? p.rows.find((r) => (y0 + y1) / 2 >= r.y && (y0 + y1) / 2 < r.y + r.h);
  if (!base) return undefined;
  const drop = dropAt(p, h, undefined, (x0 + x1) / 2, base.y + base.h / 2);
  if (!drop || drop === 'box') return undefined;
  const height = Math.max(1, Math.min(3, crossed.length, MAX_FLOOR - base.floor + 1));
  return { size, height, floor: base.floor, index: drop.index, full: drop.full };
}
