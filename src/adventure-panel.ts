import Phaser from 'phaser';
import type { Adventure, AdventureState } from './extra-levels';

const FONT = '"Comic Sans MS", "Chalkboard SE", system-ui, sans-serif';
const PAGE = 4;

/**
 * The signpost's list of adventures: big tap targets (rows 96px tall, buttons 80px), paged when
 * there are many. Locked ones stay a mystery. Returns a function that closes the panel.
 */
export function openAdventurePanel(
  scene: Phaser.Scene,
  list: Adventure[],
  states: AdventureState[],
  onPick: (a: Adventure) => void,
  onClose: () => void,
): () => void {
  const { width: w, height: h } = scene.scale;
  const objs: Phaser.GameObjects.GameObject[] = [];
  let page = Math.max(0, Math.floor(Math.max(0, states.indexOf('open')) / PAGE));
  let rows: Phaser.GameObjects.GameObject[] = [];
  const D = 70;
  const add = <T extends Phaser.GameObjects.GameObject>(o: T) => { objs.push(o); return o; };
  const fixed = <T extends Phaser.GameObjects.GameObject & { setScrollFactor(n: number): any; setDepth(n: number): any }>(o: T) => o.setScrollFactor(0).setDepth(D);

  const dim = fixed(add(scene.add.rectangle(w / 2, h / 2, w, h, 0x000000, 0.55).setInteractive())) as Phaser.GameObjects.Rectangle;
  fixed(add(scene.add.rectangle(w / 2, h / 2, 940, 600, 0xfffde8).setStrokeStyle(5, 0x333333)));
  fixed(add(scene.add.text(w / 2, h / 2 - 258, '🗺️ New adventures!', { fontFamily: FONT, fontSize: '44px', color: '#333' }).setOrigin(0.5)));

  const close = () => { objs.concat(rows).forEach((o) => o.destroy()); onClose(); };
  dim.on('pointerdown', close);
  const x = fixed(add(scene.add.rectangle(w / 2 + 410, h / 2 - 258, 80, 80, 0xff9ad5).setStrokeStyle(4, 0x333333).setInteractive()));
  x.on('pointerdown', close);
  fixed(add(scene.add.text(w / 2 + 410, h / 2 - 258, '✕', { fontFamily: FONT, fontSize: '46px', color: '#333' }).setOrigin(0.5)));

  const draw = () => {
    rows.forEach((o) => o.destroy());
    rows = [];
    const keep = <T extends Phaser.GameObjects.GameObject & { setScrollFactor(n: number): any; setDepth(n: number): any }>(o: T) => { rows.push(o); return o.setScrollFactor(0).setDepth(D + 1); };
    list.slice(page * PAGE, page * PAGE + PAGE).forEach((a, k) => {
      const i = page * PAGE + k;
      const st = states[i] ?? 'locked';
      const y = h / 2 - 150 + k * 108;
      const fill = st === 'locked' ? 0xe4e0cf : st === 'done' ? 0xfff6a8 : 0xc9f0c0;
      const row = keep(scene.add.rectangle(w / 2, y, 860, 96, fill).setStrokeStyle(4, 0x333333));
      if (st !== 'locked') (row as Phaser.GameObjects.Rectangle).setInteractive().on('pointerdown', () => { close(); onPick(a); });
      const title = st === 'locked' ? '🔒 A secret adventure' : `${st === 'done' ? '⭐' : '▶'} ${a.name}`;
      const sub = st === 'locked' ? 'Finish the one before it to open this!' : st === 'done' ? `${a.teaser}  (tap to play again)` : a.teaser;
      keep(scene.add.text(w / 2 - 400, y - 20, title, { fontFamily: FONT, fontSize: '34px', color: '#333' }).setOrigin(0, 0.5));
      keep(scene.add.text(w / 2 - 400, y + 22, sub, { fontFamily: FONT, fontSize: '22px', color: '#555', wordWrap: { width: 800 } }).setOrigin(0, 0.5));
    });
    if (list.length > PAGE) {
      const pages = Math.ceil(list.length / PAGE);
      const arrow = (dx: number, label: string, step: number) => {
        const b = keep(scene.add.rectangle(w / 2 + dx, h / 2 + 258, 80, 80, 0x8fd3ff).setStrokeStyle(4, 0x333333).setInteractive());
        b.on('pointerdown', () => { page = (page + step + pages) % pages; draw(); });
        keep(scene.add.text(w / 2 + dx, h / 2 + 258, label, { fontFamily: FONT, fontSize: '40px', color: '#333' }).setOrigin(0.5));
      };
      arrow(-120, '◀', -1);
      arrow(120, '▶', 1);
      keep(scene.add.text(w / 2, h / 2 + 258, `${page + 1} / ${pages}`, { fontFamily: FONT, fontSize: '28px', color: '#333' }).setOrigin(0.5));
    }
  };
  draw();
  return close;
}
