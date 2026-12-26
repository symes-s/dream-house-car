/**
 * A player's look. ONE setting drives both the 2D stick figure (src/art/avatar2d.ts)
 * and the 3D model (src/avatar/avatar3d.ts), and it's edited on the avatar page (/avatar).
 *
 * Shared with the server (it checks avatars friends send), so: plain data, no DOM,
 * erasable TypeScript only.
 *
 * To add a new choice: add it to a list below, then draw it in BOTH avatar2d.ts and avatar3d.ts.
 */

import { lookId, parseLook, type Kind } from './catalog.ts';

export const SKIN = ['#ffe0c2', '#f6c9a0', '#e0a878', '#b97a4f', '#8a5a3b', '#5c3a24'] as const;
export const COLORS = [
  '#2b2733', '#7a4b2a', '#d9a441', '#f2e3b3', '#e8574a', '#ff6fae',
  '#b07bff', '#5fb8ff', '#2ec4b6', '#7bd66b', '#ffb020', '#ffffff',
] as const;

export const HAIR = ['short', 'long', 'pigtails', 'bun', 'curly', 'spiky', 'none'] as const;
export const EYES = ['dots', 'big', 'happy', 'sleepy', 'wink'] as const;
export const MOUTH = ['smile', 'grin', 'open', 'tongue'] as const;
export const TOP = ['tshirt', 'stripes', 'hoodie', 'dress'] as const;
export const BOTTOM = ['pants', 'shorts', 'skirt', 'jeans', 'stripy', 'leggings', 'overalls'] as const;
export const HAT = ['none', 'cap', 'crown', 'bow', 'flower'] as const;

export type Avatar = {
  name: string;
  skin: string;
  hair: (typeof HAIR)[number];
  hairColor: string;
  eyes: (typeof EYES)[number];
  mouth: (typeof MOUTH)[number];
  top: (typeof TOP)[number];
  topColor: string;
  bottom: (typeof BOTTOM)[number];
  bottomColor: string;
  shoeColor: string;
  hat: (typeof HAT)[number];
  hatColor: string;
  /** Doodle Make looks (see catalog.ts). '' = use the simple choice above instead. */
  topLook: string;
  bottomLook: string;
  hairLook: string;
};

export const DEFAULT_AVATAR: Avatar = {
  name: '',
  skin: SKIN[0],
  hair: 'short',
  hairColor: '#7a4b2a',
  eyes: 'dots',
  mouth: 'smile',
  top: 'tshirt',
  topColor: '#ff6fae',
  bottom: 'pants',
  bottomColor: '#5fb8ff',
  shoeColor: '#2b2733',
  hat: 'none',
  hatColor: '#ffb020',
  topLook: '',
  bottomLook: '',
  hairLook: '',
};

const pick = <T extends string>(list: readonly T[], v: unknown, d: T): T => (list.includes(v as T) ? (v as T) : d);
const color = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : d);

/** First name or nickname only: letters, numbers, spaces; up to 16 chars. */
export function cleanName(raw: unknown): string {
  return String(raw ?? '').replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
}

/** Turn anything (old saves, a friend's message) into a valid avatar. Unknown values fall back to defaults. */
export function cleanAvatar(raw: unknown): Avatar {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_AVATAR;
  return {
    name: cleanName(a.name),
    skin: color(a.skin, d.skin),
    hair: pick(HAIR, a.hair, d.hair),
    hairColor: color(a.hairColor, d.hairColor),
    eyes: pick(EYES, a.eyes, d.eyes),
    mouth: pick(MOUTH, a.mouth, d.mouth),
    top: pick(TOP, a.top, d.top),
    topColor: color(a.topColor, d.topColor),
    bottom: pick(BOTTOM, a.bottom, d.bottom),
    bottomColor: color(a.bottomColor, d.bottomColor),
    shoeColor: color(a.shoeColor, d.shoeColor),
    hat: pick(HAT, a.hat, d.hat),
    hatColor: color(a.hatColor, d.hatColor),
    topLook: cleanLook('top', a.topLook),
    bottomLook: cleanLook('bottom', a.bottomLook),
    hairLook: cleanLook('hair', a.hairLook),
  };
}

const cleanLook = (kind: Kind, v: unknown) => {
  const l = parseLook(kind, v);
  return l ? lookId(l) : '';
};

/**
 * Picking a simple choice (on /avatar) must win over a Doodle Make look,
 * so it clears the matching look. Spread the result over the avatar.
 */
export function clearLooksFor(change: Partial<Avatar>): Partial<Avatar> {
  const out = { ...change };
  if ('top' in change || 'topColor' in change) out.topLook = '';
  if ('bottom' in change || 'bottomColor' in change) out.bottomLook = '';
  if ('hair' in change || 'hairColor' in change) out.hairLook = '';
  return out;
}

/** Parse the JSON form sent over the network (never trusts it). */
export function parseAvatar(json: unknown): Avatar {
  if (typeof json !== 'string' || json.length > 1000) return cleanAvatar({});
  try { return cleanAvatar(JSON.parse(json)); } catch { return cleanAvatar({}); }
}
