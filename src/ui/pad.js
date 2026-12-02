// Controller reach (hud-layout: every screen gamepad-navigable, one control focused on open,
// focus trapped in the sheet on top). Before this, a standard pad could only aim (right stick)
// and fire (RT). Now it also moves, pauses, opens the map and the bag, and walks the focus
// through every menu surface: pause and settings, the level-up cards, the map, the bag, the
// drone lift, the hall's station panels and the Deployment Lift up to DEPLOY, the debrief and
// the title. Nothing here invents a second UI: the pad moves the same DOM focus the keyboard
// does and activates the focused control the way Enter or a click would.
export const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

// In play, held buttons stand for the keys they replace. The right stick (aim), RT (fire) and
// LT (small skill) are read directly by Input.build; the left stick moves.
export const PAD_PLAY = new Map([
  [PAD.A, 'KeyE'],        // interact, search, extract (hold)
  [PAD.X, 'Digit1'],      // medkit
  [PAD.Y, 'KeyR'],        // ultimate
  [PAD.LB, 'KeyC'],       // scan pulse
  [PAD.RB, 'ShiftLeft'],  // dodge
  [PAD.BACK, 'KeyM'],     // sector map
  [PAD.DOWN, 'Tab'],      // bag
  [PAD.UP, 'KeyV'],       // camera
  [PAD.B, 'Escape'],      // back one layer; with nothing open it pauses
]);
// At the Margin Clerk's live counter the pad uses the counter's own keys.
export const PAD_STALL = new Map([
  [PAD.UP, 'ArrowUp'], [PAD.DOWN, 'ArrowDown'], [PAD.LEFT, 'ArrowLeft'], [PAD.RIGHT, 'ArrowRight'],
  [PAD.A, 'Enter'], [PAD.X, 'Backspace'], [PAD.B, 'Escape'],
]);
export const STICK_NAV = 0.5, PAD_REPEAT_DELAY = 0.35, PAD_REPEAT_RATE = 0.11;

// One direction for menu movement: the d-pad first, then the left stick past STICK_NAV.
export function padDirection(pad) {
  const b = (i) => !!pad?.buttons?.[i]?.pressed;
  if (b(PAD.UP)) return 'up';
  if (b(PAD.DOWN)) return 'down';
  if (b(PAD.LEFT)) return 'left';
  if (b(PAD.RIGHT)) return 'right';
  const x = pad?.axes?.[0] || 0, y = pad?.axes?.[1] || 0;
  if (Math.max(Math.abs(x), Math.abs(y)) < STICK_NAV) return null;
  return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
}

// One frame of pad state: held buttons, buttons pressed this frame, and a menu step that
// repeats while a direction is held.
export function padFrame(state, pad, dt) {
  const now = (pad?.buttons || []).map((b) => !!b?.pressed);
  const held = new Set(), edges = new Set();
  now.forEach((on, i) => { if (on) { held.add(i); if (!state.prev?.[i]) edges.add(i); } });
  state.prev = now;
  const dir = padDirection(pad);
  let nav = null;
  if (dir !== state.dir) { state.dir = dir; state.t = PAD_REPEAT_DELAY; nav = dir; }
  else if (dir && (state.t -= dt) <= 0) { state.t += PAD_REPEAT_RATE; nav = dir; }
  return { held, edges, nav };
}

// The next control in reading order; the ends stop rather than wrap.
export function focusStep(list, current, delta) {
  if (!list.length) return null;
  const i = list.indexOf(current);
  if (i < 0) return list[delta < 0 ? list.length - 1 : 0];
  return list[Math.min(list.length - 1, Math.max(0, i + delta))];
}

const FOCUSABLE = 'button, [tabindex="0"], input, select, summary, a[href], textarea';
// Controls a player can reach in a surface: enabled, rendered and not behind an inert layer.
export function focusables(root) {
  return [...(root?.querySelectorAll?.(FOCUSABLE) || [])].filter(el => {
    if (el.disabled || el.closest('[inert]')) return false;
    // A closed details can give its hidden buttons nonempty client rects.
    if (el.checkVisibility) return el.checkVisibility({ visibilityProperty: true });
    for (let d = el.closest('details:not([open])'); d; d = d.parentElement?.closest('details:not([open])')) {
      if (!d.querySelector(':scope > summary')?.contains(el)) return false;
    }
    return el.getClientRects().length > 0;
  });
}

// A custom modal keeps keyboard focus just as a native dialog does. Leave interior
// Tab steps native; wrap the two boundaries using only the controls on this sheet.
export function containModalTab(event, sheet) {
  if (event.code !== 'Tab' || event.defaultPrevented) return;
  const controls = focusables(sheet), current = document.activeElement;
  const edge = event.shiftKey ? controls[0] : controls.at(-1);
  if (current === edge || !controls.includes(current)) {
    event.preventDefault();
    (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
  }
}

const ARROWS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
// A key a focused control may handle itself (the bag grid, the card row) before the pad moves on.
function offer(el, code) {
  const ev = new KeyboardEvent('keydown', { key: code, code, bubbles: true, cancelable: true });
  el.dispatchEvent(ev);
  return ev.defaultPrevented;
}
function nudge(el, delta) {
  if (el.matches('input[type="range"]')) {
    const step = Number(el.step) || 1;
    el.value = String(Math.min(Number(el.max), Math.max(Number(el.min), Number(el.value) + delta * step)));
  } else if (el.matches('select')) {
    el.selectedIndex = Math.min(el.options.length - 1, Math.max(0, el.selectedIndex + delta));
  } else return false;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

// Move the focus inside the surface on top.
export function padNavigate(surface, dir) {
  const el = document.activeElement, inside = !!el && el !== surface && surface.contains(el);
  if (inside) {
    if (offer(el, ARROWS[dir])) return;
    if ((dir === 'left' || dir === 'right') && nudge(el, dir === 'left' ? -1 : 1)) return;
  }
  const next = focusStep(focusables(surface), inside ? el : null, dir === 'up' || dir === 'left' ? -1 : 1);
  next?.focus();
  next?.scrollIntoView?.({ block: 'nearest' });
}

// A: what Enter or a click does to the focused control; with nothing focused, focus the first.
export function padActivate(surface) {
  const el = document.activeElement;
  if (!el || el === surface || !surface.contains(el)) { focusables(surface)[0]?.focus(); return; }
  if (offer(el, 'Enter')) return;
  if (el.matches('input[type="range"], select')) return;
  el.click();
}
