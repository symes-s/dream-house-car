import { holdable, makeButton, openOverlay, type MiniHost } from './overlay';
import { pocket, spend } from '../../snacks.ts';
import { pocketLine } from '../snack-words.ts';
import { calm } from '../../calm.ts';
import {
  TRACK, LOOPS, CARZ, clamp, ease, buildTrack, createRace, stepRace, loadSave, writeSave, recordResult, SPECS, DIFFICULTIES, RIVALS,
  type Difficulty, type RaceState, type RacerSave, type Thing,
} from './racer-logic';

/**
 * Sprinkle Speedway: the racing machine in the arcade.
 *
 * A bright, pseudo-3D road race on a 2D canvas. The car cruises at "100 mph", you steer between three
 * lanes, dodge cones, puddles and rolling donuts, ride boost pads, and whoosh round loopy loops.
 * Crashes cost real time, and three rivals (Minty, Blaze and Plum) really race you: pick Easy, Normal or Hard.
 * All of the rules live in racer-logic.ts (tested); this file draws the race and reads the buttons.
 * The track is the same every time (so she can learn it) and takes about 75 to 100 seconds.
 */

const DRAW = 170; // how far ahead we draw
const D = 10; // perspective: bigger = flatter
const STEP = 3; // road row height in px

/** The road bends: lateral centre line (in road half-widths) at world distance z. */
const curve = (z: number) => 5 * Math.sin(z / 520) + 2.4 * Math.sin(z / 215 + 1);

type Sprite = { zr: number; t: 'tree' | 'balloon' | 'gum' | 'thing' | 'ring' | 'finish' | 'rival'; lat: number; v: number; ref?: Thing };
type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; shape: 0 | 1 };

const FONT = '"Avenir Next Rounded","Arial Rounded MT Bold",ui-rounded,system-ui,sans-serif';
const CANDY = ['#ff6fb5', '#ffd23f', '#5de0b0', '#8f7bff', '#ff9a4d', '#4cc9ff'];

export function playRacer(kit: MiniHost, opts: { onWin: () => void }) {
  let won = false;
  const ov = openOverlay(kit, {
    onClose: () => {
      if (won) opts.onWin();
    },
  });
  const root = ov.root;

  const canvas = document.createElement('canvas');
  root.insertBefore(canvas, root.firstChild);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    ov.close();
    return;
  }
  const g = ctx;

  // ---- sizing ----
  let W = 800;
  let H = 600;
  let dpr = 1;
  let horizon = 240;
  let bw = 500;
  let u = 1;
  let bs = 120;
  const resize = () => {
    const r = root.getBoundingClientRect();
    W = Math.max(320, Math.floor(r.width));
    H = Math.max(240, Math.floor(r.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    horizon = H * 0.4;
    bw = Math.min(W * 0.72, H * 1.15);
    u = clamp(Math.min(W, H) / 800, 0.7, 1.25);
    bs = Math.max(90, Math.round(120 * u));
    layout();
  };

  // ---- touch controls ----
  const pressed = { left: false, right: false, boost: false };
  const keys = { left: false, right: false, boost: false };
  const mkHold = (label: string, key: 'left' | 'right' | 'boost', bg: string) => {
    const b = document.createElement('div');
    b.className = 'arc-hold';
    b.textContent = label;
    b.style.background = bg;
    b.style.fontSize = `${Math.round(bs * 0.42)}px`;
    b.style.userSelect = 'none';
    holdable(b, (d) => (pressed[key] = d));
    root.appendChild(b);
    return b;
  };
  const btnLeft = mkHold('◀', 'left', 'rgba(47,211,255,.55)');
  const btnRight = mkHold('▶', 'right', 'rgba(47,211,255,.55)');
  const btnBoost = mkHold('🚀', 'boost', 'rgba(255,170,40,.65)');
  function layout() {
    const m = 18;
    const set = (el: HTMLElement, left: number | null, right: number | null, w: number, h: number) => {
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
      el.style.bottom = `calc(${m}px + env(safe-area-inset-bottom))`;
      el.style.left = left === null ? 'auto' : `${left}px`;
      el.style.right = right === null ? 'auto' : `${right}px`;
    };
    set(btnLeft, m, null, bs, bs);
    set(btnRight, m + bs + 16, null, bs, bs);
    set(btnBoost, null, m, bs * 1.25, bs * 1.25);
    btnBoost.style.fontSize = `${Math.round(bs * 0.55)}px`;
  }

  // ---- keyboard ----
  const onKey = (down: boolean) => (e: KeyboardEvent) => {
    let hit = true;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = down;
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = down;
    else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      keys.boost = down;
      if (down && state === 'title') startRace();
    } else hit = false;
    if (hit) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  const kd = onKey(true);
  const ku = onKey(false);
  window.addEventListener('keydown', kd, true);
  window.addEventListener('keyup', ku, true);
  ov.cleanup(() => {
    window.removeEventListener('keydown', kd, true);
    window.removeEventListener('keyup', ku, true);
  });

  // ---- race state (the rules live in racer-logic; these are copies for drawing) ----
  const storage = (() => {
    try {
      return window.localStorage;
    } catch {
      return undefined;
    }
  })();
  let save: RacerSave = loadSave(storage);
  const things: Thing[] = buildTrack();
  let S: RaceState = createRace(save.difficulty, 1, things);
  S.phase = 'title';
  let state: 'title' | 'count' | 'race' | 'done' = 'title';
  let t = 0;
  let pos = 0;
  let v = 0;
  let carX = 0;
  let steerV = 0;
  let energy = 0.6;
  let padT = 0;
  let inv = 0;
  let raceT = 0;
  let stars = 0;
  let countT = 0;
  let roll = 0;
  let inLoop = false;
  let shake = 0;
  let flash = 0;
  let flashColor = '#fff';
  let endTimer = -1;
  let endShown = false;
  let winPending = false;
  let lastOffer = { newBest: false, offerHard: false };
  let popup = { text: '', t: 0, color: '#fff' };
  const particles: Particle[] = [];

  const sync = () => {
    state = S.phase;
    t = S.t;
    pos = S.pos;
    v = S.v;
    carX = S.carX;
    steerV = S.steerV;
    energy = S.energy;
    padT = S.padT;
    inv = S.inv;
    raceT = S.raceT;
    stars = S.stars;
    countT = S.countT;
    inLoop = S.loopIdx >= 0;
    roll = inLoop ? Math.PI * 2 * ease((pos - LOOPS[S.loopIdx].at) / LOOPS[S.loopIdx].len) : 0;
  };

  const say = (text: string, color = '#fff') => (popup = { text, t: 1.3, color });
  const burst = (x: number, y: number, n: number, colors: string[], speed: number, shape: 0 | 1 = 0) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.35 + Math.random());
      particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - speed * 0.4,
        life: 0.8 + Math.random() * 0.7, max: 1.5, color: colors[i % colors.length], size: 4 + Math.random() * 7, shape,
      });
    }
  };

  function resetRace() {
    const ate = spend();
    S = createRace(save.difficulty, (Math.random() * 1e9) | 0, things, ate);
    shake = 0; flash = 0; endTimer = -1; endShown = false; winPending = false;
    particles.length = 0;
    cover?.remove();
    cover = undefined;
    sync();
    if (ate.length) { say('SNACK POWER!', '#ffd23f'); popup.t = 2.6; }
  }
  const startRace = () => resetRace();

  // ---- covers (title and end screens) ----
  let cover: HTMLDivElement | undefined;
  const showCover = (build: (c: HTMLDivElement) => void) => {
    cover?.remove();
    const c = document.createElement('div');
    c.className = 'arc-cover';
    build(c);
    root.appendChild(c);
    cover = c;
  };
  const h1 = (c: HTMLElement, text: string) => {
    const e = document.createElement('h1');
    e.textContent = text;
    c.appendChild(e);
  };
  const para = (c: HTMLElement, text: string) => {
    const e = document.createElement('p');
    e.textContent = text;
    c.appendChild(e);
  };
  const row = (c: HTMLElement, ...btns: HTMLElement[]) => {
    const d = document.createElement('div');
    d.style.cssText = 'display:flex;gap:18px;flex-wrap:wrap;justify-content:center';
    btns.forEach((b) => d.appendChild(b));
    c.appendChild(d);
  };
  const chooseLevel = (d: Difficulty) => {
    save = { ...save, difficulty: d };
    writeSave(storage, save);
  };
  const ICON: Record<Difficulty, string> = { easy: '🙂', normal: '😎', hard: '🔥' };

  function showTitle() {
    S = createRace(save.difficulty, 1, things);
    S.phase = 'title';
    sync();
    showCover((c) => {
      h1(c, '🏁 Sprinkle Speedway 🏁');
      para(c, 'Race Minty, Blaze and Plum to the finish line! Dodge the cones, puddles and rolling donuts: a bump holds you up. Boost pads, stars and loopy loops make you super fast.');
      const have = pocket();
      if (have.length) para(c, pocketLine(have));
      const picks = DIFFICULTIES.map((d) => {
        const b = makeButton(`${ICON[d]} ${SPECS[d].label}`, d === save.difficulty ? 'gold' : '', () => {
          chooseLevel(d);
          showTitle();
        });
        b.dataset.level = d;
        b.style.minHeight = '90px';
        b.style.minWidth = '210px';
        b.style.fontSize = '34px';
        b.style.flexDirection = 'column';
        const best = save.best[d];
        const sub = document.createElement('div');
        sub.style.cssText = 'font-size:18px;font-weight:700;opacity:.8;margin-top:-2px';
        sub.textContent = best ? `best ${best.toFixed(1)}s` : SPECS[d].blurb;
        b.appendChild(sub);
        return b;
      });
      row(c, ...picks);
      const go = makeButton('Tap to race!', 'gold', startRace);
      go.dataset.go = '1';
      go.style.minHeight = '110px';
      go.style.fontSize = '44px';
      go.style.padding = '0 60px';
      row(c, go);
      para(c, '◀ ▶ steer   ·   hold 🚀 to boost   (keys: arrows or A/D, Space)');
    });
  }

  function showEnd(win: boolean) {
    endShown = true;
    const res = S.result!;
    const winner = S.rivals.filter((r) => r.doneAt >= 0).sort((x, y) => x.doneAt - y.doneAt)[0];
    const best = save.best[S.difficulty];
    const changeLevel = () => makeButton('Change level', '', showTitle);
    showCover((c) => {
      if (win) {
        h1(c, 'You WON! 🏆🍦');
        para(c, `You crossed the finish line first, in ${raceT.toFixed(1)} seconds!${lastOffer.newBest ? ' That is your best time yet! ⭐' : best ? ` (Your best is ${best.toFixed(1)}s.)` : ''} Your ice cream trophy is waiting for you in the arcade!`);
        if (lastOffer.offerHard) {
          para(c, 'Ready for Hard? 🔥 You won Normal twice in a row!');
          row(c, makeButton('🔥 Try Hard!', 'gold', () => { chooseLevel('hard'); resetRace(); }), makeButton('🍦 Get my trophy!', 'pink', () => ov.close()));
          row(c, makeButton('Race again', '', resetRace), changeLevel());
        } else {
          row(c, makeButton('🍦 Get my trophy!', 'gold', () => ov.close()), makeButton('Race again', '', resetRace), changeLevel());
        }
      } else {
        h1(c, 'So close! 🏎️');
        const place = ['', '', '2nd', '3rd', '4th'][res.place];
        para(c, `${winner ? winner.p.name : 'A rival'} got there first, and you came ${place}. Boost pads, stars and loopy loops are your secret weapons. Try again?`);
        const again = makeButton('Try again!', 'gold', resetRace);
        again.style.minHeight = '110px';
        again.style.fontSize = '44px';
        again.style.padding = '0 60px';
        row(c, again);
        row(c, changeLevel(), makeButton('Leave', 'pink', () => ov.close()));
      }
    });
  }

  // ---- update ----
  function onEvents(events: ReturnType<typeof stepRace>) {
    for (const e of events) {
      switch (e.type) {
        case 'go':
          say('GO!', '#7dff9a');
          break;
        case 'loop':
          say('WHEEEEE! 🌀', '#ffd23f');
          break;
        case 'saved':
          say('Bubble saved you!', '#7fe0ff');
          burst(W / 2, H * 0.76, 18, ['#bff0ff', '#59c8ff', '#fff'], 260);
          break;
        case 'pad':
          say('BOOST! 🚀', '#ffd23f');
          flash = 0.2;
          flashColor = '#ffe27a';
          break;
        case 'star':
          burst(W / 2 + carX * 80, H * 0.7, 10, ['#fff7a0', '#ffd23f'], 220, 1);
          break;
        case 'crash':
          crash(e.soft);
          break;
        case 'rivalFirst':
          say(`${e.rival.name} is first!`, '#ff9aa8');
          break;
        case 'finish': {
          winPending = e.win;
          if (e.win) won = true;
          const r = recordResult(save, S.difficulty, e.win, S.result!.time);
          save = r.save;
          lastOffer = { newBest: r.newBest, offerHard: r.offerHard };
          writeSave(storage, save);
          if (e.win) {
            say('YOU WIN! 🏆', '#ffd23f');
            burst(W / 2, H * 0.4, 70, CANDY, 520, 1);
          } else say('So close!', '#ffffff');
          endTimer = e.win ? 1.6 : 1.1;
          break;
        }
      }
    }
  }

  function crash(soft: boolean) {
    shake = soft ? 0.15 : 0.4;
    flash = soft ? 0.25 : 0.5;
    flashColor = soft ? '#7fe0ff' : '#ffffff';
    if (soft) {
      say('Splash!', '#7fe0ff');
      burst(W / 2, H * 0.78, 18, ['#bff0ff', '#59c8ff', '#fff'], 260);
    } else {
      say(['Oops!', 'Bonk!', 'Whoopsie!'][Math.floor(Math.random() * 3)], '#ffd23f');
      burst(W / 2, H * 0.76, 16, ['#ffd23f', '#ff9a4d', '#fff'], 300, 1);
    }
  }

  function update(dt: number) {
    if (popup.t > 0) popup.t -= dt;
    if (shake > 0) shake -= dt;
    if (flash > 0) flash -= dt;

    const steer = (pressed.right || keys.right ? 1 : 0) - (pressed.left || keys.left ? 1 : 0);
    const events = stepRace(S, { steer: steer as -1 | 0 | 1, boost: pressed.boost || keys.boost }, dt);
    sync();
    onEvents(events);
    if (inLoop && Math.random() < dt * 18) burst(Math.random() * W, Math.random() * H, 1, CANDY, 120, 1);

    if (state === 'done') {
      if (winPending && Math.random() < dt * 14) burst(Math.random() * W, -10, 3, CANDY, 160, 1);
      if (endTimer > 0) {
        endTimer -= dt;
        if (endTimer <= 0 && !endShown) showEnd(winPending);
      }
    }

    // particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 520 * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  // ---- drawing ----
  function sprite(zr: number) {
    const k = D / (D + zr);
    return { k, y: horizon + (H - horizon) * k, s: k * bw };
  }
  const sx = (zr: number, lat: number, s: number) => W / 2 + (curve(pos + zr) - curve(pos) + lat - carX) * s;

  function txt(str: string, x: number, y: number, size: number, fill: string, stroke = '#2a1566', lw = 0.14) {
    g.font = `900 ${size}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = size * lw;
    g.strokeStyle = stroke;
    g.strokeText(str, x, y);
    g.fillStyle = fill;
    g.fillText(str, x, y);
  }

  function drawBackdrop() {
    const sky = g.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#4aa8ff');
    sky.addColorStop(0.6, '#9fdcff');
    sky.addColorStop(1, '#ffe9c7');
    g.fillStyle = sky;
    g.fillRect(-W, -2 * H, 3 * W, horizon + 2 * H + 1);
    const shift = -(curve(pos + 160) - curve(pos)) * 30;
    // sun
    const sunX = W * 0.74 + shift * 0.2;
    const sunY = horizon * 0.5;
    const glow = g.createRadialGradient(sunX, sunY, 10, sunX, sunY, horizon * 0.5);
    glow.addColorStop(0, 'rgba(255,248,170,1)');
    glow.addColorStop(0.35, 'rgba(255,230,120,.55)');
    glow.addColorStop(1, 'rgba(255,230,120,0)');
    g.fillStyle = glow;
    g.fillRect(sunX - horizon, sunY - horizon, horizon * 2, horizon * 2);
    // fluffy clouds
    g.fillStyle = 'rgba(255,255,255,.92)';
    for (let i = 0; i < 5; i++) {
      const cx = ((i * 0.27 * W + shift * 0.35 + t * 6) % (W * 1.5)) - W * 0.25;
      const cy = horizon * (0.18 + (i % 3) * 0.17);
      const r = 20 + (i % 3) * 8;
      g.beginPath();
      g.arc(cx, cy, r, 0, 7);
      g.arc(cx + r * 1.1, cy + 4, r * 0.85, 0, 7);
      g.arc(cx - r * 1.1, cy + 6, r * 0.75, 0, 7);
      g.fill();
    }
    // candy hills, two layers
    const hill = (col: string, amp: number, wl: number, par: number, base: number) => {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(-W, horizon + 2);
      for (let x = -W; x <= 2 * W; x += 40) g.lineTo(x, horizon - base - amp * (0.5 + 0.5 * Math.sin((x + shift * par) / wl)));
      g.lineTo(2 * W, horizon + 2);
      g.fill();
    };
    hill('#b9a6ff', 70, 190, 0.6, 12);
    hill('#7fe3b3', 46, 120, 1, 2);
    // ground
    g.fillStyle = '#58d36b';
    g.fillRect(-W, horizon, 3 * W, 3 * H);
  }

  function drawRoad() {
    const c0 = curve(pos);
    const hh = H - horizon;
    for (let y = horizon + 1; y < H; y += STEP) {
      const ym = y + STEP / 2;
      const k = (ym - horizon) / hh;
      if (k <= 0.004) continue;
      const zr = D / k - D;
      const zw = pos + zr;
      const s = k * bw;
      const cx = W / 2 + (curve(zw) - c0 - carX) * s;
      const par = Math.floor(zw / 10) & 1;
      if (par) {
        g.fillStyle = '#62de75';
        g.fillRect(-W, y, 3 * W, STEP + 0.6);
      }
      g.fillStyle = par ? '#ff5a8a' : '#ffffff';
      g.fillRect(cx - s * 1.15, y, s * 2.3, STEP + 0.6);
      g.fillStyle = par ? '#5a5ea0' : '#686cae';
      g.fillRect(cx - s, y, s * 2, STEP + 0.6);
      if (((zw / 7) | 0) % 2 === 0) {
        g.fillStyle = 'rgba(255,255,255,.9)';
        const lw = Math.max(1, s * 0.022);
        g.fillRect(cx - s * 0.31 - lw / 2, y, lw, STEP + 0.6);
        g.fillRect(cx + s * 0.31 - lw / 2, y, lw, STEP + 0.6);
      }
      // finish line: a chequered stripe across the road
      if (zw >= TRACK && zw < TRACK + 9) {
        const cols = 14;
        for (let i = 0; i < cols; i++) {
          if (((i + Math.floor((zw - TRACK) / 3)) & 1) === 0) continue;
          g.fillStyle = '#16122e';
          g.fillRect(cx - s + (i * 2 * s) / cols, y, (2 * s) / cols + 0.6, STEP + 0.6);
        }
      }
    }
  }

  function drawCarBack(x: number, y: number, w: number, body: string, dark: string, accent: string, lean: number, flame: number, blink: boolean) {
    const k = w / 100;
    g.save();
    g.translate(x, y);
    g.rotate(lean);
    g.scale(k, k);
    if (blink) g.globalAlpha = 0.45;
    g.fillStyle = 'rgba(30,20,70,.3)';
    g.beginPath();
    g.ellipse(0, 2, 56, 9, 0, 0, 7);
    g.fill();
    // wheels
    g.fillStyle = '#1d1740';
    g.beginPath(); g.roundRect(-52, -24, 16, 26, 5); g.fill();
    g.beginPath(); g.roundRect(36, -24, 16, 26, 5); g.fill();
    // flames
    if (flame > 0) {
      for (const sx2 of [-33, 33]) {
        const gr = g.createRadialGradient(sx2, -18, 2, sx2, -14, 26 * flame);
        gr.addColorStop(0, 'rgba(255,255,200,1)');
        gr.addColorStop(0.4, 'rgba(255,170,40,.9)');
        gr.addColorStop(1, 'rgba(255,80,20,0)');
        g.fillStyle = gr;
        g.fillRect(sx2 - 30, -50, 60, 70);
      }
    }
    // body
    g.fillStyle = body;
    g.beginPath(); g.roundRect(-48, -40, 96, 34, 14); g.fill();
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.beginPath(); g.roundRect(-40, -38, 80, 7, 4); g.fill();
    // cabin
    g.fillStyle = dark;
    g.beginPath();
    g.moveTo(-34, -40); g.lineTo(-24, -64); g.lineTo(24, -64); g.lineTo(34, -40);
    g.closePath(); g.fill();
    g.fillStyle = '#c8efff';
    g.beginPath();
    g.moveTo(-27, -42); g.lineTo(-20, -60); g.lineTo(20, -60); g.lineTo(27, -42);
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.7)';
    g.beginPath(); g.moveTo(-14, -42); g.lineTo(-8, -60); g.lineTo(-2, -60); g.lineTo(-8, -42); g.closePath(); g.fill();
    // spoiler
    g.fillStyle = dark;
    g.fillRect(-30, -74, 5, 12);
    g.fillRect(25, -74, 5, 12);
    g.fillStyle = accent;
    g.beginPath(); g.roundRect(-50, -82, 100, 10, 5); g.fill();
    // tail lights and plate
    g.fillStyle = '#ff2d4d';
    g.beginPath(); g.roundRect(-44, -32, 22, 11, 4); g.fill();
    g.beginPath(); g.roundRect(22, -32, 22, 11, 4); g.fill();
    g.fillStyle = '#fff';
    g.beginPath(); g.roundRect(-13, -28, 26, 14, 3); g.fill();
    g.fillStyle = dark;
    g.fillRect(-9, -24, 18, 4);
    g.restore();
  }

  function drawSprite(sp: Sprite) {
    const { k, y, s } = sprite(sp.zr);
    if (sp.zr < 0.6 || k <= 0.01) return;
    const x = sx(sp.zr, sp.lat, s);
    g.globalAlpha = clamp((DRAW - sp.zr) / 35, 0, 1);
    switch (sp.t) {
      case 'tree': {
        const col = CANDY[sp.v % CANDY.length];
        g.fillStyle = '#fff6e8';
        g.fillRect(x - s * 0.035, y - s * 0.75, s * 0.07, s * 0.75);
        g.fillStyle = col;
        g.beginPath(); g.arc(x, y - s * 0.95, s * 0.3, 0, 7); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.85)';
        g.lineWidth = Math.max(1, s * 0.05);
        g.beginPath();
        g.arc(x, y - s * 0.95, s * 0.2, 0, 4.4);
        g.arc(x, y - s * 0.95, s * 0.1, 3, 7.2);
        g.stroke();
        break;
      }
      case 'balloon': {
        const col = CANDY[(sp.v + 2) % CANDY.length];
        g.strokeStyle = '#ffffff';
        g.lineWidth = Math.max(1, s * 0.015);
        g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - s * 0.95); g.stroke();
        g.fillStyle = col;
        g.beginPath(); g.ellipse(x, y - s * 1.2, s * 0.2, s * 0.26, 0, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,.55)';
        g.beginPath(); g.ellipse(x - s * 0.07, y - s * 1.3, s * 0.05, s * 0.09, 0.4, 0, 7); g.fill();
        break;
      }
      case 'gum': {
        const col = CANDY[(sp.v + 4) % CANDY.length];
        g.fillStyle = col;
        g.beginPath(); g.ellipse(x, y, s * 0.32, s * 0.3, 0, Math.PI, 0); g.fill();
        g.fillStyle = 'rgba(255,255,255,.5)';
        g.beginPath(); g.ellipse(x - s * 0.1, y - s * 0.16, s * 0.07, s * 0.04, -0.4, 0, 7); g.fill();
        break;
      }
      case 'thing': {
        const th = sp.ref!;
        drawThing(th, x, y, s);
        break;
      }
      case 'ring': {
        const R = s * 1.45;
        const cy = y - R * 0.92;
        g.lineWidth = Math.max(3, s * 0.2);
        g.lineCap = 'butt';
        for (let i = 0; i < 16; i++) {
          g.strokeStyle = i % 2 ? '#ffd23f' : '#ff5a8a';
          g.beginPath();
          g.arc(x, cy, R, (i / 16) * Math.PI * 2, ((i + 1) / 16) * Math.PI * 2 + 0.02);
          g.stroke();
        }
        g.lineWidth = Math.max(1, s * 0.04);
        g.strokeStyle = 'rgba(255,255,255,.8)';
        g.beginPath(); g.arc(x, cy, R - s * 0.12, 0, Math.PI * 2); g.stroke();
        break;
      }
      case 'finish': {
        const w = s * 1.45;
        g.fillStyle = '#ffffff';
        g.fillRect(x - w - s * 0.06, y - s * 1.7, s * 0.12, s * 1.7);
        g.fillRect(x + w - s * 0.06, y - s * 1.7, s * 0.12, s * 1.7);
        const top = y - s * 1.75;
        const bh = s * 0.5;
        const cols = 16;
        for (let i = 0; i < cols; i++) {
          for (let j = 0; j < 3; j++) {
            g.fillStyle = (i + j) & 1 ? '#16122e' : '#ffffff';
            g.fillRect(x - w + (i * 2 * w) / cols, top + (j * bh) / 3, (2 * w) / cols + 0.5, bh / 3 + 0.5);
          }
        }
        if (s > 24) txt('FINISH', x, top + bh + s * 0.2, Math.max(14, s * 0.3), '#ffd23f');
        break;
      }
      case 'rival': {
        const w = s * 0.4;
        const rp = RIVALS[sp.v];
        drawCarBack(x, y, w, rp.color, rp.dark, rp.accent, Math.sin(t * 2 + sp.v) * 0.03, S.rivals[sp.v].zoom > 0 ? 0.7 : 0, false);
        break;
      }
    }
    g.globalAlpha = 1;
  }

  function drawThing(th: Thing, x: number, y: number, s: number) {
    switch (th.kind) {
      case 'cone': {
        const w = s * 0.2;
        const h = s * 0.38;
        g.fillStyle = '#ff7a2f';
        g.beginPath(); g.moveTo(x - w * 0.55, y - s * 0.04); g.lineTo(x, y - h); g.lineTo(x + w * 0.55, y - s * 0.04); g.closePath(); g.fill();
        g.fillStyle = '#ffffff';
        g.beginPath(); g.moveTo(x - w * 0.34, y - h * 0.5); g.lineTo(x + w * 0.34, y - h * 0.5); g.lineTo(x + w * 0.22, y - h * 0.72); g.lineTo(x - w * 0.22, y - h * 0.72); g.closePath(); g.fill();
        g.fillStyle = '#e65c10';
        g.beginPath(); g.roundRect(x - w * 0.7, y - s * 0.06, w * 1.4, s * 0.06, s * 0.02); g.fill();
        break;
      }
      case 'puddle': {
        g.fillStyle = '#4db9f5';
        g.beginPath(); g.ellipse(x, y - s * 0.02, s * 0.34, s * 0.075, 0, 0, 7); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.8)';
        g.lineWidth = Math.max(1, s * 0.012);
        const r = 0.5 + 0.5 * Math.sin(t * 3 + th.phase);
        g.beginPath(); g.ellipse(x - s * 0.05, y - s * 0.02, s * 0.12 * (0.5 + r), s * 0.025 * (0.5 + r), 0, 0, 7); g.stroke();
        break;
      }
      case 'donut': {
        const R = s * 0.2;
        const cy = y - R * 1.05;
        g.save();
        g.translate(x, cy);
        g.rotate(t * 3 + th.phase);
        g.fillStyle = '#e9a357';
        g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
        g.fillStyle = '#ff8fc7';
        g.beginPath(); g.arc(0, 0, R * 0.9, 0, 7); g.fill();
        g.fillStyle = '#5a5ea0';
        g.beginPath(); g.arc(0, 0, R * 0.34, 0, 7); g.fill();
        const sprinkle = ['#fff', '#ffd23f', '#5de0b0', '#8f7bff'];
        for (let i = 0; i < 8; i++) {
          g.save();
          g.rotate(i * 0.8);
          g.fillStyle = sprinkle[i % 4];
          g.fillRect(R * 0.58, -R * 0.04, R * 0.22, R * 0.08);
          g.restore();
        }
        g.restore();
        g.fillStyle = 'rgba(30,20,70,.25)';
        g.beginPath(); g.ellipse(x, y - s * 0.01, R * 0.9, R * 0.18, 0, 0, 7); g.fill();
        break;
      }
      case 'pad': {
        const w = s * 0.2;
        const pulse = 0.65 + 0.35 * Math.sin(t * 8);
        g.fillStyle = `rgba(255,214,60,${0.55 + 0.35 * pulse})`;
        g.beginPath(); g.roundRect(x - w, y - s * 0.07, w * 2, s * 0.07, s * 0.02); g.fill();
        g.fillStyle = '#fff6b0';
        for (let i = 0; i < 3; i++) {
          const yy = y - s * (0.015 + i * 0.02);
          g.beginPath(); g.moveTo(x - w * 0.6, yy); g.lineTo(x, yy - s * 0.035); g.lineTo(x + w * 0.6, yy); g.lineTo(x + w * 0.6, yy - s * 0.01); g.lineTo(x, yy - s * 0.045); g.lineTo(x - w * 0.6, yy - s * 0.01); g.closePath(); g.fill();
        }
        break;
      }
      case 'star': {
        const R = s * 0.15;
        g.save();
        g.translate(x, y - s * 0.3);
        g.scale(Math.max(0.15, Math.abs(Math.cos(t * 3 + th.phase))), 1);
        g.fillStyle = '#ffd23f';
        g.strokeStyle = '#fff6b0';
        g.lineWidth = Math.max(1, R * 0.2);
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const rr = i % 2 ? R * 0.45 : R;
          g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        g.closePath(); g.fill(); g.stroke();
        g.restore();
        break;
      }
    }
  }

  const sprites: Sprite[] = [];
  function collect() {
    sprites.length = 0;
    const first = Math.floor((pos + 1) / 14);
    for (let k = first; k * 14 < pos + DRAW; k++) {
      const zr = k * 14 - pos;
      if (zr < 1) continue;
      const h = Math.imul(k + 7, 2654435761) >>> 0;
      for (const side of [-1, 1]) {
        const hh = (h >>> (side < 0 ? 3 : 9)) >>> 0;
        const lat = side * (1.42 + (hh % 100) / 100 * 1.1);
        const type = hh % 7;
        sprites.push({ zr, t: type < 3 ? 'tree' : type < 5 ? 'balloon' : 'gum', lat, v: hh >> 4 });
      }
    }
    for (const th of things) {
      const zr = th.z - pos;
      if (zr < 0.6) continue;
      if (zr > DRAW) break;
      if (!th.gone) sprites.push({ zr, t: 'thing', lat: th.x, v: 0, ref: th });
    }
    for (const l of LOOPS) {
      const zr = l.at - pos;
      if (zr > 6 && zr < DRAW) sprites.push({ zr, t: 'ring', lat: 0, v: 0 });
    }
    const fz = TRACK - pos;
    if (fz > 1 && fz < DRAW) sprites.push({ zr: fz, t: 'finish', lat: 0, v: 0 });
    if (state !== 'title') {
      S.rivals.forEach((r, i) => {
        const rz = r.pos - pos;
        if (rz > 1 && rz < DRAW) sprites.push({ zr: rz, t: 'rival', lat: clamp(r.p.lane * 0.9 + Math.sin(t * 0.7 + i * 2.1) * 0.22, -0.8, 0.8), v: i });
      });
    }
    sprites.sort((a, b) => b.zr - a.zr);
  }

  function drawHud() {
    // progress bar
    const bx = W * 0.3;
    const bwid = W * 0.4;
    const by = Math.max(54, 40 * u) + 8;
    g.lineCap = 'round';
    g.lineWidth = 14 * u;
    g.strokeStyle = 'rgba(20,10,60,.55)';
    g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + bwid, by); g.stroke();
    g.lineWidth = 8 * u;
    g.strokeStyle = '#8f7bff';
    g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + bwid * clamp(pos / TRACK, 0, 1), by); g.stroke();
    g.font = `${Math.round(20 * u)}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const l of LOOPS) g.fillText('🌀', bx + (bwid * (l.at + l.len / 2)) / TRACK, by - 22 * u);
    g.fillText('🏁', bx + bwid + 20 * u, by);
    g.font = `${Math.round(26 * u)}px ${FONT}`;
    S.rivals.forEach((r) => {
      g.fillStyle = r.p.color;
      g.strokeStyle = '#fff';
      g.lineWidth = 3 * u;
      g.beginPath(); g.arc(bx + bwid * clamp(r.pos / TRACK, 0, 1), by, 9 * u, 0, 7); g.fill(); g.stroke();
    });
    g.fillText('🏎️', bx + bwid * clamp(pos / TRACK, 0, 1), by + 2);
    // time and stars
    txt(`${raceT.toFixed(1)}s`, W - 70 * u, 36 * u, 30 * u, '#ffffff');
    txt(`⭐ ${stars}`, W - 70 * u, 74 * u, 26 * u, '#ffd23f');
    // place
    if (state === 'race' || state === 'done') {
      const place = S.result ? S.result.place : 1 + S.rivals.filter((r) => r.pos > pos).length;
      txt(['', '1st 🥇', '2nd', '3rd', '4th'][place], 100, 130, 30 * u, place === 1 ? '#ffd23f' : '#ffb3c1');
    }
    // speedometer
    const mph = Math.round(v * 2);
    const R = 82 * u;
    const cx = W - 20 - bs * 0.625;
    const cy = H - 20 - bs * 1.25 - 20 * u - R;
    g.fillStyle = 'rgba(16,8,50,.72)';
    g.beginPath(); g.arc(cx, cy, R + 8 * u, 0, 7); g.fill();
    const a0 = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    g.lineWidth = 12 * u;
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,255,255,.18)';
    g.beginPath(); g.arc(cx, cy, R - 10 * u, a0, a0 + sweep); g.stroke();
    const frac = clamp(mph / 180, 0, 1);
    g.strokeStyle = mph > 110 ? '#ffd23f' : '#5de0b0';
    g.beginPath(); g.arc(cx, cy, R - 10 * u, a0, a0 + sweep * frac); g.stroke();
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(255,255,255,.55)';
    for (let m = 0; m <= 180; m += 20) {
      const a = a0 + sweep * (m / 180);
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (R - 26 * u), cy + Math.sin(a) * (R - 26 * u));
      g.lineTo(cx + Math.cos(a) * (R - 36 * u), cy + Math.sin(a) * (R - 36 * u));
      g.stroke();
    }
    const na = a0 + sweep * frac;
    g.strokeStyle = '#ff5a8a';
    g.lineWidth = 5 * u;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(na) * (R - 24 * u), cy + Math.sin(na) * (R - 24 * u)); g.stroke();
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(cx, cy, 6 * u, 0, 7); g.fill();
    txt(String(mph), cx, cy + R * 0.42, 34 * u, '#ffffff', '#2a1566');
    g.font = `800 ${Math.round(15 * u)}px ${FONT}`;
    g.fillStyle = '#bfe9ff';
    g.textAlign = 'center';
    g.fillText('MPH', cx, cy + R * 0.7);
    // boost meter beside the boost button
    const mx = W - 20 - bs * 1.25 - 30 * u;
    const mh = bs * 1.25;
    const my = H - 20 - mh;
    g.fillStyle = 'rgba(16,8,50,.7)';
    g.beginPath(); g.roundRect(mx - 12 * u, my, 24 * u, mh, 12 * u); g.fill();
    g.fillStyle = energy > 0.25 ? '#ffb02e' : '#ff6a6a';
    const eh = (mh - 6) * energy;
    g.beginPath(); g.roundRect(mx - 9 * u, my + 3 + (mh - 6 - eh), 18 * u, Math.max(0, eh), 9 * u); g.fill();

    // loop warning
    for (const l of LOOPS) {
      const zr = l.at - pos;
      if (state === 'race' && zr > 0 && zr < 130) txt('LOOPY LOOP ahead! 🌀', W / 2, H * 0.2, 36 * u, '#ffd23f');
    }
    // countdown
    if (state === 'count') {
      const n = Math.ceil(countT - 0.4);
      txt(n > 0 ? String(n) : 'GO!', W / 2, H * 0.35, 140 * u * (1 + (countT % 1) * 0.25), n > 0 ? '#ffffff' : '#7dff9a');
    }
    // popup
    if (popup.t > 0) {
      const a = clamp(popup.t / 0.4, 0, 1);
      g.globalAlpha = a;
      txt(popup.text, W / 2, H * 0.3 - (1.3 - popup.t) * 30, 64 * u, popup.color);
      g.globalAlpha = 1;
    }
  }

  function render() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.save();
    if (shake > 0 && !calm.on()) g.translate((Math.random() - 0.5) * 14 * shake * 2.5, (Math.random() - 0.5) * 10 * shake * 2.5);
    if (roll !== 0) {
      g.translate(W / 2, H * 0.55);
      g.rotate(roll);
      g.translate(-W / 2, -H * 0.55);
    }
    drawBackdrop();
    drawRoad();
    collect();
    for (const sp of sprites) drawSprite(sp);
    g.restore();

    // speed lines
    if (v > 62 || inLoop) {
      g.strokeStyle = `rgba(255,255,255,${inLoop ? 0.5 : 0.28})`;
      g.lineWidth = 3;
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2 + t * (inLoop ? 2 : 0.2);
        const r1 = Math.min(W, H) * (0.35 + 0.1 * Math.sin(t * 9 + i));
        g.beginPath();
        g.moveTo(W / 2 + Math.cos(a) * r1, H * 0.55 + Math.sin(a) * r1);
        g.lineTo(W / 2 + Math.cos(a) * (r1 + Math.min(W, H) * 0.25), H * 0.55 + Math.sin(a) * (r1 + Math.min(W, H) * 0.25));
        g.stroke();
      }
    }

    // the player's car stays put; the world moves around it
    if (state !== 'title') {
      const { y, s } = sprite(CARZ);
      const bob = Math.sin(t * 34) * 1.6 * clamp(v / 50, 0, 1.2);
      const blink = inv > 0 && state !== 'done' && Math.floor(t * 14) % 2 === 0 && !inLoop;
      const boosting = padT > 0 || ((pressed.boost || keys.boost) && energy > 0.02 && state === 'race');
      drawCarBack(W / 2, y + bob, s * 0.4, '#ff4f7b', '#6a1bff', '#ffd23f', steerV * 0.05 + (inLoop ? Math.sin(t * 20) * 0.02 : 0), boosting ? 0.8 + Math.random() * 0.3 : 0, blink);
    }

    if (flash > 0 && !calm.on()) {
      g.globalAlpha = clamp(flash * 1.4, 0, 0.6);
      g.fillStyle = flashColor;
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
    }
    for (const p of particles) {
      g.globalAlpha = clamp(p.life / 0.5, 0, 1);
      g.fillStyle = p.color;
      if (p.shape === 1) g.fillRect(p.x, p.y, p.size, p.size * 0.6);
      else {
        g.beginPath();
        g.arc(p.x, p.y, p.size * 0.6, 0, 7);
        g.fill();
      }
    }
    g.globalAlpha = 1;
    drawHud();
  }

  // ---- go ----
  let raf = 0;
  let last = performance.now();
  const frame = (now: number) => {
    if (!ov.isOpen()) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    raf = requestAnimationFrame(frame);
  };
  resize();
  showTitle();
  window.addEventListener('resize', resize);
  ov.cleanup(() => {
    window.removeEventListener('resize', resize);
    cancelAnimationFrame(raf);
  });
  raf = requestAnimationFrame(frame);
}
