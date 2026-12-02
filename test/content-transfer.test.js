import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { makeTutorial } from '../src/sim/tutorial.js';
import { PracticeSession, RANGE_DEFAULTS } from '../src/sim/practice.js';
import { t } from '../src/i18n/index.js';

const yard = generateWorld(7, { annex: true });
const start = () => new Raid({ world: yard, mode: 'tutorial', script: makeTutorial({ stage: 4 }) });
const tick = (r, input = {}) => stepRaid(r, 1/60, { mx: 0, mz: 0, aimX: 102, aimZ: 126, ...input });
// Accelerate only the resource income. Fire through the normal input edges and cooldowns.
const load = r => r.cellRounds(r.skillBuild.slots.m1.params.roundsPerCell);
function teach(r) {
  load(r); tick(r); tick(r, { m2: true }); tick(r); tick(r, { m2: true }); tick(r);
  assert.equal(r.player.cellShots, 1); assert.equal(r.script.sub, 2);
}

test('after one coached cell shot, a banked cell in Barrage completes A5 without another M2', () => {
  const r = start(); teach(r); assert.doesNotMatch(t(r.script.objective().progress), /repeat one cell shot/i);
  assert.equal(r.script.cellTrial.available, false);
  load(r); tick(r); tick(r, { ult: true }); assert.equal(r.player.channel.cells, 1);
  for (let i = 0; i < 245; i++) tick(r);
  assert.equal(r.script.stage, 5);
  assert.deepEqual(r.script.cellTrial, { available: true, hinted: false, action: 'barrage' });
});

test('no second cell and an empty Barrage earn no transfer; the same operator can recover after the hint', () => {
  const r = start(); teach(r); tick(r, { ult: true }); assert.equal(r.player.channel.cells, 0);
  for (let i = 0; i < 1210; i++) tick(r);
  assert.equal(r.script.sub, 2); assert.deepEqual(r.script.cellTrial, { available: false, hinted: true, action: null });
  load(r); tick(r, { m2: true }); // free cast after the cooldown; not a cell shot
  assert.equal(r.script.cellTrial.action, null); tick(r); tick(r, { m2: true });
  assert.deepEqual(r.script.cellTrial, { available: true, hinted: true, action: 'line' });
  while (r.player.cd.r > 0) tick(r);
  tick(r, { ult: true }); for (let i = 0; i < 245; i++) tick(r);
  assert.equal(r.script.stage, 5);
});

test('re-entering the A5 checkpoint after an interrupted trial restarts its coaching and can still reach A6', () => {
  const interrupted = start(); teach(interrupted); load(interrupted); tick(interrupted);
  const resumed = start(); assert.equal(resumed.script.sub, 0); assert.equal(resumed.player.cells, 0);
  teach(resumed); load(resumed); tick(resumed); tick(resumed, { m2: true });
  assert.deepEqual(resumed.script.cellTrial, { available: true, hinted: false, action: 'line' });
  tick(resumed, { ult: true }); for (let i = 0; i < 245; i++) tick(resumed);
  assert.equal(resumed.script.stage, 5);
});

test('an unmarked range pair changes the geometry but preserves the spend-now versus bank choice', () => {
  for (const verb of ['line', 'barrage']) {
    const session = new PracticeSession(), r = session.build(yard, { ...RANGE_DEFAULTS, count: 2, mortal: false });
    const [a,b] = session.targets; assert.equal(b.z, a.z); assert.equal(b.x - a.x, 6);
    Object.assign(r.player, { x: a.x - 5, z: a.z });
    const fire = input => tick(r, { aimX: b.x, aimZ: b.z, ...input });
    load(r); fire({ m2: true }); fire({}); assert.equal(r.player.cells, 1); const cd = r.player.cd.m2;
    fire(verb === 'line' ? { m2: true } : { ult: true });
    assert.equal(r.player.cells, 0); assert.ok(r.player.cd.m2 > 0 && r.player.cd.m2 < cd);
    assert.equal(r.player.cellShots, verb === 'line' ? 1 : 0);
    assert.equal(r.player.channel?.cells ?? 0, verb === 'barrage' ? 1 : 0);
    assert.ok(!r.events.some(e => e.t === 'relay')); assert.equal(r.script, null);
  }
});
