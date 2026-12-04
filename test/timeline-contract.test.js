import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const practice = 'skills/game-design/practice/x-timeline-editor-1/';
function runJson(script) {
  return JSON.parse(execFileSync(process.execPath, [script], { cwd: root, encoding: 'utf8' }));
}
const { census, validator } = runJson(`${practice}measure.mjs`);
const receipt = JSON.parse(readFileSync(new URL(`${practice}receipt-7802ab81.json`, root), 'utf8'));

test('the shipped library contains 94 scores', () => {
  assert.equal(census.scores, 94);
});

test('seven local scores have no shake clip; the other 87 have one', () => {
  assert.deepEqual(census.shakeClipsPerScore, { 0: 7, 1: 87 });
});

test('template B scores contain no movement clips', () => {
  assert.equal(census.movementClips.hostile, 0);
});

const edits = [
  'overlapSameChannel',
  'firstShakeMovedOneFrame',
  'firstShakePeak7',
  'secondShakePeak11',            // TE7 refuses a second release shake, including this peak.
  'secondShakeTau9',              // TE7 refuses a second release shake, including this tau.
  'addedBodyPacket',
  'removedBodyPacket',
  'cueOnBodyPacket',
  'dustShorterThanLife',
  'moveRateWithoutScaleRate',
  'thirdElementInKeys',           // TE7 refuses triples; TE6 permits valid easing names, never this nonsense name.
  'unknownClipField',             // TE7 refuses unrecognized clip fields.
  'unknownScoreField',            // TE7 refuses unrecognized score fields.
  'changedWind',
  'anticipationShakeOnPlayer12',  // TE7 refuses a shake outside release on this player score.
];

test('every validator probe has a named contract test and a receipt row', () => {
  const names = [...edits].sort();
  assert.deepEqual(Object.keys(receipt.validator).sort(), names);
  assert.deepEqual(Object.keys(validator).sort(), names);
});

// Pin the import decision; the wording after "rejected:" is diagnostic only.
for (const edit of edits) {
  const baseline = receipt.validator[edit];
  test(`readEdit ${baseline === 'accepted' ? 'accepts' : 'refuses'} ${edit}`, () => {
    if (baseline === 'accepted') assert.equal(validator[edit], 'accepted');
    else {
      assert.match(baseline, /^rejected: /);
      assert.match(validator[edit], /^rejected: /);
    }
  });
}

test('shipped score cadence and layout match the V2 local contact windows', () => {
  const { rows } = runJson('tools/audit-vfx-cadence.mjs');
  const text = rows.map(({ id, cadence, layout }) => `${id} ${cadence} ${layout}\n`).join('');
  assert.equal(createHash('sha256').update(text).digest('hex'),
    'b22eb0691383115197c899f5b15c8164504edd4d55c3c4b41b8fc4b1410fc08d');
});
