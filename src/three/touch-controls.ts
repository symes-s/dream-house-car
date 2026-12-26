/**
 * The on-screen controls for the 3D house on a touch screen (decision 0017):
 * a drawn walk joystick bottom-left, and drag-anywhere-on-the-right-half to look.
 * Pointer events with capture, so walking and looking work with two thumbs at once.
 */
const RADIUS = 70; // how far the knob can travel from the centre of the base, px
const HINT_KEY = 'dreamhouse.lookHintSeen';

export interface TouchHandlers {
  /** x: -1 left … 1 right, y: -1 forward … 1 back */
  onMove(x: number, y: number): void;
  /** drag distance in px since the last event */
  onLook(dx: number, dy: number): void;
}

export class TouchControls {
  private root = document.createElement('div');
  private knob = document.createElement('div');
  private base = document.createElement('div');
  private lookHint = document.createElement('div');
  private zone = document.createElement('div');
  private lookEl = document.createElement('div');
  private stick: number | null = null;
  private lookId: number | null = null;

  constructor(host: HTMLElement, private h: TouchHandlers) {
    this.root.id = 'three-touch';
    this.root.innerHTML = '<div id="three-look"></div>';
    const look = this.lookEl = this.root.querySelector<HTMLDivElement>('#three-look')!;

    const zone = this.zone;
    zone.id = 'three-stick-zone';
    this.base.id = 'three-stick';
    this.base.innerHTML = '<span class="a up">▲</span><span class="a dn">▼</span><span class="a lf">◀</span><span class="a rt">▶</span>';
    this.knob.id = 'three-stick-knob';
    this.base.appendChild(this.knob);
    zone.appendChild(this.base);
    this.root.appendChild(zone);

    this.lookHint.id = 'three-look-hint';
    this.lookHint.textContent = '👆 drag to look';
    look.appendChild(this.lookHint);
    let seen = false;
    try { seen = !!localStorage.getItem(HINT_KEY); } catch { /* storage blocked: treat as not seen */ }
    if (seen) this.lookHint.remove();
    host.appendChild(this.root);

    // walk
    const setStick = (e: PointerEvent) => {
      const r = this.base.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width / 2);
      let dy = e.clientY - (r.top + r.height / 2);
      const len = Math.hypot(dx, dy);
      if (len > RADIUS) { dx = (dx / len) * RADIUS; dy = (dy / len) * RADIUS; }
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.h.onMove(dx / RADIUS, dy / RADIUS);
    };
    const stickEnd = (e: PointerEvent) => {
      if (e.pointerId !== this.stick) return;
      this.stick = null;
      this.knob.style.transform = '';
      this.h.onMove(0, 0);
    };
    zone.addEventListener('pointerdown', (e) => {
      if (this.stick !== null) return;
      e.preventDefault();
      this.stick = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      setStick(e);
    });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === this.stick) { e.preventDefault(); setStick(e); } });
    zone.addEventListener('pointerup', stickEnd);
    zone.addEventListener('pointercancel', stickEnd);

    // look
    let lx = 0, ly = 0;
    look.addEventListener('pointerdown', (e) => {
      if (this.lookId !== null) return;
      e.preventDefault();
      this.lookId = e.pointerId; lx = e.clientX; ly = e.clientY;
      look.setPointerCapture(e.pointerId);
    });
    look.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lookId) return;
      e.preventDefault();
      this.h.onLook(e.clientX - lx, e.clientY - ly);
      lx = e.clientX; ly = e.clientY;
      if (this.lookHint.isConnected) { this.lookHint.remove(); try { localStorage.setItem(HINT_KEY, '1'); } catch { /* ignore */ } }
    });
    const lookEnd = (e: PointerEvent) => { if (e.pointerId === this.lookId) this.lookId = null; };
    look.addEventListener('pointerup', lookEnd);
    look.addEventListener('pointercancel', lookEnd);
    look.addEventListener('lostpointercapture', lookEnd);
    zone.addEventListener('lostpointercapture', stickEnd);
  }

  /** Let go of everything (the house was left, or a room paused it): forget both thumbs and release capture. */
  reset() {
    for (const [el, id] of [[this.zone, this.stick], [this.lookEl, this.lookId]] as const) {
      if (id !== null) { try { el.releasePointerCapture(id); } catch { /* already released */ } }
    }
    this.stick = null;
    this.lookId = null;
    this.knob.style.transform = '';
    this.h.onMove(0, 0);
  }
}
