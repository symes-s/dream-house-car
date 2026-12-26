/** Riders for the AI couches: varied avatars made from the avatar lists and the Doodle Make catalog. Pure. */
import { BOTTOM, COLORS, EYES, HAIR, HAT, MOUTH, SKIN, TOP, cleanAvatar, type Avatar } from '../../avatar/avatar.ts';
import { catalog, lookId } from '../../avatar/catalog.ts';

export function riderAvatar(seed: number, name: string): Avatar {
  let a = (seed * 2654435761) >>> 0;
  const r = (n: number) => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a % n;
  };
  const tops = catalog('top');
  const useLook = r(3) === 0 && tops.length > 0;
  return cleanAvatar({
    name,
    skin: SKIN[r(SKIN.length)],
    hair: HAIR[r(HAIR.length)],
    hairColor: COLORS[r(COLORS.length)],
    eyes: EYES[r(EYES.length)],
    mouth: MOUTH[r(MOUTH.length)],
    top: TOP[r(TOP.length)],
    topColor: COLORS[r(COLORS.length)],
    bottom: BOTTOM[r(BOTTOM.length)],
    bottomColor: COLORS[r(COLORS.length)],
    shoeColor: COLORS[r(COLORS.length)],
    hat: r(3) === 0 ? HAT[1 + r(HAT.length - 1)] : 'none',
    hatColor: COLORS[r(COLORS.length)],
    topLook: useLook ? lookId(tops[r(tops.length)]) : '',
  });
}
