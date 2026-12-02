// The prologue sheet (ALLOC PR-F1, contract H1; DESIGN.md 7.3, 7.4, 7.10): a fixed 300 m greybox
// that is outdoors (never an annex), zone 1 throughout, blocked outside the playable ground,
// climbing 9 m with no step over STEP and no drop (one rolling slope since PR-F3, John t395u),
// with every anchor where 7.3 lists it and the route opening in the order the gates do.

import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, reachable, STEP, FLOOR_UNIT, HMARK, SHAPE, INST_FLOATS, SURF } from '../src/sim/world.js';
import { PROLOGUE_SEED, generatePrologue } from '../src/sim/prologue-world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { terrainAt, distanceTo } from '../src/sim/terrain.js';
import { MIST } from '../src/render/mist-banks.js';

const w = generateWorld(PROLOGUE_SEED, { prologue: true });
const S = w.size, D = w.prologueData;
const cellOf = (p) => Math.floor(p.z) * S + Math.floor(p.x);
const GATE_IDS = ['G1', 'G2', 'G3', 'G4'];

// A copy of the sheet's grid with some of what starts shut cleared: 'gap' (the trunk's cells
// under the gap, which a roll passes), 'boulder', and gate ids.
function gridWith(...opened) {
  const g = w.grid.slice();
  for (const what of opened) {
    if (what === 'gap') { for (const i of D.tree.cells) if ((i % S) + 1 > D.tree.gap.x0 && i % S < D.tree.gap.x1) g[i] = 0; }
    else for (const i of (what === 'boulder' ? D.boulder : D.gates[what]).cells) g[i] = 0;
  }
  return g;
}
// Everything a walker starting at the hatch can reach on such a grid, by the world's own flood.
function reachWith(...opened) {
  const v = Object.create(w);
  v.grid = gridWith(...opened);
  return reachable(v);
}
const ALL = ['gap', 'boulder', ...GATE_IDS];
// Is the point on a free cell, with free cells on every side of the corner it may sit on?
const stands = (g, p) => [[0, 0], [-0.4, 0], [0.4, 0], [0, -0.4], [0, 0.4]].every(([dx, dz]) => g[Math.floor(p.z + dz) * S + Math.floor(p.x + dx)] === 0);
const reached = (seen, p) => seen[cellOf(p)] === 1;

// 7.3's anchor table: name, the listed x and z, the listed floor.
const LISTED = [
  ['armory', D.armory, 150, 268, 0], ['hatch', D.hatch, 150, 263, 0],
  ['waypoints[0]', D.waypoints[0], 144, 240, 1], ['waypoints[1]', D.waypoints[1], 157, 222, 2.5], ['waypoints[2]', D.waypoints[2], 150, 204, 4],
  ['tree', D.tree, 150, 197, 4.5], ['box', D.box, 150, 189, 5], ['signal', D.signal, 153, 188, 5], ['boulder', D.boulder, 150, 173, 5],
  ['mates[0]', D.mates[0], 150, 125, 6], ['mates[1]', D.mates[1], 117, 143, 6], ['mates[2]', D.mates[2], 181, 132, 6],
  ['wreck', D.wreck, 186, 116, 6],
  ['hordeSpawns.a[0]', D.hordeSpawns.a[0], 204, 104, 6], ['hordeSpawns.a[1]', D.hordeSpawns.a[1], 210, 116, 6],
  ['hordeSpawns.a[2]', D.hordeSpawns.a[2], 206, 130, 6], ['hordeSpawns.a[3]', D.hordeSpawns.a[3], 196, 100, 6],
  ['hordeSpawns.b[0]', D.hordeSpawns.b[0], 176, 104, 6], ['hordeSpawns.b[1]', D.hordeSpawns.b[1], 160, 102, 6],
  ['lz', D.lz, 150, 78, 9],
];

test('prologue sheet: a fixed 300 m world that is not an annex, the same on every build', () => {
  assert.equal(S, 300);
  assert.equal(w.n, 3);
  assert.equal(w.prologue, true);
  assert.equal(w.annex, false, 'the renderer reads w.annex as an interior');
  assert.equal(w.hub, undefined);
  const again = generateWorld(PROLOGUE_SEED, { prologue: true });
  assert.notEqual(again, w);
  for (const k of ['grid', 'floor', 'surface', 'zone', 'hmark', 'drop', 'reach']) assert.deepEqual(again[k], w[k], k);
  assert.deepEqual(again.prologueData, D);
  assert.deepEqual(again.insertion, w.insertion);
  assert.equal(again.instances, w.instances);
  again.shapes.forEach((s, i) => { assert.deepEqual(s.data, w.shapes[i].data, 'shape ' + i); assert.deepEqual(s.range, w.shapes[i].range); });
  // The module's own entry gives the same world as the generator's switch.
  const direct = generatePrologue(PROLOGUE_SEED);
  assert.equal(direct.annex, false);
  assert.deepEqual(direct.grid, w.grid);
  assert.deepEqual(direct.prologueData, D);
  // The switch beside it is untouched.
  const annex = generateWorld(7, { annex: true });
  assert.equal(annex.annex, true);
  assert.equal(annex.prologue, undefined);
  assert.equal(annex.prologueData, undefined);
});

test('prologue sheet: every block is zone 1, never the Shelter (risk R6)', () => {
  assert.equal(w.zone.length, 9);
  assert.ok(w.zone.every((z) => z === 1));
  for (let z = 0; z < S; z += 7) for (let x = 0; x < S; x += 7) assert.equal(w.zoneAt(x + 0.5, z + 0.5), 1);
});

test('prologue sheet: the operator starts at the hatch facing north, and there is no ordinary exit', () => {
  assert.deepEqual({ x: w.insertion.x, z: w.insertion.z }, { x: 150, z: 263 });
  assert.equal(w.insertion.face, -Math.PI / 2);
  assert.ok(Math.sin(w.insertion.face) < 0 && Math.abs(Math.cos(w.insertion.face)) < 1e-9, 'north is toward smaller z');
  assert.deepEqual(w.extractions, []);
  assert.equal(w.pois.length, 0);
  assert.equal(w.containers.length, 0);
  assert.equal(w.annexData, undefined);
});

test('prologue sheet: the anchors of 7.3 under the names of 2.3, each within 0.5 m and on its listed floor', () => {
  for (const [name, p, x, z, y] of LISTED) {
    assert.ok(Math.abs(p.x - x) <= 0.5 && Math.abs(p.z - z) <= 0.5, name + ' at ' + p.x + ', ' + p.z);
    assert.equal(p.y, y, name + ' floor');
    assert.equal(w.floorAt(p.x, p.z), y, name + ' floor on the sheet');
  }
  assert.equal(D.waypoints.length, 3);
  assert.equal(D.mates.length, 3);
  assert.equal(D.hordeSpawns.a.length, 4);
  assert.equal(D.hordeSpawns.b.length, 2);
  // Five pack spawns inside the cut behind the boulder: x 148.5 to 151.5, z 165 to 168, at 5.5 m,
  // far enough apart for five Husks (radius 0.5) and clear of the cut's walls.
  assert.equal(D.packSpawns.length, 5);
  for (const p of D.packSpawns) {
    assert.ok(p.x >= 148.5 && p.x <= 151.5 && p.z >= 165 && p.z <= 168, 'pack spawn at ' + p.x + ', ' + p.z);
    assert.equal(p.y, 5.5);
  }
  D.packSpawns.forEach((a, i) => D.packSpawns.forEach((b, j) => { if (i < j) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 1, 'pack spawns ' + i + ' and ' + j); }));
  // The landing zone, the tree and its gap, the wrecks and the remains.
  assert.equal(D.lz.r, 11);
  assert.deepEqual([D.tree.x0, D.tree.x1], [145, 155]);
  assert.deepEqual([D.tree.gap.x, D.tree.gap.w, D.tree.gap.h], [150, 1.4, 1.1]);
  assert.ok(Math.abs(D.tree.gap.x1 - D.tree.gap.x0 - 1.4) < 1e-9 && Math.abs((D.tree.gap.x0 + D.tree.gap.x1) / 2 - 150) < 1e-9);
  assert.deepEqual([D.tree.gap.z0, D.tree.gap.z1], [D.tree.rect.z0, D.tree.rect.z1], 'the gap runs through the whole trunk line');
  assert.deepEqual(Object.keys(D.wrecks), ['armory', 'tail', 'west', 'east']);
  assert.deepEqual([D.wrecks.armory.x, D.wrecks.armory.z], [D.armory.x, D.armory.z]);
  assert.deepEqual([D.wrecks.tail.x, D.wrecks.tail.z], [D.wreck.x, D.wreck.z]);
  assert.deepEqual([D.wrecks.west.x, D.wrecks.west.z, D.wrecks.east.x, D.wrecks.east.z], [88, 200, 224, 206]);
  assert.equal(D.remains.length, 3);
  // The story's distances hold: W1 24 m from the hatch, the tree 7 m past W3, the case 8 m past
  // the tree, the boulder 16 m past the case, the tail outside its own 14 m blast from mates[2].
  const d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  assert.ok(Math.abs(d(D.hatch, D.waypoints[0]) - 24) < 0.5);
  assert.equal(D.waypoints[2].z - D.tree.z, 7);
  assert.equal(D.tree.z - D.box.z, 8);
  assert.equal(D.box.z - D.boulder.z, 16);
  assert.ok(d(D.wreck, D.mates[2]) > 14);
});

test('prologue sheet: anchors stand on walkable cells, the gated ones once their gate is open', () => {
  const start = w.grid, open = gridWith(...ALL);
  for (const [name, p] of [['armory', D.armory], ['hatch', D.hatch], ...D.waypoints.map((p, i) => ['waypoints[' + i + ']', p]), ['box', D.box], ['signal', D.signal]]) assert.ok(stands(start, p), name + ' is walkable from the start');
  // Behind G1, G2, G3 and G4: shut at the start, walkable when that one gate opens.
  const behind = { G1: D.packSpawns, G2: D.mates, G3: [D.wreck, ...D.hordeSpawns.a, ...D.hordeSpawns.b], G4: [D.lz] };
  for (const id of GATE_IDS) {
    const g = gridWith(id);
    behind[id].forEach((p, i) => {
      assert.notEqual(start[cellOf(p)], 0, id + ' anchor ' + i + ' starts behind its gate');
      assert.ok(stands(g, p), id + ' anchor ' + i + ' is walkable once ' + id + ' opens');
      assert.ok(D.gates[id].cells.includes(cellOf(p)));
    });
  }
  // The two solid anchors: the boulder until it breaks, and the trunk, which is never walked.
  assert.notEqual(start[cellOf(D.boulder)], 0);
  assert.ok(stands(gridWith('boulder'), D.boulder));
  assert.notEqual(open[Math.floor(D.tree.z) * S + 147], 0, 'the trunk blocks the trail beside the gap whatever opens');
  // Remains and the two far cabins lie in the trees, off the playable ground.
  for (const p of [...D.remains, D.wrecks.west, D.wrecks.east]) assert.notEqual(open[cellOf(p)], 0);
  // The whole landing zone is ground: a body anywhere inside radius 11 stands on a free cell.
  for (let a = 0; a < 64; a++) for (const r of [0, 4, 8, 10.9]) assert.equal(open[cellOf({ x: D.lz.x + Math.cos(a) * r, z: D.lz.z + Math.sin(a) * r })], 0);
});

test('prologue sheet: from the hatch the route reaches W1, W2 and W3 and stops at the trunk', () => {
  const seen = reachWith();
  for (const p of [D.armory, D.hatch, ...D.waypoints]) assert.ok(reached(seen, p));
  for (const p of [D.box, D.signal, D.boulder, ...D.packSpawns, ...D.mates, D.wreck, D.lz]) assert.ok(!reached(seen, p));
  // Nothing north of the trunk line is reached, and the walk comes right up to it.
  for (let z = 0; z < D.tree.rect.z1; z++) for (let x = 0; x < S; x++) assert.equal(seen[z * S + x], 0, 'reached ' + x + ', ' + z);
  assert.equal(seen[D.tree.rect.z1 * S + 150], 1);
  for (let x = 0; x < S; x++) for (let z = D.tree.rect.z0; z < D.tree.rect.z1; z++) assert.notEqual(w.grid[z * S + x], 0, 'the trunk line is shut all the way across');
});

test('prologue sheet: past the trunk the route reaches the case, the signal rock and the boulder face, and no further', () => {
  const seen = reachWith('gap');
  assert.ok(reached(seen, D.box) && reached(seen, D.signal));
  // The boulder's south face: the glade cell in front of it.
  assert.equal(seen[D.boulder.rect.z1 * S + 150], 1);
  assert.equal(seen[cellOf(D.boulder)], 0);
  for (let z = 0; z < D.boulder.rect.z0; z++) for (let x = 0; x < S; x++) assert.equal(seen[z * S + x], 0, 'reached ' + x + ', ' + z);
  // The boulder alone does not open the cut: G1 stands behind it. G1 alone does not either.
  const broken = reachWith('gap', 'boulder'), mist = reachWith('gap', 'G1');
  for (const p of D.packSpawns) assert.ok(!reached(broken, p) && !reached(mist, p));
  // The gates open the route in order: the cut, then the clearing, then the east, then the pad.
  const s1 = reachWith('gap', 'boulder', 'G1');
  assert.ok(D.packSpawns.every((p) => reached(s1, p)) && !D.mates.some((p) => reached(s1, p)));
  const s2 = reachWith('gap', 'boulder', 'G1', 'G2');
  assert.ok(D.mates.every((p) => reached(s2, p)) && !reached(s2, D.wreck) && !reached(s2, D.lz));
  assert.ok(!D.hordeSpawns.a.some((p) => reached(s2, p)) && !D.hordeSpawns.b.some((p) => reached(s2, p)));
  const s3 = reachWith('gap', 'boulder', 'G1', 'G2', 'G3');
  assert.ok(reached(s3, D.wreck) && [...D.hordeSpawns.a, ...D.hordeSpawns.b].every((p) => reached(s3, p)) && !reached(s3, D.lz));
});

test('prologue sheet: with the gates and the boulder cleared the route reaches every anchor, the pad included', () => {
  const seen = reachWith(...ALL), open = gridWith(...ALL);
  for (const [name, p] of LISTED) if (name !== 'tree') assert.ok(reached(seen, p), name);
  for (const p of D.packSpawns) assert.ok(reached(seen, p));
  // The tree's anchor is the trunk itself: reached at the gap, where the roll goes through.
  assert.equal(seen[Math.floor(D.tree.z) * S + 150], 1);
  // Every free cell is part of the one route, and w.reach is exactly that route.
  let free = 0;
  for (let i = 0; i < S * S; i++) { if (open[i] === 0) { free++; assert.equal(seen[i], 1, 'an island at ' + (i % S) + ', ' + ((i / S) | 0)); } }
  assert.deepEqual(w.reach, seen);
  assert.ok(free > 4800 && free < 5500, free + ' m2 of playable ground');
});

test('prologue sheet: the four gates and the boulder start shut, hold separate cells, and carry 7.10 fade seconds', () => {
  assert.deepEqual(Object.keys(D.gates), GATE_IDS);
  assert.deepEqual(GATE_IDS.map((id) => D.gates[id].fade), [0, 2, 1.5, 3]);
  const owner = new Map();
  for (const [id, set] of [...GATE_IDS.map((k) => [k, D.gates[k]]), ['boulder', D.boulder], ['tree', D.tree]]) {
    assert.ok(set.cells.length > 0, id);
    for (const i of set.cells) {
      assert.equal(w.grid[i], 1, id + ' starts blocked');
      assert.ok(!owner.has(i), id + ' shares a cell with ' + owner.get(i));
      owner.set(i, id);
    }
  }
  for (const id of GATE_IDS) {
    const g = D.gates[id];
    assert.equal(g.id, id);
    // Every cell a gate holds lies inside one of its rectangles.
    for (const i of g.cells) assert.ok(g.rects.some((r) => i % S >= r.x0 && i % S < r.x1 && ((i / S) | 0) >= r.z0 && ((i / S) | 0) < r.z1), id);
    for (const r of g.rects) assert.ok(r.x0 < r.x1 && r.z0 < r.z1 && Number.isInteger(r.x0 + r.z0 + r.x1 + r.z1));
  }
  // The boulder plugs the whole mouth of the cut, four cells wide.
  assert.equal(D.boulder.cells.length, 16);
  for (let x = 148; x < 152; x++) assert.equal(w.grid[173 * S + x], 1);
  assert.notEqual(w.grid[173 * S + 147], 0);
  assert.notEqual(w.grid[173 * S + 152], 0);
  // G3 stands round the tail section, whose cells stay solid when it opens.
  const g3 = gridWith('G3');
  assert.notEqual(g3[114 * S + 189], 0);
});

test('prologue sheet: twenty points 1 m inside the belt edge are blocked, and the belt runs to the sheet edge', () => {
  const open = gridWith(...ALL);
  // The belt: the blocked ground that runs unbroken to the sheet's edge, which leaves out the
  // solids standing inside the playable ground (the armory's hull, the tail section) and the trunk.
  const belt = new Uint8Array(S * S), q = [0];
  belt[0] = 1;
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % S;
    for (const j of [x > 0 ? i - 1 : -1, x < S - 1 ? i + 1 : -1, i - S, i + S]) if (j >= 0 && j < S * S && !belt[j] && open[j] !== 0 && !D.tree.cells.includes(j)) { belt[j] = 1; q.push(j); }
  }
  // Its edge: every side of a playable cell that faces a belt cell, in a fixed order.
  const edges = [];
  for (let z = 1; z < S - 1; z++) for (let x = 1; x < S - 1; x++) {
    if (open[z * S + x] !== 0) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (belt[(z + dz) * S + x + dx]) edges.push([x + 0.5 + dx * 0.5, z + 0.5 + dz * 0.5, dx, dz]);
  }
  assert.ok(edges.length > 600, edges.length + ' edge sides');
  const picks = Array.from({ length: 20 }, (_, k) => edges[Math.floor((k + 0.5) * edges.length / 20)]);
  const blocks = new Set();
  for (const [ex, ez, dx, dz] of picks) {
    const p = { x: ex + dx * 1, z: ez + dz * 1 }, half = { x: ex + dx * 0.5, z: ez + dz * 0.5 };
    assert.notEqual(open[cellOf(half)], 0, 'belt at ' + half.x + ', ' + half.z);
    // Solid from the start, and still solid with every gate open.
    assert.equal(w.cell(p.x + dx * 0.01, p.z + dz * 0.01), 1, 'belt at ' + p.x + ', ' + p.z);
    assert.notEqual(open[Math.floor(p.z + dz * 0.01) * S + Math.floor(p.x + dx * 0.01)], 0);
    assert.ok(!w.circleFree(half.x, half.z, 0.45), 'a body does not fit in the belt');
    blocks.add(w.blockIndex(ex, ez));
  }
  assert.ok(blocks.size >= 3, 'the samples are spread over the sheet');
  // No playable cell within 30 m of the sheet's edge: the belt and the mist have their room.
  for (let i = 0; i < S * S; i++) if (open[i] === 0) { const x = i % S, z = (i / S) | 0; assert.ok(x >= 30 && z >= 30 && x < S - 30 && z < S - 30, 'playable at ' + x + ', ' + z); }
});

// John t395u / t396u replaced the look of PR-F1's eight ramps and quarter-metre terraces: the hill
// is one rolling slope (PR-F3). What stays from 7.3 and 7.4: the 9 m rise from the hatch to the
// pad, no step over STEP and no drop on the route, and level ground wherever something is taught.
test('prologue sheet: the climb is 9 m up one rolling slope, no step over the walkable step and no drop', () => {
  const open = gridWith(...ALL), F = w.floor;
  // Between any two playable neighbours, sideways or diagonal, the floor differs by STEP units at
  // most, so nothing on the route is a ledge to fall from.
  let worst = 0;
  for (let z = 1; z < S - 1; z++) for (let x = 1; x < S - 1; x++) {
    const i = z * S + x;
    if (open[i] !== 0) continue;
    for (const j of [i + 1, i + S, i + S + 1, i + S - 1]) if (open[j] === 0) worst = Math.max(worst, Math.abs(F[i] - F[j]));
  }
  assert.ok(worst <= STEP, 'a step of ' + worst + ' units');
  assert.ok(w.drop.every((d) => d === 0), 'no drop cell on the sheet');
  // No ramp or stair bands anywhere: the slope is the ground itself.
  assert.ok(!w.hmark || w.hmark.every((m) => m !== HMARK.RAMP && m !== HMARK.STAIR), 'no ramp or stair cells');
  // Walk the shortest way from the hatch to the pad: no step on it exceeds STEP, it rises 9 m in
  // all, and it climbs gently (never more than a quarter metre a metre along the way).
  const prev = new Int32Array(S * S).fill(-1), q = [cellOf(D.hatch)], goal = cellOf(D.lz);
  prev[q[0]] = q[0];
  for (let h = 0; h < q.length && prev[goal] < 0; h++) {
    const i = q[h];
    for (const j of [i - S, i + S, i - 1, i + 1]) if (prev[j] < 0 && open[j] === 0 && w.stepOK(i, j)) { prev[j] = i; q.push(j); }
  }
  assert.ok(prev[goal] >= 0);
  const path = [goal];
  while (path[0] !== prev[path[0]]) path.unshift(prev[path[0]]);
  for (let k = 1; k < path.length; k++) assert.ok(Math.abs(F[path[k]] - F[path[k - 1]]) <= 1, 'a step on the walk at ' + (path[k] % S) + ', ' + ((path[k] / S) | 0));
  assert.equal((F[goal] - F[path[0]]) * FLOOR_UNIT, 9);
  assert.ok(path.length > 185 && path.length < 260, 'a walk of ' + path.length + ' m');
  // Every space where something is taught is level: the hollow, the glade, the clearing, the pad.
  const flat = (name, cells, y) => { for (const i of cells) assert.equal(F[i] * FLOOR_UNIT, y, name + ' floor'); };
  const rectCells = (x0, z0, x1, z1) => { const out = []; for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) if (open[z * S + x] === 0) out.push(z * S + x); return out; };
  flat('hollow', rectCells(143, 258, 157, 270), 0);
  flat('glade', rectCells(140, 174, 160, 192), 5);
  flat('clearing and pockets', rectCells(112, 120, 184, 158), 6);
  flat('east ground', rectCells(158, 97, 214, 136), 6);
  const pad = [];
  for (let i = 0; i < S * S; i++) if (open[i] === 0 && Math.hypot((i % S) + 0.5 - D.lz.x, ((i / S) | 0) + 0.5 - D.lz.z) <= 12) pad.push(i);
  assert.ok(pad.length > 400);
  flat('pad', pad, 9);
  // The trunk lies on level ground, so the roll under it starts and lands on one floor.
  for (let z = D.tree.rect.z0 - 2; z < D.tree.rect.z1 + 3; z++) assert.equal(F[z * S + 150] * FLOOR_UNIT, 4.5);
});

test('prologue sheet: the hillside rolls instead of stepping, and the drawn ground meets the floor', () => {
  const open = gridWith(...ALL), F = w.floor, T = w.terrain;
  // Off the route the old sheet stood each row of hillside at one level, a quarter metre above the
  // next. Now the rows beside the climb vary across their width by metres.
  let rolling = 0, rows = 0;
  for (let z = 100; z < 255; z += 3) {
    const lv = [];
    for (let x = 40; x < 260; x++) if (open[z * S + x] !== 0) lv.push(F[z * S + x]);
    const lo = Math.min(...lv), hi = Math.max(...lv);
    rows++;
    if ((hi - lo) * FLOOR_UNIT >= 2) rolling++;
  }
  assert.equal(rolling, rows, 'every sampled row of hillside spans 2 m of height or more');
  // The drawn ground (w.terrain, render/terrain.js) is one smooth surface over the cell corners.
  assert.ok(T && T.size === S && T.h.length === (S + 1) * (S + 1));
  assert.ok(T.h.every(Number.isFinite));
  // On walkable ground it slopes a quarter metre a metre at most and is never more than half a
  // floor unit from the floor a body stands on, so feet stay on it.
  let slope = 0, off = 0;
  for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
    const i = z * S + x;
    if (open[i] !== 0) continue;
    const o = z * (S + 1) + x, c = [T.h[o], T.h[o + 1], T.h[o + S + 1], T.h[o + S + 2]];
    slope = Math.max(slope, Math.abs(c[0] - c[1]), Math.abs(c[2] - c[3]), Math.abs(c[0] - c[2]), Math.abs(c[1] - c[3]));
    off = Math.max(off, Math.abs(terrainAt(w, x + 0.5, z + 0.5) - F[i] * FLOOR_UNIT));
  }
  assert.ok(slope <= 0.26, 'the drawn ground climbs ' + slope.toFixed(3) + ' m in a metre on the route');
  assert.ok(off <= FLOOR_UNIT / 2 + 0.01, 'the drawn ground stands ' + off.toFixed(3) + ' m off the floor');
  // A landscape draws no level planes or slabs: nothing to read as a terrace.
  assert.deepEqual(w.planes, []);
});

// John t408u: from the air the hill still read as a flat or smoothly ramped sheet. X-HILL-1 lays
// knolls, swells, folds and a gully over the ground away from the route; the route keeps its floors.
test('prologue sheet: from the air the hill has relief, rises, folds and hollows, off the route', () => {
  const open = gridWith(...ALL), T = w.terrain, N = S + 1, near = distanceTo(S, Uint8Array.from(open, (v) => (v === 0 ? 1 : 0))).d;
  // Off the route (25 m and more from it) the ground spans well over 15 m.
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < S * S; i++) if (near[i] >= 25) { const h = T.h[((i / S) | 0) * N + (i % S)]; lo = Math.min(lo, h); hi = Math.max(hi, h); }
  assert.ok(hi - lo > 20, 'the hill spans ' + (hi - lo).toFixed(1) + ' m off the route');
  // No 30 m square of it is a plane: each one rises or falls by 2 m or more inside itself.
  let squares = 0;
  for (let z0 = 10; z0 + 30 <= S - 10; z0 += 10) for (let x0 = 10; x0 + 30 <= S - 10; x0 += 10) {
    let a = Infinity, b = -Infinity, off = true;
    for (let z = z0; z < z0 + 30 && off; z++) for (let x = x0; x < x0 + 30; x++) { if (near[z * S + x] < 25) { off = false; break; } const h = T.h[z * N + x]; a = Math.min(a, h); b = Math.max(b, h); }
    if (!off) continue;
    squares++;
    assert.ok(b - a >= 2, 'a level 30 m square at ' + x0 + ', ' + z0);
  }
  assert.ok(squares > 300, squares + ' squares');
  // The flanks are folded: crests and gullies run down them (east-west), so walking 40 m north or
  // south across a flank nearly always crosses 3 m of crest and hollow.
  let folded = 0, runs = 0;
  for (let x = 14; x < S - 14; x += 8) for (let z0 = 20; z0 + 40 <= S - 20; z0 += 40) {
    if (x > 95 && x < 205) continue;
    const hs = [];
    for (let z = z0; z < z0 + 40; z++) if (near[z * S + x] >= 25) hs.push(T.h[z * N + x]);
    if (hs.length < 40) continue;
    runs++;
    if (Math.max(...hs) - Math.min(...hs) >= 3) folded++;
  }
  assert.ok(runs > 50 && folded / runs > 0.8, folded + ' of ' + runs + ' runs across the flanks fold 3 m');
  // The mist maps can hold the whole of it (render/mist-banks.js MIST.lo, MIST.span).
  for (const h of T.h) assert.ok(h > MIST.lo && h < MIST.lo + MIST.span, 'ground at ' + h.toFixed(2) + ' m');
});

test('prologue sheet: a set piece stands at each anchor (PR-F4 replaced the greybox)', () => {
  // Static instances whose shape holds a point, each turned by its own quaternion: a box by its
  // three half sizes, a cylinder or sphere by its radius across and its half height.
  const holding = (shape, x, y, z) => {
    const d = w.shapes[shape].data;
    let n = 0;
    for (let o = 0; o < d.length; o += INST_FLOATS) {
      const [qx, qy, qz, qw] = [-d[o + 8], -d[o + 9], -d[o + 10], d[o + 11]], v = [x - d[o], y - d[o + 1], z - d[o + 2]];
      const t = [2 * (qy * v[2] - qz * v[1]), 2 * (qz * v[0] - qx * v[2]), 2 * (qx * v[1] - qy * v[0])];
      const l = [v[0] + qw * t[0] + (qy * t[2] - qz * t[1]), v[1] + qw * t[1] + (qz * t[0] - qx * t[2]), v[2] + qw * t[2] + (qx * t[1] - qy * t[0])];
      const [hx, hy, hz] = [d[o + 4] / 2, d[o + 5] / 2, d[o + 6] / 2];
      const inside = shape === SHAPE.BOX ? Math.abs(l[0]) <= hx && Math.abs(l[1]) <= hy && Math.abs(l[2]) <= hz
        : shape === SHAPE.SPHERE ? (l[0] / hx) ** 2 + (l[1] / hy) ** 2 + (l[2] / hz) ** 2 <= 1
        : (l[0] / hx) ** 2 + (l[2] / hz) ** 2 <= 1 && Math.abs(l[1]) <= hy;
      if (inside) n++;
    }
    return n;
  };
  const any = (x, y, z) => holding(SHAPE.BOX, x, y, z) + holding(SHAPE.CYL, x, y, z) + holding(SHAPE.SPHERE, x, y, z);
  const T = D.tree, G = T.gap;
  assert.ok(holding(SHAPE.CYL, T.x, T.y + G.h + 0.4, T.z) >= 1, 'the trunk over the gap');
  assert.ok(holding(SHAPE.CYL, T.x0, T.y + G.h + 0.4, T.z) >= 1 && holding(SHAPE.CYL, T.x1, T.y + G.h + 0.4, T.z) >= 1, 'the trunk from x 145 to 155');
  // Under the trunk only the gap is open: 1.4 m wide, 1.1 m high.
  const under = (x) => any(x, T.y + 0.6, T.z);
  assert.equal(under(G.x0 + 0.05), 0);
  assert.equal(under(G.x1 - 0.05), 0);
  assert.equal(any(T.x, T.y + G.h - 0.05, T.z), 0);
  assert.ok(under(G.x0 - 0.05) >= 1 && under(G.x1 + 0.05) >= 1);
  // The boulder, the case, the tail's fin and the teammates change with the story: they are drawn
  // each frame (render/prologue-props.js; test/prologue-props.test.js).
  assert.ok(holding(SHAPE.BOX, D.signal.x, D.signal.y + 0.05, D.signal.z) >= 1, 'the signal rock');
  // The armory is a tube 3.6 m across on its axis 1.5 m up: sample its skin on the north side, west
  // of the hatch and at the hatch, and on the south side.
  const skin = (x, side) => { let n = 0; for (let dy = -0.3; dy <= 0.31; dy += 0.1) for (let r = 1.68; r <= 1.81; r += 0.02) n += any(x, D.armory.y + 1.5 + dy, D.armory.z + side * r); return n; };
  assert.ok(skin(146, -1) >= 1 && skin(150, 1) >= 1, 'the armory hull');
  assert.equal(skin(150, -1), 0, 'the armory hatch is open');
  assert.ok(any(189, D.wreck.y + 1.4, 114.5) >= 1 && any(183.5, D.wreck.y + 0.75, 118) >= 1, 'the tail section and its engine');
  // A cabin is a tube too: a line straight down through its anchor meets its roof or its floor.
  const column = (p) => { let n = 0; for (let y = p.y - 0.5; y < p.y + 4; y += 0.02) n += any(p.x, y, p.z); return n; };
  assert.ok(column(D.wrecks.west) >= 1 && column(D.wrecks.east) >= 1, 'the far cabins');
  // The pad is its own ground (PR-F3: old concrete, SURF.PAD) with a stud in its rim at each quarter.
  assert.equal(w.surface[Math.floor(D.lz.z) * S + Math.floor(D.lz.x)], SURF.PAD, 'the pad');
  for (const [x, z] of [[D.lz.x + D.lz.r - 0.6, D.lz.z], [D.lz.x, D.lz.z - D.lz.r + 0.6]]) assert.ok(holding(SHAPE.CYL, x, D.lz.y + 0.05, z) >= 1, 'a stud in the pad');
  // No static light: the set pieces' lights move and change with the story, so the frame adds
  // them (PR-F4, render/prologue-props.js). Nothing to search; the forest is PR-F3's
  // (test/prologue-forest.test.js).
  assert.equal(w.blocks.reduce((n, b) => n + b.lights.length, 0), 0);
  assert.ok(w.planting.data.length > 0 && w.treeCrowns.length > 1000);
});

test('prologue sheet: a raid runs on it, and opening a gate in a raid leaves the sheet shut', () => {
  const idle = { mx: 0, mz: 0, aimX: 0, aimZ: 0, m1: false, m2: false, dodge: false, ult: false, scan: false, interact: false, quick1: false };
  const raid = new Raid({ world: w, seed: 1, mode: 'sandbox' });
  const p = raid.player;
  assert.deepEqual([p.x, p.z], [150, 263]);
  assert.equal(p.face, -Math.PI / 2);
  for (let i = 0; i < 240; i++) stepRaid(raid, 1 / 60, { ...idle, mz: -1 });
  assert.ok(p.z < 258 && p.z > 250, 'walked north out of the hollow onto the trail, to z ' + p.z);
  assert.equal(raid.bodyY(p), 0);
  assert.equal(raid.world.zoneAt(p.x, p.z), 1);
  assert.notEqual(raid.world.grid, w.grid, 'a raid owns its grid');
  for (const i of D.gates.G4.cells) raid.world.grid[i] = 0;
  assert.equal(raid.world.cell(D.lz.x, D.lz.z), 0);
  assert.equal(w.cell(D.lz.x, D.lz.z), 1);
});
