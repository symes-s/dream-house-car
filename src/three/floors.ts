/**
 * Floors of the Dream House Car. G is the ground floor (the entry), 1 is the floor above it
 * (the Australian way). Pure layout, no three.js and no DOM: the server shares parseFloor with
 * Doodle's room tool, and the tests run in plain Node.
 *
 * The inside shows ONE floor's row of rooms at a time. A lift sits part-way along the row, at the
 * same x on every floor, so you step out where you stepped in.
 */
import type { Room } from '../game-config.ts';
import { leastSize } from '../rooms-known.ts';

export const MAX_FLOOR = 9;
/** The most floors one room can stand across. */
export const MAX_HEIGHT = 3;
export const LIFT_WIDTH = 4;
/** Where the first room starts (the lobby is in front of it). */
export const START_X = 6;
export const ROOM_WIDTH: Record<string, number> = { 'teeny tiny': 4, small: 6, normal: 8, big: 11, giant: 15 };
/** More than this on one floor would not be built, so nothing may put a ninth room there. */
export const MAX_ROOMS_PER_FLOOR = 8;
const HALL_MIN = 4;
const HALL_MAX = 11;

/** "G", "ground", "2", "floor 3" or a number 0-9 -> the floor number; anything else -> undefined. */
export function parseFloor(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isInteger(v) && v >= 0 && v <= MAX_FLOOR ? v : undefined;
  if (typeof v !== 'string') return undefined;
  const s = v.trim().toLowerCase();
  if (s === 'g' || s === 'ground' || s === 'ground floor') return 0;
  const m = /^(?:floor\s*)?([0-9])$/.exec(s);
  return m ? Number(m[1]) : undefined;
}

export const floorOf = (r: Pick<Room, 'floor'>): number => parseFloor(r.floor) ?? 0;
export const floorLabel = (n: number): string => (n === 0 ? 'G' : String(n));

/** How many floors a room stands across (1-3, never past the top floor). Junk means 1. */
export function roomHeight(r: Pick<Room, 'height' | 'floor'>): number {
  const h = r.height;
  if (typeof h !== 'number' || !Number.isInteger(h) || h < 1) return 1;
  return Math.max(1, Math.min(h, MAX_HEIGHT, MAX_FLOOR - floorOf(r) + 1));
}

/** After a plan_room call: blank or unreadable keeps the old height; 1 is stored as "no height". */
export function applyHeight(old: number | undefined, input: unknown): number | undefined {
  const n = typeof input === 'number' ? input : /^\s*([1-9])\s*$/.test(String(input)) ? Number(String(input).trim()) : undefined;
  const h = n === undefined ? old : Math.max(1, Math.min(MAX_HEIGHT, n));
  return h === 1 ? undefined : h;
}

export type Cell =
  | { kind: 'room'; room: Room; w: number }
  | { kind: 'void'; room: Room; w: number }
  | { kind: 'hall'; room: Room; w: number }
  | { kind: 'lift'; room: Room; w: number };

/** A room that is built for real is never narrower than its furniture, whatever the plan says. */
export const roomWidth = (r: Room) => Math.max(ROOM_WIDTH[r.size] ?? 8, ROOM_WIDTH[leastSize(r.id, r.name)]);

/** The lift's left edge: on G, the room boundary nearest half of the row's total width. */
export function liftX(rooms: Room[]): number {
  const ground = rooms.filter((r) => floorOf(r) === 0).slice(0, MAX_ROOMS_PER_FLOOR).map(roomWidth);
  const total = ground.reduce((a, b) => a + b, 0);
  let best = 0;
  let bestDiff = Infinity;
  let before = 0;
  for (let k = 0; k <= ground.length; k++) {
    const diff = Math.abs(before - total / 2);
    if (diff <= bestDiff) { best = before; bestDiff = diff; } // on a tie, the later boundary wins
    before += ground[k] ?? 0;
  }
  return START_X + best;
}

const pseudo = (id: string, name: string, floor: number, width: number, empty = false): Room => ({
  id, name, size: 'small', purpose: '', things: [], trouble: '', next_to: [], her_words: '', floor, width, empty,
});

type Obstacle = { x0: number; x1: number; cell: Cell };

/** Every floor's cells from G up to `top`, laid out bottom-up so a floor knows which ranges a tall room below has taken. */
function layoutUpTo(rooms: Room[], top: number): Cell[][] {
  const rows: Cell[][] = [];
  const lx = liftX(rooms);
  const reach: { x0: number; x1: number; from: number; to: number; room: Room }[] = []; // tall rooms' x-ranges
  for (let floor = 0; floor <= top; floor++) {
    const here = rooms.filter((r) => floorOf(r) === floor).slice(0, MAX_ROOMS_PER_FLOOR);
    const lift: Cell = { kind: 'lift', room: pseudo('lift', 'Lift', floor, LIFT_WIDTH), w: LIFT_WIDTH };
    const asCell = (r: Room): Cell => ({ kind: 'room', room: r, w: roomWidth(r) });
    let cells: Cell[];

    if (floor === 0) {
      // G: lift at the boundary liftX() chose
      cells = [];
      let x = START_X;
      let placed = false;
      for (const r of here) {
        if (!placed && x >= lx - 1e-9) { cells.push(lift); placed = true; }
        cells.push(asCell(r));
        x += roomWidth(r);
      }
      if (!placed) cells.push(lift);
    } else {
      // Obstacles on this floor: the lift, and the part of every tall room from below that reaches here.
      const obstacles: Obstacle[] = [{ x0: lx, x1: lx + LIFT_WIDTH, cell: lift }];
      for (const t of reach) {
        if (t.from < floor && floor <= t.to) {
          const w = t.x1 - t.x0;
          const void_ = pseudo(`void-${floor}-${t.room.id}`, t.room.name, floor, w);
          void_.below = t.room.name;
          obstacles.push({ x0: t.x0, x1: t.x1, cell: { kind: 'void', room: void_, w } });
        }
      }
      obstacles.sort((p, q) => p.x0 - q.x0);
      cells = [];
      let rest = here.slice();
      let x = START_X;
      obstacles.forEach((o) => {
        // the open stretch before this obstacle: rooms while they fit, halls for what is left
        const space = o.x0 - x;
        const pre: Room[] = [];
        let used = 0;
        for (const r of rest) {
          if (used + roomWidth(r) > space + 1e-9) break;
          pre.push(r);
          used += roomWidth(r);
        }
        let gap = space - used;
        if (gap > 1e-9 && gap < HALL_MIN && pre.length) gap += roomWidth(pre.pop()!); // a gap too small for a hall: give a room back
        rest = rest.slice(pre.length);
        cells.push(...pre.map(asCell));
        if (gap > 1e-9) {
          const n = Math.ceil(gap / HALL_MAX);
          for (let i = 0; i < n; i++) {
            const w = gap / n;
            cells.push({ kind: 'hall', room: pseudo(`hall-${floor}-${cells.length}`, 'Hall', floor, w, here.length === 0), w });
          }
        }
        cells.push(o.cell);
        x = o.x1;
      });
      cells.push(...rest.map(asCell)); // after the last obstacle there is no limit
    }
    rows.push(cells);

    // remember where this floor's tall rooms stand
    let cx = START_X;
    for (const c of cells) {
      if (c.kind === 'room' && roomHeight(c.room) > 1) reach.push({ x0: cx, x1: cx + c.w, from: floor, to: floor + roomHeight(c.room) - 1, room: c.room });
      cx += c.w;
    }
  }
  return rows;
}

/** Every floor of the house, G up to the highest floor a room reaches (empty when there are no rooms). */
export function houseRows(rooms: Room[]): Cell[][] {
  if (!rooms.length) return [];
  const top = Math.max(0, ...rooms.map((r) => floorOf(r) + roomHeight(r) - 1));
  return layoutUpTo(rooms, top);
}

/** The cells of one floor, in order along the row: rooms, halls, the lift and gallery voids. `[]` when the house has no rooms. */
export function layoutFloor(rooms: Room[], floor: number): Cell[] {
  if (!rooms.length) return [];
  return layoutUpTo(rooms, floor)[floor] ?? [];
}

export type FloorButton = { floor: number; label: string; unknown: boolean };

/** G, each floor that has rooms, then one "?" for the first empty floor above them. */
export function floorButtons(rooms: Room[]): FloorButton[] {
  const reached = rooms.flatMap((r) => Array.from({ length: roomHeight(r) }, (_, i) => floorOf(r) + i));
  const used = [...new Set([0, ...reached])].sort((a, b) => a - b);
  const buttons: FloorButton[] = used.map((floor) => ({ floor, label: floorLabel(floor), unknown: false }));
  const next = used[used.length - 1] + 1;
  if (next <= MAX_FLOOR) buttons.push({ floor: next, label: '?', unknown: true });
  return buttons;
}

/**
 * The floor a room ends up on after Doodle's plan_room call: a blank or unreadable floor keeps the room
 * where it was; G is stored as "no floor" (rooms without a floor are on G).
 */
export function applyFloor(old: number | undefined, input: unknown): number | undefined {
  const f = parseFloor(input) ?? old;
  return f === 0 ? undefined : f;
}
