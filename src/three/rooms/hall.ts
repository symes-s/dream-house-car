import type { Furnisher } from './kit';
import { glossy } from '../style';
import { floorLabel } from '../floors';
import { slideMouth } from './river-slide';

/**
 * A hallway between rooms on an upper floor (and the whole floor, when nothing is built there yet):
 * a rug and the floor's number on the wall. On a floor with no rooms, it says so and asks you to tell Doodle.
 */
export const hall: Furnisher = (kit) => {
  const { cx, w, room } = kit;
  const floor = room.floor ?? 0;
  kit.box(w - 1, 0.04, 2.4, cx, 0, 0, glossy('#ffb3d9', 'soft')); // a long rug

  const sign = kit.label(floor === 0 ? 'G' : `Floor ${floorLabel(floor)}`, 1.8);
  sign.position.set(cx + w / 2 - 0.3, 3.15, 0);
  sign.rotation.y = -Math.PI / 2;
  kit.group.add(sign);

  if (room.empty && room.id.endsWith('-0')) {
    // signs hold about 14 letters, so the message is two short signs
    [['Empty floor!', 2.2], ['Ask Doodle!', 1.5]].forEach(([text, y]) => {
      const ask = kit.label(String(text), 2.6);
      ask.position.set(cx, Number(y), -w / 2 + 0.16); // on the side wall: the end walls have doorways
      kit.group.add(ask);
    });
  }
};

/**
 * Where a tall room from a floor below reaches up through this floor: a walkable gallery with a rug
 * and a sign saying what is down below, so the corridor never breaks.
 */
export const gallery: Furnisher = (kit) => {
  const { cx, w, room } = kit;
  kit.box(w - 1, 0.04, 2.4, cx, 0, 0, glossy('#ffd9a8', 'soft'));
  kit.box(w - 1, 1, 0.12, cx, 0, -w / 2 + 0.6, glossy('#fffdf5', 'soft')); // a low railing along one side
  const sign = kit.label(room.below ?? 'a big room', 3);
  sign.position.set(cx, 2.6, -w / 2 + 0.16);
  kit.group.add(sign);
  const small = kit.label('is down below!', 2.6);
  small.position.set(cx, 1.8, -w / 2 + 0.16);
  kit.group.add(small);
  slideMouth(kit);
};
