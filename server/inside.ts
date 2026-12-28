/**
 * Doodle on the room sheet (decision 0022). One turn: she says or draws something, and Doodle answers with
 * a few words and a list of edits (src/inside/rules.ts). Nothing is saved here: the edits come up on her
 * paper as a sketch, and she keeps them or not.
 */
import type { Room } from '../src/game-config.ts';
import { roomWidth } from '../src/three/floors.ts';
import { realRoomKey } from '../src/rooms-known.ts';
import { DOES, KINDS, PATTERNS, SHAPES, colorOf, doesOf, footprint, nameOf, type Piece } from '../src/inside/pieces.ts';
import { MAX_PARTS, MAX_PIECES, SCALES, applyInside, applyOne, clashes, cleanLook, cleanPiece, fixedOf, freeSpot, freshPieceId, insideOf, parseInside, type InEdit, type Refusal } from '../src/inside/rules.ts';
import { converse, type Message, type Tool } from './ai.ts';

export type InsideAsk = {
  id: string; text?: string; image?: string; edits?: unknown;
  /** Where on the floor she drew it, in metres from the middle. */
  spot?: { x: number; z: number; w: number; d: number };
  turns?: { role: 'user' | 'assistant'; text: string }[];
};
export type InsideAnswer = { reply: string; suggestions: string[]; edits: InEdit[] };

const n = (description: string) => ({ type: 'number', description });
const s = (description: string, more = {}) => ({ type: 'string', description, ...more });
const obj = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const TURN = n('Which way it faces, in eighths of a turn: 0 = towards the near wall, 2 = towards the way out, 4 = towards the far wall, 6 = towards the way in.');
const DOES_WORDS = s('What it does when you use it. "" = what it usually does.', { enum: ['', 'none', ...DOES] });

export const INSIDE_TOOLS: Tool[] = [
  {
    name: 'place_piece', description: 'Put a ready-made piece in the room.',
    schema: obj({
      kind: s('Which piece', { enum: Object.keys(KINDS) }), name: s('Their name for it, or ""'), x: n('metres'), z: n('metres'), turn: TURN,
      scale: n(`One of ${SCALES.join(', ')}`), color: s('"#rrggbb", or "" for its usual colour'), does: DOES_WORDS, says: s('What it says (for "say"), or ""'),
    }),
  },
  {
    name: 'make_piece',
    description: `Build something that is not in the ready-made list, from up to ${MAX_PARTS} simple shapes. Use this for anything special they draw or describe.`,
    schema: obj({
      name: s('Their name for it, e.g. "burping volcano"'), x: n('metres'), z: n('metres'), turn: TURN, color: s('Its main colour, "#rrggbb"'), does: DOES_WORDS, says: s('What it says (for "say"), or ""'),
      parts: {
        type: 'array', description: 'The shapes, in metres, around the middle of the piece. y is up, and y = 0 is the floor. The front faces +z.',
        items: obj({
          s: s('Shape. A cone points up. A ring lies flat like a doughnut on a table.', { enum: SHAPES }), x: n('middle'), y: n('BOTTOM of the shape'), z: n('middle'), w: n('width (x)'), h: n('height (y)'), d: n('depth (z)'),
          c: s('"#rrggbb", or "@" for the main colour, "@l" lighter, "@d" darker'), rx: n('tip in degrees around x, usually 0'), ry: n('turn in degrees, usually 0'), rz: n('tip in degrees around z, usually 0'),
          glow: { type: 'boolean', description: 'shines when it is lit' }, lid: { type: 'boolean', description: 'lifts up when it is opened' },
        }),
      },
    }),
  },
  {
    name: 'change_piece', description: 'Move, turn, resize or recolour a piece that is in the room, or change what it does. Give every field: repeat what should stay the same.',
    schema: obj({ id: s('Its id'), x: n('metres'), z: n('metres'), turn: TURN, scale: n(`One of ${SCALES.join(', ')}`), color: s('"#rrggbb", or "" to keep it'), does: DOES_WORDS, says: s('What it says, or "" to keep it') }),
  },
  { name: 'take_out', description: 'Take a piece out of the room. It waits in the put-away tray, so nothing is lost. Only when they ask.', schema: obj({ id: s('Its id') }) },
  {
    name: 'set_look', description: 'Change the walls, the floor, or make it night outside.',
    schema: obj({ wall: s('Wall colour "#rrggbb" (soft colours look best), or "" to keep it'), floor: s('Floor colour, or "" to keep it'), pattern: s('Wallpaper, or "" to keep it', { enum: ['', ...PATTERNS] }), tiles: s('Floor', { enum: ['', 'planks', 'tiles'] }), time: s('Outside', { enum: ['', 'day', 'night'] }) }),
  },
  { name: 'save_idea', description: 'Write down an idea the room cannot do yet, for the grown-ups.', schema: obj({ idea: s('One short sentence'), her_words: s('What they said, exactly') }) },
  { name: 'suggest_replies', description: 'Offer 2-3 short things they could say next. Call this once at the end.', schema: obj({ replies: { type: 'array', items: { type: 'string' }, description: '2-7 words each' } }) },
];

const near = (v: number) => Math.round(v * 100) / 100;
const line = (p: Piece) => {
  const f = footprint(p);
  return `- id "${p.id}": ${nameOf(p)} (${p.kind}) at x ${near(p.x)}, z ${near(p.z)}, turn ${p.turn}, scale ${p.scale}, colour ${colorOf(p)}, covers ${near(f.x1 - f.x0)} x ${near(f.z1 - f.z0)}, ${near(f.top)} tall, does ${doesOf(p)}`;
};

export function insidePrompt(room: Room, inner: ReturnType<typeof insideOf>): string {
  const w = roomWidth(room), half = near(w / 2 - 0.3), fixed = fixedOf(room), real = !!realRoomKey(room.id, room.name);
  return `You are Doodle, the playful drawing partner of a child who is laying out the inside of one room of their Dream House Car. They have the room on a sheet of paper, seen from above. You change it with tools, and your changes come up on their paper as a sketch that they keep or throw away. Talk to them as "you". If you speak about any player, use their name or "they", never a guess at girl or boy.

THE ROOM: ${room.name}${room.purpose ? `. ${room.purpose}` : ''}
It is a square, ${w} metres each way. x goes from -${half} (the way in, left on the paper) to ${half} (the way out, right). z goes from -${half} (the far wall, top of the paper) to ${half} (the near wall, bottom). x 0, z 0 is the middle. The doorways are in the middle of the left and right walls. Keep them clear, and keep a path between them. Windows are in the far wall. A child is about 1.2 metres tall, a door 2.6.
Things on its list: ${room.things.filter((t) => !/password/i.test(t)).join(', ') || 'nothing yet'}
${fixed ? `Built-in furniture that cannot move (x, z, width, depth): ${fixed.solids.map((f) => `(${f.map(near).join(', ')})`).join(' ')}. Decorate around it. This room's own colours stay as they are.\n` : ''}In the room now (${inner.pieces.length} of ${MAX_PIECES} pieces):
${inner.pieces.map(line).join('\n') || 'nothing'}
Walls and floor: ${real ? 'its own' : JSON.stringify(inner.look)}

HOW TO WORK
- Do what they ask straight away with the tools, then say it in 1-2 short sentences with plain words. No lists, no markdown.
- Change only what they asked about. A friend may have put the other things there, so never take out or move things they did not mention.
- Use place_piece when a ready-made piece fits. Use make_piece for everything special, and make it recognisable from a few bold shapes: a big body, then the two or three details that say what it is. Shapes should touch each other and the lowest one should stand on y 0.
- When they send a drawing, look closely. It may be drawn from the side or from above. Build what THEY drew: its shape, its colours, its funny details. When you are told where they drew it, put it there and make it about that wide.
- A photo may show a whole room: place the main things about where they are in the picture.
- Little things (cake, flower, tablelamp) stand on a table if you give them the same x and z as the table.
- If a tool says something does not fit, try the spot it offers, or a smaller size.
- Then ask at most one small, fun question about the room.
- End by calling suggest_replies.

THE TRUTH ABOUT WHAT THINGS DO
A piece can do one thing: open (the lid lifts and sparkles fly out), sit, bounce, light, spin, or say (it says your words in a bubble). Nothing else works. If they want more (a volcano that floods the room, a cat that follows you), build how it looks, give it the closest of these, call save_idea, and tell them plainly that a grown-up has to build the rest. Never promise it.

SAFETY
Keep everything kind and right for young children: spooky and silly are fine, gory or cruel is not. Talk only about the room and the game. Never ask for personal details. Invent original things, never characters from TV, films or other games.
Real people: the ready-made pieces whose kind starts with "poster-" are photos of real heroes that a grown-up has put in the game. Hang one with place_piece whenever they ask for that person. Never build or draw any other real person: call save_idea, and tell them a grown-up can add a poster. Never make up what a real person says.`;
}

const WHY: Record<Refusal, string> = {
  full: `The room is full (${MAX_PIECES} pieces). Take something out first, if they agree.`,
  blocks: 'Not done: it would block a doorway or the way through the room.',
  space: 'Not done: there is no space there.',
  gone: 'Not done: there is no such piece, or that cannot be changed in this room.',
};

type Idea = { idea: string; her_words: string; /** Doodle tried, and nothing worked */ stuck?: boolean };

/** Runs the tools on a copy of the room, so Doodle hears at once what does not fit. Exported for the tests. */
export function insideTools(room: Room, start: InEdit[], idea: (i: Idea) => void) {
  let inner = applyInside(room, insideOf(room), start).inner;
  const out: InsideAnswer = { reply: '', suggestions: [], edits: [] };
  const doIt = (raw: unknown): string => {
    const e = parseInside([raw])?.[0];
    if (!e) return 'Not done: something in that call was not right. Check the numbers and colours.';
    const next = applyOne(room, inner, e);
    if (typeof next !== 'string') {
      inner = next;
      out.edits.push(e);
      const it = inner.pieces.find((p) => p.id === (e.t === 'put' ? e.piece.id : e.t === 'set' ? e.id : '')), into = it ? clashes(inner.pieces, it) : [];
      return `Done.${e.t === 'put' ? ` Its id is "${e.piece.id}".` : ''}${into.length ? ` But it stands inside "${into[0].id}": move this one to a free spot with change_piece${it && freeSpot(room, inner.pieces, it) ? `, for example x ${freeSpot(room, inner.pieces, it)!.x}, z ${freeSpot(room, inner.pieces, it)!.z}` : ''}.` : ''}`;
    }
    if (e.t !== 'put' || next === 'full') return WHY[next];
    const spot = freeSpot(room, inner.pieces, e.piece);
    return `${WHY[next]} ${spot ? `It would fit at x ${spot.x}, z ${spot.z}, turn ${spot.turn}.` : 'It does not fit anywhere: make it smaller.'}`;
  };
  const scale = (v: unknown) => SCALES.reduce((a, b) => (Math.abs(b - Number(v)) < Math.abs(a - Number(v)) ? b : a), 1);
  const some = (v: Record<string, unknown>) => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '' && x !== undefined && x !== null));
  const run = ({ name, input }: { name: string; input: Record<string, any> }): string => {
    if (name === 'place_piece' || name === 'make_piece') {
      const made = name === 'make_piece';
      const { parts, ...rest } = some(input) as Record<string, any>;
      const piece = cleanPiece({ ...rest, id: freshPieceId(inner, String(input.name || input.kind || 'thing')), kind: made ? 'made' : input.kind, turn: Math.round(Number(input.turn) || 0), scale: made ? 1 : scale(input.scale ?? 1), ...(made ? { parts } : {}) });
      return piece ? doIt({ t: 'put', piece }) : 'Not done: something in that call was not right. Check the numbers, shapes and colours.';
    }
    if (name === 'change_piece') {
      const { id, ...rest } = some(input) as Record<string, any>;
      return doIt({ t: 'set', id, to: { ...rest, ...(rest.turn !== undefined ? { turn: Math.round(Number(rest.turn) || 0) } : {}), ...(rest.scale !== undefined ? { scale: scale(rest.scale) } : {}) } });
    }
    if (name === 'take_out') return doIt({ t: 'away', id: input.id });
    if (name === 'set_look') return doIt({ t: 'look', look: cleanLook({ ...some(input), ...(input.tiles ? { tiles: input.tiles === 'tiles' } : {}), ...(input.time ? { night: input.time === 'night' } : {}) }) });
    if (name === 'save_idea') { idea({ idea: String(input.idea ?? '').slice(0, 300), her_words: String(input.her_words ?? '').slice(0, 600) }); return 'Written down for the grown-ups.'; }
    if (name === 'suggest_replies') { out.suggestions = (Array.isArray(input.replies) ? input.replies : []).map((r: unknown) => String(r).slice(0, 60)).slice(0, 3); return 'ok'; }
    return 'There is no such tool.';
  };
  return { run, out, now: () => inner };
}

export async function doodleInside(room: Room, ask: InsideAsk, start: InEdit[], idea: (i: Idea) => void): Promise<InsideAnswer> {
  let told = false, failed = '';
  const tools = insideTools(room, start, (i) => { told = true; idea(i); });
  const { out, now } = tools;
  const run = (call: { name: string; input: Record<string, any> }) => {
    const answer = tools.run(call);
    if (/ot done:/.test(answer)) failed = answer;
    return answer;
  };
  const messages: Message[] = (Array.isArray(ask.turns) ? ask.turns : []).slice(-12).filter((t) => t && (t.role === 'user' || t.role === 'assistant')).map((t) => ({ role: t.role, content: String(t.text || '(no words)').slice(0, 600) }));
  while (messages.length && messages[0].role !== 'user') messages.shift();
  const at = ask.spot, where = at && [at.x, at.z, at.w, at.d].every(Number.isFinite) ? ` (I drew it on the paper around x ${near(at.x)}, z ${near(at.z)}, about ${near(at.w)} metres wide.)` : '';
  const words = `${String(ask.text ?? '').slice(0, 600) || 'Here is my drawing!'}${where}`;
  const m = /^data:(image\/(?:png|jpeg));base64,(.+)$/.exec(ask.image ?? '');
  messages.push({ role: 'user', content: m ? [{ type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } }, { type: 'text', text: words }] : words });
  const end = await converse(insidePrompt(room, now()), messages, INSIDE_TOOLS, run, (t) => { out.reply += (out.reply ? ' ' : '') + t; }, 8000); // a thing made of many shapes is long
  if (end === 'refusal') return { reply: "Hmm, let's think of something else for this room! What should we add?", suggestions: [], edits: [] };
  if (!out.edits.length && failed && !told) idea({ idea: `Doodle tried to make this and nothing fitted. ${failed.slice(0, 200)}`, her_words: String(ask.text ?? '').slice(0, 600), stuck: true });
  out.reply ||= out.edits.length ? 'Here is a sketch! Do you like it?' : 'Hmm, tell me a bit more?';
  return out;
}
