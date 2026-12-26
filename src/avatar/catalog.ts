/**
 * The Doodle Make catalog: hundreds of tops, bottoms and hair, GENERATED from
 * shape x color x pattern (never stored). A "look" is saved on the Avatar as a short id
 * string like "hoodie:ff6fae:stars" (see avatar.ts: topLook, bottomLook, hairLook).
 *
 * Shared with the server (it checks avatars friends send), so: plain data, no DOM,
 * erasable TypeScript only. Note avatar.ts and this file import each other: keep anything
 * that needs COLORS inside functions, never at the top level.
 */
import { COLORS, type Avatar } from './avatar.ts';

export type Kind = 'top' | 'bottom' | 'hair';
export type Look = { kind: Kind; shape: string; color: string; pattern: string };

export const SHAPES: Record<Kind, readonly string[]> = {
  top: ['tshirt', 'hoodie', 'dress', 'tank', 'longsleeve', 'vest'],
  bottom: ['pants', 'shorts', 'skirt', 'jeans', 'leggings', 'overalls'],
  hair: ['short', 'long', 'pigtails', 'bun', 'curly', 'spiky'],
};

const CLOTH_PATTERNS = ['plain', 'stripes', 'dots', 'stars', 'checks', 'hearts'] as const;
export const PATTERNS: Record<Kind, readonly string[]> = {
  top: CLOTH_PATTERNS,
  bottom: CLOTH_PATTERNS,
  hair: ['plain', 'streaked', 'rainbow', 'sparkly'],
};

const COLOR_NAMES = ['Black', 'Brown', 'Gold', 'Cream', 'Red', 'Pink', 'Purple', 'Blue', 'Teal', 'Green', 'Orange', 'White'];
const PATTERN_WORDS: Record<string, string> = {
  plain: '', stripes: 'Stripy', dots: 'Spotty', stars: 'Starry', checks: 'Checky', hearts: 'Hearty',
  streaked: 'Streaky', rainbow: 'Rainbow', sparkly: 'Sparkly',
};
const SHAPE_NAMES: Record<string, string> = {
  tshirt: 'T-shirt', hoodie: 'Hoodie', dress: 'Dress', tank: 'Tank Top', longsleeve: 'Long Sleeve', vest: 'Vest',
  pants: 'Pants', shorts: 'Shorts', skirt: 'Skirt', jeans: 'Jeans', leggings: 'Leggings', overalls: 'Overalls',
  short: 'Short Hair', long: 'Long Hair', pigtails: 'Pigtails', bun: 'Bun', curly: 'Curly Hair', spiky: 'Spiky Hair',
};

export const lookId = (l: Look): string => `${l.shape}:${l.color.replace('#', '')}:${l.pattern}`;

/** A look from its id, or undefined unless the shape, color and pattern are all real choices. */
export function parseLook(kind: Kind, id: unknown): Look | undefined {
  if (typeof id !== 'string' || id.length > 40) return undefined;
  const [shape, hex, pattern, extra] = id.split(':');
  if (extra !== undefined || !SHAPES[kind].includes(shape) || !PATTERNS[kind].includes(pattern)) return undefined;
  const color = `#${hex}`;
  if (!(COLORS as readonly string[]).includes(color)) return undefined;
  return { kind, shape, color, pattern };
}

export function catalog(kind: Kind): Look[] {
  const out: Look[] = [];
  for (const shape of SHAPES[kind]) for (const color of COLORS) for (const pattern of PATTERNS[kind]) out.push({ kind, shape, color, pattern });
  return out;
}

export function lookName(l: Look): string {
  const i = (COLORS as readonly string[]).indexOf(l.color);
  return [COLOR_NAMES[i], PATTERN_WORDS[l.pattern], SHAPE_NAMES[l.shape]].filter(Boolean).join(' ');
}

/** `letter` keeps only names starting with it; `query` is a case-insensitive piece of the name. */
export function searchLooks(kind: Kind, query: string, letter?: string): Look[] {
  const q = query.trim().toLowerCase();
  const first = letter?.toLowerCase();
  return catalog(kind).filter((l) => {
    const n = lookName(l).toLowerCase();
    return n.includes(q) && (!first || n.startsWith(first));
  });
}

/** What the avatar is wearing as a top: its catalog look if it has one, else the old simple choice. */
export function resolveTop(a: Avatar): Look {
  return parseLook('top', a.topLook) ?? {
    kind: 'top',
    shape: a.top === 'stripes' ? 'tshirt' : a.top,
    color: a.topColor,
    pattern: a.top === 'stripes' ? 'stripes' : 'plain',
  };
}

export function resolveBottom(a: Avatar): Look {
  const legacy: Record<string, [string, string]> = { stripy: ['pants', 'stripes'], leggings: ['leggings', 'dots'] };
  const [shape, pattern] = legacy[a.bottom] ?? [a.bottom, 'plain'];
  return parseLook('bottom', a.bottomLook) ?? { kind: 'bottom', shape, color: a.bottomColor, pattern };
}

/** undefined = no hair. */
export function resolveHair(a: Avatar): Look | undefined {
  const l = parseLook('hair', a.hairLook);
  if (l) return l;
  if (a.hair === 'none') return undefined;
  return { kind: 'hair', shape: a.hair, color: a.hairColor, pattern: 'plain' };
}

/** The color to draw a pattern in over `hex` cloth: dark on light colors, white on dark ones. */
export function patternInk(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.72 ? '#333333' : '#ffffff';
}
