import * as THREE from 'three';
import type { Furnisher } from './kit';
import { glossy } from '../style';
import { buildAvatar3D, disposeAvatar3D } from '../../avatar/avatar3d';
import { cleanAvatar } from '../../avatar/avatar';
import { loadAvatar, saveAvatar } from '../../avatar/store';
import { lookId, type Kind, type Look } from '../../avatar/catalog';
import { openPicker } from './dressing-picker';
import { createRobotArms } from './robot-arms';
import { resolveBottom, resolveHair, resolveTop } from '../../avatar/catalog';

/**
 * Doodle Make: the kids' dressing room. Three tall machines (Tops, Bottoms, Hair) like her drawing:
 * a screen on top, a search bar and a grid of little pictures, and a tray at the bottom.
 * A mannequin of YOU stands in the middle, and robot arms (from the top third of the room)
 * dress and undress it. No money: there is no coin slot until she says how it should work.
 */
const MACHINES: { kind: Kind; name: string; color: string; action: string }[] = [
  { kind: 'top', name: 'Tops', color: '#ff7ac6', action: 'pick a top' },
  { kind: 'bottom', name: 'Bottoms', color: '#4db8ff', action: 'pick some bottoms' },
  { kind: 'hair', name: 'Hair', color: '#ffd23f', action: 'pick a hairstyle' },
];

export const doodleMake: Furnisher = (kit) => {
  const { cx, w } = kit;
  const backX = cx + w / 2 - 0.9; // machines stand against the back wall, facing the door
  const zs = kit.doorwayAhead ? [-4.4, -2.35, 3] : [-3, 0, 3]; // never in front of the way out
  const trays = {} as Record<Kind, THREE.Vector3>;

  // ---------- floor rug ----------
  for (const [r, y, c] of [[2.5, 0.05, '#ffffff'], [2.3, 0.06, '#c9b3f5'], [1.7, 0.07, '#e9e1ff']] as const) {
    const rug = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.02, 48), glossy(c, 'soft'));
    rug.position.set(cx + 0.8, y, 0);
    kit.group.add(rug);
  }

  // ---------- the three machines ----------
  MACHINES.forEach((m, i) => {
    const z = zs[i];
    const body = glossy(m.color, 'soft');
    kit.box(0.95, 3.1, 1.9, backX, 0, z, body); // the tall cabinet
    kit.box(0.2, 0.12, 2.0, backX - 0.5, 3.1, z, glossy('#ffffff', 'soft')); // a cap on top
    const front = backX - 0.5; // the face of the cabinet

    // screen with the machine's name
    kit.box(0.08, 0.7, 1.55, front, 2.25, z, glossy('#1b1a3a', 'soft'));
    const sign = kit.label(m.name, 1.4);
    sign.position.set(front - 0.06, 2.6, z);
    sign.rotation.y = -Math.PI / 2;
    kit.group.add(sign);

    // search bar and a grid of little pictures, like her drawing
    kit.box(0.08, 0.2, 1.4, front, 1.85, z, glossy('#ffffff', 'soft'));
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        kit.box(0.08, 0.22, 0.3, front, 1.35 + r * 0.28, z - 0.55 + c * 0.37, glossy(kit.hue(`${m.name}${r}${c}`, 0.6), 'soft'));
      }
    }

    // the tray where the new thing comes out
    kit.box(0.5, 0.12, 1.4, front - 0.2, 0.55, z, glossy('#3a3560', 'soft'));
    kit.box(0.08, 0.5, 1.4, front, 0.12, z, glossy('#2a2648', 'soft'));
    kit.solid(backX, z, 1.3, 2.1);
    trays[m.kind] = new THREE.Vector3(front - 0.2, 0.7, z);

    kit.use({
      x: backX - 1.5,
      z,
      label: m.action,
      keep: true,
      run: () => {
        if (m.kind !== 'top') {
          kit.toast('Doodle is still building this one!');
          return;
        }
        if (arms.busy()) { kit.toast('The robots are busy!'); return; }
        pick(m.kind);
      },
    });
  });

  // ---------- the mannequin: YOU, on a round stand ----------
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1, 0.16, 24), glossy('#ffffff', 'soft'));
  stand.position.set(cx + 0.8, 0.08, 0);
  kit.group.add(stand);
  const holder = new THREE.Group();
  holder.position.set(cx + 0.8, 0.16, 0);
  holder.rotation.y = -Math.PI / 2; // faces the door, so you see its face as you walk in
  holder.scale.setScalar(1.15);
  kit.group.add(holder);
  kit.solid(cx + 0.8, 0, 1.6, 1.6);

  let me = loadAvatar();
  let model: THREE.Group | undefined;
  const showMannequin = (who = me, bare?: Parameters<typeof buildAvatar3D>[1]) => {
    if (model) { holder.remove(model); disposeAvatar3D(model); }
    model = buildAvatar3D(who, bare);
    holder.add(model);
  };
  showMannequin();

  const arms = createRobotArms(kit, { x: cx + 0.8, z: 0 }, trays);

  /** The robots take the old item off and put the new one on. The choice is saved first, so leaving mid-way never loses it. */
  const wear = (look: Look) => {
    const field = look.kind === 'top' ? 'topLook' : look.kind === 'bottom' ? 'bottomLook' : 'hairLook';
    const before = me;
    const after = cleanAvatar({ ...me, [field]: lookId(look) });
    saveAvatar(after);
    me = after;
    const oldItem = look.kind === 'top' ? resolveTop(before) : look.kind === 'bottom' ? resolveBottom(before) : resolveHair(before);
    void arms.run({
      kind: look.kind,
      oldColor: oldItem?.color ?? '#ffe0c2',
      newColor: look.color,
      undress: () => showMannequin(before, { [look.kind]: true }),
      dress: () => { showMannequin(after); kit.toast('Ta-da! ✨'); },
    });
  };

  function pick(kind: Kind) {
    me = loadAvatar(); // pick up changes made on the avatar page
    showMannequin();
    const p = openPicker(kit, kind, (look) => {
      p.close();
      wear(look);
    });
  }
};
