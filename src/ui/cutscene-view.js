// What a cutscene shows on the page (t390u PR-O3; DESIGN 2.2, 2.4): the HUD fades out while a
// camera runs and back in through the handoff; a small flat "Hold to skip" plate shows after 2 s
// with the hold's progress; locked verbs dim their action-bar slot with a lock glyph (2.2 "Verbs
// unlocked as taught"). Also the skip inputs: Space, Enter or pad A, held (render/cutscene.js
// times the hold). Esc is not one of them: it pauses.
import { t } from '../i18n/index.js';
import { PAD } from './pad.js';
import { LOCK_SLOTS, isLocked } from '../sim/locks.js';

export const SKIP_KEYS = ['Space', 'Enter', 'NumpadEnter'];
export function skipHeld(input) {
  if (SKIP_KEYS.some((k) => input.keys.has(k))) return true;
  return !!input.standardPad?.()?.buttons?.[PAD.A]?.pressed;
}

export class CutsceneView {
  constructor(doc = document) {
    this.doc = doc; this.plate = null; this.hud = 'shown'; this.sig = ''; this.bar = null; this.pressed = false;
    this.fade = null; this.fadeSig = '';
  }
  // The shot's black or white over the picture (a cut to black, one white frame, a fade; PR-F5),
  // under the HUD so a banner still reads over it.
  showFade(view, root) {
    const black = view.black || 0, white = view.white || 0, sig = black.toFixed(3) + '/' + white.toFixed(3);
    if (sig === this.fadeSig) return;
    this.fadeSig = sig;
    if (!this.fade) {
      if (!black && !white) return;
      const el = this.fade = this.doc.createElement('div');
      el.id = 'cineFade';
      if (root?.parentNode) root.parentNode.insertBefore(el, root); else this.doc.body.append(el);
    }
    const st = this.fade.style;
    st.background = white > black ? '#fff' : '#000';
    st.opacity = String(Math.max(black, white));
  }
  ensurePlate() {
    if (this.plate) return this.plate;
    const el = this.plate = this.doc.createElement('div');
    el.id = 'skipPlate'; el.className = 'hidden';
    el.setAttribute('role', 'status');
    el.setAttribute('data-ui-mode', 'Experience');
    el.setAttribute('data-field-ia', 'contextual');
    el.innerHTML = `<span class="k"><span class="keyDesktop">SPACE</span><span class="keyPad">A</span></span><span class="label">${t('Hold to skip')}</span><i><b></b></i>`;
    this.doc.body.append(el);
    this.fill = el.querySelector('b');
    // On a touch screen the plate itself is held.
    const set = (on) => (e) => { this.pressed = on; e.preventDefault?.(); };
    el.addEventListener('pointerdown', set(true));
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, set(false));
    return el;
  }
  // view: Cutscene.view(); root: the HUD root; raid: for the locks.
  update(view, root, raid) {
    if (view.hud !== this.hud) {
      this.hud = view.hud;
      // The HUD root, and the page for the world-space overlay (reticle, bars, numbers).
      for (const el of [root, this.doc.documentElement]) {
        el?.classList.toggle('cinematic', view.hud === 'out');
        el?.classList.toggle('cinematicIn', view.hud === 'in');
      }
    }
    if (view.plate || this.plate) {
      const el = this.ensurePlate();
      el.classList.toggle('hidden', !view.plate);
      if (!view.plate) this.pressed = false;
      if (view.plate) this.fill.style.width = `${Math.round(view.hold * 100)}%`;
    }
    this.showFade(view, root);
    this.showLocks(root, raid);
  }
  // Dims each locked verb's slot. Only touches the page when the locks or the bar change.
  showLocks(root, raid) {
    const bar = root.querySelector?.('#skillBar');
    if (!bar) return;
    const sig = raid ? Object.keys(LOCK_SLOTS).map((k) => (isLocked(raid, k) ? 1 : 0)).join('') : '';
    if (sig === this.sig && bar.firstElementChild === this.bar) return;
    this.sig = sig; this.bar = bar.firstElementChild;
    for (const [key, slot] of Object.entries(LOCK_SLOTS)) {
      const el = slot === 'med' ? bar.querySelector('.skill.potion') : bar.querySelector(`[data-slot="${slot}"]`);
      el?.classList.toggle('locked', !!raid && isLocked(raid, key));
    }
  }
}
