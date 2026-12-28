import { snackBoat } from '@content/snacks';
import { POWERS, type Power } from '../snacks.ts';

/** "🍣 a zoom start and 🍪 a bubble…" */
const list = (powers: Power[]) => powers.map((p) => `${snackBoat.snacks.find((s) => s.power === p)?.icon ?? '🍽️'} ${POWERS[p]}`).join(' + ');
export const pocketLine = (powers: Power[]) => `Snacks ready for this race: ${list(powers)}`;
export const spendLine = (powers: Power[]) => `Snack power! ${list(powers)}`;
