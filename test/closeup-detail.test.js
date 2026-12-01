import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateDistrict } from '../src/sim/world.js';
import { INST_FLOATS, MAT, SHAPE, SUB, SURF } from '../src/sim/emit.js';
import { kerbRuns } from '../src/sim/dress.js';
import { surfaceClass } from '../src/render/impacts.js';

const w = generateDistrict(3, 0, {});
const plain = (shape, keep) => {
  const d = w.shapes[shape].data, out = [];
  for (let i = 0; i < d.length; i += INST_FLOATS) {
    const o = { x: d[i], y: d[i + 1], z: d[i + 2], mat: (d[i + 3] - 16) & 15, sx: d[i + 4], sy: d[i + 5], sz: d[i + 6], sub: d[i + 16] };
    if (o.mat === MAT.PLAIN && keep(o)) out.push(o);
  }
  return out;
};

test('kerbs are dressed granite, and every run ends in a stone ramped down to the pavement', () => {
  const kerbs = plain(SHAPE.BOX, (o) => o.sub === SUB.STONE && Math.abs(o.y - 0.07) < 1e-4 && Math.abs(o.sy - 0.14) < 1e-4 && Math.abs(Math.min(o.sx, o.sz) - 0.24) < 1e-4);
  assert.ok(kerbs.length > 100, 'a district has its kerbs');
  // No kerb is left as a plaster plank.
  assert.equal(plain(SHAPE.BOX, (o) => o.sub === SUB.WALL && Math.abs(o.sy - 0.14) < 1e-4 && Math.abs(Math.min(o.sx, o.sz) - 0.24) < 1e-4 && Math.abs(o.y - 0.07) < 1e-4).length, 0);
  const ends = plain(SHAPE.WEDGE, (o) => o.sub === SUB.STONE);
  assert.equal(ends.length, kerbs.length * 2);
  for (const k of kerbs.slice(0, 40)) {
    const alongX = k.sx > k.sz, half = (alongX ? k.sx : k.sz) / 2;
    for (const dir of [-1, 1]) {
      const ex = alongX ? k.x + dir * (half + 0.45) : k.x, ez = alongX ? k.z : k.z + dir * (half + 0.45);
      assert.ok(ends.some((e) => Math.hypot(e.x - ex, e.z - ez) < 0.02 && Math.abs(e.sz - 0.9) < 1e-4), 'a ramp stone at each end of the run');
    }
  }
});

test('kerbs drop to a flush stone across every zebra crossing, ramped down to it and up again', () => {
  const kerbs = plain(SHAPE.BOX, (o) => o.sub === SUB.STONE && Math.abs(o.y - 0.07) < 1e-4 && Math.abs(o.sy - 0.14) < 1e-4 && Math.abs(Math.min(o.sx, o.sz) - 0.24) < 1e-4);
  const drops = plain(SHAPE.BOX, (o) => o.sub === SUB.STONE && Math.abs(o.sy - 0.03) < 1e-4 && Math.abs(Math.min(o.sx, o.sz) - 0.24) < 1e-4);
  assert.ok(drops.length > 50, 'a district has dropped kerbs');
  const zebra = (x, z) => { const s = w.surface[Math.floor(z) * w.size + Math.floor(x)]; return s === SURF.XWALK_X || s === SURF.XWALK_Z; };
  let crossed = 0, dropped = 0;
  for (const k of kerbs) {
    const alongX = k.sx > k.sz, L = alongX ? k.sx : k.sz;
    for (let t = -L / 2 + 0.25; t < L / 2; t += 0.5) {
      const x = alongX ? k.x + t : k.x, z = alongX ? k.z : k.z + t;
      if ([-0.7, 0.7].some((o) => zebra(alongX ? x : x + o, alongX ? z + o : z))) crossed++;
    }
  }
  for (const k of drops) {
    const alongX = k.sx > k.sz;
    if ([-0.7, 0.7].some((o) => zebra(alongX ? k.x : k.x + o, alongX ? k.z + o : k.z))) dropped++;
  }
  assert.equal(crossed, 0, 'no full-height kerb runs across a crossing');
  assert.equal(dropped, drops.length, 'every dropped stretch lies at a crossing');
  // The split itself: a crossing in the middle of a run gives a run, a drop and a run, with
  // room for the 0.9 m ramp stones between.
  const fake = { surf: (x) => (x >= 40 && x < 43 ? SURF.XWALK_X : SURF.ROAD) };
  const runs = kerbRuns(fake, (t, o) => [t, o], 10, 80, 0);
  assert.deepEqual(runs.map((r) => r[2]), [false, true, false]);
  assert.ok(Math.abs(runs[0][1] - (39.7 - 0.9)) < 1e-9 && Math.abs(runs[1][0] - 39.7) < 1e-9 && Math.abs(runs[1][1] - 43.3) < 1e-9 && Math.abs(runs[2][0] - 44.2) < 1e-9);
  // A crossing at the very end of a run leaves no stub of kerb beyond it.
  assert.deepEqual(kerbRuns({ surf: (x) => (x >= 10 && x < 13 ? SURF.XWALK_X : SURF.ROAD) }, (t, o) => [t, o], 10.5, 30, 0).map((r) => r[2]), [true, false]);
});

test('the frontage plinth is the sill of the shop windows, and the cornice stands over a bed course', () => {
  // The facade shader opens its shop windows from 0.08 of a 3.3 m storey (impacts.js finds glass there too).
  const plinths = plain(SHAPE.BOX, (o) => o.sub === SUB.STONE && Math.abs(o.y - 0.132) < 1e-4);
  assert.ok(plinths.length > 20);
  for (const p of plinths) assert.ok(Math.abs(p.y + p.sy / 2 - 0.08 * 3.3) < 1e-4);
  const cornices = plain(SHAPE.BOX, (o) => o.sub === SUB.STONE && Math.abs(o.y - 3.36) < 1e-4);
  const beds = plain(SHAPE.BOX, (o) => o.sub === SUB.STONE && Math.abs(o.y - 3.26) < 1e-4);
  assert.ok(cornices.length > 10);
  assert.equal(beds.length, cornices.length);
  for (const b of beds) assert.ok(Math.abs(b.y + b.sy / 2 - 3.29) < 1e-4, 'the bed course meets the cornice\'s underside');
});

test('a round striking dressed stone finds masonry', () => {
  assert.equal(surfaceClass({ mat: MAT.PLAIN, sub: SUB.STONE }, 0, 0.1, 0), 'masonry');
});
