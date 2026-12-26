import { openOverlay } from '../minigames/overlay';
import type { RoomKit } from './kit';
import { floorButtons, floorLabel, type FloorButton } from '../floors';
import { rideSeconds, rideSteps } from './lift-ride-math';

const CSS = `
.lf-wrap{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;padding:24px;text-align:center}
.lf-title{font-size:36px;font-weight:800}
.lf-display{position:relative;z-index:16;min-width:170px;height:120px;padding:0 24px;border-radius:24px;border:5px solid #fff;background:#10102a;color:#7dff9e;
  font:900 84px/110px "Courier New",monospace;box-shadow:0 0 30px rgba(41,255,122,.35)}
.lf-msg{min-height:40px;font-size:30px;font-weight:700}
.lf-grid{display:flex;flex-wrap:wrap;gap:18px;justify-content:center;max-width:720px}
.lf-btn{width:112px;height:112px;border-radius:56px;border:5px solid #fff;background:#2fd3ff;color:#06314a;font:900 58px "Avenir Next Rounded","Arial Rounded MT Bold",system-ui,sans-serif;
  box-shadow:0 6px 0 #0d86b0,0 10px 24px rgba(0,0,0,.35);cursor:pointer;touch-action:manipulation}
.lf-btn:active{transform:translateY(3px)}
.lf-btn.here{background:#ffd23f;color:#5a3b00;box-shadow:0 6px 0 #c28a00,0 10px 24px rgba(0,0,0,.35)}
.lf-btn.q{background:#ff7ac6;color:#51082f;box-shadow:0 6px 0 #c1357f,0 10px 24px rgba(0,0,0,.35)}
.lf-btn:disabled{opacity:.55}
.lf-door{position:absolute;top:0;bottom:0;width:0;z-index:15;background:linear-gradient(90deg,#aab6d0,#dfe6f5,#aab6d0);transition:width .6s ease}
.lf-door.l{left:0;border-right:6px solid #6b7799}.lf-door.r{right:0;border-left:6px solid #6b7799}
.lf-closed .lf-door{width:50%}
.lf-closed .lf-grid,.lf-closed .lf-title{visibility:hidden}
.lf-riding .arc-leave{display:none}
.lf-shake{animation:lf-shake .12s infinite}
@keyframes lf-shake{0%,100%{transform:translate(0,0)}25%{transform:translate(3px,-2px)}75%{transform:translate(-3px,2px)}}
`;
let styled = false;

/** A little two-note "ding" (silent when the browser has no audio yet). */
function ding() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ac = new Ctx();
    [880, 1320].forEach((f, i) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      const t = ac.currentTime + i * 0.18;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + 0.75);
    });
    setTimeout(() => void ac.close(), 1500);
  } catch { /* no sound is fine */ }
}

/**
 * The lift's number panel. Tap a floor: the doors close, the lift shakes while the counter climbs,
 * the new floor is built while the doors are shut, then "ding" and the doors open.
 * Leave (or Escape) works until you have picked a floor; during the ride nothing can interrupt it.
 */
export function openLiftPanel(kit: RoomKit): void {
  if (!styled) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    styled = true;
  }
  const from = kit.floors.current;
  let riding = false;
  let alive = true;

  // Registered BEFORE the overlay's own Escape handler, so it can stop it during a ride.
  const guard = (e: KeyboardEvent) => {
    if (riding && e.code === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); }
  };
  window.addEventListener('keydown', guard, true);

  const ov = openOverlay(kit);
  ov.cleanup(() => { alive = false; window.removeEventListener('keydown', guard, true); });
  ov.root.addEventListener('click', (e) => {
    if (riding && (e.target as HTMLElement).closest('.arc-leave')) e.stopImmediatePropagation();
  }, true);

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) => {
    const e = document.createElement(tag);
    e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const wrap = el('div', 'lf-wrap');
  const display = el('div', 'lf-display', floorLabel(from));
  const title = el('div', 'lf-title', 'Which floor?');
  const msg = el('div', 'lf-msg');
  const grid = el('div', 'lf-grid');
  wrap.append(title, display, grid, msg);
  ov.root.append(el('div', 'lf-door l'), el('div', 'lf-door r'), wrap);

  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  const buttons: HTMLButtonElement[] = [];

  async function ride(target: FloorButton) {
    riding = true;
    buttons.forEach((b) => (b.disabled = true));
    ov.root.classList.add('lf-riding');
    msg.textContent = '';
    ov.root.classList.add('lf-closed');
    await wait(700); // doors close
    if (!alive) return;
    ov.root.classList.add('lf-shake');
    const steps = rideSteps(from, target.floor);
    const each = (rideSeconds(from, target.floor) * 1000) / steps.length;
    for (const f of steps) {
      await wait(each);
      if (!alive) return;
      display.textContent = floorLabel(f);
    }
    try { kit.floors.go(target.floor); } catch (e) { console.error('lift: could not build the floor', e); }
    ding();
    ov.root.classList.remove('lf-shake');
    ov.root.classList.remove('lf-closed'); // doors open
    await wait(800);
    ov.close();
  }

  for (const b of floorButtons(kit.floors.rooms)) {
    const btn = el('button', `lf-btn${b.floor === from ? ' here' : ''}${b.unknown ? ' q' : ''}`, b.label);
    btn.type = 'button';
    btn.setAttribute('aria-label', b.unknown ? `Floor ${b.floor}, not built yet` : `Floor ${b.label}`);
    btn.addEventListener('click', () => {
      if (riding) return;
      if (b.floor === from) { msg.textContent = "You're already here!"; return; }
      void ride(b);
    });
    buttons.push(btn);
    grid.append(btn);
  }
}
