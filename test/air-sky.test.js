import test from 'node:test';
import assert from 'node:assert/strict';
import { NIGHT_KEYS, nightfall } from '../src/render/nightfall.js';
import * as weather from '../src/render/weather.js';
import * as lamps from '../src/render/lamps.js';
import { INST_FLOATS, MAT } from '../src/sim/emit.js';
import { boxShader, skyShader } from '../src/render/shaders.js';

const { KIND, ignition } = lamps;

test('U5-1: exact track keys and a drifting, mean-preserving 9 m mist height', () => {
  for (const {at, ...channels} of NIGHT_KEYS) assert.deepEqual(nightfall(at), channels);
  for (const time of [0, 71]) {
    let sum = 0, min = Infinity, max = -Infinity;
    // Integrate a full 16-cell tile at both octaves, including negative coordinates.
    for (let x=-64; x<64; x++) for (let z=-64; z<64; z++) {
      const h = weather.mistHeight(x*6,z*6,time);
      sum += h; min = Math.min(min,h); max = Math.max(max,h);
    }
    assert.ok(Math.abs(sum / 128**2 - 9) < 1e-10);
    assert.ok(min >= 9*.65 && min < 8 && max > 10 && max <= 9*1.35);
  }
  assert.notEqual(weather.mistHeight(0,0,0), weather.mistHeight(0,0,7));
  assert.match(boxShader, /G\.weather\.x >= 1\.0[\s\S]*min\(d, 30\.0\)/);
});

test('U5-2: overcast follows world weather, with a few points left on the hill', () => {
  for (const {stars} of NIGHT_KEYS) {
    assert.equal(weather.visibleStars(stars, 0), stars);
    assert.equal(weather.visibleStars(stars, 1), 0);
    const hill = weather.visibleStars(stars, .4);
    assert.ok(hill > 0 && hill < stars);
  }
  assert.match(skyShader, /fract\(sp\)/);
});

test('U5-3: a hard district quota, even for tiny sets and colliding seeds; no lamp or steady faults', () => {
  for (const count of [24,25,99,1000]) {
    const data = new Float32Array((count+1)*INST_FLOATS);
    for (let i=0; i<=count; i++) data.set([i%17,5,0,16+(i===count ? MAT.EMISSIVE : MAT.SIGN),2,1,.2,5],i*INST_FLOATS);
    // A gameplay extraction board at the lowest possible rank must never win.
    for (let i=0; i<count; i++) data[i*INST_FLOATS+17] = 1;
    const mixed = new Float32Array(data.length+INST_FLOATS);
    mixed.set(data,INST_FLOATS);
    mixed.set([0,3,0,16+MAT.SIGN,1.4,.9,.06,3]);
    assert.equal(lamps.markFaultySigns(mixed)[19],0);
    const marked = lamps.markFaultySigns(data);
    let faults = 0;
    for (let i=0; i<=count; i++) {
      const flag = i*INST_FLOATS+19;
      assert.equal(data[flag],0,'simulation untouched');
      if (marked[flag]) { faults++; assert.ok(i < count); }
    }
    assert.equal(faults, Math.floor(count*.04));
  }
  for (let t=32; t<52; t+=.125) {
    for (const kind of [KIND.LAMP,KIND.ROOM]) assert.equal(ignition(t,kind,.017,false,[],true)[0],1);
    assert.equal(ignition(t,KIND.SIGN,.017,true,[],true)[0],1);
    assert.equal(ignition(t,KIND.SIGN,.017,false)[0],1);
  }
});

test('U5-4: every faulty phase stays within three transitions in any rolling second after ignition', () => {
  for (let i=0; i<256; i++) {
    const seed = i/256, edges = [];
    let last = 1;
    for (let frame=0; frame<=1200; frame++) {
      const level = ignition(2+frame/60,KIND.SIGN,seed,false,[],true)[0];
      if (level !== last) edges.push(frame);
      last = level;
    }
    assert.ok(edges.length >= 2);
    for (let j=3; j<edges.length; j++) assert.ok(edges[j]-edges[j-3]>60);
  }
});
