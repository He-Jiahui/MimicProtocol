import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { auditReview } from '../tools/design-eval/review.mjs';
import { evaluatePractice, REQUIRED_FINDINGS, EXEMPTIONS } from '../tools/design-eval/review-practice.mjs';
import { Raid } from '../src/sim/raid.js';
import { runPractice } from '../tools/design-eval/run.mjs';
import { sealRangeSheet } from '../tools/design-eval/range-sheet.mjs';
import { projectPersonas } from '../tools/design-eval/personas.mjs';

const bundle = runPractice();
const options = {receipts: bundle, requiredIds: REQUIRED_FINDINGS, exemptions: EXEMPTIONS};
const audit = rows => auditReview(rows, options);
const archived = name => JSON.parse(readFileSync(new URL(`../skills/game-design/practice/x-eval-1/${name}.json`, import.meta.url)));

test('range adjudicates the complete live candidate; an unresolved or omitted witness cannot close Review', () => {
  assert.deepEqual(bundle.decision, {status:'WAIVED', errors:[]});
  const rows = structuredClone(bundle.findings);
  assert.ok(rows.every(r => r.id === 'R-HUMAN' ? r.status === 'WAIVED' && r.grade === 'E0' : r.status === 'PASS' && r.grade === 'E2'));
  assert.equal(audit(rows.slice(1)).status,'FAIL');
  rows[0].evidence[0].ref = '/oracle/nonexistent';
  assert.match(audit(rows).errors.join(),/unresolved/);
  for (const bad of [[], [null], [bundle.findings[0],bundle.findings[0]], [{...rows[0], evidence: []}]]) assert.equal(audit(bad).status,'FAIL');
});

test('pending is unmeasured, fail outranks pending, and a local comfort waiver has no authority over mechanical failures', () => {
  const rows = structuredClone(bundle.findings), w = rows.find(r => r.id === 'R-HUMAN');
  for (const key of ['owner','reason','authority','impact','scope','reopen']) {
    const amended = {...w, waiver:{...w.waiver,[key]:''}};
    assert.equal(auditReview([amended],{...options,requiredIds:[w.id]}).status,'FAIL',key);
  }
  assert.equal(auditReview([w],{receipts:bundle}).status,'FAIL');
  const metric = rows[0]; rows[0] = {...w,id:metric.id,severity:'blocking'};
  assert.equal(audit(rows).status,'FAIL');
  rows[0] = {...metric, status:'PENDING',severity:'blocking',evidence:[{kind:'gap',ref:'/oracle'}],grade:'E0'};
  assert.deepEqual(audit(rows),{status:'PENDING',errors:[]});
  rows[1] = {...rows[1],status:'FAIL',severity:'blocking'};
  assert.deepEqual(audit(rows),{status:'FAIL',errors:[]});
  rows[1].status='PASS'; assert.match(audit(rows).errors.join(),/blocking/);
});

test('human grades need aligned session records; two differing refs or a simulated witness do not establish E4', () => {
  // Schema fixtures only. These records are never included in the practice ledger.
  const session = {participant:'Fixture A',session:'a',conditions:'fixture keyboard',build:'r1',task:'identify opening',outcome:'observed correct action',finding:'comfort',disposition:'PASS'};
  const receipts = {sessions:[session,{...session,session:'b'}],model:[]};
  const human = {id:'comfort',observation:'Schema fixture',severity:'advisory',status:'PASS',grade:'E3',claim:'human',evidence:[{kind:'human-session',ref:'/sessions/0'}]};
  const grade = row => auditReview([row],{receipts}).status;
  assert.equal(grade(human),'PASS');
  assert.equal(grade({...human,grade:'E4'}),'FAIL');
  const e4 = {...human,grade:'E4',evidence:[...human.evidence,{kind:'human-session',ref:'/sessions/1'}]};
  assert.equal(grade(e4),'PASS');
  for (const change of [{session:'a'},{task:'other'},{build:'other'},{disposition:'FAIL'},{finding:'other'},{outcome:''},{participant:''}]) {
    receipts.sessions[1] = {...session,session:'b',...change}; assert.equal(grade(e4),'FAIL');
  }
  assert.equal(grade({...human,claim:'hypothesis',evidence:[...human.evidence,{kind:'simulation',ref:'/model'}]}),'FAIL');
  assert.equal(grade({...human,grade:'E2',evidence:[{kind:'measurement',ref:'/model'}]}),'FAIL');
  assert.equal(grade({...human,claim:'metric',grade:'E1',evidence:[{kind:'inspection',ref:'/model'}]}),'FAIL');
});

test('old receipts remain historical: the flat sheet loses and the missing sidestep witness stays pending', () => {
  const sheet = archived('baseline');
  const rows = evaluatePractice({...bundle, sheet, personas:projectPersonas(sheet), oracle:archived('review-baseline')});
  const status = id => rows.find(r=>r.id===id).status;
  assert.equal(status('R-RHYTHM'),'FAIL'); assert.equal(status('R-MODELS'),'FAIL');
  assert.equal(status('R-DODGE'),'PENDING'); assert.equal(status('R-SIGNALS'),'PENDING');
  for (const revision of ['baseline','candidate']) {
    const original = archived(`${revision}-findings`);
    assert.equal(original.find(r=>r.id==='R-HUMAN').status,'WAIVED');
    assert.equal(original.find(r=>r.id==='R-RHYTHM').status,revision === 'baseline' ? 'BLOCKED' : 'PASS');
  }
});

test('fresh review attacks raw observations even if summaries, exemplar hits or the sheet checksum look good', () => {
  function rejects(id, edit) {
    const b = structuredClone(bundle); edit(b);
    // Reseal the edited sheet to model an honest but faulty sampler, not just a stale digest.
    const {sheetId, ...raw} = b.sheet; b.sheet = sealRangeSheet(raw);
    const rows = evaluatePractice(b);
    assert.equal(rows.find(r => r.id === id)?.status,'FAIL',id);
  }
  rejects('R-RHYTHM', b=>{ b.sheet.trace.cueTimesS[7]=17; b.sheet.trace.expiryTimesS[7]=18; });
  rejects('R-RHYTHM', b=>{ b.sheet.trace.cueGapsS[3]=2; });
  rejects('R-SIGNALS', b=>{ b.sheet.trace.signalFrames[2].sounds[0][0] += 1; });
  rejects('R-REST', b=>{ b.oracle.high.signalsAfterDrain=1; });
  rejects('R-REST', b=>{ b.oracle.high.drainFrames=0; });
  rejects('R-REST', b=>{ b.oracle.visualTail.final=[0,1]; });
  rejects('R-IMPORTANCE', b=>{ b.oracle.low.hits[4].hold=0.05; });
  rejects('R-CHOICE', b=>{ b.sheet.controls.restoredSightCueTimesS=[8,8.1]; });
  rejects('R-DODGE', b=>{ b.oracle.sidestep.hits=b.oracle.low.hits.slice(0,1); });
  rejects('R-MODELS', b=>{ b.personas[0].unit='minutes'; });
  rejects('R-MODELS', b=>{ b.personas[0].sheetId='other build'; });
  rejects('R-MODELS', b=>{ b.personas[0].deviation=42; });
  rejects('T-GROWTH', b=>{ b.transfers.growth.edgeDamage=[0,0]; });
  rejects('T-EXPLORATION', b=>{ b.transfers.exploration.awareDuring=0; });
});

// Break the consumer only; the declared life at emission still looks correct.
test('warning settings must change observed ring lifetimes, not just configuration', t => {
  const update = Raid.prototype.updateAreas;
  t.mock.method(Raid.prototype, 'updateAreas', function(dt) {
    for (const a of this.areas) {
      if (a.kind === 'tele' && a.owner === 'enemy' && a.life > 1 && a.t+dt >= 1) a.t = a.life;
    }
    return update.call(this,dt);
  });
  const broken = runPractice();
  assert.deepEqual(broken.sheet.controls.warningDurationsS,[[1],[1.35],[1.8]]);
  assert.ok(broken.sheet.controls.warningRings.flat().every(r=>r.expiryS-r.onsetS === 1));
  assert.equal(broken.findings.find(r=>r.id === 'R-SIGNALS').status,'FAIL');
  assert.equal(broken.decision.status,'FAIL');
});
