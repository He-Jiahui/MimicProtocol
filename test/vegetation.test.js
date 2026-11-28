import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { FOLIAGE_PATHS, TEXTURE_PATHS } from '../src/render/assets.js';
import { CARD, TREE_VERTS, UNDER_VERTS, VegetationPass, foliageLit, foliageShadow } from '../src/render/vegetation.js';
import { generateDistrict, generateWorld, INST_FLOATS, SHAPE, SURF } from '../src/sim/world.js';
import { MAT, SUB } from '../src/sim/emit.js';
import { finishPlanting, PATCH_CELL, PATCH_FLOATS, PLANT } from '../src/sim/planting.js';
import { storeyGeometry } from '../src/sim/towers.js';
import { Raid } from '../src/sim/raid.js';

const city = generateWorld(20261125);
const patches = (w) => {
  const d = w.planting.data;
  return Array.from({ length: d.length / PATCH_FLOATS }, (_, i) => d.subarray(i * PATCH_FLOATS, (i + 1) * PATCH_FLOATS));
};

test('the packaged plant cards are WebPs with opacity; both ground pairs are loadable', async () => {
  const files = [...FOLIAGE_PATHS, ...TEXTURE_PATHS.filter((p) => /park-floor|planting-soil/.test(p))];
  assert.equal(files.length, 13);
  // One layer per card the shader names: two trees, their crowns, the shrub and its top, tuft, blades and the tuft's top.
  assert.deepEqual(FOLIAGE_PATHS.map((p) => p.match(/([\w-]+)\.webp$/)[1]), ['tree-a', 'tree-b', 'crown-a', 'crown-b', 'shrub', 'shrub-top', 'tuft', 'blades', 'tuft-top']);
  assert.deepEqual(CARD, { TREE: 0, CROWN: 2, SHRUB: 4, SHRUB_TOP: 5, TUFT: 6, BLADES: 7, TUFT_TOP: 8 });
  for (const path of files) {
    assert.ok(TEXTURE_PATHS.includes(path));
    const bytes = await readFile(new URL(`../${path}`, import.meta.url));
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, 'complete RIFF payload');
    if (FOLIAGE_PATHS.includes(path)) {
      assert.equal(bytes.toString('ascii', 12, 16), 'VP8X');
      assert.ok(bytes[20] & 16, 'source opacity survived baking');
      assert.equal(bytes.readUIntLE(24, 3) + 1, 1024);
      assert.equal(bytes.readUIntLE(27, 3) + 1, 1024);
    }
  }
});

test('a district raid has whole-tree billboards, rooted courtyard planting and bounded card batches', () => {
  const raid = new Raid({ world: city, seed: 28181, mode: 'raid' });
  const { n, starts, data } = raid.world.planting,
    all = patches(city);
  assert.equal(starts.at(-1) * PATCH_FLOATS, data.length);
  // A tree is one card, not bark cylinders under leaf sprays: no bark limb is left in the district.
  const cylinders = city.shapes[SHAPE.CYL].data;
  for (let i = 0; i < cylinders.length; i += INST_FLOATS) assert.notEqual(cylinders[i + 16], SUB.BARK);
  const trees = all.filter((p) => p[6] === PLANT.TREE);
  assert.ok(trees.length > 200 && trees.length === city.treeCrowns.length);
  for (const [x, y, z, , width, height, , tone, sway, card] of trees) {
    assert.ok(card === 0 || card === 1);
    assert.ok(Math.abs(width / height - [0.705, 0.952][card]) < 1e-3, 'the card keeps the proportions of its photograph');
    assert.ok(height > 2.2 && height < 6.6 && tone > 0.8 && tone < 1.2 && sway === 1);
    assert.ok(Math.abs(y - city.floorAt(x, z)) < 0.6, 'rooted on the ground or a planter');
  }
  assert.ok(trees.some((p) => p[9] === 0) && trees.some((p) => p[9] === 1), 'slender and broad trees both grow');
  const park = trees.filter(([x, , z]) => city.surf(x, z) === SURF.GRASS),
    paved = trees.filter(([, y]) => Math.abs(y - 0.03) < 1e-4); // street and lot trees stand in a bed in the paving
  assert.ok(park.filter((p) => p[9] === 1).length > park.length / 2, 'parks are mostly broad trees');
  assert.ok(paved.length > 20 && paved.every((p) => p[9] === 0), 'paving keeps the slender tree');
  assert.ok(all.some((p) => p[6] === PLANT.SHRUB));
  assert.ok(all.some((p) => p[6] !== PLANT.TREE && p[8] < 0.5), 'plants indoors are out of the wind');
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
      assert.equal(Math.floor(z / PATCH_CELL) * n + Math.floor(x / PATCH_CELL) + (kind === PLANT.TREE ? 0 : n * n), i);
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
  assert.ok(draws.every(([vertices, length, , first]) => vertices === (first < starts[n*n] ? TREE_VERTS : UNDER_VERTS) && length > 0 && first + length <= all.length));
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

test('no cone or ball of foliage is left in any district; crops, reeds and hedges are plant cards', () => {
  const kinds = new Set();
  for (const seed of [1, 2, 5, 7, 9]) {
    const w = generateDistrict(seed);
    for (const shape of [SHAPE.CONE, SHAPE.SPHERE, SHAPE.BOX]) {
      const d = w.shapes[shape].data;
      for (let i = 0; i < d.length; i += INST_FLOATS) assert.notEqual(d[i + 3] & 15, MAT.FOLIAGE, `${w.preset} ${seed}: shape ${shape}`);
    }
    const all = patches(w);
    for (const place of w.places.filter((p) => p.foot)) {
      const [x0, z0, x1, z1] = place.foot,
        inside = all.filter(([x, , z]) => x >= x0 && x < x1 && z >= z0 && z < z1);
      kinds.add(place.kind);
      // Allotment beds, the glasshouse benches, the alder groves and the reed pond are all planted.
      if (['plots', 'glass', 'grove', 'boards'].includes(place.kind)) assert.ok(inside.length > 12, `${place.kind} in ${seed}: ${inside.length}`);
      if (place.kind === 'grove') assert.ok(inside.some((p) => p[6] === PLANT.TREE) && inside.some((p) => p[6] === PLANT.SHRUB));
      if (place.kind === 'boards') assert.ok(inside.some((p) => p[6] === PLANT.GRASS && p[1] < -0.5 && p[5] > 1.2), 'reeds stand in the water');
      if (place.kind === 'glass') assert.ok(inside.some((p) => p[8] < 0.5), 'bench plants are indoors');
    }
    for (const p of all) assert.ok(p.every(Number.isFinite) && p[4] > 0 && p[5] > 0 && p[7] > 0.5 && p[7] < 1.5 && p[8] >= 0 && p[8] <= 1);
  }
  for (const kind of ['plots', 'glass', 'grove', 'boards', 'court']) assert.ok(kinds.has(kind), kind);
});

test('a mall tower storey carries its planters as understory patches, never in the district batch', () => {
  const w = generateDistrict(3),
    tower = w.towers[0],
    [x0, z0, x1, z1] = tower.foot;
  let planters = 0;
  for (let k = 0; k <= 3; k++) {
    const { plants } = storeyGeometry(w, tower, k);
    assert.equal(plants.length % PATCH_FLOATS, 0);
    for (let i = 0; i < plants.length; i += PATCH_FLOATS) {
      const [x, y, z, , , , kind, , sway] = plants.subarray(i, i + PATCH_FLOATS);
      assert.ok(x >= x0 && x < x1 && z >= z0 && z < z1 && kind === PLANT.SHRUB && sway < 0.5);
      assert.ok(Math.abs(y - (k * 5 + 0.6)) < 1e-4, 'on the planter of its own storey');
      planters++;
    }
  }
  assert.ok(planters > 2);
  for (const [x, y, z] of patches(w)) assert.ok(!(x >= x0 && x < x1 && z >= z0 && z < z1 && y > 4), 'upper storeys stay out of the static batch');
  // The pass draws the loaded storey and the one under it with the understory vertex count.
  const draws = [],
    pass = { setPipeline() {}, setBindGroup() {}, setVertexBuffer() {}, draw: (...args) => draws.push(args) };
  const geo = new Map([[0, {}], [1, {}]]),
    held = new Map([[geo.get(0), { buffer: {}, n: 1 }], [geo.get(1), { buffer: {}, n: 4 }]]);
  const out = VegetationPass.prototype.draw.call({ storeys: held }, pass, 0, 0, false, false, null, { stacks: [{ layer: 1, geo }] });
  assert.deepEqual(draws, [[UNDER_VERTS, 1], [UNDER_VERTS, 4]]);
  assert.deepEqual(out, [2, 5]);
});

test('both plant shaders bow every card in the same wind and face tree cards to their viewer', () => {
  for (const code of [foliageLit, foliageShadow]) {
    assert.ok(code.includes('fn windAt(') && code.includes('fn treeVertex(') && code.includes('fn understoryVertex('));
    assert.ok(/@location\(2\) air:vec4f/.test(code), 'wind exposure and card variant reach the vertex stage');
  }
  assert.ok(foliageLit.includes('G.camFwd.xz') && foliageShadow.includes('G.lightDir.xz'));
  // The shadow fragment stage has no globals: the clock reaches it through the card itself.
  assert.ok(!/G\./.test(foliageShadow.slice(foliageShadow.lastIndexOf('@fragment'))));
  assert.equal(TREE_VERTS, 228);
  assert.equal(UNDER_VERTS, 96);
});
