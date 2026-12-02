import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid } from '../src/sim/raid.js';
import { startBoss, updateBoss } from '../src/sim/boss.js';
import { launchBurst } from '../src/sim/planar-motion.js';
import { generateWorld } from '../src/sim/world.js';

// The open avenue crosses this generated Shelter's north edge at (250, 400).
const world = generateWorld(20261125), dt = 1 / 60;
function movePlayer(r, x, z) {
  Object.assign(r.player, { x, z }); r.world.place(r.player); r.computeField();
}
function tick(r, seconds, check) {
  for (let i = 0; i < seconds * 60; i++) { if (i % 12 === 0) r.computeField(); r.updateEnemies(dt); check?.(); }
}

for (const role of ['rusher', 'flanker', 'stalker']) {
  test(`Shelter: a hunting ${role} waits alive at the line, tracks the operator and resumes`, () => {
    const r = new Raid({ world, seed: 8 });
    movePlayer(r, 250, 398.5);
    const e = r.spawnEnemy('walker', 250, 385, role === 'flanker' ? { elite: ['armored'] } : {});
    e.role = role;
    tick(r, 0.5);
    assert.ok(e.z > 385, 'already pursuing outside');
    movePlayer(r, 250, 400.1);
    const hp = r.player.hp;
    const outside = () => { assert.notEqual(world.zoneAt(e.x, e.z), 0); assert.equal(e.hp, e.maxHp); assert.equal(e.dead, false); };
    tick(r, 8, outside);
    assert.ok(400 - e.z < e.r + 0.3, 'at the edge');
    const stopped = [e.x, e.z];
    movePlayer(r, 255, 480); // beyond the usual 62 m recycle distance
    tick(r, 5, () => { outside(); assert.deepEqual([e.x, e.z], stopped); assert.equal(e.moving, false); });
    assert.ok(Math.cos(e.face - Math.atan2(480 - e.z, 255 - e.x)) > 0.999);
    assert.equal(r.player.hp, hp);
    movePlayer(r, 250, 384);
    tick(r, 1);
    assert.ok(e.z < stopped[1] - 1, 'the same hunter is back in pursuit');
  });
}

test('Shelter: committed attacks break off and fliers and a Titan hold alongside ground hunters', () => {
  for (const kind of ['mite', 'skitter', 'brute', 'shrike', 'bellows', 'titan']) {
    const r = new Raid({ world, seed: 5 });
    movePlayer(r, 250, 400.1);
    const e = r.spawnEnemy(kind, 250, 398.5);
    if (kind === 'shrike') { e.mode = 'dive'; e.dive = { motion: launchBurst(0, 1, 2.5, 0.35, 1.6), x: 250, z: 401, y: 0, verticalSpeed: 0, accel: -12 / 0.35 ** 2, t: 0 }; }
    else if (kind === 'brute') { e.mode = 'charge'; e.modeT = 1; e.charge = launchBurst(0, 1, 13, 1, 6); }
    else if (kind === 'mite' || kind === 'skitter') e.leap = launchBurst(0, 1, 8.4, 0.4);
    else e.windupT = dt / 2;
    const hp = r.player.hp;
    tick(r, 4, () => { assert.notEqual(world.zoneAt(e.x, e.z), 0, kind); assert.equal(r.player.hp, hp, kind); });
    assert.equal(e.moving, false, kind); assert.ok(e.z > 398, kind);
    assert.equal(e.hp, e.maxHp, kind); assert.equal(r.projectiles.length, 0);
    movePlayer(r, 250, 383);
    const z = e.z; tick(r, 1);
    assert.ok(e.z < z - 0.25, `${kind} resumes`);
  }
});

test('Shelter: a hunter found inside is placed on free exterior footing without a kill or drop', () => {
  const r = new Raid({ world, seed: 5 });
  movePlayer(r, 250, 402);
  const e = r.spawnEnemy('brute', 250, 417);
  tick(r, dt);
  assert.notEqual(world.zoneAt(e.x, e.z), 0);
  assert.ok(400 - e.z <= e.r + 0.1 && r.world.circleFree(e.x, e.z, e.r * 0.8));
  const pos = [e.x, e.z]; tick(r, 8);
  assert.deepEqual([e.x, e.z], pos); assert.equal(e.hp, e.maxHp); assert.equal(e.dead, false);
  assert.equal(r.kills, 0); assert.equal(e.noDrop, undefined);
});

test('Shelter: a missed charge, pounce or pack shove cannot carry a hunter inside after the operator sidesteps', () => {
  const r = new Raid({ world, seed: 6 });
  movePlayer(r, 250, 389);
  const a = r.spawnEnemy('brute', 249, 399.98), b = r.spawnEnemy('mite', 251, 399.98);
  a.mode = 'charge'; a.modeT = 1; a.charge = launchBurst(0, 1, 13, 1, 6);
  b.leap = launchBurst(0, 1, 8.4, 0.4);
  const c = r.spawnEnemy('walker', 249, 399.8); c.stunT = 2;
  tick(r, 0.5, () => { for (const e of [a, b, c]) assert.notEqual(world.zoneAt(e.x, e.z), 0); });
});

test('Shelter: a pack queues behind the front hunter without moving it', () => {
  const r = new Raid({ world, seed: 5 }); movePlayer(r, 250, 403);
  const pack = [399.7, 396, 393].map(z => r.spawnEnemy('walker', 250, z));
  tick(r, 5);
  const line = pack.map(e => [e.x, e.z]);
  assert.ok(pack.every(e => 400 - e.z < 5));
  tick(r, 3, () => assert.deepEqual(pack.map(e => [e.x, e.z, e.moving]), line.map(pos => [...pos, false])));
});

test('Shelter: a released hunter takes the street around the corner instead of cutting through', () => {
  const yard = generateWorld(4, { annex: true });
  yard.zone.fill(1); yard.zone[3] = 0; // southeast of (100, 100)
  const r = new Raid({ world: yard });
  movePlayer(r, 103, 103);
  const e = r.spawnEnemy('walker', 106, 99.6); e.role = 'rusher';
  tick(r, 1); movePlayer(r, 98, 106);
  tick(r, 4, () => assert.notEqual(yard.zoneAt(e.x, e.z), 0));
  assert.ok(r.player.hp < r.player.maxHp, 'reached and struck the operator around the corner');
});

test('Shelter: a walker at the opposite entrance survives the long trip back into chase range', () => {
  const r = new Raid({ world, seed: 4 });
  // An open street along the north face isolates the chase distance and field bounds.
  r.world.hasHeight = false; r.world.fillRect(185, 380, 315, 425, 0);
  movePlayer(r, 201, 406);
  const e = r.spawnEnemy('walker', 199.5, 406); e.role = 'rusher';
  tick(r, 1); movePlayer(r, 301, 406);
  tick(r, 32, () => { assert.equal(e.dead, false); assert.notEqual(world.zoneAt(e.x, e.z), 0); });
  assert.ok(r.player.hp < r.player.maxHp, 'back within striking distance, walking around the Shelter');
});

test('Shelter: a roaming Regent holds outside without advancing its arena rotation', () => {
  const r = new Raid({ world, seed: 5 });
  movePlayer(r, 250, 403);
  startBoss(r, 'finial', { x: 250, z: 383, r: 8 });
  const B = r.boss, e = B.e;
  B.phase = 3; B.intro = 0; // Exercise pursuit outside an arena, after the phase-one reset rule.
  e.x = 250; e.z = 394; r.world.place(e);
  const hp = e.hp;
  for (let i = 0; i < 6 * 60; i++) { r.updateEnemies(dt); updateBoss(r, dt); assert.notEqual(world.zoneAt(e.x, e.z), 0); }
  assert.ok(400 - e.z < e.r + 0.2); assert.equal(e.moving, false);
  assert.equal(B.atkN, 0); assert.equal(e.hp, hp);
  const z = e.z; movePlayer(r, 250, 383);
  for (let i = 0; i < 60; i++) { r.updateEnemies(dt); updateBoss(r, dt); }
  assert.ok(e.z < z - 1);
});

test('Shelter: a following patient can still take a shortcut across the corner', () => {
  const yard = generateWorld(4, { annex: true });
  yard.zone.fill(1); yard.zone[3] = 0;
  const r = new Raid({ world: yard }); movePlayer(r, 97, 105);
  const patient = r.spawnEnemy('walker', 105, 99, { state: 'patient', isMimic: false });
  const walker = r.spawnEnemy('walker', 115, 96);
  let crossed = false;
  tick(r, 4, () => { crossed ||= yard.zoneAt(patient.x, patient.z) === 0; assert.notEqual(yard.zoneAt(walker.x, walker.z), 0); });
  assert.ok(crossed, 'the route restriction applies only to hunters');
});
