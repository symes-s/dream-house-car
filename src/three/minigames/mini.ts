import { makeButton, openOverlay, type MiniHost } from './overlay';

/** Two small arcade games: Bonk-a-Bunny (whack-a-mole) and the Grabby Claw. Both are touch-first. */

const FONT = '"Avenir Next Rounded","Arial Rounded MT Bold",ui-rounded,system-ui,sans-serif';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, css: string, text = '') => {
  const e = document.createElement(tag);
  e.style.cssText = css;
  if (text) e.textContent = text;
  return e;
};

function endCover(root: HTMLElement, title: string, body: string, buttons: HTMLElement[]) {
  const c = el('div', '');
  c.className = 'arc-cover';
  c.appendChild(el('h1', '', title));
  c.appendChild(el('p', '', body));
  const row = el('div', 'display:flex;gap:18px;flex-wrap:wrap;justify-content:center');
  buttons.forEach((b) => row.appendChild(b));
  c.appendChild(row);
  root.appendChild(c);
  return c;
}

// ---------------------------------------------------------------- Bonk-a-Bunny
export function playWhack(kit: MiniHost, onDone: (score: number) => void) {
  const ov = openOverlay(kit);
  const root = ov.root;
  root.style.background = 'radial-gradient(ellipse at 50% 30%,#5b2fd6,#1b0b4d 70%)';
  const TIME = 25;
  let score = 0;
  let best = 0;
  let timeLeft = TIME;
  let running = false;
  let cover: HTMLElement | undefined;

  const hud = el('div', `position:absolute;top:max(14px,env(safe-area-inset-top));left:0;right:0;text-align:center;font:900 40px ${FONT};text-shadow:0 3px 0 #2a1566;pointer-events:none`);
  root.appendChild(hud);
  const size = 'min(86vh, 94vw)';
  const grid = el('div', `position:absolute;left:50%;top:54%;transform:translate(-50%,-50%);width:${size};max-width:760px;display:grid;grid-template-columns:repeat(3,1fr);gap:3.5%;`);
  root.appendChild(grid);

  type Hole = { box: HTMLElement; bunny: HTMLElement; up: boolean; until: number; hitUntil: number };
  const holes: Hole[] = [];
  for (let i = 0; i < 9; i++) {
    const box = el('div', 'position:relative;aspect-ratio:1/0.86;border-radius:50%/42%;overflow:hidden;cursor:pointer;touch-action:none;background:radial-gradient(ellipse at 50% 70%,#1a0d00 0%,#3b2210 55%,#7a4a22 100%);box-shadow:inset 0 -10px 0 rgba(0,0,0,.35),0 8px 0 #2a1566');
    const bunny = el('div', `position:absolute;left:0;right:0;bottom:-8%;text-align:center;font-size:clamp(70px,16vh,150px);line-height:1;transform:translateY(100%);transition:transform .11s ease-out;font-family:${FONT}`, '🐰');
    box.appendChild(bunny);
    grid.appendChild(box);
    const h: Hole = { box, bunny, up: false, until: 0, hitUntil: 0 };
    box.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!running || !h.up) return;
      h.up = false;
      h.hitUntil = performance.now() + 260;
      score++;
      bunny.textContent = '💥';
      bunny.style.transform = 'translateY(8%)';
    });
    holes.push(h);
  }

  const start = () => {
    cover?.remove();
    cover = undefined;
    score = 0;
    timeLeft = TIME;
    running = true;
    nextSpawn = performance.now() + 500;
    for (const h of holes) { h.up = false; h.bunny.style.transform = 'translateY(100%)'; }
  };
  const finish = () => {
    running = false;
    best = Math.max(best, score);
    for (const h of holes) h.bunny.style.transform = 'translateY(100%)';
    const msg = score >= 15 ? 'Wow, a bunny-bonking champion!' : score >= 8 ? 'Great bonking!' : 'Nice try! Bunnies are tricky.';
    cover = endCover(root, `You bonked ${score}! ${score >= 15 ? '🏆' : '⭐'}`, `${msg} Your best today is ${best}.`, [
      makeButton('Play again', 'gold', start),
      makeButton('Leave', 'pink', () => ov.close()),
    ]);
    onDone(score);
  };

  cover = endCover(root, '🐰 Bonk-a-Bunny! 🔨', 'Tap the bunnies when they pop up! Bonk as many as you can before the time runs out.', [
    (() => {
      const b = makeButton('Tap to play!', 'gold', start);
      b.style.minHeight = '100px';
      b.style.fontSize = '40px';
      return b;
    })(),
  ]);

  let nextSpawn = 0;
  let raf = 0;
  let last = performance.now();
  const frame = (now: number) => {
    if (!ov.isOpen()) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (running) {
      timeLeft -= dt;
      if (timeLeft <= 0) {
        timeLeft = 0;
        finish();
      } else if (now >= nextSpawn) {
        const idle = holes.filter((h) => !h.up && now > h.hitUntil);
        if (idle.length) {
          const h = idle[Math.floor(Math.random() * idle.length)];
          h.up = true;
          h.bunny.textContent = '🐰';
          h.bunny.style.transform = 'translateY(6%)';
          const hurry = 1 - (1 - timeLeft / TIME) * 0.35;
          h.until = now + (1100 + Math.random() * 500) * hurry;
        }
        nextSpawn = now + (650 + Math.random() * 350) * (1 - (1 - timeLeft / TIME) * 0.4);
      }
      for (const h of holes) {
        if (h.up && now > h.until) {
          h.up = false;
          h.bunny.style.transform = 'translateY(100%)';
        }
        if (!h.up && h.hitUntil && now > h.hitUntil) {
          h.hitUntil = 0;
          h.bunny.style.transform = 'translateY(100%)';
        }
      }
    }
    hud.textContent = `🐰 ${score}      ⏱ ${Math.ceil(timeLeft)}`;
    raf = requestAnimationFrame(frame);
  };
  ov.cleanup(() => cancelAnimationFrame(raf));
  raf = requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- Grabby Claw
const PRIZES = ['🧸', '🦄', '🐙', '🐸', '🍩', '🐼', '🦖', '🍭', '🐥', '🎀', '🚗', '🐬'];

export function playClaw(kit: MiniHost, onDone: (prizes: string[]) => void) {
  const ov = openOverlay(kit);
  const root = ov.root;
  root.style.background = 'radial-gradient(ellipse at 50% 20%,#ff7ac6,#4a1a8a 70%)';
  const LW = 800;
  const LH = 600;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    ov.close();
    return;
  }
  const g = ctx;
  canvas.width = LW * 2;
  canvas.height = LH * 2;
  canvas.style.cssText = 'position:absolute;left:50%;top:max(14px,calc(env(safe-area-inset-top)));transform:translateX(-50%);height:calc(100% - 140px);width:auto;aspect-ratio:4/3;max-width:96vw;touch-action:none;border-radius:28px';
  root.insertBefore(canvas, root.firstChild);

  const TRIES = 5;
  let tries = TRIES;
  let won: string[] = [];
  let pile: { x: number; e: string; gone: boolean; r: number }[] = [];
  let phase: 'ready' | 'sweep' | 'drop' | 'close' | 'rise' | 'carry' | 'release' | 'over' = 'ready';
  let clawX = 400;
  let dir = 1;
  let clawY = 0; // 0 = top, 1 = fully down
  let grabbed: (typeof pile)[number] | undefined;
  let phaseT = 0;
  let msg = '';
  let msgT = 0;
  let cover: HTMLElement | undefined;
  let fall = 0;
  let fallEmoji = '';

  const reset = () => {
    cover?.remove();
    cover = undefined;
    tries = TRIES;
    won = [];
    pile = [];
    const pool = [...PRIZES].sort(() => Math.random() - 0.5);
    for (let i = 0; i < 7; i++) pile.push({ x: 190 + i * 88 + (Math.random() - 0.5) * 20, e: pool[i], gone: false, r: (Math.random() - 0.5) * 0.4 });
    clawX = 400;
    dir = 1;
    clawY = 0;
    grabbed = undefined;
    phase = 'sweep';
    phaseT = 0;
    msg = 'Tap GRAB when the claw is over a prize!';
    msgT = 3;
  };

  const grab = () => {
    if (phase !== 'sweep') return;
    phase = 'drop';
    phaseT = 0;
  };

  const btn = makeButton('⬇ GRAB!', 'gold', grab);
  btn.style.cssText += ';position:absolute;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);min-width:300px;min-height:100px;font-size:44px;border-radius:50px;z-index:10';
  root.appendChild(btn);
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      grab();
    }
  };
  window.addEventListener('keydown', onKey, true);
  ov.cleanup(() => window.removeEventListener('keydown', onKey, true));
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    grab();
  });

  const finishUp = () => {
    phase = 'over';
    cover = endCover(
      root,
      won.length ? `You grabbed ${won.length}! ${won.join(' ')}` : 'Aww, so close! 🦀',
      won.length ? 'What a grabby claw champion!' : 'The claw is slippery. Try again!',
      [makeButton('Play again', 'gold', reset), makeButton('Leave', 'pink', () => ov.close())],
    );
    onDone(won);
  };

  cover = endCover(root, '🦀 Grabby Claw! 🧸', 'Wait for the claw to float over a prize, then tap GRAB! You get 5 tries.', [
    (() => {
      const b = makeButton('Tap to play!', 'gold', reset);
      b.style.minHeight = '100px';
      b.style.fontSize = '40px';
      return b;
    })(),
  ]);

  const FLOOR = 520;
  const TIP = 430;
  const draw = () => {
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, LW, LH);
    // cabinet
    const bg = g.createLinearGradient(0, 0, 0, LH);
    bg.addColorStop(0, '#fff0fb');
    bg.addColorStop(1, '#bfe9ff');
    g.fillStyle = bg;
    g.beginPath(); g.roundRect(0, 0, LW, LH, 28); g.fill();
    g.fillStyle = '#ff5fb0';
    g.fillRect(0, 0, LW, 46);
    g.fillStyle = '#fff';
    g.font = `900 30px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(`🦀 GRABBY CLAW    tries: ${'🟡'.repeat(tries)}${'⚪'.repeat(TRIES - tries)}`, LW / 2, 25);
    // floor and chute
    g.fillStyle = '#7b4fd8';
    g.fillRect(0, FLOOR, LW, LH - FLOOR);
    g.fillStyle = '#2a1566';
    g.beginPath(); g.roundRect(24, FLOOR - 40, 130, 100, 14); g.fill();
    g.fillStyle = '#ffd23f';
    g.font = `900 20px ${FONT}`;
    g.fillText('PRIZE', 89, FLOOR + 30);
    // prizes
    g.font = '84px serif';
    for (const p of pile) {
      if (p.gone) continue;
      if (p === grabbed && (phase === 'rise' || phase === 'carry')) continue;
      g.save();
      g.translate(p.x, FLOOR - 40);
      g.rotate(p.r);
      g.fillText(p.e, 0, 0);
      g.restore();
    }
    // rail
    g.fillStyle = '#ffd23f';
    g.fillRect(40, 56, LW - 80, 12);
    // claw
    const tipY = 90 + clawY * (TIP - 90);
    g.strokeStyle = '#6a6e8c';
    g.lineWidth = 8;
    g.beginPath(); g.moveTo(clawX, 62); g.lineTo(clawX, tipY - 24); g.stroke();
    g.fillStyle = '#ff9a4d';
    g.beginPath(); g.roundRect(clawX - 26, 50, 52, 24, 8); g.fill();
    g.fillStyle = '#8f93b3';
    g.beginPath(); g.arc(clawX, tipY - 24, 20, 0, 7); g.fill();
    const open = phase === 'drop' || phase === 'sweep' || phase === 'ready' ? 0.55 : phase === 'close' ? 0.55 * (1 - Math.min(1, phaseT / 0.35)) : phase === 'release' ? 0.55 * Math.min(1, phaseT / 0.3) : 0.12;
    g.strokeStyle = '#c9ccec';
    g.lineWidth = 9;
    g.lineCap = 'round';
    for (const sdir of [-1, 1]) {
      g.beginPath();
      g.moveTo(clawX + sdir * 12, tipY - 18);
      g.quadraticCurveTo(clawX + sdir * (46 + open * 40), tipY + 10, clawX + sdir * (30 + open * 50), tipY + 44);
      g.stroke();
    }
    if (grabbed && (phase === 'rise' || phase === 'carry')) {
      g.font = '84px serif';
      g.textBaseline = 'middle';
      g.fillText(grabbed.e, clawX, tipY + 50);
    }
    if (fall > 0) {
      g.font = '84px serif';
      g.fillText(fallEmoji, 89, FLOOR - 120 + (1 - fall) * 130);
    }
    if (msgT > 0) {
      g.font = `900 34px ${FONT}`;
      g.lineWidth = 6;
      g.strokeStyle = '#2a1566';
      g.strokeText(msg, LW / 2, 130);
      g.fillStyle = '#fff';
      g.fillText(msg, LW / 2, 130);
    }
  };

  let raf = 0;
  let last = performance.now();
  const frame = (now: number) => {
    if (!ov.isOpen()) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    phaseT += dt;
    if (msgT > 0) msgT -= dt;
    if (fall > 0) fall = Math.max(0, fall - dt * 1.4);
    if (phase === 'sweep') {
      clawX += dir * 240 * dt;
      if (clawX > 700) { clawX = 700; dir = -1; }
      if (clawX < 190) { clawX = 190; dir = 1; }
    } else if (phase === 'drop') {
      clawY = Math.min(1, phaseT / 0.8);
      if (clawY >= 1) {
        phase = 'close';
        phaseT = 0;
      }
    } else if (phase === 'close') {
      if (phaseT > 0.4) {
        let near: (typeof pile)[number] | undefined;
        let nd = Infinity;
        for (const p of pile) {
          const d = Math.abs(p.x - clawX);
          if (!p.gone && d < nd) { nd = d; near = p; }
        }
        grabbed = near && nd < 56 ? near : undefined;
        tries--;
        if (!grabbed) { msg = 'Almost! Try again!'; msgT = 1.6; }
        phase = 'rise';
        phaseT = 0;
      }
    } else if (phase === 'rise') {
      clawY = Math.max(0, 1 - phaseT / 0.8);
      if (clawY <= 0) {
        phase = grabbed ? 'carry' : tries > 0 ? 'sweep' : 'over';
        phaseT = 0;
        if (phase === 'over') finishUp();
      }
    } else if (phase === 'carry') {
      clawX += (89 - clawX) * Math.min(1, dt * 5);
      if (Math.abs(clawX - 89) < 6) {
        phase = 'release';
        phaseT = 0;
        clawX = 89;
      }
    } else if (phase === 'release') {
      if (grabbed && phaseT > 0.3) {
        grabbed.gone = true;
        won.push(grabbed.e);
        fallEmoji = grabbed.e;
        fall = 1;
        msg = `You got a ${grabbed.e}!`;
        msgT = 2;
        grabbed = undefined;
      }
      if (phaseT > 0.9) {
        clawX = 190;
        phase = tries > 0 && pile.some((p) => !p.gone) ? 'sweep' : 'over';
        phaseT = 0;
        if (phase === 'over') finishUp();
      }
    }
    draw();
    raf = requestAnimationFrame(frame);
  };
  ov.cleanup(() => cancelAnimationFrame(raf));
  raf = requestAnimationFrame(frame);
}
