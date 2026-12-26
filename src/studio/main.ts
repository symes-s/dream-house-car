import './studio.css';
import rough from 'roughjs';
import { threads, type Ctx, type Question, type Thread } from './questions';

/* ================================================================
 * Design Studio
 *
 * A conversation between her and Doodle (Claude). Doodle asks design
 * questions that build on everything she's said, saves her ideas to the
 * notebook, and can change safe game settings live.
 *
 * Without an API key, Doodle falls back to the scripted question chains
 * in questions.ts.
 *
 * Note: this page deliberately doesn't import the game's config, so it
 * doesn't reload when Doodle changes a game setting.
 * ================================================================ */

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const messagesEl = $('#messages');
const suggestionsEl = $('#suggestions');
const input = $<HTMLTextAreaElement>('#input');

type Turn = { role: 'user' | 'assistant'; text: string; image?: string; hadImage?: boolean };
type Idea = { topic: string; title: string; her_words: string; details?: string };
type Change = { setting: string; value: string };
type Fallback =
  | { kind: 'pick' }
  | { kind: 'step'; thread: Thread; step: number; ctx: Ctx };

const store = {
  get: <T>(k: string, d: T): T => {
    try { return JSON.parse(localStorage.getItem(`studio.${k}`) ?? '') as T; } catch { return d; }
  },
  set: (k: string, v: unknown) => localStorage.setItem(`studio.${k}`, JSON.stringify(v)),
};

const state = {
  sessionId: store.get('sessionId', '') || newSessionId(),
  designer: store.get('designer', ''),
  turns: store.get<Turn[]>('turns', []),
  ideas: store.get<Idea[]>('ideas', []),
  changes: store.get<Change[]>('changes', []),
  readAloud: store.get('readAloud', false),
  ai: false,
  busy: false,
  fallback: { kind: 'pick' } as Fallback,
  fallbackQuestion: null as Question | null,
};

/** Which new adventures she has finished (the game saves slot ids; an old save is a count). Doodle uses it to pick a hint. */
function adventuresDone(): unknown {
  try {
    const raw = localStorage.getItem('dhg.adventures');
    return raw && raw.trim().startsWith('[') ? JSON.parse(raw) : Number(raw) || 0;
  } catch { return 0; }
}

function newSessionId() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  const id = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
  store.set('sessionId', id);
  return id;
}

function save() {
  // Drawings are big: keep them out of storage (the server saved them already).
  store.set('turns', state.turns.map(({ image, ...t }) => ({ ...t, hadImage: t.hadImage || !!image })));
  store.set('ideas', state.ideas);
  store.set('changes', state.changes);
}

/* ---------- Doodle the pencil ---------- */
const doodleSrc = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 200;
  const rc = rough.canvas(cv);
  const o = (x: object = {}) => ({ roughness: 1.4, strokeWidth: 3, stroke: '#2b2733', fillStyle: 'solid', ...x });
  rc.polygon([[60, 40], [140, 40], [140, 150], [100, 195], [60, 150]], o({ fill: '#ffd23f' }));
  rc.rectangle(60, 14, 80, 30, o({ fill: '#ff8fb1' }));
  rc.polygon([[85, 178], [115, 178], [100, 196]], o({ fill: '#2b2733' }));
  for (const x of [84, 116]) {
    rc.circle(x, 88, 22, o({ fill: '#fff', strokeWidth: 2 }));
    rc.circle(x + 2, 90, 8, o({ fill: '#2b2733', strokeWidth: 1 }));
  }
  rc.arc(100, 115, 40, 26, 0.2, Math.PI - 0.2, false, o({ fillStyle: 'hachure', fill: undefined }));
  return cv.toDataURL();
})();
document.querySelectorAll<HTMLImageElement>('.doodle-mini, .doodle-big').forEach((i) => (i.src = doodleSrc));

/* ---------- rendering ---------- */
const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);

function bubble(role: 'doodle' | 'kid', html: string, cls = '') {
  const msg = document.createElement('div');
  msg.className = `msg ${role}`;
  if (role === 'doodle') msg.innerHTML = `<img class="face" src="${doodleSrc}" alt="" />`;
  const b = document.createElement('div');
  b.className = `bubble ${cls}`;
  b.innerHTML = html;
  msg.append(b);
  messagesEl.append(msg);
  messagesEl.scrollTo({ top: messagesEl.scrollHeight, behavior: 'smooth' });
  return msg;
}

function renderTurn(t: Turn, tags: string[] = []) {
  const img = t.image ? `<img src="${t.image}" alt="your drawing" />` : t.hadImage ? `<span class="tag">🖍️ drawing</span>` : '';
  const tagHtml = tags.map((x) => `<span class="tag">${esc(x)}</span>`).join('');
  bubble(t.role === 'user' ? 'kid' : 'doodle', `${esc(t.text)}${img}${tagHtml ? `<div>${tagHtml}</div>` : ''}`);
}

function setSuggestions(list: string[]) {
  suggestionsEl.innerHTML = '';
  list.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.type = 'button';
    b.textContent = s;
    b.style.animationDelay = `${i * 0.05}s`;
    b.onclick = () => send(s);
    suggestionsEl.append(b);
  });
  // She can stop designing whenever she likes, not only when Doodle runs out of questions.
  if (list.length) {
    const done = document.createElement('a');
    done.className = 'chip done';
    done.href = '/play';
    done.textContent = "🎮 I'm done, let's play!";
    done.onclick = () => {
      save();
      speechSynthesis?.cancel();
    };
    suggestionsEl.append(done);
  }
}

const settingNames: Record<string, string> = {
  'car.name': 'Car name', 'car.bodyColor': 'Car color', 'car.roofColor': 'Roof color', 'car.hotTubColor': 'Hot tub water',
  'car.rocketFlameColor': 'Rocket flames', 'car.features': 'Car features', 
  'player.speed': 'Running speed', 'player.jump': 'Jump height',
  'player.airJumps': 'Air flaps', 'player.glideFallSpeed': 'Glide speed', 'world.sparkleColor': 'Star color',
  'world.sparkleCount': 'Number of stars', 'world.gravity': 'Gravity', roughness: 'Crayon wobble',
};

function renderNotebook() {
  const changes = $('#changes');
  const latest = new Map(state.changes.map((c) => [c.setting, c.value])); // newest value per setting
  changes.innerHTML = latest.size
    ? [...latest].map(([k, v]) => {
        const sw = /^#[0-9a-f]{6}$/i.test(v) ? `<span class="swatch" style="background:${v}"></span>` : '';
        return `<li><strong>${esc(settingNames[k] ?? k)}</strong>${/^#/.test(v) ? '' : esc(v)}${sw}</li>`;
      }).join('')
    : `<li class="empty">Nothing yet. Decide something and Doodle will put it in the game!</li>`;

  const ideas = $('#ideas');
  ideas.innerHTML = state.ideas.length
    ? [...state.ideas].reverse().map((i) => `<li><strong>${esc(i.title)}</strong><q>${esc(i.her_words)}</q></li>`).join('')
    : `<li class="empty">Your ideas will show up here.</li>`;
}

/* ---------- rooms being built (no grown-up needed) ---------- */
type Building = { name: string; ready: string };

/** Ask the server which rooms are still building, and draw a live clock. */
let buildingPending = false;
let lastBuildFetch = 0;

async function renderBuilding() {
  // Cheap when idle: only hit the server once a second while something is actually building.
  if (!buildingPending && Date.now() - lastBuildFetch < 10_000) return;
  lastBuildFetch = Date.now();
  const el = $('#building');
  let rooms: Building[] = [];
  try {
    const r = await fetch('/api/design', { cache: 'no-store' });
    if (r.ok) {
      const plan = (await r.json()).plan?.rooms ?? [];
      rooms = plan.filter((x: any) => x.build?.status === 'building').map((x: any) => ({ name: x.name, ready: x.build.ready }));
    }
  } catch { /* off: keep the list as it was */ }
  buildingPending = rooms.length > 0;
  el.innerHTML = rooms.length
    ? rooms.map((r) => {
        const left = Math.max(0, Math.ceil((new Date(r.ready).getTime() - Date.now()) / 1000));
        return `<li>🏗️ <strong>${esc(r.name)}</strong>${left ? `ready in ${clock(left)}` : 'almost ready…'}</li>`;
      }).join('')
    : '<li class="empty">Nothing being built right now. Design a room and it builds itself!</li>';
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// Tick every second while a room is building, so she can watch it.
setInterval(() => void renderBuilding(), 1000);
void renderBuilding();

/* ---------- reading aloud (off by default) ---------- */
function speak(text: string) {
  if (!state.readAloud || !('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/[\p{Extended_Pictographic}️]/gu, ''));
  const voices = speechSynthesis.getVoices();
  u.voice = voices.find((v) => /Samantha|Karen|Moira|Google US English/.test(v.name)) ?? voices.find((v) => v.lang.startsWith('en')) ?? null;
  u.pitch = 1.15;
  speechSynthesis.speak(u);
}
const readBtn = $('#read-aloud');
const paintRead = () => readBtn.setAttribute('aria-pressed', String(state.readAloud));
paintRead();
readBtn.onclick = () => {
  state.readAloud = !state.readAloud;
  store.set('readAloud', state.readAloud);
  if (!state.readAloud) speechSynthesis?.cancel();
  paintRead();
};

/* ---------- talking to Doodle ---------- */
async function send(text: string, image?: string) {
  text = text.trim();
  if ((!text && !image) || state.busy) return;
  state.busy = true;
  $<HTMLButtonElement>('#send').disabled = true;
  setSuggestions([]);
  input.value = '';
  autosize();

  const turn: Turn = { role: 'user', text: text || 'Here is my drawing!', image };
  state.turns.push(turn);
  renderTurn(turn);
  const typing = bubble('doodle', '<span>●</span><span>●</span><span>●</span>', 'typing');

  let reply: Turn | null = null;
  let suggestions: string[] = [];
  let tags: string[] = [];

  if (state.ai) {
    try {
      const r = await fetch('/api/studio/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: state.sessionId, designer: state.designer, turns: state.turns, adventuresDone: adventuresDone() }),
      });
      if (r.ok) {
        const j = await r.json();
        reply = { role: 'assistant', text: j.reply || 'Ooh! Tell me more!' };
        suggestions = j.suggestions ?? [];
        for (const idea of j.ideas ?? []) state.ideas.push(idea);
        for (const ch of j.changes ?? []) {
          state.changes.push(ch);
          tags.push(`🎮 ${settingNames[ch.setting] ?? ch.setting} changed in the game!`);
        }
      }
    } catch {
      /* fall through to the scripted chains */
    }
  }
  if (!reply) [reply, suggestions] = fallbackReply(text, image);

  typing.remove();
  delete turn.image; // never resend a drawing
  turn.hadImage = !!image || undefined;
  state.turns.push(reply);
  renderTurn(reply, tags);
  setSuggestions(suggestions);
  renderNotebook();
  void renderBuilding();
  speak(reply.text);
  save();
  state.busy = false;
  $<HTMLButtonElement>('#send').disabled = false;
}

/* ---------- fallback: scripted question chains (no API key) ---------- */
function fallbackAsk(q: Question): [Turn, string[]] {
  state.fallbackQuestion = q;
  return [{ role: 'assistant', text: q.ask }, q.choices.map((c) => `${c.emoji} ${c.label}`)];
}

function pickTopic(prefix = ''): [Turn, string[]] {
  state.fallback = { kind: 'pick' };
  const [t, s] = fallbackAsk({ topic: 'Pick', ask: 'What do you want to design?', choices: threads.map((t) => ({ emoji: t.emoji, label: t.topic })) });
  return [{ ...t, text: `${prefix}${t.text}` }, s];
}

function fallbackReply(text: string, image?: string): [Turn, string[]] {
  const plain = text.replace(/^[\p{Extended_Pictographic}️‍\s]+/u, '').trim() || 'my drawing';
  const f = state.fallback;
  const q = state.fallbackQuestion;
  if (q && q.topic !== 'Pick') {
    fetch('/api/studio/answer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: state.sessionId, designer: state.designer, topic: q.topic, question: q.ask, answer: plain, drawing: image }),
    }).catch(() => {});
  }

  if (f.kind === 'pick') {
    const thread = threads.find((t) => plain.toLowerCase().includes(t.topic.toLowerCase())) ?? threads[0];
    state.fallback = { kind: 'step', thread, step: 0, ctx: {} };
    return fallbackAsk(stepQ(state.fallback));
  }

  f.ctx[f.thread.steps[f.step].id] = plain;
  f.step++;
  if (f.step < f.thread.steps.length) return fallbackAsk(stepQ(f));

  const recap = f.thread.recap(f.ctx);
  state.ideas.push({ topic: f.thread.topic, title: f.thread.topic, her_words: recap });
  return pickTopic(`Look what you invented: ${recap}\n\n`);
}

function stepQ(f: Extract<Fallback, { kind: 'step' }>): Question {
  const s = f.thread.steps[f.step];
  return { topic: f.thread.topic, ask: s.ask(f.ctx), choices: s.choices(f.ctx), photo: s.photo };
}

/* ---------- composer ---------- */
function autosize() {
  input.style.height = 'auto';
  input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
}
input.addEventListener('input', autosize);
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    send(input.value);
  }
});
$<HTMLFormElement>('#composer').onsubmit = (e) => {
  e.preventDefault();
  send(input.value);
};

// Voice: fills the text box so she can check it before sending.
const SR: any = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
const voiceBtn = $('#btn-voice');
if (!SR) voiceBtn.hidden = true;
voiceBtn.onclick = () => {
  const rec = new SR();
  rec.lang = 'en-US';
  rec.interimResults = true;
  const before = input.value ? `${input.value} ` : '';
  voiceBtn.classList.add('listening');
  rec.onresult = (e: any) => {
    input.value = before + Array.from(e.results).map((r: any) => r[0].transcript).join('');
    autosize();
  };
  rec.onend = rec.onerror = () => voiceBtn.classList.remove('listening');
  rec.start();
};

// Photo of a drawing from her drawing app / Photos / camera.
const photoInput = $<HTMLInputElement>('#photo-input');
$('#btn-photo').onclick = () => !state.busy && photoInput.click();
photoInput.onchange = async () => {
  const file = photoInput.files?.[0];
  photoInput.value = '';
  if (file) send(input.value, await shrink(file));
};
async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
  const cv = document.createElement('canvas');
  cv.width = Math.round(img.width * scale);
  cv.height = Math.round(img.height * scale);
  cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/png');
}

$('#new-page').onclick = () => {
  if (state.busy || !confirm('Start a new page? Your ideas stay saved in the design notes.')) return;
  state.sessionId = newSessionId();
  state.turns = [];
  state.ideas = [];
  state.changes = [];
  save();
  messagesEl.innerHTML = '';
  renderNotebook();
  begin();
};

/* ================================================================
 * Start
 * ================================================================ */
async function begin() {
  try {
    const r = await fetch('/api/studio/status');
    state.ai = r.ok && (await r.json()).ai;
  } catch {
    state.ai = false;
  }
  $('#mode').textContent = state.ai ? '✨ Doodle is thinking with Claude' : 'Doodle is using its question chains';

  if (state.turns.length) {
    state.turns.forEach((t) => renderTurn(t));
    if (!state.ai) setSuggestions(pickTopic()[1]);
    return;
  }

  // First message from Doodle.
  if (state.ai) {
    const typing = bubble('doodle', '<span>●</span><span>●</span><span>●</span>', 'typing');
    try {
      const r = await fetch('/api/studio/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: state.sessionId, designer: state.designer, turns: [], adventuresDone: adventuresDone() }),
      });
      if (r.ok) {
        const j = await r.json();
        typing.remove();
        const t: Turn = { role: 'assistant', text: j.reply };
        state.turns.push(t);
        renderTurn(t);
        setSuggestions(j.suggestions ?? []);
        speak(t.text);
        save();
        return;
      }
    } catch {
      /* fall back */
    }
    typing.remove();
    state.ai = false;
  }
  const name = state.designer ? `Hi ${state.designer}! ` : 'Hi! ';
  const [t, s] = pickTopic(`${name}You're the game designer and I'm your helper. `);
  state.turns.push(t);
  renderTurn(t);
  setSuggestions(s);
  save();
}

renderNotebook();
const welcome = $('#welcome');
const nameInput = $<HTMLInputElement>('#name-input');
if (state.designer) {
  welcome.hidden = true;
  begin();
} else {
  $<HTMLFormElement>('#name-form').onsubmit = (e) => {
    e.preventDefault();
    state.designer = nameInput.value.trim();
    store.set('designer', state.designer);
    welcome.hidden = true;
    begin();
  };
}
speechSynthesis?.getVoices(); // iOS loads voices lazily
