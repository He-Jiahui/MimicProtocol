import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { appendCityMeshes, drawPropRows, VEHICLE_PATH } from '../src/render/vehicles.js';
import { buildCover, shelterAt } from '../src/render/cover.js';
import { surfaceClass } from '../src/render/impacts.js';
import { HOVER_RANGES, MAT, INST_FLOATS, PROP_RANGES, SHAPE, SUB, SURF } from '../src/sim/emit.js';
import { generateDistrict, generateWorld } from '../src/sim/world.js';
import { Raid } from '../src/sim/raid.js';
import { carInteract, footprint, SMALL_DRESS } from '../src/sim/cars.js';

const bytes = readFileSync(new URL('../' + VEHICLE_PATH, import.meta.url));
const sha = (x) => createHash('sha256').update(x).digest('hex');
// Compare foot occupancy against the original grid, before wheelie bins and post boxes
// acquired their own (still low cover) bumper stamp. All other raw stamps must match.
const footGrid = grid => grid.map(raw => raw === SMALL_DRESS ? 2 : raw);
const template = generateDistrict(23),
  raid = new Raid({ world: template, seed: 23 }), w = raid.world;
function* instances(world, shape) {
  const data = world.shapes[shape].data;
  for (let i = 0; i < data.length; i += INST_FLOATS) yield data.subarray(i, i + INST_FLOATS);
}

test('the offline prop packer rejects a changed source before replacing any game bytes', () => {
  const dir = mkdtempSync(join(process.cwd(), '.prop-check-'));
  try {
    mkdirSync(join(dir, 'water_manhole_cover'));
    writeFileSync(join(dir, 'water_manhole_cover', 'water_manhole_cover_1k.gltf'), '{}');
    const dest = join(dir, 'vehicles.bin');
    writeFileSync(dest, bytes);
    const run = spawnSync('python3', ['-B', 'tools/props.py', dir, dest], { encoding: 'utf8' });
    assert.notEqual(run.status, 0);
    assert.match(run.stderr, /Unexpected SHA-256 for water_manhole_cover_1k.gltf/);
    assert.equal(sha(readFileSync(dest)), sha(bytes));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the shared pack preserves both cars and loads one bounded, indexed range per outdoor shape', () => {
  assert.equal(sha(bytes.subarray(0, 60468)), '9782338b517dadc567e240246b9d4dce191f00c127050c907a61c4319a062623');
  // The complete CAR1 + PRP1 pack from the parent, including every outdoor fixture.
  assert.equal(sha(bytes.subarray(0, 377918)), '030c060de934527049fce525c2f2092fb5f991ce35a3801b5d32e145e9976a7f');
  const ab = Uint8Array.from(bytes).buffer,
    verts = [],
    props = [];
  const cars = appendCityMeshes(ab, verts, props);
  assert.equal(cars.length, 14);
  assert.equal(props.length, Object.keys(PROP_RANGES).length + Object.keys(HOVER_RANGES).length);
  for (const [start, count] of props) {
    assert.ok(count > 0 && count % 3 === 0 && count / 3 <= 4000);
    for (let i = start * 6; i < (start + count) * 6; i += 6) {
      assert.ok(verts.slice(i, i + 3).every((v) => Math.abs(v) <= 0.501));
      assert.ok(Math.abs(Math.hypot(...verts.slice(i + 3, i + 6)) - 1) < 0.011);
    }
  }
  assert.throws(() => appendCityMeshes(ab.slice(0, -2), [], []), /Invalid mesh range/);
});

test('prop batching submits exactly the visible instance IDs across clipped and empty blocks', () => {
  const n = 5,
    range = new Uint32Array(n * n * 2);
  let next = 0;
  for (let b = 0; b < n * n; b++) {
    range[b * 2] = next;
    next += range[b * 2 + 1] = (b * 7) % 4;
  }
  for (const cull of [null, [220, 250, 0.8, 0.6], [300, 160, -0.82, 0.57]])
    for (const [lo, hi] of [
      [0, 4],
      [1, 3]
    ]) {
      const wanted = [],
        got = [],
        calls = [];
      for (let z = 0; z < n; z++)
        for (let x = lo; x <= hi; x++) {
          if (cull && (x * 100 + 50 - cull[0]) * cull[2] + (z * 100 + 50 - cull[1]) * cull[3] < -78) continue;
          const b = 2 * (z * n + x);
          for (let i = 0; i < range[b + 1]; i++) wanted.push(range[b] + i);
        }
      const result = drawPropRows(
        {
          draw(count, inst, first, offset) {
            assert.equal(count, 90);
            assert.equal(first, 75);
            calls.push(inst);
            for (let i = 0; i < inst; i++) got.push(offset + i);
          }
        },
        [75, 90],
        range,
        n,
        lo,
        hi,
        0,
        4,
        cull
      );
      assert.deepEqual(got, wanted);
      assert.deepEqual(result, [calls.length, wanted.length]);
      if (!cull && lo === 0) assert.equal(calls.length, 1);
    }
});

test('a deployed city uses all packed ranges; covers are flush and kerb fixtures still crush as a unit', () => {
  for (const key of Object.keys(PROP_RANGES)) assert.ok(w.shapes[SHAPE[key]].data.length, key);
  const holes = [...instances(w, SHAPE.MANHOLE)];
  assert.ok(holes.some(([x, , z]) => w.surf(x, z) === SURF.ROAD && !w.cell(x, z)));
  assert.ok(holes.every((h) => h[1] + h[5] / 2 < 0.008));
  assert.ok(w.blocks.some((b) => b.vents.some((v) => holes.some(([x, , z]) => x === v.x && z === v.z))));
  const fixtures = new Set(w.roadProps.values()),
    counts = new Map();
  for (const f of fixtures) {
    assert.ok(f.parts.length && f.cells.length);
    for (const [shape, block, index] of f.parts) {
      assert.ok(index >= 0 && index < w.shapes[shape].range[2 * block + 1]);
      if ([SHAPE.HYDRANT, SHAPE.KERB_CABINET].includes(shape)) {
        assert.equal(f.cells.length, 1);
        counts.set(shape, (counts.get(shape) || 0) + 1);
      }
    }
  }
  for (const s of [SHAPE.HYDRANT, SHAPE.KERB_CABINET]) assert.equal(counts.get(s), w.shapes[s].data.length / INST_FLOATS);
  const bins = new Set([...instances(w, SHAPE.TRASH_CAN)].map((p) => `${p[0]}:${p[2]}`));
  for (const [x, , z] of instances(w, SHAPE.HYDRANT)) assert.ok(!bins.has(`${x}:${z}`), 'bin must not swallow a hydrant');
  for (const [s, kind] of [
    [SHAPE.STREET_LAMP, 'metal'],
    [SHAPE.BENCH_SLATS, 'wood'],
    [SHAPE.TRASH_BAG, 'soft'],
    [SHAPE.BARRIER, 'masonry']
  ]) {
    for (const data of instances(w, s)) assert.equal(surfaceClass({ mat: data[3] & 15, sub: data[16], data, o: 0 }), kind);
  }
  assert.ok(w.blocks.some((b) => b.sparks?.length) && w.blocks.some((b) => b.drips?.length));
});

test('raid 23 draws one hover display entirely on its plaza base and offers no seat', () => {
  const [[x, y, z, , width, height, depth]] = instances(w, SHAPE.HOVER_HULL);
  assert.ok(w.places.some(p => p.kind === 'square' && p.x === x && p.z === z));
  assert.ok(y - height / 2 > 0.6 && Math.hypot(width, depth) / 2 < 2.2, 'the model clears and fits the stone base');
  for (const key of Object.keys(HOVER_RANGES)) {
    const parts = [...instances(w, SHAPE[key])];
    assert.equal(parts.length, 1, key);
    assert.deepEqual([...parts[0].slice(0, 3)], [x, y, z]);
    assert.deepEqual([...parts[0].slice(4, 7)], [width, height, depth]);
  }
  for (const [i, j] of footprint({ x, z, W: width, L: depth, yaw: 0 })) {
    const k = j * w.size + i;
    assert.equal(w.surf(i, j), SURF.PLAZA);
    assert.equal(w.grid[k], 2, 'ordinary plinth cover');
    assert.ok(!raid.carAt.has(k) && !raid.wreckCells.has(k) && !w.roadProps.has(k));
  }
  const visitor = new Raid({ world: template, seed: 23 });
  for (const [dx, dz] of [[2.7, 0], [-2.7, 0], [0, 2.7], [0, -2.7]]) {
    Object.assign(visitor.player, { x: x + dx, z: z + dz });
    assert.ok(w.circleFree(visitor.player.x, visitor.player.z, visitor.player.r));
    assert.equal(carInteract(visitor), null);
  }
  // Combined layout: opposite-diagonal stair cores and expanded tower lots, including
  // carriageways after traffic spawns. Hashes are taken from this merged world.
  assert.equal(sha(footGrid(w.grid)), '3310c2fb52387d0f3486dd7a20759dbec3ef3e5fea1759d494c9a13f710887b8');
  assert.equal(sha(JSON.stringify(template.vehicles)), '60271b6efcf541912ec7f1d384ca61224d5af0b55ba4f734bdbcc5b764a0d418');
});

test('tall outdoor supports and solid buildings retain a tactical cap; an overhead passage shelters the street only below it', () => {
  const caps = [...instances(w, SHAPE.CYL), ...instances(w, SHAPE.BOX)].filter(
    (p) => (p[3] & 15) === MAT.PLAIN && p[16] === SUB.CAP && Math.abs(p[1] + p[5] / 2 - 2.58) < 0.002
  );
  for (const [x, , z, , sx, sy] of instances(w, SHAPE.CYL)) {
    if ((sx === Math.fround(0.19) && sy === Math.fround(7.24)) || (sx === Math.fround(0.26) && sy === Math.fround(8.6)))
      assert.ok(caps.some((p) => p[0] === x && p[2] === z));
  }
  for (const b of w.buildings.filter((b) => b.kind === 'shell' && b.h > 2.6)) {
    const [x, z, X, Z] = b.foot;
    assert.ok(caps.some((p) => p[0] === (x + X) / 2 && p[2] === (z + Z) / 2 && p[4] > X - x - 0.2 && p[6] > Z - z - 0.2));
  }
  const span = [...instances(w, SHAPE.BOX)].find((p) => p[0] === 15.5 && p[2] === 234 && p[1] > 12 && p[1] < 20);
  assert.ok(span && span[1] - span[5] / 2 > 12);
  const cover = buildCover(w);
  assert.ok(shelterAt(cover, span[0], span[2]) > 0.55);
  assert.equal(shelterAt(cover, span[0], span[2], span[1] + 3), 0);
  assert.equal(w.floorAt(span[0], span[2]), 0);
});

test('street dressing leaves the mall front aisle clear and the perimeter wall blocked on every occupied storey', () => {
  assert.ok(template.towers.length);
  for (const t of template.towers) {
    const [x0, z0, x1] = t.foot;
    const cell = (L, u, v) => {
      const [x, z] = t.F.pt(u + 0.5, v + 0.5);
      return L.grid[(Math.floor(z) - z0) * (x1 - x0) + Math.floor(x) - x0];
    };
    for (const L of t.layers.slice(0, -1)) {
      assert.equal(cell(L, 0, 2), 1);
      for (let v = 1; v < t.void[1]; v++) assert.equal(cell(L, t.e0 + 1, v), 0);
    }
  }
});

// Captured from 57d0dba before the first dress edit. The entire occupancy grid
// is stronger than checking only carriageway cells; it includes cordons and car parks.
const baselines = [
  {
    seed: 7351,
    poi: 'e121d603f530a04db52325fbd0aa44996ae9ec77d156b28a3ad79999be3f7c2e',
    buildings: '61d4189bed4a994bf291eac374a9b1a588798e95365fd3314f38273c87400564',
    grid: '5280caa3772e04dd60641320c9eb8b77dc4c4ffa019fd3a3b3722914da8221c3',
    vehicles: '3259b52159e4d3027317eca52010721abd363f7a12e5746cd851e10f913efb7f',
    perches: '9a9f17710ff3d73dc6b72c10ae6707239c1f2d96f7df00d0eb448e7bf0b988a2',
    lighting: 236
  },
  {
    seed: 20261125,
    poi: 'b3553f4daa6e267b08c91e1c2d571c52a808abd9d620420bbe0975b0bc78b8db',
    buildings: '62d67b3c5c4e1b04caed5c02f16e51c499e6cd12470151e35a20f5cde6750013',
    grid: '1b911f79f3e44c8feb47e77a6241b932d1f12617cd123f109d73315924449960',
    vehicles: '4682e4375879d97b2cb36510188dca2bb4025436dfc6d8b03efc900518aed9b9',
    perches: 'f6b4a1ccec1761d20e3b780bec92b5d6b0fd3a8f529168b04f816d714d6169e6',
    lighting: 171
  }
];
for (const b of baselines)
  test(`seed ${b.seed}: dressing preserves layout, occupancy, traffic and lamp perches`, () => {
    const city = generateWorld(b.seed);
    assert.equal(sha(JSON.stringify(city.pois.map((p) => [p.type, p.x, p.z, p.storey]))), b.poi);
    assert.equal(sha(JSON.stringify(city.buildings)), b.buildings);
    assert.equal(sha(footGrid(city.grid)), b.grid);
    assert.equal(sha(JSON.stringify(city.vehicles)), b.vehicles);
    assert.equal(sha(JSON.stringify(city.perches)), b.perches);
    assert.equal(city.blocks.flatMap((b) => b.lights).filter((l) => l[3] === 25).length, b.lighting);
  });
