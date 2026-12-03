import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../src/sim/world.js';
import { Raid } from '../src/sim/raid.js';
import { castRush, tickBrood } from '../src/sim/brood.js';
import { FLY } from '../src/sim/behave.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} vs ${b}`);
function yard() {
  const w = generateWorld(7, { annex: true });
  w.fillRect(65, 65, 135, 135, 0);
  const r = new Raid({ world: w, seed: 5, mode: 'sandbox' });
  Object.assign(r.player, { x: 124, z: 105 }); w.place(r.player);
  return r;
}
function hunterStep(r, e, dt) {
  const dx = r.player.x - e.x, dz = r.player.z - e.z;
  r.updateHunter(e, dt, dx, dz, Math.hypot(dx, dz));
}
for (const [kind, speed, duration, mass] of [['mite', 15, 17 / 60, 0.6], ['skitter', 21, 23 / 60, 1], ['brute', 13, 1.25, 6]]) {
  test(`${kind}: one release carries its authored distance; an across-lane hit keeps its own drag`, () => {
    for (const dt of [1 / 60, 0.041]) {
      const r = yard(), e = r.spawnEnemy(kind, 95, 100);
      e.atkAngle = 0; e.windupT = dt / 2;
      if (kind === 'brute') e.pending = 'charge';
      hunterStep(r, e, dt);
      const release = e.charge || e.leap;
      near(release.px, mass * speed); near(release.pz, 0); near(e.x, 95);
      // A real hit across the heading travels through the regular slide and friction.
      r.damageEnemy(e, 1, { fx: e.x, fz: e.z - 1 });
      let kz = e.kz, slide = 0;
      assert.ok(kz > 0);
      for (let i = 0; i < Math.ceil(duration / dt); i++) {
        slide += kz * dt; kz *= Math.max(0, 1 - 9 * dt); if (kz < 0.2) kz = 0;
        hunterStep(r, e, dt);
      }
      near(e.x - 95, speed * duration); near(e.z - 100, slide);
      assert.equal(release.t, 0); near(release.px, 0);
    }
  });
}

test('Shrike: 1.4 m dive over 0.35 s integrates the launch and vertical acceleration without snapping back to its mark', () => {
  const r = yard(), e = r.spawnEnemy('shrike', 101.4, 100);
  Object.assign(e, { ay: 5.8, windupT: 0.001, dive: { x: 100, z: 100, y: 0 } });
  hunterStep(r, e, 0.01);
  const { motion } = e.dive;
  assert.equal(e.mode, 'dive'); near(motion.px, -6.4); near(motion.pz, 0);
  // Displace the body during flight; a world-coordinate interpolation would erase it.
  e.z += 0.5;
  hunterStep(r, e, FLY.dive / 2);
  near(e.x, 100.7); near(e.z, 100.5); near(e.ay, 5.8 * 0.75);
  hunterStep(r, e, FLY.dive / 2 + 0.01);
  near(e.x, 100); near(e.z, 100.5); near(e.ay, 0);
  assert.equal(e.mode, 'grounded'); near(motion.px, 0);
  const hit = r.events.find(event => event.t === 'explode'); near(hit.z, 100.5);
});

function reelRun() {
  const r = yard(), e = r.spawnEnemy('matron', 93, 100, { state: 'boss' });
  r.bossArena = { x: 100, z: 100, r: 30 }; Object.assign(r.player, { x: 99, z: 100 });
  const B = r.boss = { active: true, e, arena:r.bossArena, token: 1, rage: 1, webs: [], eggs: [], loomT: 99 };
  assert.ok(castRush(r, B));
  tickBrood(r, B, B.rush.lead); assert.equal(B.rush.motion, undefined); near(e.x, 93);
  return { r, B, e };
}
test('Matron: the timed, preflighted lane launches once and ends at the measured length', () => {
  const { r, B, e } = reelRun(), { len } = B.rush.lane;
  tickBrood(r, B, 0.07); const m = B.rush.motion;
  near(m.px, 540); near(e.x, 93 + 18 * 0.07); near(e.z, 100);
  for (let i = 0; i < 30 && B.rush; i++) tickBrood(r, B, 0.041);
  assert.equal(B.rush, null); near(e.x - 93, len); near(m.px, 0);
});
test('Matron: changing the encounter token or closing the lane interrupts the actual rush', () => {
  for (const reason of ['token', 'wall']) {
    const { r, B, e } = reelRun();
    tickBrood(r, B, 0.03); const last = e.x, hp = r.player.hp;
    if (reason === 'token') B.token++;
    else r.world.fillRect(97, 98, 98, 102, 1);
    tickBrood(r, B, 0.5);
    assert.equal(B.rush, null);
    if (reason === 'token') near(e.x, last);
    else near(e.x, 97 - 1.2);
    near(r.player.hp, hp); const end = e.x; tickBrood(r, B, 0.25); near(e.x, end);
  }
});

for (const [kind, T] of [['mite', 17 / 60], ['skitter', 23 / 60], ['brute', 1.25]]) {
  test(`${kind}: even a whole-window update cannot skip a one-cell wall or a victim`, () => {
    for (const wall of [false, true]) {
      const r = yard(), e = r.spawnEnemy(kind, 95, 100);
      Object.assign(r.player, { x: wall ? 99.5 : 97, z: 100 });
      r.world.place(r.player); const hp = r.player.hp;
      e.windupT = 0.001; e.atkAngle = 0;
      if (kind === 'brute') e.pending = 'charge';
      hunterStep(r, e, 0.01);
      if (wall) r.world.fillRect(97, 98, 98, 102, 1);
      hunterStep(r, e, T);
      if (!wall) { assert.ok(r.player.hp < hp, 'contact inside the segment'); continue; }
      near(r.player.hp, hp); assert.ok(e.x <= 97 - e.r * 0.8 + 1e-7, `crossed wall: ${e.x}`);
      if (kind === 'brute') { assert.equal(e.mode, 'recover'); near(e.modeT, 2); }
    }
  });
}
test('Shrike: a wall that appears below the warning during a long dive cuts flight before landing', () => {
  const r = yard(), e = r.spawnEnemy('shrike', 108, 100);
  Object.assign(r.player, { x: 100, z: 100 }); r.world.place(r.player);
  Object.assign(e, { ay: 7, windupT: 0.001, dive: { x: 100, z: 100, y: 0 } });
  hunterStep(r, e, 0.01); r.world.fillRect(104, 99, 105, 101, 1);
  const hp = r.player.hp; hunterStep(r, e, FLY.dive);
  near(r.player.hp, hp); assert.ok(e.x >= 105 + e.r * 0.8 - 1e-6); assert.equal(e.mode, 'takeoff');
  assert.equal(r.events.some(ev => ev.t === 'explode'), false);
});
