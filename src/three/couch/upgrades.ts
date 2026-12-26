/**
 * The garage: sparkles earned in races buy engine, tyres and boost upgrades and cushion colours.
 * Pure (storage is injected), saved as one JSON blob in localStorage.
 */
import { baseStats, couchById } from './couches.ts';
import type { KartStats } from './kart.ts';
import type { Difficulty, Mode } from './race.ts';

export const MAX_LEVEL = 5;
export type UpgradeKind = 'engine' | 'tires' | 'boost';
export const UPGRADES: { kind: UpgradeKind; name: string; icon: string; blurb: string }[] = [
  { kind: 'engine', name: 'Engine', icon: '🚀', blurb: 'A faster top speed' },
  { kind: 'tires', name: 'Tyres', icon: '🛞', blurb: 'Grip the road in the corners' },
  { kind: 'boost', name: 'Boost', icon: '⚡', blurb: 'Longer, stronger zooms' },
];

export type Colour = { id: string; name: string; hex: string; cost: number };
export const BODY_COLOURS: Colour[] = [
  { id: 'strawberry', name: 'Strawberry', hex: '#ff5f7e', cost: 0 },
  { id: 'blueberry', name: 'Blueberry', hex: '#5a8cff', cost: 0 },
  { id: 'mint', name: 'Mint', hex: '#4fd8a4', cost: 0 },
  { id: 'banana', name: 'Banana', hex: '#ffd23f', cost: 0 },
  { id: 'grape', name: 'Grape', hex: '#9a6cff', cost: 25 },
  { id: 'tangerine', name: 'Tangerine', hex: '#ff9a3d', cost: 25 },
  { id: 'bubblegum', name: 'Bubblegum', hex: '#ff8fd0', cost: 40 },
  { id: 'cloud', name: 'Cloud', hex: '#e8f2ff', cost: 40 },
];
export const CUSHION_COLOURS: Colour[] = [
  { id: 'cream', name: 'Cream', hex: '#fff1cf', cost: 0 },
  { id: 'sky', name: 'Sky', hex: '#9fe3ff', cost: 0 },
  { id: 'lime', name: 'Lime', hex: '#c6f25b', cost: 20 },
  { id: 'rose', name: 'Rose', hex: '#ffb3c9', cost: 20 },
  { id: 'sunset', name: 'Sunset', hex: '#ff7b54', cost: 30 },
  { id: 'galaxy', name: 'Galaxy', hex: '#5a3ea8', cost: 45 },
];
export const colourById = (list: Colour[], id: string) => list.find((c) => c.id === id) ?? list[0];

export type Save = {
  v: 1;
  coins: number;
  levels: Record<UpgradeKind, number>;
  owned: string[];
  couch: string;
  body: string;
  cushion: string;
  track: string;
  mode: Mode;
  difficulty: Difficulty;
  /** best race times (ms) by `${track}` in Time Trial */
  bests: Record<string, number>;
};

export const freshSave = (): Save => ({
  v: 1, coins: 0, levels: { engine: 0, tires: 0, boost: 0 }, owned: [], couch: 'sofa', body: 'strawberry', cushion: 'cream',
  track: 'garden', mode: 'race', difficulty: 'easy', bests: {},
});

export const upgradeCost = (level: number) => 40 + level * 35;

export function statsFor(couchId: string, levels: Record<UpgradeKind, number>): KartStats {
  const s = baseStats(couchById(couchId));
  return {
    ...s,
    topSpeed: s.topSpeed * (1 + levels.engine * 0.04),
    accel: s.accel * (1 + levels.engine * 0.03),
    grip: s.grip + levels.tires * 0.9,
    turn: s.turn + levels.tires * 0.04,
    boostPower: s.boostPower + levels.boost * 1.6,
    boostTime: s.boostTime + levels.boost * 0.35,
  };
}

export type BuyResult = { ok: true; save: Save } | { ok: false; reason: 'poor' | 'maxed' | 'owned' | 'unknown' };

export function buyUpgrade(save: Save, kind: UpgradeKind): BuyResult {
  const lvl = save.levels[kind];
  if (lvl === undefined) return { ok: false, reason: 'unknown' };
  if (lvl >= MAX_LEVEL) return { ok: false, reason: 'maxed' };
  const cost = upgradeCost(lvl);
  if (save.coins < cost) return { ok: false, reason: 'poor' };
  return { ok: true, save: { ...save, coins: save.coins - cost, levels: { ...save.levels, [kind]: lvl + 1 } } };
}

/** Pick a colour: free or already bought = select it; else buy it if you can afford it. */
export function chooseColour(save: Save, part: 'body' | 'cushion', id: string): BuyResult {
  const list = part === 'body' ? BODY_COLOURS : CUSHION_COLOURS;
  const c = list.find((x) => x.id === id);
  if (!c) return { ok: false, reason: 'unknown' };
  const key = `${part}:${id}`;
  if (c.cost > 0 && !save.owned.includes(key)) {
    if (save.coins < c.cost) return { ok: false, reason: 'poor' };
    return { ok: true, save: { ...save, coins: save.coins - c.cost, owned: [...save.owned, key], [part]: id } };
  }
  return { ok: true, save: { ...save, [part]: id } };
}

export const isUnlocked = (save: Save, part: 'body' | 'cushion', c: Colour) => c.cost === 0 || save.owned.includes(`${part}:${c.id}`);

/** Sparkles earned for a race. Easy pays a bit less; party pays for hits. */
export function reward(o: { place: number; racers: number; difficulty: Difficulty; mode: Mode; hits: number; newBest: boolean; finished: boolean }): number {
  const table = [50, 36, 26, 18, 12, 8];
  let c = table[Math.min(o.place, table.length) - 1] ?? 5;
  if (!o.finished) c = Math.min(c, 5);
  if (o.mode === 'party') c += o.hits * 4;
  if (o.mode === 'trial') c = 25 + (o.newBest ? 25 : 0);
  if (o.difficulty === 'normal') c = Math.round(c * 1.5);
  return Math.max(3, c);
}

const KEY = 'dhg.couchmobile.v1';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

export function loadSave(store: Store | undefined): Save {
  try {
    const raw = store?.getItem(KEY);
    if (!raw) return freshSave();
    const j = JSON.parse(raw) as Partial<Save>;
    const f = freshSave();
    return {
      ...f, ...j, v: 1,
      levels: { ...f.levels, ...(j.levels ?? {}) },
      owned: Array.isArray(j.owned) ? j.owned : [],
      bests: { ...(j.bests ?? {}) },
      coins: Math.max(0, Number(j.coins) || 0),
    };
  } catch {
    return freshSave();
  }
}

export function writeSave(store: Store | undefined, save: Save) {
  try { store?.setItem(KEY, JSON.stringify(save)); } catch { /* private mode: keep playing */ }
}

/** Bank a finished race: sparkles, and (Time Trial) a new best time. Pure; the caller saves the result. */
export function recordRace(
  save: Save,
  o: { trackId: string; mode: Mode; difficulty: Difficulty; place: number; racers: number; hits: number; finished: boolean; timeMs: number },
): { save: Save; coins: number; newBest: boolean } {
  const prev = save.bests[o.trackId];
  const newBest = o.mode === 'trial' && o.finished && (!prev || o.timeMs < prev);
  const coins = reward({ place: o.place, racers: o.racers, difficulty: o.difficulty, mode: o.mode, hits: o.hits, newBest, finished: o.finished });
  return {
    save: { ...save, coins: save.coins + coins, bests: newBest ? { ...save.bests, [o.trackId]: o.timeMs } : save.bests },
    coins,
    newBest,
  };
}
