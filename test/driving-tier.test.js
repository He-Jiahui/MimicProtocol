import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, SURF } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { carInteract, drive, exitCell, footprint, initCars, parkStreetCar, useCar } from '../src/sim/cars.js';

const city = generateWorld(20261125), dt = 1 / 60;
const step = (raid, frames, input = {}) => {
  for (let i = 0; i < frames; i++) stepRaid(raid, dt, { mx: 0, mz: 0, aimX: raid.player.x + 1, aimZ: raid.player.z, ...input });
};

for (const [kind, x, z] of [['car', 117.3, 470], ['taxi', 227, 394.6]]) {
  test(`driving: enter a generated ${kind}, drive a block, park and fight again`, () => {
    const raid = new Raid({ world: city, seed: 17 }), p = raid.player;
    const v = raid.cars.find(c => c.kind === kind && c.x === x && c.z === z);
    assert.ok(v, 'the fixture is an actual street vehicle');
    const bay = v.cells.slice(), origin = city.grid.slice();
    Object.assign(p, exitCell(raid, v)); raid.world.place(p);
    assert.equal(raid.findInteract().label, kind === 'taxi' ? 'Get in taxi' : 'Get in car');
    step(raid, 50, { interact: true });
    assert.equal(raid.driving, v, 'holding the same Use does not eject the driver');
    step(raid, 500, { throttle: 1, m1: true, m2: true, dodge: true, ult: true, scan: true });
    assert.ok(Math.hypot(p.x - x, p.z - z) > 100, 'drove a whole district block');
    assert.deepEqual([p.x, p.z], [v.x, v.z]);
    assert.ok(bay.every(i => raid.world.grid[i] === 0), 'the bay has no ghost cover');
    assert.ok(!raid.events.some(e => e.t === 'skill' || e.t === 'muzzle' || e.t === 'scan'));
    assert.ok(!p.dash && !p.channel);
    step(raid, 45, { interact: true });
    assert.equal(raid.driving, null, 'holding Use does not re-enter');
    assert.ok(raid.world.circleFree(p.x, p.z, p.r));
    assert.equal(raid.world.cell(v.x, v.z), 2, 'the car provides cover where it stopped');
    assert.equal(v.speed, 0);
    step(raid, 10, { m1: true });
    assert.ok(raid.events.some(e => e.t === 'muzzle'), 'the foot weapon is usable after exiting');
    const next = new Raid({ world: city, seed: 17 });
    assert.deepEqual([next.cars[v.id].x, next.cars[v.id].z], [x, z]);
    assert.deepEqual(city.grid, origin, 'the district template was never used as a parking save');
  });
}

// A clear junction on an isolated copy of the world, using its real grid/circle/floor rules.
function junction(yaw = 0, x = 50.5, z = 50.5) {
  const w = city.overlay(); w.grid.fill(0); w.ownFloor().fill(0);
  w.surface = new Uint8Array(w.grid.length).fill(SURF.ROAD);
  w.zone = new Uint8Array(w.zone.length).fill(1); w.doorCell = new Int16Array(w.grid.length); w.vehicles = [];
  assert.ok(parkStreetCar(w, { kind: 'car', x, z, yaw, W: 1.85, L: 4.3 }));
  const r = { world: w, mode: 'raid', doorVer: 0, enemies: [], player: { r: 0.45 }, toast() {} };
  initCars(r); Object.assign(r.player, exitCell(r, r.cars[0])); useCar(r, carInteract(r)); return r;
}

test('driving: the entire rotated footprint fits, including side cells but not empty bounding-box corners', () => {
  const r = junction(Math.PI / 4), car = r.driving, w = r.world;
  const cells = footprint(car);
  assert.ok(cells.some(([i, j]) => i === 51 && j === 50), 'between probe points along a sill');
  assert.ok(cells.some(([i, j]) => i === 52 && j === 52), 'the nose just clips the corner of this square');
  assert.ok(!cells.some(([i, j]) => i === 48 && j === 52), 'outside the hull');
  w.grid[52 * w.size + 53] = 1;
  drive(r, 1.2, { throttle: 1 });
  assert.ok(car.x > 50.5 && car.x < 53 && car.speed === 0, 'a large step cannot tunnel through a single post');
  assert.equal(w.cell(53, 52), 1);
  const stopped = car.x;
  for (let i = 0; i < 80; i++) drive(r, dt, { throttle: -1, steer: 0.5 });
  assert.ok(car.x < stopped && car.yaw > Math.PI / 4, 'the car can reverse and turn away');
});

test('driving: water, walls, bulky props, other cars, height changes and the Shelter block the bumper', () => {
  for (const obstacle of ['water', 'wall', 'crate', 'taxi', 'drop', 'Shelter']) {
    const r = junction(0, 50.5, 94.5), w = r.world, v = r.driving;
    if (obstacle === 'taxi') assert.ok(parkStreetCar(w, { kind: 'taxi', x: 50.5, z: 102.5, W: 2, L: 4.3, yaw: 0 }));
    else if (obstacle === 'Shelter') w.zone[w.blockIndex(50, 100)] = 0;
    else if (obstacle === 'water') w.paint(49, 100, 52, 101, SURF.WATER);
    else if (obstacle === 'drop') w.setFloor(49, 100, 52, 101, -1);
    else w.fillRect(49, 100, 52, 101, obstacle === 'wall' ? 1 : 2);
    drive(r, 2, { throttle: 1 });
    assert.ok(v.z > 94.5 && v.z + v.L / 2 <= 100.000001 && v.speed === 0, obstacle);
  }
});

test('driving: a boxed-in driver stays seated until a reachable adjacent cell is free', () => {
  const r = junction(), w = r.world, v = r.driving;
  for (let j = 46; j <= 54; j++) for (let i = 47; i <= 53; i++) if (!w.cell(i, j)) w.grid[j * w.size + i] = 2;
  let offer = carInteract(r);
  assert.deepEqual([offer.ok, offer.label], [false, 'Boxed in: no safe exit']);
  useCar(r, offer); assert.equal(r.driving, v);
  // One free cell beyond the bumper, including its whole foot radius.
  w.grid[53 * w.size + 50] = 0;
  r.enemies.push({ x: 50.5, z: 53.5, r: 0.5 });
  assert.equal(exitCell(r, v), null, 'do not place the operator inside another body');
  r.enemies.length = 0; offer = carInteract(r);
  assert.deepEqual(offer.exit, { x: 50.5, z: 53.5 });
  useCar(r, offer); assert.equal(r.driving, null); assert.equal(r.player.z, 53.5);
  w.fillRect(48, 53, 53, 54, 2); r.player.z = 54.5;
  assert.equal(carInteract(r), null, 'cannot board through a low obstruction');
});

test('driving: jobs and searchable compartments keep priority; the hub never offers a car', () => {
  const raid = new Raid({ world: city, seed: 17 });
  assert.ok(raid.cars.length && raid.cars.every(v => ['car', 'taxi'].includes(v.kind)));
  assert.ok(city.containers.filter(c => c.veh).every(c => !c.veh.cells));
  const v = raid.cars.find(c => c.kind === 'taxi' && c.x === 227 && c.z === 394.6), van = raid.jobs.list.find(j => j.kind === 'van');
  Object.assign(raid.player, exitCell(raid, v));
  assert.equal(raid.findInteract().st, v);
  // Put the driver's service point in overlapping use range so prompt priority is exercised.
  Object.assign(van, { x: raid.player.x + 2.6, z: raid.player.z, state: 'known' });
  assert.equal(raid.findInteract().act, 'start');
  Object.assign(van, { state: 'done', ready: true, waitT: 12 });
  const board = raid.findInteract(); assert.equal(board.act, 'board');
  raid.completeInteract(board); assert.equal(raid.result.outcome, 'extracted'); assert.equal(raid.driving, null);
  const hub = new Raid({ world: city, mode: 'hub' }); Object.assign(hub.player, raid.player);
  assert.notEqual(hub.findInteract()?.type, 'car');
});

test('driving: the car yields to a human-looking body without damage or forced movement', () => {
  const r = junction(), person = { x: 50.5, z: 59.3, r: 0.45, hp: 50, state: 'disguised' };
  r.enemies.push(person);
  drive(r, 1.8, { throttle: 1 });
  assert.equal(r.driving.speed, 0); assert.ok(r.driving.z > 51 && r.driving.z < 58);
  assert.ok(r.world.circleFree(person.x, person.z, person.r), 'new footprint leaves the person room');
  assert.deepEqual([person.x, person.z, person.hp, person.state], [50.5, 59.3, 50, 'disguised']);
});
