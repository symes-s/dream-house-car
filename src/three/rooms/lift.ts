import type { Furnisher } from './kit';
import { glossy } from '../style';
import { floorLabel } from '../floors';
import { openLiftPanel } from './lift-ride';

/**
 * The lift: a car in the side wall with sliding doors, a floor display, and a panel of buttons, so you
 * can walk straight past it to the rooms behind (it used to stand in that doorway).
 * Pressing the buttons opens the number panel (lift-ride.ts).
 */
export const lift: Furnisher = (kit) => {
  const { cx, w } = kit;
  const backZ = -w / 2 + 0.4;
  const metal = glossy('#c9d3e6', 'soft');
  kit.box(2.6, 3.2, 0.6, cx, 0, backZ, glossy('#3a3560', 'soft')); // the shaft
  kit.box(0.95, 2.6, 0.1, cx - 0.5, 0, backZ + 0.32, metal); // doors
  kit.box(0.95, 2.6, 0.1, cx + 0.5, 0, backZ + 0.32, metal);
  kit.solid(cx, backZ, 2.6, 0.7);

  const display = kit.label(floorLabel(kit.floors.current), 1.2);
  display.position.set(cx, 2.92, backZ + 0.36);
  kit.group.add(display);

  // the button panel beside the doors
  kit.box(0.3, 0.8, 0.1, cx + 1.18, 1.0, backZ + 0.34, glossy('#1b1a3a', 'soft'));
  ['#ffd23f', '#43c59e', '#ff7ac6'].forEach((c, i) => kit.box(0.13, 0.13, 0.06, cx + 1.18, 1.12 + i * 0.21, backZ + 0.4, glossy(c)));

  kit.use({ x: cx, z: 0, label: 'press the floor buttons', keep: true, reach: 1.7, run: () => openLiftPanel(kit) });
};
