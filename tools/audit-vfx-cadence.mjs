// Reconstruct each shipped score in quarter-frame increments. Names, palette,
// radii, coordinates and intensity do not enter the command-count fingerprint.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { scores } from '../src/vfx/library.js';
import { sample } from '../src/vfx/score.js';
import { drawScore } from '../src/render/score-effects.js';
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const rows=[];let samples=0,commands=0,worst=0;
for(const s of Object.values(scores)) {
  const series=[],occupied=s.tracks.map(t=>[t.phase,t.channel,t.offset,t.length]).sort();
  const anchor={x:2,z:3,fy:.8,face:.3};
  for(let q=0;q<=s.end*4;q++){
    const f=q/4,state=sample(s,f),calls=[],counts=[0,0,0,0,0],scene={by:0};
    for(const [i,method] of ['sprite','ring','glow','streak','box'].entries())scene[method]=(...args)=>{
      assert.ok(args.flat(Infinity).every(Number.isFinite),s.id);counts[i]++;calls.push([method,...args]);
    };
    drawScore(scene,{score:s,state,anchor});assert.equal(scene.by,0);series.push(counts);samples++;commands+=calls.length;
    assert.equal(state.visual,f,s.id);
    if(f===s.end-1)worst=Math.max(worst,...Object.values(state.channels).map(Math.abs));
    if(f===s.end){assert.equal(calls.length,0,s.id);assert.equal(Object.keys(state.channels).length,0,s.id);}
  }
  const release=s.phases.Dissipation[0],kick=sample(s,release).channels.shake;
  assert.equal(sample(s,release+(s.rank===4?30:12)).channels.shake,undefined,s.id);
  const forbidden=['negativeLines','GlobalTimeScale','radial','color','zoom','distortion','vignette','blur','flash'];
  assert.ok(s.tracks.every(t=>!forbidden.includes(t.channel)),s.id);
  rows.push({id:s.id,owner:s.actor,windows:[s.wind,release-s.wind,s.tail],channels:new Set(s.tracks.map(t=>t.channel)).size,
    kick,body:s.body,releaseBodies:s.tracks.filter(t=>t.channel==='body'&&t.phase==='Dissipation').map(t=>[t.offset-(release-s.wind),t.shape??s.body]),
    layout:digest(occupied),cadence:digest(series)});
}
for(const k of ['cadence','layout'])assert.equal(new Set(rows.map(r=>r[k])).size,rows.length,k);
assert.ok(worst<.01);
console.log(JSON.stringify({scores:rows.length,samples,commands,worstLastFrame:worst,rows},null,2));
