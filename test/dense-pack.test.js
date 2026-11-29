import test from 'node:test';
import assert from 'node:assert/strict';
import { denseLayout, dims, fitsAt, mark, packAll } from '../src/sim/pack.js';

// The existing small drone-bay solver is an independent, exhaustive feasibility oracle.
// Check optimal bounding area and the fewer-rows tie break, not a prescribed layout.
test('dense layouts match exhaustive small-bay geometry for all four cargo footprints', () => {
  const shapes = ['Medical Crate', 'Sensor Array', 'Optics Bundle', 'Power Cell'];
  for (const [w, h] of [[2, 3], [3, 3], [4, 3], [3, 4]]) {
    for (let mix = 0; mix < 81; mix++) {
      const items = shapes.flatMap((name, i) => Array.from({ length: Math.floor(mix / 3 ** i) % 3 }, () => ({ name })));
      if (!items.length) continue;
      let best = null;
      for (let height = 1; height <= h; height++) for (let width = 1; width <= w; width++) {
        const area = width * height;
        if ((!best || area < best.area) && packAll(width, height, items)) best = { area, height };
      }
      const pack = { w, h }, places = denseLayout(pack, items);
      assert.equal(!!places, !!best, `${w}x${h} mix ${mix}`);
      if (!places) continue;
      const occupied = new Uint8Array(w * h);
      let right = 0, bottom = 0;
      places.forEach((at, i) => {
        assert.ok(fitsAt(pack, occupied, items[i], at.x, at.y, at.r));
        mark(pack, occupied, items[i], at);
        const [pw, ph] = dims(items[i], at.r);
        right = Math.max(right, at.x + pw); bottom = Math.max(bottom, at.y + ph);
      });
      assert.deepEqual({ area: right * bottom, height: bottom }, best);
    }
  }
});
