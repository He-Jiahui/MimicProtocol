import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { projectPersonas } from '../tools/design-eval/personas.mjs';

const fixture = JSON.parse(readFileSync(new URL('../skills/game-design/practice/x-eval-1/baseline.json', import.meta.url)));
test('the losing trace exposes two different timing deviations without claiming a human session', () => {
  const rows = projectPersonas(fixture);
  assert.deepEqual(rows.map(r => [r.name, r.deviation]), [['Mara', -0.8], ['Ivo', 0.6], ['Tess', 0], ['Ren', 0]]);
  assert.ok(rows.every(r => r.grade === 'E2' && r.kind === 'hypothesis'));
});
test('missing observations and unusable controls cannot enter the persona pass', () => {
  for (const incomplete of [null, { ...fixture, dangerEvents: 0 }, { ...fixture, longestRestS: null },
    { ...fixture, controls: { ...fixture.controls, offLiveTargets: 0 } }]) assert.throws(() => projectPersonas(incomplete));
});

import { PracticeSession } from '../src/sim/practice.js';
import { Raid } from '../src/sim/raid.js';
import { measurePractice } from '../tools/design-eval/metrics.js';
import { observeRange } from '../tools/design-eval/review-oracle.mjs';

test('a warning at the wrong emitter loses its pair even with nine sounds and nine rings', t => {
  const emit = Raid.prototype.sfx;
  t.mock.method(Raid.prototype, 'sfx', function(name, x, z) {
    return emit.call(this, name, name === 'warn' && this.time === 2 ? x + 1 : x, z);
  });
  const sheet = measurePractice();
  assert.deepEqual([sheet.audibleCues, sheet.cueCount, sheet.pairedCues, sheet.dangerEvents], [9,9,8,10]);
  const first = sheet.trace.signalFrames[0];
  assert.equal(first.at, 2);
  assert.equal(first.sounds[0][0], first.source[0] + 1);
  assert.deepEqual(first.target, [first.ringStarts[0].x, first.ringStarts[0].z]);
  assert.deepEqual(sheet.trace.rings[0], {id: first.ringStarts[0].id, onsetS: 2, expiryS: 3});
  const tess = projectPersonas(sheet).find(p => p.name === 'Tess');
  assert.deepEqual([tess.value,tess.deviation,tess.deviationUnit,tess.inBand], [80,-20,'percentage points',false]);
  assert.equal(tess.sheetId, sheet.sheetId);
  assert.ok(observeRange().low.badCues > 0);
  const changed = structuredClone(sheet);
  changed.trace.signalFrames[0].sounds[0] = first.source.slice();
  assert.throws(() => projectPersonas(changed), /sealed/);
});

test('an empty drill leaves unobserved timing and cue coverage pending, but exposes the lost choice', t => {
  t.mock.method(Raid.prototype, 'enemyBlast', () => {});
  const emit = Raid.prototype.sfx;
  t.mock.method(Raid.prototype, 'sfx', function(name, ...args) {
    if (name !== 'warn') return emit.call(this, name, ...args);
  });
  const sheet = measurePractice(), rows = projectPersonas(sheet);
  assert.deepEqual([sheet.dangerEvents,sheet.visualCuePct], [0,null]);
  for (const row of rows.slice(0,3))
    assert.deepEqual([row.status,row.value,row.deviation,row.inBand,row.grade], ['PENDING',null,null,null,'E0']);
  assert.deepEqual([rows[3].name,rows[3].value,rows[3].deviation,rows[3].inBand], ['Ren',0,-1,false]);
});

// Count interruptions on both channels on both sides, even when no passive ring appears.
test('Ren loses the choice benefit when a silent-looking passive target emits nine audio-only warnings', t => {
  const tick = PracticeSession.prototype.tick;
  t.mock.method(PracticeSession.prototype,'tick',function(raid,dt) {
    tick.call(this,raid,dt);
    if (!this.setup.counter && [2,4,8,10,14,16,20,22,26].includes(raid.time))
      raid.sfx('warn',this.targets[0].x,this.targets[0].z);
  });
  const sheet = measurePractice(), ren = projectPersonas(sheet).find(p=>p.name==='Ren');
  assert.deepEqual([sheet.dangerEvents,sheet.controls.offCueCount,sheet.controls.offDangerEvents],[9,0,9]);
  assert.deepEqual([ren.value,ren.deviation,ren.inBand],[0,-1,false]);
});
