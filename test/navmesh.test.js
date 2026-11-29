import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, HMARK } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { openDoor } from '../src/sim/doors.js';
import { findRoute, routeAhead, routeTargets, setRoute, updateRoute } from '../src/sim/route.js';
import { navMesh } from '../src/sim/navmesh.js';

// Check the displayed line with the movement code, including endpoints and body
// radius, independently of the polygons, portals, search and string pulling.
function walk(raid, result) {
  const w = raid.world.overlay(), p = raid.player, marks = new Set();
  for (const d of w.doors) if (raid.doors[d.id].state === 'closed') for (const i of d.cells) w.grid[i] = 0;
  assert.ok(result.ok, result.reason);
  let prev = null;
  result.path.forEach((b, k) => {
    const a = result.path[k - 1] || b, n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1));
    for (let j = 0; j <= n; j++) {
      const x = a.x + (b.x - a.x) * j / n, z = a.z + (b.z - a.z) * j / n, i = Math.floor(z) * w.size + Math.floor(x);
      assert.ok(w.circleFree(x, z, p.r - 1e-7), `operator clearance at ${x}, ${z}`);
      assert.ok(prev === null || w.stepOK(prev, i), 'no drop or jump');
      prev = i; marks.add(w.hmark?.[i]);
    }
  });
  return marks;
}

for (const seed of [20261125, 20261128]) test(`known-site routes use walkable ground and real stairs on district ${seed}`, () => {
  const raid = new Raid({ world: generateWorld(seed), seed: 5 }), w = raid.world;
  const clinic = raid.jobs.list.find(j => j.kind === 'escort'), event = raid.evts.list[0], boat = w.extractions[1];
  clinic.state = event.state = 'known'; raid.poi[boat.id].known = true;
  const track = key => { setRoute(raid, routeTargets(raid).find(t => t.key === key)); return raid.route.result; };
  for (const key of [`job:${clinic.id}`, `event:${event.id}`, `extract:${boat.id}`]) {
    const result = track(key);
    walk(raid, result);
    const target = raid.route.target, p = raid.player, w = raid.world;
    let blocked = false, prev = null;
    const n = Math.max(1, Math.ceil(Math.hypot(target.x - p.x, target.z - p.z) / 0.1));
    for (let j = 0; j <= n && !blocked; j++) {
      const x = p.x + (target.x - p.x) * j / n, z = p.z + (target.z - p.z) * j / n;
      const i = Math.floor(z) * w.size + Math.floor(x);
      if (!w.circleFree(x, z, p.r - 1e-7) || (prev !== null && !w.stepOK(prev, i))) blocked = true;
      prev = i;
    }
    if (blocked) assert.ok(result.length > result.straight + 1, 'detours around district obstacles');
  }
  // This cabinet occupies solid floor space 4 m above the lobby. Only the
  // authored interior stair reaches it; the line must end beside the cabinet.
  const tower = w.scenes.find(s => s.kind === 'tower'), cabinet = tower.records[0];
  [raid.player.x, raid.player.z] = tower.lobby; w.place(raid.player);
  raid.cont[cabinet.id].hostKnown = true;
  const result = track(`container:${cabinet.id}`), end = result.path.at(-1);
  assert.ok(walk(raid, result).has(HMARK.STAIR));
  assert.equal(w.floorAt(end.x, end.z), 4);
  assert.ok(Math.hypot(cabinet.x - end.x, cabinet.z - end.z) <= result.target.reach);
  assert.equal(w.cell(end.x, end.z), 0);

  // Follow the live indicator with normal movement: bump the lobby door, take
  // the stair and reach the cabinet. This also exercises replans mid-tread.
  const p = raid.player, d = tower.door;
  Object.assign(p, { x: d.x + d.nx * 3, z: d.z + d.nz * 3 }); w.place(p);
  track(`container:${cabinet.id}`);
  for (let i = 0; i < 900 && !raid.route.result.arrived; i++) {
    const a = routeAhead(raid.route.result, p.x, p.z);
    assert.ok(a, 'the walk remains connected');
    const b = a.len < 0.14 && a.next ? a.next : { x: a.x1, z: a.z1 };
    const dx = b.x - p.x, dz = b.z - p.z, len = Math.hypot(dx, dz) || 1;
    stepRaid(raid, 1 / 40, { mx: dx / len, mz: dz / len, aimX: b.x, aimZ: b.z });
  }
  assert.ok(raid.route.result.arrived); assert.equal(p.fy, 4);
  assert.equal(raid.doors[d.id].state, 'open');
});

test('stale or forged pins cannot route to hidden sites; completion and expiry clear guidance', () => {
  const raid = new Raid({ world: generateWorld(20261125), seed: 5 }), e = raid.evts.list[0];
  const key = `event:${e.id}`, fake = { key, x: -1, z: -1 };
  assert.equal(setRoute(raid, fake), null);
  assert.equal(raid.route.result, null);
  for (const final of ['failed', 'done', 'hidden']) {
    e.state = 'known';
    const picked = setRoute(raid, fake);
    assert.deepEqual([picked.x, picked.z], [e.x, e.z]);
    assert.ok(raid.route.result.ok);
    e.state = final; updateRoute(raid, 1 / 60);
    assert.equal(raid.route.result, null);
    assert.equal(setRoute(raid, picked), null, 'a stale UI row stays dismissed');
  }
});

test('no projection onto a sealed floor or beyond the district, even inside interaction range', () => {
  const w = generateWorld(7, { annex: true });
  w.fillRect(60, 60, 70, 70, 0); w.setFloor(64, 64, 65, 65, 1);
  const r = new Raid({ world: w, mode: 'sandbox' });
  for (const [x, z] of [[64.5, 64.5], [-0.1, 63.5], [w.size, 63.5]]) {
    const route = findRoute(r, 63.5, 64.5, { x, z, reach: 4, los: false });
    assert.equal(route.ok, false); assert.equal(route.reason, 'No surveyed way through'); assert.deepEqual(route.path, []);
  }
});

test('a parked route keeps its grounded origin, survives a door opening, and resumes on foot', () => {
  const r = new Raid({ world: generateWorld(20261125), seed: 5 }), p = r.player, mesh = navMesh(r.world);
  const target = routeTargets(r).find(t => t.kind === 'extract');
  setRoute(r, target);
  const origin = { x: p.x, z: p.z };
  for (const mode of ['falling', 'inVehicle']) {
    p[mode] = true; p.x = -1; updateRoute(r, 1 / 60);
    assert.ok(r.route.result.parked); assert.deepEqual(r.route.result.path[0], origin);
    p[mode] = false;
  }
  openDoor(r, r.world.doors.find(d => d.kind === 'closed')); updateRoute(r, 1 / 60);
  assert.equal(navMesh(r.world), mesh, 'door changes do not rebuild geometry');
  Object.assign(p, { x: target.x, z: target.z }); updateRoute(r, 1 / 60);
  assert.ok(r.route.result.arrived && !r.route.result.parked);
  r.bossArena = { sealed: true, x: origin.x, z: origin.z, r: 8 }; updateRoute(r, 1 / 60);
  assert.deepEqual(r.route.result.path, []); assert.match(r.route.result.reason, /sealed/);
  r.bossArena.sealed = false; updateRoute(r, 1 / 60); assert.ok(r.route.result.ok);
});

test('Detour generates a walk around a solid obstacle, including after the district geometry changes', () => {
  const w = generateWorld(7, { annex: true });
  w.fillRect(40, 40, 80, 80, 0); w.setFloor(40, 40, 80, 80, 0);
  const r = new Raid({ world: w, mode: 'sandbox' });
  const target = { x: 72.5, z: 60.5, reach: 1 };
  const route = () => findRoute(r, 45.5, 60.5, target);
  const first = route(); assert.equal(first.walker, 'recast'); walk(r, first);
  r.world.fillRect(56, 52, 61, 70, 1); r.world.meshVer = (r.world.meshVer || 0) + 1;
  const next = route(); assert.equal(next.walker, 'recast');
  assert.ok(next.path.length > 2 && next.length > first.length); walk(r, next);
});
