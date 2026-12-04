import { TouchControls } from '../src/ui/touch.js';

// Exercise the installed listeners; only the browser's hit testing and capture routing are supplied.
export function field(t) {
  const win = new EventTarget(), doc = new EventTarget();
  function element(id) {
    const captured = new Set(), classes = new Set();
    return Object.assign(new EventTarget(), { id, dataset: {}, classList: { toggle: (k, on) => on ? classes.add(k) : classes.delete(k), add: k => classes.add(k), remove: k => classes.delete(k), contains: k => classes.has(k) },
      style: { setProperty() {}, removeProperty() {} }, closest() { return this.dataset.action ? this : null; },
      setPointerCapture: id => captured.add(id), hasPointerCapture: id => captured.has(id), releasePointerCapture: id => captured.delete(id) });
  }
  const hud = element('hud'), layer = element('fieldTouchLayer'), canvas = element('gpu'), ghost = element('moveGhost'), action = element('fire');
  hud.dataset.mode = 'range'; action.dataset.action = 'm1';
  const els = Object.fromEntries(['moveBase','aimBase','aimGhost','mapWrap','touchMenu','skillBar','touchControls'].map(id => [id, element(id)]));
  Object.assign(els, { fieldTouchLayer: layer, gpu: canvas, moveGhost: ghost });
  const box = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
  for (const [id, r] of Object.entries({ mapWrap: box(750, 8, 72, 108), touchMenu: box(690, 8, 44, 44),
    skillBar: box(460, 321, 300, 48), aimGhost: box(740, 220, 64, 64) })) els[id].getBoundingClientRect = () => r;
  hud.ownerDocument = doc; doc.getElementById = id => els[id];
  hud.querySelector = s => s === '.mission' ? { getBoundingClientRect: () => ({ bottom: 88 }) } : doc.getElementById(s.slice(1));
  ghost.getClientRects = els.touchControls.getClientRects = () => [{}];
  for (const [k, v] of Object.entries({ document: doc, innerHeight: 390, innerWidth: 844, addEventListener: win.addEventListener.bind(win),
    getComputedStyle: () => ({ visibility: hud.classList.contains('controlsBlocked') ? 'hidden' : 'visible', paddingLeft: '32px', paddingRight: '18px', paddingTop: '0px', paddingBottom: '0px' }) })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, k); globalThis[k] = v;
    t.after(() => { if (old) Object.defineProperty(globalThis, k, old); else delete globalThis[k]; });
  }
  const touch = new TouchControls(hud);
  function event(type, x, y, id = 1, kind = 'touch', target = layer, time = 0, samples = []) {
    const e = Object.assign(new Event(type, { cancelable: true }), { pointerId: id, pointerType: kind, button: 0, clientX: x, clientY: y });
    Object.defineProperty(e, 'timeStamp', { value: time });
    e.getCoalescedEvents = () => samples;
    Object.defineProperty(e, 'target', { value: target });
    win.dispatchEvent(e); (target === action ? hud : layer).dispatchEvent(e); return e;
  }
  return { win, doc, hud, layer, canvas, action, touch, event };
}
