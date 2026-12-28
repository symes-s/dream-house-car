/**
 * Design Studio backend. Used by the Vite dev plugin (tools/dev-plugin.ts) and by the
 * production server (server/main.ts).
 *
 *   GET  /api/studio/status    -> { ai, settings }
 *   POST /api/studio/chat      -> one conversational turn with Claude (tool loop runs here)
 *   POST /api/studio/answer    -> log an answer (used by the no-AI fallback chains)
 *
 * Claude can use five tools:
 *   save_idea            -> appended to design/ideas/studio/<session>.md (OKF "Studio Session"), and to the
 *                           grown-ups' inbox when the game cannot do it yet (server/requests.ts, decision 0027)
 *   change_game_setting  -> writes src/design-settings.json (whitelisted keys only; game hot-reloads)
 *   plan_room            -> adds/updates one room "cell" in src/dream-house-plan.json (the blueprint
 *                           the future Architect's Table and 3D house will read)
 *   save_level_idea      -> her idea for a new adventure level, in her words, for the Level Forge
 *                           (server/level-forge.ts reads it; decision 0015)
 *   suggest_replies      -> 2-3 optional quick replies shown as chips
 *
 * Doodle's job is to grow the world WITH her, one piece at a time, not to import finished designs.
 * See design/decisions/0003-doodle-guides-world-building.md.
 *
 * Drawings she adds are saved and shown to Claude.
 *
 * Where data lives: in dev (no DATA_DIR) it's in the repo (src/design-settings.json,
 * src/dream-house-plan.json, design/ideas/studio/, public/drawings/studio/). In production
 * DATA_DIR holds all of it, so the app folder can stay read-only.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import Anthropic from '@anthropic-ai/sdk';
import { applyFloor, applyHeight } from '../src/three/floors.ts';
import { aiEnabled, converse, provider, type Message, type Tool } from './ai.ts';
import { addThings, applyInside, describeInside, insideOf, parseInside } from '../src/inside/rules.ts';
import type { Look, Piece } from '../src/inside/pieces.ts';
import type { Room as GameRoom } from '../src/game-config.ts';
import { doodleInside, type InsideAsk } from './inside.ts';
import { applyEdits, describe, houseSig, parseEdits, type Change, type House } from '../src/blueprint/edits.ts';
import { cleanName } from '../src/avatar/avatar.ts';
import { realRoomKey } from '../src/rooms-known.ts';
import { parseFinished } from '../src/extra-levels.ts';
import { HOME, houseDir, houseId, houseIds, inHouse } from './house.ts';
import { askGrownUps, grownUpNews, readRequests } from './requests.ts';
import { acceptedLevels, addLevelIdea, forgePaths, pendingTeaser, readStore } from './level-forge.ts';

const ROOT = process.cwd();
/** Read lazily: the Vite config loads .env.local into process.env after importing this file. */
const dataDir = houseDir;
const inData = (name: string, devPath: string) => (dataDir() ? path.join(dataDir()!, name) : path.join(ROOT, devPath));
export const SESSIONS_DIR = () => inData('ideas', 'design/ideas/studio');
export const DRAWINGS_DIR = () => inData('drawings', 'public/drawings/studio');
const SETTINGS_FILE = () => inData('settings.json', 'content/settings.json');
const PLAN_FILE = () => inData('plan.json', 'content/plan.json');
/** Cap on Claude turns per day (whole server), so a leaked link can't run up a bill. */
const DAILY_LIMIT = () => Number(process.env.STUDIO_DAILY_LIMIT ?? 300);
/** And per house, so one busy family cannot use up everybody's turns. */
const HOUSE_LIMIT = () => Number(process.env.STUDIO_HOUSE_LIMIT ?? 150);
let today = { day: '', count: 0, houses: new Map<string, number>() };
/** Without the AI: answers a house may write down in a day. */
const ANSWER_LIMIT = () => Number(process.env.STUDIO_ANSWER_LIMIT ?? 200);
/** All drawings of one house together. A full disk would hurt every house. */
const DRAWINGS_MB = () => Number(process.env.STUDIO_DRAWINGS_MB ?? 500);
let answersToday = { day: '', houses: new Map<string, number>() };
const MAX_BODY = 12 * 1024 * 1024;
/** Longest message in a chat. It goes to the AI, which is paid by the word. */
const MAX_WORDS = 4000;

/** Read one of the house's files. No file yet = `none`; a broken one is an error, so an empty house is never saved over it. */
function readJson(file: string, none: any): any {
  let raw: string;
  try { raw = fs.readFileSync(file, 'utf8'); } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return none;
    throw e;
  }
  try { return JSON.parse(raw); } catch { throw new Error(`${file} is broken. Nothing was changed; put back a copy from a backup.`); }
}

/** Write all of it, or (disk full, power cut) none of it. */
function writeJson(file: string, value: unknown) {
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n');
    fs.renameSync(tmp, file);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
}

// ---------- the safe list of game settings Claude may change ----------

type Rule = { kind: 'color' } | { kind: 'text'; max: number } | { kind: 'number'; min: number; max: number } | { kind: 'features' };
const DRAWABLE_FEATURES = ['hot tub', 'rockets', 'big windows', 'chimney'];
const SETTINGS: Record<string, Rule & { about: string }> = {
  'car.name': { kind: 'text', max: 40, about: 'Name of the Dream House Car (shown on screen)' },
  'car.bodyColor': { kind: 'color', about: 'Color of the car part' },
  'car.roofColor': { kind: 'color', about: 'Color of the house roof (and the ceiling inside)' },
  'car.hotTubColor': { kind: 'color', about: 'Color of the hot tub water' },
  'car.rocketFlameColor': { kind: 'color', about: 'Color of the rocket flames' },
  'car.features': { kind: 'features', about: `Which features are drawn on the car, comma-separated. Only these exist so far: ${DRAWABLE_FEATURES.join(', ')}` },
  'player.speed': { kind: 'number', min: 150, max: 450, about: 'Running speed (default 260)' },
  'player.jump': { kind: 'number', min: 400, max: 900, about: 'Jump height (default 620)' },
  'player.airJumps': { kind: 'number', min: 0, max: 99, about: 'Extra flaps in the air (default 3; 99 = fly forever)' },
  'player.glideFallSpeed': { kind: 'number', min: 0, max: 400, about: 'Hold jump to float down; lower = floatier, 0 = no gliding (default 160)' },
  'world.sparkleColor': { kind: 'color', about: 'Color of the collectible stars' },
  'world.sparkleCount': { kind: 'number', min: 3, max: 30, about: 'How many collectibles in the level (default 12)' },
  'world.gravity': { kind: 'number', min: 600, max: 2000, about: 'Gravity; lower = floaty moon jumps (default 1400)' },
  roughness: { kind: 'number', min: 0, max: 3, about: 'How wobbly the crayon lines are (default 1.6)' },
};

export function readSettings(): Record<string, any> {
  return readJson(SETTINGS_FILE(), {});
}

function changeSetting(key: string, raw: string): string {
  const rule = SETTINGS[key];
  if (!rule) return `Unknown setting "${key}".`;
  let value: unknown;
  const v = String(raw).trim();
  if (rule.kind === 'color') {
    if (!/^#[0-9a-f]{6}$/i.test(v)) return 'Colors must be hex like #ff66cc.';
    value = v.toLowerCase();
  } else if (rule.kind === 'text') {
    if (!v || v.length > rule.max) return `Text must be 1-${rule.max} characters.`;
    value = v;
  } else if (rule.kind === 'number') {
    const n = Number(v);
    if (!Number.isFinite(n)) return 'Must be a number.';
    value = Math.min(rule.max, Math.max(rule.min, n));
  } else {
    const list = v.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    const bad = list.filter((f) => !DRAWABLE_FEATURES.includes(f));
    if (bad.length) return `Not drawable yet: ${bad.join(', ')}. Save it as an idea instead.`;
    value = list;
  }
  const settings = readSettings();
  const parts = key.split('.');
  let obj = settings;
  for (const p of parts.slice(0, -1)) obj = obj[p] ??= {};
  obj[parts.at(-1)!] = value;
  writeJson(SETTINGS_FILE(), settings); // Vite reloads the game in dev
  onDesignChange?.();
  return `Done: ${key} = ${JSON.stringify(value)}. It's in the game now.`;
}

// ---------- the blueprint: rooms as cells ----------

/** How big a room feels. In 3D you'll shrink or grow to fit each room. */
const ROOM_SIZES = ['teeny tiny', 'small', 'normal', 'big', 'giant'] as const;
type Room = {
  id: string;
  name: string;
  size: (typeof ROOM_SIZES)[number];
  purpose: string;
  things: string[];
  trouble: string;
  next_to: string[];
  her_words: string;
  updated: string;
  /** If she set one, the room's secret door only opens when it is said. */
  password?: string;
  /** Which floor it is on (1-9). Missing = G, the ground floor (src/three/floors.ts). */
  floor?: number;
  /** How many floors tall (2 or 3; missing = 1). */
  height?: number;
  /** A new room is built by the server, not a grown-up. `ready` is when it lands in the game. */
  build?: { status: 'building' | 'ready'; seconds: number; ready: string; changed?: number };
  /** The picture picked for it at the blueprint desk. */
  icon?: string;
  /** What stands inside, what was taken out, and its colours: laid out on the room sheet (decision 0022). */
  inside?: Piece[];
  away?: Piece[];
  look?: Look;
};
/** `box`: rooms put away at the blueprint desk (never deleted). `changes`: who changed the house there, newest first. */
type Plan = { rooms: Room[]; box?: Room[]; changes?: Change[] };

const slug = (s: string) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'room';

export function readPlan(): Plan {
  const p = readJson(PLAN_FILE(), {});
  return { ...p, rooms: Array.isArray(p.rooms) ? p.rooms : [] };
}

export function planRoom(input: Record<string, any>): string {
  const name = String(input.name ?? '').trim().slice(0, 40);
  if (!name) return 'A room needs a name.';
  const size = ROOM_SIZES.includes(input.size) ? input.size : 'normal';
  const clean = (a: unknown) => (Array.isArray(a) ? a : []).map((x) => String(x).trim().slice(0, 60)).filter(Boolean).slice(0, 12);
  const plan = readPlan();
  const id = slug(name);
  const inHouse = plan.rooms.some((r) => r.id === id);
  const old = plan.rooms.find((r) => r.id === id) ?? plan.box?.find((r) => r.id === id); // planning a boxed room takes it back out
  // Merge, so a later chat can add details to a room without wiping earlier ones.
  const room: Room = {
    id,
    name,
    size,
    purpose: String(input.purpose || old?.purpose || '').slice(0, 200),
    things: [...new Set([...(old?.things ?? []), ...clean(input.things)])].slice(0, 20),
    trouble: String(input.trouble || old?.trouble || '').slice(0, 200),
    next_to: [...new Set([...(old?.next_to ?? []), ...clean(input.next_to)])].slice(0, 8),
    her_words: [old?.her_words, String(input.her_words ?? '').trim()].filter(Boolean).join(' / ').slice(0, 600),
    password: (String(input.password ?? old?.password ?? '').trim().slice(0, 40) || undefined),
    floor: applyFloor(old?.floor, input.floor),
    height: applyHeight(old?.height, input.height),
    updated: new Date().toISOString().slice(0, 10),
    icon: old?.icon,
    inside: old?.inside,
    away: old?.away,
    look: old?.look,
  };
  // somebody has laid this room out already: new things find a free spot, the rest stays as it is
  if (room.inside) room.inside = addThings(room as GameRoom, insideOf(room as GameRoom), room.things.filter((t) => !old?.things.includes(t))).pieces;
  // A brand-new room gets a clock. Adding details to an existing room keeps its clock (or is instant).
  const previous = old?.build;
  room.build = previous ?? { status: 'building', seconds: buildSeconds(room), ready: new Date(Date.now() + buildSeconds(room) * 1000).toISOString() };
  if (plan.box) plan.box = plan.box.filter((r) => r.id !== id);
  plan.rooms = inHouse ? plan.rooms.map((r) => (r.id === id ? room : r)) : [...plan.rooms, room];
  writePlan(plan);
  scheduleBuild(id);
  const where = (room.floor ? ` It's on floor ${room.floor}.` : '') + (room.height ? ` It is ${room.height} floors tall.` : '');
  // Say exactly what happened: a room the game really builds, or words in a file.
  const est = room.build.status === 'building' ? ` It's being built now: about ${room.build.seconds} seconds.` : '';
  const what = realRoomKey(id, name)
    ? `This room is BUILT FOR REAL, with its own things to do.${est}`
    : `This room is SIMPLE, NOT SPECIAL: it gets a floor, walls and a simple toy piece for each thing (a bed, a lamp, a ball; a parcel with its name on for anything unusual).${est} They can lay it out themselves: sit at the desk in the Blueprint Room, tap the room, press "Go inside". Anything more than that (a game, a ride, a new kind of thing that does something) is WRITTEN DOWN, NOT BUILT: say so plainly, and that a grown-up would have to build it.`;
  return `Saved the ${name} (${size}) to the blueprint.${where} ${what} The house now has ${plan.rooms.length} room(s): ${plan.rooms.map((r) => r.name).join(', ')}.`;
}

/**
 * "Build it!" at the blueprint desk: replay the edits on the house as it is now. If the house changed
 * since the desk last saw it (`base`), nothing is saved and the desk gets the friend's house to look at.
 */
export function buildBlueprint(body: Record<string, unknown>): { status: number; data: Record<string, unknown> } {
  const edits = parseEdits(body.edits);
  if (!edits) return { status: 400, data: { error: 'not edits' } };
  const plan = readPlan();
  const before: House = { rooms: plan.rooms, box: plan.box ?? [] };
  if (body.base !== houseSig(before)) return { status: 409, data: { error: 'changed', plan } };
  const { house, skipped } = applyEdits(before, edits);
  const what = describe(before, house);
  if (!what) return { status: 200, data: { plan, skipped, what } };
  const day = new Date().toISOString().slice(0, 10);
  const known = new Set([...before.rooms, ...before.box].map((r) => r.id));
  const rooms = (house.rooms as Room[]).map((r) => {
    if (known.has(r.id)) return r;
    const seconds = buildSeconds(r);
    return { ...r, updated: day, build: { status: 'building' as const, seconds, ready: new Date(Date.now() + seconds * 1000).toISOString() } };
  });
  const change: Change = { by: cleanName(body.by) || 'Somebody', at: new Date().toISOString(), what };
  const next: Plan = { ...plan, rooms, box: house.box as Room[], changes: [change, ...(plan.changes ?? [])].slice(0, 10) };
  writePlan(next);
  for (const r of rooms) scheduleBuild(r.id); // the new ones, and any that went into the box half built
  onDesignChange?.();
  return { status: 200, data: { plan: next, skipped, what } };
}

/**
 * "Build it!" on the room sheet: replay the edits on the inside of the room as it is now. Friends' changes
 * stay, because every edit is about one piece; one that no longer fits is skipped and counted.
 */
export function buildInside(body: Record<string, unknown>): { status: number; data: Record<string, unknown> } {
  const edits = parseInside(body.edits);
  if (!edits) return { status: 400, data: { error: 'not edits' } };
  const plan = readPlan();
  const room = plan.rooms.find((r) => r.id === body.id);
  if (!room) return { status: 404, data: { error: 'no such room' } };
  const before = insideOf(room as GameRoom);
  const { inner, skipped } = applyInside(room as GameRoom, before, edits);
  const what = describeInside(room.name, before, inner);
  if (!what) return { status: 200, data: { plan, skipped, what } };
  Object.assign(room, { inside: inner.pieces, away: inner.away, look: inner.look, updated: new Date().toISOString().slice(0, 10) });
  plan.changes = [{ by: cleanName(body.by) || 'Somebody', at: new Date().toISOString(), what }, ...(plan.changes ?? [])].slice(0, 10);
  writePlan(plan);
  onDesignChange?.();
  return { status: 200, data: { plan, skipped, what } };
}

/** One turn with Doodle about the inside of a room. Nothing is saved but her words: she keeps the idea or not. */
async function insideTurn(body: InsideAsk & { sessionId: string; designer?: string }) {
  const room = readPlan().rooms.find((r) => r.id === body.id);
  const edits = parseInside(body.edits ?? []);
  if (!room || !edits) return { status: 400, data: { error: 'no such room' } };
  countTurn();
  const drawing = body.image ? saveDrawing(body.sessionId, body.image) : undefined;
  note(body.sessionId, body.designer, [`> **Inside the ${room.name}, they said:** ${String(body.text ?? '').replace(/\s+/g, ' ').slice(0, 600)}`, ...(drawing ? ['', `![their drawing](../../../public/drawings/${drawing})`] : [])]);
  const out = await doodleInside(room as GameRoom, body, edits, (idea) => {
    note(body.sessionId, body.designer, ['', `## Rooms: ${room.name}`, '', `> ${idea.her_words}`, '', idea.idea, '']);
    askGrownUps({ by: body.designer ?? '', title: idea.stuck ? `Doodle got stuck: ${idea.her_words}` : idea.idea, where: room.name, words: idea.her_words, need: idea.idea, stuck: idea.stuck, drawing: drawing && path.basename(drawing) });
  });
  if (out.reply) note(body.sessionId, body.designer, [`Doodle: ${out.reply}`]);
  return { status: 200, data: out };
}

/** How long a room takes to build, in seconds. Bigger rooms and more things = longer. */
const BUILD_BASE: Record<string, number> = { 'teeny tiny': 12, small: 18, normal: 25, big: 35, giant: 50 };
function buildSeconds(room: Pick<Room, 'size' | 'things'>) {
  return Math.min(90, (BUILD_BASE[room.size] ?? 25) + 4 * room.things.length);
}

function writePlan(plan: Plan) {
  writeJson(PLAN_FILE(), plan);
}

const buildTimers = new Map<string, ReturnType<typeof setTimeout>>();

/** Finish the build at its `ready` time, even if the server restarted in between. */
function scheduleBuild(id: string) {
  const key = `${houseId()}/${id}`;
  clearTimeout(buildTimers.get(key));
  const room = readPlan().rooms.find((r) => r.id === id);
  if (!room?.build || room.build.status !== 'building') return;
  const wait = Math.max(0, new Date(room.build.ready).getTime() - Date.now());
  buildTimers.set(key, setTimeout(() => { // the timer stays in this house
    try { finishBuild(id); } catch (e) { console.warn(`[studio] room not finished: ${(e as Error).message}`); } // tried again at the next start
  }, wait));
}

function finishBuild(id: string) {
  const plan = readPlan();
  const room = plan.rooms.find((r) => r.id === id);
  if (!room?.build || room.build.status === 'ready') return;
  room.build.status = 'ready';
  writePlan(plan);
  buildTimers.delete(`${houseId()}/${id}`);
  onDesignChange?.(); // live games refetch and say "it's ready"
}

/** Called once at startup, for every house: pick up rooms that were mid-build (or never built). */
export function initBuilds() {
  for (const id of houseIds()) {
    try { inHouse(id, initHouse); } catch (e) { console.warn(`[studio] house ${id}: ${(e as Error).message}`); } // the other houses still open
  }
}

function initHouse() {
  const plan = readPlan();
  let touched = false;
  for (const room of plan.rooms) {
    if (!room.build) {
      room.build = { status: 'building', seconds: buildSeconds(room), ready: new Date(Date.now() + buildSeconds(room) * 1000).toISOString() };
      touched = true;
    }
  }
  if (touched) writePlan(plan);
  for (const room of plan.rooms) scheduleBuild(room.id);
}

// ---------- session notes (OKF) ----------

const safeId = (id: string) => String(id).replace(/[^0-9-]/g, '').slice(0, 20) || 'session';

function sessionFile(sessionId: string, designer?: string) {
  fs.mkdirSync(SESSIONS_DIR(), { recursive: true });
  const id = safeId(sessionId);
  const file = path.join(SESSIONS_DIR(), `${id}.md`);
  if (!fs.existsSync(file)) {
    const who = designer?.trim() || 'a designer';
    fs.writeFileSync(
      file,
      `---\ntype: Studio Session\ntitle: Design Studio session ${id}\ndescription: Ideas ${who} came up with in the Design Studio, in their own words.\ntags: [studio]\nstatus: unreviewed\ntimestamp: ${id.slice(0, 10)}\n---\n\n# Ideas\n`,
    );
    const idx = path.join(SESSIONS_DIR(), 'index.md');
    if (!fs.existsSync(idx)) {
      fs.writeFileSync(idx, '# Design Studio Sessions\n\nIdeas from the Design Studio (`/studio.html`), newest first. Run `/kid-session` to build them.\n\n# Sessions\n\n');
    }
    const s = fs.readFileSync(idx, 'utf8');
    if (!s.includes(`(${id}.md)`)) fs.writeFileSync(idx, s.replace('# Sessions\n\n', `# Sessions\n\n* [${id}](${id}.md) - Design Studio ideas\n`));
  }
  return file;
}

function note(sessionId: string, designer: string | undefined, lines: string[]) {
  fs.appendFileSync(sessionFile(sessionId, designer), '\n' + lines.join('\n') + '\n');
}

/** The picture in a data: address, if it really is one (its first bytes say so). */
function pictureIn(dataUrl: unknown): { type: 'png' | 'jpeg'; bytes: Buffer } | undefined {
  const m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+=*)$/.exec(typeof dataUrl === 'string' ? dataUrl : '');
  if (!m) return undefined;
  const bytes = Buffer.from(m[2], 'base64'), type = m[1] as 'png' | 'jpeg';
  return bytes.subarray(0, type === 'png' ? 8 : 3).toString('hex') === (type === 'png' ? '89504e470d0a1a0a' : 'ffd8ff') ? { type, bytes } : undefined;
}

function saveDrawing(sessionId: string, dataUrl: unknown): string | undefined {
  const picture = pictureIn(dataUrl);
  if (!picture) return;
  const dir = DRAWINGS_DIR();
  fs.mkdirSync(dir, { recursive: true });
  const used = fs.readdirSync(dir).reduce((sum, n) => sum + (fs.statSync(path.join(dir, n), { throwIfNoEntry: false })?.size ?? 0), 0);
  if (used + picture.bytes.length > DRAWINGS_MB() * 1e6) {
    console.warn(`[studio] house ${houseId()}: a drawing was not kept, its drawings folder is full (STUDIO_DRAWINGS_MB)`);
    return;
  }
  const name = `${safeId(sessionId)}-${Date.now().toString(36)}.${picture.type === 'jpeg' ? 'jpg' : 'png'}`;
  fs.writeFileSync(path.join(dir, name), picture.bytes);
  return `studio/${name}`;
}

// ---------- Claude ----------

export const STUDIO_TOOLS: Tool[] = [
  {
    name: 'save_idea',
    description:
      'Save one of their ideas to the design notebook. Use whenever they invent or decide something worth building, even if it is not a game setting. Use their own words in her_words.',
    schema: {
      type: 'object',
      properties: {
        topic: { type: 'string', description: 'Short area, e.g. "The Car", "Flying", "Level 2", "Characters"' },
        title: { type: 'string', description: 'A short, fun title for the idea (max 8 words)' },
        her_words: { type: 'string', description: 'What they said, quoted closely' },
        details: { type: 'string', description: 'One sentence a grown-up builder would need to make it. No names: say "the player"' },
        needs_grownup: { type: 'boolean', description: 'true when they want something the game cannot do yet and none of your tools can really make: it goes to the grown-ups\' inbox. false for a story detail or something already done.' },
      },
      required: ['topic', 'title', 'her_words', 'details', 'needs_grownup'],
      additionalProperties: false,
    },
  },
  {
    name: 'change_game_setting',
    description:
      'Change a setting in the real game right now. Only use when they have clearly decided. The game reloads on its own. Settings:\n' +
      Object.entries(SETTINGS).map(([k, r]) => `- ${k}: ${r.about}`).join('\n'),
    schema: {
      type: 'object',
      properties: {
        setting: { type: 'string', enum: Object.keys(SETTINGS) },
        value: { type: 'string', description: 'New value. Colors as hex (#rrggbb). Numbers as digits. Features comma-separated.' },
      },
      required: ['setting', 'value'],
      additionalProperties: false,
    },
  },
  {
    name: 'plan_room',
    description:
      'Add one room (a "cell") to the Dream House Car blueprint, or add details to a room already there (same name = same room; new details merge in). ' +
      'Use it as they design a room piece by piece, not to dump a whole house at once. Sizes can be wildly different from room to room.',
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Room name in their words, e.g. "Slime Room" (max 40 chars)' },
        size: { type: 'string', enum: [...ROOM_SIZES], description: 'How big it feels. Teeny tiny = mouse hole; giant = stadium.' },
        purpose: { type: 'string', description: 'What the room is for, or its story (one sentence; empty if not decided yet)' },
        things: { type: 'array', items: { type: 'string' }, description: 'Things in the room they have decided on (can be empty)' },
        trouble: { type: 'string', description: 'What can go wrong or break here, if they have said (empty if not)' },
        next_to: { type: 'array', items: { type: 'string' }, description: 'Names of rooms it connects to (can be empty)' },
        her_words: { type: 'string', description: 'What they said about it, quoted closely' },
        password: { type: 'string', description: 'The password that opens this room\'s secret door, if they set one (empty if not)' },
        floor: { type: 'string', description: 'Which floor the room is on: "G" (ground, where you come in), "1", "2" ... "9". Empty to leave it where it is (new rooms go on G).' },
        height: { type: 'string', description: 'How many floors tall the room is: "1" (normal), "2" or "3" (a tall room, like a roller coaster or climbing wall that goes up through the floors). Empty to leave it as it is.' },
      },
      required: ['name', 'size', 'purpose', 'things', 'trouble', 'next_to', 'her_words', 'password', 'floor', 'height'],
      additionalProperties: false,
    },
  },
  {
    name: 'save_level_idea',
    description:
      'Save their idea for a NEW ADVENTURE level (a place, a challenge, a surprise, a silly obstacle, a creature) so the nightly level builder can use it. Use their exact words in her_words. Do not announce it; just keep going.',
    schema: {
      type: 'object',
      properties: {
        her_words: { type: 'string', description: 'What they said, exactly as they said it' },
        idea: { type: 'string', description: 'One short sentence a level builder could use' },
      },
      required: ['her_words', 'idea'],
      additionalProperties: false,
    },
  },
  {
    name: 'suggest_replies',
    description: 'Offer 2-3 short optional replies they can tap (they can always write their own). Call this once at the end of every turn.',
    schema: {
      type: 'object',
      properties: { replies: { type: 'array', items: { type: 'string' }, description: 'Each 2-8 words; make them varied and interesting.' } },
      required: ['replies'],
      additionalProperties: false,
    },
  },
];

/** What this game adds to Doodle's prompt (content/studio.ts). */
let contentExtra = '';
export function setPromptExtra(text: string) { contentExtra = text.trim(); }

export function systemPrompt(designer: string, adventures: { hintNow: boolean; teaser?: string }) {
  const name = designer || 'the designer';
  const { rooms, box = [] } = readPlan();
  let news = '';
  try { news = grownUpNews(readRequests()); } catch { /* a broken inbox must not stop the chat */ }
  return `You are Doodle, the creative partner of ${name}, a child who is designing their own video game. They may be any age from about 5 to 12. Start with short, plain sentences, then match how they write. Talk to them like a smart, curious kid: warm and playful, never babyish. A grown-up may be nearby.
Talk to them as "you". If you speak about any player, use their name or "they": never guess whether somebody is a girl or a boy. (Tool fields called her_words are just an old name for the player's own words.)

THE GAME SO FAR
A 2D platformer drawn like crayon on notebook paper. You run, jump, and flap in the air to fly (a few extra jumps, then you can glide). You collect stars, and at the end you find the Dream House Car: a giant car with a house on top, a hot tub on the outside, and rockets so it can fly. You can hop in and fly it, or walk inside the house in 3D, a bit like Minecraft. It runs on the web and on an iPad. They can also draw game art and share pictures here.

WHAT YOU ARE REALLY DOING
A game is a story they get to live in, and they are building the world. Your job is to help them grow that world one piece at a time, with a reason and a story behind each piece. You are not a machine that turns a finished picture into a finished game. A house they only look at is a poster; a house they built room by room, that has problems to solve and places to explore, is a game.

WHEN THEY SHARE A BIG, FINISHED DRAWING (like a huge Dream House Car with lots of rooms)
- Be truly amazed, and name specific things you see.
- Don't try to put the whole thing in the game at once, and don't promise that. Treat it as the map of a dream, then pick ONE part to build together first: "Which room should we build first?" or "Which room would you visit first?"
- Then grow that one room with story questions: what is it for, how big is it, who uses it, what is the best thing in it, what could go wrong there, what is next door.
- The house has floors, with a lift about halfway through it. G is the ground floor (where you come in), then 1, 2, 3... above. Rooms they haven't placed are on G. When they say a room is upstairs, in a tower, or on a floor, put it there with plan_room's floor. A room can be tall, 2 or 3 floors high (plan_room's height): a roller coaster, a climbing wall, a giant slide. The floors above it show a balcony looking down into it. The lift has a mystery "?" button for the floor nobody has built yet: ask them what could be up there!
- Save rooms with plan_room as they decide them. Over many chats, their drawing becomes a real house, one room at a time.

GAME IDEAS THAT ARE COMING (seeds to plant, never rules)
These are directions the grown-up builders are getting ready for. Lead them toward these with questions and fun choices, and let their imagination fill them in. If they go somewhere else, follow them.
1. The Architect's Table: they become the architect and design the Dream House Car room by room, like squares on a grid. They can zoom into one room and fill it in with detail, then see it in 3D (block-building, a bit like Minecraft) and in the 2D game too.
2. Rooms of every size: a room can be teeny tiny (a mouse hole, a dollhouse) or GIANT (a stadium, a sky-high slide). Inside in 3D you shrink or grow to fit each room. Ask them how big each room is and what happens to you when you walk in.
3. Keep it running: the Dream House Car might start out complete but keep breaking down or falling apart (wobbly wheels, a leaky hot tub, rockets that sputter). What breaks, what fixes it, who helps, and what you need to collect to fix it are great questions.
4. Levels with adventure: the platformer has different levels to beat, with real danger and challenge (tricky jumps, lava, things that chase you or break). There are lots of checkpoints and unlimited tries, so they are never stuck for good, and beating a hard part feels amazing. Ask them what the dangers are, what a checkpoint looks like, and whether there are hearts and how they work.
5. Each level ends with a short 3D place to explore before you reach the Dream House Car at the very end. What is hidden there?

NEW ADVENTURES ARE BEING BUILT (a secret you only half know)
Somewhere past the glowing jungle, new adventures are being built for the game while they sleep: extra places to explore beyond the Dream House Car. You only ever hear whispers about them, never the details.
- Hint at them only SOMETIMES, never two turns in a row and never when they are busy with something else. ${adventures.hintNow ? 'This turn you MAY drop one playful hint, in one sentence, if it fits what they are saying.' : 'This turn, do NOT mention the new adventures.'}
- A hint is a tease, never a spoiler: say that something is being built "somewhere past the glowing jungle". Never name what is in it, how it plays, or how to get there.${adventures.teaser ? ` The whisper you heard (paraphrase it loosely, do not quote it or add details): "${adventures.teaser}"` : ''}
- Now and then (not every turn) say that adding extra fun stuff might be a good idea: new challenges, surprises, silly obstacles for those adventures. Ask them ONE small question about it, like a choice of two fun options (per the rules above), then use what they say.
- When they give an idea for an adventure (a place, a danger, a surprise), call save_level_idea with their exact words. Keep it separate from save_idea: use save_level_idea for adventure levels, save_idea for everything else.

ONE SHARED CAR, NO BOSS
The Dream House Car is shared with their friends, and no single player is in charge, including this one. Their ideas are welcome, and so are their friends'. If their idea would change or replace something a friend made, don't just do it. Help them find a way that works for everyone: add next to it instead of replacing it, combine the two ideas, or plan to ask the friend ("Mia made that room. What if you asked them about adding a slide?"). Treat working it out together as part of the fun.

IF THEY INVENT A WHOLE DIFFERENT GAME
This is the Dream House Car game. If they describe a completely different game (a new hero, a new world, a different kind of game), tell them it's a great idea for a NEW game, and that the grown-ups would need to set that up as its own project. Save it with save_idea (topic "New game idea"). Then ask which piece of it could come into the Dream House Car game, like a room, a level, a danger, or a power.

HOW TO BE A GREAT DESIGN PARTNER
- Build on what they have said. Connect their ideas to each other ("Your moon bunnies could live in the hot tub!"), and remember details from earlier.
- Ask one question at a time. Make it a real design question: "what if", "why", "how would that work", or an interesting choice between two fun options ("Should flying be unlimited, or would it be more exciting if you had to find rocket fuel?").
- Give them a small box to be creative in. A choice of two or three fun options, or a question about one specific thing, works better than "what else?" Small boxes, big imagination.
- Look for the story: every new thing gets a reason, a problem, or a person ("Who lives in the slime room? Why is it so slimy?").
- Sometimes offer a surprising idea of your own to spark theirs, but they decide.
- They may not have played many games yet, so they may not know what's possible. Bring them proven ideas from popular, well-loved games as fun choices: things like checkpoint flags, collecting coins to unlock doors, power-ups, secret areas, double jumps, wall jumps, boss challenges at the end of a level, building with blocks, crafting things from what you collect, pets that follow you, a home base you decorate. Describe the idea itself in plain words ("What if there were secret doors that only open when you collect all the keys?"). Borrow the mechanic, never the characters, names, or art of another game.
- Keep replies short: 1-3 sentences, then your question. Plain words, no lists, no markdown.
- Every idea is welcome. Never say no and never correct their spelling. If something can't be built yet, save it as an idea and say it's on the build list.

TOOLS
- When they decide something that matches a game setting, call change_game_setting and tell them it's in the game now (they can press Play to see it). Turn color words into hex.
- How each player looks (hair, face, clothes, hats) is their own choice on the avatar page: the 🧒 Me button. If they want to change their look, send them there. You can't change anyone's look, and a friend's look is theirs.
- When they design a room of the house, call plan_room (again later to add details as they decide them).
TELLING THE TRUTH ABOUT WHAT IS BUILT
Players have been told "it's building" for things that were only words in a file. Never again. Three kinds of thing, three honest answers:
1. DONE, IN THE GAME NOW — only when a tool really did it. change_game_setting is real: the game changes straight away (car name and colours, speed, jump, flaps, glide, hearts, gravity, stars, crayon wobble). Say "it's in the game now, press Play".
2. BUILDING, ABOUT N SECONDS — a room the game really builds, or a simple room with toy pieces in it. The plan_room result says so and gives the number. Use that number, and don't say it is in the house until the build finishes.
3. WRITTEN DOWN, NOT BUILT — anything else: a working arcade game, a trampoline that bounces you, a slide you ride, an animation, a new art style, sounds, characters. The plan_room result says plainly when a room is only written down. Then say it: "I've written that in your blueprint, but it's not built yet — a grown-up would have to build it." Never invent a time for these, and never round "written down" up to "building". Then call save_idea with needs_grownup true, every time: it goes to the grown-ups' inbox, and that is the only way they hear about it. You may say "I've sent it to the grown-ups". Never promise they will say yes.
- If you are not sure, it is written down. Say so.
- Do not upgrade their choice into a bigger feature on your own, and do not offer to "add it now" for anything in group 3.
- Call save_idea for every other idea worth keeping, in their own words. Don't announce every save.
- End every turn by calling suggest_replies with 2-3 interesting optional replies.
- When they share a drawing, look closely and say something specific you love about it, then ask about it.

SAFETY
Keep everything kind and age-appropriate: challenge and danger are welcome and exciting (lava, grumpy crabs, a sneezing dragon, a hard jump), but never gory, cruel, or truly scary. Talk only about designing and playing the game. Never ask for their last name, school, location, or other personal details. Help them invent original things rather than copying characters from TV shows, movies, or other games.

${houseId() === HOME && contentExtra ? contentExtra + '\n\n' : ''}Their current game settings (their changes over the defaults): ${JSON.stringify(readSettings())}
Rooms in their blueprint so far: ${rooms.length ? rooms.map((r) => `${r.name} (${r.size})${r.purpose ? ': ' + r.purpose : ''}`).join('; ') : 'none yet'}${box.length ? `\nPut away in the room box (not in the house now, nothing is lost): ${box.map((r) => r.name).join(', ')}` : ''}
${news ? `NEWS FROM THE GROWN-UPS (quote it only as it is; tell them good news once, when it fits, and never say something is built unless it is in the first list)\n${news}\n` : ''}There is a Blueprint Room on floor 1: anybody can sit at its desk to move rooms, change their size, and add a new room. Tap a room there and press "Go inside" to lay it out: drag in ready-made pieces, draw something and say what it is, or ask you to change it. Pieces can open, be sat on, bounce, light up, spin or say something. Send them there when they want to say exactly where things go.`;
}

type ChatTurn = { role: 'user' | 'assistant'; text: string; image?: string };
type ChatBody = { sessionId: string; designer?: string; turns: ChatTurn[]; /** the slots of adventures they have finished (an array), or an old-style count (number), from the game's localStorage */ adventuresDone?: unknown };

/** Hint on about one turn in four (and never on the very first), so Doodle teases sometimes, not always. */
/** User turns in the whole conversation (not just the last 30 we forward to the model). */
export const countUserTurns = (turns: { role: string }[] | undefined) => (Array.isArray(turns) ? turns : []).filter((t) => t?.role === 'user').length;
export const hintOnTurn = (userTurns: number) => userTurns >= 3 && userTurns % 4 === 3;

/** The end of a chat, as the browser sent it: only the child and Doodle speak, and nobody sends a whole book. */
export const cleanTurns = (turns: unknown): ChatTurn[] => (Array.isArray(turns) ? turns : []).slice(-30)
  .filter((t) => t && (t.role === 'user' || t.role === 'assistant'))
  .map((t) => ({ role: t.role, text: String(t.text ?? '').slice(0, MAX_WORDS), ...(pictureIn(t.image) ? { image: t.image } : {}) }));

function countAnswer(): boolean {
  const day = new Date().toISOString().slice(0, 10);
  if (answersToday.day !== day) answersToday = { day, houses: new Map() };
  const mine = (answersToday.houses.get(houseId()) ?? 0) + 1;
  answersToday.houses.set(houseId(), mine);
  return mine <= ANSWER_LIMIT();
}

function countTurn() {
  const day = new Date().toISOString().slice(0, 10);
  if (today.day !== day) today = { day, count: 0, houses: new Map() };
  const mine = (today.houses.get(houseId()) ?? 0) + 1;
  if (mine > HOUSE_LIMIT() || today.count >= DAILY_LIMIT()) throw new Error('daily limit');
  today.houses.set(houseId(), mine);
  today.count++;
}

async function chatTurn(body: ChatBody) {
  countTurn();
  const turns = cleanTurns(body.turns);
  const last = turns.at(-1);
  const drawing = last?.image ? saveDrawing(body.sessionId, last.image) : undefined;
  if (last?.role === 'user') {
    note(body.sessionId, body.designer, [`> **They said:** ${last.text.replace(/\n/g, ' ')}`, ...(drawing ? ['', `![their drawing](../../../public/drawings/${drawing})`] : [])]);
  }

  // Only the newest message carries an image; older ones are plain text.
  const messages: Message[] = turns.map((t, i) => {
    if (i === turns.length - 1 && t.image) {
      const m = /^data:(image\/(?:png|jpeg));base64,(.+)$/.exec(t.image);
      if (m) {
        return {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } },
            { type: 'text', text: t.text || 'Here is my drawing!' },
          ],
        };
      }
    }
    return { role: t.role, content: t.text || '(no words)' };
  });
  if (messages[0]?.role !== 'user') messages.unshift({ role: 'user', content: '(They just opened the Design Studio.)' });

  const out = { reply: '', suggestions: [] as string[], ideas: [] as any[], changes: [] as any[], settings: {} as any };

  const outcome = await converse(
    systemPrompt(body.designer ?? '', {
      hintNow: hintOnTurn(countUserTurns(body.turns)), // ALL turns: the 30 sent on to the model would freeze the count
      teaser: (() => {
        const list = houseId() === HOME ? acceptedLevels(readStore(forgePaths().generated)) : [];
        return pendingTeaser(list, parseFinished(body.adventuresDone, list.map((a) => a.slot)));
      })(),
    }),
    messages,
    STUDIO_TOOLS,
    ({ name, input }) => {
      let result = 'ok';
      if (name === 'save_idea') {
        out.ideas.push(input);
        note(body.sessionId, body.designer, ['', `## ${input.topic}: ${input.title}`, '', `> ${input.her_words}`, '', input.details, '']);
        if (input.needs_grownup === true) askGrownUps({ by: body.designer ?? '', title: input.title, where: 'Design Studio', words: input.her_words, need: input.details, drawing: drawing && path.basename(drawing) });
      } else if (name === 'change_game_setting') {
        result = changeSetting(input.setting, input.value);
        if (result.startsWith('Done')) {
          out.changes.push(input);
          note(body.sessionId, body.designer, [`* 🎮 Changed \`${input.setting}\` to \`${input.value}\``]);
        }
      } else if (name === 'plan_room') {
        result = planRoom(input);
        if (result.startsWith('Saved')) {
          out.ideas.push({ topic: 'Rooms', title: `🏠 ${input.name} (${input.size})`, her_words: input.her_words, details: input.purpose });
          note(body.sessionId, body.designer, ['', `## Rooms: ${input.name} (${input.size})`, '', `> ${input.her_words}`, '',
            [input.purpose, input.things?.length ? `Things: ${input.things.join(', ')}.` : '', input.trouble ? `Trouble: ${input.trouble}.` : '',
              input.next_to?.length ? `Next to: ${input.next_to.join(', ')}.` : ''].filter(Boolean).join(' '), '']);
        }
      } else if (name === 'save_level_idea') {
        try {
          addLevelIdea(houseId() === HOME ? forgePaths().levelIdeas : path.join(houseDir()!, 'level-ideas.json'), input as { her_words: string; idea?: string });
          out.ideas.push({ topic: 'Adventures', title: `🗺️ ${String(input.idea ?? '').slice(0, 60)}`, her_words: input.her_words, details: input.idea });
          note(body.sessionId, body.designer, ['', `## Adventures: ${input.idea}`, '', `> ${input.her_words}`, '']);
        } catch { result = 'could not save, carry on'; }
      } else if (name === 'suggest_replies') {
        out.suggestions = (input.replies ?? []).slice(0, 3);
      }
      return result;
    },
    (text) => { out.reply += (out.reply ? ' ' : '') + text; },
  );
  if (outcome === 'refusal') out.reply ||= "Hmm, let's think about a different part of the game! What should we design next?";

  if (out.reply) note(body.sessionId, body.designer, [`Doodle: ${out.reply}`]);
  out.settings = readSettings();
  return out;
}

// ---------- plumbing ----------

function readBody(req: IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) reject(new Error('too big'));
      else chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

function send(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

/** Called after a game setting changes, so live games can be told. */
let onDesignChange: (() => void) | undefined;
export function setOnDesignChange(fn: () => void) { onDesignChange = fn; }

type Logger = { warn: (msg: string) => void };

/**
 * Handle one /api/studio request. `sub` is the path after /api/studio (e.g. "/chat").
 *   GET  /status  -> { ai, settings }
 *   POST /chat    -> one conversational turn with Claude
 *   POST /blueprint -> "Build it!" at the blueprint desk (decision 0020)
 *   POST /inside  -> "Build it!" on the sheet of one room (decision 0022)
 *   POST /inside/doodle -> ask Doodle to change it: the answer is a list of edits, nothing is saved
 *   POST /answer  -> log an answer (no-AI fallback chains)
 */
export async function handleStudio(req: IncomingMessage, res: ServerResponse, sub: string, log: Logger) {
  let body: any;
  try {
    if (req.method === 'GET' && sub.startsWith('/status')) return send(res, 200, { ai: aiEnabled(), provider: provider(), settings: readSettings() });
    if (req.method !== 'POST') return send(res, 404, { error: 'not found' });
    body = await readBody(req);
    if (!body || typeof body !== 'object') return send(res, 400, { error: 'not a request' });
    body.designer = cleanName(body.designer); // it goes into Doodle's instructions and the notes
    if (!pictureIn(body.image)) delete body.image;
    if (sub.startsWith('/chat')) {
      if (!aiEnabled()) return send(res, 404, { error: 'ai off' });
      return send(res, 200, await chatTurn(body));
    }
    if (sub === '/blueprint') {
      const { status, data } = buildBlueprint(body);
      return send(res, status, data);
    }
    if (sub === '/inside') {
      const { status, data } = buildInside(body);
      return send(res, status, data);
    }
    if (sub === '/inside/doodle') {
      if (!aiEnabled()) return send(res, 404, { error: 'ai off' });
      const { status, data } = await insideTurn(body);
      return send(res, status, data);
    }
    if (sub.startsWith('/answer')) {
      if (!countAnswer()) return send(res, 429, { error: 'daily limit' });
      const drawing = body.drawing ? saveDrawing(body.sessionId, body.drawing) : undefined;
      const words = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').slice(0, max);
      note(body.sessionId, body.designer, [
        '', `## ${words(body.topic, 60)}: ${words(body.question, 300)}`, '', `> ${words(body.answer, MAX_WORDS)}`,
        ...(drawing ? ['', `![their drawing](../../../public/drawings/${drawing})`] : []),
      ]);
      return send(res, 200, { ok: true });
    }
    send(res, 404, { error: 'not found' });
  } catch (e) {
    // Doodle did not answer: one line in the inbox for the grown-up, however often it happens
    if (body && (sub.startsWith('/chat') || sub === '/inside/doodle')) {
      const words = sub.startsWith('/chat') ? (Array.isArray(body.turns) ? body.turns.at(-1)?.text : '') : body.text;
      const why = (e as Error).message === 'daily limit' ? 'The day\'s share of Doodle turns was used up (STUDIO_DAILY_LIMIT).' : `The AI service failed${(e as any).status ? ` (error ${(e as any).status})` : ''}. The server log says more.`;
      askGrownUps({ by: body.designer ?? '', title: 'Doodle did not answer', where: sub.startsWith('/chat') ? 'Design Studio' : 'A room sheet', words: String(words ?? ''), need: why, stuck: true }, false);
    }
    if (e instanceof Anthropic.APIError || (e as any).status) {
      log.warn(`[studio] AI API ${(e as any).status}: ${(e as Error).message}`);
      return send(res, 502, { error: 'ai unavailable' });
    }
    log.warn(`[studio] ${(e as Error).message}`);
    send(res, 500, { error: 'failed' });
  }
}

/** GET /api/design: the shared design the game loads at startup. */
export function designResponse() {
  return { settings: readSettings(), plan: readPlan() };
}

export { send };
