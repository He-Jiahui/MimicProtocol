import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from '../src/render/scene.js';
import { lane, shot } from '../tools/content-feedback/fixture.js';
const world = lane();
function draw(q, scored = null) {
  const renderer = { globals: new Float32Array(8192), post: new Float32Array(16), opts: {}, height: 720, width: 1280 };
  const scene = new Scene(renderer);
  let n = 0; renderer.render = () => n++;
  scene.bindRaid(q.raid); scene.handleEvents(q.raid.events, scored);
  return (dt, allowed = true, active = q) => {
    scene.drawRaid(active.raid, active.input, dt, 16 / 9, allowed);
    return [n, scene.time, renderer.post[15] * renderer.width];
  };
}
for (const hz of [60, 120]) test(`${hz} Hz: every Piercing Line frame advances; only confirmed contact recoils and it settles in 12 frames`, () => {
  for (const count of [0, 1, 2]) {
    const q = shot(world, count), step = draw(q), dt = 1 / hz, frames = hz / 5;
    assert.deepEqual(q.targets.filter(e => e.hp < 1000).map(e => [e.id, e.hp]), [[1, 954], [2, 954]].slice(0, count));
    assert.equal(q.raid.player.cd.m2, 5);
    assert.equal(q.raid.events.filter(e => e.t === 'railContact').length, count ? 1 : 0);
    for (let i = 0; i <= frames; i++) {
      const [submitted, time, recoil] = step(dt);
      assert.equal(submitted, i + 1); assert.ok(Math.abs(time - (i + 1) * dt) < 1e-9);
      if (!i) assert.equal(Math.round(recoil), count ? 6 : 0);
      if (!count || i === frames) assert.equal(recoil, 0);
    }
  }
});
test('rejected damage, non-hostile-looking bodies, settings, cover and new scene cannot replay a contact bite', () => {
  for (const opts of [{ invuln: true }, { state: 'disguised' }]) {
    const q = shot(world, 2, opts); assert.ok(!q.raid.events.some(e => e.t === 'railContact'));
  }
  const step = draw(shot(world, 1));
  step(1 / 120); assert.equal(step(1 / 120)[0], 2);
  assert.deepEqual(step(0, false), [3, 2 / 120, 0]); assert.ok(step(1 / 120)[1] > 0);
  const handover = draw(shot(world, 1)); handover(1 / 120);
  const next = shot(world, 0);
  assert.deepEqual(handover(1 / 120, true, next), [2, 2 / 120, 0]);
  const withScores = draw(shot(world, 1), new WeakSet());
  assert.deepEqual(withScores(1 / 60), [1, 1 / 60, 0], 'no second or deferred recoil from a scored hit');
  const disabled = draw(shot(world, 2)); assert.deepEqual(disabled(1 / 60, false), [1, 1 / 60, 0]);
});
