import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleWardField } from '../tools/design-eval/ward-field.mjs';

const trial = sampleWardField();

test('rescue recalls the earlier scan lesson after a misdirection and retires it on a useful scan', () => {
  const {trace, rescue: {unassisted, mistaken, emptyScan, recovered}} = trial;
  assert.match(trace, /Scan the contact.*0\/5/);
  assert.match(unassisted.field, /Give directions/);
  assert.equal(mistaken.wrong, 1);
  assert.match(mistaken.field, /Scan the crowd first/);
  assert.deepEqual(emptyScan, mistaken);
  assert.equal(recovered.identified, 2);
  assert.equal(recovered.field, unassisted.field);
});

test('roof directions follow the active landing and a third bearing hands off from scanning to a two-press breach', () => {
  const {bearings, gateScan, armedOnly, confirmed, roof} = trial;
  assert.deepEqual(roof.map(r => r.lift), [true, false]);
  assert.match(roof[0].field, /lift.*0\/20/);
  assert.match(roof[1].field, /stairs.*0\/20/);
  assert.deepEqual(bearings.map(x=>x.count), [0, 1, 2, 3]);
  for(const b of bearings.slice(0,3)) assert.match(b.field, new RegExp(`Scan the spindle · ${b.count}/3`));
  assert.equal(bearings[3].field, 'Confirm at the gate');
  assert.deepEqual(armedOnly, gateScan);
  assert.deepEqual(gateScan, bearings[3]);
  assert.equal(gateScan.breach, false);
  assert.equal(confirmed.breach, true);
  assert.doesNotMatch(confirmed.field, /spindle|Confirm/i);
});
