import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FURNITURE_PATH, appendFurniture } from '../src/render/packed-mesh.js';
import { FURNITURE_TAGS, INST_FLOATS, SHAPE } from '../src/sim/emit.js';
import { gridOf, onFlight, present, storeyGeometry } from '../src/sim/towers.js';
import { Raid } from '../src/sim/raid.js';
import { updateStacks } from '../src/sim/stacks.js';
import { generateDistrict } from '../src/sim/world.js';

const shape = tag => SHAPE[`FURN_${tag}`];
test('furniture ranges decode in static shape order with bounded triangles and unit normals', () => {
  const bytes = Uint8Array.from(readFileSync(new URL('../' + FURNITURE_PATH, import.meta.url))).buffer;
  const vertices = [], ranges = [];
  appendFurniture(bytes, vertices, ranges);
  assert.equal(ranges.length, FURNITURE_TAGS.length);
  for (const [i, [start, count]] of ranges.entries()) {
    assert.equal(shape(FURNITURE_TAGS[i]), shape(FURNITURE_TAGS[0]) + i);
    assert.ok(count > 0 && count <= 1000 * 3 && count % 3 === 0);
    for (let n = start * 6; n < (start + count) * 6; n += 6) {
      assert.ok(vertices.slice(n, n + 3).every(x => Math.abs(x) <= .5001));
      assert.ok(Math.abs(Math.hypot(...vertices.slice(n + 3, n + 6)) - 1) < .011);
    }
  }
  assert.throws(() => appendFurniture(bytes.slice(0, -1), [], []), /Invalid mesh range/);
});

test('seeded storeys instance the full furniture pack inside their own fixture footprints', () => {
  const seen = new Set(), kinds = new Set();
  // Includes both twins and every lot rotation (seed 1 reaches the city on its second leg).
  for (const [seed, step] of [[3, 0], [4, 0], [1, 1]]) {
    const world = generateDistrict(seed, step);
    for (const tag of FURNITURE_TAGS) assert.equal(world.shapes[shape(tag)].data.length, 0, 'no furniture in the permanent shell');
    for (const t of world.towers) {
      const [x0, z0, x1] = t.foot;
      for (const L of t.layers) {
        const geo = storeyGeometry(world, t, L.k);
        for (const tag of FURNITURE_TAGS) {
          const rows = geo.shapes[shape(tag)];
          if (!rows.length) continue;
          seen.add(tag); kinds.add(L.kind);
          for (let i = 0; i < rows.length; i += INST_FLOATS) {
            const [x, y, z, , w, h, d] = rows.subarray(i, i + 7), bottom = y - h / 2 - L.y;
            assert.ok(bottom >= -.001 && bottom + h < 4.66);
            const rotated = Math.abs(Math.abs(rows[i + 9]) - Math.SQRT1_2) < .001;
            const rx = (rotated ? d : w) / 2, rz = (rotated ? w : d) / 2;
            for (let cz = Math.floor(z - rz + .0001); cz < Math.ceil(z + rz - .0001); cz++) {
              for (let cx = Math.floor(x - rx + .0001); cx < Math.ceil(x + rx - .0001); cx++) {
                const X = cx + .5, Z = cz + .5, [u, v] = t.local(X, Z);
                const where = `${seed}/${t.name}/${L.k} ${tag} at ${u},${v}`;
                assert.ok(u >= 0 && v >= 0 && u < t.W && v < t.D, where);
                assert.ok(!onFlight(t, L.k, X, Z) && !onFlight(t, L.k - 1, X, Z), where);
                if (L.kind === 'gallery') {
                  const [a,b,c,e] = t.void;
                  assert.ok(u < a || v < b || u >= c || v >= e - (L.rooms.length ? 3 : 0), where);
                }
                if (bottom < 2) {
                  assert.equal(L.grid[(cz - z0) * (x1 - x0) + cx - x0], 2, `walkable cell or wall: ${where}`);
                  assert.ok(!L.pois.some(p => Math.floor(p.x) === cx && Math.floor(p.z) === cz), where);
                  assert.ok(!L.containers.some(p => Math.floor(p.x) === cx && Math.floor(p.z) === cz), where);
                }
              }
            }
          }
        }
        if (L.rooms.length) assert.ok(geo.shapes[shape('RCK3')].length && geo.shapes[shape('BOXX')].length);
      }
    }
  }
  assert.deepEqual(seen, new Set(FURNITURE_TAGS));
  assert.deepEqual(kinds, new Set(['concourse', 'gallery', 'suite', 'skylobby']));
});

test('returning to the sky lobby restores the same furniture, grid and express landing', () => {
  const raid = new Raid({ world: generateDistrict(3), seed: 3, mode: 'sandbox' });
  const w = raid.world, t = w.towers.find(t => t.roost), stack = w.stacks[t.id];
  const visit = k => {
    Object.assign(raid.player, t.layers[k].anchor, { fy: t.layers[k].y });
    updateStacks(raid);
    assert.equal(stack.layer, k);
    assert.deepEqual(gridOf(w, t), t.layers[k].grid);
    return stack.geo.get(k);
  };
  const original = visit(t.mid), plate = t.layers[t.mid].pois.find(p => p.express);
  assert.ok(present(w, plate) && w.cell(plate.x, plate.z) === 0);
  assert.ok(original.shapes[shape('ARMS')].length);
  visit(0);
  assert.ok(!present(w, plate) && !stack.geo.has(t.mid));
  const returned = visit(t.mid);
  assert.notEqual(returned, original);
  for (const tag of FURNITURE_TAGS) assert.deepEqual(returned.shapes[shape(tag)], original.shapes[shape(tag)]);
  assert.ok(present(w, plate));
});
