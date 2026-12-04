import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from '../src/render/scene.js';
import { drawScore, writeScoreShake } from '../src/render/score-effects.js';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { LiveScores } from '../src/ui/live-scores.js';
import { scores, pickupFrames } from '../src/vfx/library.js';
import { sample, startOf } from '../src/vfx/score.js';

const world=generateWorld(457,{annex:true});
const raid=()=>new Raid({world,mode:'range'});
const renderer=()=>({globals:new Float32Array(8192),post:new Float32Array(16),opts:{},height:720,canvas:{clientWidth:1280,clientHeight:720},render(){}});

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
  const old=scores.barrage;live.transport.start(old,{x:p.x,z:p.z},old.wind,old.end-2);
  e.windupMax=.5;e.windupT=1/60;
  const draw=()=>live.draw(scene,gpu,r,{},1/60,1,audio);draw();
  assert.notEqual(scene.scoreView.focus?.score.id,'spitter.spit');assert.ok(ramps.at(-1)>0);assert.deepEqual(cues,[]);
  e.windupT=0;draw();assert.equal(ramps.at(-1),0);assert.ok(stops.at(-1)<=ctx.currentTime+.07);assert.deepEqual(cues,[]);
});

test('Barrage contact leaves the optical grade at rest; cover clears recovery shake without replay',()=>{
  const r=raid(),p=r.player,live=new LiveScores(),gpu=renderer(),scene=new Scene(gpu),audio={play(){}};
  const input={aimX:p.x,aimZ:p.z+2};live.bind(r);
  const draw=dt=>live.draw(scene,gpu,r,input,dt,1,audio);
  const grade=()=>[0,1,2,4,5,6,7,9,10,11,14].map(i=>gpu.post[i]);
  const shake=()=>Math.hypot(gpu.post[12]*1280,gpu.post[13]*720);
  draw(0); const rest=grade();
  live.transport.start(scores.barrage,{actor:p,x:p.x,z:p.z},pickupFrames(scores.barrage));
  draw(pickupFrames(scores.barrage)/60);
  assert.deepEqual(grade(),rest);
  for(let f=0;f<8 && !shake();f++) {draw(1/60);assert.deepEqual(grade(),rest);}
  assert.ok(shake()>0,'a readable contact recovery survived');
  live.clear(scene,audio);
  for(let frame=0;frame<12;frame++) {
    scene.build(r,input,0,1); assert.equal(shake(),0); assert.deepEqual(grade(),rest);
  }
  draw(1/60);assert.equal(live.transport.casts.length,0);assert.equal(shake(),0);
  r.onPresentation('barrage',p); draw(1/60);
  assert.equal(live.transport.casts.length,1);assert.deepEqual(grade(),rest);
});

test('camera shake uses a visible laser endpoint or the caster, and never wakes for a contact behind the camera',()=>{
  const gpu=renderer(), scene=new Scene(gpu), m=scene.cam.vp;
  m.fill(0);m[0]=m[5]=m[11]=1; // w=z; visible clip coordinates are x/z,y/z.
  const anchor={x:0,fy:0,z:-4,face:0}, state={channels:{shake:3},visual:0};
  const cast=(body,segments)=>writeScoreShake(scene,{state,score:{body,radius:1},anchor:{...anchor,segments}});
  const px=()=>Math.round(gpu.post[12]*1280);
  cast('laser',[{x2:0,y2:1,z2:3}]); assert.equal(px(),3);
  cast('shear'); assert.equal(px(),0);
  cast('laser',[{x2:10,y2:1,z2:3}]); assert.equal(px(),0,'offscreen far end does not rescue a hidden cast');
  anchor.z=4;cast('laser',[{x2:0,y2:1,z2:-1}]);assert.equal(px(),3,'visible caster still supplies the contact');
});

test('overlapping direct hit, kill, blast, hurt, heal and scan effects cannot alter the view grade',()=>{
  const r=raid(), {x,z}=r.player, gpu=renderer(), scene=new Scene(gpu), control=new Scene(renderer());
  const input={aimX:x,aimZ:z+2}, col=[1,.35,.5];
  // Lock only the camera motion to compare the complete post uniform with an idle twin.
  // Local event bodies and lights must still be present in the exercised scene.
  scene.opts.shake=control.opts.shake=0;
  scene.bindRaid(r); control.bindRaid(r);
  const effects=[{t:'hit',x:x+1,z,big:true},{t:'kill',x:x+1,z,big:true,col},
    {t:'explode',x:x+1,z,r:3,col},{t:'hurt',amount:60},{t:'heal'}];
  for(let i=0;i<20;i++) {
    r.scanFx=null;control.build(r,input,1/60,1);
    r.scanFx={x,z,t:i/60};scene.handleEvents(effects);scene.build(r,input,1/60,1);
    assert.deepEqual(gpu.post,control.r.post,`direct contacts on display frame ${i}`);
    assert.ok(scene.fieldFx.live.some(e=>e.type==='heal') && scene.fieldFx.live.some(e=>e.type==='blast'));
    assert.ok(scene.rings.length && scene.flashes.length);
  }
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
