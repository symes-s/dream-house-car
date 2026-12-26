/**
 * How tall the 2D view is, for a screen of this shape. It is always 1280 wide and at least 720 tall; a squarer
 * screen (an iPad) sees more sky above instead of empty bands. Below is never more than the ground.
 */
export function viewHeight(screenW: number, screenH: number): number {
  if (!(screenW > 0 && screenH > 0)) return 720;
  return Math.min(960, Math.max(720, Math.round((1280 * screenH) / screenW)));
}
