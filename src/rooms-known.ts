/**
 * Rooms the house really builds, and the words to be honest about it with.
 *
 * No imports: the Design Studio server reads this too, so Doodle can say whether a room
 * is a real build or only written down. `src/three/rooms/index.ts` uses the same list to
 * pick the room's furnisher, so the two can never drift apart.
 *
 * Order matters: the first match wins.
 */
export const REAL_ROOMS: [RegExp, string][] = [
  [/^void-/i, 'gallery'], // first: its name is the tall room's, which other rooms would match
  [/arcade/i, 'arcade'],
  [/lazy.?river/i, 'lazyRiver'],
  [/water ?park/i, 'waterpark'],
  [/kids.?lounge/i, 'kidsLounge'],
  [/big.?bedroom/i, 'bigBedroom'],
  [/ice.?cream/i, 'iceCreamShop'],
  [/chocolate.?palace/i, 'chocolatePalace'],
  [/doodle.?make/i, 'doodleMake'],
  [/couch.?(mobile|kart|race)/i, 'couchMobile'],
  [/blue.?print/i, 'blueprint'],
  [/^lift$/i, 'lift'],
  [/^hall$/i, 'hall'],
];

/** The narrowest a built room can be with its furniture still inside it. */
export function leastSize(id: string, name: string): 'teeny tiny' | 'big' | 'giant' {
  const key = realRoomKey(id, name);
  return key === 'chocolatePalace' ? 'giant' : key && !['gallery', 'lift', 'hall'].includes(key) ? 'big' : 'teeny tiny';
}

/** The real room a name or id matches, or undefined if it would only be written down. */
export function realRoomKey(id: string, name: string): string | undefined {
  return REAL_ROOMS.find(([re]) => re.test(id) || re.test(name))?.[1];
}
