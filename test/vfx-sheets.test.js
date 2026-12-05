import test from 'node:test';
import assert from 'node:assert/strict';
import { scores } from '../src/vfx/library.js';
import { sample, startOf, validate } from '../src/vfx/score.js';
import { Transport } from '../src/vfx/transport.js';
import { drawScore } from '../src/render/score-effects.js';

const all=Object.values(scores), release=s=>s.phases.Dissipation[0];
const kick=s=>sample(s,release(s)).channels.shake;

test('shipped sheets differ in actual clip placement without counting pigment, shape names or curve values',()=>{
  const occupied=new Map();
  for(const s of all){
    const sig=s.tracks.map(t=>[t.phase,t.channel,t.offset,t.length].join(':')).sort().join(';');
    assert.ok(!occupied.has(sig),`${s.id} repeats ${occupied.get(sig)}`);occupied.set(sig,s.id);
    assert.equal(sample(s,release(s)+(s.rank===4?30:12)).channels.shake,undefined);
    assert.ok(Object.values(sample(s,s.end-1).channels).every(v=>Math.abs(v)<.01),s.id+' returns gradually to rest');
    assert.deepEqual(sample(s,s.end).channels,{});
  }
  for(const [soft,heavy] of [['tacticalRoll','piercingLine'],['piercingLine','barrage'],['matron.egg','matron.swing'],['bellows.skim','brute.wall']])
    assert.ok(kick(scores[soft])<kick(scores[heavy]),soft);
});

test('120 Hz callback timestamps deliver one moving frame for M1 and the full authored contact for other scores and never repeat a half-frame',()=>{
  for(const s of all){const tr=new Transport(),cues=[];tr.start(s,{});let contact=0,prev=0;
    for(let n=1;n<=s.end*2+2;n++){
      const now=n*1000/120;tr.advance((now-prev)/1000,c=>cues.push(c));prev=now;
      const [cast]=tr.casts;
      if(s.local) assert.equal(tr.focus,null,s.id);
      if(cast){assert.ok(Math.abs(cast.state.visual-n/2)<1e-8,s.id);if(cast.state.phase==='Impact')contact++;}
    }
    assert.equal(contact,(s.local?1:s.max?3:2)*2,s.id);assert.deepEqual(cues,[s.sound],s.id);assert.equal(tr.casts.length,0);
  }
});

// Isolate one emitter, keeping all body clips in the sampled state; filter the
// actual draw calls so a changed body cannot mask a particle position jump.
function draws(s,f,only){
  const state=sample(s,f),calls=[];state.channels=Object.fromEntries(Object.entries(state.channels).filter(([k])=>k===only));
  const scene={by:0,gy:()=>0,streak:(...args)=>calls.push(args),sprite:(...args)=>calls.push(args)};
  drawScore(scene,{score:s,state,anchor:{x:0,z:0,fy:0,face:.32}});return calls;
}
test('a surviving trail keeps its bearing when the body clip changes underneath it',()=>{
  for(const [id,frame] of [['latchcut',24],['acidSlide',12],['matron.web',8]]){
    const a=draws(scores[id],frame-.0001,'trail'),b=draws(scores[id],frame+.0001,'trail');
    assert.ok(a.length && a.length===b.length,id);
    a.forEach((p,i)=>assert.ok(Math.hypot(...p.slice(3,6).map((v,k)=>v-b[i][k+3]))<.001,id));
  }
});
test('an offset plume emits its first cohort on its own first frame; closing rings dim before cutoff',()=>{
  const s=scores.fuseTack,plume=s.tracks.find(t=>t.channel==='dust'),birth=startOf(s,plume);
  assert.equal(draws(s,birth-.01,'dust').length,0);assert.equal(draws(s,birth,'dust').length,1);
  const r=scores.tracerIndex,orbit=r.tracks.find(t=>t.phase==='Dissipation' && t.channel==='orbit'),end=startOf(r,orbit)+orbit.length;
  const gain=f=>draws(r,f,'orbit')[0]?.[8]??0;
  assert.ok(gain(end-3)>gain(end-1) && gain(end-1)>gain(end-.01));assert.ok(gain(end-.01)<.001);assert.equal(gain(end),0);
});
test('editor rejects an overlapping body, a non-settling last note and an invalid material',()=>{
  for(const edit of [s=>s.tracks.push({...s.tracks.find(t=>t.channel==='body')}),s=>s.tracks.find(t=>t.channel==='dust').keys.at(-1)[1]=.9,s=>s.tracks.find(t=>t.channel==='body' && t.phase==='Dissipation').shape='missing']){
    const s=structuredClone(scores.burstRifle);edit(s);assert.throws(()=>validate(s));
  }
});

test('a hostile editor export cannot place a release in the cancellable warning window',()=>{
  for(const channel of ['body','glint','hit','shake','trail','dust']){
    const s=structuredClone(scores['regent.draft']);
    s.tracks.push({channel,phase:'Anticipation',trigger:'open',offset:0,length:1,keys:[[0,.5],[1,0]],easing:'easeOut'});
    assert.throws(()=>validate(s),/warning cannot release|committed contact|emitter/);
  }
});

// The emitter bounds, not a brightness threshold, determine when the bright edge is gone.
test('V8: bright filaments, rims and glints end two frames before the last dust or body',()=>{
  const last=(s,channels)=>Math.max(...s.tracks.filter(t=>channels.includes(t.channel)).map(t=>startOf(s,t)+t.length));
  for(const s of all){
    const light=last(s,['trail','orbit','decal','glint']), dull=last(s,['dust','body']);
    if(Number.isFinite(light) && Number.isFinite(dull)) assert.ok(dull-light>=2,`${s.id}: light ${light}, residue ${dull}`);
  }
});
