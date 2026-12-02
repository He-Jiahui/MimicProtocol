import test from 'node:test';
import assert from 'node:assert/strict';
import { auditReview } from '../tools/design-eval/review.mjs';

const measured = { id: 'return', severity: 'advisory', status: 'PASS', claim: 'metric', grade: 'E2', observation: 'Return signal zero after the final tick.', evidence: [{ kind: 'measurement', ref: 'trace:final-tick' }] };
const record = session => ({kind: 'human-session', participant: 'Example tester', conditions: 'Recorded keyboard trial, identical fixture', session, ref: `fixture/${session}`});
const waived = { ...measured, id: 'comfort', claim: 'human', grade: 'E0', status: 'WAIVED', observation: 'No observed player comfort outcome.', evidence: [{ kind: 'gap', ref: 'test ledger: no sessions' }], waiver: { reason: 'Offline fixture only', impact: 'Comfort unknown', reopen: 'First recorded participant session' } };
const invalid = rows => assert.ok(auditReview(rows).errors.length);

test('review retains open blockers and explicit exemptions in the aggregate decision', () => {
  assert.deepEqual(auditReview([measured, waived]), { status: 'WAIVED', errors: [] });
  const open = { ...measured, status: 'BLOCKED', severity: 'blocking' };
  assert.deepEqual(auditReview([open, waived]), { status: 'BLOCKED', errors: [] });
  invalid([{ ...open, status: 'PASS' }]);
  invalid([{ ...waived, waiver: { reason: 'later' } }]);
  invalid([{ ...waived, status: 'PASS' }]);
});

test('review rejects empty, duplicated, unbound and unsupported findings', () => {
  for (const rows of [[], [null], [measured, measured], [{ ...measured, evidence: [] }], [{ ...measured, evidence: [{ kind: 'measurement', ref: ' ' }] }], [{ ...measured, grade: 'E1', evidence: [{ kind: 'inspection', ref: 'log' }] }]]) invalid(rows);
});

test('review caps simulated results and requires distinct real receipts for corroboration', () => {
  const model = { ...measured, claim: 'hypothesis', evidence: [{kind: 'simulation', ref: 'fixture/model'}] };
  assert.equal(auditReview([model]).status, 'PASS');
  invalid([{ ...model, claim: 'human' }]);
  invalid([{ ...model, grade: 'E3', evidence: [...model.evidence, record('A')] }]);
  const human = { ...measured, claim: 'human', grade: 'E3', evidence: [record('A')] };
  assert.equal(auditReview([human]).status, 'PASS');
  invalid([{ ...human, evidence: [{...record('A'), participant: ''}] }]);
  invalid([{ ...human, grade: 'E4', evidence: [record('A'), record('A')] }]);
  assert.equal(auditReview([{ ...human, grade: 'E4', evidence: [record('A'), record('B')] }]).status, 'PASS');
});

test('omitting a required check prevents acceptance even when all remaining rows pass', () => {
  assert.deepEqual(auditReview([measured], ['return', 'landing']), {status:'BLOCKED', errors:['Missing required review: landing']});
});

import { readFileSync } from 'node:fs';
import { evaluatePractice, REQUIRED_FINDINGS } from '../tools/design-eval/review-practice.mjs';
const receipt = name => JSON.parse(readFileSync(new URL(`../skills/game-design/practice/x-eval-1/${name}.json`,import.meta.url)));

test('the launch and candidate receipts get distinct dispositions under the same rules', () => {
  for (const [revision, expected] of [['baseline','BLOCKED'],['candidate','WAIVED']]) {
    const rows = evaluatePractice(receipt(revision), receipt(`${revision}-personas`), receipt(`review-${revision}`));
    assert.deepEqual(rows, receipt(`${revision}-findings`));
    assert.deepEqual(auditReview(rows, REQUIRED_FINDINGS), {status:expected,errors:[]});
  }
});

test('a healthy global spread cannot hide a flat pair or a cue burst after restoring sight', () => {
  const sheet = receipt('candidate'), models = receipt('candidate-personas'), oracle = receipt('review-candidate');
  sheet.trace.cueGapsS[3] = 2;
  sheet.controls.restoredSightCueTimesS = [8,8.1];
  models[0].deviation = 42;
  const rows = evaluatePractice(sheet, models, oracle);
  assert.deepEqual(rows.filter(f=>f.status === 'BLOCKED').map(f=>f.id), ['R-RHYTHM','R-CHOICE','R-MODELS']);
});

// The shorter three-target oracle ends before this pair. Leave summaries and durations
// intact, as they would be if a recorder reused derived columns from an earlier run.
test('Review derives the late cadence from raw onsets and expiries before accepting the sheet', () => {
  const sheet = receipt('candidate');
  sheet.trace.cueTimesS[7]++;
  sheet.trace.expiryTimesS[7]++;
  const rows = evaluatePractice(sheet, receipt('candidate-personas'), receipt('review-candidate'));
  assert.equal(rows.find(f => f.id === 'R-RHYTHM').status, 'BLOCKED');
  assert.equal(auditReview(rows, REQUIRED_FINDINGS).status, 'BLOCKED');
});
