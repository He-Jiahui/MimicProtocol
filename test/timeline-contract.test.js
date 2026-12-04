import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { scores } from '../src/vfx/library.js';
import { sample, startOf, validate } from '../src/vfx/score.js';

const root = new URL('../', import.meta.url);
const practice = 'skills/game-design/practice/x-timeline-editor-1/';
function runJson(script) {
  return JSON.parse(execFileSync(process.execPath, [script], { cwd: root, encoding: 'utf8' }));
}
const { census, validator } = runJson(`${practice}measure.mjs`);
const receipt = JSON.parse(readFileSync(new URL(`${practice}receipt-7802ab81.json`, root), 'utf8'));

test('the shipped library contains 97 scores', () => {
  assert.equal(census.scores, 97);
});

test('all 97 shipped scores validate', () => {
  assert.equal(Object.keys(scores).length, 97);
  for (const score of Object.values(scores)) assert.equal(validate(score), score);
});

test('all 97 shipped scores validate after a JSON round trip', () => {
  assert.equal(Object.keys(scores).length, 97);
  for (const score of Object.values(scores)) {
    const copy = JSON.parse(JSON.stringify(score));
    assert.equal(validate(copy), copy);
  }
});

test('a second release shake is refused even with the authored peak and tau', () => {
  const score = structuredClone(scores.barrage);
  const shake = score.tracks.find(t => t.channel === 'shake');
  score.tracks.push({ ...shake, offset: shake.offset + shake.length });
  assert.throws(() => validate(score), /only one release shake/);
});

test('only the six encounter endings or phases continue the recovery into a second segment', () => {
  assert.deepEqual(census.shakeClipsPerScore, { 0: 7, 1: 84, 2: 6 });
});

const longEndings = ['matron.transition', 'matron.frenzy', 'regent.transition', 'regent.gale', 'boss.defeat', 'operator.fall'];
const shakes = score => score.tracks.filter(t => t.channel === 'shake');

test('the six rank-4 endings decay continuously across +12 and rest at +24', () => {
  for (const id of longEndings) {
    const score = scores[id], release = score.phases.Dissipation[0];
    assert.equal(score.rank, 4, id);
    assert.deepEqual(shakes(score).map(t => [startOf(score, t) - release, t.length]), [[0, 12], [12, 12]], id);
    const load = f => sample(score, release + f).channels.shake ?? 0;
    assert.ok(load(12) > 0 && load(12) <= load(11.999999), id);
    assert.ok(load(23.99) > 0, id);
    assert.equal(load(24), 0, id);
  }
});

test('short shakes cut off at the authored boundary and still accept the original 12-frame edit', () => {
  const light = ['walker.slash', 'mite.pounce', 'spitter.spit', 'spitter.pool', 'skitter.leap',
    'bellows.drop', 'bellows.skim', 'lurker.rifle'];
  for (const id of [...light, 'plagueBurst']) {
    const s = structuredClone(scores[id]), [t] = shakes(s), release = s.phases.Dissipation[0];
    const cutoff = id === 'plagueBurst' ? 11.25 : 8;
    assert.ok(sample(s, release + cutoff - .001).channels.shake > 0, id);
    assert.equal(sample(s, release + cutoff).channels.shake, undefined, id);
    t.length = t.keys[1][0] = 12;
    assert.equal(validate(s), s);
  }
});

test('short shakes do not authorize other scores, fractional starts, keys, or phase overruns', () => {
  const refusals = [
    ['walker.slash', s => { s.id = 'unlisted'; }, /shake envelope/],
    ['walker.slash', s => { s.rank = 2; }, /shake envelope/],
    ['boss.defeat', (s, t) => { t.length = t.keys[1][0] = 8; }, /shake envelope/],
    ['plagueBurst', s => { s.id = 'barrage'; }, /clip outside its phase/],
    ['plagueBurst', (s, t) => { t.length = t.keys[1][0] = 11.5; }, /clip outside its phase/],
    ['plagueBurst', (s, t) => { t.offset += .25; }, /clip outside its phase/],
    ['plagueBurst', (s, t) => { t.offset += s.tail - 11; }, /clip outside its phase/],
    ['plagueBurst', (s, t) => { t.keys.splice(1, 0, [6.25, .1]); }, /invalid curve keys/],
    ['plagueBurst', s => {
      const body = s.tracks.find(t => t.phase === 'Dissipation' && t.channel === 'body');
      body.length = 11.25; body.keys = [[0, 1], [11.25, 0]];
    }, /clip outside its phase/],
  ];
  for (const [id, edit, error] of refusals) {
    const s = structuredClone(scores[id]); edit(s, shakes(s).at(-1));
    assert.throws(() => validate(s), error, id);
  }
});

test('every other nonlocal score refuses even a seamless second shake', () => {
  for (const original of Object.values(scores).filter(s => !s.local && !longEndings.includes(s.id))) {
    const score = structuredClone(original), [first] = shakes(score);
    // Give short sheets room so that the count rule alone refuses the edit.
    score.tail = Math.max(score.tail, 24);
    score.end = score.phases.Dissipation[1] = score.phases.Dissipation[0] + score.tail;
    // A seamless second clip needs a whole-frame start, even on the trimmed Plague sheet.
    if (score.id === 'plagueBurst') first.length = first.keys[1][0] = 12;
    validate(score);
    const next = structuredClone(first);
    next.offset += first.length;
    next.keys[0][1] *= Math.exp(-first.length / first.tau);
    score.tracks.push(next);
    assert.throws(() => validate(score), /only one release shake/, score.id);
  }
});

test('an ending continuation requires rank 4, an adjacent 12-frame decay, and no new kick', () => {
  const refusals = [
    [s => { s.rank = 3; }, /only one release shake/],
    [s => { s.id = 'other.ending'; }, /only one release shake/],
    [s => { for (const t of shakes(s)) t.offset++; }, /recovery shake starts on release/],
    [(s, t) => { t.offset++; }, /continuation/],
    [(s, t) => { t.offset--; }, /overlapping clips/],
    [(s, t) => { t.offset += s.tail; }, /clip outside its phase/],
    [(s, t) => { t.length = t.keys[1][0] = 11; }, /shake envelope/],
    [(s, t) => { t.keys[0][1] *= 1.01; }, /continuation/],
    [(s, t) => { t.keys.splice(1, 0, [6, 1]); }, /continuation/],
    [(s, t) => { t.keys[1][1] = 1; }, /continuation/],
    [(s, t) => { s.tracks.push({ ...t, offset: t.offset + 12 }); }, /only one release shake/],
  ];
  for (const [edit, refusal] of refusals) {
    const score = structuredClone(scores['boss.defeat']);
    edit(score, shakes(score)[1]);
    assert.throws(() => validate(score), refusal);
  }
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

test('V8 changes only the reviewed cadence and layout rows on official main', () => {
  const { rows } = runJson('tools/audit-vfx-cadence.mjs');
  const digest = subset => createHash('sha256').update(subset.map(({ id, cadence, layout }) =>
    `${id} ${cadence} ${layout}\n`).join('')).digest('hex');
  // Only the fields V8 replaced are restored for the 94-score official-main check.
  // Its pin still protects every other row, the original ordering, and unchanged fields.
  const before = JSON.parse(readFileSync(new URL('skills/game-design/practice/x-esc-vfx-1/cadence-main-before-v8.json', root)));
  assert.deepEqual(rows.slice(94).map(r => r.id), ['boss.defeat', 'elite.defeat', 'operator.fall']);
  assert.equal(digest(rows.slice(0, 94).map(r => ({ ...r, ...before[r.id] }))),
    'b22eb0691383115197c899f5b15c8164504edd4d55c3c4b41b8fc4b1410fc08d');
  assert.equal(digest(rows.filter((r, index) => Object.hasOwn(before, r.id) || index >= 94)),
    'df8f8987a3b502e7b5d2df0fd2f6a36e53290f5cc669a514e7fe2df82f0de09d');
});
