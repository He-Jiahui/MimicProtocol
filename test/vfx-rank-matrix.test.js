import test from 'node:test';
import assert from 'node:assert/strict';
import { scores } from '../src/vfx/library.js';
import { measure, orderChecks, overlapSheet } from '../skills/game-design/practice/x-esc-vfx-1/rank-matrix.mjs';

const measured=Object.values(scores).map(measure);

test('VL-2: only the inherited same-owner boss inversions remain in the peak and load-ms census',()=>{
  // V8 owns choreography. Compare unrounded measurements, also checking each member of an
  // exception: improving one phase must never exempt a different move or the other phase.
  const inherited=new Set([
    'matron.slam > matron.transition','matron.slam > matron.frenzy',
    'matron.swing > matron.transition','matron.swing > matron.frenzy','matron.cyst > matron.transition',
    'regent.slam > regent.transition','regent.slam > regent.gale',
  ]);
  const checks=orderChecks(measured);
  assert.ok(checks.some(c=>c.high==='datumStake' && c.low==='offsetBreak'));
  assert.ok(checks.some(c=>c.high==='regent.gale' && c.low==='regent.slam'));
  for(const c of checks) if(!c.peak || !c.loadMs) assert.ok(inherited.has(`${c.low} > ${c.high}`),JSON.stringify(c));
});

test('VL-5: exact lens rest respects each rank cap outside the eight inherited 12-frame light tails',()=>{
  const light=new Set(['walker.slash','mite.pounce','spitter.spit','spitter.pool','skitter.leap','bellows.drop','bellows.skim','lurker.rifle']);
  for(const row of measured) {
    assert.ok(Number.isInteger(row.cap),row.id);
    if(row.rest>row.cap) {
      assert.ok(light.has(row.id) && row.rank===1 && row.rest===12,JSON.stringify(row));
      assert.ok(row.atCap>0,row.id);
    } else assert.equal(row.atCap,0,row.id);
  }
});

test('VL-3: five P12 lens pairs protect every loaded higher-rank frame in either order; local M1 never contests',()=>{
  const rows=overlapSheet();
  assert.equal(rows.length,6*4*2*2);
  for(const row of rows) {
    assert.equal(row.stolen,0,JSON.stringify(row)); assert.equal(row.localOwned,0,JSON.stringify(row));
  }
  for(const key of new Set(rows.map(r=>r.high+' '+r.low))) {
    assert.ok(rows.some(r=>r.high+' '+r.low===key && r.exposed>0),key);
  }
});
