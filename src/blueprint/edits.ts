/**
 * The blueprint desk's rules (decision 0020), pure and shared with the server.
 *
 * The desk never sends a finished house. It sends the list of edits, and the server replays them on
 * the house as it is now. So Undo drops the last edit, a friend's change is never overwritten, and
 * no edit can delete a room: the most you can do is put it in the room box.
 *
 * Erasable TypeScript and `.ts` imports only (the server runs this directly).
 */
import type { Room } from '../game-config.ts';
import { MAX_FLOOR, MAX_HEIGHT, MAX_ROOMS_PER_FLOOR, applyFloor, applyHeight, floorLabel, floorOf, roomHeight } from '../three/floors.ts';
import { ICON_NAMES, type Icon } from '../art/car-model.ts';
import { leastSize, realRoomKey } from '../rooms-known.ts';

export const SIZES = ['teeny tiny', 'small', 'normal', 'big', 'giant'] as const;
export type Size = (typeof SIZES)[number];

export type Edit =
  | { t: 'move'; id: string; floor: number; index: number } // along a floor, to another floor, or out of the box
  | { t: 'size'; id: string; size: Size }
  | { t: 'height'; id: string; height: number }
  | { t: 'add'; id: string; name: string; icon: Icon; size: Size; height: number; floor: number; index: number }
  | { t: 'box'; id: string };

export type House = { rooms: Room[]; box: Room[] };
export type Change = { by: string; at: string; what: string };

export const MAX_EDITS = 200;
export const MAX_NAME = 24;
const MAX_ROOMS = 80;

export const slug = (s: string) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'room';
export const cleanRoomName = (s: unknown) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
/** The house makes its own lift and halls: a room with that name would turn into a second one. */
export const nameTaken = (name: string) => /^(lift|hall)$/i.test(name) || /^void-/i.test(name);

const isBlueprint = (r: Room) => realRoomKey(r.id, r.name) === 'blueprint';
/** The last blueprint room has to stay: without it nobody could change the house from inside. */
export const canBox = (h: House, id: string) => {
  const r = h.rooms.find((x) => x.id === id);
  return !!r && !(isBlueprint(r) && h.rooms.filter(isBlueprint).length === 1);
};

/** Can this room be this size? A built room has to fit its furniture. */
export const canBe = (r: Room, size: Size) => SIZES.indexOf(size) >= SIZES.indexOf(leastSize(r.id, r.name));

export const onFloor = (rooms: Room[], floor: number) => rooms.filter((r) => floorOf(r) === floor);
export const isFull = (rooms: Room[], floor: number) => onFloor(rooms, floor).length >= MAX_ROOMS_PER_FLOOR;

const int = (v: unknown, min: number, max: number): number | undefined => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : undefined);

/** Edits from the wire, or undefined if any of it is not an edit. */
export function parseEdits(raw: unknown): Edit[] | undefined {
  if (!Array.isArray(raw) || raw.length > MAX_EDITS) return undefined;
  const out: Edit[] = [];
  for (const e of raw as Record<string, unknown>[]) {
    if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !/^[a-z0-9-]{1,48}$/.test(e.id)) return undefined;
    const id = e.id;
    const floor = int(e.floor, 0, MAX_FLOOR), index = int(e.index, 0, 99), height = int(e.height, 1, MAX_HEIGHT);
    const size = SIZES.find((s) => s === e.size);
    if (e.t === 'box') out.push({ t: 'box', id });
    else if (e.t === 'move' && floor !== undefined && index !== undefined) out.push({ t: 'move', id, floor, index });
    else if (e.t === 'size' && size) out.push({ t: 'size', id, size });
    else if (e.t === 'height' && height) out.push({ t: 'height', id, height });
    else if (e.t === 'add' && size && height && floor !== undefined && index !== undefined) {
      const name = cleanRoomName(e.name), icon = ICON_NAMES.find((i) => i === e.icon);
      if (!name || nameTaken(name) || !icon) return undefined;
      out.push({ t: 'add', id, name, icon, size, height, floor, index });
    } else return undefined;
  }
  return out;
}

/** Put a room at place `index` among the rooms of its floor (the list's order is the order you walk through). */
function insertAt(rooms: Room[], room: Room, index: number): Room[] {
  const next = onFloor(rooms, floorOf(room))[index];
  const at = next ? rooms.indexOf(next) : rooms.length;
  return [...rooms.slice(0, at), room, ...rooms.slice(at)];
}

export function freshId(h: House, name: string): string {
  const taken = new Set([...h.rooms, ...h.box].map((r) => r.id));
  const base = slug(name);
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

/** The house after one edit, or undefined when it cannot be done (a full floor, a room that is not there). */
export function applyEdit(h: House, e: Edit): House | undefined {
  if (e.t === 'add') {
    if (isFull(h.rooms, e.floor) || h.rooms.length + h.box.length >= MAX_ROOMS) return undefined;
    const room: Room = {
      id: e.id, name: e.name, size: e.size, purpose: '', things: [], trouble: '', next_to: [], her_words: '', icon: e.icon,
      floor: applyFloor(undefined, e.floor), height: applyHeight(undefined, e.height),
    };
    return { rooms: insertAt(h.rooms, room, e.index), box: h.box };
  }
  const inBox = h.box.find((r) => r.id === e.id);
  const room = h.rooms.find((r) => r.id === e.id) ?? inBox;
  if (!room) return undefined;
  if (e.t === 'move') {
    const rest = h.rooms.filter((r) => r !== room);
    if (isFull(rest, e.floor)) return undefined;
    return { rooms: insertAt(rest, { ...room, floor: applyFloor(undefined, e.floor) }, e.index), box: h.box.filter((r) => r !== room) };
  }
  if (inBox) return undefined; // a room in the box has no place to grow in
  if (e.t === 'box') return canBox(h, e.id) ? { rooms: h.rooms.filter((r) => r !== room), box: [...h.box, room] } : undefined;
  if (e.t === 'size' && !canBe(room, e.size)) return undefined;
  const now: Room = e.t === 'size' ? { ...room, size: e.size } : { ...room, height: applyHeight(undefined, e.height) };
  if (e.t === 'height' && roomHeight(now) !== e.height) return undefined; // no room above for it
  return { rooms: h.rooms.map((r) => (r === room ? now : r)), box: h.box };
}

/** Replay edits. One that no longer fits is skipped and counted; the rest still happen. */
export function applyEdits(h: House, edits: Edit[]): { house: House; skipped: number } {
  const renamed = new Map<string, string>(); // a friend took the id first: ours gets a new one
  let house = h;
  let skipped = 0;
  for (const raw of edits) {
    let e = { ...raw, id: renamed.get(raw.id) ?? raw.id } as Edit;
    if (e.t === 'add') {
      const id = [...house.rooms, ...house.box].some((r) => r.id === e.id) ? freshId(house, e.name) : e.id;
      if (id !== raw.id) renamed.set(raw.id, id);
      e = { ...e, id };
    }
    const next = applyEdit(house, e);
    if (next) house = next;
    else skipped++;
  }
  return { house, skipped };
}

/** Changes whenever the shape of the house does (not when a room finishes building). */
export function houseSig(h: House): string {
  return JSON.stringify([h.rooms.map((r) => [r.id, r.name, r.size, floorOf(r), roomHeight(r)]), h.box.map((r) => r.id)]);
}

const floorWords = (n: number) => (n === 0 ? 'the ground floor' : `floor ${floorLabel(n)}`);

/** What changed, in words to read aloud: "moved Arcade to floor 2, made Waterpark bigger". Empty if nothing did. */
export function describe(before: House, after: House): string {
  const out: string[] = [];
  for (const r of after.rooms) {
    const was = before.rooms.find((x) => x.id === r.id);
    const boxed = before.box.find((x) => x.id === r.id);
    if (!was) {
      out.push(boxed ? `took ${r.name} out of the box` : `added ${r.name}`);
      continue;
    }
    if (floorOf(was) !== floorOf(r)) out.push(`moved ${r.name} to ${floorWords(floorOf(r))}`);
    const grew = SIZES.indexOf(r.size) - SIZES.indexOf(was.size);
    if (grew) out.push(`made ${r.name} ${grew > 0 ? 'wider' : 'narrower'}`);
    const up = roomHeight(r) - roomHeight(was);
    if (up) out.push(`made ${r.name} ${up > 0 ? 'taller' : 'shorter'}`);
  }
  for (const r of after.box) if (!before.box.some((x) => x.id === r.id)) out.push(`put ${r.name} in the room box`);
  // rooms that stayed on their floor but swapped places (rooms that came or went do not count as a swap)
  const stayed = (h: House, other: House) => h.rooms.filter((r) => other.rooms.some((x) => x.id === r.id && floorOf(x) === floorOf(r)));
  const order = (h: House, other: House) => Array.from({ length: MAX_FLOOR + 1 }, (_, f) => onFloor(stayed(h, other), f).map((r) => r.id).join()).join('|');
  if (order(before, after) !== order(after, before)) out.push('moved the rooms around');
  return out.length > 4 ? `${out.slice(0, 3).join(', ')} and ${out.length - 3} more things` : out.join(', ');
}
