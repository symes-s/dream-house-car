import rough from 'roughjs';
import { makeButton, openOverlay, type MiniHost } from '../three/minigames/overlay';
import { drawIcon } from '../art/car';
import { ICON_NAMES, cellColor, iconFor, type Icon } from '../art/car-model.ts';
import { design, fetchDesign, type Room } from '../game-config';
import { MAX_ROOMS_PER_FLOOR, floorLabel, floorOf, roomHeight } from '../three/floors.ts';
import { realRoomKey } from '../rooms-known.ts';
import { SIZES, applyEdits, canBe, canBox, cleanRoomName, freshId, houseSig, nameTaken, onFloor, type Edit, type House, type Size } from './edits.ts';
import { hasDraft, openRoomSheet } from '../inside/sheet';
import { boxToRoom, dropAt, layoutPaper, roomAt, type Drop, type Paper, type Rect } from './paper.ts';

/**
 * The blueprint sheet (decision 0020): sit at the desk and the view becomes a flat piece of paper.
 * Drag rooms, draw a box for a new one, then "Build it!". Nothing changes in the house before that.
 */

const CSS = `
.bp-ov{background:#184a86}
.bp-bar{position:absolute;z-index:12;left:max(14px,env(safe-area-inset-left));right:max(14px,env(safe-area-inset-right));display:flex;gap:12px;align-items:center}
.bp-top{top:max(14px,env(safe-area-inset-top));padding-left:180px;justify-content:flex-end}
.bp-title{flex:1;min-width:0;text-align:left;line-height:1.15}
.bp-title b{display:block;font-size:30px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bp-title span{font-size:18px;opacity:.9;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bp-low{bottom:max(14px,env(safe-area-inset-bottom));height:80px}
.bp-low .bp-title{padding-left:6px}
.bp-ov .arc-btn{min-width:80px;padding:0 20px;font-size:24px;white-space:nowrap}
.bp-ov .arc-btn:disabled{opacity:.35;cursor:default}
.bp-ov .arc-btn:focus-visible,.bp-ov .arc-leave:focus-visible{outline:5px solid #ffd23f;outline-offset:3px}
.bp-scroll{position:absolute;z-index:12;right:max(14px,env(safe-area-inset-right));display:none;flex-direction:column;gap:12px;top:120px}
.bp-scroll.on{display:flex}
.bp-card{background:#fffdf5;color:#26324f;border-radius:28px;padding:26px 30px;max-width:min(860px,94vw);max-height:94vh;overflow:auto;text-align:center;box-shadow:0 14px 50px rgba(0,0,0,.45);touch-action:pan-y}
.bp-card h2{margin:0 0 10px;font-size:34px}
.bp-card p{margin:10px 0;font-size:22px;line-height:1.35}
.bp-card input{width:100%;height:80px;border-radius:24px;border:4px solid #9bb8dd;padding:0 24px;font-size:32px;font-family:inherit;color:#26324f;background:#fff;user-select:text;-webkit-user-select:text}
.bp-icons{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin:16px 0}
.bp-icons button{width:104px;height:104px;border-radius:24px;border:5px solid #cfdcee;background:#fff;padding:0;cursor:pointer;touch-action:manipulation}
.bp-icons button[aria-pressed=true]{border-color:#ffb300;background:#fff3cf}
.bp-ov .bp-icons canvas{position:static;inset:auto;width:80px;height:80px;pointer-events:none}
.bp-row{display:flex;gap:14px;justify-content:center;flex-wrap:wrap;margin-top:16px}
.bp-say{position:absolute;z-index:14;left:50%;transform:translateX(-50%);top:112px;background:#fff3cf;color:#4a3800;border-radius:22px;padding:14px 26px;font-size:24px;font-weight:700;max-width:86vw;text-align:center;opacity:0;transition:opacity .2s;pointer-events:none}
.bp-say.on{opacity:1}
`;
let styled = false;
const FONT = '"Avenir Next Rounded","Arial Rounded MT Bold",ui-rounded,system-ui,sans-serif';
const ICON_WORDS: Record<Icon, string> = { bed: 'bed', food: 'food', pool: 'water', game: 'games', dress: 'clothes', star: 'star' };

/** Edits made and not built yet: they wait here if you get up from the desk. */
let draft: Edit[] = [];

const icons = new Map<Icon, HTMLCanvasElement>();
/** Each little picture is drawn once, so the lines do not wriggle while a room is dragged. */
function iconPicture(icon: Icon): HTMLCanvasElement {
  let c = icons.get(icon);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 160;
    const ctx = c.getContext('2d')!;
    ctx.scale(2, 2);
    drawIcon(rough.canvas(c), ctx, icon, 40, 40, 54);
    icons.set(icon, c);
  }
  return c;
}
const copyPicture = (icon: Icon) => {
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  c.getContext('2d')!.drawImage(iconPicture(icon), 0, 0);
  return c;
};

const current = (): House => ({ rooms: design.rooms, box: design.box });

export function openSheet(kit: MiniHost, opts: { by: string; toast: (msg: string) => void; /** This room is picked when the paper comes out. */ pick?: string }) {
  if (!styled) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    styled = true;
  }
  let card: HTMLElement | undefined; // an open question on top of the paper
  const closeCard = () => { card?.remove(); card = undefined; };
  const ov = openOverlay(kit, { onEscape: () => { const had = !!card; closeCard(); return had; } });
  ov.root.classList.add('bp-ov');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const div = (cls: string, parent: HTMLElement = ov.root) => { const d = document.createElement('div'); d.className = cls; parent.append(d); return d; };
  ov.root.prepend(canvas);

  let base = current();
  let edits: Edit[] = draft;
  let house = applyEdits(base, edits).house;
  let paper: Paper;
  let area: Rect = { x: 0, y: 0, w: 1, h: 1 };
  let scroll = 0;
  let selected = opts.pick;
  let building = false;
  type Drag = { id?: string; from: { x: number; y: number }; at: { x: number; y: number }; moved: boolean; pointer: number; grab: { dx: number; dy: number } };
  let drag: Drag | undefined;

  // ---------- buttons ----------
  const top = div('bp-bar bp-top');
  const title = div('bp-title', top);
  const titleB = document.createElement('b'), titleS = document.createElement('span');
  title.append(titleB, titleS);
  const undo = makeButton('↩️ Undo', '', () => { edits = edits.slice(0, -1); refresh(); });
  const build = makeButton('🔨 Build it!', 'gold', () => void send());
  top.append(undo, build);
  const low = div('bp-bar bp-low');
  const about = div('bp-title', low);
  const aboutB = document.createElement('b'), aboutS = document.createElement('span');
  about.append(aboutB, aboutS);
  const resize = (by: number) => { const r = picked(); if (r) push({ t: 'size', id: r.id, size: SIZES[SIZES.indexOf(r.size as Size) + by] }); };
  const grow = (by: number) => { const r = picked(); if (r) push({ t: 'height', id: r.id, height: roomHeight(r) + by }); };
  const narrower = makeButton('Narrower', '', () => resize(-1));
  const wider = makeButton('Wider', '', () => resize(1));
  const shorter = makeButton('Shorter', '', () => grow(-1));
  const taller = makeButton('Taller', '', () => grow(1));
  const away = makeButton('📦 Put away', 'pink', () => { const r = picked(); if (r) push({ t: 'box', id: r.id }); });
  const goIn = makeButton('🚪 Go inside', 'gold', () => {
    const r = picked();
    if (!r) return;
    if (!design.rooms.some((q) => q.id === r.id)) return say('Press Build it! first, then you can go inside.');
    ov.close();
    openRoomSheet(kit, r.id, { by: opts.by, toast: opts.toast, onClose: () => openSheet(kit, { ...opts, pick: r.id }) });
  });
  const add = makeButton('➕ New room', 'gold', () => {
    const floor = paper.rows.find((r) => onFloor(house.rooms, r.floor).length < MAX_ROOMS_PER_FLOOR)?.floor;
    if (floor === undefined) return say('Every floor is full!');
    askNewRoom({ size: 'normal', height: 1, floor, index: 99 });
  });
  const roomButtons = [narrower, wider, shorter, taller, away, goIn];
  low.append(...roomButtons, add);
  const scroller = div('bp-scroll');
  const up = makeButton('▲', '', () => { scroll++; refresh(); }), down = makeButton('▼', '', () => { scroll--; refresh(); });
  up.setAttribute('aria-label', 'Higher floors');
  down.setAttribute('aria-label', 'Lower floors');
  scroller.append(up, down);

  const sayEl = div('bp-say');
  sayEl.setAttribute('role', 'status');
  let sayTimer: ReturnType<typeof setTimeout> | undefined;
  function say(msg: string) {
    sayEl.textContent = msg;
    sayEl.classList.add('on');
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => sayEl.classList.remove('on'), 3800);
  }

  const picked = () => house.rooms.find((r) => r.id === selected);

  /** Do an edit, if the house allows it. */
  function push(e: Edit): boolean {
    const tried = applyEdits(house, [e]);
    if (tried.skipped) {
      if (e.t === 'box') say('The Blueprint Room has to stay, or nobody could change the house!');
      else if (e.t === 'move' || e.t === 'add') say(`Floor ${floorLabel(e.floor)} is full. ${MAX_ROOMS_PER_FLOOR} rooms is the most.`);
      else say('There is no space for that.');
      return false;
    }
    if (houseSig(tried.house) === houseSig(house)) return false; // put back where it was
    edits = [...edits, e];
    refresh();
    return true;
  }

  function refresh() {
    draft = edits;
    house = applyEdits(base, edits).house;
    if (selected && !house.rooms.some((r) => r.id === selected)) selected = undefined;
    paper = layoutPaper(house, area, scroll);
    scroll = Math.max(0, Math.min(paper.hidden, scroll));
    paper = layoutPaper(house, area, scroll);
    const n = edits.length;
    titleB.textContent = 'Blueprint';
    const last = design.changes[0];
    titleS.textContent = n ? `${n} ${n === 1 ? 'change' : 'changes'} on paper. Press Build it! to make it real.` : last ? `Last time: ${last.by} ${last.what}` : 'This is your house.';
    undo.disabled = !n || building;
    build.disabled = !n || building;
    build.textContent = building ? '🔨 Building…' : '🔨 Build it!';
    const r = picked();
    for (const b of roomButtons) b.style.display = r ? '' : 'none';
    add.style.display = r ? 'none' : '';
    aboutB.textContent = r ? r.name : 'Drag a room to move it';
    aboutS.textContent = r
      ? hasDraft(r.id) ? 'Your drawing inside is not built yet.' : realRoomKey(r.id, r.name) ? 'A special room. Go inside to add things!' : 'Go inside to choose what is in it!'
      : 'Draw a box on empty paper to make a new room.';
    if (r) {
      const size = SIZES.indexOf(r.size as Size), h = roomHeight(r);
      const least = size > 0 && !canBe(r, SIZES[size - 1]);
      narrower.disabled = size <= 0 || least;
      if (least) aboutS.textContent = 'Its furniture just fits, so it cannot get narrower.';
      wider.disabled = size >= SIZES.length - 1;
      shorter.disabled = h <= 1;
      taller.disabled = !!applyEdits(house, [{ t: 'height', id: r.id, height: h + 1 }]).skipped || h >= 3;
      away.disabled = !canBox(house, r.id);
    }
    scroller.classList.toggle('on', paper.hidden > 0);
    up.disabled = scroll >= paper.hidden;
    down.disabled = scroll <= 0;
    draw();
  }

  // ---------- drawing ----------
  const seed = (s: string) => { let n = 7; for (const ch of s) n = (n * 31 + ch.charCodeAt(0)) % 100000; return n + 1; };
  const chalk = { stroke: '#eaf4ff', strokeWidth: 2.5, roughness: 1.1, bowing: 0.8 };

  function drawRoom(rc: ReturnType<typeof rough.canvas>, room: Room, r: Rect, how: 'plain' | 'ghost' | 'left' | 'boxed') {
    const real = !!realRoomKey(room.id, room.name);
    ctx.save();
    ctx.globalAlpha = how === 'left' ? 0.25 : how === 'ghost' ? 0.92 : 1;
    if (how === 'ghost') { ctx.shadowColor = 'rgba(0,10,40,.55)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10; }
    const x = r.x + 4, y = r.y + 5, w = Math.max(8, r.w - 8), h = r.h - 10;
    ctx.fillStyle = cellColor(room.name);
    ctx.globalAlpha *= real ? 1 : 0.72;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.globalAlpha = how === 'left' ? 0.25 : 1;
    ctx.shadowColor = 'transparent';
    rc.rectangle(x, y, w, h, { ...chalk, seed: seed(room.id), strokeWidth: selected === room.id && how !== 'left' ? 6 : 2.5, stroke: selected === room.id ? '#ffd23f' : '#fff', ...(real ? {} : { strokeLineDash: [10, 8] }) });
    const icon = Math.min(h * 0.62, w * 0.86, 84);
    ctx.drawImage(iconPicture(iconFor(room)), x + w / 2 - icon / 2, y + (h - 22) / 2 - icon / 2, icon, icon);
    // the name, as big as fits
    ctx.fillStyle = '#1d2a4a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    let px = 18;
    do ctx.font = `800 ${px}px ${FONT}`; while (ctx.measureText(room.name).width > w - 8 && --px > 10);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.fillText(room.name, x + w / 2, y + h - 8);
    ctx.restore();
    ctx.restore();
  }

  function draw() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const W = ov.root.clientWidth, H = ov.root.clientHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = ctx.createRadialGradient(W / 2, H * 0.4, 60, W / 2, H / 2, Math.max(W, H) * 0.75);
    bg.addColorStop(0, '#2c6db8');
    bg.addColorStop(1, '#174880');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.lineWidth = 1;
    for (let i = 0; i * 22 < Math.max(W, H); i++) {
      ctx.strokeStyle = i % 5 ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.17)';
      ctx.beginPath();
      ctx.moveTo(i * 22 + 0.5, 0); ctx.lineTo(i * 22 + 0.5, H);
      ctx.moveTo(0, i * 22 + 0.5); ctx.lineTo(W, i * 22 + 0.5);
      ctx.stroke();
    }
    const rc = rough.canvas(canvas);
    const drop: Drop = drag?.id && drag.moved ? dropAt(paper, house, drag.id, drag.at.x, drag.at.y) : undefined;

    // floors
    for (const row of paper.rows) {
      const here = onFloor(house.rooms, row.floor).length;
      const empty = !paper.rooms.some((r) => r.y <= row.y + 1 && r.y + r.h >= row.y + row.h - 1);
      if (drop && drop !== 'box' && drop.floor === row.floor) {
        ctx.fillStyle = drop.full ? 'rgba(255,90,90,.35)' : 'rgba(255,255,255,.16)';
        ctx.fillRect(row.x, row.y, row.w, row.h);
      }
      rc.line(row.x - 8, row.y + row.h, row.x + row.w + 8, row.y + row.h, { ...chalk, seed: 11 + row.floor, strokeWidth: 3.5 });
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 36px ${FONT}`;
      ctx.fillText(floorLabel(row.floor), row.x - 48, row.y + row.h / 2 - 10);
      ctx.font = `700 16px ${FONT}`;
      ctx.fillStyle = here >= MAX_ROOMS_PER_FLOOR ? '#ffd23f' : 'rgba(255,255,255,.8)';
      ctx.fillText(here >= MAX_ROOMS_PER_FLOOR ? 'FULL' : `${here} of ${MAX_ROOMS_PER_FLOOR}`, row.x - 48, row.y + row.h / 2 + 20);
      if (empty) {
        rc.rectangle(row.x + 4, row.y + 6, row.w - 8, row.h - 12, { ...chalk, seed: 3, stroke: 'rgba(255,255,255,.45)', strokeLineDash: [12, 12] });
        ctx.fillStyle = 'rgba(255,255,255,.75)';
        ctx.font = `700 22px ${FONT}`;
        ctx.fillText('What could be up here?', row.x + row.w / 2, row.y + row.h / 2);
      }
    }
    for (const hall of paper.halls) rc.rectangle(hall.x + 4, hall.y + 8, hall.w - 8, hall.h - 14, { ...chalk, seed: 5, stroke: 'rgba(255,255,255,.28)' });
    // the lift
    const l = paper.lift;
    ctx.fillStyle = '#dfe9f7';
    ctx.fillRect(l.x + 4, l.y + 4, l.w - 8, l.h - 8);
    rc.rectangle(l.x + 4, l.y + 4, l.w - 8, l.h - 8, { ...chalk, seed: 21 });
    ctx.fillStyle = '#33507e';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.min(18, l.w / 3)}px ${FONT}`;
    ctx.fillText('▲', l.x + l.w / 2, l.y + l.h / 2 - 22);
    ctx.fillText('Lift', l.x + l.w / 2, l.y + l.h / 2);
    ctx.fillText('▼', l.x + l.w / 2, l.y + l.h / 2 + 22);

    // the room box
    const b = paper.box;
    ctx.fillStyle = drop === 'box' ? 'rgba(255,210,63,.4)' : 'rgba(0,20,60,.3)';
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 18);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `800 20px ${FONT}`;
    ctx.fillText('📦 Room box', b.x + 70, b.y + b.h / 2);
    if (!paper.boxed.length) {
      ctx.globalAlpha = 0.75;
      ctx.font = `600 19px ${FONT}`;
      ctx.fillText('Rooms you put away wait here. Nothing is ever lost.', b.x + b.w / 2 + 50, b.y + b.h / 2);
      ctx.globalAlpha = 1;
    }

    const dragged = drag?.moved ? drag.id : undefined;
    for (const r of paper.rooms) drawRoom(rc, r.room, r, r.room.id === dragged ? 'left' : 'plain');
    for (const r of paper.boxed) drawRoom(rc, r.room, r, r.room.id === dragged ? 'left' : 'boxed');

    if (drop && drop !== 'box' && !drop.full) {
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.roundRect(drop.x - 5, drop.row.y + 2, 10, drop.row.h - 4, 5);
      ctx.fill();
    }
    if (drag?.moved) {
      if (drag.id) {
        const from = [...paper.rooms, ...paper.boxed].find((r) => r.room.id === drag!.id);
        if (from) drawRoom(rc, from.room, { x: drag.at.x - drag.grab.dx, y: drag.at.y - drag.grab.dy, w: Math.max(90, from.w), h: from.h }, 'ghost');
      } else {
        const { from, at } = drag;
        ctx.fillStyle = 'rgba(255,255,255,.2)';
        ctx.fillRect(from.x, from.y, at.x - from.x, at.y - from.y);
        rc.rectangle(Math.min(from.x, at.x), Math.min(from.y, at.y), Math.abs(at.x - from.x), Math.abs(at.y - from.y), { ...chalk, seed: 9, stroke: '#ffd23f', strokeWidth: 4 });
        const r = boxToRoom(paper, house, from, at);
        if (r) {
          ctx.fillStyle = '#fff';
          ctx.font = `800 22px ${FONT}`;
          ctx.fillText(r.full ? 'This floor is full' : `${r.size}${r.height > 1 ? `, ${r.height} floors tall` : ''}`, (from.x + at.x) / 2, (from.y + at.y) / 2);
        }
      }
    }
  }

  // ---------- touch and mouse ----------
  const spot = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  canvas.addEventListener('pointerdown', (e) => {
    if (drag || card || building) return; // one finger draws; a second one does nothing
    e.preventDefault();
    const at = spot(e);
    const id = roomAt(paper, at.x, at.y, 18)?.id;
    const r = [...paper.rooms, ...paper.boxed].find((q) => q.room.id === id);
    drag = { id, from: at, at, moved: false, pointer: e.pointerId, grab: { dx: r ? Math.min(r.w, Math.max(0, at.x - r.x)) : 0, dy: r ? at.y - r.y : 0 } };
    try { canvas.setPointerCapture(e.pointerId); } catch { /* fine */ }
    if (id) selected = id;
    refresh();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    drag.at = spot(e);
    if (!drag.moved && Math.hypot(drag.at.x - drag.from.x, drag.at.y - drag.from.y) > 10) drag.moved = true;
    if (drag.moved) requestDraw();
  });
  let waiting = false;
  function requestDraw() {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => { waiting = false; if (ov.isOpen()) draw(); });
  }
  const letGo = (e: PointerEvent, cancelled: boolean) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    const d = drag;
    drag = undefined;
    if (cancelled || !d.moved) {
      if (!d.id) selected = undefined;
    } else if (d.id) {
      const drop = dropAt(paper, house, d.id, d.at.x, d.at.y);
      const boxed = house.box.some((r) => r.id === d.id);
      if (drop === 'box') { if (!boxed) push({ t: 'box', id: d.id }); }
      else if (drop) push({ t: 'move', id: d.id, floor: drop.floor, index: drop.index });
    } else {
      const r = boxToRoom(paper, house, d.from, d.at);
      if (r?.full) say(`Floor ${floorLabel(r.floor)} is full. ${MAX_ROOMS_PER_FLOOR} rooms is the most.`);
      else if (r) askNewRoom(r);
    }
    refresh();
  };
  canvas.addEventListener('pointerup', (e) => letGo(e, false));
  canvas.addEventListener('pointercancel', (e) => letGo(e, true));

  // ---------- keyboard: arrows choose, Shift + arrows move, + and - change the width ----------
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Escape') return; // the overlay's
    const target = e.target as HTMLElement;
    if (target.closest?.('input')) return;
    e.stopPropagation(); // the game behind must not run or jump, and must not swallow Enter on a button
    if (card || building || target.closest?.('button') && (e.code === 'Enter' || e.code === 'Space')) return;
    const r = picked();
    const floors = house.rooms.map(floorOf);
    const step = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, [number, number]>)[e.code];
    if (step) {
      e.preventDefault();
      if (!r) { selected = house.rooms[0]?.id; return refresh(); }
      const floor = floorOf(r), row = onFloor(house.rooms, floor), at = row.indexOf(r);
      const [dx, dy] = step;
      if (e.shiftKey) {
        const to = floor + dy;
        if (dx && at + dx >= 0 && at + dx < row.length) push({ t: 'move', id: r.id, floor, index: at + dx });
        else if (dy && to >= 0 && to <= 9) push({ t: 'move', id: r.id, floor: to, index: at });
      } else if (dx) selected = (row[at + dx] ?? r).id;
      else {
        for (let f = floor + dy; f >= 0 && f <= Math.max(...floors); f += dy) {
          const other = onFloor(house.rooms, f);
          if (other.length) { selected = other[Math.min(at, other.length - 1)].id; break; }
        }
      }
      refresh();
    } else if (e.key === '+' || e.key === '=') { if (!wider.disabled) resize(1); }
    else if (e.key === '-') { if (!narrower.disabled) resize(-1); }
    else if (e.code === 'KeyZ' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); undo.click(); }
  };
  addEventListener('keydown', onKey, true);

  // ---------- questions ----------
  function openCard(titleText: string, ...body: (HTMLElement | string)[]) {
    closeCard();
    card = div('arc-cover');
    const c = div('bp-card', card);
    c.setAttribute('role', 'dialog');
    c.setAttribute('aria-label', titleText);
    const h = document.createElement('h2');
    h.textContent = titleText;
    c.append(h);
    for (const b of body) {
      if (typeof b === 'string') { const p = document.createElement('p'); p.textContent = b; c.append(p); }
      else c.append(b);
    }
  }
  const buttonRow = (...bs: HTMLElement[]) => { const d = document.createElement('div'); d.className = 'bp-row'; d.append(...bs); return d; };

  function askNewRoom(r: { size: Size; height: number; floor: number; index: number }) {
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 24;
    input.placeholder = 'What is this room called?';
    input.setAttribute('aria-label', 'The name of the room');
    let icon: Icon = 'star';
    const row = document.createElement('div');
    row.className = 'bp-icons';
    const buttons = ICON_NAMES.map((name) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', ICON_WORDS[name]);
      b.append(copyPicture(name));
      b.addEventListener('click', () => { icon = name; show(); });
      row.append(b);
      return b;
    });
    const show = () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(ICON_NAMES[i] === icon)));
    show();
    const make = () => {
      const name = cleanRoomName(input.value);
      if (!name) { input.placeholder = 'Type a name first!'; input.focus(); return; }
      if (nameTaken(name)) { input.value = ''; input.placeholder = 'The house already has one. Another name?'; return; }
      const id = freshId(house, name);
      if (!push({ t: 'add', id, name, icon, size: r.size, height: r.height, floor: r.floor, index: r.index })) return;
      selected = id;
      closeCard();
      refresh();
    };
    for (const type of ['keydown', 'keyup', 'keypress'] as const) {
      input.addEventListener(type, (e) => { e.stopPropagation(); if (type === 'keydown' && e.key === 'Enter') { e.preventDefault(); make(); } });
    }
    openCard('A new room!', input, row, 'Build it, then go inside to choose what is in it.',
      buttonRow(makeButton('Never mind', 'pink', closeCard), makeButton('Make it', 'gold', make)));
    setTimeout(() => input.focus(), 40);
  }

  /** A friend built first: show their house, then let them choose. Ours is not thrown away unless they say so. */
  function friendWasFirst() {
    base = current();
    const mine = edits;
    const last = design.changes[0];
    edits = [];
    refresh(); // their house, on the paper behind the question
    draft = mine; // getting up from the desk now keeps ours
    openCard('The house just changed!', last ? `${last.by} ${last.what}.` : 'Somebody changed the house.', 'This is how it looks now. Do you still want your changes?',
      buttonRow(
        makeButton('Leave it like this', 'pink', () => { closeCard(); refresh(); }),
        makeButton('Add my changes too', 'gold', () => {
          closeCard();
          edits = mine;
          const { skipped } = applyEdits(base, mine);
          if (skipped) say(`${skipped} of your changes did not fit any more.`);
          refresh();
        }),
      ));
  }

  async function send() {
    if (building || !edits.length || card) return;
    building = true;
    refresh();
    try {
      const r = await fetch('/api/studio/blueprint', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ base: houseSig(base), by: opts.by, edits }),
      });
      if (r.status === 409) {
        await fetchDesign();
        building = false;
        if (ov.isOpen()) friendWasFirst();
        return;
      }
      if (!r.ok) throw new Error(String(r.status));
      const added = edits.some((e) => e.t === 'add');
      edits = [];
      draft = [];
      await fetchDesign();
      base = current();
      building = false;
      const msg = added ? 'Built! Your new room will be ready in a moment.' : 'Built! The house has changed.';
      if (ov.isOpen()) { refresh(); say(msg); } else opts.toast(msg);
    } catch {
      building = false;
      if (ov.isOpen()) { refresh(); say('I can\'t reach the house right now. Your changes are safe on the paper. Try again!'); }
    }
  }

  // The game keeps `design` fresh while we sit here. Nothing on paper: just show it. Changes on paper: ask.
  const watch = setInterval(() => {
    if (building || drag || card || houseSig(current()) === houseSig(base)) return;
    if (edits.length) friendWasFirst();
    else { base = current(); refresh(); }
  }, 1000);

  const fit = () => {
    const W = ov.root.clientWidth, H = ov.root.clientHeight;
    area = { x: 24, y: 118, w: W - 48, h: Math.max(200, H - 118 - 112) };
    refresh();
  };
  addEventListener('resize', fit);
  ov.cleanup(() => { removeEventListener('resize', fit); removeEventListener('keydown', onKey, true); clearInterval(watch); clearTimeout(sayTimer); });
  fit();
  if (edits.length) say('Your changes are still here from last time.');
  void fetchDesign();
  return ov;
}
