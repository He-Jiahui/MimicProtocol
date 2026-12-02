import test from 'node:test';
import assert from 'node:assert/strict';
import { measureMotion, measureHud } from '../tools/design-eval/surface-metrics.mjs';
import { measureFirstDeployment } from '../tools/design-eval/measure-surfaces.mjs';

test('motion bands include their endpoints and measure the last finish from commit', () => {
  for (const [phase, inputs] of Object.entries({enter:[[200,'PASS'],[201,'FAIL']], exit:[[150,'PASS'],[151,'FAIL']],
    standard:[[199,'FAIL'],[200,'PASS'],[300,'PASS'],[301,'FAIL']]})) {
    for (const [duration, expected] of inputs) assert.equal(measureMotion(phase, [[0,duration]]).status, expected);
  }
  assert.equal(measureMotion('enter', [[0,120],[35,120],[70,120],[105,120]]).finishMs, 225);
  assert.equal(measureMotion('enter', [[0,120],[35,120],[70,120],[105,120]]).status, 'FAIL');
  assert.equal(measureMotion('exit', []).status, 'PASS'); // observed immediate removal
  assert.throws(() => measureMotion('exit', undefined)); // missing capture
});

test('legal stagger steps can still miss final rest; high-frequency changes cannot queue accents', () => {
  const accents = (step, count, highFrequency = false) => measureMotion('accents', Array.from({length:count}, (_,i) => [i*step,200]), {highFrequency});
  assert.equal(accents(40,4).finishMs,320); assert.equal(accents(40,4).status,'FAIL');
  assert.equal(accents(24,4).finishMs,272); assert.equal(accents(24,4).status,'PASS');
  for (const step of [19,41]) assert.equal(accents(step,2).status,'FAIL');
  for (const step of [20,40]) assert.equal(accents(step,2).status,'PASS');
  assert.equal(measureMotion('accents', [[10,200]]).status,'FAIL');
  assert.equal(accents(24,4,true).status,'FAIL'); assert.equal(accents(0,4,true).status,'PASS');
});

test('settled footprint union clips offscreen, counts overlaps once and fails on even a one-pixel center intrusion', () => {
  const bounds = [[-20,-10,200,300],[0,200,200,400],[400,-20,410,-10]];
  const sample = measureHud(1000,600,bounds);
  assert.equal(sample.areaPx2,80000); assert.equal(sample.status,'PASS');
  const intruding = measureHud(1000,600,[...bounds,[400,230,500,280]]);
  assert.equal(intruding.centerPx2,5000); assert.equal(intruding.centerCoveragePct,7.5);
  assert.equal(intruding.budgetBand,'target'); assert.equal(intruding.status,'FAIL');
  assert.equal(measureHud(300,300,[[0,100,100,101]]).status,'PASS');
  assert.equal(measureHud(300,300,[[0,100,101,101]]).centerPx2,1);
  assert.equal(measureHud(300,300,[[0,100,101,101]]).status,'FAIL');
  for (const [height,band,status] of [[20,'target','PASS'],[21,'margin','PASS'],[25,'margin','PASS'],[26,'over','FAIL']]) {
    const row = measureHud(100,100,[[0,0,100,height]]); assert.equal(row.budgetBand,band); assert.equal(row.status,status);
  }
  assert.throws(() => measureHud(0,100,[])); assert.throws(() => measureHud(100,100,undefined));
});

test('first deployment lands on four verbs without the second scan; individual omissions leave the world gate shut', () => {
  const s = measureFirstDeployment();
  assert.equal(s.segmentLength,'PASS'); assert.equal(s.landing,'PASS');
  assert.deepEqual(s.required,['approach contact','scan','approach terminal','use terminal']);
  assert.deepEqual(s.full.before,{approach:'contact',jobs:[],gateOpen:false});
  assert.deepEqual(s.full.after,{approach:null,jobs:['job1'],gateOpen:true});
  assert.deepEqual(s.inverses.map(i => i.after.approach),['contact','contact','terminal','terminal']);
  assert.ok(s.inverses.every(i => !i.after.gateOpen && !i.after.jobs.length));
});
