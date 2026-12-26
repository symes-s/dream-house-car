/** How long the lift ride takes (seconds): never instant, longer for more floors. */
export const rideSeconds = (from: number, to: number): number => 1.6 + 0.7 * Math.abs(to - from);

/** The numbers the floor counter shows on the way, ending on the floor you asked for. */
export function rideSteps(from: number, to: number): number[] {
  const dir = to > from ? 1 : -1;
  const out: number[] = [];
  for (let f = from + dir; from !== to && (dir > 0 ? f <= to : f >= to); f += dir) out.push(f);
  return out;
}
