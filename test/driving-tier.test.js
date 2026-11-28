import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, SURF } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { setRoute, updateRoute, routeAhead, routeTargets, ROUTE_EVERY } from '../src/sim/route.js';
import { PARKED, OCCUPIED, TRAFFIC, tagRoadProp, updateTraffic, carInteract, drive, exitCell, footprint, initCars, parkStreetCar, useCar } from '../src/sim/cars.js';

const city = generateWorld(20261125), dt = 1 / 60;
const step = (raid, frames, input = {}) => {
  for (let i = 0; i < frames; i++) stepRaid(raid, dt, { mx: 0, mz: 0, aimX: raid.player.x + 1, aimZ: raid.player.z, ...input });
};

for (const [kind, x, z] of [['car', 117.3, 226], ['taxi', 291, 212.8]]) {
  test(`driving: enter a generated ${kind}, drive a block, park and fight again`, () => {
    const raid = new Raid({ world: city, seed: 17 }), p = raid.player;
    const v = raid.cars.find(c => c.kind === kind && c.x === x && c.z === z);
    assert.ok(v, 'the fixture is an actual street vehicle');
    const bay = v.cells.slice(), origin = city.grid.slice();
    Object.assign(p, exitCell(raid, v)); raid.world.place(p);
    if (v.stamp === TRAFFIC) {
      assert.equal(raid.findInteract().label, 'Stop taxi');
      step(raid, 50, { interact: true });
      assert.equal(raid.driving, null, 'one held Use stops traffic without boarding');
      assert.equal(v.speed, 0); assert.ok(v.cells.every(n => raid.world.grid[n] === PARKED));
      step(raid, 1);
    }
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
    const fresh = next.cars.find(c => c.id === v.id);
    assert.deepEqual([fresh.x, fresh.z, fresh.hp], [x, z, 80]);
    assert.deepEqual(city.grid, origin, 'the district template was never used as a parking save');
  });
}

// A clear junction on an isolated copy of the world, using its real grid/circle/floor rules.
function junction(yaw = 0, x = 50.5, z = 50.5, secondCar = false) {
  const r = new Raid({ world: city, seed: 17 }), w = r.world; w.grid.fill(0); w.ownFloor().fill(0);
  w.surface = new Uint8Array(w.grid.length).fill(SURF.ROAD);
  w.zone = new Uint8Array(w.zone.length).fill(1); w.doorCell = new Int16Array(w.grid.length); w.vehicles = [];
  assert.ok(parkStreetCar(w, { kind: 'car', x, z, yaw, W: 1.85, L: 4.3 }));
  if (secondCar) assert.ok(parkStreetCar(w, { kind: 'taxi', x, z: z + 10, yaw, W: 2, L: 4.3 }));
  w.roadProps = new Map();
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

test('driving: water, walls, untagged solid props, height changes and the Shelter block the bumper', () => {
  for (const obstacle of ['water', 'wall', 'solid', 'drop', 'Shelter']) {
    const r = junction(0, 50.5, 94.5), w = r.world, v = r.driving;
    if (obstacle === 'Shelter') w.zone[w.blockIndex(50, 100)] = 0;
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
  const v = raid.cars.find(c => c.kind === 'taxi' && c.x === 227 && c.z === 390.8), van = raid.jobs.list.find(j => j.kind === 'van');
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

test('driving: a bumper damages hostiles and civilians; accidental contact deflects a disguise without revealing it', () => {
  for (const state of ['hunt', 'civ', 'disguised']) {
    const r = junction(), v = r.driving;
    const e = r.spawnEnemy('walker', v.x, v.z + 8, { state, isMimic: state !== 'civ' });
    const hp = e.hp;
    v.speed = 14; drive(r, 0.48, { throttle: 1 });
    if (state === 'disguised') { assert.equal(e.hp, hp); assert.equal(e.state, state); }
    else assert.ok(hp - e.hp >= 16 && hp - e.hp <= 28);
    assert.ok(v.hp >= 66 && v.hp <= 72 && v.speed !== 0);
    const impact = v.z; drive(r, 0.25, { throttle: 1 });
    assert.ok(v.z > impact && r.world.circleFree(e.x, e.z, e.r), 'the car can follow through without pinning the body');
  }
});

test('driving: repeated rams damage another car, bounce the driver and destroy a weakened target', () => {
  const r = junction(0, 50.5, 50.5, true), v = r.driving, other = r.cars[1];
  v.speed = 16; drive(r, 0.5, { throttle: 1 });
  assert.ok(other.hp < 64 && other.hp >= 52 && v.hp < 80 && v.speed < 0);
  assert.ok(!v.cells.some(n => other.cells.includes(n)));
  other.hp = 5; v.speed = 14; drive(r, 0.1, { throttle: 1 });
  assert.equal(other.hp, 0); assert.deepEqual(other.cells, []);
  assert.ok(r.events.some(e => e.t === 'explode'));
});

test('driving: kerb fixtures lose HP, then release their cover and matching render parts', () => {
  const r = junction(), v = r.driving, w = r.world, n = 58 * w.size + 50;
  const { parts } = [...city.roadProps.values()].find(prop => prop.parts.length > 1);
  assert.ok(parts.length > 1);
  tagRoadProp(w, parts, 50, 58, 53, 59);
  w.grid[n + 2] = 2; // a later solid stamp owns this end of the barrier
  const prop = w.roadProps.get(n);
  v.speed = 11; drive(r, 0.5, { throttle: 1 });
  assert.ok(r.propHp.get(prop) > 0 && r.propHp.get(prop) < 24); assert.equal(w.cell(50, 58), 2);
  v.speed = 12; drive(r, 0.12, { throttle: 1 });
  assert.equal(w.grid[n], 0); assert.deepEqual(w.crushedParts, [parts]);
  assert.equal(w.grid[n + 1], 0); assert.equal(w.grid[n + 2], 2);
  drive(r, 1.2, { throttle: 1 }); assert.ok(v.z > 59);
});

test('driving: a shot detonates a weakened car immediately and hits every nearby faction once', () => {
  const r = junction(), v = r.driving, p = r.player, { x, z } = v;
  useCar(r, carInteract(r)); Object.assign(p, { x: x - 5, z }); r.world.place(p);
  const hostile = r.spawnEnemy('brute', x, z + 4, { state: 'hunt' });
  const lurker = r.spawnEnemy('brute', x + 3, z + 1, { state: 'disguised' });
  const civ = r.spawnEnemy('walker', x + 2, z, { state: 'civ', isMimic: false });
  const far = r.spawnEnemy('walker', x, z + 8), outside = far.hp;
  const post = r.addSummon('sentry', x, z + 2, 10, undefined, { post: true });
  const drone = r.addSummon('drone', x, z - 3, 10);
  const hp = p.hp, eh = hostile.hp, lh = lurker.hp, sh = post.hp, damage = p.maxHp * 0.45;
  const cells = v.cells.slice(); v.hp = 8;
  const shoot = y => { r.fireBullet(p.x, z, 1, 0, { dmg: 12, y, line: { k: 0 }, range: 20 }); r.updateProjectiles(0.12); };
  shoot(4); assert.equal(v.hp, 8, 'a high round clears the roof');
  const wall = Math.floor(z) * r.world.size + Math.floor(x - 3);
  r.world.grid[wall] = 1; shoot(1.3); assert.equal(v.hp, 8, 'a nearer wall takes the round');
  r.world.grid[wall] = 0; shoot(1.3);
  assert.equal(v.hp, 0); assert.ok(cells.every(n => !r.world.grid[n] && !r.carAt.has(n)));
  assert.ok(Math.abs(hp - p.hp - damage * (1 - p.dr)) < 1e-6);
  assert.ok(hostile.hp < eh); assert.equal(lurker.hp, lh - damage); assert.equal(lurker.state, 'disguised');
  assert.ok(civ.dead && r.civKills === 1); assert.equal(far.hp, outside);
  assert.equal(post.hp, Math.max(0, sh - damage)); assert.ok(drone.dead);
  assert.equal(carInteract(r), null); shoot(1.3);
  assert.equal(r.events.filter(e => e.t === 'explode').length, 1);
});

test('driving: a fatal bumper impact empties the seat on legal ground and hurts the driver', () => {
  const r = junction(0, 50.5, 50.5, true), v = r.driving, p = r.player, hp = p.hp;
  v.hp = 1; v.speed = 16; drive(r, 0.55, { throttle: 1 });
  assert.equal(r.driving, null); assert.equal(v.hp, 0); assert.ok(p.hp < hp);
  assert.deepEqual([p.x, p.z], [v.x, v.z]); assert.ok(r.world.circleFree(p.x, p.z, p.r));
});

test('driving: most kerb cars travel their own carriageway; most carpark bays stay occupied and stationary', () => {
  const r = new Raid({ world: city, seed: 17 }), w = r.world;
  const road = r.cars.filter(c => c.segment), traffic = road.filter(c => c.stamp === TRAFFIC);
  const lots = city.vehicles.filter(c => c.cells && c.carpark), parked = r.cars.filter(c => c.carpark);
  assert.ok(traffic.length / road.length >= 0.7 && traffic.length / road.length <= 0.8);
  assert.ok(parked.length / lots.length >= 0.8 && parked.length / lots.length <= 0.9);
  const poses = new Map(r.cars.map(c => [c, [c.x, c.z]])), version = w.meshVer;
  for (let i = 0; i < 180; i++) updateTraffic(r, dt);
  assert.ok(traffic.filter(c => Math.hypot(c.x - poses.get(c)[0], c.z - poses.get(c)[1]) > 2).length > traffic.length * 0.8);
  for (const c of r.cars) {
    if (c.stamp === PARKED) { assert.equal(c.speed, 0); assert.deepEqual([c.x, c.z], poses.get(c)); }
    else {
      const { vert, c: center, half, a, b } = c.segment, at = vert ? c.z : c.x;
      assert.ok(Math.abs((vert ? c.x : c.z) - center) + c.W / 2 <= half && at >= a && at <= b);
      assert.ok(c.cells.every(n => w.zoneAt(n % w.size, Math.floor(n / w.size)) !== 0));
      assert.ok(!parked.includes(c));
    }
    assert.ok(c.cells.every(n => w.grid[n] === c.stamp && r.carAt.get(n) === c));
  }
  assert.equal(w.meshVer, version, 'traffic never rebuilds the district walking mesh');
});

test('driving: a followed objective re-anchors the walking guide at the moving seat on the half-second cadence', () => {
  const r = junction(), p = r.player, v = r.driving;
  const dest = routeTargets(r).find(t => t.kind === 'extract'); setRoute(r, dest);
  const guide = r.route.result; assert.ok(guide.ok && !guide.parked && routeAhead(guide, p.x, p.z));
  assert.deepEqual(guide.path[0], { x: p.x, z: p.z });
  v.speed = 14; drive(r, 0.4, { throttle: 1 }); updateRoute(r, 0.4);
  assert.equal(r.route.result, guide);
  drive(r, 0.11, { throttle: 1 }); updateRoute(r, ROUTE_EVERY - 0.4 + 0.01);
  const next = r.route.result;
  assert.ok(next.ok && next.driving && !next.parked); assert.ok(routeAhead(next, p.x, p.z));
  assert.deepEqual(next.path[0], { x: v.x, z: v.z }); assert.ok(next.path[0].z > guide.path[0].z + 5);
  assert.ok(v.cells.every(n => r.world.grid[n] === OCCUPIED));
});
