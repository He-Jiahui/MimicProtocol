import test from 'node:test';
import assert from 'node:assert/strict';
import * as weather from '../src/render/weather.js';
import { GO, MAX_LIGHTS, MAX_BLOBS, GLOBALS_FLOATS } from '../src/render/shaders.js';

test('U2-1: shoulder drops follow flattened heading; tactical stays on the operator', () => {
  const c = { ex:100, ez:50, fwd:[.3,-Math.sqrt(.75),-.4], shoulder:true };
  const field = () => weather.dropField(c, 103, 47, 400, 1379);
  assert.deepEqual(field(), [110.8,35.6,1379,.2]);
  c.shoulder = false;
  assert.deepEqual(field(), [103,47,1379,0]);
  c.shoulder = true; c.fwd = [0,-1,0];
  assert.deepEqual(field().slice(0,2), [100,50]);
  for (const x of [-500,0,400,900]) for (const z of [-500,0,400,900]) {
    c.ex=x; c.ez=z; c.fwd=[x,0,z];
    assert.ok(field().slice(0,2).every(v => v >= -70 && v <= 470));
  }
  assert.equal(GO.dropField, GO.weather+4);
  assert.equal(GO.flash, GO.dropField+4);
  assert.equal(GO.lights, GO.flash+4);
  assert.equal(GO.blobs, GO.lights+8*MAX_LIGHTS);
  assert.equal(GLOBALS_FLOATS, GO.canalAxes + 16 * 4);
  assert.equal(GO.canalAxes, GO.blobs+4*MAX_BLOBS);
});

// Frame light layout: xyz, reach, RGB, intensity. Camera looks along +Z.
const light = (z, power=1) => [0,0,z,10,1,.5,.25,power];
const colour = (lights, tier=2) => weather.litDrop([0,0,0], [0,0,-12], lights, tier);
const base = [.16,.20,.26];
test('U2-2: approaching lights brighten a drop up to the channel cap, with a backlit glint', () => {
  let prev = base;
  for (let i=100;i>=0;i--) {
    const rgb = colour([light(i/10)]);
    rgb.forEach((v,k) => assert.ok(v >= prev[k] && v <= 3*base[k]));
    prev=rgb;
  }
  assert.ok(colour([light(4)])[0] > colour([light(-4)])[0]);
  assert.ok(colour([light(-4)])[0] > base[0]);
  assert.deepEqual(colour([light(0,1000)]), base.map(v=>3*v));
});

test('U2-2: only reaching, lit entries consume the ordered 0/2/4/4 budgets', () => {
  const skipped = [light(10),light(30),light(1,0),light(2,-1)];
  assert.deepEqual(colour(skipped),base);
  for (const [tier,n] of [0,2,4,4].entries()) {
    const first = Array.from({length:n},()=>light(5,.01));
    const rgb=colour([...skipped,...first,light(1,50)],tier);
    assert.deepEqual(rgb,colour(first));
    if (n) assert.ok(rgb[0] > colour(first.slice(1))[0]);
  }
});
