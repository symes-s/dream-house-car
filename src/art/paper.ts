/** Words on the screen (decision 0023): torn notebook paper with an ink line and a bit of tape, in place of plain boxes. */
import Phaser from 'phaser';
import { makeTexture, pen } from './sketch';

export const FONT = '"Comic Sans MS", "Chalkboard SE", system-ui, sans-serif';
type Kind = 'note' | 'taped' | 'button';

function sheet(scene: Phaser.Scene, w: number, h: number, kind: Kind) {
  const key = `paper-${kind}-${w}x${h}`;
  if (scene.textures.exists(key)) return key;
  return makeTexture(scene, key, w + 20, h + 24, (rc, ctx) => {
    ctx.translate(10, 12);
    const r = kind === 'button' ? 26 : 10;
    const edge = `M ${r} 1 L ${w - r} 0 Q ${w} 0 ${w} ${r} L ${w - 1} ${h - r} Q ${w} ${h} ${w - r} ${h - 1} L ${r} ${h} Q 0 ${h} 1 ${h - r} L 0 ${r} Q 0 0 ${r} 1 Z`;
    ctx.fillStyle = 'rgba(50,35,90,.2)';
    ctx.translate(3, 5); ctx.fill(new Path2D(edge)); ctx.translate(-3, -5);
    rc.path(edge, pen({ fill: '#fffdea', fillStyle: 'solid', stroke: '#4a4560', strokeWidth: kind === 'button' ? 3.2 : 2.4, roughness: 1 }));
    if (kind !== 'button') {
      ctx.strokeStyle = 'rgba(120,160,230,.28)';
      ctx.lineWidth = 1.4;
      for (let y = 18; y < h - 8; y += 20) { ctx.beginPath(); ctx.moveTo(8, y); ctx.lineTo(w - 8, y + 0.8); ctx.stroke(); }
    }
    if (kind === 'taped') {
      ctx.translate(w / 2, 1);
      ctx.rotate(-0.05);
      ctx.fillStyle = 'rgba(255,205,110,.85)';
      ctx.fillRect(-26, -9, 52, 17);
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.fillRect(-26, -9, 52, 5);
    }
  }, { grain: 0.07 });
}

/** Some words on a scrap of paper. Works like a text: `setText`, `setAlpha`, `setScrollFactor`, tweens. */
export class PaperNote extends Phaser.GameObjects.Container {
  readonly bg: Phaser.GameObjects.Image;
  readonly words: Phaser.GameObjects.Text;
  private kind: Kind;

  constructor(scene: Phaser.Scene, x: number, y: number, text: string, o: { size?: number; kind?: Kind; pad?: number } = {}) {
    super(scene, x, y);
    this.kind = o.kind ?? 'note';
    this.bg = scene.add.image(0, 0, sheet(scene, 64, 32, this.kind));
    this.words = scene.add.text(0, 0, '', { fontFamily: FONT, fontSize: `${o.size ?? 26}px`, color: '#3a3550', align: 'center' }).setOrigin(0.5);
    this.setData('pad', o.pad ?? 16);
    this.add([this.bg, this.words]);
    this.setText(text);
    scene.add.existing(this);
  }

  setText(text: string) {
    if (text === this.words.text) return this;
    this.words.setText(text);
    const pad = this.getData('pad') as number;
    // a few sizes shared by many notes, so few pictures are made
    const w = Math.ceil((this.words.width + pad * 2) / 24) * 24, h = Math.ceil((this.words.height + pad * 0.6) / 8) * 8;
    this.bg.setTexture(sheet(this.scene, w, h, this.kind));
    this.setSize(w, h);
    return this;
  }

  /** Stuck to the screen instead of the world. */
  pin(depth: number) { return this.setScrollFactor(0, 0, true).setDepth(depth); }
}

/** A big round-cornered paper button with a crayon picture: 110px across, for a thumb. */
export function paperButton(scene: Phaser.Scene, x: number, y: number, icon: 'left' | 'right' | 'up' | string) {
  const S = 110, key = `button-${icon}`;
  const arrow = { left: Math.PI, right: 0, up: -Math.PI / 2 }[icon as 'left'];
  if (!scene.textures.exists(key)) makeTexture(scene, key, S + 20, S + 24, (rc, ctx) => {
    ctx.drawImage(scene.textures.get(sheet(scene, S, S, 'button')).getSourceImage() as HTMLCanvasElement, 0, 0);
    ctx.translate(S / 2 + 10, S / 2 + 12);
    if (arrow === undefined) {
      ctx.font = `58px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(icon, 0, 4);
      return;
    }
    ctx.rotate(arrow);
    rc.polygon([[-30, -12], [2, -12], [2, -31], [34, 0], [2, 31], [2, 12], [-30, 12]], pen({ fill: icon === 'up' ? '#ffd23f' : '#7cc8ff', fillStyle: 'solid', stroke: '#4a4560', strokeWidth: 3, roughness: 1 }));
  }, { grain: 0.1 });
  const b = scene.add.image(x, y, key).setScrollFactor(0).setDepth(10).setAlpha(0.92).setInteractive();
  b.on('pointerdown', () => b.setScale(0.93));
  for (const ev of ['pointerup', 'pointerout']) b.on(ev, () => b.setScale(1));
  return b;
}
