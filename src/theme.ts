/**
 * The jungle theme: one number per level, 0 (her meadow) to 1 (deep alien jungle),
 * decides how much foliage is drawn and which art set is used. Pure, so it is tested.
 */
export type Look = 'meadow' | 'edge' | 'deep' | 'ruins' | 'alien' | 'desert' | 'cave' | 'crystal';
/** Underground looks. No theme number picks them: a level asks for one with `look`. */
export const isCave = (l: Look) => l === 'cave' || l === 'crystal';

export function lookFor(theme: number | undefined): Look {
  const t = theme ?? 0;
  if (t < 0.15) return 'meadow';
  if (t < 0.45) return 'edge';
  if (t < 0.7) return 'deep';
  if (t < 0.9) return 'ruins';
  return 'alien';
}

export type DecorKind = 'tree' | 'fern' | 'giant-leaf' | 'hanging-vine' | 'pillar' | 'mushroom' | 'glowplant' | 'cactus' | 'bones' | 'scrap-tower';
export type Decor = { kind: DecorKind; x: number; scale: number; layer: 0 | 1; flip: boolean };

/** Small seeded random numbers, so a level always grows the same plants. */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

const KINDS: Record<Look, DecorKind[]> = {
  meadow: [],
  edge: ['tree', 'fern', 'tree', 'fern'],
  deep: ['tree', 'giant-leaf', 'fern', 'tree', 'hanging-vine', 'giant-leaf'],
  ruins: ['pillar', 'tree', 'hanging-vine', 'fern', 'pillar'],
  cave: [], // underground plants stand on rock, not on the grass row: see buildLevel
  crystal: [],
  desert: ['cactus', 'bones', 'cactus', 'scrap-tower', 'cactus'], // no theme number picks it: a level asks for it with `look`
  alien: ['mushroom', 'glowplant', 'tree', 'giant-leaf', 'glowplant', 'mushroom', 'hanging-vine'],
};

/**
 * Where the plants go. Denser as `theme` rises; none over holes in the ground.
 * `gapCells` are the missing 200px ground cells.
 */
export function scatterDecor(theme: number, width: number, seed: number, gapCells: number[] = [], look: Look = lookFor(theme)): Decor[] {
  const kinds = KINDS[look];
  if (!kinds.length) return [];
  const rand = rng(seed);
  const gaps = new Set(gapCells);
  const spacing = look === 'desert' ? 430 : 620 - 380 * Math.min(1, Math.max(0, theme)); // px between plants: 500 at the edge, 240 deep in
  const out: Decor[] = [];
  for (let x = 150; x < width - 100; x += spacing * (0.7 + rand() * 0.6)) {
    if (gaps.has(Math.floor(x / 200))) continue;
    const kind = kinds[Math.floor(rand() * kinds.length)];
    out.push({ kind, x: Math.round(x), scale: 0.8 + rand() * 0.6, layer: rand() < 0.4 ? 0 : 1, flip: rand() < 0.5 });
  }
  return out;
}
