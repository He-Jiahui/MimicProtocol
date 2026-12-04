import test from 'node:test';
import assert from 'node:assert/strict';
import { canStartMove, spawnBase, sampleMove } from '../src/ui/touch-zones.js';
import { TouchControls } from '../src/ui/touch.js';

const view = { width: 844, height: 390, missionBottom: 88, left: 32, top: 0, right: 18, bottom: 0 };
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} vs ${expected}`);

test('move starts left of center and below both information boundaries', () => {
  assert.ok(canStartMove(view, 421, 98));
  assert.ok(!canStartMove(view, 422, 98));
  assert.ok(!canStartMove(view, 200, 97));
  assert.ok(!canStartMove({ ...view, missionBottom: 140 }, 200, 139));
});

test('each starting edge uses its own safe inset or twelve pixels', () => {
  const v = { ...view, width: 200, height: 160, right: 120, bottom: 22, top: 54 };
  for (const [x, y] of [[31, 100], [81, 100], [60, 53], [60, 139]]) assert.ok(!canStartMove({ ...v, missionBottom: 0 }, x, y));
  assert.ok(canStartMove(v, 32, 138));
  assert.ok(!canStartMove(view, 200, 379));
});

test('base spawns at the press in viewport pixels, clamped only near the guarded edges', () => {
  assert.deepEqual(spawnBase(view, 200, 190), { x: 200, y: 190, radius: 62.4 });
  const edge = spawnBase(view, 32, 378);
  near(edge.x - edge.radius, 32); near(edge.y + edge.radius, 378);
  const corner = sampleMove(edge, 32, 378, false);
  assert.deepEqual(corner.base, edge); near(Math.hypot(corner.x, corner.y), 1);
  for (const [height, radius] of [[280, 48], [320, 51.2], [820, 72]]) near(spawnBase({ ...view, height }, 200, 190).radius, radius);
});

test('analog dead zone is radial and does not rescale the live range', () => {
  const b = { x: 0, y: 0, radius: 50 };
  const dead = sampleMove(b, 4, 4); assert.deepEqual([dead.x, dead.y], [0, 0]);
  near(sampleMove(b, -6, 0).x, -0.12);
  near(sampleMove(b, 0, 25).y, 0.5);
});

test('floating base follows only excess travel and immediately accepts a reversal', () => {
  const b = { x: 180, y: 180, radius: 50 };
  const full = sampleMove(b, 240, 260);
  assert.deepEqual(full.base, { x: 210, y: 220, radius: 50 }); near(full.x, .6); near(full.y, .8);
  const back = sampleMove(full.base, 185, 220); assert.deepEqual(back.base, full.base); near(back.x, -.5);
});

// Exercise the installed listeners; only the browser's hit testing and capture routing are supplied.
function field(t) {
  const win = new EventTarget(), doc = new EventTarget();
  function element(id) {
    const captured = new Set(), classes = new Set();
    return Object.assign(new EventTarget(), { id, dataset: {}, classList: { add: k => classes.add(k), remove: k => classes.delete(k), contains: k => classes.has(k) },
      style: { setProperty() {}, removeProperty() {} }, closest() { return this.dataset.action ? this : null; },
      setPointerCapture: id => captured.add(id), hasPointerCapture: id => captured.has(id), releasePointerCapture: id => captured.delete(id) });
  }
  const hud = element('hud'), layer = element('fieldTouchLayer'), canvas = element('gpu'), ghost = element('moveGhost'), action = element('fire');
  hud.dataset.mode = 'range'; action.dataset.action = 'm1';
  hud.ownerDocument = doc; doc.getElementById = id => ({ fieldTouchLayer: layer, gpu: canvas, moveGhost: ghost, moveBase: element('moveBase') })[id];
  hud.querySelector = s => s === '.mission' ? { getBoundingClientRect: () => ({ bottom: 88 }) } : doc.getElementById(s.slice(1));
  ghost.getClientRects = () => [{}];
  for (const [k, v] of Object.entries({ document: doc, innerHeight: 390, innerWidth: 844, addEventListener: win.addEventListener.bind(win),
    getComputedStyle: () => ({ visibility: hud.classList.contains('controlsBlocked') ? 'hidden' : 'visible', paddingLeft: '32px', paddingRight: '18px', paddingTop: '0px', paddingBottom: '0px' }) })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, k); globalThis[k] = v;
    t.after(() => { if (old) Object.defineProperty(globalThis, k, old); else delete globalThis[k]; });
  }
  const touch = new TouchControls(hud);
  function event(type, x, y, id = 1, kind = 'touch', target = layer) {
    const e = Object.assign(new Event(type, { cancelable: true }), { pointerId: id, pointerType: kind, button: 0, clientX: x, clientY: y });
    Object.defineProperty(e, 'target', { value: target });
    win.dispatchEvent(e); (target === action ? hud : layer).dispatchEvent(e); return e;
  }
  return { win, doc, hud, layer, canvas, action, touch, event };
}

test('captured movement crosses the midline without acquiring aim or yielding to another thumb', t => {
  const { touch, layer, canvas, action, event } = field(t);
  assert.ok(event('pointerdown', 200, 180, 1, 'touch', canvas).defaultPrevented);
  assert.equal(touch.owners.get(layer), 1); assert.ok(layer.hasPointerCapture(1)); assert.deepEqual(touch.move, { x: 0, y: 0 });
  event('pointermove', 690, 180); near(touch.move.x, 1);
  assert.ok(!event('pointerdown', 130, 200, 2).defaultPrevented);
  event('pointermove', 140, 260, 2); event('pointerup', 140, 260, 2); near(touch.move.x, 1);
  assert.deepEqual(touch.aim, { x: 0, y: 0 }); assert.equal(touch.taps.size, 0);
  event('pointerdown', 100, 185, 3, 'touch', action); assert.ok(touch.active('m1'));
  event('pointerup', 690, 180); assert.ok(!layer.hasPointerCapture(1));
  assert.deepEqual(touch.move, { x: 0, y: 0 }); assert.ok(touch.active('m1'));
});

test('mouse, edge, right-half and information-band starts never claim movement', t => {
  const { layer, event } = field(t);
  for (const [x, y, kind] of [[160, 190, 'mouse'], [31, 180, 'touch'], [422, 150, 'touch'], [200, 97, 'touch']]) {
    assert.ok(!event('pointerdown', x, y, 1, kind).defaultPrevented); assert.ok(!layer.hasPointerCapture(1));
  }
});

for (const cause of ['pointercancel', 'lostpointercapture', 'blur', 'resize', 'orientationchange', 'visibilitychange', 'sheet']) {
  test(`${cause} releases movement without a cast; old motion cannot restart it`, t => {
    const { win, doc, touch, hud, layer, event } = field(t);
    event('pointerdown', 200, 180); event('pointermove', 200, 270); near(touch.move.y, 1);
    if (cause === 'sheet') { touch.blocked = true; hud.classList.add('controlsBlocked'); }
    else if (cause === 'visibilitychange') { doc.hidden = true; doc.dispatchEvent(new Event(cause)); }
    else if (cause === 'pointercancel' || cause === 'lostpointercapture') event(cause, 200, 270);
    else win.dispatchEvent(new Event(cause));
    assert.equal(touch.owners.size, 0); assert.ok(!layer.hasPointerCapture(1)); event('pointermove', 300, 180);
    assert.deepEqual(touch.move, { x: 0, y: 0 }); assert.equal(touch.taps.size, 0); assert.ok(!touch.centerTap);
    if (cause === 'sheet') assert.ok(!event('pointerdown', 200, 180).defaultPrevented);
  });
}

// Pending capture can be released or replaced before the browser ever fires gotpointercapture.
// Then no lostpointercapture is due to our layer, and the terminal event may hit a HUD button.
for (const type of ['pointerup', 'pointercancel', 'pointermove']) {
  test(`revoked pending capture: ${type} on a HUD control clears the movement owner`, t => {
    const { layer, action, touch, event } = field(t);
    event('pointerdown', 32, 180); near(touch.move.x, -1);
    layer.releasePointerCapture(1);
    event(type, 695, 240, 1, 'touch', action);
    assert.equal(touch.owners.size, 0); assert.deepEqual(touch.move, { x: 0, y: 0 }); assert.equal(touch.taps.size, 0);
  });
}
