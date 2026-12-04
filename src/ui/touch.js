import { canStartMove, spawnBase, sampleMove } from './touch-zones.js';

// Each thumb keeps its original owner until release, even across the midline.
export class TouchControls {
  constructor(root) {
    this._blocked = false;
    this.owners = new Map();
    this.held = new Set();
    this.taps = new Set();
    this.move = { x: 0, y: 0 };
    this.aim = { x: 0, y: 0 };
    this.direction = { x: 0, y: -1, reach: 0.5 };
    root.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('[data-stick], [data-action]');
      if (this.blocked || e.pointerType === 'mouse' || !el || this.owners.has(el) || e.button !== 0) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      this.owners.set(el, e.pointerId);
      el.classList.add('held');
      if (el.dataset.stick) this.updateStick(el, e);
      if (el.dataset.action) {
        this.held.add(el.dataset.action);
        this.taps.add(el.dataset.action);
      }
    });
    root.addEventListener('pointermove', (e) => {
      const el = e.target;
      if (el.dataset.stick && this.owners.get(el) === e.pointerId) this.updateStick(el, e);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(type, (e) => {
      if (this.owners.get(e.target) === e.pointerId) this.release(e.target, type !== 'pointerup', e);
    });
    const layer = root.ownerDocument?.getElementById('fieldTouchLayer');
    if (layer) this.bindMovement(root, layer);
    addEventListener('orientationchange', () => this.reset());
    globalThis.screen?.orientation?.addEventListener('change', () => this.reset());
    addEventListener('blur', () => this.reset());
    addEventListener('resize', () => this.reset());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.reset(); });
  }

  get blocked() { return this._blocked; }
  set blocked(value) {
    if (value && !this._blocked) this.reset();
    this._blocked = value;
  }

  bindMovement(hud, layer) {
    const ghost = hud.querySelector('#moveGhost'), ring = hud.querySelector('#moveBase');
    const mission = hud.querySelector('.mission');
    const paint = (e, follow) => {
      const { base, x, y } = sampleMove(this.base, e.clientX, e.clientY, follow);
      this.base = base;
      this.move.x = x; this.move.y = y;
      ring.style.setProperty('--base-x', `${base.x}px`);
      ring.style.setProperty('--base-y', `${base.y}px`);
      ring.style.setProperty('--dx', `${x * base.radius}px`);
      ring.style.setProperty('--dy', `${y * base.radius}px`);
    };
    // HUD controls are siblings above this layer: their presses never bubble here.
    // Keeping the canvas inside it also preserves the original desktop mouse target.
    layer.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' || e.button !== 0 || this.blocked || this.owners.has(layer) || !hud.dataset.mode
          || !ghost.getClientRects().length || getComputedStyle(ghost).visibility !== 'visible') return;
      const s = getComputedStyle(layer);
      const v = { width: innerWidth, height: innerHeight, missionBottom: mission.getBoundingClientRect().bottom,
        left: parseFloat(s.paddingLeft), right: parseFloat(s.paddingRight), top: parseFloat(s.paddingTop), bottom: parseFloat(s.paddingBottom) };
      if (!canStartMove(v, e.clientX, e.clientY)) return;
      e.preventDefault();
      layer.setPointerCapture(e.pointerId);
      this.owners.set(layer, e.pointerId);
      this.base = spawnBase(v, e.clientX, e.clientY);
      ring.style.setProperty('--radius', `${this.base.radius}px`);
      paint(e, false);
      hud.classList.add('moveOwned');
    });
    this.endMovement = () => {
      const id = this.owners.get(layer);
      if (id == null) return;
      this.owners.delete(layer); this.base = null;
      this.move.x = this.move.y = 0;
      hud.classList.remove('moveOwned');
      if (layer.hasPointerCapture(id)) layer.releasePointerCapture(id);
    };
    const finish = e => { if (this.owners.get(layer) === e.pointerId) this.endMovement(); };
    layer.addEventListener('lostpointercapture', e => { if (e.target === layer) finish(e); });
    // Capture may be transferred before its first move. In that case no loss event is
    // owed to the layer, and the next motion or lift can arrive on a different target.
    addEventListener('pointermove', e => {
      if (this.owners.get(layer) !== e.pointerId) return;
      if (layer.hasPointerCapture(e.pointerId)) paint(e, true);
      else this.endMovement();
    }, true);
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, finish, true);
  }

  updateStick(el, e) {
    const r = el.getBoundingClientRect(), radius = r.width * 0.34;
    const dx = (e.clientX - r.left - r.width / 2) / radius;
    const dy = (e.clientY - r.top - r.height / 2) / radius;
    const len = Math.hypot(dx, dy), v = this[el.dataset.stick];
    v.x = len < 0.12 ? 0 : dx / Math.max(1, len);
    v.y = len < 0.12 ? 0 : dy / Math.max(1, len);
    el.style.setProperty('--dx', `${v.x * radius}px`);
    el.style.setProperty('--dy', `${v.y * radius}px`);
    if (el.dataset.stick === 'aim') {
      // The recenter target is a finger-sized 44 px across, independent of the analog dead zone.
      if (e.type === 'pointerdown') this.aimTap = len * radius <= 22 ? {x:e.clientX, y:e.clientY, t:e.timeStamp} : null;
      if (this.aimTap && Math.hypot(e.clientX - this.aimTap.x, e.clientY - this.aimTap.y) > 8) this.aimTap = null;
      if (len >= 0.12) this.direction = { x: dx / len, y: dy / len, reach: Math.min(1, len) };
    }
  }
  release(el, cancelled, e) {
    const id = this.owners.get(el);
    this.owners.delete(el);
    if (el.dataset.stick === 'aim') {
      const a = this.aimTap;
      const tap = !cancelled && a && e.timeStamp - a.t <= 250 && Math.hypot(e.clientX - a.x, e.clientY - a.y) <= 8;
      if (tap && a.t - (this.lastAimTap ?? -Infinity) <= 300) { this.centerTap = true; this.lastAimTap = null; }
      else this.lastAimTap = tap ? e.timeStamp : null;
      this.aimTap = null;
    }
    if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
    el.classList.remove('held');
    if (el.dataset.stick) {
      this[el.dataset.stick].x = this[el.dataset.stick].y = 0;
      el.style.removeProperty('--dx'); el.style.removeProperty('--dy');
    }
    this.held.delete(el.dataset.action);
    if (cancelled) this.taps.delete(el.dataset.action);
  }
  reset() {
    this.endMovement?.();
    for (const el of this.owners.keys()) this.release(el, true);
    this.taps.clear();
    this.centerTap = false; this.lastAimTap = null;
  }
  active(action) { return this.held.has(action) || this.taps.has(action); }
  // A quick press between fixed simulation steps must still reach one step.
  consumed() { this.taps.clear(); }
}
