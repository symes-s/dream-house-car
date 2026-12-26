/**
 * Couch Mobile tracks: a closed loop of control points (x, z, half-width), smoothed with a
 * Catmull-Rom spline and sampled into a polyline. Pure: no three.js, no DOM (decision 0014).
 * Adding a track = adding a TrackDef to tracks-data.ts.
 */

export type TrackPoint = [x: number, z: number, halfWidth: number];

export type Theme = 'garden' | 'candy' | 'jungle';

export type TrackDef = {
  id: string;
  name: string;
  blurb: string;
  theme: Theme;
  /** The loop, in order, driven clockwise or not as drawn. Metres. */
  points: TrackPoint[];
  /** Item boxes per lap (Race mode); Party mode doubles them. */
  boxes: number;
  /** Seed for scenery placement, so a track always looks the same. */
  seed: number;
};

export type Sample = {
  x: number;
  z: number;
  /** Unit tangent. */
  tx: number;
  tz: number;
  /** Half width of the road here. */
  w: number;
  /** Distance along the loop from the start line. */
  s: number;
};

export type Track = {
  def: TrackDef;
  samples: Sample[];
  length: number;
};

const SAMPLES_PER_SEGMENT = 14;

function catmull(p0: number, p1: number, p2: number, p3: number, t: number) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export function buildTrack(def: TrackDef): Track {
  const n = def.points.length;
  const raw: { x: number; z: number; w: number }[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = def.points[(i - 1 + n) % n];
    const p1 = def.points[i];
    const p2 = def.points[(i + 1) % n];
    const p3 = def.points[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k++) {
      const t = k / SAMPLES_PER_SEGMENT;
      raw.push({ x: catmull(p0[0], p1[0], p2[0], p3[0], t), z: catmull(p0[1], p1[1], p2[1], p3[1], t), w: catmull(p0[2], p1[2], p2[2], p3[2], t) });
    }
  }
  const samples: Sample[] = [];
  let s = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const c = raw[(i - 1 + raw.length) % raw.length];
    let tx = b.x - c.x;
    let tz = b.z - c.z;
    const l = Math.hypot(tx, tz) || 1;
    tx /= l;
    tz /= l;
    samples.push({ x: a.x, z: a.z, tx, tz, w: a.w, s });
    s += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return { def, samples, length: s };
}

const wrap = (s: number, L: number) => ((s % L) + L) % L;

/** The point on the centre line `s` metres from the start line (wraps), plus a sideways offset. */
export function pointAt(track: Track, s: number, lateral = 0) {
  const L = track.length;
  const ws = wrap(s, L);
  // samples are not evenly spaced in s, so binary search
  let lo = 0;
  let hi = track.samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.samples[mid].s <= ws) lo = mid;
    else hi = mid - 1;
  }
  const a = track.samples[lo];
  const b = track.samples[(lo + 1) % track.samples.length];
  const bs = lo + 1 === track.samples.length ? L : b.s;
  const f = bs > a.s ? (ws - a.s) / (bs - a.s) : 0;
  let tx = a.tx + (b.tx - a.tx) * f;
  let tz = a.tz + (b.tz - a.tz) * f;
  const tl = Math.hypot(tx, tz) || 1;
  tx /= tl;
  tz /= tl;
  const cx = a.x + (b.x - a.x) * f;
  const cz = a.z + (b.z - a.z) * f;
  const w = a.w + (b.w - a.w) * f;
  // positive lateral = the (-tz, tx) side of the road
  return { x: cx - tz * lateral, z: cz + tx * lateral, tx, tz, w, s: ws };
}

export type Projection = { s: number; lateral: number; index: number; w: number; dist: number };

/**
 * Where is (x, z) relative to the track? Searches a window of samples around `hint` when given
 * (fast, and keeps a kart on its own part of a loop that crosses itself), else everywhere.
 */
export function project(track: Track, x: number, z: number, hint?: number, window = 12): Projection {
  const N = track.samples.length;
  let best = -1;
  let bestD = Infinity;
  const test = (i: number) => {
    const sm = track.samples[i];
    const d = (sm.x - x) ** 2 + (sm.z - z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  };
  if (hint === undefined) for (let i = 0; i < N; i++) test(i);
  else for (let k = -window; k <= window; k++) test((((hint + k) % N) + N) % N);
  const sm = track.samples[best];
  const dx = x - sm.x;
  const dz = z - sm.z;
  const along = dx * sm.tx + dz * sm.tz;
  const lateral = dx * -sm.tz + dz * sm.tx; // same side as pointAt's positive lateral
  return { s: wrap(sm.s + along, track.length), lateral, index: best, w: sm.w, dist: Math.sqrt(bestD) };
}

/** Signed turn (radians, + = to the right) between the road here and `ahead` metres on. */
export function curvatureAhead(track: Track, s: number, ahead: number) {
  const a = pointAt(track, s);
  const b = pointAt(track, s + ahead);
  const cross = a.tx * b.tz - a.tz * b.tx;
  const dot = a.tx * b.tx + a.tz * b.tz;
  return Math.atan2(cross, dot);
}

/** Bounding box of the loop, for minimaps and camera framing. */
export function bounds(track: Track) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of track.samples) {
    minX = Math.min(minX, p.x - p.w);
    maxX = Math.max(maxX, p.x + p.w);
    minZ = Math.min(minZ, p.z - p.w);
    maxZ = Math.max(maxZ, p.z + p.w);
  }
  return { minX, maxX, minZ, maxZ };
}
