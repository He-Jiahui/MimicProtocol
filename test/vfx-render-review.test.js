import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from '../src/render/scene.js';
import { drawScore } from '../src/render/score-effects.js';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { LiveScores } from '../src/ui/live-scores.js';
import { scores, pickupFrames } from '../src/vfx/library.js';
import { sample, startOf } from '../src/vfx/score.js';

const world=generateWorld(457,{annex:true});
const raid=()=>new Raid({world,mode:'range'});
const renderer=()=>({globals:new Float32Array(8192),post:new Float32Array(64),opts:{},height:720,canvas:{clientWidth:1280,clientHeight:720},render(){}});

test('hostile charge, contact and recovery pose keys leave the displayed attack timer at its authoritative value',()=>{
  const r=raid(),p=r.player,e=r.spawnEnemy('walker',p.x+1,p.z,{state:'hunt'}), scene=new Scene(renderer());
  const observed=[]; scene.drawEnemy=model=>{if(model.id===e.id)observed.push([model.windupT,model.windupMax,model.scale]);};
  const score=scores['walker.slash'], [hit,released]=score.phases.Impact;
  for(const [f,remaining] of [[hit-1,1/60],[hit,0],[released+1,0]]) {
    e.windupMax=.45; e.windupT=remaining;
    const state=sample(score,f),pose=state.channels.animation;
    assert.notEqual(pose,0);
    scene.scoreView={casts:[],focus:null,poses:new Map([[e,state.channels]])};
    scene.build(r,{aimX:p.x,aimZ:p.z+2},0,16/9);
    assert.deepEqual(observed.at(-1),[remaining,.45,(e.scale||1)*(1-.1*pose)]);
    assert.equal(e.windupT,remaining);
  }
});

test('the last subframe of a native spark release extinguishes its wheel without a light floor',()=>{
  const s=scores['titan.wave'], body=s.tracks.find(t=>t.channel==='body' && t.phase==='Dissipation'), end=startOf(s,body)+body.length;
  function brightness(f){
    const state=sample(s,f);state.channels={body:state.channels.body};let peak=0;
    drawScore({by:0,streak:(...args)=>{peak=Math.max(peak,args[8]);}},{score:s,state,anchor:{x:0,fy:0,z:0}});
    return peak;
  }
  assert.ok(brightness(end-1)>0); assert.ok(brightness(end-.02)<.000001);assert.equal(brightness(end),0);
});

test('a live warning voices its own intake over quiet old dust, and cancellation cannot fire or sustain it',()=>{
  const r=raid(), live=new LiveScores(), p=r.player, e=r.spawnEnemy('spitter',p.x+2,p.z,{state:'hunt'});
  live.bind(r); const scene={build(){}}, gpu=renderer(), cues=[],ramps=[], stops=[];
  const ctx={state:'running',currentTime:10,createOscillator:()=>({frequency:{setTargetAtTime(){}},connect(){},start(){},stop:t=>stops.push(t)}),createGain:()=>({gain:{setTargetAtTime:v=>ramps.push(v)},connect(){}})};
  const audio={ctx,play:s=>cues.push(s)};
  const old=scores['threeStrike.finisher'];live.transport.start(old,{x:p.x,z:p.z},old.wind,old.end-2);
  e.windupMax=.5;e.windupT=1/60;
  const draw=()=>live.draw(scene,gpu,r,{},1/60,1,audio,{hitStop:true});draw();
  assert.equal(scene.scoreView.focus.score.id,'spitter.spit');assert.ok(ramps.at(-1)>0);assert.deepEqual(cues,[]);
  e.windupT=0;draw();assert.equal(ramps.at(-1),0);assert.ok(stops.at(-1)<=ctx.currentTime+.07);assert.deepEqual(cues,[]);
});

test('interrupting a retained finisher clears its submitted post on the first covered build, without replay on uncover',()=>{
  const r=raid(),p=r.player,live=new LiveScores(),gpu=renderer(),scene=new Scene(gpu),audio={play(){}};
  const input={aimX:p.x,aimZ:p.z+2};live.bind(r);
  const cast=()=>r.onPresentation('threeStrike.finisher',p);
  const draw=dt=>live.draw(scene,gpu,r,input,dt,1,audio,{hitStop:true});
  const steps=pickupFrames(scores['threeStrike.finisher']);
  cast();draw(steps/60);assert.equal(gpu.post[38],1);
  // The raid caller explicitly clears on opening map/bag/pause, then rebuilds
  // at dt=0. A zero-duration inspection by itself is not an interrupt.
  draw(0);assert.equal(gpu.post[38],1);
  live.clear(scene,audio);
  for(let frame=0;frame<120;frame++){
    scene.build(r,input,0,1);assert.ok(gpu.post.subarray(32,44).every(v=>v===0));
  }
  draw(1/60);assert.equal(live.transport.casts.length,0);assert.equal(gpu.post[38],0);
  cast();draw(steps/60);assert.equal(gpu.post[38],1);
});

test('filaments expand twice as far as their heads travel, including on a short blocked and sloping laser trace',()=>{
  const head=call=>call.slice(3,6), tail=call=>call.slice(0,3), dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
  for(const [id,segment] of [['threeStrike',null],['piercingLine',{x:2,y:.8,z:0,x2:2,y2:.875,z2:.1}]]){
    const s=scores[id], lane=s.tracks.find(t=>t.channel==='trail'), born=startOf(s,lane);
    const anchor={x:2,fy:0,z:0,face:Math.PI,segments:segment?[segment]:undefined};
    const get=f=>{
      const state=sample(s,f),calls=[];state.channels={trail:state.channels.trail};
      drawScore({by:0,streak:(...args)=>calls.push(args)},{score:s,state,anchor});return calls[0];
    };
    const a=get(born), b=get(born+.5), travel=dist(head(a),head(b)), growth=dist(head(b),tail(b))-dist(head(a),tail(a));
    assert.ok(travel>0,id); assert.ok(Math.abs(growth/travel-2)<1e-8,id);
    if(segment){
      // The actor faces along -x; both ends of the beam must follow its measured +z slope instead.
      for(const call of [a,b,get(born+lane.life-.01)]) for(const [x,y,z] of [head(call),tail(call)]) {
        assert.equal(x,2);assert.ok(z>=0 && z<=.1);assert.ok(Math.abs(y-(.8+z*.75))<1e-8);
      }
    }
  }
});

test('a fading portal, crown and orb stop occluding the scene before the body clip disappears',()=>{
  for(const id of ['titan.call','matron.intro','spitter.spit']){
    const s=scores[id],body=s.tracks.find(t=>t.channel==='body' && t.phase==='Dissipation'),start=startOf(s,body);
    function opacity(f){
      const state=sample(s,f),calls=[];state.channels={body:state.channels.body};
      drawScore({by:0,sprite:(...args)=>calls.push(args)},{score:s,state,anchor:{x:0,fy:0,z:0}});
      return calls[0]?.[8]??0; // c.x drives coverage of the native gate/horizon material.
    }
    assert.ok(opacity(start)>.1,id);assert.ok(opacity(start+body.length-.02)<.001,id);
  }
});
