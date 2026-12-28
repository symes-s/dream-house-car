/**
 * What can stand inside a room (decision 0022): ready-made pieces, and pieces Doodle builds.
 * Both are the same thing, a short list of simple shapes, so one drawing routine (picture.ts) and one
 * 3D builder (src/three/rooms/pieces3d.ts) can show anything.
 *
 * Pure and shared with the server: erasable TypeScript and `.ts` imports only.
 *
 * A piece stands at (x, z) in metres from the middle of the room: x runs from the way in (-) to the way
 * out (+), z from the far wall (-) to the near wall (+). It faces +z until it is turned.
 */
import { posters } from '../../content/posters.ts';

export type Shape = 'box' | 'ball' | 'cylinder' | 'cone' | 'ring';
export const SHAPES: Shape[] = ['box', 'ball', 'cylinder', 'cone', 'ring'];
/** One shape. (x, z) is its middle, y its BOTTOM; w, h, d its size; rx, ry, rz tip it, in degrees. */
export type Part = {
  s: Shape; x: number; y: number; z: number; w: number; h: number; d: number;
  /** "#rrggbb", or "@" for the piece's own colour ("@l" lighter, "@d" darker). */
  c: string;
  rx?: number; ry?: number; rz?: number;
  /** Shines when the piece is lit. */
  glow?: boolean;
  /** Lifts up when the piece is opened. */
  lid?: boolean;
};

export const DOES = ['open', 'sit', 'bounce', 'light', 'spin', 'say'] as const;
/** What a piece does when you use it. 'slide' belongs to the ready-made slide only. */
export type Does = (typeof DOES)[number] | 'slide' | 'none';

export type Piece = {
  id: string;
  /** A key of KINDS, or 'made' for one Doodle built (then `parts` holds its shapes). */
  kind: string;
  x: number; z: number;
  /** Eighths of a turn, 0-7. */
  turn: number;
  scale: number;
  color?: string;
  does?: Does;
  /** What it says, when it can talk. */
  says?: string;
  name?: string;
  parts?: Part[];
};
export type Look = { wall?: string; floor?: string; pattern?: (typeof PATTERNS)[number]; tiles?: boolean; night?: boolean };
export const PATTERNS = ['stripes', 'dots', 'stars', 'waves', 'diamonds'] as const;

export const GROUPS = ['Cosy', 'Useful', 'Fun', 'Nature', 'Walls and rugs'] as const;
export type Kind = {
  name: string; group: (typeof GROUPS)[number]; color: string; parts: Part[];
  /** Words that mean this piece. */
  words: RegExp;
  does?: Does;
  says?: string;
  /** It can stand on a table (it looks for one under it). */
  small?: boolean;
  /** Things can stand on it. */
  table?: boolean;
  /** Hangs on the nearer long wall. */
  wall?: boolean;
  /** How high you sit. */
  seat?: number;
  /** A photo in the frame, in the 3D house (on the paper it is a little drawing). */
  photo?: { image: string; title: string; credit: string };
};
/** A photo of a real person to hang on a wall. Only grown-ups add them: `content/posters.ts`. */
export type Poster = { name: string; words: RegExp; image: string; credit: string; says: string; shirt: string; hat: string };
/** The picture inside a poster's frame: how big, and how high its bottom is. The photo is 2 wide to 3 high. */
export const POSTER = { w: 0.94, h: 1.56, y: 1.2 } as const;

type More = Partial<Pick<Part, 'rx' | 'ry' | 'rz' | 'glow' | 'lid'>>;
const make = (s: Shape) => (x: number, y: number, z: number, w: number, h: number, d: number, c: string, more: More = {}): Part => ({ s, x, y, z, w, h, d, c, ...more });
const box = make('box'), ball = make('ball'), cyl = make('cylinder'), cone = make('cone'), ring = make('ring');
const WOOD = '#b97a45', DARK = '#8a5630', CREAM = '#fff6e3', WHITE = '#fffdf8', BRASS = '#e0a93f', INK = '#333a4d', LEAF = '#3fae6a', LEAF2 = '#5cc884', GLASS = '#a9dcf5';
const legs = (w: number, d: number, h: number, c = DARK, t = 0.09) => [-1, 1].flatMap((a) => [-1, 1].map((b) => cyl((a * w) / 2, 0, (b * d) / 2, t, h, t, c)));

export const KINDS: Record<string, Kind> = {
  // ---- cosy ----
  bed: { name: 'bed', group: 'Cosy', color: '#6fa8ff', does: 'sit', seat: 0.6, words: /\bbeds?\b|cot|sleep/i, parts: [
    box(0, 0.08, 0, 1.4, 0.3, 2.1, WOOD), box(0, 0.36, 0, 1.3, 0.2, 2, WHITE), box(0, 0.42, 0.32, 1.38, 0.2, 1.4, '@'), box(0, 0.54, -0.7, 0.95, 0.17, 0.42, CREAM), box(0, 0, -1.05, 1.5, 1.15, 0.1, DARK), box(0, 0, 1.05, 1.5, 0.55, 0.1, DARK)] },
  bunk: { name: 'bunk bed', group: 'Cosy', color: '#ff9f6e', does: 'sit', seat: 0.5, words: /bunk/i, parts: [
    ...[-0.7, 0.7].flatMap((x) => [-1.05, 1.05].map((z) => box(x, 0, z, 0.12, 2.1, 0.12, DARK))),
    ...[0.25, 1.4].flatMap((y) => [box(0, y, 0, 1.4, 0.14, 2.1, WOOD), box(0, y + 0.12, 0, 1.26, 0.16, 2, WHITE), box(0, y + 0.16, 0.3, 1.32, 0.16, 1.4, '@'), box(0, y + 0.26, -0.7, 0.9, 0.14, 0.4, CREAM)]),
    ...[0.35, 0.75, 1.15].map((y) => box(0.4, y, 1.12, 0.5, 0.07, 0.07, WOOD)), box(0.16, 0, 1.12, 0.07, 1.6, 0.07, WOOD), box(0.64, 0, 1.12, 0.07, 1.6, 0.07, WOOD)] },
  sofa: { name: 'sofa', group: 'Cosy', color: '#ff7a8a', does: 'sit', seat: 0.55, words: /sofa|couch|settee/i, parts: [
    box(0, 0.1, 0, 2, 0.35, 0.9, '@d'), box(0, 0.3, -0.36, 2, 0.75, 0.26, '@'), box(-0.95, 0.12, 0, 0.26, 0.62, 0.95, '@'), box(0.95, 0.12, 0, 0.26, 0.62, 0.95, '@'), box(-0.42, 0.42, 0.08, 0.8, 0.18, 0.68, '@l'), box(0.42, 0.42, 0.08, 0.8, 0.18, 0.68, '@l'), box(-0.6, 0.58, -0.12, 0.4, 0.36, 0.14, '#ffd23f', { rx: -18, rz: 8 })] },
  chair: { name: 'chair', group: 'Cosy', color: '#43c59e', does: 'sit', seat: 0.5, words: /chair|throne/i, parts: [
    ...legs(0.42, 0.42, 0.45), box(0, 0.42, 0, 0.56, 0.1, 0.56, '@'), box(0, 0.5, -0.24, 0.54, 0.6, 0.08, '@')] },
  stool: { name: 'stool', group: 'Cosy', color: '#ff7ac6', does: 'sit', seat: 0.55, words: /stool/i, parts: [
    cyl(0, 0, 0, 0.44, 0.05, 0.44, BRASS), cyl(0, 0.04, 0, 0.09, 0.45, 0.09, BRASS), cyl(0, 0.46, 0, 0.52, 0.12, 0.52, '@')] },
  beanbag: { name: 'beanbag', group: 'Cosy', color: '#b06bff', does: 'sit', seat: 0.35, words: /bean ?bag|cushion|pillow|pouf/i, parts: [ball(0, 0, 0, 1.1, 0.62, 1.1, '@'), ball(0, 0.26, -0.2, 0.75, 0.6, 0.6, '@')] },
  petbed: { name: 'pet bed', group: 'Cosy', color: '#ffb54d', words: /(cat|dog|pet|kitten|puppy|bunny|hamster)('?s)? ?(bed|basket|cushion)|basket/i, parts: [
    cyl(0, 0, 0, 0.9, 0.12, 0.9, '@d'), ring(0, 0.06, 0, 1.05, 0.24, 1.05, '@'), ball(0, 0.06, 0, 0.72, 0.18, 0.72, CREAM)] },
  tent: { name: 'tent', group: 'Cosy', color: '#ffd23f', does: 'say', says: 'Shhh, this is a secret camp.', words: /tent|tee ?pee|den\b|fort/i, parts: [
    cone(0, 0, 0, 1.9, 1.9, 1.9, '@'), cone(0, 0, 0.32, 0.9, 1.25, 1.35, '@d'), ball(0, 1.82, 0, 0.18, 0.18, 0.18, '#ff5a6e')] },

  // ---- useful ----
  table: { name: 'table', group: 'Useful', color: WOOD, table: true, words: /table|bench/i, parts: [...legs(1.35, 0.7, 0.7), box(0, 0.68, 0, 1.6, 0.1, 0.95, '@')] },
  roundtable: { name: 'round table', group: 'Useful', color: '#fff6e3', table: true, words: /round table|tea table|cafe/i, parts: [cyl(0, 0, 0, 0.6, 0.06, 0.6, BRASS), cyl(0, 0.04, 0, 0.12, 0.66, 0.12, BRASS), cyl(0, 0.68, 0, 1.15, 0.09, 1.15, '@')] },
  desk: { name: 'desk', group: 'Useful', color: '#d99a5c', table: true, words: /desk|computer/i, parts: [box(-0.55, 0, 0, 0.4, 0.7, 0.62, '@d'), ...[-0.25, 0.25].map((z) => cyl(0.65, 0, z, 0.08, 0.7, 0.08, DARK)), box(0, 0.7, 0, 1.55, 0.09, 0.72, '@'), ...[0.14, 0.42].map((y) => box(-0.55, y, 0.32, 0.18, 0.05, 0.05, BRASS))] },
  shelf: { name: 'bookshelf', group: 'Useful', color: WOOD, words: /shel(f|ves)|book|library/i, parts: [
    box(0, 0, -0.17, 1.3, 1.9, 0.05, '@d'), ...[-0.65, 0.65].map((x) => box(x, 0, 0, 0.07, 1.95, 0.4, '@')), ...[0.05, 0.62, 1.22, 1.88].map((y) => box(0, y, 0, 1.3, 0.07, 0.4, '@')),
    ...['#ff5a6e', '#ffd23f', '#43c59e', '#5b98d6', '#b06bff'].map((c, i) => box(-0.48 + i * 0.13, 0.69, 0.02, 0.11, 0.36 + (i % 2) * 0.06, 0.28, c)),
    ...['#5b98d6', '#ff8a3d', '#43c59e', '#ff7ac6'].map((c, i) => box(0.12 + i * 0.13, 1.29, 0.02, 0.11, 0.42 - (i % 2) * 0.07, 0.28, c)), ball(0.36, 0.69, 0, 0.3, 0.3, 0.3, '#5b98d6')] },
  wardrobe: { name: 'wardrobe', group: 'Useful', color: '#8fc1ee', does: 'open', words: /wardrobe|closet|cupboard|clothes|dresser|drawers/i, parts: [
    box(0, 0.05, 0, 1.25, 1.95, 0.6, '@'), box(-0.31, 0.15, 0.31, 0.56, 1.7, 0.05, '@l'), box(0.31, 0.15, 0.31, 0.56, 1.7, 0.05, '@l'), ball(-0.07, 0.95, 0.35, 0.08, 0.08, 0.08, BRASS), ball(0.07, 0.95, 0.35, 0.08, 0.08, 0.08, BRASS), box(0, 1.98, 0, 1.36, 0.1, 0.68, '@d', { lid: true })] },
  toybox: { name: 'toy box', group: 'Useful', color: '#ffd23f', does: 'open', words: /box|chest|crate|treasure/i, parts: [
    box(0, 0, 0, 0.85, 0.5, 0.6, '@'), box(0, 0.5, 0, 0.92, 0.14, 0.66, '@d', { lid: true }), box(0, 0.32, 0.31, 0.14, 0.18, 0.05, '#ff5a6e')] },
  fridge: { name: 'fridge', group: 'Useful', color: '#a9e4ee', does: 'open', words: /fridge|freezer/i, parts: [
    box(0, 0.04, 0, 0.8, 1.8, 0.7, '@'), box(0, 0.08, 0.35, 0.74, 1.05, 0.06, '@l'), box(0, 1.17, 0.35, 0.74, 0.62, 0.06, '@l'), box(-0.28, 0.5, 0.4, 0.05, 0.45, 0.05, INK), box(-0.28, 1.3, 0.4, 0.05, 0.3, 0.05, INK)] },
  cooker: { name: 'cooker', group: 'Useful', color: '#ff8a7a', does: 'light', table: true, words: /cook|oven|stove|kitchen|hob/i, parts: [
    box(0, 0, 0, 0.8, 0.88, 0.65, '@'), box(0, 0.2, 0.32, 0.58, 0.4, 0.05, INK, { glow: true }), ...[-0.18, 0.18].flatMap((x) => [-0.14, 0.14].map((z) => ring(x, 0.87, z, 0.24, 0.05, 0.24, INK))), ...[-0.25, 0, 0.25].map((x) => ball(x, 0.71, 0.33, 0.09, 0.09, 0.09, CREAM))] },
  bath: { name: 'bath', group: 'Useful', color: '#ffffff', does: 'say', says: 'Splish, splash!', words: /bath|tub|shower/i, parts: [
    box(0, 0.08, 0, 0.95, 0.5, 1.8, '@'), box(0, 0.5, 0, 0.78, 0.1, 1.6, '#7fd3f2'), ...[[-0.2, -0.4], [0.15, -0.1], [-0.1, 0.35], [0.2, 0.55]].map(([x, z]) => ball(x, 0.52, z, 0.28, 0.24, 0.28, WHITE)), box(0, 0.55, -0.85, 0.08, 0.3, 0.08, BRASS), box(0, 0.78, -0.74, 0.07, 0.07, 0.28, BRASS)] },
  toilet: { name: 'toilet', group: 'Useful', color: '#ffffff', does: 'say', says: 'FLUSH! Whoosh!', words: /toilet|loo\b|potty/i, parts: [
    cyl(0, 0, 0.06, 0.34, 0.36, 0.4, '@'), cyl(0, 0.34, 0.06, 0.5, 0.1, 0.58, '@'), cyl(0, 0.43, 0.06, 0.46, 0.05, 0.54, '#ffd9e6'), box(0, 0.3, -0.3, 0.52, 0.55, 0.2, '@'), ball(0.16, 0.83, -0.3, 0.1, 0.06, 0.1, BRASS)] },
  lamp: { name: 'lamp', group: 'Useful', color: '#ff7a8a', does: 'light', words: /lamp|light\b/i, parts: [
    cyl(0, 0, 0, 0.4, 0.06, 0.4, BRASS), cyl(0, 0.05, 0, 0.06, 1.4, 0.06, BRASS), ball(0, 1.42, 0, 0.2, 0.2, 0.2, '#fff2c4', { glow: true }), cone(0, 1.36, 0, 0.62, 0.46, 0.62, '@')] },
  tablelamp: { name: 'little lamp', group: 'Useful', color: '#5b98d6', does: 'light', small: true, words: /little lamp|table lamp|night ?light|lantern/i, parts: [
    cyl(0, 0, 0, 0.2, 0.05, 0.2, BRASS), cyl(0, 0.04, 0, 0.05, 0.24, 0.05, BRASS), ball(0, 0.24, 0, 0.13, 0.13, 0.13, '#fff2c4', { glow: true }), cone(0, 0.22, 0, 0.36, 0.26, 0.36, '@')] },
  fireplace: { name: 'fireplace', group: 'Useful', color: '#c96a4a', does: 'light', words: /fire ?place|fire\b|chimney/i, parts: [
    box(-0.55, 0, 0, 0.3, 1.1, 0.45, '@'), box(0.55, 0, 0, 0.3, 1.1, 0.45, '@'), box(0, 0.85, 0, 1.3, 0.3, 0.45, '@'), box(0, 1.12, 0, 1.55, 0.1, 0.56, WOOD), box(0, 0, -0.16, 0.9, 0.9, 0.1, INK), cone(-0.14, 0.08, 0.02, 0.28, 0.42, 0.22, '#ff8a3d', { glow: true }), cone(0.12, 0.08, 0.02, 0.32, 0.56, 0.24, '#ffd23f', { glow: true }), cyl(0, 0.02, 0.06, 0.12, 0.7, 0.12, DARK, { rz: 90, })] },

  // ---- fun ----
  ball: { name: 'ball', group: 'Fun', color: '#ff5a6e', does: 'bounce', words: /\bballs?\b/i, parts: [ball(0, 0, 0, 0.55, 0.55, 0.55, '@'), ring(0, 0.23, 0, 0.58, 0.09, 0.58, WHITE)] },
  trampoline: { name: 'trampoline', group: 'Fun', color: '#5b6bff', does: 'bounce', words: /trampoline|bouncy/i, parts: [
    ...[0, 1, 2, 3, 4, 5].map((i) => cyl(Math.cos((i * Math.PI) / 3) * 0.85, 0, Math.sin((i * Math.PI) / 3) * 0.85, 0.08, 0.16, 0.08, INK)), cyl(0, 0.12, 0, 1.7, 0.05, 1.7, INK), ring(0, 0.09, 0, 2, 0.14, 2, '@')] },
  slide: { name: 'slide', group: 'Fun', color: '#ff5a6e', does: 'slide', words: /slide/i, parts: [
    ...[-0.32, 0.32].map((x) => box(x, 0, -1.15, 0.08, 2.05, 0.08, '#ffd23f')), ...[0.3, 0.65, 1, 1.35].map((y) => box(0, y, -1.15, 0.6, 0.07, 0.09, '#5b98d6')), box(0, 1.5, -0.88, 0.76, 0.08, 0.6, '#5b98d6'),
    box(0, 0.8, 0.36, 0.62, 0.07, 2.35, '@', { rx: 38 }), ...[-0.33, 0.33].map((x) => box(x, 0.86, 0.36, 0.07, 0.22, 2.35, '@d', { rx: 38 }))] },
  ballpit: { name: 'ball pit', group: 'Fun', color: '#43c59e', does: 'say', says: 'Balls, balls, balls everywhere!', words: /ball ?pit/i, parts: [
    box(0, 0, -0.8, 1.8, 0.45, 0.2, '@'), box(0, 0, 0.8, 1.8, 0.45, 0.2, '@'), box(-0.8, 0, 0, 0.2, 0.45, 1.6, '@l'), box(0.8, 0, 0, 0.2, 0.45, 1.6, '@l'),
    ...Array.from({ length: 16 }, (_, i) => ball(-0.52 + (i % 4) * 0.35, 0.12 + ((i * 7) % 3) * 0.05, -0.52 + Math.floor(i / 4) * 0.35, 0.36, 0.36, 0.36, ['#ff5a6e', '#ffd23f', '#5b98d6', '#b06bff', '#ff8a3d'][(i * 3) % 5]))] },
  piano: { name: 'piano', group: 'Fun', color: '#5a3a2a', does: 'say', says: 'Plink, plonk, plinkety plonk!', words: /piano|keyboard|music|organ/i, parts: [
    box(0, 0, -0.12, 1.4, 1.1, 0.4, '@'), box(0, 0.55, 0.2, 1.4, 0.14, 0.36, '@'), box(0, 0.68, 0.22, 1.26, 0.05, 0.26, WHITE), ...[-0.5, -0.36, -0.12, 0.02, 0.16, 0.4, 0.54].map((x) => box(x, 0.71, 0.17, 0.07, 0.05, 0.15, INK)), ...[-0.62, 0.62].map((x) => box(x, 0, 0.3, 0.09, 0.56, 0.09, '@d')), box(0, 1.08, -0.12, 1.5, 0.07, 0.48, '@d')] },
  drum: { name: 'drum', group: 'Fun', color: '#ff5a6e', does: 'say', says: 'Boom! Boom! Boom!', words: /drum/i, parts: [cyl(0, 0.05, 0, 0.7, 0.5, 0.7, '@'), cyl(0, 0.54, 0, 0.72, 0.05, 0.72, CREAM), ring(0, 0.5, 0, 0.78, 0.07, 0.78, BRASS), ring(0, 0.04, 0, 0.78, 0.07, 0.78, BRASS), cyl(0.05, 0.6, 0, 0.05, 0.05, 0.6, WOOD, { ry: 30 })] },
  tv: { name: 'TV', group: 'Fun', color: '#333a4d', does: 'light', words: /\btv\b|telly|television|screen|movie|cinema/i, parts: [box(0, 0, 0, 1.4, 0.4, 0.45, WOOD), box(0, 0.4, 0, 0.5, 0.08, 0.26, INK), box(0, 0.46, 0, 1.35, 0.8, 0.09, '@'), box(0, 0.52, 0.045, 1.22, 0.68, 0.03, '#5b98d6', { glow: true })] },
  fishtank: { name: 'fish tank', group: 'Fun', color: '#7fd3f2', does: 'light', words: /fish|aquarium/i, parts: [box(0, 0, 0, 1.2, 0.5, 0.5, WOOD), box(0, 0.5, 0, 1.15, 0.65, 0.46, '@', { glow: true }), box(0, 1.14, 0, 1.2, 0.08, 0.5, INK), ...[[-0.3, 0.72, '#ff8a3d'], [0.15, 0.9, '#ffd23f'], [0.35, 0.66, '#ff5a6e']].map(([x, y, c]) => ball(x as number, y as number, 0.22, 0.2, 0.13, 0.08, c as string)), ...[[-0.45, 0.4], [0, 0.3]].map(([x, h]) => box(x, 0.52, 0.22, 0.05, h, 0.05, LEAF))] },
  rocket: { name: 'rocket', group: 'Fun', color: '#ffffff', does: 'light', words: /rocket|space ?ship/i, parts: [cyl(0, 0.35, 0, 0.7, 1.2, 0.7, '@'), cone(0, 1.53, 0, 0.7, 0.6, 0.7, '#ff5a6e'), ball(0, 1.05, 0.28, 0.3, 0.3, 0.16, '#5b98d6'), ...[0, 120, 240].map((a) => box(Math.sin((a * Math.PI) / 180) * 0.42, 0.1, Math.cos((a * Math.PI) / 180) * 0.42, 0.08, 0.6, 0.35, '#ff5a6e', { ry: a })), cone(0, 0, 0, 0.42, 0.38, 0.42, '#ffb54d', { rx: 180, glow: true })] },
  balloons: { name: 'balloons', group: 'Fun', color: '#ff7ac6', words: /balloon|party/i, parts: [box(0, 0, 0, 0.2, 0.12, 0.2, BRASS), ...[[-0.25, 1.2, '@', -10], [0.25, 1.3, '#ffd23f', 10], [0, 1.55, '#5b98d6', 0]].flatMap(([x, y, c, r]) => [ball(x as number, y as number, 0, 0.42, 0.5, 0.42, c as string), cyl((x as number) / 2, 0.1, 0, 0.02, (y as number) - 0.08, 0.02, WHITE, { rz: -(r as number) })])] },
  cake: { name: 'cake', group: 'Fun', color: '#ffb3cf', small: true, does: 'say', says: 'Yum! A slice for everybody.', words: /cake|cupcake|\bbuns?\b|pudding|dessert/i, parts: [cyl(0, 0, 0, 0.5, 0.03, 0.5, WHITE), cyl(0, 0.02, 0, 0.42, 0.16, 0.42, '#c98f5a'), cyl(0, 0.16, 0, 0.44, 0.09, 0.44, '@'), ...[0, 1, 2, 3, 4].map((i) => ball(Math.cos(i * 1.257) * 0.15, 0.22, Math.sin(i * 1.257) * 0.15, 0.08, 0.08, 0.08, '#ff3b5c')), cyl(0, 0.24, 0, 0.035, 0.16, 0.035, '#5b98d6'), ball(0, 0.39, 0, 0.05, 0.08, 0.05, '#ffd23f')] },
  robot: { name: 'robot', group: 'Fun', color: '#8fa6c4', does: 'say', says: 'Beep boop! Hello, human.', words: /robot|machine|\bbots?\b/i, parts: [box(0, 0.35, 0, 0.6, 0.65, 0.4, '@'), box(0, 1.06, 0, 0.5, 0.4, 0.4, '@l'), ...[-0.12, 0.12].map((x) => ball(x, 1.2, 0.19, 0.12, 0.12, 0.08, '#ffd23f', { glow: true })), box(0, 1.12, 0.2, 0.22, 0.04, 0.03, INK), cyl(0, 1.45, 0, 0.04, 0.16, 0.04, INK), ball(0, 1.58, 0, 0.12, 0.12, 0.12, '#ff5a6e'), ...[-0.4, 0.4].map((x) => box(x, 0.42, 0.02, 0.15, 0.55, 0.18, '@d')), ...[-0.16, 0.16].map((x) => box(x, 0, 0.03, 0.2, 0.36, 0.3, '@d')), box(0, 0.62, 0.2, 0.3, 0.2, 0.03, '#43c59e')] },
  teddy: { name: 'teddy', group: 'Fun', color: '#c98f5a', does: 'say', says: 'Big hug!', words: /teddy|bear|toy|plush|doll/i, parts: [ball(0, 0, 0, 0.5, 0.52, 0.42, '@'), ball(0, 0.42, 0, 0.42, 0.4, 0.38, '@'), ball(-0.17, 0.72, 0, 0.15, 0.15, 0.1, '@d'), ball(0.17, 0.72, 0, 0.15, 0.15, 0.1, '@d'), ball(0, 0.5, 0.15, 0.2, 0.15, 0.12, CREAM), ball(0, 0.57, 0.24, 0.06, 0.05, 0.05, INK), ...[-0.09, 0.09].map((x) => ball(x, 0.65, 0.16, 0.05, 0.05, 0.04, INK)), ...[-0.24, 0.24].flatMap((x) => [ball(x, 0.2, 0.08, 0.18, 0.3, 0.18, '@'), ball(x * 0.7, 0, 0.24, 0.2, 0.18, 0.28, '@d')])] },

  // ---- nature (and animals) ----
  cat: { name: 'cat', group: 'Nature', color: '#ffa347', does: 'say', says: 'Meow! Purrrr.', words: /\bcats?\b|kitten|kitty|tiger/i, parts: [ball(0, 0.12, -0.05, 0.3, 0.32, 0.55, '@'), ball(0, 0.32, 0.24, 0.3, 0.28, 0.28, '@'), cone(-0.09, 0.55, 0.24, 0.12, 0.14, 0.08, '@d'), cone(0.09, 0.55, 0.24, 0.12, 0.14, 0.08, '@d'), ...[-0.07, 0.07].map((x) => ball(x, 0.45, 0.36, 0.05, 0.06, 0.04, INK)), ball(0, 0.4, 0.38, 0.05, 0.04, 0.04, '#ff7ac6'), ...[-0.09, 0.09].flatMap((x) => [cyl(x, 0, 0.12, 0.08, 0.18, 0.08, '@'), cyl(x, 0, -0.2, 0.08, 0.18, 0.08, '@')]), cyl(0, 0.3, -0.36, 0.06, 0.4, 0.06, '@d', { rx: -25 })] },
  dog: { name: 'dog', group: 'Nature', color: '#c98f5a', does: 'say', says: 'Woof woof! Let\'s play!', words: /\bdogs?\b|puppy|puppies|wolf/i, parts: [ball(0, 0.2, -0.05, 0.36, 0.36, 0.7, '@'), ball(0, 0.45, 0.32, 0.34, 0.32, 0.34, '@'), ball(0, 0.47, 0.5, 0.17, 0.15, 0.2, CREAM), ball(0, 0.56, 0.59, 0.07, 0.06, 0.05, INK), ...[-0.08, 0.08].map((x) => ball(x, 0.64, 0.46, 0.05, 0.06, 0.04, INK)), ...[-0.18, 0.18].map((x) => ball(x, 0.45, 0.3, 0.09, 0.28, 0.17, '@d')), ...[-0.11, 0.11].flatMap((x) => [cyl(x, 0, 0.16, 0.1, 0.28, 0.1, '@'), cyl(x, 0, -0.26, 0.1, 0.28, 0.1, '@')]), cyl(0, 0.42, -0.42, 0.07, 0.3, 0.07, '@d', { rx: -35 })] },
  plant: { name: 'plant', group: 'Nature', color: '#ff8a5c', words: /plant|leaf|leaves|fern|jungle/i, parts: [cyl(0, 0, 0, 0.5, 0.42, 0.5, '@'), cyl(0, 0.4, 0, 0.44, 0.04, 0.44, '#5a3a24'), ...[0, 1, 2, 3, 4, 5, 6].map((i) => ball(Math.sin(i * 0.9) * 0.24, 0.42, Math.cos(i * 0.9) * 0.24, 0.24, 0.85, 0.1, i % 2 ? LEAF : LEAF2, { rx: Math.cos(i * 0.9) * 26, rz: -Math.sin(i * 0.9) * 26, }))] },
  tree: { name: 'tree', group: 'Nature', color: '#5cc884', words: /tree|forest|wood\b/i, parts: [cyl(0, 0, 0, 0.32, 1.2, 0.32, DARK), ball(0, 0.95, 0, 1.5, 1.2, 1.5, '@'), ball(0.35, 1.5, 0.15, 1, 0.9, 1, '@l'), ball(-0.35, 1.55, -0.1, 1, 0.9, 1, '@'), ...[[0.4, 1.35, 0.6], [-0.35, 1.25, 0.65], [0.1, 1.75, 0.55]].map(([x, y, z]) => ball(x, y, z, 0.17, 0.17, 0.17, '#ff5a6e'))] },
  flower: { name: 'flower', group: 'Nature', color: '#ff7ac6', small: true, words: /flower|rose|daisy|tulip|garden/i, parts: [cyl(0, 0, 0, 0.2, 0.2, 0.2, '#5b98d6'), cyl(0, 0.18, 0, 0.03, 0.34, 0.03, LEAF), ...[0, 1, 2, 3, 4].map((i) => ball(Math.cos(i * 1.257) * 0.1, 0.44 + Math.sin(i * 1.257) * 0.1, 0, 0.13, 0.13, 0.06, '@')), ball(0, 0.445, 0.03, 0.1, 0.1, 0.07, '#ffd23f')] },
  cactus: { name: 'cactus', group: 'Nature', color: '#5cc884', does: 'say', says: 'Ouch! Prickly.', words: /cactus|desert/i, parts: [cyl(0, 0, 0, 0.48, 0.35, 0.48, '#ff8a5c'), ball(0, 0.25, 0, 0.36, 1.1, 0.36, '@'), ball(0.27, 0.62, 0, 0.18, 0.45, 0.18, '@'), ball(-0.27, 0.75, 0, 0.18, 0.42, 0.18, '@'), ball(0, 1.28, 0, 0.17, 0.12, 0.17, '#ff7ac6')] },
  pond: { name: 'pond', group: 'Nature', color: '#4db4e6', words: /pond|puddle|pool|water|river|lake|sea\b/i, parts: [cyl(0, 0, 0, 1.9, 0.04, 1.5, '#d9c7a0'), cyl(0, 0.03, 0, 1.65, 0.04, 1.25, '@'), cyl(-0.35, 0.06, 0.1, 0.34, 0.03, 0.34, LEAF), cyl(0.3, 0.06, -0.2, 0.28, 0.03, 0.28, LEAF2), ball(-0.35, 0.07, 0.1, 0.12, 0.09, 0.12, '#ff7ac6')] },
  rock: { name: 'rock', group: 'Nature', color: '#9aa3b2', does: 'sit', seat: 0.45, words: /rock|stone|boulder|planet|moon/i, parts: [ball(0, -0.08, 0, 1, 0.7, 0.85, '@'), ball(0.36, -0.05, 0.22, 0.5, 0.36, 0.45, '@d'), ball(-0.1, 0.5, 0.05, 0.4, 0.12, 0.3, LEAF2)] },
  volcano: { name: 'volcano', group: 'Nature', color: '#8a5a48', does: 'light', words: /volcano|lava/i, parts: [cone(0, 0, 0, 2, 1.7, 2, '@'), cyl(0, 1.02, 0, 0.84, 0.16, 0.84, '@d'), cyl(0, 1.14, 0, 0.64, 0.08, 0.64, '#ff6a2b', { glow: true }), cone(0, 1.16, 0, 0.4, 0.5, 0.4, '#ffb54d', { glow: true }), ...[0.4, 2.3, 4.4].map((a) => box(Math.sin(a) * 0.62, 0.35, Math.cos(a) * 0.62, 0.17, 0.85, 0.1, '#ff6a2b', { ry: (a * 180) / Math.PI, glow: true }))] },

  // ---- walls and rugs ----
  rug: { name: 'rug', group: 'Walls and rugs', color: '#ff9ac6', words: /rug|carpet|\bmat\b|path|road|floor/i, parts: [box(0, 0, 0, 2.4, 0.03, 1.6, '@l'), box(0, 0.01, 0, 2.1, 0.04, 1.3, '@')] },
  roundrug: { name: 'round rug', group: 'Walls and rugs', color: '#8fc1ee', words: /round rug|circle rug/i, parts: [cyl(0, 0, 0, 2.2, 0.03, 2.2, '@l'), cyl(0, 0.01, 0, 1.85, 0.04, 1.85, '@'), cyl(0, 0.02, 0, 1.1, 0.045, 1.1, '@l')] },
  picture: { name: 'picture', group: 'Walls and rugs', color: '#5b98d6', wall: true, words: /picture|painting|poster|photo|drawing/i, parts: [box(0, 1.65, 0, 1.1, 0.85, 0.08, WOOD), box(0, 1.73, 0.03, 0.94, 0.69, 0.05, '#cdeaff'), ball(0.25, 2.12, 0.05, 0.18, 0.18, 0.04, '#ffd23f'), box(0, 1.73, 0.035, 0.94, 0.2, 0.05, LEAF2), cone(-0.18, 1.9, 0.05, 0.4, 0.3, 0.03, '@')] },
  clock: { name: 'clock', group: 'Walls and rugs', color: '#ff5a6e', wall: true, does: 'say', says: 'Tick tock! It is time to play.', words: /clock|time/i, parts: [cyl(0, 2, 0, 0.7, 0.08, 0.7, '@', { rx: 90 }), cyl(0, 2, 0.03, 0.56, 0.08, 0.56, WHITE, { rx: 90 }), box(0, 2.03, 0.08, 0.05, 0.2, 0.03, INK), box(0.08, 2.02, 0.08, 0.17, 0.045, 0.03, INK)] },
  mirror: { name: 'mirror', group: 'Walls and rugs', color: '#ffd23f', wall: true, does: 'say', says: 'Looking good!', words: /mirror/i, parts: [cyl(0, 1.7, 0, 0.85, 0.08, 1.25, '@', { rx: 90 }), cyl(0, 1.7, 0.03, 0.7, 0.07, 1.08, GLASS, { rx: 90 })] },
  fairylights: { name: 'fairy lights', group: 'Walls and rugs', color: '#ffd23f', wall: true, does: 'light', words: /fairy lights|stars?\b|sparkl|string light|glow/i, parts: [0, 1, 2, 3, 4, 5, 6].flatMap((i) => { const x = -1.2 + i * 0.4, y = 3.05 - Math.sin((i / 6) * Math.PI) * 0.28; return [ball(x, y, 0.03, 0.15, 0.18, 0.13, ['@', '#ff7ac6', '#7fd3f2'][i % 3], { glow: true }), box(x + 0.2, y + 0.16, 0, 0.42, 0.02, 0.02, INK)]; }) },
};

const posterKinds = Object.entries(posters).map(([id, p]): [string, Kind] => [`poster-${id}`, {
  name: `${p.name} poster`, group: 'Walls and rugs', color: '#fff6e3', wall: true, words: p.words, does: 'say', says: p.says,
  photo: { image: p.image, title: p.name, credit: p.credit },
  parts: [
    box(0, POSTER.y - 0.06, 0, POSTER.w + 0.12, POSTER.h + 0.12, 0.08, WOOD), box(0, POSTER.y, 0.03, POSTER.w, POSTER.h, 0.05, '@'),
    // the drawing for the paper: each shape clearly in front of the last (the 3D house shows the photo instead)
    box(0, POSTER.y + 0.2, 0.08, 0.66, 0.38, 0.02, p.shirt), ball(0, POSTER.y + 0.5, 0.12, 0.5, 0.62, 0.03, '#e0ac86'),
    box(0, POSTER.y + 0.94, 0.16, 0.54, 0.24, 0.02, p.hat),
    ...[-0.1, 0.1].map((x) => ball(x, POSTER.y + 0.8, 0.16, 0.07, 0.07, 0.02, INK)), box(0, POSTER.y + 0.65, 0.16, 0.2, 0.04, 0.02, '#a4554f'),
  ],
}]);
Object.assign(KINDS, Object.fromEntries(posterKinds));

/** What a thing looks like when no ready-made piece fits its words: a parcel with its name on. */
export const PARCEL: Kind = { name: 'parcel', group: 'Fun', color: '#c9a06c', does: 'open', words: /(?!)/, parts: [box(0, 0, 0, 0.8, 0.62, 0.8, '@'), box(0, 0.62, 0, 0.84, 0.14, 0.84, '@l', { lid: true }), box(0, 0, 0, 0.14, 0.64, 0.83, '#ff5a6e'), box(0, 0, 0, 0.83, 0.64, 0.14, '#ff5a6e')] };

export const isKind = (k: string) => Object.hasOwn(KINDS, k) || k === 'parcel';
export const kindOf = (p: Pick<Piece, 'kind'>): Kind | undefined => (p.kind === 'parcel' ? PARCEL : Object.hasOwn(KINDS, p.kind) ? KINDS[p.kind] : undefined);
export const partsOf = (p: Piece): Part[] => (p.kind === 'made' ? p.parts ?? [] : kindOf(p)?.parts ?? []);
export const colorOf = (p: Piece) => p.color ?? kindOf(p)?.color ?? '#ff9ac6';
export const doesOf = (p: Piece): Does => p.does ?? kindOf(p)?.does ?? 'none';
/** Its name without "a" or "the": "cat bed". */
export const nameOf = (p: Piece) => (p.name || kindOf(p)?.name || 'thing').replace(/^(an?|the|some)\s+/i, '');
/** "a cat bed", "an oven", "balloons". */
export const aName = (p: Piece) => { const n = nameOf(p); return /[^s]s$/i.test(n) ? n : `${/^[aeiou]/i.test(n) ? 'an' : 'a'} ${n}`; };

/** The most special words win: "cat bed" is a pet bed, not a cat and not a bed. */
const ORDER = ['petbed', 'ballpit', 'roundtable', 'tablelamp', 'roundrug', 'fishtank', 'fairylights', 'bunk', 'volcano', 'fireplace', 'trampoline', 'beanbag', 'slide', 'pond', 'rug'];
export function guessKind(words: string): string | undefined {
  const w = words.slice(0, 80);
  const hero = posterKinds.find(([, k]) => k.words.test(w));
  return hero?.[0] ?? ORDER.find((k) => KINDS[k].words.test(w)) ?? Object.keys(KINDS).find((k) => KINDS[k].words.test(w));
}

/** Mix a hex colour towards white (k > 0) or black (k < 0). */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16), to = k > 0 ? 255 : 0, a = Math.abs(k);
  return '#' + [16, 8, 0].map((s) => Math.round(((n >> s) & 255) * (1 - a) + to * a).toString(16).padStart(2, '0')).join('');
}
export const partColor = (c: string, own: string) => (c === '@' ? own : c === '@l' ? shade(own, 0.45) : c === '@d' ? shade(own, -0.25) : c);

// ---------- where its shapes are ----------

export type P3 = [number, number, number];
const rad = Math.PI / 180;
/** Turn a point the way three.js does (Euler XYZ). */
export function tip([x, y, z]: P3, p: Pick<Part, 'rx' | 'ry' | 'rz'>): P3 {
  const a = (p.rz ?? 0) * rad, b = (p.ry ?? 0) * rad, c = (p.rx ?? 0) * rad;
  [x, y] = [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  [x, z] = [x * Math.cos(b) + z * Math.sin(b), -x * Math.sin(b) + z * Math.cos(b)];
  [y, z] = [y * Math.cos(c) - z * Math.sin(c), y * Math.sin(c) + z * Math.cos(c)];
  return [x, y, z];
}
const ROUND = Array.from({ length: 20 }, (_, i) => [Math.cos((i * Math.PI) / 10) / 2, Math.sin((i * Math.PI) / 10) / 2]);
const UNIT: Record<Shape, P3[]> = {
  box: [-0.5, 0.5].flatMap((x) => [-0.5, 0.5].flatMap((y) => [-0.5, 0.5].map((z): P3 => [x, y, z]))),
  cylinder: ROUND.flatMap(([a, b]): P3[] => [[a, -0.5, b], [a, 0.5, b]]),
  ring: ROUND.flatMap(([a, b]): P3[] => [[a, -0.5, b], [a, 0.5, b]]),
  cone: [...ROUND.map(([a, b]): P3 => [a, -0.5, b]), [0, 0.5, 0]],
  ball: [-0.5, -0.43, -0.25, 0, 0.25, 0.43, 0.5].flatMap((y) => ROUND.map(([a, b]): P3 => { const r = Math.sqrt(1 - 4 * y * y); return [a * r, y, b * r]; })),
};
/** The outline points of a part, in the piece's own space. */
export const pointsOf = (p: Part): P3[] => UNIT[p.s].map(([x, y, z]) => { const q = tip([x * p.w, y * p.h, z * p.d], p); return [q[0] + p.x, q[1] + p.y + p.h / 2, q[2] + p.z]; });

export type Box = { x0: number; x1: number; z0: number; z1: number; top: number };
const boxes = new WeakMap<Part[], Map<string, Box>>();
/** How much floor a piece covers, turned and scaled, around its own spot. */
export function footprint(p: Piece): Box {
  const parts = partsOf(p), key = `${p.turn}|${p.scale}`;
  let mine = boxes.get(parts);
  if (!mine) boxes.set(parts, (mine = new Map()));
  let b = mine.get(key);
  if (!b) {
    b = { x0: 0, x1: 0, z0: 0, z1: 0, top: 0 };
    for (const part of parts) for (const [x, y, z] of pointsOf(part)) {
      const [a, , c] = tip([x * p.scale, y * p.scale, z * p.scale], { ry: p.turn * 45 });
      b = { x0: Math.min(b.x0, a), x1: Math.max(b.x1, a), z0: Math.min(b.z0, c), z1: Math.max(b.z1, c), top: Math.max(b.top, y * p.scale) };
    }
    mine.set(key, b);
  }
  return b;
}
