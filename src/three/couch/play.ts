/**
 * Couch Mobile: the full-screen game (garage, track picker, race, results) in the minigame overlay
 * pattern. Rendering and DOM only: every rule lives in the pure modules next to this file (decision 0014).
 */
import * as THREE from 'three';
import { holdable, makeButton, openOverlay, type MiniHost } from '../minigames/overlay.ts';
import { aiDrive, assistInput } from './ai.ts';
import { HINT_TEXT, arrowAngle, hintFor, newGuide, stepGuide, type Hint } from './guidance.ts';
import { inputMode } from '../input-mode.ts';
import { blendAssist, rampSteer, springBack, wheelDrag, wheelToSteer } from './steering.ts';
import { loadAvatar } from '../../avatar/store.ts';
import type { Avatar } from '../../avatar/avatar.ts';
import { riderAvatar } from './riders.ts';
import { soundButton } from '../../sound/sound.ts';
import { createSound } from './sound.ts';
import { COUCHES, couchById } from './couches.ts';
import { ITEM_INFO } from './items.ts';
import { pocketLine, spendLine } from '../snack-words.ts';
import { pocket, spend } from '../../snacks.ts';
import type { KartInput } from './kart.ts';
import { buildCouch, pose, type CouchModel } from './models.ts';
import { createRace, results, stepFixed, TICK, useSnacks, type Difficulty, type Mode, type RaceState, type RacerSetup } from './race.ts';
import { buildWorld, type World } from './scene.ts';
import { bounds, buildTrack, pointAt, project, type Track } from './track.ts';
import { TRACKS, trackById } from './tracks-data.ts';
import { BODY_COLOURS, CUSHION_COLOURS, MAX_LEVEL, UPGRADES, buyUpgrade, chooseColour, colourById, isUnlocked, loadSave, recordRace, statsFor, upgradeCost, writeSave, type Save } from './upgrades.ts';

const CSS = `
.cm-mute{position:absolute;z-index:30;top:max(14px,env(safe-area-inset-top));left:calc(max(14px,env(safe-area-inset-left)) + 168px);width:80px;height:80px;border-radius:40px;border:4px solid #fff;background:#5a3ea8;font-size:38px;cursor:pointer;touch-action:manipulation}
.cm-ui{position:absolute;inset:0;z-index:5;pointer-events:none;font-family:inherit}
.cm-ui>*{pointer-events:auto}
.cm-panel{position:absolute;top:104px;bottom:20px;width:340px;background:rgba(20,10,60,.78);border:4px solid #fff;border-radius:28px;padding:14px;overflow:auto;display:flex;flex-direction:column;gap:10px}
.cm-panel h2{margin:0;font-size:26px;text-shadow:0 3px 0 #6a1bff}
.cm-left{left:max(14px,env(safe-area-inset-left))}.cm-right{right:max(14px,env(safe-area-inset-right))}
.cm-card{min-height:84px;border-radius:22px;border:4px solid #fff;background:#3a2b8f;color:#fff;font:inherit;font-weight:800;font-size:22px;text-align:left;padding:8px 14px;cursor:pointer;touch-action:manipulation;display:flex;flex-direction:column;gap:2px}
.cm-card small{font-weight:600;font-size:15px;opacity:.9}
.cm-card.on{background:#ffd23f;color:#3b2800;border-color:#fff;box-shadow:0 0 0 4px #ff4d79}
.cm-row{display:flex;gap:8px;flex-wrap:wrap}
.cm-row .cm-card{flex:1;min-width:90px;align-items:center;text-align:center;justify-content:center}
.cm-sw{width:80px;height:80px;border-radius:22px;border:4px solid #fff;cursor:pointer;font:inherit;font-weight:900;font-size:16px;color:#222;touch-action:manipulation;display:flex;align-items:flex-end;justify-content:center;padding-bottom:4px}
.cm-sw.on{box-shadow:0 0 0 5px #ff4d79}
.cm-coins{position:absolute;top:max(14px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);height:80px;padding:0 28px;border-radius:40px;border:4px solid #fff;background:#ffd23f;color:#5a3b00;font-weight:900;font-size:34px;display:flex;align-items:center;gap:8px}
.cm-nav{position:absolute;bottom:22px;left:50%;transform:translateX(-50%);display:flex;gap:14px}
.cm-pips{display:flex;gap:5px}.cm-pips i{width:18px;height:18px;border-radius:9px;background:#ffffff40;border:2px solid #fff}.cm-pips i.f{background:#6dff9c}
.cm-up{display:flex;align-items:center;gap:10px;min-height:84px;border-radius:22px;background:#ffffff18;padding:6px 10px}
.cm-up b{flex:1;font-size:20px}.cm-up small{display:block;font-weight:500;font-size:14px;opacity:.9}
.cm-hud{position:absolute;inset:0;pointer-events:none;z-index:6}
.cm-hud>*{position:absolute}
.cm-big{left:50%;top:38%;transform:translate(-50%,-50%);font-size:min(22vw,200px);font-weight:900;text-shadow:0 8px 0 #6a1bff,0 12px 30px #0008}
.cm-stat{top:max(14px,env(safe-area-inset-top));right:max(14px,env(safe-area-inset-right));text-align:right;font-weight:900;font-size:44px;text-shadow:0 4px 0 #6a1bff}
.cm-stat small{display:block;font-size:26px}
.cm-toast{left:50%;top:150px;transform:translateX(-50%);font-size:34px;font-weight:900;text-shadow:0 4px 0 #6a1bff;white-space:nowrap}
.cm-ctl{pointer-events:auto;position:absolute;bottom:max(18px,env(safe-area-inset-bottom));width:110px;height:110px;font-size:46px;background:rgba(255,255,255,.22)}
.cm-wheel{pointer-events:auto;position:absolute;left:max(18px,env(safe-area-inset-left));bottom:max(18px,env(safe-area-inset-bottom));width:220px;height:220px;border-radius:50%;touch-action:none;user-select:none;-webkit-user-select:none;background:radial-gradient(circle,#ffffff10 55%,#ffffff2a 100%)}
.cm-wheel svg{width:100%;height:100%;display:block;filter:drop-shadow(0 6px 0 #0005);will-change:transform}
.cm-guide{left:50%;top:max(10px,env(safe-area-inset-top));transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:2px;opacity:0;transition:opacity .35s;text-align:center}
.cm-guide.on{opacity:1}
.cm-guide svg{width:110px;height:110px;filter:drop-shadow(0 5px 0 #6a1bff);transition:transform .08s linear}
.cm-guide b{font-size:34px;font-weight:900;white-space:nowrap;text-shadow:0 4px 0 #6a1bff,0 0 14px #0008;background:#ffd23f;color:#5a3b00;border:4px solid #fff;border-radius:30px;padding:2px 22px;text-shadow:none}
.cm-pop{left:50%;top:55%;width:60px;height:60px;margin:-30px 0 0 -30px;border-radius:50%;border:8px solid #fff;box-shadow:0 0 30px #ffd23f;animation:cmpop .7s ease-out forwards}
@keyframes cmpop{from{transform:scale(.4);opacity:1}to{transform:scale(7);opacity:0}}
.cm-item{right:max(18px,env(safe-area-inset-right));bottom:150px;width:110px;height:110px;font-size:54px;background:rgba(255,210,63,.4);pointer-events:auto}
.arc-ov canvas.cm-map{position:absolute;inset:auto;left:max(14px,env(safe-area-inset-left));top:110px;width:150px;height:150px;border-radius:20px;background:#0006;border:3px solid #fff}
.arc-ov canvas.cm-mini{position:relative;inset:auto;width:100%;height:80px;background:#0003;border-radius:12px}
.cm-res{left:50%;top:50%;transform:translate(-50%,-50%);width:min(620px,92vw);background:rgba(20,10,60,.92);border:5px solid #fff;border-radius:32px;padding:22px;text-align:center;pointer-events:auto;display:flex;flex-direction:column;gap:10px}
.cm-res h1{margin:0;font-size:52px;text-shadow:0 4px 0 #6a1bff}
.cm-res ol{margin:0;padding:0;list-style:none;font-size:24px;font-weight:700;text-align:left;display:flex;flex-direction:column;gap:4px}
.cm-res li.me{color:#ffd23f}
`;
let styled = false;

const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th'];
const BOT_NAMES = ['Pip', 'Bumble', 'Zuzu', 'Mochi', 'Tango'];
const BOT_BODY = ['blueberry', 'banana', 'mint', 'tangerine', 'grape', 'bubblegum'];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = '', parent?: HTMLElement) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  parent?.appendChild(e);
  return e;
}

/** Free the GPU memory of everything under `root` (geometries, materials, textures, instanced meshes). Safe to reuse shared items later: three re-uploads them. */
function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      for (const v of Object.values(mat)) if (v && (v as THREE.Texture).isTexture) (v as THREE.Texture).dispose();
      mat.dispose();
    }
  });
}

export function drawTrackMap(canvas: HTMLCanvasElement, track: Track, dots: { x: number; z: number; c: string; r: number }[] = [], line = '#fff') {
  const g = canvas.getContext('2d')!;
  const b = bounds(track);
  const W = canvas.width;
  const H = canvas.height;
  const k = Math.min((W - 14) / (b.maxX - b.minX), (H - 14) / (b.maxZ - b.minZ));
  const tx = (x: number) => W / 2 + (x - (b.minX + b.maxX) / 2) * k;
  const ty = (z: number) => H / 2 - (z - (b.minZ + b.maxZ) / 2) * k;
  g.clearRect(0, 0, W, H);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = line;
  g.lineWidth = Math.max(4, 14 * k);
  g.beginPath();
  track.samples.forEach((s, i) => (i ? g.lineTo(tx(s.x), ty(s.z)) : g.moveTo(tx(s.x), ty(s.z))));
  g.closePath();
  g.stroke();
  const p0 = pointAt(track, 0);
  g.fillStyle = '#ff4d79';
  g.fillRect(tx(p0.x) - 5, ty(p0.z) - 5, 10, 10);
  for (const d of dots) {
    g.fillStyle = d.c;
    g.beginPath();
    g.arc(tx(d.x), ty(d.z), d.r, 0, 7);
    g.fill();
  }
}

/** `friends`: other players in the house, who take rival seats with their own avatars (the couches are still computer driven; online racing comes later, decision 0014). */
export function playCouchMobile(host: MiniHost, opts: { onClose?: () => void; friends?: () => { name: string; avatar: Avatar }[] } = {}) {
  if (!styled) {
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
    styled = true;
  }
  const ov = openOverlay(host, { onClose: opts.onClose });
  const root = ov.root;
  const me = loadAvatar();
  const sound = createSound();
  const unlock = () => sound.unlock();
  root.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
  ov.cleanup(() => { window.removeEventListener('keydown', unlock, true); sound.close(); });
  const muteBtn = el('button', 'cm-mute', '', root);
  muteBtn.type = 'button';
  ov.cleanup(soundButton(muteBtn as HTMLButtonElement));
  let save: Save = loadSave(localStorage);
  const persist = (s: Save) => { save = s; writeSave(localStorage, s); };

  // ---------- renderer shared by garage and race ----------
  const canvas = document.createElement('canvas');
  root.insertBefore(canvas, root.firstChild);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const camera = new THREE.PerspectiveCamera(60, 1.5, 0.5, 700);
  const resize = () => {
    const r = root.getBoundingClientRect();
    renderer.setSize(Math.max(320, r.width), Math.max(240, r.height), false);
    camera.aspect = Math.max(320, r.width) / Math.max(240, r.height);
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);
  ov.cleanup(() => { window.removeEventListener('resize', resize); renderer.dispose(); canvas.remove(); });

  const ui = el('div', 'cm-ui', '', root);
  ov.cleanup(() => ui.remove());

  type Mode3 = 'garage' | 'setup' | 'race' | 'results';
  let screen: Mode3 = 'garage';
  let scene = new THREE.Scene();
  let raf = 0;
  let stopLoop: (() => void) | null = null;
  let raceScene: THREE.Scene | null = null;
  const clearUi = () => { ui.innerHTML = ''; };

  // ---------- garage scene (turntable) ----------
  const garage = new THREE.Scene();
  garage.background = new THREE.Color('#2a1d6e');
  garage.add(new THREE.AmbientLight('#ffffff', 1.05));
  const gl = new THREE.DirectionalLight('#fff4d6', 1.4);
  gl.position.set(4, 8, 5);
  garage.add(gl);
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.3, 28), new THREE.MeshLambertMaterial({ color: '#ff7ac6' }));
  pad.position.y = -0.15;
  garage.add(pad);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#4a3aa8' }));
  floor.position.y = -0.31;
  garage.add(floor);
  let showModel: CouchModel | null = null;
  const refreshModel = () => {
    if (showModel) { garage.remove(showModel); disposeTree(showModel); }
    showModel = buildCouch(save.couch, save.body, save.cushion, me);
    showModel.scale.setScalar(1.35);
    garage.add(showModel);
  };

  // ---------- garage / setup screens ----------
  const coinsBadge = () => el('div', 'cm-coins', `✨ <span>${save.coins}</span>`, ui);
  const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);

  function showGarage() {
    screen = 'garage';
    clearUi();
    scene = garage;
    refreshModel();
    coinsBadge();
    const left = el('div', 'cm-panel cm-left', '<h2>Pick your couch</h2>', ui);
    for (const c of COUCHES) {
      const b = el('button', `cm-card${c.id === save.couch ? ' on' : ''}`, `${c.name}<small>${c.blurb}</small><small>Speed ${stars(c.speed)} Zip ${stars(c.accel)} Grip ${stars(c.grip)}</small>`, left);
      b.type = 'button';
      b.dataset.couch = c.id;
      b.addEventListener('click', () => { persist({ ...save, couch: c.id }); showGarage(); });
    }
    const right = el('div', 'cm-panel cm-right', '<h2>Garage</h2>', ui);
    for (const u of UPGRADES) {
      const lvl = save.levels[u.kind];
      const row = el('div', 'cm-up', `<span style="font-size:34px">${u.icon}</span><b>${u.name}<small>${u.blurb}</small><span class="cm-pips">${Array.from({ length: MAX_LEVEL }, (_, i) => `<i class="${i < lvl ? 'f' : ''}"></i>`).join('')}</span></b>`, right);
      const maxed = lvl >= MAX_LEVEL;
      const cost = upgradeCost(lvl);
      const b = makeButton(maxed ? 'MAX' : `✨${cost}`, save.coins >= cost && !maxed ? 'gold' : '', () => {
        const r = buyUpgrade(save, u.kind);
        if (r.ok) { persist(r.save); showGarage(); } else toast(r.reason === 'poor' ? 'Win some more sparkles first!' : 'Already the best!');
      });
      b.dataset.upgrade = u.kind;
      b.style.minWidth = '96px';
      b.style.padding = '0 10px';
      b.style.fontSize = '22px';
      row.appendChild(b);
    }
    const swatches = (part: 'body' | 'cushion', title: string, list: typeof BODY_COLOURS) => {
      el('div', '', `<b>${title}</b>`, right);
      const rw = el('div', 'cm-row', '', right);
      for (const c of list) {
        const unlocked = isUnlocked(save, part, c);
        const s = el('button', `cm-sw${save[part] === c.id ? ' on' : ''}`, unlocked ? '' : `✨${c.cost}`, rw);
        s.type = 'button';
        s.style.background = c.hex;
        s.title = c.name;
        s.dataset.colour = `${part}:${c.id}`;
        s.addEventListener('click', () => {
          const r = chooseColour(save, part, c.id);
          if (r.ok) { persist(r.save); showGarage(); } else toast('Not enough sparkles yet!');
        });
      }
    };
    swatches('body', 'Couch colour', BODY_COLOURS);
    swatches('cushion', 'Cushions', CUSHION_COLOURS);
    const nav = el('div', 'cm-nav', '', ui);
    nav.appendChild(makeButton('Pick a track ▶', 'gold', showSetup));
  }

  const trackCache = new Map<string, Track>();
  const trackOf = (id: string) => { let t = trackCache.get(id); if (!t) trackCache.set(id, (t = buildTrack(trackById(id)))); return t; };

  function showSetup() {
    screen = 'setup';
    clearUi();
    scene = garage;
    coinsBadge();
    const left = el('div', 'cm-panel cm-left', '<h2>Choose a track</h2>', ui);
    for (const def of TRACKS) {
      const b = el('button', `cm-card${def.id === save.track ? ' on' : ''}`, `${def.name}<small>${def.blurb}</small>`, left);
      b.type = 'button';
      b.dataset.track = def.id;
      const map = el('canvas', 'cm-mini', '', b);
      map.width = 300; map.height = 110;
      drawTrackMap(map, trackOf(def.id), [], def.id === save.track ? '#5a3b00' : '#fff');
      const best = save.bests[def.id];
      if (best) el('small', '', `Best time ${(best / 1000).toFixed(1)}s`, b);
      b.addEventListener('click', () => { persist({ ...save, track: def.id }); showSetup(); });
    }
    const right = el('div', 'cm-panel cm-right', '<h2>How to play</h2>', ui);
    const choose = <T extends string>(items: [T, string, string][], cur: T, set: (v: T) => void, attr: string) => {
      const row = el('div', 'cm-row', '', right);
      for (const [v, name, sub] of items) {
        const b = el('button', `cm-card${v === cur ? ' on' : ''}`, `${name}<small>${sub}</small>`, row);
        b.type = 'button';
        b.dataset[attr] = v;
        b.addEventListener('click', () => { set(v); showSetup(); });
      }
    };
    choose<Mode>([['race', '🏁 Race', '3 laps'], ['trial', '⏱️ Time Trial', 'beat your best'], ['party', '🎉 Party', 'power-ups everywhere']], save.mode, (v) => persist({ ...save, mode: v }), 'mode');
    choose<Difficulty>([['easy', '🌈 Easy', 'auto-go'], ['normal', '🔥 Normal', 'you steer & go']], save.difficulty, (v) => persist({ ...save, difficulty: v }), 'diff');
    el('p', '', save.mode === 'party' ? 'Item boxes are everywhere! Fire jelly, drop oil, zoom!' : save.mode === 'trial' ? 'No power-ups. Just you, the clock and your couch.' : 'Grab ? boxes for power-ups. Press Space or the ⭐ button!', right).style.cssText = 'margin:0;font-size:18px';
    const have = save.mode === 'trial' ? [] : pocket();
    if (have.length) el('p', '', pocketLine(have), right).style.cssText = 'margin:0;font-size:18px;font-weight:900;color:#ffd23f';
    const nav = el('div', 'cm-nav', '', ui);
    nav.appendChild(makeButton('◀ Garage', '', showGarage));
    const go = makeButton('GO! 🏁', 'pink', () => startRace());
    go.dataset.go = '1';
    nav.appendChild(go);
  }

  // ---------- toast ----------
  let toastEl: HTMLElement | null = null;
  let toastTimer = 0;
  function toast(msg: string) {
    toastEl?.remove();
    toastEl = el('div', 'cm-toast', msg, ui);
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl?.remove(), 1800);
  }
  ov.cleanup(() => clearTimeout(toastTimer));

  // ---------- race ----------
  function startRace() {
    screen = 'race';
    clearUi();
    const track = trackOf(save.track);
    const stats = statsFor(save.couch, save.levels);
    const riderOf = new Map<string, Avatar>([['me', me]]);
    const setups: RacerSetup[] = [{ id: 'me', name: me.name || 'You', human: true, couch: save.couch, body: save.body, cushion: save.cushion, stats, skill: 1 }];
    for (let i = 0; i < (save.mode === 'trial' ? 0 : 5); i++) {
      const couch = COUCHES[(i + 1) % COUCHES.length].id;
      let body = BOT_BODY[i % BOT_BODY.length];
      if (body === save.body) body = BOT_BODY[(i + 3) % BOT_BODY.length];
      const fr = opts.friends?.()[i];
      riderOf.set(`ai${i}`, fr ? fr.avatar : riderAvatar(i + 11, BOT_NAMES[i]));
      setups.push({ id: `ai${i}`, name: fr?.name || BOT_NAMES[i], human: false, couch, body, cushion: CUSHION_COLOURS[(i + 2) % CUSHION_COLOURS.length].id, stats: statsFor(couch, { engine: 0, tires: 0, boost: 0 }), skill: 0.97 + i * 0.012 });
    }
    const state: RaceState = createRace(track, { mode: save.mode, difficulty: save.difficulty, laps: 3, seed: (Date.now() & 0x7fffffff) | 1 }, setups);
    const ate = save.mode === 'trial' ? [] : spend(); // snacks wait for a race that has power-ups
    useSnacks(state, 'me', ate);
    if (ate.length) toast(spendLine(ate));

    // world
    const world: World = buildWorld(track);
    const rs = new THREE.Scene();
    rs.background = world.sky;
    rs.fog = new THREE.Fog(world.fog, 110, 380);
    rs.add(new THREE.AmbientLight('#ffffff', 1.0));
    const sun = new THREE.DirectionalLight('#fff4d6', 1.3);
    sun.position.set(60, 120, 40);
    rs.add(sun);
    rs.add(world.group);
    scene = rs;
    raceScene = rs;

    const models = new Map<string, CouchModel>();
    for (const r of state.racers) {
      const m = buildCouch(r.couch, r.body, r.cushion, riderOf.get(r.id));
      models.set(r.id, m);
      rs.add(m);
    }
    const boxGeo = new THREE.BoxGeometry(1.0, 1.0, 1.0);
    const boxMat = new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.8 });
    const boxEdge = new THREE.MeshBasicMaterial({ color: '#ff4d79', wireframe: true });
    const boxMeshes = state.boxes.map(() => {
      const m = new THREE.Mesh(boxGeo, boxMat);
      const cage = new THREE.Mesh(boxGeo, boxEdge);
      cage.scale.setScalar(1.25);
      m.add(cage);
      rs.add(m);
      world.boxMeshes.push(m);
      return m;
    });
    const slickGeo = new THREE.CircleGeometry(1.9, 16).rotateX(-Math.PI / 2);
    const slickMat = new THREE.MeshBasicMaterial({ color: '#1a1030' });
    const splatGeo = new THREE.SphereGeometry(0.9, 10, 8);
    const splatMat = new THREE.MeshBasicMaterial({ color: '#ff3d7f' });
    const hazardPool = new Map<number, THREE.Mesh>();
    const projPool = new Map<number, THREE.Mesh>();

    // HUD
    const hud = el('div', 'cm-hud', '', ui);
    const big = el('div', 'cm-big', '3', hud);
    const stat = el('div', 'cm-stat', '', hud);
    const map = el('canvas', 'cm-map', '', hud) as HTMLCanvasElement;
    map.width = 150; map.height = 150;
    const itemBtn = el('button', 'arc-hold cm-item', '', hud);
    itemBtn.type = 'button';
    const auto = save.difficulty === 'easy';
    const touchy = inputMode() === 'touch';
    const mkCtl = (txt: string, side: 'l' | 'r', off: number, set: (d: boolean) => void) => {
      const b = el('button', 'arc-hold cm-ctl', txt, hud);
      b.style[side === 'l' ? 'left' : 'right'] = `${off}px`;
      holdable(b, set);
      return b;
    };
    const held = { left: false, right: false, gas: false, brake: false, item: false };
    // steering wheel (touch): the wheel's angle comes from the thumb's swing round the wheel centre
    const wheel = { angle: 0, down: false, id: -1, prev: null as number | null };
    let kbSteer = 0;
    let wheelEl: HTMLElement | null = null;
    let wheelSvg: SVGElement | null = null;
    if (touchy) {
      wheelEl = el('div', 'cm-wheel', '', hud);
      wheelEl.dataset.ctl = 'wheel';
      wheelEl.innerHTML = `<svg viewBox="-100 -100 200 200"><circle r="86" fill="none" stroke="#2a1a6e" stroke-width="22"/><circle r="86" fill="none" stroke="#ffd23f" stroke-width="14"/><g stroke="#2a1a6e" stroke-width="14" stroke-linecap="round"><line x1="-82" y1="0" x2="82" y2="0"/><line x1="0" y1="0" x2="0" y2="82"/></g><g stroke="#ff4d79" stroke-width="7" stroke-linecap="round"><line x1="-80" y1="0" x2="80" y2="0"/><line x1="0" y1="0" x2="0" y2="80"/></g><circle r="26" fill="#6a1bff" stroke="#fff" stroke-width="5"/><path d="M0 -86 L0 -62" stroke="#fff" stroke-width="10" stroke-linecap="round"/><text y="9" text-anchor="middle" font-size="26">🛋️</text></svg>`;
      wheelSvg = wheelEl.querySelector('svg');
      const release = (e: PointerEvent) => { if (e.pointerId === wheel.id) { wheel.down = false; wheel.id = -1; wheel.prev = null; } };
      const rel = (e: PointerEvent) => { const r = wheelEl!.getBoundingClientRect(); return [e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)] as const; };
      wheelEl.addEventListener('pointerdown', (e) => {
        if (wheel.down) return;
        e.preventDefault();
        const [dx, dy] = rel(e);
        wheel.down = true; wheel.id = e.pointerId;
        // the reference angle is the first thumb position outside the dead radius (a centre grab cannot snap the wheel)
        wheel.prev = wheelDrag({ angle: wheel.angle, prev: null }, dx, dy).prev;
        try { wheelEl!.setPointerCapture(e.pointerId); } catch {
          // no capture: still hear the lift/cancel anywhere, so the wheel can never stick held
          const off = (ev: PointerEvent) => { if (ev.pointerId !== e.pointerId) return; window.removeEventListener('pointerup', off); window.removeEventListener('pointercancel', off); release(ev); };
          window.addEventListener('pointerup', off);
          window.addEventListener('pointercancel', off);
        }
      });
      wheelEl.addEventListener('pointermove', (e) => {
        if (!wheel.down || e.pointerId !== wheel.id) return;
        const [dx, dy] = rel(e);
        const n = wheelDrag({ angle: wheel.angle, prev: wheel.prev }, dx, dy);
        wheel.angle = n.angle; wheel.prev = n.prev;
      });
      wheelEl.addEventListener('pointerup', release);
      wheelEl.addEventListener('pointercancel', release);
      wheelEl.addEventListener('lostpointercapture', release);
      wheelEl.addEventListener('contextmenu', (e) => e.preventDefault());
    } else {
      mkCtl('◀', 'l', 14, (d) => (held.left = d)).dataset.ctl = 'left';
      mkCtl('▶', 'l', 140, (d) => (held.right = d)).dataset.ctl = 'right';
    }
    const guideEl = el('div', 'cm-guide', '', hud);
    guideEl.innerHTML = `<svg viewBox="-50 -50 100 100"><path d="M0 -44 L38 4 L14 4 L14 42 L-14 42 L-14 4 L-38 4 Z" fill="#ffd23f" stroke="#fff" stroke-width="7" stroke-linejoin="round"/></svg><b></b>`;
    const guideArrow = guideEl.querySelector('svg') as SVGElement;
    const guideLabel = guideEl.querySelector('b') as HTMLElement;
    let guide = newGuide();
    let shownHint: Hint = 'none';
    mkCtl('🛑', 'r', 14, (d) => (held.brake = d)).dataset.ctl = 'brake';
    if (!auto) mkCtl('GO', 'r', 140, (d) => (held.gas = d)).dataset.ctl = 'gas';
    holdable(itemBtn, (d) => (held.item = d));
    const keys = new Set<string>();
    const kd = (e: KeyboardEvent) => { if (/^(Arrow|Key|Space)/.test(e.code)) { e.preventDefault(); keys.add(e.code); } };
    const ku = (e: KeyboardEvent) => keys.delete(e.code);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);

    const readInput = (): KartInput => {
      const k = (...c: string[]) => c.some((x) => keys.has(x));
      const brake = held.brake || k('ArrowDown', 'KeyS');
      const gas = held.gas || k('ArrowUp', 'KeyW') || (auto && !brake);
      // analogue: the wheel (touch) or the ramped keys; whichever is turned further wins
      const wheelSteer = wheelToSteer(wheel.angle);
      const player = Math.abs(wheelSteer) >= Math.abs(kbSteer) ? wheelSteer : kbSteer;
      let steer = player;
      let throttle = gas ? 1 : 0;
      if (auto) {
        // Easy: the racing-line driver steers when you are not (and lifts in tight bends); any steering you do wins
        const help = assistInput(state, track, playerOf());
        steer = blendAssist(player, help.steer);
        if (!brake) throttle = help.throttle;
      }
      return { steer, throttle, brake: brake ? 1 : 0, item: held.item || k('Space') };
    };

    let leftover = 0;
    let last = performance.now();
    let camH = state.racers[0].h;
    let wheelSpin = 0;
    const prevH = new Map<string, number>();
    let finishedShown = false;
    let lastCount = 99;
    let frame = 0;
    const playerOf = () => state.racers.find((r) => r.id === 'me')!;
    const camPos = new THREE.Vector3();
    camera.position.set(0, 6, -10);

    if (import.meta.env.DEV) Object.assign(window, { __couch: { state, track, save: () => save, held, keys, sound, renderer, wheel, steerNow: () => (Math.abs(wheelToSteer(wheel.angle)) >= Math.abs(kbSteer) ? wheelToSteer(wheel.angle) : kbSteer) } });

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      frame++;
      // wheel: springs back when let go; keys ramp rather than snap
      if (!wheel.down) wheel.angle = springBack(wheel.angle, dt);
      if (wheelSvg) wheelSvg.style.transform = `rotate(${(wheel.angle * 180 / Math.PI).toFixed(1)}deg)`;
      const kdir = (held.right || keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (held.left || keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
      kbSteer = rampSteer(kbSteer, kdir, dt);
      if (state.phase !== 'done') {
        const mine = readInput();
        const step = stepFixed(state, track, leftover, dt, () => {
          const inputs: Record<string, KartInput> = {};
          for (const r of state.racers) inputs[r.id] = r.human ? mine : aiDrive(state, track, r, TICK);
          return inputs;
        });
        leftover = step.leftover;
        // events from every tick that ran this frame, and none at all when no tick ran (no double plays, none lost)
        for (const e of step.events) {
          if (e.id === 'me') {
            if (e.type === 'pickup') sound.pickup();
            else if (e.type === 'hit') sound.splat();
            else if (e.type === 'use' && e.item === 'boost') sound.boost();
            else if (e.type === 'finish') sound.fanfare(e.place <= 3);
            if (e.type === 'pickup') toast(`${ITEM_INFO[e.item].icon} ${ITEM_INFO[e.item].name}!`);
            else if (e.type === 'hit') toast(e.how === 'pop' ? '🫧 Bubble saved you!' : '😵 Splat! Wheeee!');
            else if (e.type === 'lap') toast(`Lap ${e.lap}!`);
            else if (e.type === 'finish') toast('🏁 You finished!');
            else if (e.type === 'respawn') {
              guide = newGuide(); camH = playerOf().h;
              el('div', 'cm-pop', '', hud).addEventListener('animationend', (ev) => (ev.target as HTMLElement).remove());
              toast('✨ Pop! Back on the road'); sound.pickup();
            }
          } else if (e.type === 'hit' && e.by === 'me') toast('🎯 You got ' + (state.racers.find((r) => r.id === e.id)?.name ?? 'them') + '!');
        }
      }
      const me = playerOf();
      // couches
      wheelSpin += dt;
      for (const r of state.racers) {
        const m = models.get(r.id)!;
        m.position.set(r.x, 0, r.z);
        m.rotation.y = r.h;
        const sp = Math.hypot(r.vx, r.vz);
        m.userData.spinner.rotation.y = r.spin > 0 ? (1 - r.spin / 1.3) * Math.PI * 4 : 0;
        m.userData.spinner.position.y = r.spin > 0 ? Math.sin((1 - r.spin / 1.3) * Math.PI) * 0.5 : 0;
        for (const w of m.userData.wheels) w.rotation.x += sp * dt * 2.5;
        m.userData.bubble.visible = r.shield > 0;
        const rd = m.userData.rider;
        if (rd) {
          const dh = (r.h - (prevH.get(r.id) ?? r.h)) / Math.max(dt, 1e-3);
          prevH.set(r.id, r.h);
          const lean = Math.max(-0.35, Math.min(0.35, -dh * 0.16));
          rd.body.rotation.z += (lean - rd.body.rotation.z) * Math.min(1, 8 * dt);
          pose(rd, r.boost > 0 || r.finished ? 'cheer' : 'drive', rd.body.rotation.z);
        }
      }
      state.boxes.forEach((b, i) => { boxMeshes[i].visible = b.cool <= 0; boxMeshes[i].position.x = b.x; boxMeshes[i].position.z = b.z; });
      world.update(now / 1000);
      const liveH = new Set<number>();
      for (const h of state.hazards) {
        liveH.add(h.id);
        let m = hazardPool.get(h.id);
        if (!m) { m = new THREE.Mesh(slickGeo, slickMat); m.position.y = 0.09; rs.add(m); hazardPool.set(h.id, m); }
        m.position.x = h.x; m.position.z = h.z;
      }
      for (const [id, m] of hazardPool) if (!liveH.has(id)) { rs.remove(m); hazardPool.delete(id); }
      const liveP = new Set<number>();
      for (const p of state.projectiles) {
        liveP.add(p.id);
        let m = projPool.get(p.id);
        if (!m) { m = new THREE.Mesh(splatGeo, splatMat); rs.add(m); projPool.set(p.id, m); }
        m.position.set(p.x, 1, p.z);
      }
      for (const [id, m] of projPool) if (!liveP.has(id)) { rs.remove(m); projPool.delete(id); }

      // chase camera
      const sp = Math.hypot(me.vx, me.vz);
      const d = Math.atan2(Math.sin(me.h - camH), Math.cos(me.h - camH));
      camH += d * Math.min(1, 4 * dt);
      const back = 6.6 + sp * 0.05;
      camPos.set(me.x - Math.sin(camH) * back, 4.5, me.z - Math.cos(camH) * back);
      camera.position.lerp(camPos, Math.min(1, 12 * dt));
      camera.lookAt(me.x + Math.sin(camH) * 7, 1.1, me.z + Math.cos(camH) * 7);
      const fov = 62 + (me.boost > 0 ? 12 : 0);
      if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * Math.min(1, 6 * dt); camera.updateProjectionMatrix(); }

      // "where do I go?" arrow, and (Easy) a gentle pop back onto the road after a long stay on the grass
      if (state.phase === 'racing' && !me.finished) {
        guide = stepGuide(guide, track, me, me.onRoad, dt);
      } else guide = newGuide();
      const hint = hintFor(guide);
      if (hint !== shownHint) { shownHint = hint; if (hint !== 'none') guideLabel.textContent = HINT_TEXT[hint]; guideEl.classList.toggle('on', hint !== 'none'); }
      if (hint !== 'none') guideArrow.style.transform = `rotate(${(arrowAngle(track, me.x, me.z, camH, me.hint) * 180 / Math.PI).toFixed(1)}deg)`;
      guideEl.dataset.hint = hint;

      // sound: engine by speed, countdown beeps
      sound.engine(sp / me.stats.topSpeed, me.boost > 0);
      if (state.phase === 'countdown') {
        const c = Math.ceil(state.countdown - 0.2);
        if (c !== lastCount && c >= 1 && c <= 3) { sound.beep(false); lastCount = c; }
      } else if (lastCount !== 0) { sound.beep(true); lastCount = 0; }
      // HUD
      if (state.phase === 'countdown') big.textContent = state.countdown > 0.4 ? String(Math.ceil(state.countdown - 0.2)) : 'GO!';
      else big.textContent = state.time < 1.2 ? 'GO!' : '';
      if (frame % 3 === 0) {
        const lap = Math.min(state.laps, me.lap + 1);
        stat.innerHTML = `${ORD[me.place]}<small>of ${state.racers.length}</small><small>Lap ${lap}/${state.laps}</small><small>${Math.max(0, state.time).toFixed(1)}s</small>`;
        itemBtn.textContent = me.item ? ITEM_INFO[me.item].icon : '⭐';
        itemBtn.style.opacity = me.item ? '1' : '0.45';
        if (frame % 6 === 0) drawTrackMap(map, track, state.racers.map((r) => ({ x: r.x, z: r.z, c: r.id === 'me' ? '#ffd23f' : '#ff7ac6', r: r.id === 'me' ? 6 : 4 })));
      }
      renderer.render(scene, camera);

      if (state.phase === 'done' && !finishedShown) {
        finishedShown = true;
        window.setTimeout(() => { if (ov.isOpen()) showResults(state, track); }, 900);
      }
    };
    raf = requestAnimationFrame(loop);
    stopLoop = () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      raf = 0;
      sound.idle();
      scene = garage;
      if (raceScene) { disposeTree(raceScene); raceScene = null; }
    };
  }

  function showResults(state: RaceState, track: Track) {
    stopLoop?.();
    stopLoop = null;
    screen = 'results';
    sound.idle();
    const res = results(state);
    const me = res.find((r) => r.human)!;
    const rec = recordRace(save, { trackId: track.def.id, mode: state.mode, difficulty: state.difficulty, place: me.place, racers: res.length, hits: me.hits, finished: me.finished, timeMs: Math.round(me.time * 1000) });
    const { coins, newBest } = rec;
    persist(rec.save);
    clearUi();
    const card = el('div', 'cm-res', `<h1>${me.place === 1 ? '🏆 You won!' : me.place <= 3 ? `🎉 ${ORD[me.place]} place!` : `${ORD[me.place]} place`}</h1>
      <div style="font-size:32px;font-weight:900;color:#ffd23f" data-coins="${coins}">+${coins} ✨ sparkles${newBest ? ' · new best time!' : ''}</div>
      <ol>${res.map((r) => `<li class="${r.human ? 'me' : ''}">${ORD[r.place]} ${r.name}${r.finished ? ` · ${r.time.toFixed(1)}s` : ''}</li>`).join('')}</ol>`, ui);
    const row = el('div', 'cm-row', '', card);
    row.style.justifyContent = 'center';
    row.appendChild(makeButton('Race again', 'pink', () => startRace()));
    row.appendChild(makeButton('🔧 Garage', 'gold', showGarage));
  }

  // garage turntable loop (also renders the setup backdrop)
  let gt = 0;
  const idle = (now: number) => {
    gt = requestAnimationFrame(idle);
    if (screen === 'garage' || screen === 'setup' || screen === 'results') {
      if (showModel) showModel.rotation.y = now / 1400;
      camera.position.set(0, 3.4, 8.6);
      camera.lookAt(0, 1.2, 0);
      if (camera.fov !== 60) { camera.fov = 60; camera.updateProjectionMatrix(); }
      renderer.render(garage, camera);
    }
  };
  gt = requestAnimationFrame(idle);
  ov.cleanup(() => { cancelAnimationFrame(gt); stopLoop?.(); disposeTree(garage); });

  showGarage();
  return ov;
}
