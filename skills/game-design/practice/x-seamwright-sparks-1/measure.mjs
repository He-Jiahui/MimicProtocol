// Replay the same first release in a real empty sandbox, changing only the field or frame clock.
import assert from 'node:assert/strict';
import { generateWorld } from '../../../../src/sim/world.js';
import { Raid } from '../../../../src/sim/raid.js';

const world = generateWorld(20261125);
world.fillRect(65, 90, 134, 112, 0);
world.setFloor(65, 90, 134, 112, 0);
function room({ seed = 1, fixedLaunch = true } = {}) {
  const raid = new Raid({ world, seed, mode: 'sandbox', classId: 'seamwright' });
  const place = x => {
    Object.assign(raid.player, { x, z: 100 }); raid.world.place(raid.player);
    assert.ok(raid.castM2({ aimX: x, aimZ: 100 }));
    return raid.areas.at(-1);
  };
  raid.fillResource();
  if (fixedLaunch) raid.rSpark.float = () => 0.25;
  const step = dt => { raid.time += dt; raid.updateAreas(dt); };
  const from = emitter => raid.areas.filter(a => a.kind === 'seamSpark' && a.emitterId === emitter.id);
  return { place, step, from };
}
function trace(eastPole, partition) {
  const { place, step, from } = room(), emitter = place(80);
  if (eastPole) place(86);
  step(0.6);
  const launched = from(emitter).length;
  assert.equal(launched, 1);
  const [s] = from(emitter), vx0 = s.vx, vz0 = s.vz;
  assert.ok(Math.abs(vx0) < 1e-12 && Math.abs(vz0 - 9) < 1e-12);
  for (const dt of partition) step(dt);
  return { launched, x: s.x - emitter.x, z: s.z - emitter.z, vx: s.vx, vz: s.vz,
    turnDeg: Math.atan2(s.vx, s.vz) * 180 / Math.PI };
}
const fast = Array(18).fill(1/120), slow = [...Array(4).fill(1/30), 1/60];
const results = { lone: trace(false, fast), east: trace(true, fast), eastSlow: trace(true, slow),
  eastIrregular: trace(true, [0.053, 0.026, 0.071]) };
const { lone, east, eastSlow, eastIrregular } = results;
assert.ok(Math.hypot(lone.x, lone.z - 1.35) < 1e-8);
assert.ok(Math.abs(east.turnDeg - 22.523852) < 1e-5);
for (const other of [eastSlow, eastIrregular]) assert.ok(Math.hypot(other.x - east.x, other.z - east.z) < 0.05);
// Test-only charge counts. Stop both sources at release so no subsequent pulse masks stale particles.
results.charges = [0, 1, 3].map(charges => {
  const { place, step, from } = room(), a = place(80), b = place(86);
  a.fieldCharges = charges; step(0.6);
  const ids = from(a).map(s => s.id); assert.equal(ids.length, charges);
  a.life = a.t; b.life = b.t; step(1.19);
  assert.deepEqual(from(a).map(s => s.id), ids);
  step(0.01); const residual = from(a).length; assert.equal(residual, 0);
  return { charges, spawned: ids.length, aliveAt1190ms: ids.length, residualAt1200ms: residual };
});
// Unmodified launch stream: the same seed replays, and successive pulses vary even without other poles.
function headings(seed) {
  const { place, step, from } = room({ seed, fixedLaunch: false }), emitter = place(80);
  return Array.from({ length: 16 }, () => {
    step(0.6);
    const fresh = from(emitter).filter(s => s.t < 1e-9);
    assert.equal(fresh.length, 1);
    const [{ vx, vz }] = fresh;
    assert.ok(Math.abs(Math.hypot(vx, vz) - 9) < 1e-9);
    return (Math.atan2(vz, vx) * 180 / Math.PI + 360) % 360;
  });
}
const sample = headings(20261202);
assert.deepEqual(sample, headings(20261202));
assert.notDeepEqual(sample, headings(20261203));
const quadrants = [0, 0, 0, 0];
for (const heading of sample) quadrants[Math.floor(heading / 90)]++;
assert.ok(quadrants.every(count => count > 0));
results.seeded = { seed: 20261202, launchAnglesDeg: sample.map(a => +a.toFixed(2)), quadrants };
console.log(JSON.stringify(results, null, 2));
