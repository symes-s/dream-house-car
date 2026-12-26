import type { TrackDef } from './track.ts';

/**
 * The tracks, as data. Points are [x, z, half-width] in metres, in driving order; the loop closes
 * itself. The start/finish line is at the first point, facing the second. Add an entry to add a track
 * (tracks.test.ts checks that a loop does not cross itself or squeeze its own road).
 */
export const TRACKS: TrackDef[] = [
  {
    id: 'garden',
    name: 'Garden Loop',
    blurb: 'Round the flower beds and past the pond. Wide and friendly!',
    theme: 'garden',
    boxes: 5,
    seed: 11,
    points: [
      [0, 0, 8], [70, 0, 8], [135, 25, 8], [165, 85, 8], [140, 150, 8], [80, 175, 8],
      [20, 150, 8], [-10, 100, 8], [-60, 80, 8], [-110, 100, 8], [-130, 50, 8], [-90, 0, 8], [-40, -20, 8],
    ],
  },
  {
    id: 'candy',
    name: 'Candy Swirl',
    blurb: 'Sticky sweet bends and a wiggly sugar chicane. Mind the gumdrops!',
    theme: 'candy',
    boxes: 6,
    seed: 23,
    points: [
      [0, 0, 8], [60, -10, 8], [120, 10, 8], [160, 60, 8], [150, 120, 8], [100, 140, 8],
      [60, 110, 8], [20, 130, 8], [-20, 170, 8], [-80, 170, 8], [-110, 120, 8],
      [-80, 70, 8], [-100, 20, 8], [-60, -20, 8],
    ],
  },
  {
    id: 'jungle',
    name: 'Jungle Zig-Zag',
    blurb: 'Twisty and tight through the big leaves. Hold on to your cushions!',
    theme: 'jungle',
    boxes: 6,
    seed: 37,
    points: [
      [0, 0, 7], [55, 15, 7], [110, 0, 7], [150, 40, 7], [135, 100, 7], [85, 120, 7], [70, 170, 7],
      [20, 200, 7], [-40, 185, 7], [-60, 130, 7], [-20, 95, 7], [-65, 60, 7], [-115, 70, 7], [-135, 20, 7], [-80, -15, 7],
    ],
  },
];

export const trackById = (id: string) => TRACKS.find((t) => t.id === id) ?? TRACKS[0];
