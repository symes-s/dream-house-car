import Phaser from 'phaser';
import { config, loadDesign } from './game-config';
import { BootScene } from './scenes/BootScene';
import { PlayScene } from './scenes/PlayScene';
import { viewHeight } from './scenes/view';
import { loadExtraLevels } from './extra-levels';
import { listenForSound, sound } from './sound/sound';
import { sounds } from '@content/sounds';

sound.choose(sounds);
listenForSound();

// Dev/testing: /play?couch=1 opens the Couch Mobile race straight away (decision 0014).
const couchParam = new URLSearchParams(location.search).get('couch');
if (couchParam) {
  const { playCouchMobile } = await import('./three/couch/play.ts');
  playCouchMobile({ host: document.body, pause: () => () => {} });
} else {
await loadDesign();
await loadExtraLevels(); // the Level Forge's adventures (none until some are made)

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 1280,
  height: viewHeight(window.innerWidth, window.innerHeight),
  backgroundColor: config.world.paperColor,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { gravity: { x: 0, y: config.world.gravity }, debug: false } },
  scene: [BootScene, PlayScene],
});

// Handy for debugging in the browser console: game.scene.getScene("play")
if (import.meta.env.DEV) Object.assign(window, { game });
}
