import assert from 'node:assert/strict';
import test from 'node:test';
import { launchSpark, advanceSpark } from '../src/sim/seam-sparks.js';

const emitter = { id: 17, x: 0, fy: 0, z: 0, share: 1 };
const launch = () => launchSpark(emitter, Math.PI / 2, 0.2);
const close = (observed, expected) => assert.ok(Math.abs(observed - expected) < 1e-9, `${observed} vs ${expected}`);
const free = () => {};

test('two unequal off-axis fields plus a distant elevated pole accelerate one persistent velocity', () => {
  const s = launch(), h = 1 / 120;
  // Distances 4, 6 and 25 m. The vertical and far-field components prevent a planar
  // nearest-trap shortcut from accidentally passing an axis-aligned force check.
  const poles = [{ id: 1, x: 4, z: 0 }, { id: 2, x: 0, z: 6 }, { id: 3, x: -15, fy: 20, z: 0 }];
  const far = 1000 / (625 + 4) ** 1.5;
  const ax = 4000 / 20 ** 1.5 - 15 * far, ay = 20 * far, az = 6000 / 40 ** 1.5;
  advanceSpark(s, h, poles, free);
  close(s.vx, ax * h); close(s.vy, ay * h); close(s.vz, 9 + az * h);
  close(s.x, s.vx * h); close(s.fy, s.vy * h); close(s.z, s.vz * h);
});

test('a moving emitter cannot attract its own spark; symmetric and coincident other poles are finite', () => {
  const s = launch();
  const movedEmitter = { ...emitter, x: 3, fy: 2 };
  advanceSpark(s, 1 / 120, [movedEmitter, { id: 1, x: -4, z: 4 }, { id: 2, x: 4, z: -4 }, { ...emitter, id: 3 }], free);
  close(s.vx, 0); close(s.vy, 0); close(s.vz, 9);
  advanceSpark(s, 0.5, [movedEmitter], free);
  close(s.x, 0); close(s.fy, 0); close(s.z, 9 * (0.5 + 1 / 120));
  assert.equal(advanceSpark(s, 4, [], free), false);
  close(s.t, 1.2); close(s.z, 10.8);
});

test('a lateral launch bends under a side field; a long frame sweeps the same arc as 18 short steps', () => {
  const a = launch(), b = launch(), sources = [emitter, { id: 2, x: 6, z: 0 }];
  let sweeps = 0;
  advanceSpark(a, 0.15, sources, () => sweeps++);
  for (let i = 0; i < 18; i++) advanceSpark(b, 1 / 120, sources, free);
  assert.equal(sweeps, 18);
  for (const key of ['x', 'fy', 'z', 'vx', 'vy', 'vz']) close(a[key], b[key]);
  // A straight line to the pole would have z=0; ballistic travel alone would have x=0.
  close(a.x, 0.2823220134); close(a.z, 1.3297590157);
  assert.ok(Math.atan2(a.vx, a.vz) * 180 / Math.PI > 22);
});

test('a catch-up release cannot reinsert a spark after its contact clears the encounter', async () => {
  const { updateTrapFields } = await import('../src/sim/field-skills.js');
  const r = {
    areas: [{ ...emitter, kind: 'trap', fieldCharges: 1, fieldDue: 0.6, t: 0.63, life: 30 }],
    enemies: [{ x: 0.25, z: 0, r: 0.2 }], time: 0.63, rSpark: { float: () => 0 },
    skillBuild: { rules: {}, slots: { m2: { params: { linkCd: 0.6, linkWidth: 0.2, linkDamage: 14 } } } },
    isTarget: () => true, inReachY: () => true,
    playerHit() { this.areas = []; }, addArea(s) { this.areas.push(s); },
  };
  const original = r.areas;
  updateTrapFields(r, 0.03);
  assert.notEqual(original, r.areas);
  assert.deepEqual(r.areas, []);
});
