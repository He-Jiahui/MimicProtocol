import { canStartMove, canStartAim, spawnBase, sampleMove } from './touch-zones.js';

import { armSkill, sampleSkill, overCancel } from './skill-drag.js';
import { skillSlots } from './skill-families.js';

function placeRing(ring, base, axes) {
  for (const [key, px] of [['base-x', base.x], ['base-y', base.y], ['radius', base.radius],
    ['dx', axes.x * base.radius], ['dy', axes.y * base.radius]]) ring.style.setProperty(`--${key}`, `${px}px`);
}

// Each thumb keeps its original owner until release, even across the midline.
export class TouchControls {
  constructor(root) {
    this._blocked = false;
    this.owners = new Map(); // HUD action buttons only. The field captures two independent pointer IDs.
    this.held = new Set();
    this.taps = new Set();
    this.skillReleases = [];
    this.move = { x: 0, y: 0 };
    this.aim = { x: 0, y: 0 };
    this.direction = { x: 0, y: -1, reach: 0.5 };
    this.lookX = this.lookY = 0;
    this.aimMode = 'tactical';
    root.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('[data-action]');
      if (this.blocked || e.pointerType === 'mouse' || !el || this.owners.has(el) || e.button !== 0) return;
      const skill = el.dataset.label && Object.hasOwn(skillSlots, el.dataset.action)
        && root.dataset.mode !== 'hub' && !root.classList.contains('driving');
      if (skill && this.skillDrag) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      this.owners.set(el, e.pointerId);
      el.classList.add('held');
      if (skill) {
        if (el.dataset.action === 'dodge' && this.pressDodge) {
          // Capture the stick on the press even if both thumbs lift before a fixed step.
          this.skillReleases.push({ action: 'dodge', onPress: true, move: this.dodgeStick(e.timeStamp) });
        } else {
          this.skillButton = el;
          this.skillDrag = armSkill(el.dataset.action, el.getBoundingClientRect(), e.clientX, e.clientY, e.timeStamp,
            this.aimFinger && this.lastAuto?.finger === this.aimFinger ? this.lastAuto.target : null, this.recentAuto);
        }
        this.lastAuto = null;
        this.freshAuto = true; // Even a complete cancel between frames breaks trigger grace.
        return;
      }
      this.held.add(el.dataset.action);
      this.taps.add(el.dataset.action);
    });
    // A pending capture can be transferred before its first move or lift. Route by ID
    // even when the browser delivers that event to a different element.
    const routeSkill = e => {
      const el = this.skillButton;
      if (!el || this.owners.get(el) !== e.pointerId) return;
      if (!el.hasPointerCapture(e.pointerId) || e.type === 'pointercancel') return this.release(el, true);
      let g = this.skillDrag;
      for (const p of e.getCoalescedEvents?.() || []) g = sampleSkill(g,p.clientX,p.clientY,p.timeStamp ?? e.timeStamp);
      this.skillDrag = sampleSkill(g,e.clientX,e.clientY,e.timeStamp);
      if (e.type === 'pointerup') {
        const box = root.ownerDocument.getElementById('skillCancel')?.getBoundingClientRect();
        this.release(el, overCancel(this.skillDrag, box), e.timeStamp);
      }
    };
    for (const type of ['pointermove','pointerup','pointercancel']) addEventListener(type, routeSkill, true);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(type, (e) => {
      if (this.owners.get(e.target) === e.pointerId) this.release(e.target, type !== 'pointerup');
    });
    const layer = root.ownerDocument?.getElementById('fieldTouchLayer');
    if (layer) this.bindField(root, layer);
    addEventListener('orientationchange', () => this.reset());
    globalThis.screen?.orientation?.addEventListener('change', () => this.reset());
    addEventListener('blur', () => this.reset());
    addEventListener('resize', () => this.reset());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.reset(); });
  }

  dodgeStick(time) {
    if (!this.useDodgeStick) return null;
    if (Math.hypot(this.move.x, this.move.y) >= .12) return { ...this.move };
    const last = this.lastMove;
    return last && time >= last.lift && time - last.lift <= 200 ? last : null;
  }

  get aimFinger() { return this.fieldFingers?.aim; }
  get blocked() { return this._blocked; }
  set blocked(value) {
    if (value && !this._blocked) this.reset();
    this._blocked = value;
  }

  setAimMode(mode) {
    if (mode === this.aimMode) return;
    this.endField?.('aim');
    this.recentAuto = null;
    this.clearLook();
    this.aimMode = mode;
    if (this.hud) this.hud.dataset.aimMode = mode;
  }

  clearLook() {
    this.lookX = this.lookY = 0;
    this.centerTap = false;
    this.lastAimTap = null;
  }

  bindField(hud, layer) {
    this.hud = hud;
    const controls = hud.querySelector('#touchControls'), mission = hud.querySelector('.mission');
    const map = hud.querySelector('#mapWrap'), menu = hud.querySelector('#touchMenu'), skills = hud.querySelector('#skillBar');
    const moveRing = hud.querySelector('#moveBase'), aimRing = hud.querySelector('#aimBase'), aimGhost = hud.querySelector('#aimGhost');
    const fingers = { move: null, aim: null };
    this.fieldFingers = fingers;
    const sample = (zone, e, follow) => {
      const f = fingers[zone], x = e.clientX, y = e.clientY;
      if (zone === 'move') {
        const v = sampleMove(f.base, x, y, follow);
        f.base = v.base; this.move.x = v.x; this.move.y = v.y;
        if (v.x || v.y) f.lastDirection = { x: v.x, y: v.y };
        placeRing(moveRing, f.base, this.move);
      } else if (this.aimMode === 'shoulder') {
        this.lookX += x - f.x; this.lookY += y - f.y;
        // A browser may batch an entire out-and-back motion into one pointermove.
        // Its endpoint gives the camera delta; every sample counts toward tap slop.
        if (f.tap && (Math.hypot(x - f.startX, y - f.startY) > 8 || e.getCoalescedEvents?.().some(
          p => Math.hypot(p.clientX - f.startX, p.clientY - f.startY) > 8))) f.tap = false;
        f.x = x; f.y = y;
      } else {
        // Clamping the painted ring at an edge must not change the gesture's origin.
        const dx = x - f.startX, dy = y - f.startY, distance = Math.hypot(dx, dy);
        const length = distance / f.throwPx;
        if (length >= .12) {
          const reach = Math.min(1, length);
          this.direction = { x: dx / distance, y: dy / distance, reach };
          this.aim.x = this.direction.x * reach; this.aim.y = this.direction.y * reach;
        } else this.aim.x = this.aim.y = 0;
        placeRing(aimRing, f.base, this.aim);
      }
    };
    // HUD controls are siblings above this layer and retain their native hit targets.
    layer.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' || e.button !== 0 || this.blocked || !hud.dataset.mode
          || !controls.getClientRects().length || getComputedStyle(controls).visibility !== 'visible') return;
      const s = getComputedStyle(layer), x = e.clientX, y = e.clientY;
      const v = { width: innerWidth, height: innerHeight, left: parseFloat(s.paddingLeft), right: parseFloat(s.paddingRight),
        top: parseFloat(s.paddingTop), bottom: parseFloat(s.paddingBottom) };
      const zone = x < v.width / 2 ? 'move' : 'aim';
      if (fingers[zone]) return;
      if (zone === 'move') {
        v.missionBottom = mission.getBoundingClientRect().bottom;
        if (!canStartMove(v, x, y)) return;
      } else {
        if (this.aimMode === 'inactive' || hud.classList.contains('driving')) return;
        v.aimTop = Math.max(map.getBoundingClientRect().bottom, menu.getBoundingClientRect().bottom);
        if (!canStartAim(v, x, y, skills.getBoundingClientRect())) return;
      }
      e.preventDefault(); layer.setPointerCapture(e.pointerId);
      const f = fingers[zone] = { id: e.pointerId, startX: x, startY: y, x, y, time: e.timeStamp, tap: true };
      if (zone === 'move' || this.aimMode === 'tactical') {
        f.base = spawnBase(v, x, y);
        // The old button's rendered width set the tactical throw, independent of the new artwork.
        if (zone === 'aim') f.throwPx = aimGhost.getBoundingClientRect().width * .34;
        sample(zone, e, false);
        hud.classList.add(`${zone}Owned`);
      }
    });
    this.endField = (zone, up) => {
      const f = fingers[zone];
      if (!f) return;
      if (zone === 'move') {
        if (up) sample(zone, up, true);
        this.lastMove = up && f.lastDirection ? { ...f.lastDirection, lift: up.timeStamp } : null;
      }
      if (zone === 'aim') {
        if (!up) this.recentAuto = null;
        else if (this.lastAuto?.finger === f && this.lastAuto.target) {
          this.recentAuto = { target:this.lastAuto.target, liftedAt:up.timeStamp };
        }
      }
      if (zone === 'aim' && this.aimMode === 'shoulder') {
        if (up) {
          sample(zone, up); // A lift can carry motion since the last pointermove.
          const prev = this.lastAimTap;
          if (f.tap && up.timeStamp - f.time <= 250) {
            if (prev && f.time - prev.time <= 300 && Math.hypot(f.startX - prev.x, f.startY - prev.y) <= 8) {
              this.centerTap = true; this.lastAimTap = null;
            } else this.lastAimTap = { x: f.startX, y: f.startY, time: up.timeStamp };
          } else this.lastAimTap = null;
        } else this.clearLook();
      }
      fingers[zone] = null;
      this[zone].x = this[zone].y = 0;
      hud.classList.remove(`${zone}Owned`);
      if (layer.hasPointerCapture(f.id)) layer.releasePointerCapture(f.id);
    };
    const owner = id => fingers.move?.id === id ? 'move' : fingers.aim?.id === id ? 'aim' : null;
    // Pending capture can transfer before its first move. Its lift may then target a HUD button.
    const route = e => {
      const zone = owner(e.pointerId);
      if (!zone) return;
      const captured = layer.hasPointerCapture(e.pointerId);
      if (captured && e.type === 'pointermove') sample(zone, e, true);
      else this.endField(zone, captured && e.type === 'pointerup' ? e : null);
    };
    for (const type of ['pointermove', 'pointerup', 'pointercancel']) addEventListener(type, route, true);
    layer.addEventListener('lostpointercapture', e => { if (e.target === layer) route(e); });
  }

  release(el, cancelled, time) {
    const id = this.owners.get(el);
    this.owners.delete(el);
    if (el === this.skillButton) {
      if (!cancelled) {
        const g = this.skillDrag;
        const cast = { ...g, button:el };
        if (g.action === 'dodge' && !g.aimed) cast.move = this.dodgeStick(time);
        this.skillReleases.push(cast);
      }
      this.skillDrag = this.skillButton = null;
    }
    if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
    el.classList.remove('held');
    this.held.delete(el.dataset.action);
    if (cancelled) this.taps.delete(el.dataset.action);
  }
  discardSkills() {
    if (this.skillButton) this.release(this.skillButton, true);
    this.skillReleases.length = 0;
    this.lastAuto = this.recentAuto = this.seekCue = null;
    this.clearRefusal();
  }
  flashRefusal(button) {
    this.clearRefusal();
    this.refusedButton = button;
    this.refusedUntil = performance.now() + 400;
    button.classList.add('refused');
  }
  clearRefusal() {
    this.refusedButton?.classList.remove('refused');
    this.refusedButton = null;
  }
  reset() {
    this.discardSkills();
    this.endField?.('move'); this.endField?.('aim');
    for (const el of this.owners.keys()) this.release(el, true);
    this.lastMove = null;
    this.taps.clear(); this.clearLook();
  }
  active(action) { return this.held.has(action) || this.taps.has(action); }
  // A quick press between fixed simulation steps must still reach one step.
  consumed() { this.taps.clear(); }
}
