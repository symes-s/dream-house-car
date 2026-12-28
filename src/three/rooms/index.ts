import type { Room } from '../../game-config';
import type { Furnisher } from './kit';
import { arcade } from './arcade';
import { waterpark } from './waterpark';
import { kidsLounge } from './kids-lounge';
import { bigBedroom } from './big-bedroom';
import { iceCreamShop } from './ice-cream-shop';
import { chocolatePalace } from './chocolate-palace';
import { doodleMake } from './doodle-make';
import { couchMobile } from './couch-mobile';
import { lazyRiver } from './lazy-river';
import { blueprint } from './blueprint';
import { lift } from './lift';
import { hall, gallery } from './hall';
import { REAL_ROOMS } from '../../rooms-known';

/** Rooms that have been built for real. The list lives in src/rooms-known.ts so the Studio
 *  can use the same one to tell her honestly what is built and what is only written down. */
const byKey: Record<string, Furnisher> = {
  gallery, arcade, waterpark, kidsLounge, bigBedroom, iceCreamShop,
  chocolatePalace, doodleMake, couchMobile, lazyRiver, blueprint, lift, hall,
};
const furnishers: [RegExp, Furnisher][] = REAL_ROOMS.map(([re, key]) => [re, byKey[key]]);

export const furnisherFor = (room: Room): Furnisher | undefined =>
  furnishers.find(([re]) => re.test(room.id ?? '') || re.test(room.name))?.[1];

export type { Floating, Furnisher, RoomKit, Use } from './kit';
