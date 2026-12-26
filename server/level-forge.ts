/**
 * LEVEL FORGE: a background level generator. A generic ENGINE capability: nothing in this file is
 * about her game. The game's own flavour comes in through `ForgeContent` (content/forge.ts) and
 * the example levels the caller passes in, so this file can move to another engine unchanged
 * (see design/decisions/0015-level-forge-and-doodle-hints.md).
 *
 * One run asks a model for ONE level as JSON, checks it with the same validator the tests use
 * (src/levels/validate.ts, which includes a jump-physics reachability walk), retries up to 3 times
 * with the validator's complaints, and appends accepted levels to levels-generated.json.
 * Guards keep it cheap: an end date, a maximum count, a 40-hour gap between runs, a token cap.
 *
 * Server code: erasable TypeScript only, `.ts` import extensions. Pure parts are tested in
 * server/level-forge.test.ts with a fake model; nothing here talks to a model by itself.
 */
import { HOME, houseId } from './house.ts';
import fs from 'node:fs';
import path from 'node:path';
import type { Level } from '../src/level.ts';
import { GENERATED_LIMITS, jumpReach, validateLevel } from '../src/levels/validate.ts';
import { easyErrors } from '../src/levels/easy.ts';
import { MAX_EXTRA } from '../src/net/keys.ts';

// ---------------------------------------------------------------- config and types

export const FORGE_DEFAULTS = {
  /** No runs after this date (YYYY-MM-DD, inclusive of the day itself). One month from the go-ahead. */
  until: '2027-01-21',
  /** Stop when this many levels exist. ~15 levels is "a decent number". */
  max: 16,
  /** Every second night, whatever the timer does. */
  minHours: 40,
  attempts: 3,
  /** Hard cap on tokens (input + output, all attempts) in one run. */
  tokenCap: 60_000,
  /** Output cap for a single answer. */
  answerTokens: 4_000,
};

/** What the game adds: all of her specifics live here, as data. */
export type ForgeContent = {
  /** A few sentences on the world, the player and the tone. */
  world: string;
  /** Extra do/don't lines for the prompt. */
  rules?: string[];
  /** How the `theme` number (0..1) looks in this game, lowest to highest. */
  themes?: { at: number; name: string }[];
};

export type Generated = { id: string; createdAt: string; name: string; teaser: string; level: Level };
/** `issued` is one more than the highest slot ever handed out, so a deleted level's slot (and its multiplayer keys) is never reused. */
export type ForgeStore = { version: 1; lastRun: string | null; issued: number; levels: Generated[] };
export type Accepted = Generated & { slot: number };
export type PlayStats = { levels?: Record<string, { plays?: number; falls?: number }> };

export const emptyStore = (): ForgeStore => ({ version: 1, lastRun: null, issued: 0, levels: [] });

/** The slot for the next level: past every slot that exists AND every slot ever issued. */
export function nextSlot(store: ForgeStore): number {
  return Math.max(store.issued, ...store.levels.map((g) => slotOf(g.id) + 1), 0);
}

// ---------------------------------------------------------------- where things live

/** DATA_DIR in production; a gitignored `.forge-dev/` folder in the repo otherwise. */
export function forgePaths(env: Record<string, string | undefined> = process.env, root = process.cwd()) {
  const inData = (name: string, dev: string) => (env.DATA_DIR ? path.join(env.DATA_DIR, name) : path.join(root, dev));
  return {
    generated: inData('levels-generated.json', '.forge-dev/levels-generated.json'),
    levelIdeas: inData('level-ideas.json', '.forge-dev/level-ideas.json'),
    stats: inData('level-stats.json', '.forge-dev/level-stats.json'),
    sessions: inData('ideas', 'design/ideas/studio'),
  };
}

// ---------------------------------------------------------------- the store

const slotId = (n: number) => `g${n + 1}`;
/** "g3" -> 2 (the slot a generated level always plays in), or -1. */
export function slotOf(id: string): number {
  const m = /^g(\d{1,3})$/.exec(id);
  return m ? Number(m[1]) - 1 : -1;
}

/** One line of text that is safe to show a child and to put in Doodle's prompt. */
export function cleanText(s: unknown, max: number): string {
  return String(s ?? '').replace(/[\u0000-\u001f\u007f<>{}`\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function parseStore(text: string): ForgeStore {
  try {
    const j = JSON.parse(text);
    if (j && Array.isArray(j.levels)) {
      return { version: 1, lastRun: typeof j.lastRun === 'string' ? j.lastRun : null, issued: Number.isInteger(j.issued) && j.issued > 0 ? j.issued : 0, levels: j.levels.filter((g: any) => g && typeof g.id === 'string' && g.level) };
    }
  } catch { /* an empty or broken file is the same as no file */ }
  return emptyStore();
}

export function readStore(file: string): ForgeStore {
  try { return parseStore(fs.readFileSync(file, 'utf8')); } catch { return emptyStore(); }
}

/** Write via a temp file in the same folder, so a crash never leaves half a file. */
export function writeStore(file: string, store: ForgeStore) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 1) + '\n');
  fs.renameSync(tmp, file);
}

/** What the game may load: every level re-validated, bad ones skipped, ids and slots unique. */
export function acceptedLevels(store: ForgeStore): Accepted[] {
  const out: Accepted[] = [];
  const used = new Set<number>();
  for (const g of store.levels) {
    const slot = slotOf(g.id);
    if (slot < 0 || slot >= MAX_EXTRA || used.has(slot)) continue;
    if (!validateLevel(g.level, { generated: true }).ok) continue;
    used.add(slot);
    out.push({ id: g.id, createdAt: String(g.createdAt ?? ''), name: cleanText(g.name, 40) || g.level.name, teaser: cleanText(g.teaser, 90), level: g.level, slot });
  }
  return out.sort((a, b) => a.slot - b.slot);
}

/** Doodle's hint: the teaser of the next level she has not unlocked yet, if any. */
export function pendingTeaser(levels: Pick<Accepted, 'teaser' | 'slot'>[], finished: ReadonlySet<number>): string | undefined {
  return levels.find((l) => !finished.has(l.slot))?.teaser || undefined;
}

// ---------------------------------------------------------------- guards

export type GuardInput = { now: Date; until: string; max: number; count: number; lastRun: string | null; minHours: number };
export type Guard = { go: true } | { go: false; reason: string };

export function checkGuards(g: GuardInput): Guard {
  const today = g.now.toISOString().slice(0, 10);
  if (today > g.until) return { go: false, reason: `past FORGE_UNTIL (${g.until})` };
  const max = Math.min(g.max, MAX_EXTRA);
  if (g.count >= max) return { go: false, reason: `already ${g.count} levels (FORGE_MAX ${max})` };
  if (g.lastRun) {
    const t = Date.parse(g.lastRun);
    const hours = (g.now.getTime() - t) / 3_600_000;
    if (Number.isFinite(hours) && hours < g.minHours) return { go: false, reason: `last run was ${hours.toFixed(1)}h ago (needs ${g.minHours}h)` };
  }
  return { go: true };
}

// ---------------------------------------------------------------- difficulty

/** More than this many falls per play, on average, means recent levels are too hard. */
export const TOO_MANY_FALLS = 8;

/** Average falls per play over the last few generated levels, or undefined if there are no stats. */
export function recentFalls(stats: PlayStats | undefined, ids: string[]): number | undefined {
  let plays = 0, falls = 0;
  for (const id of ids.slice(-3)) {
    const s = stats?.levels?.[id];
    if (s?.plays) { plays += s.plays; falls += s.falls ?? 0; }
  }
  return plays >= 3 ? falls / plays : undefined;
}

/** A target from 1 (gentle) to 10 that rises slowly with the number of levels so far, eased if play was rough. */
export function difficultyFor(count: number, total: number, falls?: number) {
  const eased = falls !== undefined && falls > TOO_MANY_FALLS;
  const base = 2 + Math.min(1, count / Math.max(1, total - 1)) * 4; // 2 .. 6, never brutal
  const score = Math.round(Math.max(1, eased ? base - 1.5 : base) * 10) / 10;
  const feel = score < 3 ? 'gentle: wide safe ground, few hazards, generous checkpoints'
    : score < 4.5 ? 'friendly with one real challenge'
    : 'a proper challenge for someone who has finished the earlier levels, but always fair';
  return { score, eased, guidance: `difficulty ${score} out of 10 (${feel})${eased ? '. Players fell a lot on the last levels, so go easier than the numbers suggest' : ''}` };
}

// ---------------------------------------------------------------- the prompt

export type PromptInput = {
  content: ForgeContent;
  examples: Level[];
  /** The designers' recent ideas, in their own words, short. */
  ideas: string[];
  /** Level ideas saved with Doodle's save_level_idea, in her words. */
  levelIdeas: string[];
  /** Names/themes/teasers of the levels made so far, oldest first. */
  previous: { name: string; theme: number; teaser: string }[];
  difficulty: ReturnType<typeof difficultyFor>;
};

/** Field documentation. The numbers come from the same jump physics the validator uses. */
export function schemaDocs(): string {
  const r = jumpReach();
  const L = GENERATED_LIMITS;
  return `LEVEL SCHEMA (a level is plain data; JSON; y grows DOWN; one ground cell is 200px wide; the grass top is y=646; the screen is 720 high)
{
  "name": string (max ${L.maxName} chars),
  "theme": number 0..1 (0 calm .. 1 wildest: how deep the foliage is),
  "width": number ${L.minWidth}..${L.maxWidth} (px),
  "groundGaps": number[]  ground cells (0,1,2...; cell n is x=200n..200n+200) that are holes. Cells 0 and 1 must be solid. At most 3 holes in a row. Holes get lava.
  "noLava": number[]  holes that are just a long fall, no lava (optional)
  "flags": number[]  checkpoint x positions, on solid ground, about one per 1000-1500px (at least width/1600, never 2200px apart)
  "sparkles": number 0..${L.maxSparkles} (collectable stars, placed automatically)
  "exit": {"x": number}  the gate at the end, on solid ground near the right end (REQUIRED, no y)
  "clouds": [{"x","y"}]  160px-wide floating platforms (top surface at y), max ${L.maxClouds}
  "walls": [{"x","y","w"?,"h"?}]  solid blocks centred on (x,y), default 40x160. A tall wall from the ground blocks the path: give a vine or springs to get over it
  "bridges": [{"x","y","w"}]  rope bridge of planks from x to x+w at height y (y ~ 600), max ${L.maxBridges}
  "movers": [{"x","y","dx"?,"dy"?,"speed"?,"phase"?,"w"?}]  platforms that glide from (x,y) to (x+dx,y+dy) and back; speed 80-200 px/s; w default 170; max ${L.maxMovers}
  "critters": [{"x","range","kind"?: "beetle"|"slug","y"?,"phase"?}]  patrol x±range on the ground (y omitted); touching one sends you to the last flag; jumping on its head bops it; never over a hole; max ${L.maxCritters}
  "gems": [{"color","x","y"}] and "doors": [{"color","x","h"?}]  a coloured gem opens the door of the same colour (colours: red, blue, green, yellow, purple, orange, pink). The gem must be reachable and BEFORE (smaller x than) its door. Every door needs a gem and every gem a door. max ${L.maxGems} pairs
  "vines": [{"x","top","bottom"}]  climbable; bottom is usually 646; max ${L.maxVines}
  "springs": [{"x"}]  spring pads on the ground that fling you very high; max ${L.maxSprings}
  "waterfalls": [{"x","top","h"}]  scenery only, max ${L.maxWaterfalls}
  "signs": [{"x","y","text"}]  short friendly hints (max ${L.maxSignText} chars, an emoji helps), max ${L.maxSigns}
}
Never use: car, secretEntrance, shortcut, space, lava (use groundGaps), any other field.

HOW FAR THE PLAYER CAN REACH (the validator rejects the level if something needs more):
- from a standing start, up to about ${Math.round(r.rise)}px UP to the next surface (a spring pad raises that to about ${Math.round(r.springRise)}px)
- sideways across a gap at the same height: up to about ${Math.round(r.range(0, false))}px; when the target is ${Math.round(r.rise / 2)}px higher: about ${Math.round(r.range(r.rise / 2, false))}px; when it is lower the player carries further
- so a hole of 1 cell (200px) can be jumped; 2 or 3 cells (400-600px) need a bridge, a mover or a cloud to land on in the middle
- a staircase of clouds/platforms each less than ${Math.round(r.rise)}px higher than the last reaches any height; a vine climbs any height
- every ground stretch, cloud, bridge, mover, vine and gem must be reachable from the start, and the exit gate too`;
}

export function buildPrompt(p: PromptInput): { system: string; user: string } {
  const themes = (p.content.themes ?? []).map((t) => `${t.at}: ${t.name}`).join('; ');
  const system = `You design ONE new side-scrolling platformer level as JSON data for a children's game. ${p.content.world}
Answer with a single JSON object and nothing else (no markdown fences, no commentary):
{"name": "...", "teaser": "...", "level": { ... }}
- "name": a short, fun, original level name.
- "teaser": ONE line (max 80 chars) that hints at the level without spoiling how it plays: mysterious and playful, never naming the obstacles.
Keep it kind and age-appropriate: danger and challenge are welcome, nothing gory or cruel.
Borrow classic mechanics freely, never other games' characters, names or art.
${(p.content.rules ?? []).map((r) => `- ${r}`).join('\n')}

${schemaDocs()}`;

  const prev = p.previous.length
    ? p.previous.map((x, i) => `${i + 1}. "${x.name}" (theme ${x.theme}): ${x.teaser}`).join('\n')
    : 'none yet: this is the first one';
  const user = `Make level number ${p.previous.length + 1}.

Difficulty target: ${p.difficulty.guidance}.
Theme guide: ${themes || 'a number from 0 (calm) to 1 (wildest)'}. Move the theme gently across the levels, not in jumps. Make this one feel different from the ones made so far:
${prev}

The designers' recent ideas, in their own words (take inspiration, do not copy characters from other games):
${p.ideas.length ? p.ideas.map((i) => `- ${i}`).join('\n') : '- (none yet)'}
Level ideas they saved with Doodle:
${p.levelIdeas.length ? p.levelIdeas.map((i) => `- ${i}`).join('\n') : '- (none yet)'}

Example levels (valid data in this schema; write something new, not a copy):
${p.examples.map((e) => JSON.stringify(e)).join('\n')}

Reply with the JSON object now.`;
  return { system, user };
}

// ---------------------------------------------------------------- parsing

export type Parsed = { ok: true; name: string; teaser: string; level: Level } | { ok: false; error: string };

/** The first balanced {...} in the text (models sometimes wrap JSON in fences or words). */
export function extractJson(text: string): string | undefined {
  const start = text.indexOf('{');
  if (start < 0) return;
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return text.slice(start, i + 1);
  }
}

export function parseModelOutput(text: string): Parsed {
  const raw = extractJson(text ?? '');
  if (!raw) return { ok: false, error: 'No JSON object found. Reply with only the JSON object.' };
  let j: any;
  try { j = JSON.parse(raw); } catch (e) { return { ok: false, error: `The JSON did not parse (${(e as Error).message}).` }; }
  if (!j || typeof j !== 'object' || !j.level || typeof j.level !== 'object' || Array.isArray(j.level)) return { ok: false, error: 'The JSON needs "name", "teaser" and "level" (level must be an object).' };
  const level = j.level as Level;
  const name = cleanText(j.name ?? level.name, 40) || cleanText(level.name, 40);
  const teaser = cleanText(j.teaser, 90);
  if (!name) return { ok: false, error: '"name" is missing.' };
  if (!teaser) return { ok: false, error: '"teaser" is missing (one mysterious line).' };
  level.name = name;
  if (Array.isArray(level.signs)) level.signs = level.signs.map((s) => ({ ...s, text: cleanText(s?.text, GENERATED_LIMITS.maxSignText) }));
  return { ok: true, name, teaser, level };
}

// ---------------------------------------------------------------- the loop

export type Ask = (system: string, messages: { role: 'user' | 'assistant'; content: string }[], maxTokens: number) => Promise<{ text: string; tokens: number }>;
export type ForgeResult =
  | { ok: true; name: string; teaser: string; level: Level; attempts: number; tokens: number }
  | { ok: false; attempts: number; tokens: number; errors: string[] };

/** Ask for one level, validate, and on trouble feed the errors back. Stops at the attempt or token cap. */
export async function forgeLevel(ask: Ask, prompt: { system: string; user: string }, opts: { attempts?: number; tokenCap?: number; answerTokens?: number } = {}): Promise<ForgeResult> {
  const attempts = opts.attempts ?? FORGE_DEFAULTS.attempts;
  const cap = opts.tokenCap ?? FORGE_DEFAULTS.tokenCap;
  const answerTokens = opts.answerTokens ?? FORGE_DEFAULTS.answerTokens;
  const messages: { role: 'user' | 'assistant'; content: string }[] = [{ role: 'user', content: prompt.user }];
  let tokens = 0;
  let errors: string[] = [];
  for (let n = 1; n <= attempts; n++) {
    if (tokens >= cap) { errors = [...errors, `token cap ${cap} reached`]; return { ok: false, attempts: n - 1, tokens, errors }; }
    let text = '', spent = 0;
    try {
      ({ text, tokens: spent } = await ask(prompt.system, messages, Math.min(answerTokens, cap - tokens)));
    } catch (e) {
      return { ok: false, attempts: n, tokens, errors: [`model error: ${(e as Error).message}`] };
    }
    tokens += spent || Math.ceil((prompt.system.length + messages.reduce((a, m) => a + m.content.length, 0) + text.length) / 4);
    let parsed: Parsed;
    try { // anything unexpected in one answer counts as a failed attempt, never a crash
      parsed = parseModelOutput(text);
      errors = parsed.ok ? validateLevel(parsed.level, { generated: true }).errors : [parsed.error];
      if (parsed.ok && !errors.length) errors = easyErrors(parsed.level); // only new levels: a stored one never vanishes because the check got stricter
    } catch (e) {
      parsed = { ok: false, error: `Could not read that answer (${(e as Error).message}).` };
      errors = [parsed.error];
    }
    if (parsed.ok && errors.length === 0) return { ok: true, name: parsed.name, teaser: parsed.teaser, level: parsed.level, attempts: n, tokens };
    messages.push({ role: 'assistant', content: text || '(empty)' }, {
      role: 'user',
      content: `That level was rejected:\n${errors.slice(0, 12).map((x) => `- ${x}`).join('\n')}\nFix every problem and reply with the complete JSON object again, nothing else.`,
    });
  }
  return { ok: false, attempts, tokens, errors };
}

// ---------------------------------------------------------------- her ideas (read-only)

/** Her recent own words from the studio session notes (newest sessions first), kept short. */
export function recentIdeas(sessionsDir: string, max = 6, maxChars = 160): string[] {
  let files: string[] = [];
  try { files = fs.readdirSync(sessionsDir).filter((f) => /^\d.*\.md$/.test(f)).sort().reverse().slice(0, 4); } catch { return []; }
  const out: string[] = [];
  for (const f of files) {
    let text = '';
    try { text = fs.readFileSync(path.join(sessionsDir, f), 'utf8'); } catch { continue; }
    const lines = text.split('\n').filter((l) => l.startsWith('> ')).map((l) => cleanText(l.replace(/^> (\*\*(?:She|They) said:\*\*)?\s*/, ''), maxChars)).filter(Boolean);
    for (const l of lines.reverse()) { if (out.length < max && !out.includes(l)) out.push(l); }
    if (out.length >= max) break;
  }
  return out;
}

export type LevelIdea = { at: string; her_words: string; idea?: string };
export function readLevelIdeas(file: string, max = 6): string[] {
  try {
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    return (Array.isArray(j) ? (j as LevelIdea[]) : []).slice(-max).map((i) => cleanText(i.her_words, 200)).filter(Boolean);
  } catch { return []; }
}

// ---------------------------------------------------------------- one whole run

export type RunConfig = {
  now: Date;
  env: Record<string, string | undefined>;
  content: ForgeContent;
  examples: Level[];
  ask: Ask;
  paths: ReturnType<typeof forgePaths>;
};

/** One run, start to finish. Returns the one-line log summary; writes only the generated-levels file. */
export async function runForge(c: RunConfig): Promise<{ line: string; ran: boolean; added?: Generated }> {
  const until = c.env.FORGE_UNTIL || FORGE_DEFAULTS.until;
  const max = Number(c.env.FORGE_MAX) || FORGE_DEFAULTS.max;
  const tokenCap = Number(c.env.FORGE_TOKEN_CAP) || FORGE_DEFAULTS.tokenCap;
  const store = readStore(c.paths.generated);
  const guard = checkGuards({ now: c.now, until, max, count: store.levels.length, lastRun: store.lastRun, minHours: FORGE_DEFAULTS.minHours });
  if (!guard.go) return { ran: false, line: `[forge] skipped: ${guard.reason}` };

  const total = Math.min(max, MAX_EXTRA);
  let stats: PlayStats | undefined;
  try { stats = JSON.parse(fs.readFileSync(c.paths.stats, 'utf8')); } catch { /* no stats yet: that is fine */ }
  const falls = recentFalls(stats, store.levels.map((g) => g.id));
  const difficulty = difficultyFor(store.levels.length, total, falls);
  const prompt = buildPrompt({
    content: c.content,
    examples: c.examples,
    ideas: recentIdeas(c.paths.sessions),
    levelIdeas: readLevelIdeas(c.paths.levelIdeas),
    previous: store.levels.map((g) => ({ name: g.name, theme: g.level.theme ?? 0, teaser: g.teaser })),
    difficulty,
  });

  let result: ForgeResult;
  try { result = await forgeLevel(c.ask, prompt, { tokenCap }); } catch (e) { result = { ok: false, attempts: 0, tokens: 0, errors: [`unexpected: ${(e as Error).message}`] }; }
  store.lastRun = c.now.toISOString(); // a failed night still counts, so a broken night is not retried by the timer
  if (!result.ok) {
    writeStore(c.paths.generated, store);
    return { ran: true, line: `[forge] no level this run: ${result.attempts} attempts, ${result.tokens} tokens, last problems: ${result.errors.slice(0, 3).join('; ')}` };
  }
  const n = nextSlot(store);
  if (n >= MAX_EXTRA) { writeStore(c.paths.generated, store); return { ran: true, line: `[forge] all ${MAX_EXTRA} slots have been used: no more levels` }; }
  store.issued = n + 1;
  const added: Generated = { id: slotId(n), createdAt: c.now.toISOString(), name: result.name, teaser: result.teaser, level: result.level };
  store.levels.push(added);
  writeStore(c.paths.generated, store);
  return { ran: true, added, line: `[forge] added ${added.id} "${added.name}" (${difficulty.score}/10${difficulty.eased ? ', eased' : ''}) in ${result.attempts} attempt(s), ${result.tokens} tokens; ${store.levels.length}/${total} levels` };
}

// ---------------------------------------------------------------- a stand-in model (no tokens)

/** FORGE_FAKE=1: answers with a canned valid level, so the whole pipeline can be tried for free. */
export function fakeAsk(): Ask {
  let n = 0;
  return async () => {
    n++;
    const level: Level = {
      name: `Fake Fern Trail ${n + (Date.now() % 90)}`,
      theme: 0.6,
      width: 4400,
      groundGaps: [6, 7, 15],
      flags: [1000, 2100, 3200, 4000],
      sparkles: 8,
      exit: { x: 4200 },
      bridges: [{ x: 1150, y: 610, w: 500 }],
      springs: [{ x: 2100 }],
      clouds: [{ x: 2100, y: 330 }, { x: 2450, y: 420 }],
      gems: [{ color: 'blue', x: 2100, y: 270 }],
      doors: [{ color: 'blue', x: 3400 }],
      critters: [{ x: 700, range: 120, kind: 'beetle' }, { x: 2800, range: 150, kind: 'slug' }],
      signs: [{ x: 1900, y: 540, text: '🔵 spring up for the blue gem!' }],
    };
    return { text: JSON.stringify({ name: level.name, teaser: 'Something is humming in the ferns...', level }), tokens: 0 };
  };
}

// ---------------------------------------------------------------- serving (read-only)

/** GET /api/levels/extra: what the game may play, validated again on every load. */
export function extraLevelsResponse(file = forgePaths().generated): { levels: Accepted[] } {
  if (houseId() !== HOME) return { levels: [] }; // written from the first house's ideas
  return { levels: acceptedLevels(readStore(file)) };
}

// ---------------------------------------------------------------- level ideas (Doodle writes, the forge reads)

/** Keep her words for the Forge. Newest last; the file never grows past 40 ideas. */
export function addLevelIdea(file: string, idea: { her_words: string; idea?: string }, now = new Date()) {
  let list: LevelIdea[] = [];
  try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); if (Array.isArray(j)) list = j; } catch { /* first idea */ }
  list.push({ at: now.toISOString(), her_words: cleanText(idea.her_words, 300), idea: cleanText(idea.idea, 200) });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(list.slice(-40), null, 1) + '\n');
  fs.renameSync(tmp, file);
}
