import test from 'node:test';
import assert from 'node:assert/strict';
import { scores } from '../src/vfx/library.js';
import { measure, orderChecks, overlapSheet } from '../skills/game-design/practice/x-esc-vfx-1/rank-matrix.mjs';

const measured=Object.values(scores).map(measure);

test('VL-2: every higher rank beats its own lower events on peak and load-ms',()=>{
  const checks=orderChecks(measured);
  assert.ok(checks.some(c=>c.high==='datumStake' && c.low==='offsetBreak'));
  assert.ok(checks.some(c=>c.high==='regent.gale' && c.low==='regent.slam'));
  assert.deepEqual(checks.filter(c=>!c.peak || !c.loadMs),[]);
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
