import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, reachNear, requiredPlaces } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { findRoute } from '../src/sim/route.js';
import { HMARK } from '../src/sim/height.js';
import { SCAN_RANGE } from '../src/sim/data.js';
import { Rng } from '../src/core/rng.js';
import { rollGear, gearStats, floorGrade } from '../src/sim/loot.js';
import { t, setLanguage } from '../src/i18n/index.js';

const city = generateWorld(20261125), hotel = city.scenes.find(s => s.kind === 'hotel');
const dt = 1 / 60, idle = { mx: 0, mz: 0, aimX: 0, aimZ: 0 };
const offset = (a, dir, d) => ({ x: a.x + dir.x * d, z: a.z + dir.z * d });
const direction = (a, b) => { const d = Math.hypot(b.x - a.x, b.z - a.z); return { x: (b.x - a.x) / d, z: (b.z - a.z) / d }; };
const cell = (w, p) => w.size * Math.floor(p.z) + Math.floor(p.x);
function sandbox(point) {
  const raid = new Raid({ world: city, seed: 9, mode: 'sandbox' });
  raid.player.x = point.x; raid.player.z = point.z; raid.world.place(raid.player); raid.computeField(); return raid;
}
// Only supply movement input after spawning. A bad riser, gap or invisible obstacle
// fails with the actual cell and elevation where the body got stuck.
function walk(raid, point) {
  const p = raid.player, limit = 60 * (2 + Math.ceil(Math.hypot(point.x - p.x, point.z - p.z) / p.speed));
  for (let n = 0; n < limit; n++) {
    const dx = point.x - p.x, dz = point.z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.10) return;
    stepRaid(raid, dt, { mx: dx / d, mz: dz / d, aimX: point.x, aimZ: point.z });
  }
  assert.fail(`Walking to ${point.x},${point.z} stopped at ${p.x.toFixed(1)},${p.z.toFixed(1)} on floor ${p.fy}`);
}

test('a majority of building footprints have a reachable entry and most of those lead upstairs', () => {
  for (const w of [city, generateWorld(14), generateWorld(20261128)]) {
    const open = w.buildings.filter(b => b.entry && w.reach[cell(w, b.entry)]);
    const upper = open.filter(b => b.upper && w.reach[cell(w, b.upper)] && w.floorAt(b.upper.x, b.upper.z) > 0);
    assert.ok(open.length > w.buildings.length / 2 && upper.length > open.length / 2, `seed ${w.seed}: ${upper.length} climbable, ${open.length} entered, ${w.buildings.length} total`);
    const hotel = w.scenes.find(s => s.kind === 'hotel');
    assert.ok(hotel?.bridges.every(p => w.reach[cell(w, p)]), 'a fitting lot for both spans');
    for (const p of requiredPlaces(w)) assert.ok(reachNear(w, w.reach, p.x, p.z, p.type === 'nest' ? p.r : 2), p.type);
  }
});

test('a street shop and dock workshop can both be entered and climbed by the operator', () => {
  for (const kind of ['shopGallery', 'workshop']) {
    const b = city.buildings.find(b => b.kind === kind), [x0, z0, x1, z1] = b.foot;
    const a = b.entry, inward = { x: +(a.x === x0 + 0.5) - +(a.x === x1 - 0.5), z: +(a.z === z0 + 0.5) - +(a.z === z1 - 0.5) };
    const raid = sandbox(offset(a, inward, -1));
    walk(raid, offset(a, inward, 1.5));
    const p = raid.player, r = findRoute(raid, p.x, p.z, { ...b.upper, reach: 0.9 });
    assert.ok(r.ok); for (const point of r.path) walk(raid, point);
    assert.ok(p.fy >= 2.5 && p.hp === p.maxHp, `${kind}: reached a walkable gallery`);
  }
});

test('both hotel skybridges can be crossed between wings; two committed drops lead back to the street', () => {
  const [a, b] = hotel.towers, inward = direction(a.roof, a.street);
  const raid = sandbox(offset(a.entry, inward, -2)), p = raid.player;
  walk(raid, offset(a.entry, inward, 1.5)); walk(raid, a.stairFoot);
  walk(raid, offset(a.stairFoot, inward, 14));
  walk(raid, hotel.bridges[0]); assert.equal(p.fy, 6);
  walk(raid, offset(b.stairFoot, inward, 14)); walk(raid, offset(b.stairFoot, inward, 31.5));
  walk(raid, hotel.bridges[1]); assert.equal(p.fy, 12);
  walk(raid, a.upper); walk(raid, a.escape); assert.equal(p.hp, p.maxHp);
  walk(raid, a.roof); assert.equal(p.fy, 6);
  const falls = () => raid.events.filter(e => e.t === 'fall');
  assert.equal(falls().length, 1); assert.ok(Math.abs(p.hp / p.maxHp - 0.6) < 0.01);
  walk(raid, a.street); assert.equal(p.fy, 0);
  assert.deepEqual(falls().map(e => [e.m, e.share]), [[6, 0.4], [6, 0.4]]);
  assert.ok(!raid.over && p.hp > 0, 'can walk away from the second landing');
});

test('a press at the hotel lift moves the operator between its own landings, once per press', () => {
  const stop = city.pois.find(p => p.type === 'lift' && p.up && city.floorAt(p.to.x, p.to.z) === 12);
  const raid = sandbox(stop), p = raid.player;
  assert.equal(raid.findInteract().type, 'lift');
  const hold = n => { for (let k = 0; k < n; k++) stepRaid(raid, dt, { ...idle, interact: true }); };
  for (let k = 0; k < 15; k++) stepRaid(raid, dt, idle);
  assert.equal(p.fy, 0, 'passing the doors does not board');
  hold(1); assert.equal(p.fy, 12, 'a single press boards'); assert.equal(p.fc, cell(city, stop.to));
  hold(180); assert.equal(p.fy, 12, 'holding E does not ride back');
  stepRaid(raid, dt, idle); hold(1); assert.equal(p.fy, 0); assert.equal(p.fc, cell(city, stop));
  assert.equal(p.hp, p.maxHp); assert.ok(!raid.events.some(e => e.t === 'fall'));
});

test('subway and sewer: enter from the street, traverse the covered passage and climb out the second mouth', () => {
  for (const kind of ['subway', 'sewer']) {
    const s = city.scenes.find(q => q.kind === kind), [a, b] = s.mouths;
    const raid = sandbox(a), p = raid.player;
    assert.ok(findRoute(raid, a.x, a.z, { ...s.passage, reach: 1 }).ok);
    walk(raid, s.landings[0]); walk(raid, s.passage); assert.equal(p.fy, -s.depth);
    walk(raid, s.landings[1]); walk(raid, b); assert.equal(p.fy, 0); assert.equal(p.hp, p.maxHp);
  }
});

test('a walker hunts up the hotel stairs without climbing a sheer face or using a lift; scanning retains its range', () => {
  const a = hotel.towers[0], raid = sandbox(a.upper), p = raid.player;
  const e = raid.spawnEnemy('walker', a.stairFoot.x, a.stairFoot.z, { state: 'hunt' });
  let steps = 0;
  for (let n = 0; n < 60 * 18 && e.fy < 12; n++) {
    const last = e.fy; stepRaid(raid, dt, idle);
    assert.ok(e.fy - last <= 0.5); if (e.fy > last && city.hmark[e.fc] === HMARK.STAIR) steps++;
  }
  assert.equal(e.fy, 12); assert.ok(steps >= 20, 'took both flights');
  const down = direction(a.roof, a.street), brute = raid.spawnEnemy('brute', a.street.x, a.street.z, { state: 'hunt' });
  for (let k = 0; k < 120; k++) raid.moveEnemy(brute, -down.x, -down.z, 5, dt);
  assert.equal(brute.fy, 0, 'the escape ledge cannot be climbed from below');
  const near = raid.spawnEnemy('walker', p.x, p.z + SCAN_RANGE - 2), far = raid.spawnEnemy('walker', p.x, p.z + SCAN_RANGE + 2);
  raid.doScan(); assert.ok(near.outlineT > 0 && !far.outlineT, 'pulse still uses the district radius');
});

test('the three map labels and both lift prompts have localized display text', () => {
  const keys = ['Tideglass Hotel', 'Siltline Station', 'Overflow Conduit', 'Ride lift to gallery', 'Ride lift to lobby'];
  const labels = city.pois.filter(p => p.type === 'scene').map(p => p.name);
  for (const key of keys.slice(0, 3)) assert.ok(labels.includes(key));
  try { setLanguage('zh-CN'); for (const key of keys) assert.match(t(key), /\p{Script=Han}/u); }
  finally { setLanguage('en'); }
});

const inside = (win, d) => ({ x: win.x - win.nx * d, z: win.z - win.nz * d });
const hold = (raid, seconds, input = {}) => {
  for (let k = 0; k < Math.ceil(seconds / dt); k++) stepRaid(raid, dt, { ...idle, ...input });
};

// Walk all four flights, turning at the two intermediate landings, without
// teleporting between floors. Each integer elevation also has a real lift stop.
test('both hotel wings climb to the linen exchange and rigging room with clear street exits', () => {
  assert.deepEqual([city.size, city.boss.hx * 2, city.boss.hz * 2], [500, 60, 32]);
  for (const b of hotel.towers) {
    const raid = sandbox(b.stairFoot), up = direction(b.roof, b.street), side = { x: b.midWindow.nx, z: b.midWindow.nz };
    const at = (u, v) => offset(offset(b.stairFoot, up, v - 1.5), side, u - 2.5);
    for (const [u, v, y] of [[2.5, 15.5, 6], [2.5, 31.5, 12], [11.5, 31.5, 12], [11.5, 16.5, 18], [14, 16.5, 18], [14, 2.5, 24]]) {
      walk(raid, at(u, v)); assert.equal(raid.player.fy, y);
    }
    for (const win of [b.midWindow, b.highWindow]) {
      const street = inside(win, -1);
      assert.ok(city.circleFree(street.x, street.z, raid.player.r)); assert.equal(city.floorAt(street.x, street.z), 0);
    }
    for (const stop of city.pois.filter(s => s.dest !== undefined && s.x > b.foot[0] && s.x < b.foot[2] && s.z > b.foot[1] && s.z < b.foot[3])) {
      const r = sandbox(stop); assert.equal(r.findInteract()?.poi?.id, stop.id);
      hold(r, 1.1, { interact: true }); assert.equal(r.player.fy, stop.dest);
    }
  }
});

test('the same marked 24 m exit kills bare; taking a reel and deploying it in flight brakes and saves the operator', () => {
  const win = hotel.towers[0].highWindow;
  const testDrop = (useReel) => {
    const c = city.containers.find(c => c.kind === 'reelBox' && city.floorAt(c.x, c.z) === win.y);
    const start = useReel ? { x: c.x + 1, z: c.z } : inside(win, 2.5), r = sandbox(start), p = r.player;
    if (useReel) {
      assert.equal(r.findInteract()?.c?.id, c.id); hold(r, 1, { interact: true });
      assert.equal(p.reels, 1); walk(r, inside(win, 2.5));
    }
    // A shot that goes into the fixed bay beside the marked glass leaves it whole.
    const shoot = (aim, aimed = true) => {
      const dx = aim.x - p.x, dz = aim.z - p.z, d = Math.hypot(dx, dz);
      r.fireBullet(p.x, p.z, dx / d, dz / d, { dmg: 10, range: 30, aimed }); hold(r, 0.15);
    };
    shoot({ x: win.x + 2 * win.nz, z: win.z - 2 * win.nx }); shoot(win, false);
    assert.equal(r.windows[win.id].broken, false);
    if (useReel) { walk(r, inside(win, 1.1)); hold(r, 1.1, { interact: true }); }
    else hold(r, 0.15, { m1: true, aimX: win.x, aimZ: win.z, aimY: win.y + 1.4 });
    assert.ok(r.windows[win.id].broken); assert.ok(r.events.some(e => e.t === 'sfx' && e.name === 'break'));
    for (let k = 0; !p.air && k < 120; k++) stepRaid(r, dt, { ...idle, mx: win.nx, mz: win.nz, interact: useReel });
    assert.equal(p.air?.m, 24); assert.equal(p.hp, p.maxHp);
    const t0 = r.time;
    if (useReel) {
      hold(r, 0.2, { interact: true }); assert.equal(p.reels, 1, 'holding since the window cannot spend it');
      hold(r, dt); assert.equal(r.prompt.type, 'deployReel'); hold(r, dt, { interact: true });
      assert.ok(p.air.reeled); assert.equal(p.reels, 0);
      const y = p.fy; hold(r, 0.5); assert.ok(Math.abs((y - p.fy) - 1.75) < 0.001);
    }
    while (p.air && r.time - t0 < 10) hold(r, dt);
    assert.equal(p.fy, 0); assert.equal(r.over, !useReel);
    const impact = r.events.find(e => e.t === 'fall'); assert.ok(Math.abs(impact.share - (useReel ? 0.15 : 1)) < 1e-9);
    assert.ok(Math.abs(p.hp / p.maxHp - (useReel ? 0.85 : 0)) < 1e-9);
    return r.time - t0;
  };
  assert.ok(testDrop(true) > testDrop(false) * 2);
});


test('identified, worn Sillweave Soles and a live Wickerbrace dose mitigate only their shares of a fall', () => {
  const rng = new Rng(908);
  let shoes;
  do { shoes = rollGear(rng, { slot: 'shoes', rarity: 2 }); } while (shoes.aspect !== 'sillweave');
  assert.ok(!gearStats({ shoes }).aspects.includes('sillweave'), 'sealed gear does not grant its hidden property');
  shoes.unid = false;
  const r = new Raid({ world: city, mode: 'sandbox', gear: gearStats({ shoes }) }), p = r.player;
  const dose = city.containers.find(c => c.kind === 'braceKit');
  const damage = () => { p.hp = p.maxHp; r.fall(6); return r.events.filter(e => e.t === 'fall').at(-1).share; };
  assert.ok(Math.abs(damage() - 0.28) < 1e-9);
  p.x = dose.x; p.z = dose.z; const near = [[1,0],[-1,0],[0,1],[0,-1]].find(([dx,dz]) => city.circleFree(p.x+dx,p.z+dz,p.r,24));
  p.x += near[0]; p.z += near[1]; r.world.place(p);
  assert.equal(r.findInteract().c.id, dose.id); hold(r, 1, { interact: true });
  assert.ok(p.braceUntil > r.time + 29); assert.ok(Math.abs(damage() - 0.182) < 1e-9);
  hold(r, 30); assert.ok(Math.abs(damage() - 0.28) < 1e-9, 'expired ampoule has no benefit');
});

test('matched-seed hotel lockers and loose equipment improve upstairs, with a bounded secure stock premium', () => {
  const b = hotel.towers[0], r = new Raid({ world: city, seed: 80432, mode: 'raid' });
  const lockers = city.containers.filter(c => c.kind === 'locker' && c.x >= b.foot[0] && c.x < b.foot[2] && c.z >= b.foot[1] && c.z < b.foot[3]);
  const locker = y => lockers.find(c => city.floorAt(c.x, c.z) === y);
  const a = locker(0), mid = locker(18), top = locker(24);
  assert.equal(a.zone, top.zone); assert.equal(mid.zone, a.zone); assert.ok(r.cont[top.id].locked);
  const ip0 = 10 + 2 * a.zone;
  function sample(c, locked, ilvl) {
    let rare = 0, pieces = 0;
    for (let seed = 1; seed <= 4096; seed++) {
      r.rLoot = new Rng(seed); const st = { locked, host: false };
      r.openContainer(c, st);
      for (const it of st.items.filter(i => i.kind === 'gear')) {
        assert.equal(it.ilvl, ilvl); assert.equal(it.unid, true); rare += Number(it.rarity >= 2); pieces++;
      }
      r.events.length = 0;
    }
    assert.ok(pieces > 400); return rare / pieces;
  }
  assert.ok(sample(mid, false, ip0 + 6) > sample(a, false, ip0) + 0.025);
  assert.ok(sample(top, true, ip0 + 10) > sample(a, true, ip0) + 0.035);
  const loose = b.loose.map(p => r.pickups.find(k => k.kind === 'gear' && p.x === k.x && p.z === k.z));
  assert.deepEqual(loose.map(k => k.item.ilvl), [ip0, ip0 + 6, ip0 + 8]);
  assert.match(t(r.takeOffer('loose', loose[2], [loose[2].item]).label), /Item Power/);
  assert.equal(floorGrade(120, { secure: true }), 5); assert.equal(floorGrade(24, { office: true, secure: true }), 0);
  assert.equal(floorGrade(-4, { secure: true }), 0);
});


test('quayside hotel interiors retain clear thresholds when the outdoor railings are laid', () => {
  const w = generateWorld(13), h = w.scenes.find(s => s.kind === 'hotel');
  for (const b of h.towers) for (const window of [b.midWindow, b.highWindow]) {
    const p = inside(window, 1); assert.ok(w.circleFree(p.x, p.z, 0.45) && w.reach[cell(w, p)]);
  }
  for (const stop of w.pois.filter(p => p.dest !== undefined)) assert.ok(w.circleFree(stop.x, stop.z, 0.45) && w.reach[cell(w, stop)]);
});
