import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bakeCanyon, heightField } from '../src/render/openness.js';
import { LANTERN } from '../src/render/lantern.js';
import { LANTERN as SCENE_LANTERN } from '../src/render/scene.js';
import { generateDistrict } from '../src/sim/world.js';
import { INST_FLOATS, MAT } from '../src/sim/emit.js';
import { boxShader, groundShader, plantShader } from '../src/render/shaders.js';

// A bare world: building masses as facade boxes (x, z, w, d, h, yaw).
function world(boxes, size = 200) {
  const data = new Float32Array(boxes.length * INST_FLOATS);
  boxes.forEach(([x, z, w, d, h, yaw = 0], i) => {
    const o = i * INST_FLOATS;
    data.set([x, h / 2, z, MAT.FACADE + 16, w, h, d, 0, 0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], o);
  });
  return { size, hasHeight: false, shapes: [{ data }] };
}
const read = (b, x, z) => { const k = (Math.floor(z / b.cell) * b.size + Math.floor(x / b.cell)) * 4; return { sky: b.data[k] / 255, top: b.data[k + 1] - 16, rise: b.data[k + 2], ref: b.data[k + 3] - 16 }; };

test('the Lantern is one direction for the scene and the bake', () => assert.equal(LANTERN, SCENE_LANTERN));

test('building masses become a height field, turned boxes included', () => {
  const { H, N } = heightField(world([[50, 50, 20, 10, 30], [150, 150, 20, 4, 12, Math.PI / 4]]), 2);
  assert.equal(N, 100);
  assert.equal(H[25 * N + 25], 30);
  assert.equal(H[25 * N + 31], -Infinity, 'outside the box');
  assert.equal(H[75 * N + 75], 12, 'the turned box covers its centre');
  // A quarter turn's half about y swings the long side from +x toward -z.
  assert.equal(H[71 * N + 78], 12, 'and its long side lies on the diagonal');
  assert.equal(H[79 * N + 79], -Infinity);
});

test('a tower shades the street away from the Lantern, to the height its shadow reaches', () => {
  const b = bakeCanyon(world([[100, 100, 20, 20, 40]]), LANTERN);
  const lh = Math.hypot(LANTERN[0], LANTERN[2]), dx = -LANTERN[0] / lh, dz = -LANTERN[2] / lh, tan = LANTERN[1] / lh;
  // 20 m out from the tower's centre on its far side from the Lantern: shaded below ~ 40 - d tan.
  const lee = read(b, 100 + dx * 20, 100 + dz * 20), lit = read(b, 100 - dx * 20, 100 - dz * 20);
  assert.ok(lee.top > 0 && lee.top < 40, JSON.stringify(lee));
  assert.ok(lit.top < 0, JSON.stringify(lit));
  // 45 m out the march meets the tower's near face some 35 m away: a shadow only a few metres high.
  const far = read(b, 100 + dx * 45, 100 + dz * 45).top;
  assert.ok(far >= 40 - 37 * tan - 2 && far <= 40 - 31 * tan + 2, String(far));
  // The roof is the reference height there, and it is open and lit.
  const roof = read(b, 100, 100);
  assert.equal(roof.ref, 40);
  assert.ok(roof.top < 40 && roof.sky > 0.95);
});

test('the bottom of a canyon sees less sky than an open square', () => {
  const b = bakeCanyon(world([[90, 100, 10, 120, 50], [110, 100, 10, 120, 50]], 500), LANTERN);
  const deep = read(b, 100, 100), open = read(b, 400, 400);
  assert.ok(open.sky > 0.95);
  assert.ok(deep.sky < 0.6, JSON.stringify(deep));
  assert.ok(deep.rise > 20, 'the skyline round it stands well above the street');
});

test('a district bakes quickly into a compact map that the lit shaders read', () => {
  const w = generateDistrict(3, 0, {});
  const t0 = performance.now(), b = bakeCanyon(w, LANTERN), ms = performance.now() - t0;
  assert.equal(b.size * b.cell >= w.size, true);
  assert.equal(b.data.length, b.size * b.size * 4);
  assert.ok(ms < 1500, String(ms));
  for (const s of [boxShader, groundShader, plantShader]) assert.ok(s.includes('let cv = canyon(wpos, n);'));
  assert.ok(boxShader.includes('let sh = min(baked, mix(1.0, shadow(wpos + keyLift, n), shadowReach(wpos)));'));
});
