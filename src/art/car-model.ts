/**
 * The Dream House Car as seen from outside: a cutaway with one storey per floor, drawn from the plan.
 * Pure geometry, no drawing and no DOM, so it is tested in plain Node; src/art/car.ts paints it.
 */
import type { Room } from '../game-config.ts';
import { MAX_FLOOR, houseRows, roomHeight } from '../three/floors.ts';

export const MAX_CAR_WIDTH = 620; // the body, in pixels
export const MAX_CAR_HEIGHT = 560; // the whole picture
export const SIDE_LEFT = 118; // room beside the body for the slide and its pool
export const SIDE_RIGHT = 120; // room beside the body for the hot-tub arm
export const CAR_ROOM = (MAX_CAR_WIDTH + SIDE_LEFT + SIDE_RIGHT) / 2 + 270; // from the car's middle to the end of a level: the widest car, and the signpost past it
export const ROOF = 112; // above the top storey: loungers, a pool, the driver's dome
export const WHEEL_BAND = 68; // below the first storey: the chassis, then wheels or rockets

export const ICON_NAMES = ['bed', 'food', 'pool', 'game', 'dress', 'star'] as const;
export type Icon = (typeof ICON_NAMES)[number];

export type CarCell = {
  kind: 'room' | 'hall' | 'lift';
  /** left edge and width in pixels, from the body's left edge */
  x: number;
  w: number;
  /** the floor it stands on (0 = G) and how many floors tall it is */
  floor: number;
  floors: number;
  name: string;
  icon: Icon;
  color: string;
};

export type CarModel = {
  width: number;
  height: number;
  /** the body (the building) starts at SIDE_LEFT and is this wide */
  bodyW: number;
  storeyH: number;
  /** floors G..top */
  storeys: number;
  cells: CarCell[];
  /** the middle of each wheel, from the picture's left edge. In the air a rocket hangs in each one's place, with its own flame. */
  wheels: number[];
  /** a dashed "?" storey on top (the floor nobody has built) */
  mystery: boolean;
};

const ICONS: [RegExp, Icon][] = [
  [/bed|sleep|nap|dream room|pillow/i, 'bed'],
  [/shop|cafe|café|restaurant|ice.?cream|burger|kitchen|dinner|food|chocolate|candy|cake|pizza|bakery/i, 'food'],
  [/pool|water|bath|splash|slide|hot ?tub|swim/i, 'pool'],
  [/arcade|game|race|couch|play|trampoline|lounge|disco|cinema|movie|toy|bounce/i, 'game'],
  [/doodle|make|wardrobe|clothes|dress|hair|outfit/i, 'dress'],
];

/** What a room looks like from outside: a little picture, guessed from its name and things. */
export function iconFor(room: Pick<Room, 'name' | 'things' | 'icon'>): Icon {
  const picked = ICON_NAMES.find((i) => i === room.icon);
  if (picked) return picked;
  // the name says it best; the things in it only when the name does not
  const guess = (text: string) => ICONS.find(([re]) => re.test(text))?.[1];
  return guess(room.name) ?? guess((room.things ?? []).join(' ')) ?? 'star';
}

/** A soft, steady colour for a room's cell, from its name. */
export function cellColor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = (h % 360) / 360;
  const f = (n: number) => {
    const k = (n + hue * 12) % 12;
    const a = 0.85 * Math.min(0.78, 1 - 0.78); // saturation 0.85, like a felt-tip, at lightness 0.78
    const v = 0.78 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(v * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** The car for these (built) rooms. */
export function carModel(rooms: Room[]): CarModel {
  const rows = houseRows(rooms);
  const storeys = Math.max(1, rows.length);
  const mystery = storeys - 1 < MAX_FLOOR;
  const drawn = storeys + (mystery ? 1 : 0);
  const storeyH = Math.min(78, Math.floor((MAX_CAR_HEIGHT - ROOF - WHEEL_BAND) / drawn));
  const widest = Math.max(0, ...rows.map((r) => r.reduce((a, c) => a + c.w, 0)));
  const scale = widest > 0 ? Math.min(8, MAX_CAR_WIDTH / widest) : 0;
  const bodyW = widest > 0 ? widest * scale : 360;

  const cells: CarCell[] = [];
  rows.forEach((row, floor) => {
    let x = 0;
    for (const c of row) {
      const w = c.w * scale;
      if (c.kind !== 'void') {
        cells.push({
          kind: c.kind,
          x,
          w,
          floor,
          floors: c.kind === 'room' ? roomHeight(c.room) : 1,
          name: c.room.name,
          icon: c.kind === 'room' ? iconFor(c.room) : 'star',
          color: c.kind === 'room' ? (c.room.look?.wall ?? cellColor(c.room.name)) : '#f3ecdc', // her own wall colour shows outside too
        });
      }
      x += w;
    }
  });
  const n = Math.max(4, Math.round(bodyW / 95));
  const wheels = Array.from({ length: n }, (_, i) => SIDE_LEFT + 40 + ((bodyW - 80) * i) / (n - 1));
  return { wheels, width: Math.round(bodyW + SIDE_LEFT + SIDE_RIGHT), height: drawn * storeyH + ROOF + WHEEL_BAND, bodyW, storeyH, storeys, cells, mystery };
}
