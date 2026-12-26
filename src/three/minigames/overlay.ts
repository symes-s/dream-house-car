/**
 * A tiny helper for the arcade minigames: a full-screen overlay with a big "Leave" button,
 * Escape to quit, and everything cleaned up (listeners, RAF, DOM) when it closes.
 */

/** The bits of the room kit a minigame needs (RoomKit satisfies this). */
export type MiniHost = { host: HTMLElement; pause(): () => void };

export type Overlay = {
  root: HTMLDivElement;
  /** Run this when the overlay closes (listeners, timers, RAF). */
  cleanup(fn: () => void): void;
  close(): void;
  isOpen(): boolean;
};

const CSS = `
.arc-ov{position:fixed;inset:0;z-index:1000;background:#0b0724;touch-action:none;user-select:none;-webkit-user-select:none;
  -webkit-touch-callout:none;font-family:"Avenir Next Rounded","Arial Rounded MT Bold",ui-rounded,system-ui,sans-serif;color:#fff;overflow:hidden}
.arc-ov *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
.arc-ov canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
.arc-leave{position:absolute;z-index:30;top:max(14px,env(safe-area-inset-top));left:max(14px,env(safe-area-inset-left));
  min-width:150px;height:80px;padding:0 26px;border-radius:40px;border:4px solid #fff;background:#ff4d79;color:#fff;
  font-weight:800;font-size:28px;font-family:inherit;box-shadow:0 6px 0 #a3153f,0 10px 24px rgba(0,0,0,.35);cursor:pointer;touch-action:manipulation}
.arc-leave:active{transform:translateY(3px);box-shadow:0 3px 0 #a3153f}
.arc-btn{min-width:120px;min-height:80px;padding:0 30px;border-radius:40px;border:4px solid #fff;background:#2fd3ff;color:#06314a;
  font-weight:800;font-size:30px;font-family:inherit;box-shadow:0 6px 0 #0d86b0,0 10px 24px rgba(0,0,0,.35);cursor:pointer;touch-action:manipulation}
.arc-btn:active{transform:translateY(3px);box-shadow:0 3px 0 #0d86b0}
.arc-btn.gold{background:#ffd23f;color:#5a3b00;box-shadow:0 6px 0 #c28a00,0 10px 24px rgba(0,0,0,.35)}
.arc-btn.pink{background:#ff7ac6;color:#51082f;box-shadow:0 6px 0 #c1357f,0 10px 24px rgba(0,0,0,.35)}
.arc-cover{position:absolute;inset:0;z-index:20;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;
  background:radial-gradient(ellipse at center,rgba(20,10,60,.55),rgba(10,5,40,.88));text-align:center;padding:24px}
.arc-cover h1{margin:0;font-size:clamp(36px,7vw,78px);line-height:1.05;text-shadow:0 4px 0 #6a1bff,0 8px 24px rgba(0,0,0,.5)}
.arc-cover p{margin:0;font-size:clamp(20px,3vw,30px);opacity:.95;max-width:760px}
.arc-hold{position:absolute;z-index:10;display:flex;align-items:center;justify-content:center;border-radius:28px;border:4px solid rgba(255,255,255,.9);
  color:#fff;font-weight:900;touch-action:none;cursor:pointer;backdrop-filter:blur(2px)}
`;
let styled = false;

export function openOverlay(kit: MiniHost, opts: { onClose?: () => void; /** Escape: return true if it closed something smaller first. */ onEscape?: () => boolean } = {}): Overlay {
  if (!styled) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    styled = true;
  }
  const resume = kit.pause();
  const root = document.createElement('div');
  root.className = 'arc-ov';
  const leave = document.createElement('button');
  leave.className = 'arc-leave';
  leave.type = 'button';
  leave.textContent = '✖ Leave';
  root.appendChild(leave);
  kit.host.appendChild(root);

  const cleanups: (() => void)[] = [];
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    for (const fn of cleanups.splice(0).reverse()) {
      try { fn(); } catch { /* keep closing */ }
    }
    window.removeEventListener('keydown', onKey, true);
    root.remove();
    resume();
    opts.onClose?.();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (!opts.onEscape?.()) close();
    }
  };
  window.addEventListener('keydown', onKey, true);
  leave.addEventListener('click', close);
  return { root, cleanup: (fn) => cleanups.push(fn), close, isOpen: () => open };
}

/** A pointer-hold button (steer, boost): calls set(true) while a finger or mouse is down on it. */
export function holdable(el: HTMLElement, set: (down: boolean) => void) {
  const ids = new Set<number>();
  const down = (e: PointerEvent) => {
    e.preventDefault();
    ids.add(e.pointerId);
    try { el.setPointerCapture(e.pointerId); } catch { /* fine */ }
    set(true);
  };
  const up = (e: PointerEvent) => {
    ids.delete(e.pointerId);
    if (ids.size === 0) set(false);
  };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('lostpointercapture', up);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

export function makeButton(text: string, cls: string, onClick: () => void) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `arc-btn ${cls}`.trim();
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}
