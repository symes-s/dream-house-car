import * as THREE from 'three';
import type { Furnisher } from './kit';
import { glossy } from '../style';
import { buildCouch } from '../couch/models.ts';
import { COUCHES } from '../couch/couches.ts';
import { playCouchMobile } from '../couch/play.ts';

/**
 * The Couch Mobile garage (decision 0014): four couches on turntables, a big sign, a start/finish
 * arch and a checkered rug. Walk up to a couch and sit on it to open the go-kart race.
 */
export const couchMobile: Furnisher = (kit) => {
  const { cx, w } = kit;
  kit.box(4.4, 0.05, w - 1.2, cx + 1.5, 0, 0, glossy('#6b5bd6', 'soft')); // the couches' rug
  // checkered strip down the middle
  for (let i = 0; i < 12; i++) kit.box(0.9, 0.07, 0.9, cx + 1 + (i % 2 ? 0.9 : 0), 0, -w / 2 + 1.2 + i * 0.9, glossy(i % 2 ? '#ffffff' : '#222244', 'soft'));
  const sign = kit.label('Couch Mobile', 4);
  sign.position.set(cx + w / 2 - 0.3, 3.35, 0);
  sign.rotation.y = -Math.PI / 2;
  kit.group.add(sign);
  const sub = kit.label('Sit on a couch to race!', 3.6);
  sub.position.set(cx + w / 2 - 0.3, 2.2, -w / 2 + 2.2) /* beside the doorway */;
  sub.rotation.y = -Math.PI / 2;
  kit.group.add(sub);

  const spinners: THREE.Object3D[] = [];
  const step = Math.min(3, (w - 3) / COUCHES.length);
  COUCHES.forEach((c, i) => {
    const z = (i - (COUCHES.length - 1) / 2) * step;
    const x = cx + 1.5;
    const pad = kit.box(2.2, 0.25, 2.2, x, 0, z, glossy(i % 2 ? '#ff7ac6' : '#ffd23f'));
    void pad;
    const m = buildCouch(c.id, ['strawberry', 'blueberry', 'mint', 'banana'][i], ['cream', 'sky', 'lime', 'rose'][i]);
    m.position.set(x, 0.25, z);
    m.scale.setScalar(0.6);
    kit.group.add(m);
    spinners.push(m);
    kit.solid(x, z, 1.8, 1.8);
    kit.use({
      x: x - 1.9, z, label: `sit on the ${c.name} and race`, keep: true, reach: 2.6,
      run: () => playCouchMobile(kit, { friends: kit.friends }),
    });
  });
  kit.frame((_dt, now) => spinners.forEach((m, i) => (m.rotation.y = now / 1500 + i)));
};
