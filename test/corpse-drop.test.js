import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from '../src/render/scene.js';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';

test('airborne kill models fall from their own height, rest on the terrace and expire after contact', () => {
  const world = generateWorld(7, { annex: true });
  world.setFloor(90, 90, 99, 99, 4);
  const raid = new Raid({ mode: 'sandbox', world, seed: 7 });
  const scene = new Scene({ globals: new Float32Array(8192), post: new Float32Array(64), opts: {}, height: 720 });
  scene.bindRaid(raid);
  for (const [i, kind] of ['shrike', 'bellows', 'sac'].entries()) {
    const x = 92 + i, z = 92, y = i === 2 ? 28 : 12;
    scene.handleEvents([{ t: 'kill', x, z, y, body: { id: i + 1, kind, ay: y, face: 0 } }]);
  }
  const roots = new Map(), begin = scene.begin.bind(scene);
  scene.begin = (x, z, face, lift = 0, ...args) => {
    if (z === 92 && x >= 92 && x <= 94) roots.set(x, scene.by + lift);
    return begin(x, z, face, lift, ...args);
  };
  const frame = dt => scene.build(raid, { aimX: 92, aimZ: 92 }, dt, 16 / 9);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} vs ${b}`);
  for (const [dt, t] of [[0, 0], [0.25, 0.25], [0, 0.25], [0.25, 0.5]]) {
    frame(dt);
    for (const [x, y] of [[92, 12], [93, 12], [94, 28]]) near(roots.get(x), y - 9.8 * t * t);
  }
  frame(0.52);
  near(scene.ghosts[0].e.ay, 4); near(roots.get(93), 4);
  frame(0.25);
  assert.deepEqual(scene.ghosts.map(g => g.e.kind), ['sac']);
  frame(0.31); near(roots.get(94), 4);
  frame(0.12); assert.equal(scene.ghosts.length, 0);
});
