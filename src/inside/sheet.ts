import { makeButton, openOverlay, type MiniHost } from '../three/minigames/overlay';
import { design, fetchDesign, type Room } from '../game-config';
import { floorOf, roomWidth } from '../three/floors.ts';
import { onFloor } from '../blueprint/edits.ts';
import { realRoomKey } from '../rooms-known.ts';
import { moodOf } from '../three/finish';
import { GROUPS, KINDS, PATTERNS, aName, colorOf, doesOf, footprint, guessKind, kindOf, nameOf, shade, type Does, type Look, type Piece } from './pieces.ts';
import { MAX_PIECES, SCALES, applyInside, applyOne, blockOf, fixedOf, freeSpot, freshPieceId, insideOf, parseInside, restsAt, snap, whyNot, type InEdit, type Inner, type Patch, type Refusal } from './rules.ts';
import { UP, drawOnPaper, pictureOf } from './picture.ts';

/**
 * The room sheet (decision 0022): one room from above, on paper. Drag pieces in, draw something and say
 * what it is, or ask Doodle. Doodle's changes come up as a sketch to keep or not, and nothing changes in
 * the house before "Build it!".
 */
const CSS = `
.rs-ov{background:#f3e7cf;color:#33405e}
.rs-ov canvas.rs-paper{position:absolute;inset:0;width:100%;height:100%}
.rs-bar{position:absolute;z-index:12;left:max(14px,env(safe-area-inset-left));right:max(14px,env(safe-area-inset-right));display:flex;gap:12px;align-items:center}
.rs-top{top:max(14px,env(safe-area-inset-top));padding-left:170px}
.rs-low{bottom:max(14px,env(safe-area-inset-bottom));height:80px}
.rs-title{flex:1;min-width:0;line-height:1.15}
.rs-title b{display:block;font-size:30px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rs-title span{font-size:18px;opacity:.85;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rs-ov .arc-btn{min-width:80px;padding:0 18px;font-size:23px;white-space:nowrap}
.rs-ov .arc-btn:disabled{opacity:.35;cursor:default}
.rs-ov button:focus-visible,.rs-ov input:focus-visible{outline:5px solid #ff8a3d;outline-offset:3px}
.rs-ov .arc-btn[aria-pressed=true]{background:#ffd23f;color:#5a3b00;box-shadow:0 6px 0 #c28a00}
.rs-side{position:absolute;z-index:11;background:#fffdf6;border-radius:26px;box-shadow:0 6px 22px rgba(90,60,10,.22);display:flex;flex-direction:column;overflow:hidden}
.rs-scroll{flex:1;min-height:0;overflow-y:auto;padding:14px 16px;touch-action:pan-y;overscroll-behavior:contain}
.rs-scroll h3{margin:14px 0 8px;font-size:21px}
.rs-scroll h3:first-child{margin-top:0}
.rs-scroll p{margin:6px 0 10px;font-size:19px;line-height:1.35}
.rs-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(98px,1fr));gap:10px}
.rs-tile{height:112px;border-radius:20px;border:3px solid #ead9b8;background:#fff;color:inherit;font:700 15px/1.1 inherit;font-family:inherit;padding:4px;cursor:pointer;touch-action:pan-y;display:flex;flex-direction:column;align-items:center;justify-content:space-between;overflow:hidden}
.rs-ov .rs-tile canvas,.rs-ov .rs-head canvas{position:static;inset:auto;width:74px;height:74px;pointer-events:none}
.rs-tile span{padding-bottom:4px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rs-colors{display:flex;flex-wrap:wrap;gap:10px}
.rs-colors button{width:80px;height:80px;border-radius:50%;border:5px solid #fff;box-shadow:0 0 0 3px #dccba8;cursor:pointer;touch-action:manipulation}
.rs-colors button[aria-pressed=true]{box-shadow:0 0 0 6px #ff8a3d}
.rs-row{display:flex;flex-wrap:wrap;gap:10px}
.rs-head{display:flex;align-items:center;gap:12px;font-size:26px;font-weight:800}
.rs-ov input{width:100%;min-width:0;height:80px;border-radius:24px;border:4px solid #e2cfa6;padding:0 20px;font-size:24px;font-family:inherit;color:#33405e;background:#fff;user-select:text;-webkit-user-select:text}
.rs-msg{max-width:88%;margin:0 0 10px;padding:12px 16px;border-radius:20px;font-size:20px;line-height:1.3;background:#e6f3ff;overflow-wrap:anywhere;width:fit-content}
.rs-msg.me{background:#ffe9b8;margin-left:auto}
.rs-msg img{display:block;max-width:150px;max-height:110px;border-radius:12px;background:#fff}
.rs-foot{padding:12px 16px;border-top:3px solid #f0e2c4;display:flex;flex-direction:column;gap:10px}
.rs-foot .rs-line{display:flex;gap:8px}
.rs-foot .arc-btn{flex:none}
.rs-ov .arc-btn.rs-icon{font-size:34px;padding:0;width:80px}
.rs-chips{display:flex;gap:8px;overflow-x:auto;padding-bottom:6px;touch-action:pan-x}
.rs-ov .rs-chips .arc-btn{font-size:19px;background:#fff;color:#33405e;border-color:#cfe0f2;box-shadow:none}
.rs-say{position:absolute;z-index:24;left:50%;transform:translateX(-50%);top:108px;background:#33405e;color:#fff;border-radius:22px;padding:14px 26px;font-size:23px;font-weight:700;max-width:86vw;text-align:center;opacity:0;transition:opacity .2s;pointer-events:none}
.rs-say.on{opacity:1}
.rs-card{background:#fffdf6;color:#33405e;border-radius:28px;padding:24px 30px;width:min(680px,94vw);max-height:94vh;overflow:auto;box-shadow:0 14px 50px rgba(0,0,0,.45)}
.rs-card h2{margin:0 0 10px;font-size:32px}
.rs-card p{margin:10px 0;font-size:20px}
.rs-listening{animation:rs-pulse 1s infinite}
@keyframes rs-pulse{50%{background:#ff7a8a}}
@media (prefers-reduced-motion:reduce){.rs-listening{animation:none;background:#ff7a8a}}
`;
let styled = false;
/** How much of the far wall you see, in metres of paper. */
const FAR = 3.2 * UP;
const FONT = '"Avenir Next Rounded","Arial Rounded MT Bold",ui-rounded,system-ui,sans-serif';
const PAINTS = ['#ff5a6e', '#ff8a3d', '#ffd23f', '#5cc884', '#2f9e8f', '#7fd3f2', '#5b98d6', '#5b6bff', '#b06bff', '#ff7ac6', '#ffffff', '#c98f5a', '#8a5630', '#333a4d'];
const WALLS = ['#ffd3e4', '#ffe0b8', '#fff0a8', '#cdeec9', '#c6ecdc', '#c9e6fa', '#c5cdf7', '#dccbf7', '#fff6e8', '#2f3a78', '#4a3278', '#2c6b5e'];
const FLOORS = ['#c98f5a', '#8a5630', '#e8cfa5', '#f7f0ff', '#ffb3cf', '#a9e4ee', '#8fd3a0', '#5a5f86'];
const COLOR_WORDS: Record<string, string> = { '#ff5a6e': 'red', '#ff8a3d': 'orange', '#ffd23f': 'yellow', '#5cc884': 'green', '#2f9e8f': 'sea green', '#7fd3f2': 'light blue', '#5b98d6': 'blue', '#5b6bff': 'deep blue', '#b06bff': 'purple', '#ff7ac6': 'pink', '#ffffff': 'white', '#c98f5a': 'light brown', '#8a5630': 'brown', '#333a4d': 'black' };
const DO_WORDS: [Does, string][] = [['none', 'Nothing'], ['open', '🎁 Open'], ['sit', '🪑 Sit on it'], ['bounce', '🤸 Bounce'], ['light', '💡 Light up'], ['spin', '🌀 Spin'], ['say', '💬 Talk']];
const PATTERN_WORDS: Record<(typeof PATTERNS)[number], string> = { stripes: 'Stripes', dots: 'Dots', stars: 'Stars', waves: 'Waves', diamonds: 'Diamonds' };
const WHY: Record<Refusal, string> = {
  full: `${MAX_PIECES} things is the most a room can hold. Put something away first.`,
  blocks: 'Not there! People need to get through the doors.',
  space: 'There is no space for it there.',
  gone: 'That one is not here any more.',
};

type Turn = { role: 'user' | 'assistant'; text: string; image?: string };
/** What is on each room's paper and not built yet, and the talk about it. It waits if you get up. */
type Draft = { steps: InEdit[][]; sketch?: InEdit[]; turns: Turn[]; chips: string[] };
const drafts = new Map<string, Draft>();
export const hasDraft = (id: string) => !!drafts.get(id)?.steps.length;
const sessionId = (() => { // the day and time here, like the Studio's
  const d = new Date(), two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
})();

const SR: any = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;

export function openRoomSheet(kit: MiniHost, roomId: string, opts: { by: string; toast: (msg: string) => void; onClose: () => void }) {
  const find = () => design.rooms.find((r) => r.id === roomId);
  const found = find();
  if (!found) return void opts.onClose();
  let room: Room = found;
  if (!styled) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    styled = true;
  }
  const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  let card: HTMLElement | undefined;
  const closeCard = () => { card?.remove(); card = undefined; };
  const ov = openOverlay(kit, { onClose: opts.onClose, onEscape: () => { if (card) { closeCard(); return true; } if (selected) { pick(undefined); return true; } return false; } });
  ov.root.classList.add('rs-ov');
  ov.root.querySelector('.arc-leave')!.textContent = '⬅ Back';
  const canvas = document.createElement('canvas');
  canvas.className = 'rs-paper';
  const ctx = canvas.getContext('2d')!;
  ov.root.prepend(canvas);

  const built = !!realRoomKey(room.id, room.name);
  const draft: Draft = drafts.get(roomId) ?? { steps: [], turns: [], chips: ['Make it cosy', 'Make it night-time', 'What could go here?'] };
  drafts.set(roomId, draft);
  let base = insideOf(room), inner = base, sketched: Inner | undefined;
  let selected: string | undefined;
  let tab: 'things' | 'draw' | 'colours' | 'doodle' = draft.sketch ? 'doodle' : 'things';
  let ai: boolean | undefined;
  let building = false, thinking = false;
  let strokes: { c: string; pts: { x: number; z: number }[] }[] = [];
  let pen = '#333a4d';
  let view = { x: 0, y: 0, s: 1, k: 1 }; // the paper: its corner, its size, and pixels in a metre

  // ---------- the bars ----------
  const top = el('div', 'rs-bar rs-top'), title = el('div', 'rs-title'), titleB = el('b'), titleS = el('span');
  title.append(titleB, titleS);
  const undo = makeButton('↩️ Undo', '', () => {
    if (tab === 'draw' && strokes.length) strokes.pop();
    else draft.steps.pop();
    refresh();
  });
  const build = makeButton('🔨 Build it!', 'gold', () => void send());
  top.append(title, undo, build);
  const low = el('div', 'rs-bar rs-low');
  const side = el('div', 'rs-side');
  const sayEl = el('div', 'rs-say');
  sayEl.setAttribute('role', 'status');
  ov.root.append(top, low, side, sayEl);
  let sayTimer: ReturnType<typeof setTimeout> | undefined;
  function say(msg: string) {
    sayEl.textContent = msg;
    sayEl.classList.add('on');
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => sayEl.classList.remove('on'), 3800);
  }
  const go = (t: typeof tab) => () => { tab = t; selected = undefined; refresh(); showSide(); };
  const tabs = { things: makeButton('🛏 Things', '', go('things')), draw: makeButton('✏️ Draw', '', go('draw')), colours: makeButton('🎨 Colours', '', go('colours')), doodle: makeButton('💬 Doodle', '', go('doodle')) };
  const picked = () => inner.pieces.find((p) => p.id === selected);
  const turn = (by: number) => { const p = picked(); if (p) change({ turn: (p.turn + by + 8) % 8 }); };
  const size = (by: number) => { const p = picked(), s = p && SCALES[SCALES.indexOf(p.scale) + by]; if (s) change({ scale: s }); };
  const away = () => { if (picked() && push([{ t: 'away', id: selected! }])) { pick(undefined); say('Put away. It waits in 🛏 Things.'); } };
  const smaller = makeButton('➖ Smaller', '', () => size(-1)), bigger = makeButton('➕ Bigger', '', () => size(1));
  const left = makeButton('↺ Turn', '', () => turn(1)), right = makeButton('↻ Turn', '', () => turn(-1));
  left.setAttribute('aria-label', 'Turn it left');
  right.setAttribute('aria-label', 'Turn it right');
  const putAway = makeButton('📦 Put away', 'pink', away), done = makeButton('✔ Done', 'gold', () => pick(undefined));
  const clearDrawing = makeButton('🧽 Rub it out', '', () => { strokes = []; refresh(); });
  const drawn = makeButton('✨ That\'s it!', 'gold', () => askWhat());

  // ---------- changing things ----------
  const flat = () => draft.steps.flat();
  function push(edits: InEdit[], quiet = false): boolean {
    let now = inner;
    for (const e of edits) {
      const next = applyOne(room, now, e);
      if (typeof next === 'string') { if (!quiet) say(WHY[next]); refresh(); return false; }
      now = next;
    }
    if (JSON.stringify(now) === JSON.stringify(inner)) { refresh(); return false; }
    draft.steps.push(edits);
    refresh();
    return true;
  }
  /** Taps on Bigger, Turn or a colour. A piece that no longer fits where it stands moves over a little. */
  function change(to: Patch) {
    const p = picked();
    if (!p) return;
    const now = snap({ ...p, ...to }, roomWidth(room));
    if ((to.turn !== undefined || to.scale !== undefined) && whyNot(room, inner.pieces, now)) {
      for (let r = 0.25; r <= 1.5; r += 0.25) for (let a = 0; a < 8; a++) {
        const q = { x: p.x + Math.cos((a * Math.PI) / 4) * r, z: p.z + Math.sin((a * Math.PI) / 4) * r };
        const e: InEdit = { t: 'set', id: p.id, to: { ...to, ...q } };
        if (typeof applyOne(room, inner, e) !== 'string') { push([e]); return showSide(); }
      }
    }
    push([{ t: 'set', id: p.id, to }]);
    showSide();
  }
  function pick(id: string | undefined) {
    const was = selected;
    selected = id;
    refresh();
    if (was !== id) showSide();
  }
  const fresh = (kind: string): Piece => ({ id: freshPieceId(inner, KINDS[kind].name), kind, x: 0, z: 0, turn: 0, scale: 1 });
  /** Put a piece in: where it was dropped, or in a free spot. */
  function putIn(p: Piece, at?: { x: number; z: number }) {
    if (inner.pieces.length >= MAX_PIECES) return say(WHY.full);
    const spot = at ? { ...p, ...at } : freeSpot(room, inner.pieces, p);
    if (!spot) return say('There is no space left for that. Put something away first.');
    if (push([{ t: 'put', piece: spot }])) pick(p.id);
  }

  function rebase() {
    room = find() ?? room;
    base = insideOf(room);
  }
  function refresh() {
    inner = applyInside(room, base, flat()).inner;
    sketched = draft.sketch && applyInside(room, inner, draft.sketch).inner;
    if (selected && !inner.pieces.some((p) => p.id === selected)) { selected = undefined; showSide(); }
    const n = draft.steps.length, p = picked(), last = design.changes.find((c) => c.what.includes(room.name));
    titleB.textContent = `Inside ${room.name}`;
    titleS.textContent = n ? `${n} ${n === 1 ? 'change' : 'changes'} on paper. Press Build it! to make it real.` : last ? `Last time: ${last.by} ${last.what}` : `${inner.pieces.length} things in here.`;
    undo.disabled = building || !(n || (tab === 'draw' && strokes.length));
    build.disabled = building || !n;
    build.textContent = building ? '🔨 Building…' : '🔨 Build it!';
    for (const [k, b] of Object.entries(tabs)) b.setAttribute('aria-pressed', String(k === tab && !p));
    const want = p ? [left, right, smaller, bigger, putAway, done] : tab === 'draw' && strokes.length ? [clearDrawing, drawn] : Object.values(tabs);
    if (want.some((b, i) => low.children[i] !== b) || low.children.length !== want.length) low.replaceChildren(...want);
    if (p) { smaller.disabled = p.scale <= SCALES[0]; bigger.disabled = p.scale >= SCALES[SCALES.length - 1]; left.disabled = right.disabled = !!kindOf(p)?.wall; }
    drawn.disabled = clearDrawing.disabled = thinking;
    draw();
  }

  // ---------- the side panel ----------
  const swatches = (colors: string[], now: string | undefined, run: (c: string) => void) => {
    const d = el('div', 'rs-colors');
    for (const c of colors) {
      const b = el('button') as HTMLButtonElement;
      b.type = 'button';
      b.style.background = c;
      b.setAttribute('aria-label', COLOR_WORDS[c] ?? c);
      b.setAttribute('aria-pressed', String(c === now));
      b.addEventListener('click', () => run(c));
      d.append(b);
    }
    return d;
  };
  const choices = <T,>(list: [T, string][], now: T | undefined, run: (v: T) => void) => {
    const d = el('div', 'rs-row');
    for (const [v, words] of list) { const b = makeButton(words, '', () => run(v)); b.setAttribute('aria-pressed', String(v === now)); d.append(b); }
    return d;
  };
  /** Typing here must not walk the player about. */
  const field = (placeholder: string, max: number, enter: () => void) => {
    const i = document.createElement('input');
    i.type = 'text';
    i.maxLength = max;
    i.placeholder = placeholder;
    i.setAttribute('aria-label', placeholder);
    for (const type of ['keydown', 'keyup', 'keypress'] as const) i.addEventListener(type, (e) => { e.stopPropagation(); if (type === 'keydown' && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); enter(); } });
    return i;
  };
  /** 🎤 fills the box, so what it heard can be checked first. */
  function mic(input: HTMLInputElement) {
    if (!SR) return [];
    const b = makeButton('🎤', '', () => {
      const rec = new SR(), before = input.value ? `${input.value} ` : '';
      rec.lang = 'en-US';
      rec.interimResults = true;
      b.classList.add('rs-listening');
      rec.onresult = (e: any) => { input.value = (before + Array.from(e.results).map((r: any) => r[0].transcript).join('')).slice(0, input.maxLength); };
      rec.onend = rec.onerror = () => b.classList.remove('rs-listening');
      rec.start();
    });
    b.classList.add('rs-icon');
    b.setAttribute('aria-label', 'Say it');
    return [b];
  }

  function tile(p: Piece, words: string, use: (at?: { x: number; z: number }) => void) {
    const b = el('button', 'rs-tile') as HTMLButtonElement;
    b.type = 'button';
    b.append(pictureOf(p, 74), el('span', '', words));
    let from: { x: number; y: number } | undefined, dragged = false;
    b.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY }; dragged = false; });
    b.addEventListener('pointermove', (e) => {
      if (!from || drag) return;
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 12) {
        dragged = true;
        try { b.setPointerCapture(e.pointerId); } catch { /* fine */ }
        drag = { piece: { ...p }, at: where(e), grab: { x: 0, z: 0 }, moved: true, pointer: e.pointerId };
      }
    });
    const move = (e: PointerEvent) => { if (drag && dragged && e.pointerId === drag.pointer) { drag.at = where(e); requestDraw(); } };
    const end = (e: PointerEvent, off: boolean) => {
      from = undefined;
      if (!drag || !dragged || e.pointerId !== drag.pointer) return;
      const at = drag.at, half = roomWidth(room) / 2;
      drag = undefined;
      if (!off && Math.abs(at.x) < half && Math.abs(at.z) < half) use(at);
      else refresh();
    };
    b.addEventListener('pointermove', move);
    b.addEventListener('pointerup', (e) => end(e, false));
    b.addEventListener('pointercancel', (e) => end(e, true));
    b.addEventListener('click', () => { if (dragged) { dragged = false; return; } use(); });
    return b;
  }

  function showSide() {
    const scroll = el('div', 'rs-scroll'), p = picked();
    side.replaceChildren(scroll);
    const add = (...bits: (HTMLElement | string)[]) => scroll.append(...bits.map((b) => (typeof b === 'string' ? el('p', '', b) : b)));
    const head = (words: string) => el('h3', '', words);
    if (p) {
      const h = el('div', 'rs-head');
      h.append(pictureOf(p, 74), el('span', '', nameOf(p)));
      add(h, head('What does it do?'));
      const does = doesOf(p), list = p.kind === 'slide' ? [...DO_WORDS, ['slide', '🛝 Slide'] as [Does, string]] : DO_WORDS;
      add(choices(kindOf(p)?.wall ? list.filter(([d]) => d !== 'sit' && d !== 'bounce') : list, does, (d) => change({ does: d })));
      if (does === 'say') {
        const says = field('What does it say?', 80, () => save());
        says.value = p.says ?? kindOf(p)?.says ?? '';
        const save = () => { if (says.value.trim() && says.value !== (p.says ?? kindOf(p)?.says)) change({ says: says.value }); };
        says.addEventListener('change', save);
        const line = el('div', 'rs-line');
        line.style.cssText = 'display:flex;gap:8px;margin-top:10px';
        line.append(says, ...mic(says));
        add(line);
      }
      add(head('Colour'), swatches(PAINTS, colorOf(p), (c) => change({ color: c })));
    } else if (tab === 'things') {
      if (inner.away.length) {
        const g = el('div', 'rs-grid');
        for (const q of inner.away) g.append(tile(q, nameOf(q), (at) => putIn({ ...q, id: inner.pieces.some((o) => o.id === q.id) ? freshPieceId(inner, nameOf(q)) : q.id }, at)));
        add(head('📦 Put away'), g);
      }
      for (const group of GROUPS) {
        const g = el('div', 'rs-grid');
        for (const [kind, k] of Object.entries(KINDS)) if (k.group === group) g.append(tile(fresh(kind), k.name, (at) => putIn(fresh(kind), at)));
        add(head(group), g);
      }
    } else if (tab === 'draw') {
      add(head('Draw it on the paper'), 'Draw anything you like, big or small. From the side is fine too. Then press “That\'s it!” and say what it is.', head('Your pen'), swatches(PAINTS, pen, (c) => { pen = c; showSide(); }));
      if (ai === false) add('Doodle is asleep, so it can only find a ready-made piece for your drawing right now.');
    } else if (tab === 'colours') {
      if (built) return add(head('Colours'), 'This room has its own colours, so they stay. You can put your own things in it!', 'Tap a thing you put in to change its colour.');
      const look = inner.look, mood = moodOf({ ...room, look });
      const set = (l: Look) => { push([{ t: 'look', look: l }]); showSide(); };
      add(head('Outside'), choices([[false, '☀️ Day'], [true, '🌙 Night']], !!look.night, (night) => set({ night })),
        head('Walls'), swatches(WALLS, look.wall, (wall) => set({ wall })),
        head('Wallpaper'), choices(PATTERNS.map((q) => [q, PATTERN_WORDS[q]]), mood.pattern ?? 'stripes', (pattern) => set({ pattern })),
        head('Floor'), swatches(FLOORS, look.floor, (floor) => set({ floor })),
        el('p'), choices([[false, 'Wood'], [true, 'Tiles']], mood.floor === 'checks', (tiles) => set({ tiles })));
    } else showDoodle(scroll);
  }

  function showDoodle(scroll: HTMLElement) {
    const bubble = (words: string, me = false, image?: string) => {
      const d = el('div', `rs-msg${me ? ' me' : ''}`);
      if (image) { const i = document.createElement('img'); i.src = image; i.alt = 'Your drawing'; d.append(i); }
      if (words) d.append(el('div', '', words));
      scroll.append(d);
    };
    if (ai === false) return bubble('Zzz… Doodle is asleep right now. You can still drag things in, turn them, and paint them. Everything you build stays!');
    bubble(`Tell me about ${room.name}! I can move things, make new ones, or change the colours.`);
    for (const t of draft.turns) bubble(t.text, t.role === 'user', t.image);
    if (thinking) bubble('Doodle is sketching… ✏️');
    const foot = el('div', 'rs-foot');
    if (draft.sketch && !thinking) {
      const line = el('div', 'rs-line');
      line.append(makeButton('👍 Keep it', 'gold', keep), makeButton('👎 No thanks', 'pink', () => { draft.sketch = undefined; draft.turns.push({ role: 'user', text: 'No thanks, not that.' }); refresh(); showSide(); }));
      foot.append(line);
    } else if (draft.chips.length && !thinking) {
      const chips = el('div', 'rs-chips');
      for (const c of draft.chips) chips.append(makeButton(c, '', () => void ask(c)));
      foot.append(chips);
    }
    const input = field('Tell Doodle…', 400, () => send());
    const send = () => { const t = input.value.trim(); if (t) void ask(t); else input.focus(); };
    const photo = document.createElement('input');
    photo.type = 'file';
    photo.accept = 'image/*';
    photo.hidden = true;
    photo.style.display = 'none';
    photo.onchange = async () => { const f = photo.files?.[0]; if (f) try { void ask(input.value.trim(), await shrink(f)); } catch { say('I can\'t open that picture. Try another one!'); } };
    const cam = makeButton('📷', '', () => photo.click()), ok = makeButton('➤', 'gold', send);
    cam.classList.add('rs-icon');
    ok.classList.add('rs-icon');
    cam.setAttribute('aria-label', 'Show Doodle a picture');
    ok.setAttribute('aria-label', 'Send');
    const line = el('div', 'rs-line');
    line.append(input);
    const buttons = el('div', 'rs-line');
    buttons.append(...mic(input), cam, ok, photo);
    foot.append(line, buttons);
    for (const b of [...foot.querySelectorAll('button')]) b.disabled = thinking;
    side.append(foot);
    requestAnimationFrame(() => { scroll.scrollTop = scroll.scrollHeight; });
  }
  function keep() {
    const s = draft.sketch;
    draft.sketch = undefined;
    if (s?.length) draft.steps.push(s);
    draft.turns.push({ role: 'user', text: 'Yes, keep it!' });
    refresh();
    showSide();
  }

  // ---------- Doodle ----------
  async function ask(text: string, image?: string, at?: { x: number; z: number; w: number; d: number }): Promise<boolean> {
    if (thinking) return false;
    thinking = true;
    tab = 'doodle';
    selected = undefined;
    const before = draft.turns.map(({ role, text: t }) => ({ role, text: t }));
    const mine: Turn = { role: 'user', text, image };
    draft.turns.push(mine);
    refresh();
    showSide();
    try {
      const r = await fetch('/api/studio/inside/doodle', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, designer: opts.by, id: roomId, text, image, spot: at, turns: before, edits: [...flat(), ...(draft.sketch ?? [])] }),
      });
      if (r.status === 404 && (await r.clone().json()).error === 'ai off') ai = false;
      if (!r.ok) throw new Error(String(r.status));
      const out = await r.json() as { reply: string; suggestions: string[]; edits: unknown };
      const edits = parseInside(out.edits) ?? [];
      if (edits.length) draft.sketch = [...(draft.sketch ?? []), ...edits];
      draft.turns.push({ role: 'assistant', text: out.reply });
      draft.chips = out.suggestions?.length ? out.suggestions : draft.chips;
      if (!ov.isOpen()) opts.toast(edits.length ? `Doodle has a sketch for ${room.name}!` : `Doodle answered you in ${room.name}.`);
      return true;
    } catch {
      draft.turns = draft.turns.filter((t) => t !== mine); // so it is not told twice
      if (ov.isOpen()) say(ai === false ? 'Doodle is asleep right now.' : 'Doodle can\'t hear me right now. Try again in a moment!');
      return false;
    } finally {
      thinking = false;
      if (ov.isOpen()) { refresh(); showSide(); }
    }
  }
  async function shrink(file: File): Promise<string> {
    const img = await createImageBitmap(file), k = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85);
  }

  /** Her drawing, on white, and where on the floor it is. */
  function drawing() {
    const pts = strokes.flatMap((s) => s.pts), xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), k = 560 / Math.max(x1 - x0, z1 - z0, 0.5);
    const c = document.createElement('canvas');
    c.width = (x1 - x0) * k + 60;
    c.height = (z1 - z0) * k + 60;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    ink(g, (p) => [(p.x - x0) * k + 30, (p.z - z0) * k + 30], 9, true);
    const count = new Map<string, number>();
    for (const s of strokes) count.set(s.c, (count.get(s.c) ?? 0) + s.pts.length);
    return { image: c.toDataURL('image/png'), color: [...count].sort((a, b) => b[1] - a[1])[0][0], spot: { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 } };
  }
  function askWhat() {
    if (!strokes.length || card) return;
    const d = drawing();
    const input = field('What did you draw?', 200, () => void make());
    const make = async () => {
      const words = input.value.trim();
      if (!words) { input.placeholder = 'Tell me what it is first!'; input.focus(); return; }
      closeCard();
      const keepStrokes = strokes;
      strokes = [];
      if (ai !== false) {
        if (!await ask(`I drew this: ${words}`, d.image, d.spot)) { strokes = keepStrokes; if (ov.isOpen()) go('draw')(); }
        return;
      }
      // Doodle is asleep: the nearest ready-made piece, or a parcel with its name on
      const kind = guessKind(words) ?? 'parcel', id = freshPieceId(inner, words);
      const p: Piece = { id, kind, x: d.spot.x, z: d.spot.z, turn: 0, scale: 1, name: words.slice(0, 40), ...(d.color !== '#333a4d' ? { color: d.color } : {}) };
      const at = whyNot(room, inner.pieces, snap(p, roomWidth(room))) ? undefined : { x: p.x, z: p.z };
      putIn(p, at);
      say(kind === 'parcel' ? 'Doodle is asleep, so here is a parcel with its name on. Ask Doodle to build it later!' : `Here is ${aName({ ...p, name: undefined })} from the box of things!`);
    };
    card = el('div', 'arc-cover');
    const c = el('div', 'rs-card'), img = document.createElement('img');
    img.src = d.image;
    img.alt = 'Your drawing';
    img.style.cssText = 'max-width:100%;max-height:200px;border-radius:16px;border:3px solid #ead9b8;margin-bottom:14px';
    const line = el('div', 'rs-row');
    line.style.flexWrap = 'nowrap';
    line.append(input, ...mic(input));
    const buttons = el('div', 'rs-row');
    buttons.style.cssText = 'justify-content:center;margin-top:16px';
    buttons.append(makeButton('Draw more', 'pink', closeCard), makeButton('Make it!', 'gold', () => void make()));
    c.setAttribute('role', 'dialog');
    c.setAttribute('aria-label', 'What is it?');
    c.append(el('h2', '', 'Wow! What is it?'), img, line, el('p', '', 'What does it look like? What does it do?'), buttons);
    card.append(c);
    ov.root.append(card);
    setTimeout(() => input.focus(), 40);
  }

  // ---------- the paper ----------
  type P = { x: number; z: number };
  const toPx = (p: P): [number, number] => [view.x + (p.x + roomWidth(room) / 2) * view.k, view.y + (p.z + roomWidth(room) / 2) * view.k];
  const where = (e: { clientX: number; clientY: number }): P => { const r = canvas.getBoundingClientRect(), h = roomWidth(room) / 2; return { x: (e.clientX - r.left - view.x) / view.k - h, z: (e.clientY - r.top - view.y) / view.k - h }; };
  function ink(g: CanvasRenderingContext2D, at: (p: P) => [number, number], width: number, onWhite = false) {
    g.lineCap = g.lineJoin = 'round';
    for (const s of strokes) {
      for (const [c, w] of (onWhite && s.c === '#ffffff' ? [['#9aa3b2', width + 3], [s.c, width]] : [[s.c, width]]) as [string, number][]) {
        g.strokeStyle = c;
        g.lineWidth = w;
        g.beginPath();
        s.pts.forEach((p, i) => { const [x, y] = at(p); if (i) g.lineTo(x, y); else { g.moveTo(x, y); g.lineTo(x + 0.1, y); } });
        g.stroke();
      }
    }
  }
  function drawPiece(p: Piece, how: 'plain' | 'faint' | 'sketch' | 'bad' | 'ghost') {
    const [x, y] = toPx(p);
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = how === 'faint' ? 0.28 : how === 'sketch' ? 0.85 : 1;
    if (how === 'ghost' || how === 'bad') { ctx.shadowColor = 'rgba(40,25,0,.45)'; ctx.shadowBlur = 16; }
    drawOnPaper(ctx, p, view.k, how === 'ghost' || how === 'bad' ? 0 : restsAt(p, (sketched ?? inner).pieces));
    ctx.restore();
    if (how === 'sketch' || how === 'bad' || p.id === selected) {
      const wall = kindOf(p)?.wall, b = blockOf(p), [bx, by] = toPx(wall ? { x: b.x, z: p.z < 0 ? p.z - 2 * UP : p.z - 0.15 } : b), w = Math.max(30, (b.w / 0.92) * view.k + 12), h = wall ? view.k * 0.6 : Math.max(30, (b.d / 0.92) * view.k + 12);
      ctx.strokeStyle = how === 'bad' ? '#e0304e' : how === 'sketch' ? '#2f7fd6' : '#ff8a3d';
      ctx.lineWidth = 5;
      ctx.setLineDash(how === 'sketch' ? [12, 9] : []);
      ctx.beginPath();
      ctx.roundRect(bx - w / 2, by - h / 2, w, h, 12);
      ctx.stroke();
      ctx.setLineDash([]);
      if (how !== 'bad' && !kindOf(p)?.wall) { // the front of it
        const a = (p.turn * Math.PI) / 4, r = Math.hypot(Math.sin(a) * w, Math.cos(a) * h) / 2 + 12, fx = bx + Math.sin(a) * r, fy = by + Math.cos(a) * r;
        ctx.fillStyle = ctx.strokeStyle;
        ctx.beginPath();
        ctx.moveTo(fx + Math.sin(a) * 9, fy + Math.cos(a) * 9);
        ctx.lineTo(fx + Math.cos(a) * 9, fy - Math.sin(a) * 9);
        ctx.lineTo(fx - Math.cos(a) * 9, fy + Math.sin(a) * 9);
        ctx.fill();
      }
    }
  }
/** Rugs first, then from the far wall to the near one; a little thing comes after its table. */
  const order = (l: Piece[]) => {
    const key = (p: Piece) => (kindOf(p)?.wall && p.z < 0 ? -200 : footprint(p).top <= 0.22 ? -100 : 0) + (restsAt(p, l) ? 0.6 : 0) + p.z + (kindOf(p)?.wall && p.z > 0 ? 100 : 0);
    return [...l].sort((a, b) => key(a) - key(b));
  };

  function draw() {
    const dpr = Math.min(devicePixelRatio || 1, 2), W = ov.root.clientWidth, H = ov.root.clientHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#f3e7cf';
    ctx.fillRect(0, 0, W, H);
    const w = roomWidth(room), { x, y, s, k } = view, now = sketched ?? inner, mood = moodOf({ ...room, look: now.look }), T = 13, up = FAR * k;
    // walls, then the floor
    ctx.save();
    ctx.shadowColor = 'rgba(90,60,10,.35)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = mood.wall;
    ctx.beginPath();
    ctx.roundRect(x - T, y - up, s + 2 * T, s + up + T, 10);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = shade(mood.wall, -0.4);
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = mood.panel; // the wooden bit at the bottom of the far wall
    ctx.fillRect(x, y - 1.1 * UP * k, s, 1.1 * UP * k);
    ctx.fillStyle = mood.plank;
    ctx.fillRect(x, y, s, s);
    if (mood.floor === 'checks') {
      ctx.fillStyle = mood.plank2 ?? mood.plank;
      for (let i = 0; i < w; i++) for (let j = 0; j < w; j++) if ((i + j) % 2) ctx.fillRect(x + i * k, y + j * k, Math.min(k, s - i * k), Math.min(k, s - j * k));
    } else {
      ctx.strokeStyle = shade(mood.plank, -0.18);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let j = 1; j * 0.5 < w; j++) { ctx.moveTo(x, y + j * 0.5 * k); ctx.lineTo(x + s, y + j * 0.5 * k); }
      ctx.stroke();
    }
    ctx.strokeStyle = shade(mood.wall, -0.4);
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, s, s);
    for (const [at, wall] of mood.windows ?? []) {
      const ww = 1.7 * k, wx = x + s * (0.5 + at) - ww / 2, wh = wall < 0 ? 1.5 * UP * k : T - 4, wy = wall < 0 ? y - 2.7 * UP * k : y + s + 2;
      ctx.fillStyle = mood.night ? '#5864c4' : '#bfe6fb';
      ctx.fillRect(wx, wy, ww, wh);
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, wy, ww, wh);
    }
    // the doors, and the way in that stays clear
    const last = onFloor(design.rooms, floorOf(room)).at(-1)?.id === room.id;
    for (const side of [-1, 1]) {
      const none = side > 0 && last; // the last room on its floor: another room could come after it one day
      const dx = side < 0 ? x - T - 2 : x + s - 2, zx = side < 0 ? x : x + s - 1.3 * k;
      ctx.fillStyle = 'rgba(255,255,255,.4)';
      ctx.fillRect(zx, y + s / 2 - 1.1 * k, 1.3 * k, 2.2 * k);
      ctx.fillStyle = '#fffaf0';
      if (!none) ctx.fillRect(dx, y + s / 2 - 1.1 * k, T + 4, 2.2 * k);
      ctx.fillStyle = '#33405e';
      ctx.font = `800 ${Math.max(14, k * 0.26)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(none ? 'Keep' : 'Door', zx + 0.65 * k, y + s / 2 - 10);
      ctx.fillText(none ? 'clear' : '➡', zx + 0.65 * k, y + s / 2 + 12);
    }
    // furniture that stays put
    const fixed = fixedOf(room);
    for (const [bounce, l] of [[true, fixed?.bounce ?? []], [false, fixed?.solids ?? []]] as const) {
      for (const [fx, fz, fw, fd] of l) {
        const [px, py] = toPx({ x: fx - fw / 2, z: fz - fd / 2 });
        ctx.fillStyle = bounce ? 'rgba(255,255,255,.45)' : 'rgba(150,156,178,.82)';
        ctx.strokeStyle = 'rgba(60,66,92,.9)';
        ctx.lineWidth = 2;
        ctx.setLineDash(bounce ? [8, 6] : []);
        ctx.beginPath();
        ctx.roundRect(px, py, fw * k, fd * k, 8);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    // the pieces: what is there, and Doodle's sketch in blue
    const moving = drag?.moved ? drag.piece : undefined;
    const had = new Map(inner.pieces.map((p) => [p.id, p]));
    if (sketched) for (const p of inner.pieces) if (!sketched.pieces.some((q) => q === p)) drawPiece(p, 'faint');
    for (const p of order(now.pieces)) {
      if (moving?.id === p.id) { drawPiece(p, 'faint'); continue; }
      drawPiece(p, sketched && had.get(p.id) !== p ? 'sketch' : 'plain');
    }
    if (mood.night) { ctx.fillStyle = 'rgba(25,25,90,.24)'; ctx.fillRect(x - T, y - up, s + 2 * T, s + up + T); }
    if (moving) {
      const at = snap({ ...moving, x: drag!.at.x - drag!.grab.x, z: drag!.at.z - drag!.grab.z }, w);
      drawPiece(at, whyNot(room, inner.pieces, at) ? 'bad' : 'ghost');
    }
    if (tab === 'draw' && !picked()) ink(ctx, toPx, 7);
    if (fixed && !drag) {
      ctx.fillStyle = '#5b6076';
      ctx.font = `700 17px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('Grey things are part of this room, so they stay.', x, y + s + T + 20, s);
    }
  }
  let waiting = false;
  function requestDraw() {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => { waiting = false; if (ov.isOpen()) draw(); });
  }

  // ---------- touch and mouse ----------
  type Drag = { piece?: Piece; stroke?: P[]; at: P; from?: { x: number; y: number }; grab: P; moved: boolean; pointer: number };
  let drag: Drag | undefined;
  /** The piece under a finger. Small ones win, and rugs come last. */
  function hit(at: P): Piece | undefined {
    const slack = 14 / view.k;
    const tall = (p: Piece) => { const b = blockOf(p), top = (footprint(p).top + restsAt(p, inner.pieces)) * UP; return { ...b, z: b.z - top / 2, d: b.d + top }; }; // as it looks on the paper
    return inner.pieces.map((p) => ({ p, b: tall(p) }))
      .filter(({ b }) => Math.abs(at.x - b.x) < Math.max(b.w / 2 + slack / 2, 22 / view.k) && Math.abs(at.z - b.z) < Math.max(b.d / 2 + slack / 2, 22 / view.k))
      .sort((a, b) => Number(footprint(a.p).top <= 0.22) - Number(footprint(b.p).top <= 0.22) || a.b.w * a.b.d - b.b.w * b.b.d)[0]?.p;
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (drag || card || building) return;
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur?.();
    const at = where(e), half = roomWidth(room) / 2;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* fine */ }
    if (tab === 'draw' && !picked()) {
      if (thinking || Math.abs(at.x) > half || Math.abs(at.z) > half) return;
      strokes.push({ c: pen, pts: [at] });
      drag = { stroke: strokes[strokes.length - 1].pts, at, grab: at, moved: false, pointer: e.pointerId };
      return refresh();
    }
    if (draft.sketch) return say('Keep Doodle\'s sketch or say no thanks first!');
    const p = hit(at);
    pick(p?.id);
    if (p) drag = { piece: p, at, from: { x: e.clientX, y: e.clientY }, grab: { x: at.x - p.x, z: at.z - p.z }, moved: false, pointer: e.pointerId };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    drag.at = where(e);
    if (drag.stroke) {
      const l = drag.stroke[drag.stroke.length - 1], half = roomWidth(room) / 2;
      if (Math.hypot(drag.at.x - l.x, drag.at.z - l.z) > 0.03 && drag.stroke.length < 1500) drag.stroke.push({ x: Math.max(-half, Math.min(half, drag.at.x)), z: Math.max(-half, Math.min(half, drag.at.z)) });
    } else if (drag.from && Math.hypot(e.clientX - drag.from.x, e.clientY - drag.from.y) > 8) drag.moved = true;
    requestDraw();
  });
  const letGo = (e: PointerEvent, off: boolean) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    const d = drag;
    drag = undefined;
    if (d.piece && d.moved && !off) push([{ t: 'set', id: d.piece.id, to: { x: d.at.x - d.grab.x, z: d.at.z - d.grab.z } }]);
    refresh();
  };
  canvas.addEventListener('pointerup', (e) => letGo(e, false));
  canvas.addEventListener('pointercancel', (e) => letGo(e, true));

  // ---------- keyboard: N picks the next thing, arrows move it, < and > turn it, + and - change its size ----------
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Escape') return; // the overlay's
    const target = e.target as HTMLElement;
    if (target.closest?.('input')) return;
    e.stopPropagation();
    if (card || building || drag || (target.closest?.('button') && (e.code === 'Enter' || e.code === 'Space'))) return;
    const p = picked(), step = ({ ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, -0.25], ArrowDown: [0, 0.25] } as Record<string, [number, number]>)[e.code];
    if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ') { e.preventDefault(); if (!undo.disabled) undo.click(); return; }
    if (e.metaKey || e.ctrlKey || draft.sketch) return;
    if (e.code === 'KeyN' && inner.pieces.length) pick(inner.pieces[(inner.pieces.findIndex((q) => q.id === selected) + 1) % inner.pieces.length].id);
    else if (!p) return;
    else if (step) { e.preventDefault(); push([{ t: 'set', id: p.id, to: { x: p.x + step[0], z: p.z + step[1] } }]); }
    else if (e.key === ',' || e.key === '<') turn(1);
    else if (e.key === '.' || e.key === '>') turn(-1);
    else if (e.key === '+' || e.key === '=') size(1);
    else if (e.key === '-') size(-1);
    else if (e.code === 'Backspace' || e.code === 'Delete') { e.preventDefault(); away(); }
  };
  addEventListener('keydown', onKey, true);

  // ---------- building ----------
  async function send() {
    if (building || !draft.steps.length || card) return;
    building = true;
    refresh();
    const steps = [...draft.steps];
    try {
      const r = await fetch('/api/studio/inside', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: roomId, by: opts.by, edits: steps.flat() }) });
      if (r.status === 404) throw new Error('gone');
      if (!r.ok) throw new Error(String(r.status));
      const { skipped } = await r.json() as { skipped: number };
      draft.steps = draft.steps.slice(steps.length);
      await fetchDesign();
      rebase();
      building = false;
      const msg = skipped ? `Built! ${skipped} of your changes did not fit any more.` : `Built! Go and look at ${room.name}.`;
      if (ov.isOpen()) { refresh(); showSide(); say(msg); } else opts.toast(msg);
    } catch (e) {
      building = false;
      if (ov.isOpen()) { refresh(); say((e as Error).message === 'gone' ? 'Somebody put this room away. Your changes are safe on the paper.' : 'I can\'t reach the house right now. Your changes are safe on the paper. Try again!'); }
    }
  }
  // Friends can be busy in here too: their things simply turn up on the paper.
  const same = (r: Room | undefined) => JSON.stringify([r?.inside, r?.look, r?.away, r?.size, r?.things, r?.name]);
  const watch = setInterval(() => {
    if (building || drag || card) return;
    const r = find();
    if (!r || same(r) === same(room)) return;
    rebase();
    refresh();
    fit();
    const last = design.changes[0];
    if (last) say(`${last.by} ${last.what}.`);
  }, 1000);

  function fit() {
    const W = ov.root.clientWidth, H = ov.root.clientHeight, w = roomWidth(room), top = 112;
    const s = Math.max(200, Math.min((H - top - 140) / (1 + FAR / w), W - 382)), k = s / w;
    view = { x: 32, y: top + FAR * k, s, k };
    side.style.cssText = `left:${view.x + s + 34}px;right:max(14px,env(safe-area-inset-right));top:110px;bottom:112px`;
    draw();
  }
  const onResize = () => { fit(); };
  addEventListener('resize', onResize);
  ov.cleanup(() => { removeEventListener('resize', onResize); removeEventListener('keydown', onKey, true); clearInterval(watch); clearTimeout(sayTimer); });
  fit();
  refresh();
  showSide();
  if (draft.steps.length) say('Your changes are still here from last time.');
  void fetch('/api/studio/status').then(async (r) => { ai = r.ok ? !!(await r.json()).ai : false; }).catch(() => { ai = false; }).then(() => { if (ov.isOpen() && (tab === 'doodle' || tab === 'draw')) showSide(); });
}
