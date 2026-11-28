import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { FOLIAGE_PATHS, TEXTURE_PATHS } from '../src/render/assets.js';
import { VegetationPass } from '../src/render/vegetation.js';
import { generateWorld, INST_FLOATS, SHAPE, SURF } from '../src/sim/world.js';
import { SUB } from '../src/sim/emit.js';
import { finishPlanting, PATCH_CELL, PATCH_FLOATS, PLANT } from '../src/sim/planting.js';
import { Raid } from '../src/sim/raid.js';

const city = generateWorld(20261125);
const patches = (w) => {
  const d = w.planting.data;
  return Array.from({ length: d.length / PATCH_FLOATS }, (_, i) => d.subarray(i * PATCH_FLOATS, (i + 1) * PATCH_FLOATS));
};

test('the packaged plant cards are WebPs with opacity; both ground pairs are loadable', async () => {
  const files = [...FOLIAGE_PATHS, ...TEXTURE_PATHS.filter((p) => /park-floor|planting-soil/.test(p))];
  assert.equal(files.length, 7);
  for (const path of files) {
    assert.ok(TEXTURE_PATHS.includes(path));
    const bytes = await readFile(new URL(`../${path}`, import.meta.url));
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, 'complete RIFF payload');
    if (FOLIAGE_PATHS.includes(path)) {
      assert.equal(bytes.toString('ascii', 12, 16), 'VP8X');
      assert.ok(bytes[20] & 16, 'source opacity survived baking');
      assert.equal(bytes.readUIntLE(24, 3) + 1, 384);
      assert.equal(bytes.readUIntLE(27, 3) + 1, 384);
    }
  }
});

test('a district raid has solid forked trees, rooted courtyard planting and bounded card batches', () => {
  const raid = new Raid({ world: city, seed: 28181, mode: 'raid' });
  const { n, starts, data } = raid.world.planting,
    all = patches(city);
  assert.equal(starts.at(-1) * PATCH_FLOATS, data.length);
  const cylinders = city.shapes[SHAPE.CYL].data,
    roots = [],
    branches = [];
  for (let i = 0; i < cylinders.length; i += INST_FLOATS)
    if (cylinders[i + 16] === SUB.BARK) {
      if (cylinders[i + 4] > 0.28) roots.push(i);
      if (Math.hypot(cylinders[i + 8], cylinders[i + 10]) > 0.2) branches.push(i);
    }
  assert.ok(roots.length > 20 && branches.length > roots.length);
  assert.ok(all.some((p) => p[6] === PLANT.SHRUB));
  const [x0, z0, x1, z1] = city.scenes.find((s) => s.kind === 'laundry').court;
  assert.ok(
    all.some(
      ([x, y, z, , , , kind]) =>
        kind === PLANT.GRASS &&
        x > x0 &&
        x < x1 &&
        z > z0 &&
        z < z1 &&
        city.floorAt(x, z) < 0 &&
        Math.abs(y - city.floorAt(x, z) - 0.05) < 1e-4
    ),
    'grass sits on the sunken tree bed'
  );
  for (let i = 0; i < starts.length - 1; i++) {
    for (let j = starts[i]; j < starts[i + 1]; j++) {
      const p = all[j],
        [x, , z, , width, height, kind] = p;
      assert.ok(p.every(Number.isFinite) && x >= 0 && x < city.size && z >= 0 && z < city.size && width > 0 && height > 0);
      assert.equal(Math.floor(z / PATCH_CELL) * n + Math.floor(x / PATCH_CELL) + (kind === PLANT.LEAF ? 0 : n * n), i);
      assert.notEqual(city.surf(x, z), SURF.WATER);
      if (kind === PLANT.GRASS)
        for (const pond of city.parkPonds || []) {
          assert.ok(Math.hypot(x - pond.x, z - pond.z) > pond.r, 'pond stones and water stay bare');
        }
    }
  }
  const draws = [],
    pass = {
      setPipeline() {},
      setBindGroup() {},
      setVertexBuffer() {},
      draw(...args) {
        draws.push(args);
      },
    };
  const [, count] = VegetationPass.prototype.draw.call({ buffer: {}, planting: city.planting }, pass, 85, 449);
  assert.ok(count > 100 && count < all.length && draws.length <= 2 * n, 'nearby rows share draws');
  assert.ok(draws.every(([vertices, length, , first]) => vertices === (first < starts[n*n] ? 18 : 12) && length > 0 && first + length <= all.length));
});

test('wild tufts respect the whole footprint across paths, water, obstacles and floor steps', () => {
  const w = {
    seed: 181,
    size: 60,
    surf(x, z) {
      return x < 12 ? SURF.ROAD : x >= 49 ? SURF.WATER : z >= 29 && z < 31 ? SURF.ALLEY : SURF.GRASS;
    },
    cell(x, z) {
      return z >= 47 && x < 30 ? 2 : 0;
    },
    floorAt(x) {
      return x < 30 ? -2 : 3;
    },
    parkPonds: [{ x: 23, z: 18, r: 4 }],
  };
  finishPlanting(w);
  const all = patches(w);
  assert.ok(all.length > 50 && all.some((p) => p[1] === -2) && all.some((p) => p[1] === 3));
  for (const [x, y, z, , width, , kind] of all) {
    assert.equal(kind, PLANT.GRASS);
    // Farthest corner from the patch axis at any yaw, including the upper cant.
    const r = width * Math.hypot(0.5, 0.32);
    for (let iz = Math.floor(z - r); iz <= z + r; iz++)
      for (let ix = Math.floor(x - r); ix <= x + r; ix++) {
        assert.equal(w.surf(ix, iz), SURF.GRASS);
        assert.equal(w.cell(ix, iz), 0);
        assert.equal(w.floorAt(ix, iz), y);
      }
    assert.ok(Math.hypot(x - 23, z - 18) > 4 + r);
  }
  const first = w.planting.data;
  finishPlanting(w);
  assert.deepEqual(w.planting.data, first);
});
