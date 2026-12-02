import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, SURF } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { placePin, setRoute, updateRoute, routeAhead, routeTargets, ROUTE_EVERY } from '../src/sim/route.js';
import { toggleAutodrive } from '../src/sim/vehicle-guide.js';
import { damageCar, PARKED, OCCUPIED, TRAFFIC, SMALL_DRESS, CRUSHABLE, tagRoadProp, updateTraffic, carInteract, drive, exitCell, footprint, initCars, parkStreetCar, useCar } from '../src/sim/cars.js';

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
    assert.deepEqual([fresh.x, fresh.z, fresh.hp], [x, z, 1000]);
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
    const hp = e.hp, before = v.hp;
    v.speed = 14; drive(r, 0.48, { throttle: 1 });
    if (state === 'disguised') { assert.equal(e.hp, hp); assert.equal(e.state, state); }
    else assert.ok(hp - e.hp >= 16 && hp - e.hp <= 28);
    assert.ok(before - v.hp >= 8 && before - v.hp <= 14 && v.speed !== 0);
    const impact = v.z; drive(r, 0.25, { throttle: 1 });
    assert.ok(v.z > impact && r.world.circleFree(e.x, e.z, e.r), 'the car can follow through without pinning the body');
  }
});

test('driving: a faster ram does more damage and carries a walker farther along travel, including in reverse', () => {
  function impact(speed) {
    const r = junction(), v = r.driving, x = v.x + 0.6, z = v.z + Math.sign(speed) * 4;
    const e = r.spawnEnemy('walker', x, z), hp = e.hp;
    v.speed = speed; drive(r, 0.8, { throttle: speed / (speed < 0 ? 6 : 17) });
    assert.equal(e.x, x, 'an off-center hit does not push sideways');
    assert.ok((e.z - z) * speed > 0);
    return { distance: Math.abs(e.z - z), damage: hp - e.hp };
  }
  const slow = impact(4), fast = impact(16), reverse = impact(-4);
  assert.ok(fast.distance > slow.distance && fast.damage > slow.damage);
  assert.ok(Math.abs(reverse.distance - slow.distance) < 1e-6);
});

test('driving: an oblique ram slides a walker along a one-cell wall without crossing it', () => {
  const r = junction(Math.PI / 4), v = r.driving, w = r.world;
  const e = r.spawnEnemy('walker', 53.4, 53.4);
  w.fillRect(54, 49, 55, 62, 1);
  v.speed = 17; drive(r, 0.5, { throttle: 1 });
  assert.ok(e.z > 55.4 && e.x + e.r <= 54);
  assert.ok(w.circleFree(e.x, e.z, e.r));
});

test('driving: a ram toward the Shelter stops the walker on the street side of the boundary', () => {
  const r = junction(0, 50.5, 94.5), v = r.driving, w = r.world;
  w.zone[w.blockIndex(v.x, 100)] = 0;
  const e = r.spawnEnemy('walker', v.x, 98), hp = e.hp;
  v.speed = 17; drive(r, 0.5, { throttle: 1 });
  assert.ok(e.hp < hp && e.z > 98 && e.z + e.r <= 100);
  assert.notEqual(w.zoneAt(e.x, e.z), 0);
  assert.ok(!e.kz, 'no deferred combat shove carries the body over the edge');
});

test('driving: repeated rams damage another car, bounce the driver and destroy a weakened target', () => {
  const r = junction(0, 50.5, 50.5, true), v = r.driving, other = r.cars[1];
  const hp = other.hp, ownHP = v.hp;
  v.speed = 16; drive(r, 0.5, { throttle: 1 });
  assert.ok(hp - other.hp > 16 && hp - other.hp <= 28 && ownHP - v.hp === (hp - other.hp) / 2 && v.speed < 0);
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
  lurker.hp = lurker.maxHp = 300; // survives the 240-damage blast without shedding the disguise
  const civ = r.spawnEnemy('walker', x + 2, z, { state: 'civ', isMimic: false });
  const far = r.spawnEnemy('walker', x, z + 8), outside = far.hp;
  const post = r.addSummon('sentry', x, z + 2, 10, undefined, { post: true });
  const unposted = r.addSummon('sentry', x, z - 3, 10);
  const hp = p.hp, eh = hostile.hp, lh = lurker.hp, sh = post.hp, damage = p.maxHp * 0.45;
  const cells = v.cells.slice(); v.hp = 8;
  const shoot = y => { r.fireBullet(p.x, z, 1, 0, { dmg: 12, y, line: { k: 0 }, range: 20 }); r.updateProjectiles(0.12); };
  shoot(4); assert.equal(v.hp, 8, 'a high round clears the roof');
  const wall = Math.floor(z) * r.world.size + Math.floor(x - 3);
  r.world.grid[wall] = 1; shoot(1.3); assert.equal(v.hp, 8, 'a nearer wall takes the round');
  r.world.grid[wall] = 0; shoot(1.3);
  assert.equal(v.hp, 0); assert.ok(cells.every(n => !r.world.grid[n] && !r.carAt.has(n)));
  assert.ok(Math.abs(hp - p.hp - damage * (1 - p.dr)) < 1e-6);
  assert.ok(hostile.hp < eh); assert.equal(lurker.hp, lh - 240); assert.equal(lurker.state, 'disguised');
  assert.ok(civ.dead && r.civKills === 1); assert.equal(far.hp, outside);
  assert.equal(post.hp, Math.max(0, sh - 240)); assert.ok(unposted.dead);
  assert.equal(carInteract(r), null); shoot(1.3);
  assert.equal(r.events.filter(e => e.t === 'explode').length, 1);
});

test('driving: a fatal bumper impact empties the seat on legal ground without passing the hit to the driver', () => {
  const r = junction(0, 50.5, 50.5, true), v = r.driving, p = r.player, hp = p.hp;
  v.hp = 1; v.speed = 16; drive(r, 0.55, { throttle: 1 });
  assert.equal(r.driving, null); assert.equal(v.hp, 0); assert.equal(p.hp, hp);
  assert.deepEqual([p.x, p.z], [v.x, v.z]); assert.ok(r.world.circleFree(p.x, p.z, p.r));
});

test('driving: most kerb cars travel the road network; most carpark bays stay occupied and stationary', () => {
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
      if (!c.edge?.junction) assert.ok(Math.abs((vert ? c.x : c.z) - center) + c.W / 2 <= half && at >= a && at <= b);
      assert.ok(c.cells.every(n => [SURF.ROAD, SURF.ALLEY, SURF.XWALK_X, SURF.XWALK_Z, SURF.LANE_X, SURF.LANE_Z].includes(w.surface[n])));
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

// Two bends and a tempting short street cut off by a wall. The rectangle between the
// streets is pedestrian floor; a straight line to the pin would cross it.
function trafficBlock(second = false) {
  const r = junction(), w = r.world; w.grid.fill(0); w.surface.fill(SURF.FLOOR);
  w.vehicles = []; w.roadSegments = []; r.enemies = [];
  function road(vert, c, a, b, half, surface) {
    const s = { vert, c, a, b, half }; w.roadSegments.push(s);
    if (vert) w.paint(c-half, a-half, c+half, b+half, surface);
    else w.paint(a-half, c-half, b+half, c+half, surface);
    return s;
  }
  const first = road(false, 40, 30, 70, 4, SURF.ROAD);
  const crossing = road(true, 70, 40, 80, 4, SURF.ROAD);
  road(false, 80, 30, 70, 2, SURF.ALLEY);
  road(true, 30, 40, 80, 4, SURF.ROAD);
  road(false, 40, 70, 100, 4, SURF.ROAD);
  w.paint(59, 36, 61, 44, SURF.XWALK_X); w.paint(70, 50, 71, 68, SURF.LANE_Z);
  w.fillRect(77, 36, 78, 44, 1);
  assert.ok(parkStreetCar(w, { kind: 'taxi', x: 45, z: 37.3, yaw: Math.PI/2, W: 2, L: 4.3, segment: first }));
  if (second) assert.ok(parkStreetCar(w, { kind: 'car', x: 67.3, z: 65, yaw: Math.PI, W: 1.85, L: 4.3, segment: crossing }));
  initCars(r); Object.assign(r.player, { x: 22, z: 32 });
  return r;
}

test('traffic: ambient cars loop through intersections and a narrow alley without a pin', () => {
  const r = trafficBlock(), w = r.world, [v] = r.traffic;
  const visited = new Set();
  for (let i = 0; i < 1800; i++) {
    const { x, z, yaw } = v; updateTraffic(r, 0.05);
    assert.ok((v.x - x)*Math.sin(yaw) + (v.z - z)*Math.cos(yaw) >= -1e-7, 'no reversing');
    assert.ok(Math.abs(Math.atan2(Math.sin(v.yaw-yaw), Math.cos(v.yaw-yaw))) < 0.3, 'no heading snap');
    assert.ok(v.cells.every(n => w.grid[n] === TRAFFIC && w.surface[n] !== SURF.FLOOR));
    visited.add(v.segment);
  }
  assert.ok(visited.size === 4, 'circulates on all four connecting streets');
  assert.ok(!visited.has(w.roadSegments[4]), 'did not enter blocked spur');
});

test('traffic: a followed map pin dispatches an NPC to a reachable road point; clearing it resumes traffic', () => {
  const r = trafficBlock(), w = r.world, [v] = r.traffic;
  const pin = placePin(r, 47, 84); assert.equal(r.route.target.key, `pin:${pin.id}`);
  for (let i = 0; i < 450; i++) {
    updateTraffic(r, 0.1);
    assert.ok(v.cells.every(n => w.surface[n] !== SURF.FLOOR));
  }
  assert.ok(v.z > 79 && Math.hypot(v.x-pin.x, v.z-pin.z) < 7);
  const arrived = [v.x, v.z]; updateTraffic(r, 1); assert.deepEqual([v.x, v.z], arrived);
  setRoute(r, null); updateTraffic(r, 1); assert.notDeepEqual([v.x, v.z], arrived);
  useCar(r, { st: v, stop: true }); useCar(r, { st: v });
  placePin(r, 30, 42); const seat = [v.x, v.z, v.yaw];
  updateTraffic(r, 5); assert.deepEqual([v.x, v.z, v.yaw], seat); assert.equal(r.trafficTrip, null);
  drive(r, .5, { throttle: 1 }); assert.notEqual(v.x, seat[0], 'the driver still controls the car');
});

test('traffic: a taxi rams a walker along its lane and leaves a nearby off-road walker alone', () => {
  const r = trafficBlock(), [v] = r.traffic, z = v.z;
  const e = r.spawnEnemy('walker', 55, z), nearby = r.spawnEnemy('walker', 55, z - 4);
  const hp = e.hp, carHP = v.hp, speed = v.speed;
  for (let i = 0; i < 90 && e.hp === hp; i++) updateTraffic(r, 0.05);
  assert.ok(Math.abs(hp - e.hp - 28 * speed / 17) < 1e-6);
  assert.ok(Math.abs(carHP - v.hp - (hp - e.hp) / 2) < 1e-6);
  assert.ok(e.x > 55 && e.z === z);
  const impact = v.x; updateTraffic(r, 0.1); assert.ok(v.x > impact && v.z === z);
  assert.deepEqual([nearby.x, nearby.hp], [55, nearby.maxHp]);
});

test('traffic: an anchored cyst takes a hit but a stopped taxi cannot repeatedly ram it', () => {
  const r = trafficBlock(), [v] = r.traffic, x = 55, z = v.z;
  const e = r.spawnEnemy('cyst', x, z);
  for (let i = 0; i < 90; i++) updateTraffic(r, 0.05);
  assert.ok(e.hp < e.maxHp && !e.dead && v.hp > 0);
  assert.deepEqual([e.x, e.z], [x, z]);
  const stopped = [v.x, v.hp, e.hp];
  for (let i = 0; i < 30; i++) updateTraffic(r, 0.05);
  assert.deepEqual([v.x, v.hp, e.hp], stopped);
  e.dead = true; updateTraffic(r, 0.5); assert.ok(v.x > stopped[0]);
});

test('traffic: a fatal hostile ram detonates once and never stamps the destroyed taxi back onto the lane', () => {
  const r = trafficBlock(), [v] = r.traffic;
  r.spawnEnemy('cyst', 55, v.z); v.hp = 1;
  const witness = r.spawnEnemy('walker', 53, v.z + 3), hp = witness.hp;
  updateTraffic(r, 3); updateTraffic(r, 1);
  assert.equal(v.hp, 0); assert.deepEqual(v.cells, []);
  assert.ok(![...r.carAt.values()].includes(v) && witness.hp < hp);
  assert.equal(r.events.filter(e => e.t === 'explode').length, 1);
});

test('traffic: yields to the on-foot player before a hostile at the same spot, then resumes after the lane clears', () => {
  const r = trafficBlock(), [v] = r.traffic, p = r.player;
  Object.assign(p, { x: 55, z: v.z });
  const e = r.spawnEnemy('walker', p.x, p.z), hp = p.hp;
  for (let i = 0; i < 60; i++) updateTraffic(r, 0.1);
  assert.ok(v.x > 45 && v.x < p.x - v.L / 2);
  assert.deepEqual([p.hp, p.x, p.z, v.hp, e.hp, e.x], [hp, 55, v.z, 1000, e.maxHp, 55]);
  p.z = 20; updateTraffic(r, 0.3); assert.ok(e.hp < e.maxHp && e.x > 55);
});

test('traffic: yields to a pedestrian, civilian and another car, then crosses small fixtures', () => {
  const r = trafficBlock(), w = r.world, [v] = r.traffic;
  const blocker = { x: 55, z: v.z, r: .5 };
  Object.assign(r.player, blocker);
  const tick = n => { for (let i=0; i<n; i++) updateTraffic(r, .1); };
  tick(50); const stopped = [v.x, v.z, v.yaw];
  assert.ok(v.x > 45 && v.x < 54);
  r.player.z = 20; r.spawnEnemy('walker', blocker.x, blocker.z, { state: 'civ', isMimic: false }); tick(20); assert.deepEqual([v.x, v.z, v.yaw], stopped);
  r.enemies.length = 0;
  const other = { stamp: PARKED }, n = Math.floor(v.z)*w.size + 54;
  w.grid[n] = PARKED; r.carAt.set(n, other); tick(20);
  assert.ok(v.x + v.L/2 <= 54); assert.equal(w.grid[n], PARKED);
  r.carAt.delete(n); w.grid[n] = SMALL_DRESS;
  tagRoadProp(w, [], 59, Math.floor(v.z), 60, Math.floor(v.z)+1, true);
  tick(40); assert.ok(v.x > 62); assert.equal(w.grid[n], SMALL_DRESS); assert.equal(w.grid[n+5], CRUSHABLE);
});

test('driving: small dress and hydrants yield at crawling speed and retain their foot cover after parking', () => {
  const r = junction(), w = r.world, v = r.driving, n = 56*w.size + 50;
  w.grid[n] = SMALL_DRESS; tagRoadProp(w, [], 50, 57, 51, 58, true);
  const hp = v.hp; for (let i = 0; i < 78; i++) drive(r, .1, { throttle: .05 });
  assert.ok(v.z > 56 && v.z < 58); assert.equal(v.hp, hp);
  useCar(r, carInteract(r)); assert.equal(w.grid[n], PARKED);
  useCar(r, { st: v }); for (let i = 0; i < 90; i++) drive(r, .1, { throttle: .05 });
  assert.ok(v.z > 62); assert.equal(w.grid[n], SMALL_DRESS); assert.equal(w.grid[n+w.size], CRUSHABLE);
  assert.equal(w.cell(50, 56), 2); assert.equal(w.cell(50, 57), 2);
});

test('driving: a fast bumper breaks a tiny fixture once without stopping or leaving ghost cover', () => {
  const r = junction(), w = r.world, v = r.driving, parts = [], hp = v.hp;
  tagRoadProp(w, parts, 50, 58, 51, 59, true);
  v.speed = 17; drive(r, 1, { throttle: 1 });
  assert.deepEqual(w.crushedParts, [parts]); assert.equal(w.cell(50, 58), 0);
  assert.ok(v.z > 65 && v.speed === 17); assert.equal(hp - v.hp, 14);
});

test('traffic: simultaneous approaches yield outside the junction and both cars finish their turn', () => {
  const r = trafficBlock(true), [a, b] = r.traffic;
  a.speed = b.speed = 5;
  const first = new Map([[a, a.segment], [b, b.segment]]), crossed = new Set();
  let queued = false;
  for (let i = 0; i < 250; i++) {
    updateTraffic(r, .05);
    assert.ok(!a.cells.some(n => b.cells.includes(n)));
    if (a.wait || b.wait) queued = true;
    for (const c of [a,b]) if (c.segment !== first.get(c)) crossed.add(c);
  }
  assert.ok(queued); assert.equal(crossed.size, 2, 'one waiting bumper cannot trap the car already turning');
});

test('autodrive: follows the selected pin, rams a hostile on the guide and stops at arrival', () => {
  const r = junction(), v = r.driving;
  toggleAutodrive(r); assert.ok(!v.autodrive);
  const pin = placePin(r, 50, 79);
  const e = r.spawnEnemy('walker', v.x, v.z + 12), hp = e.hp;
  const pass = () => { r.updatePlayer(dt, {}); updateRoute(r, dt); };
  toggleAutodrive(r); assert.ok(v.autodrive);
  for (let i = 0; i < 30; i++) pass();
  toggleAutodrive(r); const stop = v.z; pass(); assert.equal(v.z, stop);
  toggleAutodrive(r);
  for (let i = 0; i < 650 && v.autodrive; i++) pass();
  assert.ok(e.hp < hp, 'automatic driving uses the live bumper');
  assert.ok(Math.hypot(v.x-pin.x, v.z-pin.z) <= 2, `stopped at ${v.x},${v.z}`);
  assert.ok(!v.autodrive && !v.speed);
  assert.deepEqual([v.x, v.z], [r.player.x, r.player.z]);
});

test('autodrive: turns with the guide, follows a new pin, stops if cleared or the hull cannot fit', () => {
  const r = junction(), v = r.driving;
  placePin(r, 50, 95); toggleAutodrive(r);
  const tick = n => { for (let i = 0; i < n; i++) { r.updatePlayer(dt, {}); updateRoute(r, dt); } };
  tick(90); const turn = v.x;
  placePin(r, 85, 85); tick(140); assert.ok(v.x > turn + 5 && v.yaw > .5);
  setRoute(r, null); tick(1);
  assert.ok(!v.autodrive && !v.speed); const before = [v.x, v.z]; tick(30); assert.deepEqual([v.x, v.z], before);
  placePin(r, 100, 85); toggleAutodrive(r);
  const wall = Math.ceil(v.x) + 6; r.world.fillRect(wall, 25, wall + 1, 100, 1);
  // Keep this guide to simulate a new obstacle between navigation refreshes.
  for (let i = 0; i < 180 && v.autodrive; i++) r.updatePlayer(dt, {});
  assert.ok(!v.autodrive && !v.speed && v.x < wall && v.cells.every(n => n % r.world.size < wall));
});

test('driving: a started, stationary car hits each touching body once until separation', () => {
  const r = junction(), v = r.driving;
  const e = r.spawnEnemy('cyst', v.x, v.z + 2.7);
  const civ = r.spawnEnemy('walker', v.x + 1.6, v.z, { state: 'civ', isMimic: false });
  const hp = e.hp, civHp = civ.hp;
  for (let i = 0; i < 120; i++) drive(r, dt, {});
  assert.deepEqual([v.speed, v.hp, e.hp, civ.hp], [0, 992, hp-8, civHp-8]);
  e.z += 5; drive(r, dt, {}); e.z -= 5; drive(r, dt, {}); assert.equal(e.hp, hp-16);
  useCar(r, carInteract(r)); const parked = v.hp; r.updatePlayer(dt, {}); assert.equal(v.hp, parked);
});

test('driving: hull absorbs melee, edge blasts, pools and hostile rounds; exits restore operator damage', () => {
  const r = junction(), v = r.driving, p = r.player, hp = p.hp;
  p.shield = 20;
  const e = r.spawnEnemy('walker', v.x, v.z + 3.4);
  r.strikeContact(e, p, 21);
  r.enemyBlast(v.x, v.z + 3, 1, 0, 18);
  const area = r.addArea({ kind: 'pool', x:v.x, z:v.z + 3, r:1, owner:'enemy', life:4, dps:40, venom:true });
  area.tick = 0; r.updateAreas(.01);
  assert.equal(v.hp, 951);
  const shoot = y => {
    r.projectiles.push({ kind:'orb', owner:'enemy', x:v.x-8, z:v.z+1.9, vx:30, vz:0, y, r:.1, life:1, dmg:25 });
    r.updateProjectiles(.5);
  };
  shoot(3); assert.equal(v.hp, 951);
  r.world.fillRect(46, 51, 47, 54, 1); shoot(1); assert.equal(v.hp, 951);
  r.world.fillRect(46, 51, 47, 54, 0); shoot(1); assert.equal(v.hp, 926);
  assert.deepEqual([p.hp, p.shield], [hp, 20]);
  useCar(r, carInteract(r)); r.damagePlayer(50, v.x, v.z); assert.ok(p.hp < hp && !p.shield);
});

test('driving: a nearby vehicle blast hits an occupied hull only once and spares its seated driver', () => {
  const r = junction(0, 50.5, 50.5, true), v = r.driving, other = r.cars[1];
  // Close the gap before detonating the parked target.
  drive(r, .8, { throttle: 1 }); drive(r, .1, { throttle: 1 });
  const hp = r.player.hp, hull = v.hp;
  assert.ok(Math.hypot(v.x-other.x, v.z-other.z) <= 5.5);
  damageCar(r, other, 1000);
  assert.deepEqual([v.hp, r.player.hp], [hull-240, hp]);
});

test('autodrive: takes a bend around a wall that blocks the straight line to the destination', () => {
  const r = junction(), v = r.driving;
  r.world.fillRect(57, 49, 70, 65, 1);
  // A surveyed polyline with room to turn; a follower aiming directly at the pin hits the wall.
  const path = [{ x:v.x, z:v.z }, { x:v.x, z:77 }, { x:82, z:77 }];
  r.route = { target: path.at(-1), result: { ok:true, path } };
  toggleAutodrive(r);
  for (let i = 0; i < 900 && v.autodrive; i++) r.updatePlayer(dt, {});
  assert.ok(Math.hypot(v.x-82, v.z-77) <= 1.1, `stopped at ${v.x},${v.z}`);
  assert.ok(!v.autodrive && v.speed === 0);
});

test('an existing drain hits the occupied hull and a chain explosion cannot hit the ejected driver twice', () => {
  const r = junction(0, 50.5, 50.5, true), v = r.driving, other = r.cars[1];
  const hp = r.player.hp;
  r.envenom(); r.updatePlayer(0.2, {});
  assert.ok(v.hp < 1000); assert.equal(r.player.hp, hp);
  drive(r, .8, { throttle: 1 }); drive(r, .1, { throttle: 1 });
  v.hp = other.hp = 1; damageCar(r, v, 1);
  assert.deepEqual([v.hp, other.hp, r.driving, r.player.hp], [0, 0, null, hp]);
  r.drain(1); assert.equal(r.player.hp, hp - 1, 'later hits reach the operator on foot');
});
