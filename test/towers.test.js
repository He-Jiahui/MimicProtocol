import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDistrict, FLOOR_UNIT, STEP, HMARK, SURF } from '../src/sim/world.js';
import { districtPlan } from '../src/sim/districts.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { TOWER, MALL, storeyGeometry, inFoot, onFlight } from '../src/sim/towers.js';
import { dormantCount, ROOM_WAVE } from '../src/sim/stacks.js';
import { findRoute } from '../src/sim/route.js';

const dt = 1 / 60, idle = { mx: 0, mz: 0, aimX: 0, aimZ: 0 };
// The first Spindle Ward leg of a raid seed.
export function coreOf(raidSeed) { const step = districtPlan(raidSeed).findIndex((l) => l.preset === 'city'); return step < 0 ? null : generateDistrict(raidSeed, step); }
export const core = coreOf(3), twins = core.towers.filter((t) => t.twin !== null), [A, B] = twins;
export const at = (t, u, v) => { const [x, z] = t.F.pt(u, v); return { x, z }; };
export function sandbox(world, point, o = {}) {
  const raid = new Raid({ world, seed: 9, mode: 'sandbox', ...o });
  raid.player.x = point.x; raid.player.z = point.z; raid.world.place(raid.player); raid.computeField(); return raid;
}
// Only movement input: a bad riser, gap or invisible obstacle fails with the cell it stuck on.
export function walk(raid, point, afterStep) {
  const p = raid.player, limit = 60 * (3 + Math.ceil(Math.hypot(point.x - p.x, point.z - p.z) / p.speed));
  for (let n = 0; n < limit; n++) {
    const dx = point.x - p.x, dz = point.z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.12) return;
    stepRaid(raid, dt, { mx: dx / d, mz: dz / d, aimX: point.x, aimZ: point.z });
    afterStep?.();
  }
  assert.fail(`Walking to ${point.x},${point.z} stopped at ${p.x.toFixed(1)},${p.z.toFixed(1)} on floor ${p.fy}`);
}
// Across a floor by the route planner, which is drawn for the storey now loaded.
export function go(raid, point, reach = 0.6) {
  const p = raid.player, r = findRoute(raid, p.x, p.z, { x: point.x, z: point.z, reach });
  assert.ok(r.ok, `no route to ${point.x},${point.z} from ${p.x.toFixed(1)},${p.z.toFixed(1)} at +${p.fy} m: ${r.reason}`);
  for (const q of r.path) walk(raid, q);
}
const layerOf = (raid, t) => raid.world.stacks[t.id].layer;
// Landings of a single flight, expressed independently in the tower's local frame.
const stairHead = (t, m, upper = false) => {
  const c = t.cores[m % 2];
  return at(t, c.u + 1, c.v + (upper === Boolean(m % 2) ? 13 : 1));
};
export function flight(raid, t, k, up = true, afterStep) {
  const m = up ? k : k - 1;
  go(raid, stairHead(t, m, !up)); // cross this floor to the departure landing
  assert.equal(layerOf(raid, t), k);
  let switched = false;
  walk(raid, stairHead(t, m, up), () => {
    if (!switched && layerOf(raid, t) !== k) {
      const p = raid.player;
      assert.ok(onFlight(t, m, p.x, p.z));
      assert.equal(p.fy, k * TOWER.STOREY + (up ? 3 : -3), 'layer changes on the latch tread');
      switched = true;
    }
    afterStep?.();
  });
  assert.equal(layerOf(raid, t), up ? k + 1 : k - 1);
}
export function climb(raid, t, from, to) {
  for (let k = from; k !== to; k += to > from ? 1 : -1) flight(raid, t, k, to > from);
  assert.equal(raid.player.fy, to * TOWER.STOREY);
}
// Enter through the actual street portal and walk to the front-inner stair.
export function enter(raid, t) { walk(raid, at(t, t.e0 + 2, 2.5)); go(raid, stairHead(t, 0)); }
export const hold = (raid, n, input = idle) => { for (let k = 0; k < n; k++) stepRaid(raid, dt, { ...input, interact: true }); };
// Two presses of E, released between: what a confirmation takes (interact.js).
export const confirm = (raid) => { for (const interact of [false, true, false, true, false]) stepRaid(raid, dt, { ...idle, interact }); };

test('Spindle Ward has several large buildings: twin 100 m towers and more at 50 m or over, each many storeys of 5 m', () => {
  // On 68 the first street plan fits the exchange but lacks a lot for Gimbal House.
  for (const seed of [3, 4, 22, 35, 68]) {
    const w = coreOf(seed);
    assert.deepEqual(w.towers.filter(t => t.twin === null).map(t => [t.name, t.h]), [[MALL.singles[0], 75], [MALL.singles[1], 60]]);
    for (const lot of w.scenes.filter(s => s.kind === 'mall' || s.kind === 'stack')) {
      const [x0, z0, x1, z1] = lot.foot;
      for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) assert.ok(w.zoneAt(x, z) > 0, `${lot.name}: lot crosses the Shelter`);
      for (const { foot: [a, b, c, d] } of lot.towers) assert.ok(a >= x0 && b >= z0 && c <= x1 && d <= z1);
    }
    const pair = w.towers.filter((t) => t.twin !== null);
    assert.deepEqual(pair.map((t) => t.h), [TOWER.CORE, TOWER.CORE]);
    assert.deepEqual(pair.map((t) => t.name), [MALL.a, MALL.b]);
    for (const t of w.towers) {
      assert.ok(t.W >= 36 && t.D >= 40, `${t.name}: ${t.W} by ${t.D} m`);
      assert.ok(t.void[2] - t.void[0] > 9, 'the court grew with the plate');
      // Look straight out of the portal, past the forecourt and pavement to the carriageway.
      let v = -0.5, surface = w.surf(...t.F.pt(t.e0 + 2, v));
      while (v > -20 && [SURF.PLAZA, SURF.WALK].includes(surface)) surface = w.surf(...t.F.pt(t.e0 + 2, --v));
      assert.ok([SURF.ROAD, SURF.LANE_X, SURF.LANE_Z, SURF.XWALK_X, SURF.XWALK_Z].includes(surface), `${t.name}: no street out front`);
      assert.deepEqual(t.entry, at(t, t.e0 + 2, -1.5));
      assert.ok(t.h >= TOWER.LARGE, `${t.name} is ${t.h} m`);
      assert.equal(t.h / t.storeys, TOWER.STOREY);
      assert.ok(t.storeys >= 10 && t.layers.length === t.storeys + 1, `${t.name}: ${t.storeys} storeys and a roof`);
      t.layers.forEach((L, k) => assert.equal(L.y, k * TOWER.STOREY));
      assert.ok(w.reach[Math.floor(t.entry.z) * w.size + Math.floor(t.entry.x)], `${t.name}: the street door is on reachable ground`);
    }
    assert.equal(pair[0].storeys, 20);
  }
});

test('each flight is open on both layers and all uphill cells stay in its corner, including on mirrored twins', () => {
  for (const t of core.towers) {
    const [x0, z0, x1, z1] = t.foot;
    for (let k = 0; k <= t.storeys; k++) {
      const here = t.layers[k], above = t.layers[k + 1];
      let shared = 0;
      for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
        const i = (z - z0) * (x1 - x0) + x - x0, y = here.floor[i] * FLOOR_UNIT;
        if (onFlight(t, k, x + 0.5, z + 0.5)) {
          assert.equal(here.grid[i], 0); assert.equal(above.grid[i], 0);
          assert.equal(here.floor[i], above.floor[i]);
          shared++;
        }
        if (here.grid[i] || y <= here.y) continue;
        const [u, v] = t.local(x + 0.5, z + 0.5);
        assert.ok(k % 2 ? u > t.W / 2 && v > t.D / 2 : u < t.W / 2 && v < t.D / 2, `${t.name} storey ${k}: shortcut at ${u},${v}`);
        assert.ok(onFlight(t, k, x + 0.5, z + 0.5));
        if (k === 0 && y < TOWER.STOREY) assert.equal(core.hmark[z * core.size + x], HMARK.STAIR);
      }
      assert.equal(shared, above ? 28 : 0, 'two cells wide, ten treads and two landings; no upward flight on the roof');
    }
  }
});

test('ordinary movement enters the exchange and climbs the stair to the roof; every storey is its own floor', () => {
  const raid = sandbox(core, A.entry), p = raid.player, seen = new Set();
  enter(raid, A);
  assert.equal(p.fy, 0); assert.ok(inFoot(A, p.x, p.z));
  // Walk the former scissor's first column, turn, and walk its return column. Both stay at street level.
  const oldV = Math.floor((A.D - 14) / 2);
  go(raid, at(A, A.W - 5, oldV + 1)); walk(raid, at(A, A.W - 5, oldV + 13));
  walk(raid, at(A, A.W - 2, oldV + 13)); walk(raid, at(A, A.W - 2, oldV + 1));
  assert.equal(layerOf(raid, A), 0); assert.equal(p.fy, 0);
  for (let k = 0; k < A.storeys; k++) {
    if (k) {
      const [u, v] = A.local(p.x, p.z), next = stairHead(A, k), [nu, nv] = A.local(next.x, next.z);
      assert.ok(Math.abs(nu - u) > A.W / 2 && Math.abs(nv - v) >= A.D / 2 - 2, `flight ${k} requires a diagonal crossing`);
    }
    flight(raid, A, k); assert.equal(p.fy, (k + 1) * TOWER.STOREY, `flight ${k}`); seen.add(p.fy);
  }
  assert.equal(p.fy, TOWER.CORE); assert.equal(seen.size, 20);
  // Out onto the open deck, then all the way down again.
  go(raid, A.layers[A.storeys].anchor); assert.equal(p.fy, TOWER.CORE);
  climb(raid, A, A.storeys, 0);
  assert.equal(p.hp, p.maxHp, 'no fall on the way');
});

test('all four suites can be searched from the same stair landing', () => {
  const L = A.layers.find(l => l.kind === 'suite' && !l.rooms.length);
  const [a0, b0, a1, b1] = A.void;
  const stock = L.containers.filter(c => {
    const [u, v] = A.local(c.x, c.z);
    return u > a0 && u < a1 && v > b0 && v < b1;
  });
  const raid = sandbox(core, A.layers[0].anchor);
  assert.ok(jumpStorey(raid, L.k));
  go(raid, stairHead(A, L.k));
  const rooms = new Set();
  for (const c of stock) {
    assert.ok(['records', 'locker'].includes(c.kind));
    const [u, v] = A.local(c.x, c.z);
    rooms.add(`${u < (a0 + a1) / 2}:${v < (b0 + b1) / 2}`);
    go(raid, c, 1.5);
    assert.ok(Math.hypot(raid.player.x - c.x, raid.player.z - c.z) < 1.6);
    assert.equal(raid.player.fy, L.y);
  }
  assert.equal(rooms.size, 4);
  go(raid, stairHead(A, L.k));
});

test('the express lift serves the street, a low stop and the sky lobby half way up, and nothing above it', () => {
  for (const t of core.towers) {
    const plates = core.pois.filter((q) => q.express && q.tower === t.id);
    assert.deepEqual([...new Set(plates.map(q => q.storey))].sort((a, b) => a - b), [0, Math.floor(t.mid / 2), t.mid]);
    assert.equal(Math.max(...t.express), t.mid); assert.equal(t.mid, Math.floor(t.storeys / 2));
    for (const q of plates) { assert.ok(q.toStorey <= t.mid && q.storey <= t.mid, `${t.name}: plate ${q.storey} -> ${q.toStorey}`); assert.ok(q.dest < t.h - TOWER.STOREY); }
    for (let k = t.mid + 1; k <= t.storeys; k++) assert.ok(!t.layers[k].pois.some((q) => q.express), `no express car at storey ${k}`);
  }
  const raid = sandbox(core, A.entry), p = raid.player, up = A.layers[0].pois.find((q) => q.express);
  walk(raid, at(A, A.e0 + 2, 2.5)); go(raid, { x: up.x, z: up.z });
  assert.equal(raid.findInteract().type, 'lift');
  for (let k = 0; k < 15; k++) stepRaid(raid, dt, idle);
  assert.equal(p.fy, 0, 'standing on the plate does not board');
  hold(raid, 60); assert.equal(p.fy, A.express[1] * TOWER.STOREY, 'one press boards, and holding E does not ride on'); assert.equal(layerOf(raid, A), A.express[1]);
  stepRaid(raid, dt, idle);
  // The same plate position now offers the next stop; ride on to the sky lobby.
  const next = A.layers[A.express[1]].pois.find((q) => q.express && q.up);
  go(raid, { x: next.x, z: next.z }); hold(raid, 70);
  assert.equal(p.fy, A.mid * TOWER.STOREY); assert.equal(layerOf(raid, A), A.mid);
  stepRaid(raid, dt, idle);
  assert.ok(!A.layers[A.mid].pois.some((q) => q.express && q.up), 'the sky lobby has no plate going up');
  // The stair still goes on from here to the top floor and the roof.
  go(raid, stairHead(A, A.mid));
  climb(raid, A, A.mid, A.storeys);
  // And the car takes the operator back down to the street.
  climb(raid, A, A.storeys, A.mid);
  const down = A.layers[A.mid].pois.find((q) => q.express && !q.up);
  go(raid, { x: down.x, z: down.z }); hold(raid, 70); stepRaid(raid, dt, idle);
  assert.equal(p.fy, A.express[1] * TOWER.STOREY);
});

test('the twins share two seeded spans on higher floors, walkable both ways', () => {
  assert.equal(A.bridges.length, 2); assert.equal(A.bridges, B.bridges);
  for (const b of A.bridges) assert.ok(b.storey > A.mid && b.storey < A.storeys, `span at storey ${b.storey}`);
  // Seeded from the district: the same raid seed gives the same floors, another gives others.
  assert.deepEqual(coreOf(3).towers.find((t) => t.twin !== null).bridges.map((b) => b.storey), A.bridges.map((b) => b.storey));
  const picks = new Set([3, 4, 22, 23, 29, 33, 34, 35].map((s) => coreOf(s).towers.find((t) => t.twin !== null).bridges.map((b) => b.storey).join(',')));
  assert.ok(picks.size >= 4, `spans vary by seed: ${[...picks].join(' | ')}`);
  const b = A.bridges[0], y = b.storey * TOWER.STOREY;
  const raid = sandbox(core, A.entry), p = raid.player;
  // Up by the stairs, across the first span, into the other tower.
  enter(raid, A);
  climb(raid, A, 0, b.storey);
  go(raid, at(A, 2.5, b.v + 1.5)); walk(raid, { x: b.x, z: b.z });
  assert.equal(p.fy, y); assert.equal(layerOf(raid, A), b.storey); assert.equal(layerOf(raid, B), b.storey, 'the far tower loads the span\'s storey');
  walk(raid, at(B, 2.5, b.v + 1.5)); go(raid, stairHead(B, b.storey));
  assert.ok(inFoot(B, p.x, p.z)); assert.equal(p.fy, y);
  assert.equal(layerOf(raid, A), 0, 'the tower left behind returns to its street floor');
  // And back the same way.
  go(raid, at(B, 2.5, b.v + 1.5)); walk(raid, { x: b.x, z: b.z }); walk(raid, at(A, 2.5, b.v + 1.5)); go(raid, stairHead(A, b.storey));
  assert.ok(inFoot(A, p.x, p.z)); assert.equal(p.fy, y); assert.equal(p.hp, p.maxHp);
});

test('floors stream with the climb: the loaded storey and its neighbours, never the whole stack', () => {
  const raid = sandbox(core, { x: A.entry.x, z: A.entry.z }), S = raid.world.stacks[A.id], p = raid.player;
  stepRaid(raid, dt, idle);
  assert.deepEqual([...S.geo.keys()].sort((a, b) => a - b), [0, 1], 'from the street door: the street floor and the one above');
  enter(raid, A);
  let most = 0;
  for (let k = 0; k < 12; k++) {
    flight(raid, A, k);
    const keys = [...S.geo.keys()].sort((a, b) => a - b);
    assert.deepEqual(keys, [k, k + 1, k + 2].filter((q) => q <= A.storeys), `at storey ${k + 1}`);
    most = Math.max(most, keys.length);
  }
  assert.ok(most <= 3 && A.layers.length === 21);
  // What is resident is real geometry; a storey that is not holds none.
  for (const g of S.geo.values()) assert.ok(g.floats > 2000);
  const all = A.layers.reduce((a, L) => a + storeyGeometry(core, A, L.k).floats, 0), held = [...S.geo.values()].reduce((a, g) => a + g.floats, 0);
  assert.ok(held < all * 0.25, `${held} of ${all} instance floats resident`);
  // Far from every tower nothing is resident at all.
  p.x = core.insertion.x; p.z = core.insertion.z; raid.world.place(p); stepRaid(raid, dt, idle);
  for (const t of core.towers) if (Math.hypot(t.entry.x - p.x, t.entry.z - p.z) > 140) assert.equal(raid.world.stacks[t.id].geo.size, 0);
  // The base district is untouched by a raid's climb.
  assert.ok(core.stacks.every((s) => s.layer === 0 && s.geo.size === 0));
});

// ---------------------------------------------------------------- what the towers hold
import { floorGrade, rollGear } from '../src/sim/loot.js';
import { Rng } from '../src/core/rng.js';
import { ELITE_CLIMB } from '../src/sim/raid.js';
import { jumpStorey, stackSpot, stackCell, rideLift, updateStacks } from '../src/sim/stacks.js';
import { scanMarkHint, OPS, CONTRACTS, STACK_SECTOR, ensureOps, acceptContract, opsForRaid, commitOrders, eligible, SECTORS } from '../src/sim/contracts.js';
import { ENEMIES, ELITE_KINDS } from '../src/sim/data.js';
import { INDOOR_KINDS } from '../src/sim/events.js';
import { JOB, JOB_NAMES, jobOf } from '../src/sim/jobs.js';
import { ROOF_DROP } from '../src/sim/boss.js';
import { ENCOUNTERS } from '../src/sim/encounters.js';
import { newProfile } from '../src/sim/profile.js';
import { t as say } from '../src/i18n/index.js';

const live = (o = {}) => new Raid({ world: core, seed: 77, mode: 'raid', ...o });
// Stand a raid's operator in a tower on a given storey (as ?storey= does).
function onStorey(t, k, o = {}) {
  const raid = live(o), p = raid.player;
  p.x = t.layers[0].anchor.x; p.z = t.layers[0].anchor.z; raid.world.place(p);
  assert.ok(jumpStorey(raid, k)); assert.equal(p.fy, k * TOWER.STOREY);
  raid.noLethal = true;
  return raid;
}

test('Seamwright double follows a storey change; dormant traps still count toward twelve', () => {
  const r = onStorey(A, 2, { classId: 'seamwright', mode: 'sandbox' }), p = r.player;
  const aim = () => ({ aimX: p.x, aimZ: p.z, mx: 0, mz: 0 });
  r.useSkills(dt, { ...aim(), ult: true });
  const [clone] = r.summons;
  r.fillResource();
  for (let i = 0; i < 6; i++) assert.ok(r.castM2(aim()));
  assert.ok(jumpStorey(r, 4)); r.updateSummons(dt);
  assert.deepEqual([clone.x, clone.z, clone.fy], [p.x, p.z, p.fy]);
  assert.ok(r.summons.includes(clone)); assert.ok(!r.areas.some(a => a.kind === 'trap'));
  r.fillResource(); assert.ok(r.castM2(aim()));
  assert.equal(r.areas.filter(a => a.kind === 'trap').length, 2);
  assert.ok(jumpStorey(r, 2)); r.updateAreas(dt);
  assert.equal(r.areas.filter(a => a.kind === 'trap').length, 10, 'two downstairs traps retired to make room upstairs');
  assert.equal(r.areas.filter(a => a.kind === 'wreck').length, 1, 'only the retired operator trap left wreckage');
});

const returnPlate = (t, k, dest) => t.layers[k].pois.find(q => q.returnLift && q.toStorey === dest);
const returnMark = (raid, t) => landmarkTargets(raid).find(m => m.kind === 'lift' && core.pois[m.id].returnLift && core.pois[m.id].tower === t.id);

function board(raid, plate) {
  go(raid, plate, 0.2);
  walk(raid, plate);
  stepRaid(raid, dt, idle);
  const it = raid.findInteract();
  assert.equal(it.poi, plate);
  assert.equal(say(it.label), plate.up ? `Ride lift to +${plate.dest} m` : 'Ride lift to the street');
  assert.equal(it.need, 0.9);
  hold(raid, 56);
  assert.equal(layerOf(raid, core.towers[plate.tower]), plate.toStorey);
  assert.equal(raid.player.fy, plate.dest);
}

test('the return shaft answers a press and offers only floors visited in this tower and raid', () => {
  const raid = sandbox(core, A.entry), p = raid.player, up = returnPlate(A, 0, 12), down = returnPlate(A, 12, 0);
  assert.ok(up && down && !up.express && !down.express);
  assert.ok(Math.hypot(up.x - A.layers[0].pois.find(q => q.express).x, up.z - A.layers[0].pois.find(q => q.express).z) > 2.3);
  assert.equal(returnMark(raid, A), undefined);
  go(raid, up); assert.ok(!raid.findInteract()?.poi?.returnLift);
  assert.equal(rideLift(raid, up), false);
  jumpStorey(raid, 12); stepRaid(raid, dt, idle);
  assert.equal(say(returnMark(raid, A).label), `${A.name}: return lift to the street`);
  go(raid, down); for (let k = 0; k < 20; k++) stepRaid(raid, dt, idle); assert.equal(p.fy, 60, 'standing on the plate does not ride');
  const cell = { x: Math.floor(down.to.x) + 0.5, z: Math.floor(down.to.z) + 0.5 };
  stackCell(raid, A, 0, cell.x, cell.z, 1);
  const origin = [p.x, p.z, p.fy];
  assert.equal(rideLift(raid, down), false);
  assert.equal(layerOf(raid, A), 12); assert.deepEqual([p.x, p.z, p.fy], origin);
  stackCell(raid, A, 0, cell.x, cell.z, 0);
  board(raid, down);
  assert.equal(say(returnMark(raid, A).label), `${A.name}: return lift to visited floors`);
  assert.equal(returnMark(raid, B), undefined);
  assert.equal(rideLift(raid, returnPlate(A, 0, A.storeys)), false);
  assert.deepEqual([...raid.stacks[A.id].climbed], [0, 12]);
  board(raid, up);
  const fresh = sandbox(core, A.entry);
  assert.equal(returnMark(fresh, A), undefined); assert.equal(rideLift(fresh, up), false);
  for (const t of core.towers) for (let k = 1; k <= t.storeys; k++) {
    assert.ok(returnPlate(t, k, 0) && returnPlate(t, 0, k), `${t.name} storey ${k} has both ends`);
  }
});

test('seeded stair gates leave the street, sky lobby, roof and intervening flights open', () => {
  const repeat = coreOf(3);
  for (const t of core.towers) {
    assert.deepEqual(t.gates, repeat.towers[t.id].gates);
    assert.ok(t.gates.length >= 2 && t.gates.every(k => k > 0 && k < t.storeys && k !== t.mid && !t.gates.includes(k + 1)));
  }
  const raid = onStorey(A, A.mid); stepRaid(raid, dt, idle);
  assert.ok(!raid.enemies.some(e => e.stairGuard));
  assert.equal(raid.stacks[A.id].closedGate, null);
});

test('only the guard opens its stair, and the street lift works while the stair is locked', () => {
  const k = A.gates[0], raid = onStorey(A, k), p = raid.player, R = raid.stacks[A.id];
  raid.autoPick = true;
  stepRaid(raid, dt, idle);
  const guards = () => raid.enemies.filter(e => !e.dead && e.stairGuard), [guard] = guards();
  assert.equal(guards().length, 1);
  assert.ok(ELITE_KINDS.has(guard.kind) && !guard.flier && !ENEMIES[guard.kind].boss && guard.elite.length);
  assert.ok(raid.events.some(e => e.t === 'toast' && /eliminate the guard/.test(say(e.text))));
  const mouth = A.layers[k].pois.find(q => q.type === 'stairGate'), [x0, z0, x1, z1] = A.layers[k].gateRect;
  const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
  assert.ok(raid.world.cell(x, z));
  go(raid, mouth); walk(raid, mouth);
  const prompt = raid.findInteract(); assert.equal(prompt.ok, false); assert.equal(say(prompt.label), 'Locked: eliminate the guard.');
  const d = Math.hypot(x - mouth.x, z - mouth.z);
  hold(raid, 100, { ...idle, mx: (x - mouth.x) / d, mz: (z - mouth.z) / d });
  assert.ok(raid.world.cell(x, z)); assert.equal(p.fy, k * TOWER.STOREY);
  assert.equal(layerOf(raid, A), k); assert.deepEqual(guards(), [guard]);
  // Even a body past the shutter cannot trigger the next layer by this flight.
  const savedY = p.fy; p.fy += TOWER.STOREY; updateStacks(raid); p.fy = savedY;
  assert.equal(layerOf(raid, A), k);
  board(raid, returnPlate(A, k, 0));
  assert.ok(R.dormant.get(k).enemies.includes(guard)); assert.equal(guards().length, 0);
  board(raid, returnPlate(A, 0, k));
  assert.deepEqual(guards(), [guard]); assert.ok(raid.world.cell(x, z));
  raid.killEnemy(guard);
  assert.ok(R.clearedGates.has(k)); assert.equal(raid.world.cell(x, z), 0); assert.ok(!raid.gateCleared);
  assert.ok(raid.events.some(e => e.t === 'toast' && say(e.text) === 'The stair is clear.'));
  go(raid, mouth); flight(raid, A, k); assert.equal(layerOf(raid, A), k + 1);
  flight(raid, A, k + 1, false); assert.equal(raid.world.cell(x, z), 0); assert.equal(guards().length, 0);
  const fresh = onStorey(A, k); stepRaid(fresh, dt, idle); assert.ok(fresh.world.cell(x, z));
  fresh.gateGuard = fresh.spawnEnemy('walker', p.x, p.z, { elite: ['armored'] });
  fresh.killEnemy(fresh.gateGuard); assert.ok(fresh.gateCleared); assert.ok(fresh.world.cell(x, z));
});

test('descending into an occupied storey leaves the downward flight usable', () => {
  const k = A.gates[0], raid = onStorey(A, k + 1);
  go(raid, stairHead(A, k + 1)); flight(raid, A, k + 1, false);
  assert.equal(raid.stacks[A.id].closedGate, k);
  assert.ok(raid.enemies.some(e => e.stairGuard && !e.dead));
  flight(raid, A, k, false); assert.equal(layerOf(raid, A), k - 1);
});

test('loot grade rises with the storey through the existing four bands, within every tower', () => {
  // The public cap of four grades holds; a 100 m stack spreads them over its height.
  assert.equal(floorGrade(100, { span: 100 }), 4); assert.equal(floorGrade(1000, { span: 100 }), 4); assert.equal(floorGrade(0, { span: 100 }), 0);
  assert.deepEqual([6, 12, 18, 24, 30].map((h) => floorGrade(h)), [1, 2, 3, 4, 4], 'street buildings keep their six-metre bands');
  for (const t of core.towers) {
    const grades = t.layers.slice(0, t.storeys).map((L) => floorGrade(L.y, { span: t.h }));
    for (let k = 1; k < grades.length; k++) assert.ok(grades[k] >= grades[k - 1]);
    assert.deepEqual([...new Set(grades)], [0, 1, 2, 3, 4], `${t.name}: every band on the way up`);
  }
  // The same kind of container, low and high in the exchange, through the raid's own grade.
  const raid = live(), kinds = ['locker', 'crate', 'till'];
  for (const kind of kinds) {
    const all = core.containers.filter((c) => c.tower === A.id && c.kind === kind && !c.staffLock).sort((a, b) => a.storey - b.storey);
    const low = all[0], high = all[all.length - 1];
    assert.ok(high.storey - low.storey >= 8, `${kind}: found at storeys ${low.storey} and ${high.storey}`);
    assert.ok(raid.stockGrade(high) > raid.stockGrade(low), `${kind}: grade ${raid.stockGrade(high)} at +${high.level} m over ${raid.stockGrade(low)} at +${low.level} m`);
    // Matched seeds: the higher find rolls a higher Item Power and richer quality.
    let lo = 0, hi = 0, loR = 0, hiR = 0;
    for (let s = 1; s <= 300; s++) {
      const a = rollGear(new Rng(s), { tier: 1, zone: 2, grade: raid.stockGrade(low) }), b = rollGear(new Rng(s), { tier: 1, zone: 2, grade: raid.stockGrade(high) });
      lo += a.ilvl; hi += b.ilvl; loR += a.rarity; hiR += b.rarity;
    }
    assert.ok(hi > lo && hiR > loR, `${kind}: ${hi}/${hiR} over ${lo}/${loR}`);
  }
  // A storey that is not loaded is still graded by its own height.
  const top = core.containers.filter((c) => c.tower === A.id).reduce((a, c) => (c.storey > a.storey ? c : a));
  assert.equal(raid.world.stacks[A.id].layer, 0); assert.equal(raid.stockGrade(top), floorGrade(top.level, { span: A.h }));
});

test('the elite share is higher the higher the floor, on the same roll', () => {
  const raid = onStorey(A, A.storeys - 1), at = A.layers[A.storeys - 1].anchor, zone = core.zoneAt(at.x, at.z);
  const street = raid.eliteShare(zone), up = raid.eliteShare(zone, at);
  assert.ok(up > street, `${up} at +95 m over ${street} at the street`);
  assert.ok(Math.abs(up - street - ELITE_CLIMB * 0.95) < 1e-9);
  // Monotone up the stack, and no more at the roof than a full night adds.
  let last = -1;
  for (let k = 0; k <= A.storeys; k += 4) { const r = onStorey(A, k), s = r.eliteShare(zone, A.layers[k].anchor); assert.ok(s > last, `storey ${k}`); last = s; }
  assert.ok(last - street <= 0.12 + 1e-9);
  // Seeded packs at the top floor and at the street door, same stream: more elites above.
  const count = (k) => { let n = 0; for (let seed = 1; seed <= 40; seed++) { const r = onStorey(A, k, { seed }), q = A.layers[k].anchor; n += r.spawnPack(q.x, q.z, Array(8).fill('walker'), { spread: 6 }).filter((e) => e.elite).length; } return n; };
  const low = count(0), high = count(A.storeys - 1);
  assert.ok(high > low, `${high} elites of 320 at +95 m, ${low} at the street floor`);
});

test('stock rooms answer the first step inside with a wave, once; the horde still comes up a tower', () => {
  assert.equal(ROOM_WAVE, OPS.SENSOR_WAVE, 'the wave a sensor node answers with');
  for (const t of core.towers) assert.ok(t.rooms.length >= 2 && t.rooms.every((k) => t.layers[k].rooms.length === 1), `${t.name}: stock rooms at ${t.rooms}`);
  const k = A.rooms[0], room = A.layers[k].rooms[0], raid = onStorey(A, k), p = raid.player;
  for (let n = 0; n < 30; n++) stepRaid(raid, dt, idle);
  const before = raid.enemies.filter((e) => raid.isHostile(e)).length;
  go(raid, room.door);
  assert.equal(raid.enemies.filter((e) => raid.isHostile(e)).length, before, 'nothing wakes at the door');
  walk(raid, { x: room.x, z: room.z });
  const woke = raid.enemies.filter((e) => !e.dead && (e.state === 'revealing' || e.state === 'hunt') && inFoot(A, e.x, e.z));
  const size = raid.events.find((e) => e.t === 'ambush').size;
  assert.ok(size >= 3 && size <= ROOM_WAVE && woke.length >= size, `${size} came out of the racking`);
  assert.ok(woke.every((e) => e.fy === k * TOWER.STOREY || Math.abs(e.fy - k * TOWER.STOREY) <= TOWER.STOREY), 'they stand on this storey or its stair');
  assert.ok(raid.events.some((e) => e.t === 'ambush'));
  // Leaving and coming back does not wake it twice.
  const made = raid.events.filter((e) => e.t === 'ambush').length;
  go(raid, room.door); walk(raid, { x: room.x, z: room.z });
  assert.equal(raid.events.filter((e) => e.t === 'ambush').length, made);
  // The director's own waves reach an upper floor: from the stair lobby or the far end.
  const up = onStorey(A, 7), spot = stackSpot(up);
  assert.ok(spot && inFoot(A, spot.x, spot.z) && up.reachesPlayer(spot.x, spot.z));
  for (let n = 0; n < 60 * 40 && up.waveN < 2; n++) stepRaid(up, dt, idle);
  assert.ok(up.waveN >= 1, 'a wave was sent');
  const hunters = up.enemies.filter((e) => !e.dead && e.fromWave);
  assert.ok(hunters.length > 0 && hunters.every((e) => inFoot(A, e.x, e.z)), `${hunters.length} came up inside the tower`);
});

test('hunters keep to the step rule in a tower: they take the stair, and a storey left behind is set aside', () => {
  const raid = onStorey(A, 4), p = raid.player;
  go(raid, stairHead(A, 4));
  // A walker at the far end of this storey, the operator at the stair head: it comes by the floor.
  const far = stairHead(A, 3, true), e = raid.spawnEnemy('walker', far.x, far.z, { state: 'hunt' });
  assert.equal(e.fy, 20);
  // Up one flight: the walker left on storey 4 is set aside with it, not dropped through the floor.
  flight(raid, A, 4);
  assert.equal(p.fy, 25);
  assert.ok(!raid.enemies.includes(e)); assert.ok(dormantCount(raid, A) >= 1); assert.equal(e.fy, 20);
  // Back down: it is on its storey again and hunts on, climbing after the operator this time.
  flight(raid, A, 5, false);
  assert.ok(raid.enemies.includes(e) && !e.dead);
  // Wait while the hunter crosses the enlarged floor, then climb with the step rule.
  for (let n = 0; n < 60 * 16 && e.fy === 20; n++) stepRaid(raid, dt, idle);
  // Draw it onto the flight before the latch so a late attack does not leave it on the floor.
  go(raid, stairHead(A, 4, false));
  {
    const dest = stairHead(A, 4, true), dx = dest.x - p.x, dz = dest.z - p.z, d = Math.hypot(dx, dz) || 1;
    walk(raid, { x: p.x + dx / d * 3, z: p.z + dz / d * 3 });
  }
  for (let n = 0; n < 60 * 8 && !onFlight(A, 4, e.x, e.z); n++) stepRaid(raid, dt, idle);
  assert.ok(onFlight(A, 4, e.x, e.z), 'the hunter entered the flight before the latch');
  let lastY = e.fy;
  const checkStep = () => {
    assert.ok(raid.enemies.includes(e) && Math.abs(e.fy - lastY) <= STEP * FLOOR_UNIT, `hunter stepped from ${lastY} to ${e.fy}`);
    if (e.fy > 20 && e.fy < 25) assert.ok(onFlight(A, 4, e.x, e.z));
    lastY = e.fy;
  };
  walk(raid, stairHead(A, 4, true), checkStep);
  assert.equal(layerOf(raid, A), 5);
  let climbed = false;
  for (let n = 0; n < 60 * 14 && !climbed; n++) { stepRaid(raid, dt, idle); checkStep(); climbed = raid.enemies.includes(e) && e.fy > 24.4; }
  assert.ok(climbed, `the walker followed up the stair (at ${e.x.toFixed(1)},${e.z.toFixed(1)} +${e.fy} m)`);
});

test('the exchange holds events and a field job of its own, worked on the storey they stand on', () => {
  const raid = live(), indoor = raid.evts.list.filter((e) => e.tower !== undefined);
  assert.ok(indoor.length >= 1 && raid.evts.list.length <= 6, `${indoor.length} of ${raid.evts.list.length} anchors are indoors`);
  for (const e of indoor) { assert.ok(INDOOR_KINDS.includes(e.kind)); assert.ok(e.storey >= core.towers[e.tower].mid, `${e.kind} at storey ${e.storey}`); }
  // The device answers on its own storey and not through the floors.
  const e = indoor[0], t = core.towers[e.tower], up = onStorey(t, e.storey), ev = up.evts.list.find((q) => q.tower === t.id);
  go(up, { x: ev.x, z: ev.z }, 1.6); stepRaid(up, dt, idle);
  assert.equal(ev.state, 'known'); assert.equal(up.findInteract()?.type, 'event');
  const below = onStorey(t, e.storey - 2), same = below.evts.list.find((q) => q.tower === t.id);
  for (let n = 0; n < 10; n++) stepRaid(below, dt, idle);
  assert.equal(same.state, 'hidden', 'not seen from two floors down'); assert.notEqual(below.findInteract()?.type, 'event');

  // Highshelf Tally: taken at the concierge desk, the box above the sky lobby, back to the desk.
  const j = jobOf(raid, 'stack'), p = raid.player;
  assert.equal(j.name, JOB_NAMES.stack); assert.equal(j.tower, A.id);
  const box = core.containers[j.box];
  assert.ok(box.storey > A.mid && box.tower === A.id, `the float box is at storey ${box.storey}, over the express lift's last stop`);
  raid.noLethal = true;
  p.x = A.entry.x; p.z = A.entry.z; raid.world.place(p); raid.computeField();
  walk(raid, at(A, A.e0 + 2, 2.5)); go(raid, j);
  assert.equal(j.state, 'known');
  let it = raid.findInteract(); assert.equal(it.type, 'job'); assert.equal(it.act, 'start');
  hold(raid, 70); assert.equal(j.state, 'active');
  // Up (the climb itself is walked in the tests above), search the cabinet, carry the box down.
  assert.ok(jumpStorey(raid, box.storey));
  go(raid, box, 1.6); stepRaid(raid, dt, idle);
  it = raid.findInteract(); assert.equal(it.type, 'container'); assert.equal(it.c, box);
  raid.openContainer(box, raid.cont[box.id]);
  const st = raid.cont[box.id], float = st.items.find((i) => i.name === 'Float Box');
  assert.ok(float, 'the box waits in its container');
  assert.ok(raid.take(st.items, null, float) === 1 && p.inv.some((i) => i.name === 'Float Box'));
  assert.ok(jumpStorey(raid, 0)); go(raid, j); stepRaid(raid, dt, idle);
  it = raid.findInteract(); assert.equal(it.act, 'float'); assert.ok(it.ok);
  hold(raid, 70);
  assert.equal(j.state, 'done'); assert.ok(j.stars >= 1 && j.stars <= 3);
  assert.ok(raid.extractUnlocked && raid.jobs.cleared, 'a finished tower job clears extraction like any field job');
  assert.ok(!p.inv.some((i) => i.name === 'Float Box'));
  // Left too long, the desk goes dark: the job fails on the escort's clock.
  const late = live(), lj = jobOf(late, 'stack'); late.noLethal = true;
  lj.state = 'active'; lj.t = JOB.ESCORT_TIME - 0.01; stepRaid(late, dt, idle); stepRaid(late, dt, idle);
  assert.equal(lj.state, 'failed');
});

test('a hub contract sends the operator up a tower; it counts only on the storey of each mark and pays even on death', () => {
  assert.equal(SECTORS[STACK_SECTOR].name, 'Arcology Heights');
  const C = CONTRACTS.stack;
  assert.equal(C.need, CONTRACTS.survey.need); assert.equal(C.cash, CONTRACTS.sensor.cash); assert.equal(C.samples, CONTRACTS.sensor.samples);
  const prof = newProfile(), O = ensureOps(prof);
  assert.ok(eligible(prof).some((o) => o.type === 'stack' && o.sector === STACK_SECTOR), 'Command can offer it');
  O.board = [{ id: 'stack-A', type: 'stack', sector: STACK_SECTOR, need: C.need, have: 0, pinned: false }];
  assert.ok(acceptContract(prof, 'stack-A').ok);
  const sent = opsForRaid(prof);
  assert.ok(sent.orders.some((o) => o.type === 'stack' && o.left === 3));
  const raid = new Raid({ world: core, seed: 5, mode: 'raid', ...sent }), p = raid.player, marks = raid.ops.marks.filter((m) => m.kind === 'stack');
  raid.noLethal = true;
  assert.equal(marks.length, 3);
  for (const m of marks) { assert.ok(m.storey >= 2 && m.tower !== undefined, `mark at storey ${m.storey}`); assert.equal(m.y, m.storey * TOWER.STOREY); }
  assert.equal(new Set(marks.map((m) => `${m.tower}:${m.storey}`)).size, 3);
  const order = raid.ops.list.find((c) => c.type === 'stack');
  // From the street under a mark, and from the wrong storey, a pulse does not reach it.
  const first = marks[0];
  p.x = first.x; p.z = first.z; raid.world.place(p); assert.equal(p.fy, 0);
  assert.equal(scanMarkHint(raid), null);
  raid.doScan(); assert.equal(order.gained, 0, 'not from the street floor');
  for (const m of marks) {
    const tw = core.towers[m.tower];
    p.x = tw.layers[0].anchor.x; p.z = tw.layers[0].anchor.z; raid.world.place(p); stepRaid(raid, dt, idle);
    assert.ok(jumpStorey(raid, m.storey)); p.cd.scan = 0;
    assert.ok(Math.hypot(p.x - m.x, p.z - m.z) <= OPS.SURVEY_R);
    stepRaid(raid, dt, idle);
    assert.equal(scanMarkHint(raid).source, 'Stack mark in range. Press C to scan.');
    assert.equal(scanMarkHint(raid).touch, 'Stack mark in range. Tap Scan.');
    raid.doScan(); assert.ok(m.done, `mark at +${m.y} m`);
    assert.equal(scanMarkHint(raid), null);
  }
  assert.equal(order.gained, 3); assert.ok(raid.extractUnlocked, 'a finished contract clears extraction as the others do');
  const cash = prof.cash, samples = prof.samples;
  raid.finish('dead');
  assert.equal(raid.result.orders.find(o => o.type === 'stack').gained, 3);
  const line = commitOrders(prof, raid.result).find(l => say(l.title).startsWith('Sound the stacks of Arcology Heights'));
  assert.ok(line.done && line.kept); assert.equal(prof.cash - cash, Math.round(C.cash * 1)); assert.equal(prof.samples - samples, C.samples);
  assert.ok(!prof.ops.active.some((c) => c.type === 'stack'));
});

test('the Finial Regent roosts on the roof of the exchange: woken at the beacon, fought on the deck, and it pays', () => {
  assert.equal(ENCOUNTERS.finial.body, 'regent');
  assert.deepEqual(ENEMIES.regent, {
    name: 'Finial Regent', hp: 3900, dmg: 22, speed: 3.4, r: 2.2, xp: 400, credits: 150,
    range: 7, windup: 1.4, cd: 3.2, poise: 320, boss: true,
  }, 'the roof fight retains its original tuning independently of the Matron');
  const beacons = core.pois.filter((q) => q.type === 'roost');
  assert.equal(beacons.length, 1); assert.equal(beacons[0].tower, A.id); assert.equal(beacons[0].storey, A.storeys);
  const fight = (seed) => {
    const raid = onStorey(A, A.storeys, { seed }), p = raid.player, beacon = beacons[0];
    assert.equal(p.fy, TOWER.CORE);
    go(raid, beacon, 1.6); stepRaid(raid, dt, idle);
    const it = raid.findInteract(); assert.equal(it.type, 'roost');
    hold(raid, 100);
    assert.equal(raid.boss, null, 'one press only arms the beacon');
    confirm(raid);
    const B = raid.boss, e = B.e;
    assert.ok(B.active && B.roof); assert.equal(e.kind, 'regent'); assert.equal(e.fy, TOWER.CORE);
    assert.ok(Math.abs(raid.bossArena.x - e.x) <= raid.bossArena.hx + 1 && inFoot(A, e.x, e.z));
    return { raid, p, B, e };
  };
  // Leaving by the stair before it seals the deck resets it, as leaving the works does.
  { const { raid, p } = fight(1); flight(raid, A, A.storeys, false); assert.ok(p.fy < TOWER.CORE - 1); stepRaid(raid, dt, idle); assert.equal(raid.boss, null); assert.ok(!raid.poi[beacons[0].id].used, 'the beacon can be sounded again'); }
  // The return car follows the same retreat rule. A parked Regent must retire too.
  {
    const { raid, e } = fight(1);
    board(raid, returnPlate(A, A.storeys, 0)); stepRaid(raid, dt, idle);
    assert.equal(raid.boss, null); assert.ok(e.dead);
    board(raid, returnPlate(A, 0, A.storeys));
    assert.ok(!raid.enemies.some(o => o.kind === 'regent' && !o.dead));
    assert.ok(!raid.poi[beacons[0].id].used);
  }
  // Fought through its three phases to the kill.
  let gear = 0, meds = 0, both = 0, pieces = 0;
  const N = 24;
  for (let seed = 1; seed <= N; seed++) {
    const { raid, B, e } = fight(seed), phases = new Set();
    for (let n = 0; n < 60 * 240 && !e.dead; n++) {
      stepRaid(raid, dt, idle);
      if (B.phase === 2 && !phases.has(2)) assert.equal(rideLift(raid, returnPlate(A, A.storeys, 0)), false);
      phases.add(B.phase);
      if (!e.invuln && B.transT <= 0 && n % 6 === 0) raid.damageEnemy(e, 160, { fx: e.x - Math.cos(e.face), fz: e.z - Math.sin(e.face) });
    }
    assert.ok(e.dead, `seed ${seed}: killed`); assert.deepEqual([...phases], [1, 2, 3]);
    assert.ok(!B.active && !raid.bossArena.sealed); assert.equal(raid.roofKills, 1);
    assert.equal(raid.bossKilled, false, 'not the Matron: her contract, bounty and signature are not paid here');
    const drops = raid.pickups.filter((k) => inFoot(A, k.x, k.z)), g = drops.filter((k) => k.kind === 'gear'), m = drops.filter((k) => k.kind === 'med');
    for (const k of g) { assert.ok(k.item.rarity >= 2, 'Rare or better'); assert.ok(k.fy === TOWER.CORE); }
    assert.ok(g.length <= ROOF_DROP.gear && m.length <= ROOF_DROP.medkits);
    if (g.length) gear++; if (m.length) meds++; if (g.length && m.length) both++; pieces += g.length;
    assert.ok(!drops.some((k) => k.kind === 'core'), 'no Matron cores');
  }
  assert.ok(gear >= N * 0.85 && meds >= N * 0.85 && both >= N * 0.75, `${gear}/${N} kills dropped gear, ${meds} supplies, ${both} both`);
  // The gear is the boss table at the roof's grade: better than the same roll at the street.
  let roof = 0, street = 0;
  for (let s = 1; s <= 200; s++) { roof += rollGear(new Rng(s), { tier: 1, zone: 2, source: 'boss', boss: true, grade: floorGrade(100, { span: 100 }) }).ilvl; street += rollGear(new Rng(s), { tier: 1, zone: 2, source: 'boss', boss: true }).ilvl; }
  assert.ok(roof > street); assert.ok(pieces > N);
});

import { Scene } from '../src/render/scene.js';
import { buildCover, shelterAt } from '../src/render/cover.js';
import { INST_FLOATS } from '../src/sim/world.js';

test('Spindle Ward reads as a dense high-rise core round a mall; the other four presets keep their own skylines', () => {
  for (const seed of [3, 4, 22, 35]) {
    const w = coreOf(seed), c = w.core;
    assert.ok(c, `seed ${seed}: a core`);
    // Round the exchange every street building of any size is a large building.
    const near = w.buildings.filter((b) => b.h !== undefined && Math.min(b.foot[2] - b.foot[0], b.foot[3] - b.foot[1]) >= 12 && Math.hypot((b.foot[0] + b.foot[2]) / 2 - c.x, (b.foot[1] + b.foot[3]) / 2 - c.z) < 120);
    assert.ok(near.length >= 8, `seed ${seed}: ${near.length} buildings in the core`);
    assert.ok(near.every((b) => b.h >= TOWER.LARGE), `seed ${seed}: lowest ${Math.min(...near.map((b) => b.h))} m`);
    assert.ok(near.filter((b) => b.h >= 70).length >= 3, 'several well over the minimum');
    // And the mall is inside them: enterable towers with shop floors, an atrium and a sky lobby.
    const t = w.towers.find((k) => k.twin !== null), kinds = t.layers.map((L) => L.kind);
    assert.equal(kinds[0], 'concourse'); assert.equal(kinds[t.mid], 'skylobby'); assert.equal(kinds[t.storeys], 'roof');
    assert.ok(kinds.filter((k) => k === 'gallery').length >= 8 && kinds.includes('suite'));
    assert.ok(w.containers.filter((q) => q.tower !== undefined && ['till', 'pantry', 'basket'].includes(q.kind)).length >= 10, 'shop stock on the floors');
    // The district's own places are all still there and walked to.
    assert.ok(w.places.some((q) => q.kind === 'well' && q.named) && w.places.some((q) => q.kind === 'arcade' && q.named));
    assert.ok(w.scenes.some((s) => s.kind === 'hotel') && w.dispatch && w.extractions[0] && w.boss?.hx);
  }
  // Harbour, fringe, rail and homes: no mall, no core, nothing raised to a large building.
  for (const [seed, preset] of [[0, 'homes'], [1, 'fringe'], [16, 'harbor'], [8, 'yards']]) {
    const w = generateDistrict(seed);
    assert.equal(w.preset, preset);
    assert.equal(w.towers.length, 0); assert.equal(w.core, undefined); assert.ok(!w.stackMask);
    assert.ok(!w.scenes.some((s) => s && (s.kind === 'mall' || s.kind === 'stack')));
    assert.ok(w.buildings.every((b) => !(b.h >= TOWER.LARGE)), `${preset}: tallest ${Math.max(...w.buildings.map((b) => b.h || 0))} m`);
    const raid = new Raid({ world: w, seed, mode: 'raid' });
    assert.equal(raid.stacks.length, 0); assert.ok(!jobOf(raid, 'stack')); assert.ok(raid.evts.list.every((e) => e.tower === undefined));
    assert.equal(raid.world.blocks, w.blocks, 'a district without towers shares its lists as before');
  }
});

test('the render side takes a tower storey: instances for the resident floors, dry inside, rain on the roof', () => {
  const stub = () => ({ globals: new Float32Array(8192), post: new Float32Array(64), opts: { shadows: true, textures: true }, height: 720, texReady: true });
  const raid = onStorey(A, 7), p = raid.player, scene = new Scene(stub());
  stepRaid(raid, dt, idle);
  let f;
  for (let i = 0; i < 6; i++) f = scene.build(raid, { aimX: p.x, aimZ: p.z - 4, aimHeld: false }, 1 / 60, 16 / 9);
  assert.ok(f.counts.some((n) => n > 0));
  assert.ok(Math.abs(scene.py - 35) < 0.5, 'the camera stands on the storey');
  assert.equal(f.indoors, 2, 'roof bed on the storey');
  assert.ok(f.shelter > 0.9);
  const S = raid.world.stacks[A.id];
  for (const g of S.geo.values()) for (const d of g.shapes) for (let o = 0; o < d.length; o += INST_FLOATS) {
    assert.ok(Number.isFinite(d[o] + d[o + 1] + d[o + 2] + d[o + 4] + d[o + 5] + d[o + 6] + d[o + 8] + d[o + 11]) && d[o + 4] > 0 && d[o + 5] > 0 && d[o + 6] > 0);
    assert.ok(d[o + 1] > (g.storey - 1.2) * 5 && d[o + 1] < (g.storey + 1.2) * 5 + 4, 'every instance belongs to its storey');
  }
  // The district's static geometry holds the shell only: nothing of the interiors.
  let inside = 0;
  const [x0, z0, x1, z1] = A.foot;
  for (const s of core.shapes) for (let o = 0; o < s.data.length; o += INST_FLOATS) if (s.data[o] > x0 + 2 && s.data[o] < x1 - 2 && s.data[o + 2] > z0 + 2 && s.data[o + 2] < z1 - 2 && s.data[o + 4] < 12 && s.data[o + 6] < 12 && s.data[o + 1] < 99) inside++;
  assert.equal(inside, 0, 'no interior instance is resident with the district');
  const cover = buildCover(core), q = A.layers[7].anchor, b = A.bridges[0];
  assert.ok(shelterAt(cover, q.x, q.z, 0.1) > 0.9 && shelterAt(cover, q.x, q.z, 35.1) > 0.9 && shelterAt(cover, q.x, q.z, 95.1) > 0.9, 'dry on every storey');
  assert.equal(shelterAt(cover, q.x, q.z, 100.1), 0, 'open on the roof');
  assert.ok(shelterAt(cover, b.x, b.z, b.y + 0.1) > 0.9, 'dry on the span');
  const roof = onStorey(A, A.storeys), top = roof.player;
  const outside = scene.build(roof, { aimX: top.x, aimZ: top.z - 4, aimHeld: false }, dt, 16 / 9);
  assert.equal(outside.indoors, 0, 'the top deck is outdoors');
  assert.equal(outside.shelter, 0);
  // Two floors of a street building still read as before.
  assert.equal(shelterAt(cover, core.insertion.x + 60, core.insertion.z, 30), 0);
});

test('most floors have tenants on a first visit: a small pack at the far end, never twice, none in the sky lobby', () => {
  let floors = 0, packs = 0;
  for (let seed = 1; seed <= 12; seed++) for (const k of [3, 8, 14]) {
    const raid = onStorey(A, k, { seed }), p = raid.player;
    stepRaid(raid, dt, idle);
    const found = raid.enemies.filter((e) => !e.dead && inFoot(A, e.x, e.z) && e.state === 'revealing');
    floors++;
    if (!found.length) continue;
    packs++;
    assert.ok(found.length >= 2 && found.length <= 3, `${found.length} tenants`);
    assert.ok(found.every((e) => Math.hypot(e.x - p.x, e.z - p.z) >= 6 && e.fy === k * TOWER.STOREY && !ENEMIES[e.kind].flier));
    // Away two floors and back: the same tenants were set aside and return, nobody new moves in.
    const ids = found.map((e) => e.id).sort();
    jumpStorey(raid, k - 2); stepRaid(raid, dt, idle);
    assert.ok(found.every((e) => !raid.enemies.includes(e)) && dormantCount(raid, A) >= found.length, 'set aside with their floor');
    jumpStorey(raid, k); stepRaid(raid, dt, idle);
    assert.deepEqual(raid.enemies.filter((e) => !e.dead && e.fy === k * TOWER.STOREY && inFoot(A, e.x, e.z) && !e.fromWave && !e.stairGuard).map((e) => e.id).sort(), ids);
  }
  assert.ok(packs >= floors * 0.25 && packs < floors, `${packs} of ${floors} first visits found tenants`);
  const lobby = onStorey(A, A.mid, { seed: 4 }); stepRaid(lobby, dt, idle);
  assert.equal(lobby.enemies.filter((e) => inFoot(A, e.x, e.z) && e.state === 'revealing').length, 0, 'the sky lobby is a place to breathe');
});

test('a traced disguise in plain view still draws (the scene keeps its set of human-looking states)', () => {
  const stub = () => ({ globals: new Float32Array(8192), post: new Float32Array(64), opts: { shadows: true, textures: true }, height: 720, texReady: true });
  const raid = onStorey(A, 2), p = raid.player, scene = new Scene(stub());
  const e = raid.spawnEnemy('walker', p.x + 3, p.z, { state: 'disguised' });
  e.outlineT = 5;
  assert.doesNotThrow(() => { for (let i = 0; i < 3; i++) scene.build(raid, { aimX: p.x, aimZ: p.z - 4, aimHeld: false }, 1 / 60, 16 / 9); });
});

import { landmarkTargets } from '../src/sim/landmarks.js';
import { storeyInfo } from '../src/sim/stacks.js';

test('the map carries every tower\'s storey count, and the tower the operator climbs reports the floor stood on', () => {
  const mark = (raid, t) => landmarkTargets(raid).find((m) => m.key === `tower:${t.id}`);
  const raid = sandbox(core, A.entry);
  // From the street: the whole count on each footprint, and the walk ends at the street door.
  for (const t of core.towers) {
    const m = mark(raid, t);
    assert.equal(say(m.count), `${t.storeys}F`); assert.match(say(m.label), new RegExp(`^${t.name}: ${t.storeys} floors, roof at \\+${t.h} m$`));
    assert.ok(inFoot(t, m.mx, m.mz), 'drawn on the footprint'); assert.deepEqual([m.x, m.z], [t.entry.x, t.entry.z]);
    assert.ok(findRoute(raid, raid.player.x, raid.player.z, m).ok, `${t.name}: its door can be walked to`);
  }
  assert.equal(storeyInfo(raid), null, 'no HUD readout in the street');
  // An ordinary climb: the count on the map follows it, floor by floor, with the HUD readout.
  enter(raid, A); climb(raid, A, 0, 2);
  assert.deepEqual(storeyInfo(raid), { name: A.name, storey: 2, storeys: A.storeys, y: 2 * TOWER.STOREY, roof: false });
  assert.equal(say(mark(raid, A).count), `3/${A.storeys}F`); assert.match(say(mark(raid, A).label), new RegExp(`floor 3 of ${A.storeys}`));
  assert.equal(say(mark(raid, B).count), `${B.storeys}F`, 'the twin is still seen from outside');
  // The ?storey= switch lands on the same readouts, the roof included.
  const top = onStorey(A, A.storeys);
  assert.ok(storeyInfo(top).roof); assert.equal(say(mark(top, A).count), 'ROOF');
  const mid = onStorey(A, A.mid), plate = landmarkTargets(mid).find((m) => m.kind === 'lift' && core.pois[m.id].express && core.pois[m.id].tower === A.id);
  assert.equal(core.pois[plate.id].storey, A.mid, 'the express plate marked is the one on this storey');
  assert.ok(!landmarkTargets(onStorey(A, A.mid + 1)).some((m) => m.kind === 'lift' && core.pois[m.id].express && core.pois[m.id].tower === A.id), 'none where the express car does not stop');
});
