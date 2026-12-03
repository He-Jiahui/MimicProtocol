import assert from 'node:assert/strict';
import test from 'node:test';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { Scene } from '../src/render/scene.js';
import { PARKED, OCCUPIED, TRAFFIC, CRUSHABLE, SMALL_DRESS } from '../src/sim/cars.js';
import { EVENT } from '../src/sim/events.js';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} vs ${b}`);
const map = generateWorld(192, { annex: true });
function field() {
  const r = new Raid({ world: map, mode: 'sandbox' });
  r.world.fillRect(90, 90, 120, 120, 0); r.world.setFloor(90, 90, 120, 120, 0);
  Object.assign(r.player, { x: 100, z: 100 }); r.world.place(r.player);
  assert.equal(r.giveItem('salvage_loop', true), true);
  r.dropXp(105, 100, 1);
  const k = r.pickups.at(-1);
  return { r, p: r.player, k };
}

test('XP gains speed along the field, keeps lateral momentum and coasts to rest outside range', () => {
  const { r, p, k } = field(), dt = 1 / 60;
  r.updatePickups(0.3); close(k.x, 105);
  r.updatePickups(dt); const first = 105 - k.x; assert.equal(p.magnetPull, true);
  assert.ok(first > 0.03 && first < 0.04, 'first step is under 4 cm, not an instant 26.7 cm');
  r.updatePickups(dt); assert.ok(105 - k.x > 2 * first);
  close(k.z, 100); assert.ok(k.vx < 0 && Math.abs(k.vx) < 16);
  p.x = k.x; p.z = 104;
  const before = k.x;
  r.updatePickups(dt);
  assert.ok(k.x < before && k.z > 100, 'a sideways field does not replace the incoming velocity');
  p.z = 115;
  const outside = k.z;
  r.updatePickups(dt); assert.ok(k.z > outside); assert.equal(p.magnetPull, false);
  for (let i = 0; i < 60; i++) r.updatePickups(dt);
  close(k.vx, 0); close(k.vz, 0);
  const rest = k.z; r.updatePickups(1); close(k.z, rest);
});

test('field travel is independent of step partition on a straight approach and stops at pickup contact', () => {
  const trace = n => {
    const { r, p, k } = field(); k.t = 1;
    for (let i = 0; i < n; i++) r.updatePickups(0.1 / n);
    const first = k.x;
    r.updatePickups(1);
    assert.ok(r.pickups.includes(k), "arrival must not resolve another reward on the movement tick");
    r.updatePickups(0);
    assert.ok(!r.pickups.includes(k)); close(k.x - p.x, 1.1); close(k.z, p.z);
    assert.equal(r.events.filter(e => e.t === 'pickup' && e.small).length, 1);
    return first;
  };
  close(trace(1), trace(6));
});

test('inertia cannot take a shard through a closed lane or off a terrace', () => {
  for (const obstruction of ['wall', 'terrace']) {
    const { r, p, k } = field(); k.t = 1;
    if (obstruction === 'wall') r.world.fillRect(102, 98, 103, 102, 1);
    else r.world.setFloor(102, 98, 103, 102, -3);
    for (let i = 0; i < 60; i++) r.updatePickups(1 / 60);
    assert.ok(r.pickups.includes(k) && k.x >= 103);
    p.fy = 8; r.updatePickups(1 / 60);
    assert.equal(p.magnetPull, false); close(k.vx, 0); close(k.vz, 0);
  }
});

test('ground salvage stops at low cover on both fine and coarse ticks; an embedded drop can escape', () => {
  for (const stamp of [2, PARKED, OCCUPIED, TRAFFIC, CRUSHABLE, SMALL_DRESS]) for (const dt of [1/60, 1]) {
    const { r, p, k } = field(); k.t = 1;
    r.world.fillRect(102, 98, 103, 102, stamp);
    for (let i = 0; i < Math.round(1 / dt); i++) r.updatePickups(dt);
    assert.ok(r.pickups.includes(k) && k.x >= 103, `stamp ${stamp} blocks the swept path at dt=${dt}`);
    r.world.fillRect(102, 98, 103, 102, 0);
    r.world.fillRect(103, 98, 106, 102, stamp);
    // A hostile may die above cover. The shard can cross its starting footprint to open ground.
    k.x = 105; p.x = 100;
    for (let i = 0; i < Math.round(1 / dt); i++) r.updatePickups(dt);
    r.updatePickups(0);
    assert.ok(!r.pickups.includes(k), 'no inaccessible shard at the edge of a prop');
  }
});

test('unpowered debris gains downward speed while a parachute crate brakes to its landed pose', () => {
  const sample = (kind, t, state = 'falling') => {
    const e = { kind, x: 0, z: 0, state, t, progress: t / (kind === 'drop' ? EVENT.DROP_FALL : EVENT.DEBRIS_FALL) };
    let y;
    const scene = { px: 0, pz: 0, ring() {}, streak() {}, glow(x, h) { y ??= h; }, box(x, h) { y ??= h; } };
    Scene.prototype.drawEvents.call(scene, { evts: { list: [e] }, world: {} }, 0, () => {});
    return y;
  };
  const heights = [0, 5, 10, 15, 20].map(t => sample('debris', t));
  for (let i = 1; i < 4; i++) close((heights[i-1] - 2 * heights[i] + heights[i+1]) / 25, -0.45);
  close(heights[0], 90.6); close(heights[4], 0.6);
  const [a, b, c] = [0, 10, 20].map(t => sample('drop', t));
  assert.ok(a - b > b - c); close(c, sample('drop', 0, 'landed'));
});
