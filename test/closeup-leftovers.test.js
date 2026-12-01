import assert from 'node:assert/strict';
import { test } from 'node:test';
import { basicShapes } from '../src/render/gpu.js';
import { BOX_VERTS, CYL_RANGE, boxShader } from '../src/render/shaders.js';
import { generateDistrict } from '../src/sim/world.js';
import { INST_FLOATS, MAT, SHAPE, SUB } from '../src/sim/emit.js';

test('the shader tells the box and the cylinder by their vertex ranges in the mesh buffer', () => {
  const { ranges } = basicShapes();
  assert.deepEqual(ranges[SHAPE.BOX], [0, BOX_VERTS]);
  assert.deepEqual(ranges[SHAPE.CYL], CYL_RANGE);
  assert.ok(boxShader.includes(`vi >= ${CYL_RANGE[0]}u && vi < ${CYL_RANGE[0] + CYL_RANGE[1]}u`));
});

test('door leaves and their frames are tagged for the shader', () => {
  const w = generateDistrict(3, 0, {});
  const d = w.shapes[SHAPE.BOX].data, leaves = [], frames = [], glazed = [];
  for (let i = 0; i < d.length; i += INST_FLOATS) {
    const mat = (d[i + 3] | 0) & 15, sub = d[i + 16], p1 = d[i + 17];
    if (mat === MAT.PLAIN && sub === SUB.METAL && p1 === 1) leaves.push([d[i + 4], d[i + 5]]);
    if (mat === MAT.PLAIN && sub === SUB.METAL && p1 === 2) frames.push([d[i + 4], d[i + 5]]);
    if (mat === MAT.GLOSS && p1 === 1) glazed.push([d[i + 4], d[i + 5]]);
  }
  assert.ok(leaves.length > 5 && glazed.length > 5);
  assert.equal(frames.length, leaves.length + glazed.length / 2, 'one frame to each service door and each pair of glazed leaves');
  for (const [sx, sy] of leaves) assert.ok(Math.abs(sx - 1.02) < 1e-4 && Math.abs(sy - 2.2) < 1e-4);
});

test('the parapet, the shutter box and street-metal wear are drawn', () => {
  for (const s of ['// Parapet: a cornice at the roof line', 'A rolled shutter hangs from a steel box', "The parapet's coping runs round the roof's edge", 'Street metal of every shape', "A cylinder's rims"]) assert.ok(boxShader.includes(s), s);
});
