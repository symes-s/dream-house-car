/**
 * The rules for the inside of a room (decision 0022), pure and shared with the server.
 *
 * Like the blueprint desk (0020), the room sheet sends edits, never a finished room: the server replays
 * them on the room as it is now, so friends add to each other's rooms. A piece taken out waits in `away`,
 * and no edit can block the way through a room.
 */
import type { Room } from '../game-config.ts';
import { roomHeight, roomWidth } from '../three/floors.ts';
import { realRoomKey } from '../rooms-known.ts';
import { FIXED, type Fixed } from './fixed.ts';
import {
  DOES, PATTERNS, SHAPES, aName, doesOf, footprint, guessKind, isKind, kindOf, nameOf,
  type Does, type Look, type Part, type Piece,
} from './pieces.ts';

export const MAX_PIECES = 40;
export const MAX_AWAY = 20;
export const MAX_PARTS = 24;
export const MAX_STEPS = 200;
export const SCALES = [0.5, 0.75, 1, 1.5, 2];

export type Patch = Partial<Pick<Piece, 'x' | 'z' | 'turn' | 'scale' | 'color' | 'does' | 'says' | 'name'>>;
export type InEdit =
  | { t: 'put'; piece: Piece }
  | { t: 'set'; id: string; to: Patch }
  | { t: 'away'; id: string }
  | { t: 'look'; look: Look };
/** The inside of one room. */
export type Inner = { pieces: Piece[]; away: Piece[]; look: Look };
export type Refusal = 'full' | 'blocks' | 'gone' | 'space';

const text = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const hex = (v: unknown) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : undefined);
const num = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.max(min, Math.min(max, v)) * 100) / 100 : undefined);
const quarter = (v: number) => Math.round(v * 4) / 4;

// ---------- checking what comes over the wire ----------

/** The shapes of a made piece, tidied up: at most MAX_PARTS, nothing bigger than a room can hold. */
export function cleanParts(raw: unknown): Part[] | undefined {
  if (!Array.isArray(raw) || !raw.length) return undefined;
  const out: Part[] = [];
  for (const p of raw.slice(0, MAX_PARTS) as Record<string, unknown>[]) {
    const s = SHAPES.find((q) => q === p?.s), c = p?.c === '@' || p?.c === '@l' || p?.c === '@d' ? p.c : hex(p?.c);
    const [x, z] = [num(p?.x, -1.5, 1.5), num(p?.z, -1.5, 1.5)], y = num(p?.y, 0, 3);
    const [w, h, d] = [num(p?.w, 0.03, 3), num(p?.h, 0.03, 3), num(p?.d, 0.03, 3)];
    if (!s || !c || x === undefined || y === undefined || z === undefined || !w || !h || !d) return undefined;
    const part: Part = { s, x, y, z, w, h, d, c };
    for (const k of ['rx', 'ry', 'rz'] as const) { const a = num(p[k], -360, 360); if (a) part[k] = a; }
    if (p.glow === true) part.glow = true;
    if (p.lid === true) part.lid = true;
    out.push(part);
  }
  return out;
}

const doesAllowed = (kind: string, v: unknown): Does | undefined => (v === 'none' ? 'none' : v === 'slide' ? (kind === 'slide' ? 'slide' : undefined) : DOES.find((d) => d === v));

function cleanPatch(raw: unknown, kind?: string): Patch | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>, out: Patch = {};
  if (r.x !== undefined) { const x = num(r.x, -8, 8); if (x === undefined) return undefined; out.x = x; }
  if (r.z !== undefined) { const z = num(r.z, -8, 8); if (z === undefined) return undefined; out.z = z; }
  if (r.turn !== undefined) { if (!Number.isInteger(r.turn)) return undefined; out.turn = (((r.turn as number) % 8) + 8) % 8; }
  if (r.scale !== undefined) { const s = SCALES.find((q) => q === r.scale); if (!s) return undefined; out.scale = s; }
  if (r.color !== undefined) { const c = hex(r.color); if (!c) return undefined; out.color = c; }
  if (r.does !== undefined) { const d = kind ? doesAllowed(kind, r.does) : r.does === 'slide' ? 'slide' : doesAllowed('', r.does); if (!d) return undefined; out.does = d; }
  if (r.says !== undefined) out.says = text(r.says, 80);
  if (r.name !== undefined) out.name = text(r.name, 40);
  return out;
}

export function cleanPiece(raw: unknown): Piece | undefined {
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !/^[a-z0-9-]{1,48}$/.test(r.id) || typeof r.kind !== 'string') return undefined;
  if (r.kind !== 'made' && !isKind(r.kind)) return undefined;
  const parts = r.kind === 'made' ? cleanParts(r.parts) : undefined;
  if (r.kind === 'made' && !parts) return undefined;
  const p = cleanPatch({ ...r, turn: r.turn ?? 0, scale: r.scale ?? 1, x: r.x ?? 0, z: r.z ?? 0 }, r.kind);
  return p && ({ id: r.id, kind: r.kind, ...p, ...(parts ? { parts } : {}) } as Piece);
}

export function cleanLook(raw: unknown): Look | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>, out: Look = {};
  const wall = hex(r.wall), floor = hex(r.floor), pattern = PATTERNS.find((p) => p === r.pattern);
  if (wall) out.wall = wall;
  if (floor) out.floor = floor;
  if (pattern) out.pattern = pattern;
  if (typeof r.tiles === 'boolean') out.tiles = r.tiles;
  if (typeof r.night === 'boolean') out.night = r.night;
  return out;
}

/** Edits from the wire, or undefined if any of it is not one. */
export function parseInside(raw: unknown): InEdit[] | undefined {
  if (!Array.isArray(raw) || raw.length > MAX_STEPS) return undefined;
  const out: InEdit[] = [];
  for (const e of raw as Record<string, unknown>[]) {
    if (e?.t === 'put') { const piece = cleanPiece(e.piece); if (!piece) return undefined; out.push({ t: 'put', piece }); }
    else if (e?.t === 'look') { const look = cleanLook(e.look); if (!look) return undefined; out.push({ t: 'look', look }); }
    else if ((e?.t === 'set' || e?.t === 'away') && typeof e.id === 'string' && e.id.length <= 48) {
      if (e.t === 'away') out.push({ t: 'away', id: e.id });
      else { const to = cleanPatch(e.to); if (!to) return undefined; out.push({ t: 'set', id: e.id, to }); }
    } else return undefined;
  }
  return out;
}

// ---------- the floor ----------

export type Block = { x: number; z: number; w: number; d: number };
const EDGE = 0.2; // the skirting board
const DOOR_DEEP = 1.3, DOOR_WIDE = 1.1;

/** The built-in furniture of a room, spread out a little if somebody made the room wider. */
export function fixedOf(room: Pick<Room, 'id' | 'name' | 'size' | 'height' | 'floor'>): Fixed | undefined {
  const known = FIXED[realRoomKey(room.id, room.name) ?? ''];
  if (!known) return undefined;
  const f = known.tall && roomHeight(room) > 1 ? { ...known, solids: [...known.solids, ...known.tall.solids], uses: [...known.uses, ...known.tall.uses] } : known;
  const k = roomWidth(room as Room) / f.w;
  return k === 1 ? f : { w: f.w * k, solids: f.solids.map(([x, z, w, d]) => [x * k, z * k, w, d]), bounce: f.bounce?.map(([x, z, w, d]) => [x * k, z * k, w, d]), uses: f.uses.map(([x, z, r]) => [x * k, z * k, r]) };
}

/** Do you bump into it? Rugs, wall things, bouncy things and little things do not stop you. */
export function isSolid(p: Piece): boolean {
  const f = footprint(p);
  return !kindOf(p)?.wall && doesOf(p) !== 'bounce' && f.top > 0.22 && Math.max(f.x1 - f.x0, f.z1 - f.z0) > 0.5;
}
export const blockOf = (p: Piece): Block => { const f = footprint(p); return { x: p.x + (f.x0 + f.x1) / 2, z: p.z + (f.z0 + f.z1) / 2, w: (f.x1 - f.x0) * 0.92, d: (f.z1 - f.z0) * 0.92 }; };

/** Keep a piece inside the walls; a wall thing goes to the nearer long wall and faces the room. */
export function snap(p: Piece, w: number): Piece {
  const near = p.z > 0;
  const q = kindOf(p)?.wall ? { ...p, turn: near ? 4 : 0 } : p;
  const f = footprint(q), lim = w / 2 - EDGE;
  const fit = (v: number, lo: number, hi: number) => (hi - lo > 2 * lim ? -(lo + hi) / 2 : Math.max(-lim - lo, Math.min(lim - hi, v)));
  return { ...q, x: fit(q.x, f.x0, f.x1), z: kindOf(p)?.wall ? (near ? lim - 0.05 : 0.05 - lim) : fit(q.z, f.z0, f.z1) };
}

/** Can you walk from the way in to the way out, and to everything you can use? */
export function wayIsClear(w: number, blocks: Block[], uses: number[][] = [], exit = true): boolean {
  const step = 0.25, body = 0.3, half = Math.floor((w / 2 - 0.25) / step), deep = Math.floor((w / 2 - 0.6) / step), wide = half * 2 + 1;
  const open = new Uint8Array(wide * (deep * 2 + 1)).fill(1);
  for (const b of blocks) {
    for (let i = Math.max(-half, Math.ceil((b.x - b.w / 2 - body) / step)); i <= Math.min(half, Math.floor((b.x + b.w / 2 + body) / step)); i++) {
      for (let j = Math.max(-deep, Math.ceil((b.z - b.d / 2 - body) / step)); j <= Math.min(deep, Math.floor((b.z + b.d / 2 + body) / step)); j++) open[(j + deep) * wide + i + half] = 0;
    }
  }
  const at = (i: number, j: number) => (j + deep) * wide + i + half;
  if (!open[at(-half, 0)]) return false;
  const todo = [[-half, 0]];
  open[at(-half, 0)] = 2;
  const left = new Set(uses);
  while (todo.length) {
    const [i, j] = todo.pop()!;
    for (const u of left) if (Math.hypot(i * step - u[0], j * step - u[1]) < u[2]) left.delete(u);
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (Math.abs(a) <= half && Math.abs(b) <= deep && open[at(a, b)] === 1) { open[at(a, b)] = 2; todo.push([a, b]); }
  }
  return !left.size && (!exit || open[at(half, 0)] === 2);
}

const hits = (a: Block, b: Block, slack = 0) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 - slack && Math.abs(a.z - b.z) < (a.d + b.d) / 2 - slack;
const asBlocks = (l: number[][] = []): Block[] => l.map(([x, z, w, d]) => ({ x, z, w, d }));

/** The pieces this one would stand inside of. Rugs, wall things and little things on a table do not count. */
export function clashes(pieces: Piece[], p: Piece): Piece[] {
  const stands = (q: Piece) => footprint(q).top > 0.22 && !kindOf(q)?.wall;
  return stands(p) && !restsAt(p, pieces) ? pieces.filter((q) => q.id !== p.id && stands(q) && !restsAt(q, [p]) && hits(blockOf(p), blockOf(q), 0.1)) : [];
}

/** Why a piece cannot stand here, or undefined when it can. */
export function whyNot(room: Room, pieces: Piece[], p: Piece): Refusal | undefined {
  const w = roomWidth(room), fixed = fixedOf(room), me = blockOf(p), others = pieces.filter((q) => q.id !== p.id);
  if (me.w > w - 0.3 || me.d > w - 0.3) return 'space';
  if (kindOf(p)?.wall) return undefined;
  const flat = footprint(p).top <= 0.22;
  if (!flat) {
    for (const s of [-1, 1]) if (hits(me, { x: s * (w / 2 - DOOR_DEEP / 2), z: 0, w: DOOR_DEEP, d: DOOR_WIDE * 2 })) return 'blocks';
    if (asBlocks([...(fixed?.solids ?? []), ...(fixed?.bounce ?? [])]).some((b) => hits(me, b, 0.05))) return 'space';
  }
  if (!isSolid(p)) return undefined;
  const blocks = [...asBlocks(fixed?.solids), ...others.filter(isSolid).map(blockOf)];
  // a room that was already tight (an old plan) is not this piece's fault
  if (!wayIsClear(w, [...blocks, me], fixed?.uses) && wayIsClear(w, blocks, fixed?.uses)) return 'blocks';
  return undefined;
}

/** A nice empty spot for a new piece: by the walls first, never on top of something. */
export function freeSpot(room: Room, pieces: Piece[], p: Piece): Piece | undefined {
  const w = roomWidth(room), n = Math.floor((w / 2 - 0.3) / 0.5), spots: { x: number; z: number; score: number }[] = [];
  const middle = footprint(p).top <= 0.22 && !kindOf(p)?.wall; // rugs like the middle
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    const x = i * 0.5, z = j * 0.5;
    spots.push({ x, z, score: middle ? Math.hypot(x, z) : (w / 2 - Math.max(Math.abs(x), Math.abs(z))) * 2 + Math.abs(x) * 0.6 + (z > 0 ? 0.35 : 0) });
  }
  const taken = [...asBlocks([...(fixedOf(room)?.solids ?? []), ...(fixedOf(room)?.bounce ?? [])]), ...pieces.filter((q) => footprint(q).top > 0.22 && !!kindOf(q)?.wall === !!kindOf(p)?.wall).map(blockOf)];
  for (const s of spots.sort((a, b) => a.score - b.score)) {
    const q = snap({ ...p, x: s.x, z: s.z, turn: kindOf(p)?.wall ? 0 : s.z > w / 4 ? 4 : 0 }, w);
    const me = blockOf(q), room1 = middle ? pieces.filter((o) => footprint(o).top <= 0.22).map(blockOf) : taken;
    if (!room1.some((b) => hits({ ...me, w: me.w + 0.15, d: me.d + 0.15 }, b)) && !whyNot(room, pieces, q)) return q;
  }
  return undefined;
}

/** How high a little thing stands: on the table under it, or on the floor. */
export function restsAt(p: Piece, pieces: Piece[]): number {
  if (!kindOf(p)?.small) return 0;
  return Math.max(0, ...pieces.filter((q) => kindOf(q)?.table && q.id !== p.id).map((q) => { const b = blockOf(q); return Math.abs(p.x - b.x) < b.w / 2 && Math.abs(p.z - b.z) < b.d / 2 ? footprint(q).top : 0; }));
}

// ---------- the room ----------

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'thing';
export const freshPieceId = (i: Inner, name: string) => {
  const taken = new Set([...i.pieces, ...i.away].map((p) => p.id)), base = slug(name);
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
};

/** A thing in the room's list as a piece: a ready-made one if its words fit, otherwise a parcel with its name on. */
export const pieceFor = (id: string, thing: string): Piece => ({ id, kind: guessKind(thing) ?? 'parcel', x: 0, z: 0, turn: 0, scale: 1, name: text(thing, 40) });
const isThing = (t: string) => !/door|gate|password/i.test(t); // those lock the real door

/** Put the things of a list in the free spots of a room. */
export function addThings(room: Room, inner: Inner, things: string[]): Inner {
  let pieces = inner.pieces;
  for (const thing of things.filter(isThing)) {
    if (pieces.length >= MAX_PIECES) break;
    const p = freeSpot(room, pieces, pieceFor(freshPieceId({ ...inner, pieces }, thing), thing));
    if (p) pieces = [...pieces, p];
  }
  return { ...inner, pieces };
}

/** A room as it stands. One nobody has laid out yet gets its list of things set out, and a toy box. */
export function insideOf(room: Room): Inner {
  const inner: Inner = { pieces: room.inside ?? [], away: room.away ?? [], look: room.look ?? {} };
  if (room.inside || realRoomKey(room.id, room.name)) return inner;
  return addThings(room, inner, [...room.things.filter(isThing).slice(0, 8), ...(roomWidth(room) >= 6 ? ['toy box'] : [])]);
}

export function applyOne(room: Room, i: Inner, e: InEdit): Inner | Refusal {
  const w = roomWidth(room);
  if (e.t === 'look') return realRoomKey(room.id, room.name) ? 'gone' : { ...i, look: { ...i.look, ...e.look } };
  if (e.t === 'put') {
    if (i.pieces.length >= MAX_PIECES) return 'full';
    if (i.pieces.some((p) => p.id === e.piece.id)) return 'gone';
    const p = snap({ ...e.piece, x: quarter(e.piece.x), z: quarter(e.piece.z) }, w);
    return whyNot(room, i.pieces, p) ?? { ...i, pieces: [...i.pieces, p], away: i.away.filter((q) => q.id !== p.id) };
  }
  const was = i.pieces.find((p) => p.id === e.id);
  if (!was) return 'gone';
  if (e.t === 'away') return { ...i, pieces: i.pieces.filter((p) => p !== was), away: [was, ...i.away].slice(0, MAX_AWAY) };
  if (e.to.does === 'slide' && was.kind !== 'slide') return 'gone';
  const to = { ...e.to, ...(e.to.x !== undefined ? { x: quarter(e.to.x) } : {}), ...(e.to.z !== undefined ? { z: quarter(e.to.z) } : {}) };
  const now = snap({ ...was, ...to }, w);
  const moved = (['x', 'z', 'turn', 'scale', 'does'] as const).some((k) => e.to[k] !== undefined); // new colours and words always fit
  return (moved && whyNot(room, i.pieces, now)) || { ...i, pieces: i.pieces.map((p) => (p === was ? now : p)) };
}

/** Replay edits on a room as it is now. What no longer fits is skipped and counted. */
export function applyInside(room: Room, start: Inner, edits: InEdit[]): { inner: Inner; skipped: number } {
  let inner = start, skipped = 0;
  const renamed = new Map<string, string>(); // a friend took the id first
  for (const raw of edits) {
    let e = raw;
    if (e.t === 'put' && inner.pieces.some((p) => p.id === (e as { piece: Piece }).piece.id)) {
      const id = freshPieceId(inner, e.piece.id);
      renamed.set(e.piece.id, id);
      e = { t: 'put', piece: { ...e.piece, id } };
    } else if ((e.t === 'set' || e.t === 'away') && renamed.has(e.id)) e = { ...e, id: renamed.get(e.id)! };
    const next = applyOne(room, inner, e);
    if (typeof next === 'string') skipped++;
    else inner = next;
  }
  return { inner, skipped };
}

const list = (l: string[]) => (l.length > 3 ? `${l.slice(0, 2).join(', ')} and ${l.length - 2} more things` : l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);
/** What changed, in words to read aloud: "put a cat and a lamp in Pet Corner". Empty if nothing did. */
export function describeInside(name: string, before: Inner, after: Inner): string {
  const out: string[] = [], had = new Map(before.pieces.map((p) => [p.id, p]));
  const fresh = after.pieces.filter((p) => !had.has(p.id));
  const gone = before.pieces.filter((p) => !after.pieces.some((q) => q.id === p.id));
  const changed = after.pieces.filter((p) => had.has(p.id) && JSON.stringify(had.get(p.id)) !== JSON.stringify(p));
  if (fresh.length) out.push(`put ${list(fresh.map(aName))} in ${name}`);
  if (gone.length) out.push(`took ${list(gone.map((p) => `the ${nameOf(p)}`))} out of ${name}`);
  if (changed.length) out.push(`changed ${list(changed.map((p) => `the ${nameOf(p)}`))} in ${name}`);
  if (JSON.stringify(before.look) !== JSON.stringify(after.look)) out.push(`gave ${name} new colours`);
  return out.join(', ');
}
