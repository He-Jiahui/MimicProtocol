// The prologue's forest, ground and mist gates (ALLOC PR-F3; DESIGN.md 2.2, 7.4, 7.10, 7.11, 7.12;
// John t395u / t396u: a hill of rolling ground, nature first, very dense trees). The forest is
// planted with plantTree on blocked ground only and keeps the crown rule; the gates dissolve
// through openMistGate and unblock their cells at half fade, never before.

import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, STEP, FLOOR_UNIT } from '../src/sim/world.js';
import { PROLOGUE_SEED, openMistGate, mistGateFade, breakBoulder, padStuds } from '../src/sim/prologue-world.js';
import { FOREST, ARCHES, VIEWS, inView, cellsUnder } from '../src/sim/prologue-forest.js';
import { PLANT, PATCH_FLOATS } from '../src/sim/planting.js';
import { SURF, SUB } from '../src/sim/emit.js';
import { terrainAt, distanceTo } from '../src/sim/terrain.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { bakeMist, mistFrame, MIST, GATE_IDS } from '../src/render/mist-banks.js';
import { groundMarks, noteGroundMark, SIGNAL_RANGE } from '../src/render/prologue-marks.js';
import { terrainMesh, TERRAIN_STRIDE } from '../src/render/terrain.js';
import { groundShader, fxShader } from '../src/render/shaders.js';

const w = generateWorld(PROLOGUE_SEED, { prologue: true });
const S = w.size, D = w.prologueData;
const walk = Uint8Array.from(w.reach, (v) => (v ? 1 : 0));   // every cell the route ever opens
const near = distanceTo(S, walk).d;
const cellOf = (x, z) => Math.floor(z) * S + Math.floor(x);
const inRect = (r, x, z) => x >= r[0] && x < r[2] && z >= r[1] && z < r[3];
// The planted patches: [x, y, z, turn, width, height, kind, ...] each.
const patches = [];
for (let o = 0; o < w.planting.data.length; o += PATCH_FLOATS) patches.push(w.planting.data.subarray(o, o + PATCH_FLOATS));
const trees = patches.filter((p) => p[6] === PLANT.TREE), shrubs = patches.filter((p) => p[6] === PLANT.SHRUB), tufts = patches.filter((p) => p[6] === PLANT.GRASS);
const idle = { mx: 0, mz: 0, aimX: 0, aimZ: 0, m1: false, m2: false, dodge: false, ult: false, scan: false, interact: false, quick1: false };

test('prologue forest: very dense, on the budget of 7.4, 9 to 16 m tall, nothing past 30 m', () => {
  const f = w.forest;
  // 7.4: a dense belt (about 850), a thinner belt (about 500), 20 specimens, about 1,800 shrubs.
  assert.equal(trees.length, w.treeCrowns.length);
  assert.ok(trees.length >= 1300, trees.length + ' trees');
  assert.ok(f.dense + f.saplings >= 700, (f.dense + f.saplings) + ' in the dense belt');
  assert.ok(f.thin >= 450, f.thin + ' in the thin belt');
  assert.equal(f.specimens, FOREST.specimens);
  assert.equal(f.arches, 7);
  assert.ok(shrubs.length >= 1700, shrubs.length + ' shrubs');
  // Trees 9 to 16 m; saplings (4 to 9 m) only where a full tree's crown would reach the route.
  const heights = trees.map((p) => p[5] * 0.98);
  assert.ok(heights.every((h) => h >= FOREST.sapling[0] - 1e-3 && h <= FOREST.tall[1] + 1e-3));
  assert.equal(heights.filter((h) => h < FOREST.tall[0] - 1e-3).length, f.saplings);
  // The dense belt really is dense: within 12 m of the edge a trunk stands about every 6 to 10 m².
  let belt = 0;
  for (let i = 0; i < S * S; i++) if (!walk[i] && near[i] <= FOREST.dense && w.surface[i] === SURF.GRASS) belt++;
  assert.ok(belt / (f.dense + f.saplings + f.specimens) < 11, (belt / (f.dense + f.saplings + f.specimens)).toFixed(1) + ' m² a trunk');
  // Every tree and shrub stands on blocked ground, on the drawn ground, within 30 m of the route.
  for (const p of [...trees, ...shrubs]) {
    const i = cellOf(p[0], p[2]);
    assert.equal(walk[i], 0, 'a plant on the route at ' + p[0].toFixed(1) + ', ' + p[2].toFixed(1));
    assert.ok(near[i] <= FOREST.thin + 1, 'planted ' + near[i].toFixed(1) + ' m out');
    assert.ok(Math.abs(p[1] + (p[6] === PLANT.TREE ? 0.02 : 0) - terrainAt(w, p[0], p[2])) < 1e-3, 'rooted on the ground');
  }
});

test('prologue forest: the forest floor is grass and the understory pass tufts it', () => {
  // Forest floor and clearings are SURF.GRASS; the trail, the rock and the pad have their own.
  let forestGrass = 0;
  for (let i = 0; i < S * S; i++) if (!walk[i] && near[i] >= 3 && near[i] <= FOREST.thin) { assert.ok([SURF.GRASS, SURF.ROCK].includes(w.surface[i]), 'forest floor ' + w.surface[i] + ' at ' + (i % S) + ', ' + ((i / S) | 0)); if (w.surface[i] === SURF.GRASS) forestGrass++; }
  assert.ok(forestGrass > 15000);
  assert.equal(w.surface[cellOf(D.waypoints[1].x, D.waypoints[1].z)], SURF.TRAIL);
  assert.equal(w.surface[cellOf(D.lz.x, D.lz.z)], SURF.PAD);
  assert.equal(w.surface[cellOf(150.5, 166.5)], SURF.ROCK, 'the cut');
  assert.equal(w.surface[cellOf(D.mates[1].x, D.mates[1].z)], SURF.GRASS, 'a clearing is grass, not paving');
  // Tufts on blocked forest floor, rooted on the drawn ground, never on the trail, rock or pad.
  const onForest = tufts.filter((p) => !walk[cellOf(p[0], p[2])]);
  assert.ok(onForest.length > 3000, onForest.length + ' tufts on the forest floor');
  for (const p of tufts) {
    assert.equal(w.surface[cellOf(p[0], p[2])], SURF.GRASS);
    assert.ok(Math.abs(p[1] - terrainAt(w, p[0], p[2])) < 1e-3);
  }
});

test('prologue forest: no crown over a playable cell except the three arches (the crown rule, 7.4)', () => {
  const arched = { hollow: 0, tree: 0, cut: 0 };
  for (const c of w.treeCrowns) {
    const over = cellsUnder(S, walk, c.x, c.z, c.r);
    if (!over.length) continue;
    const name = Object.keys(ARCHES).find((k) => over.every((i) => inRect(ARCHES[k], (i % S) + 0.5, ((i / S) | 0) + 0.5)));
    assert.ok(name, 'a crown at ' + c.x.toFixed(1) + ', ' + c.z.toFixed(1) + ' (r ' + c.r.toFixed(1) + ') over the route');
    arched[name]++;
  }
  assert.ok(arched.hollow >= 1 && arched.tree >= 1 && arched.cut >= 1, JSON.stringify(arched));
  // The narrow strip between the pad path and wave B's spawn (x 153 to 158) holds saplings only.
  const strip = w.treeCrowns.filter((c) => c.x >= 153 && c.x < 158 && c.z >= 97 && c.z < 110);
  assert.ok(strip.length >= 2, 'the strip is wooded');
  for (const c of strip) assert.ok(c.r <= 2.5, 'a crown of ' + c.r.toFixed(2) + ' m in the strip');
});

test('prologue forest: a scripted walk of the route in the tactical view is never under a crown outside the arches', () => {
  // The shortest walk from the hatch to the pad with every gate open, at every half metre, and
  // every point of the playable ground: a crown circle covers the operator only in an arch.
  const S2 = S, prev = new Int32Array(S2 * S2).fill(-1), start = cellOf(D.hatch.x, D.hatch.z), goal = cellOf(D.lz.x, D.lz.z), q = [start];
  prev[start] = start;
  for (let h = 0; h < q.length && prev[goal] < 0; h++) for (const j of [q[h] - S, q[h] + S, q[h] - 1, q[h] + 1]) if (prev[j] < 0 && walk[j] && w.stepOK(q[h], j)) { prev[j] = q[h]; q.push(j); }
  const path = [goal];
  while (path[0] !== prev[path[0]]) path.unshift(prev[path[0]]);
  const pts = [];
  for (let k = 1; k < path.length; k++) for (const t of [0, 0.5]) pts.push([((path[k - 1] % S) * (1 - t) + (path[k] % S) * t) + 0.5, (((path[k - 1] / S) | 0) * (1 - t) + ((path[k] / S) | 0) * t) + 0.5]);
  for (let i = 0; i < S * S; i++) if (walk[i]) pts.push([(i % S) + 0.5, ((i / S) | 0) + 0.5]);
  let underArch = 0;
  for (const [x, z] of pts) {
    const over = w.treeCrowns.filter((c) => Math.hypot(c.x - x, c.z - z) < c.r);
    if (!over.length) continue;
    assert.ok(Object.values(ARCHES).some((r) => inRect(r, x, z)), 'the operator is under a crown at ' + x + ', ' + z);
    underArch++;
  }
  assert.ok(underArch > 0, 'the arches close over the route somewhere');
});

test('prologue forest: twenty probes into the belt are blocked, and brush closes every opening', () => {
  // The belt: blocked ground that runs unbroken to the sheet's edge (not the wrecks standing inside
  // the playable ground, not the trunk). Its edge: every side of a playable cell that faces it.
  const belt = new Uint8Array(S * S), fill = [0];
  belt[0] = 1;
  for (let h = 0; h < fill.length; h++) {
    const i = fill[h], x = i % S;
    for (const j of [x > 0 ? i - 1 : -1, x < S - 1 ? i + 1 : -1, i - S, i + S]) if (j >= 0 && j < S * S && !belt[j] && !walk[j] && !D.tree.cells.includes(j)) { belt[j] = 1; fill.push(j); }
  }
  const edges = [];
  for (let z = 1; z < S - 1; z++) for (let x = 1; x < S - 1; x++) {
    if (!walk[z * S + x]) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (belt[(z + dz) * S + x + dx]) edges.push([x + 0.5 + dx * 0.5, z + 0.5 + dz * 0.5, dx, dz]);
  }
  const plants = [...trees, ...shrubs];
  // Cover: a plant near the point, or the rock of the cut's walls and the trunk's ledges, which is
  // dressed with stones (a face, not an opening).
  const coverAt = (x, z, r) => w.surface[cellOf(x, z)] === SURF.ROCK || plants.some((p) => Math.hypot(p[0] - x, p[2] - z) <= r);
  // Twenty probes 1 m into the belt: blocked, and a plant within 2 m, so nothing there reads as a way in.
  for (let k = 0; k < 20; k++) {
    const [ex, ez, dx, dz] = edges[Math.floor((k + 0.5) * edges.length / 20)];
    const x = ex + dx, z = ez + dz;
    assert.equal(w.cell(x, z), 1, 'probe ' + k + ' at ' + x + ', ' + z);
    assert.ok(!w.circleFree(ex + dx * 0.5, ez + dz * 0.5, 0.45));
    assert.ok(coverAt(x, z, 2), 'bare ground at probe ' + k + ' (' + x + ', ' + z + ')');
  }
  // And all along the edge: no stretch of 3 m without a plant just inside it.
  let bare = 0;
  for (const [ex, ez, dx, dz] of edges) if (!coverAt(ex + dx, ez + dz, 2.2)) bare++;
  assert.ok(bare / edges.length < 0.02, bare + ' of ' + edges.length + ' edge sides with no plant near');
});

test('prologue rock: the stones dressing the cut and the trunk\'s ledges never reach walkable ground', () => {
  // Turned stones are the rock dressing (the greybox solids stand square). Every corner of each,
  // turned by its own quaternion, stays off the cells a body walks, gates and boulder included.
  const d = w.shapes[0].data, rot = (q, v) => {
    const [x, y, z, s] = q, u = [y * v[2] - z * v[1], z * v[0] - x * v[2], x * v[1] - y * v[0]];
    const t = [2 * u[0], 2 * u[1], 2 * u[2]];
    return [v[0] + s * t[0] + (y * t[2] - z * t[1]), v[1] + s * t[1] + (z * t[0] - x * t[2]), v[2] + s * t[2] + (x * t[1] - y * t[0])];
  };
  let stones = 0;
  for (let o = 0; o < d.length; o += 20) {
    if (d[o + 16] !== SUB.STONE || (Math.abs(d[o + 8]) < 1e-6 && Math.abs(d[o + 10]) < 1e-6 && Math.abs(d[o + 9]) < 1e-6)) continue;
    stones++;
    const q = [d[o + 8], d[o + 9], d[o + 10], d[o + 11]];
    for (const sx of [-0.5, 0.5]) for (const sy of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) {
      const c = rot(q, [sx * d[o + 4], sy * d[o + 5], sz * d[o + 6]]), x = d[o] + c[0], z = d[o + 2] + c[2];
      assert.equal(walk[cellOf(x, z)], 0, 'a stone reaches the route at ' + x.toFixed(2) + ', ' + z.toFixed(2));
    }
  }
  assert.ok(stones > 30, stones + ' stones');
});

test('prologue forest: the two kept views hold no tree (W2 toward the city, north off the pad)', () => {
  assert.equal(inView(D.waypoints[1].x + Math.sin(VIEWS[0].bearing) * 20, D.waypoints[1].z - Math.cos(VIEWS[0].bearing) * 20), 'w2');
  assert.equal(inView(D.lz.x, D.lz.z - 30), 'pad');
  assert.equal(inView(D.lz.x, D.lz.z + 30), null);
  for (const p of trees) assert.equal(inView(p[0], p[2]), null, 'a tree in a kept view at ' + p[0].toFixed(1) + ', ' + p[2].toFixed(1));
});

test('openMistGate: a gate stays shut until its bank passes half its fade, then opens on the raid grid only', () => {
  for (const [id, fade] of [['G2', 2], ['G3', 1.5], ['G4', 3]]) {
    const raid = new Raid({ world: w, seed: 1, mode: 'sandbox' });
    const seen = [], emit = raid.emit.bind(raid);
    raid.emit = (e) => { seen.push(e); emit(e); };
    const cells = D.gates[id].cells, t0 = raid.time;
    assert.equal(mistGateFade(raid, id), 0);
    openMistGate(raid, id);
    assert.deepEqual(seen.filter((e) => e.t === 'prologue'), [{ t: 'prologue', what: 'gate', id }]);
    let opened = null;
    for (let f = 0; f < Math.ceil(fade * 60) + 30; f++) {
      const shut = cells.every((i) => raid.world.grid[i] !== 0), free = cells.every((i) => raid.world.grid[i] === 0);
      assert.ok(shut || free, id + ' opens all at once');
      if (free && opened === null) opened = raid.time - t0;
      if (!free) assert.ok(mistGateFade(raid, id) < 0.5 + 1 / 60 / fade, id + ' shut past half fade');
      else assert.ok(mistGateFade(raid, id) >= 0.5, id + ' open before half fade (' + mistGateFade(raid, id) + ')');
      stepRaid(raid, 1 / 60, idle);
    }
    assert.ok(opened !== null && opened >= fade / 2 - 1e-9 && opened <= fade / 2 + 2 / 60, id + ' opened at ' + opened);
    assert.equal(mistGateFade(raid, id), 1);
    // Opening again does nothing; the shared sheet stays shut.
    openMistGate(raid, id);
    assert.equal(seen.filter((e) => e.t === 'prologue').length, 1);
    assert.ok(cells.every((i) => w.grid[i] === 1));
    // Only that gate's cells: the others stay shut.
    for (const other of GATE_IDS) if (other !== id) assert.ok(D.gates[other].cells.every((i) => raid.world.grid[i] !== 0), other + ' stays shut');
  }
});

test('openMistGate: G1 clears in the frame it is called; instant opens skip the fade; the boulder breaks the same way', () => {
  const raid = new Raid({ world: w, seed: 1, mode: 'sandbox' });
  const seen = [], emit = raid.emit.bind(raid);
  raid.emit = (e) => { seen.push(e); emit(e); };
  openMistGate(raid, 'G1');
  assert.ok(D.gates.G1.cells.every((i) => raid.world.grid[i] === 0));
  assert.equal(mistGateFade(raid, 'G1'), 1);
  openMistGate(raid, 'G4', { instant: true });
  assert.ok(D.gates.G4.cells.every((i) => raid.world.grid[i] === 0));
  assert.equal(mistGateFade(raid, 'G4'), 1);
  assert.ok(D.boulder.cells.every((i) => raid.world.grid[i] === 1));
  assert.equal(breakBoulder(raid), true);
  assert.equal(breakBoulder(raid), false);
  assert.ok(D.boulder.cells.every((i) => raid.world.grid[i] === 0));
  assert.deepEqual(seen.filter((e) => e.t === 'prologue').map((e) => e.what + (e.id || '')), ['gateG1', 'gateG4', 'boulder']);
  assert.throws(() => openMistGate(raid, 'G9'));
  // The renderer reads the fades per frame.
  assert.deepEqual([...mistFrame(raid)], [1, 0, 0, 1]);
});

test('mist banks: none on the route, opaque behind the first trunks, the gates over their ground', () => {
  const m = bakeMist(w);
  assert.equal(m.size, S);
  assert.equal(bakeMist(generateWorld(7, { annex: true })), null, 'the Annex has none');
  const dens = (i) => m.a[i * 4] / 255, gate = (i, k) => m.b[i * 4 + k] / 255;
  for (let i = 0; i < S * S; i++) {
    if (walk[i]) assert.equal(dens(i), 0, 'a bank on the route');
    else if (near[i] < MIST.start) assert.equal(dens(i), 0, 'a bank inside the tree belt');
    else if (near[i] >= MIST.full && !inView((i % S) + 0.5, ((i / S) | 0) + 0.5)) assert.equal(dens(i), 1);
  }
  // 7.10: fully opaque within 6 m at full density.
  assert.ok(Math.exp(-MIST.sigma * 6) < 0.01);
  // Each gate's bank stands over its own anchors and nowhere on the open route.
  const over = { G1: D.packSpawns, G2: D.mates, G3: [D.wreck, ...D.hordeSpawns.a], G4: [D.lz] };
  GATE_IDS.forEach((id, k) => {
    for (const p of over[id]) assert.equal(gate(cellOf(p.x, p.z), k), 1, id + ' over its ground');
    for (const p of [D.hatch, ...D.waypoints, D.box, D.signal]) assert.equal(gate(cellOf(p.x, p.z), k), 0, id + ' over the open route');
  });
  // Where G3 burns back from, and the line G4 lifts along.
  assert.deepEqual(m.burn, [D.wreck.x, D.wreck.z]);
  assert.ok(m.lift[0] > m.lift[1]);
});

test('ground marks (7.11): rings on the three posts, the signal point\'s 4 m ring once placed, the pad\'s studs once lit', () => {
  const raid = { world: w };
  assert.deepEqual(groundMarks(raid), { waypoints: [true, true, true], signal: null, pad: false });
  noteGroundMark(raid, { t: 'prologue', what: 'signalPlaced' });
  assert.deepEqual(groundMarks(raid).signal, { x: D.signal.x, z: D.signal.z });
  noteGroundMark(raid, { t: 'prologue', what: 'lzLit' });
  assert.equal(groundMarks(raid).pad, true);
  assert.equal(SIGNAL_RANGE, 4);
  raid.groundMarks = { waypoints: [false, true, false] };
  assert.deepEqual(groundMarks(raid).waypoints, [false, true, false]);
  assert.equal(groundMarks({ world: generateWorld(7, { annex: true }) }), null);
  // Four studs in the pad's rim, on the pad; a post stands at each waypoint.
  const studs = padStuds();
  assert.equal(studs.length, 4);
  for (const [x, z] of studs) { assert.equal(w.surface[cellOf(x, z)], SURF.PAD); assert.ok(Math.abs(Math.hypot(x - D.lz.x, z - D.lz.z) - (D.lz.r - 0.6)) < 1e-9); }
  const cyl = w.shapes[2].data;
  for (const p of D.waypoints) {
    let post = false;
    for (let o = 0; o < cyl.length; o += 20) if (Math.abs(cyl[o] - p.x) < 1e-3 && Math.abs(cyl[o + 2] - p.z) < 1e-3 && cyl[o + 5] > 1) post = true;
    assert.ok(post, 'a post at ' + p.x + ', ' + p.z);
  }
});

test('the drawn ground: one smooth mesh over the sheet and out past it, no terrace and no edge', () => {
  const mesh = terrainMesh(w), n = mesh.size, v = mesh.verts;
  assert.equal(terrainMesh(generateWorld(7, { annex: true })), null);
  assert.equal(v.length, n * n * TERRAIN_STRIDE);
  assert.ok(v.every(Number.isFinite));
  let inside = 0;
  for (let k = 0; k < n * n; k++) {
    const o = k * TERRAIN_STRIDE, [x, y, z] = [v[o], v[o + 1], v[o + 2]];
    assert.ok(Math.abs(Math.hypot(v[o + 3], v[o + 4], v[o + 5]) - 1) < 1e-5 && v[o + 4] > 0);
    if (x >= 0 && z >= 0 && x <= S && z <= S) { inside++; assert.equal(y, w.terrain.h[z * (S + 1) + x]); }
  }
  assert.equal(inside, (S + 1) * (S + 1));
  assert.ok(v[0] <= -800 && v[(n * n - 1) * TERRAIN_STRIDE] >= S + 800, 'out past the sheet');
  assert.ok(mesh.index.every((k) => k < n * n) && mesh.index.length === (n - 1) * (n - 1) * 6);
  // The shaders carry the pieces: the mesh's vertex stage, the new ground classes, the banks.
  assert.match(groundShader, /fn vsTerrain/);
  assert.match(groundShader, /fn trailOrGrass/);
  assert.match(fxShader, /fn mistBanks/);
  assert.match(fxShader, /col = mistBanks\(in\.uv, col\);/);
  // The walkable step is still the rule the route was built to.
  assert.equal(STEP * FLOOR_UNIT, 0.5);
});
