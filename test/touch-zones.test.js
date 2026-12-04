import test from 'node:test';
import assert from 'node:assert/strict';
import { canStartMove, spawnBase, sampleMove } from '../src/ui/touch-zones.js';
import { field } from './field-touch-fixture.js';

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

test('captured movement crosses the midline without acquiring aim or yielding to another thumb', t => {
  const { touch, layer, canvas, action, event } = field(t);
  assert.ok(event('pointerdown', 200, 180, 1, 'touch', canvas).defaultPrevented);
  assert.ok(layer.hasPointerCapture(1)); assert.deepEqual(touch.move, { x: 0, y: 0 });
  event('pointermove', 690, 180); near(touch.move.x, 1);
  assert.ok(!event('pointerdown', 130, 200, 2).defaultPrevented);
  event('pointermove', 140, 260, 2); event('pointerup', 140, 260, 2); near(touch.move.x, 1);
  assert.deepEqual(touch.aim, { x: 0, y: 0 }); assert.equal(touch.taps.size, 0);
  event('pointerdown', 100, 185, 3, 'touch', action); assert.ok(touch.active('m1'));
  event('pointerup', 690, 180); assert.ok(!layer.hasPointerCapture(1));
  assert.deepEqual(touch.move, { x: 0, y: 0 }); assert.ok(touch.active('m1'));
});

test('mouse, edge and information-band starts never claim the field', t => {
  const { layer, event } = field(t);
  for (const [x, y, kind] of [[160, 190, 'mouse'], [31, 180, 'touch'], [422, 115, 'touch'], [200, 97, 'touch']]) {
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

test('aim owns one right-half finger alongside movement, even when both cross the midline', t => {
  const { touch, event, layer, action } = field(t);
  assert.ok(event('pointerdown',200,180,1).defaultPrevented);
  assert.ok(event('pointerdown',530,180,2).defaultPrevented);
  assert.ok(!event('pointerdown',550,190,3).defaultPrevented);
  event('pointermove',650,180,1); event('pointermove',230,180,2);
  near(touch.move.x,1); near(touch.direction.x,-1);
  event('pointerdown',700,200,4,'touch',action); assert.ok(touch.active('m1'));
  event('pointerup',230,180,2); assert.ok(layer.hasPointerCapture(1)); near(touch.move.x,1);
  touch.blocked=true; assert.equal(touch.owners.size,0); assert.ok(!touch.active('m1'));
});

test('aim rejects the radar and menu band, skill rectangle, guarded edges, mouse, and driving', t => {
  const { event, touch, hud } = field(t);
  for (const [x,y,kind] of [[530,115],[520,344],[827,185],[600,379],[550,190,'mouse']]) {
    assert.ok(!event('pointerdown',x,y,1,kind).defaultPrevented);
  }
  assert.ok(event('pointerdown',422,116).defaultPrevented); event('pointerup',422,116);
  hud.classList.add('driving'); assert.ok(!event('pointerdown',550,185).defaultPrevented);
  assert.ok(!touch.active('m1'));
});

for (const cause of ['pointercancel','lostpointercapture','blur','resize','orientationchange','visibilitychange','sheet','capture transfer']) {
  test(`aim clears on ${cause} without firing, recentering or reviving on stale motion`, t => {
    const { event, touch, win, doc, layer, action } = field(t);
    event('pointerdown',530,180); event('pointermove',550,180); near(touch.direction.x,1);
    if (cause === 'sheet') touch.blocked=true;
    else if (cause === 'visibilitychange') { doc.hidden=true; doc.dispatchEvent(new Event(cause)); }
    else if (cause === 'capture transfer') { layer.releasePointerCapture(1); event('pointerup',555,185,1,'touch',action); }
    else if (cause.startsWith('pointer') || cause === 'lostpointercapture') event(cause,550,180);
    else win.dispatchEvent(new Event(cause));
    event('pointermove',420,185); assert.deepEqual(touch.aim,{x:0,y:0}); near(touch.direction.x,1);
    assert.ok(!layer.hasPointerCapture(1)); assert.ok(!touch.active('m1')); assert.ok(!touch.centerTap);
  });
}
