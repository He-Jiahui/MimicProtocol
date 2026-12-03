import test from 'node:test';
import assert from 'node:assert/strict';
import { PracticeSession, RANGE_DEFAULTS } from '../src/sim/practice.js';
import { generateWorld } from '../src/sim/world.js';
import { stepRaid } from '../src/sim/raid.js';

const yard = generateWorld(7, { annex: true });

// Tag only the scripted Counterfire blasts. An ordinary monster can still emit
// its own warning, move or attack; none of these should count as a drill cue.
function trace(raid) {
  const cues = [], blast = raid.enemyBlast.bind(raid);
  raid.enemyBlast = (...args) => {
    if (args[6]?.source === 'Counterfire') cues.push(raid.time);
    return blast(...args);
  };
  return { cues, until(end) { while (raid.time < end && !raid.over) stepRaid(raid, 1 / 32); } };
}

const setup = { ...RANGE_DEFAULTS, count: 1, counter: true };

test('only a dummy fires the scripted pair; neither arena bosses nor ordinary enemies borrow it', () => {
  for (const kind of ['dummy', 'matron', 'regent', 'walker']) {
    const raid = new PracticeSession([kind]).build(yard, { ...setup, kinds: [kind] });
    assert.equal(raid.practice.targets[0].kind, kind);
    const warnings = [];
    raid.onVfxWarning = id => { if (/^(matron|regent)\./.test(id)) warnings.push(id); };
    const t = trace(raid); t.until(8.25);
    assert.deepEqual(t.cues, kind === 'dummy' ? [2, 4, 8] : [], kind);
    if (kind === 'dummy' || kind === 'walker') assert.deepEqual(warnings, []);
    else assert.ok(warnings.some(id => id.startsWith(kind + '.')), kind);
  }
});

test('refreshing mid-pair restarts the opener on both manual and automatic target replacement', () => {
  const session = new PracticeSession();
  let raid = session.build(yard, { ...setup, refresh: 'auto' });
  let t = trace(raid); t.until(2.25);
  raid.killEnemy(session.targets[0]); stepRaid(raid, 1 / 32);
  const respawn = raid.time;
  t.until(respawn + 8);
  assert.deepEqual(t.cues.slice(1).map(at => at - respawn), [2, 4, 8]);
  raid = session.build(yard); t = trace(raid); t.until(8);
  assert.deepEqual(t.cues, [2, 4, 8]);
});

test('missing either due beat behind cover discards it and resumes with a fresh pair', () => {
  for (const blockedAt of [3, 7]) {
    const world = Object.create(yard), raid = new PracticeSession().build(world, setup);
    const clearAt = blockedAt + 6.25;
    world.hasLos = (...args) => (raid.time < blockedAt || raid.time >= clearAt) && yard.hasLos(...args);
    const t = trace(raid); t.until(clearAt + 9);
    assert.equal(t.cues.filter(at => at >= blockedAt && at < clearAt).length, 0);
    const restored = t.cues.filter(at => at >= clearAt);
    assert.ok(restored.length >= 3 && restored[0] < clearAt + 2.01);
    assert.deepEqual(restored.slice(0, 3).map(at => at - restored[0]), [0, 2, 6]);
  }
});
