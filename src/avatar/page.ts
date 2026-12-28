/**
 * Avatar page (/avatar): a spinning 3D model of you, the matching 2D stick figure,
 * and big buttons to change hair, face, clothes and hats. Saves as you go.
 */
import './avatar.css';
import * as THREE from 'three';
import rough from 'roughjs';
import { BOTTOM, COLORS, EYES, HAIR, HAT, MOUTH, SKIN, TOP, cleanAvatar, cleanName, clearLooksFor, type Avatar } from './avatar';
import { buildAvatar3D, disposeAvatar3D } from './avatar3d';
import { loadAvatar, saveAvatar } from './store';
import { calm } from '../calm';
import { drawAvatar2D, AVATAR_W, AVATAR_H } from '../art/avatar2d';

let me: Avatar = loadAvatar();
const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;

// ---------- choices ----------

type Option<K extends keyof Avatar> = { key: K; title: string; values: readonly Avatar[K][]; labels: Record<string, string>; note?: (a: Avatar) => string | undefined };
type ColorRow = { key: keyof Avatar; title: string; colors: readonly string[] };
type Section = { emoji: string; tab: string; rows: (Option<any> | ColorRow)[] };

const SECTIONS: Section[] = [
  {
    emoji: '💇', tab: 'Hair', rows: [
      { key: 'hair', title: 'Hairstyle', values: HAIR, labels: { short: 'Short', long: 'Long', pigtails: 'Pigtails', bun: 'Bun', curly: 'Curly', spiky: 'Spiky', none: 'No hair' } },
      { key: 'hairColor', title: 'Hair color', colors: COLORS },
    ],
  },
  {
    emoji: '😊', tab: 'Face', rows: [
      { key: 'eyes', title: 'Eyes', values: EYES, labels: { dots: 'Dots', big: 'Big', happy: 'Happy', sleepy: 'Sleepy', wink: 'Wink' } },
      { key: 'mouth', title: 'Mouth', values: MOUTH, labels: { smile: 'Smile', grin: 'Grin', open: 'Wow', tongue: 'Silly' } },
      { key: 'skin', title: 'Skin', colors: SKIN },
    ],
  },
  {
    emoji: '👕', tab: 'Top', rows: [
      { key: 'top', title: 'Top', values: TOP, labels: { tshirt: 'T-shirt', stripes: 'Stripes', hoodie: 'Hoodie', dress: 'Dress' } },
      { key: 'topColor', title: 'Top color', colors: COLORS },
    ],
  },
  {
    emoji: '👖', tab: 'Pants', rows: [
      { key: 'bottom', title: 'Pants', values: BOTTOM, labels: { pants: 'Pants', shorts: 'Shorts', skirt: 'Skirt', jeans: 'Jeans', stripy: 'Stripy', leggings: 'Leggings', overalls: 'Overalls' }, note: (a) => (a.top === 'dress' ? 'Your dress covers this. Pick a different top to see it.' : undefined) },
      { key: 'bottomColor', title: 'Pants color', colors: COLORS },
      { key: 'shoeColor', title: 'Shoes color', colors: COLORS },
    ],
  },
  {
    emoji: '🎩', tab: 'Hats', rows: [
      { key: 'hat', title: 'Hat', values: HAT, labels: { none: 'No hat', cap: 'Cap', crown: 'Crown', bow: 'Bow', flower: 'Flower' } },
      { key: 'hatColor', title: 'Hat color', colors: COLORS },
    ],
  },
];
let tab = 0;

function update(change: Partial<Avatar>) {
  me = cleanAvatar({ ...me, ...clearLooksFor(change) });
  saveAvatar(me);
  refreshModel();
  drawFlat($<HTMLCanvasElement>('#flat'), me);
  renderOptions();
}

// ---------- 2D previews ----------

function drawFlat(canvas: HTMLCanvasElement, a: Avatar) {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawAvatar2D(rough.canvas(canvas), ctx, a, 0);
}

function miniPreview(a: Avatar) {
  const c = document.createElement('canvas');
  c.width = AVATAR_W;
  c.height = AVATAR_H;
  drawFlat(c, a);
  return c;
}

// ---------- panel ----------

function renderTabs() {
  const nav = $('#tabs');
  nav.replaceChildren(...SECTIONS.map((s, i) => {
    const b = document.createElement('button');
    b.role = 'tab';
    b.setAttribute('aria-selected', String(i === tab));
    b.innerHTML = `<span>${s.emoji}</span>${s.tab}`;
    b.onclick = () => { tab = i; renderTabs(); renderOptions(); };
    return b;
  }));
}

function renderOptions() {
  const box = $('#options');
  const scroll = box.scrollTop;
  box.replaceChildren();
  for (const row of SECTIONS[tab].rows) {
    const h = document.createElement('h2');
    h.textContent = row.title;
    box.append(h);
    if ('colors' in row) {
      const wrap = document.createElement('div');
      wrap.className = 'swatches';
      for (const col of row.colors) {
        const b = document.createElement('button');
        b.className = 'swatch';
        b.style.background = col;
        b.setAttribute('aria-label', `${row.title} ${col}`);
        b.setAttribute('aria-pressed', String(me[row.key] === col));
        b.onclick = () => update({ [row.key]: col });
        wrap.append(b);
      }
      box.append(wrap);
    } else {
      const note = row.note?.(me);
      if (note) {
        const p = document.createElement('p');
        p.className = 'note';
        p.textContent = note;
        box.append(p);
      }
      const wrap = document.createElement('div');
      wrap.className = 'grid';
      for (const v of row.values) {
        const b = document.createElement('button');
        b.className = 'choice';
        b.setAttribute('aria-pressed', String(me[row.key as keyof Avatar] === v));
        // Each button shows YOU wearing that choice.
        b.append(miniPreview(cleanAvatar({ ...me, ...clearLooksFor({ [row.key]: v }) })), Object.assign(document.createElement('span'), { textContent: row.labels[v] }));
        b.onclick = () => update({ [row.key]: v });
        wrap.append(b);
      }
      box.append(wrap);
    }
  }
  box.scrollTop = scroll;
}

const nameInput = $<HTMLInputElement>('#name');
nameInput.value = me.name;
nameInput.oninput = () => {
  me = cleanAvatar({ ...me, name: cleanName(nameInput.value) });
  saveAvatar(me);
};

const calmBtn = $<HTMLButtonElement>('#calm');
const paintCalm = () => calmBtn.setAttribute('aria-pressed', String(calm.on()));
paintCalm();
calmBtn.onclick = () => { calm.set(!calm.on()); paintCalm(); };

// ---------- 3D stage ----------

const host = $('#three');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
host.append(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
camera.position.set(0, 1.1, 5);
camera.lookAt(0, 0.85, 0);
scene.add(new THREE.AmbientLight(0xffffff, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.8);
sun.position.set(2, 4, 3);
scene.add(sun);
const floor = new THREE.Mesh(new THREE.CircleGeometry(0.9, 40), new THREE.MeshBasicMaterial({ color: 0xece3c8 }));
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

const turntable = new THREE.Group();
scene.add(turntable);
let model: THREE.Group | undefined;
function refreshModel() {
  if (model) { turntable.remove(model); disposeAvatar3D(model); }
  model = buildAvatar3D(me);
  turntable.add(model);
}

function resize() {
  const { clientWidth: w, clientHeight: h } = host;
  renderer.setSize(w, h, false);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(host);

// spin slowly; drag to spin yourself
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let dragging = false, lastX = 0, spinVel = still ? 0 : 0.6, resumeAt = 0;
host.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; host.setPointerCapture(e.pointerId); });
host.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  lastX = e.clientX;
  turntable.rotation.y += dx * 0.012;
  spinVel = dx * 0.6;
});
const endDrag = () => { dragging = false; resumeAt = performance.now() + 1500; };
host.addEventListener('pointerup', endDrag);
host.addEventListener('pointercancel', endDrag);

let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!dragging) {
    const cruise = still ? 0 : 0.6;
    if (now > resumeAt) spinVel += (cruise - spinVel) * Math.min(1, dt * 2);
    turntable.rotation.y += spinVel * dt;
  }
  // a little idle bounce and wave
  if (model && !still) {
    model.position.y = Math.abs(Math.sin(now / 500)) * 0.03;
    const arm = model.getObjectByName('armR');
    if (arm) arm.rotation.z = 0.12 + Math.max(0, Math.sin(now / 900)) * 0.5;
  }
  renderer.render(scene, camera);
});

// ---------- go ----------

$('#done').addEventListener('click', () => saveAvatar(me));
refreshModel();
drawFlat($<HTMLCanvasElement>('#flat'), me);
renderTabs();
renderOptions();
resize();

// Handy for debugging in the browser console.
if (import.meta.env.DEV) Object.assign(window, { turntable });
