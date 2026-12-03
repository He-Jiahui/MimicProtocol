import test from 'node:test';
import assert from 'node:assert/strict';
import * as journal from '../src/sim/bestiary.js';
import { t } from '../src/i18n/index.js';

const hint = (kind, monster, attack) => t(journal.counterForCause({ kind, monster, attack }));

test('a counter follows the fatal attack even when the same body requires opposite movement', () => {
  assert.match(hint('hit', 'walker', 'Heelprint'), /stay|remain/i);
  assert.match(hint('hit', 'walker', 'Slash'), /circle|outside|past/i);
  assert.match(hint('hit', 'spitter', 'Spit pool'), /leave|step out/i);
  assert.doesNotMatch(hint('hit', 'spitter', 'Spit'), /follow|changes position|relocate/i);
  assert.match(hint('hit', 'brute', 'Slam'), /side|arc|cone|flank/i);
  assert.match(hint('hit', 'walker', 'Blazing trail'), /trail|fire/i);
  assert.match(hint('hit', null, 'Falling debris'), /ring|circle|impact/i);
  assert.equal(hint('hit', 'walker', 'Uncatalogued attack'), '');
  assert.equal(journal.guideFor([], 'walker'), null, 'a death need not file a monster');
});

test('environment and voluntary endings have distinct advice without inventing a hostile', () => {
  for (const [kind, pattern] of [['fall', /drop|stairs|ledge/i], ['venom', /venom/i], ['vehicle', /vehicle|car/i], ['curfew', /exit|extract/i], ['abandon', /exit|extract/i]]) {
    assert.match(hint(kind, null, null), pattern, kind);
  }
  assert.notEqual(hint('curfew'), hint('abandon'));
  assert.equal(hint('unknown'), '');
  assert.equal(hint('extracted'), '');
});
