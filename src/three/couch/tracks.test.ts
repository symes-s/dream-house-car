import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from './tracks-data.ts';
import { buildTrack, pointAt, project, curvatureAhead } from './track.ts';

for (const def of TRACKS) {
  test(`${def.id}: a sensible closed loop`, () => {
    const t = buildTrack(def);
    assert.ok(t.length > 500 && t.length < 1500, `length ${t.length}`);
    // parts of the road that are far apart along the loop must not be close in space
    const S = t.samples;
    let worst = Infinity;
    for (let i = 0; i < S.length; i += 2) {
      for (let j = i + 1; j < S.length; j += 2) {
        const ds = Math.min(Math.abs(S[j].s - S[i].s), t.length - Math.abs(S[j].s - S[i].s));
        if (ds < 60) continue;
        worst = Math.min(worst, Math.hypot(S[i].x - S[j].x, S[i].z - S[j].z) - S[i].w - S[j].w);
      }
    }
    assert.ok(worst > 12, `road squeezes itself: gap ${worst.toFixed(1)}m`);
    // no hairpin sharper than a kart can follow
    for (let s = 0; s < t.length; s += 10) assert.ok(Math.abs(curvatureAhead(t, s, 20)) < 1.6, `hairpin at ${s}`);
  });
}

test('pointAt and project agree', () => {
  const t = buildTrack(TRACKS[0]);
  for (const s of [3, 100, 400, t.length - 5]) {
    for (const lat of [-3, 0, 4]) {
      const p = pointAt(t, s, lat);
      const pr = project(t, p.x, p.z);
      assert.ok(Math.abs(pr.s - s) < 1.5 || Math.abs(Math.abs(pr.s - s) - t.length) < 1.5, `s ${s} -> ${pr.s}`);
      assert.ok(Math.abs(pr.lateral - lat) < 0.8, `lat ${lat} -> ${pr.lateral}`);
    }
  }
});

test('pointAt wraps', () => {
  const t = buildTrack(TRACKS[1]);
  const a = pointAt(t, 10);
  const b = pointAt(t, 10 + t.length);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.01);
});
