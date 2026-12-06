import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, SURF } from '../src/sim/world.js';
import * as canal from '../src/render/canal.js';
import { GO, GLOBALS_FLOATS, MAX_BLOBS, groundShader } from '../src/render/shaders.js';

function map(size, water, n = 1) {
  return { size, n, surface: Uint8Array.from({length:size*size}, (_, i) =>
    water(i%size, Math.floor(i/size)) ? SURF.WATER : 0) };
}
function axes(world) {
  const data = canal.bakeCanalAxes(world);
  assert.equal(data.length, 64);
  const rows = [];
  for (let i=0; i<data.length; i+=4) {
    const [x,z,u,v] = data.slice(i,i+4);
    if (!u && !v) { assert.ok(data.slice(i).every(k => k===0)); break; }
    assert.ok(Math.abs(Math.hypot(u,v)-1)<1e-6 && x>0 && z>0 && x<world.size && z<world.size);
    rows.push({x,z,u,v});
  }
  return rows;
}

test('U4-1: straight and oblique runs fit water cell centres, with no flow on dry land', () => {
  assert.deepEqual(axes(map(20,()=>false)), []);
  const [row] = axes(map(20,(x,z)=>z>=3 && z<7));
  assert.equal(row.x,10); assert.equal(row.z,5); assert.ok(row.u>.999);
  const diagonal = axes(map(20,(x,z)=>Math.abs(x-z)<=1));
  assert.equal(diagonal.length,1);
  assert.ok(diagonal[0].u>.70 && diagonal[0].v>.70);
});

test('U4-1: L and T junctions retain both principal directions away from the junction', () => {
  for (const end of [0,10]) {
    const rows = axes(map(24,(x,z)=>z<3 || (x>=end && x<end+3)));
    const nearest = (x,z) => rows.slice().sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0];
    assert.ok(nearest(21,1).u>.99 && nearest(end+1,22).v>.99);
    if (end) assert.ok(nearest(2,1).u>.99);
  }
});

test('U4-2: overflow combines all runs by block, even when more than 16 blocks contain water', () => {
  const dots = (x,z)=>x%4===1 && z%4===1;
  assert.equal(axes(map(32,dots,2)).length,4);
  const rows = axes(map(64,dots,8));
  assert.ok(rows.length<=16 && rows.some(a=>a.x>48 && a.z>48));
});

test('U4-2: uniform table covers seeds 1–10 without overwriting lights or blobs', () => {
  assert.equal(GO.canalAxes,GO.blobs+4*MAX_BLOBS);
  assert.equal(GLOBALS_FLOATS,GO.canalAxes+64);
  assert.match(groundShader,/canalAxes:\s*array<vec4f, 16>/);
  for (let seed=1;seed<=10;seed++) {
    const w=generateWorld(seed), rows=axes(w);
    assert.ok(rows.length>0 && rows.length<=16);
    assert.ok(rows.every(r=>Math.abs(r.x-w.net.canalX)<1 && r.v>.999));
  }
});

test('U4-2: tier wave spectra are separated, non-harmonic and bounded even in phase', () => {
  assert.doesNotMatch(groundShader,/\bfold\b/i);
  assert.ok(groundShader.includes(canal.canalWaves));
  for (const [tier,limit] of [3,5,6,6].entries()) {
    const waves=canal.wavesForTier(tier);
    assert.ok(waves.length>=(tier ? 4 : 3) && waves.length<=limit);
    assert.ok(waves.reduce((s,w)=>s+w.slope,0)<=.12);
    for (const [i,w] of waves.entries()) {
      assert.ok(w.slope>0 && w.wavelength>0 && Math.abs(w.angle)<90);
      for (const other of waves.slice(0,i)) {
        const angle=Math.abs(other.angle-w.angle);
        assert.ok(Math.min(angle,180-angle)>=15);
        const ratio=Math.max(w.wavelength,other.wavelength)/Math.min(w.wavelength,other.wavelength);
        for(let p=1;p<=8;p++) for(let q=1;q<=p;q++) assert.ok(Math.abs(ratio*q/p-1)>.02);
      }
    }
  }
});
