import assert from 'node:assert/strict';
import test from 'node:test';
import { AudioSys } from '../src/ui/audio.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { castSkill } from '../src/sim/skills.js';
import { startBoss, updateBoss } from '../src/sim/boss.js';
import { tickBlade } from '../src/sim/blade.js';
import { LiveScores } from '../src/ui/live-scores.js';

const map=generateWorld(192,{annex:true});
map.fillRect(45,60,159,139,0);
const dt=1/60, site={x:100,z:100,hx:12,hz:12,r:12};
function room(classId='rifleman') {
  const r=new Raid({world:map,mode:'sandbox',classId}), p=r.player, live=new LiveScores();
  Object.assign(p,{x:100,z:100,face:0}); r.world.place(p); live.bind(r);
  return {r,p,live,cast:(slot,x=106,z=100)=>castSkill(r,slot,{mx:0,mz:0,aimX:x,aimZ:z})};
}
const ids=l=>l.transport.casts.map(c=>c.score.id);
function hear(l) {
  const notes=[];
  for(let i=0;i<150 && l.transport.casts.length;i++) l.transport.advance(dt,n=>notes.push(n));
  return notes;
}

test('a portal previews on the real lead; a removed or full mouth stays silent and a later successful spawn plays exactly once',()=>{
  for(const outcome of ['notch','cap','second beat','both beats']) {
    const {r,live}=room();startBoss(r,'works',site);
    live.transport.clear();const B=r.boss;
    Object.assign(B,{intro:0,atkT:100,loomT:100,addT:0});B.e.speed=0;
    updateBoss(r,.01);const g=B.portal;assert.ok(g);
    updateBoss(r,g.lead-dt);
    assert.deepEqual(ids(live),[],outcome);
    const [prep]=live.windups(r);assert.equal(prep.score.id,'matron.portal');assert.equal(prep.state.phase,'Anticipation');
    if(outcome==='notch')B.e.hp=.69*B.e.maxHp;
    if(outcome==='cap' || outcome==='second beat')r.groups.boss.alive=8;
    updateBoss(r,dt+.0001);
    const portals=()=>live.transport.casts.filter(c=>c.score.id==='matron.portal');
    assert.equal(portals().length,outcome==='both beats'?1:0);
    if(outcome==='second beat')r.groups.boss.alive=0;
    updateBoss(r,g.beat);
    const count=outcome==='both beats'?2:outcome==='second beat'?1:0;
    assert.equal(r.enemies.filter(e=>e.group==='boss' && !e.dead).length,count);
    assert.equal(portals().length,Math.min(1,count));
    if(count){const {score,anchor,frame}=portals()[0];assert.deepEqual([anchor.x,anchor.fy,anchor.z],[g.x,g.fy,g.z]);assert.equal(frame,score.wind-1);}
  }
});

test('Latchcut target loss during the first leap has no hit cue, release, damage or payment; first committed landing owns one slash',()=>{
  for(const lost of [true,false]){
    const {r,p,live,cast}=room('blade'), e=r.spawnEnemy('dummy',104,100);
    e.hp=e.maxHp=1000;p.momentum=20;
    cast('m2',e.x,e.z);assert.equal(p.chain.target,e);assert.deepEqual(ids(live),[]);
    r.time=p.chain.due-dt;tickBlade(r,p);
    assert.equal(live.windups(r)[0].state.phase,'Anticipation');
    e.dead=lost;r.time+=dt;tickBlade(r,p);
    if(lost){assert.equal(p.chain,null);assert.equal(p.momentum,20);assert.equal(e.hp,1000);assert.deepEqual(hear(live),[]);}
    else {assert.equal(p.chain.landings,1);assert.ok(e.hp<1000);assert.equal(p.momentum,0);
      const [c]=live.transport.casts;assert.deepEqual([c.anchor.x,c.anchor.z],[p.x,p.z]);assert.ok(live.claimed.has(r.events.find(ev=>ev.name==='slash3')));assert.deepEqual(hear(live),['slash3']);}
  }
});

test('Fuse Tack keeps the operator footprint and leaves the Double’s separate deploy sound intact',()=>{
  const {r,p,cast,live}=room('seamwright');cast('r');live.transport.clear();r.events.length=0;
  const double=r.summons.find(s=>s.kind==='double');double.x=p.x+4;double.z=p.z+3;p.charges=1;
  cast('m2');const poles=r.areas.filter(a=>a.kind==='trap');assert.deepEqual(poles.map(a=>a.by),['operator','double']);
  const [c]=live.transport.casts;assert.deepEqual(ids(live),['fuseTack']);assert.deepEqual([c.anchor.x,c.anchor.z],[poles[0].x,poles[0].z]);
  assert.notDeepEqual([c.anchor.x,c.anchor.z],[poles[1].x,poles[1].z]);
  const sounds=r.events.filter(e=>e.name==='deploy');assert.deepEqual(sounds.map(e=>live.claimed.has(e)),[true,false]);
});

test('Wither Cloud and a manually primed Offset Break release at the real cloud or fuse instead of the caster',()=>{
  const tox=room('toxic');tox.cast('m2');const lob=tox.r.projectiles.at(-1);
  assert.deepEqual(ids(tox.live),[]);tox.r.updateProjectiles(lob.T-dt);
  assert.equal(tox.live.windups(tox.r)[0].state.phase,'Anticipation');tox.r.updateProjectiles(dt+.0001);
  const cloud=tox.r.areas.find(a=>a.kind==='cloud'), [cast]=tox.live.transport.casts;
  assert.equal(cast.score.id,'witherCloud');assert.equal(cast.anchor.x,cloud.x);assert.notEqual(cast.anchor.x,tox.p.x);
  assert.deepEqual(hear(tox.live),['hiss']);assert.ok(tox.live.claimed.has(tox.r.events.find(e=>e.name==='hiss')));
  const sv=room('surveyor'), marks=[sv.r.spawnEnemy('dummy',105,100),sv.r.spawnEnemy('dummy',110,100)];
  for(const e of marks)e.st.offsetMark=true;sv.p.readerMarks=marks;sv.cast('m2');
  const fuses=sv.r.areas.filter(a=>a.kind==='readerFuse');assert.equal(fuses.length,2);assert.deepEqual(ids(sv.live),[]);
  sv.r.updateAreas(fuses[0].life+.001);assert.deepEqual(ids(sv.live),['offsetBreak']);assert.equal(sv.live.transport.casts[0].anchor.x,marks[0].x);
});

test('the first accepted burst round submits one visual score; a fully denied burst never reaches impact',()=>{
  for(const denied of [true,false]){
    const {r,p,live,cast}=room();cast('m1');assert.deepEqual(ids(live),[]);p.hidden=denied;
    for(const timer of r.timers)timer.fn();
    const native=r.events.filter(e=>e.name==='shot');assert.equal(native.length,denied?0:3);
    assert.deepEqual(native.map(e=>live.claimed.has(e)),denied?[]:[false,false,false]);
    assert.deepEqual(hear(live),denied?[]:['shot']);
  }
});

test('Spitter and Mote contacts own one sound, with only the Mote’s actual beam claimed; a distant strike keeps native playback',()=>{
  for(const kind of ['mote','spitter']) for(const distant of [false,true]) {
    const {r,p,live}=room(),e=r.spawnEnemy(kind,distant?148:106,100);e.aimX=p.x;e.aimZ=p.z;e.windupMax=.5;
    r.events.length=0;r.enemyStrike(e,Math.abs(e.x-p.x));const name=kind==='mote'?'rail':'spit';
    const sfx=r.events.filter(ev=>ev.name===name);assert.equal(sfx.length,1);assert.equal(live.claimed.has(sfx[0]),!distant);
    if(kind==='mote'){const beam=r.events.find(e=>e.t==='beam');assert.ok(beam);assert.equal(live.claimed.has(beam),!distant);}
    const heard=[...sfx.filter(e=>!live.claimed.has(e)).map(e=>e.name),...hear(live)];assert.deepEqual(heard,[name]);
  }
});

test('Plague Burst and Pattern Double put their release on the infected host or summon while posing the operator',()=>{
  for(const [actor,kind] of [['toxic','plagueBurst'],['seamwright','patternDouble']]) {
    const {r,p,live,cast}=room(actor),target=r.spawnEnemy('dummy',110,100);
    if(actor==='toxic'){assert.equal(cast('r',95,95),false);assert.deepEqual(ids(live),[]);}
    assert.equal(cast('r',target.x,target.z),true);
    const site=actor==='toxic'?target:r.summons.find(s=>s.kind==='double');
    assert.deepEqual(ids(live),[kind]);const {anchor}=live.transport.casts[0];
    assert.equal(anchor.actor,p);assert.deepEqual([anchor.x,anchor.z],[site.x,site.z]);assert.notDeepEqual([site.x,site.z],[p.x,p.z]);
    assert.ok(live.claimed.has(r.events.find(e=>e.name==='ult')));
  }
});


test('all three real burst rounds start one voice on their firing ticks even during a finisher',()=>{
  for(const overlap of [false,true]){
    const {r,p,live,cast}=room();const input={mx:0,mz:0,aimX:p.x+6,aimZ:p.z};
    const audio=new AudioSys(),starts=[],fired=[];let tick=0;
    audio.ctx={state:'running',currentTime:1,createGain:()=>({gain:{},connect(){}}),
      createBufferSource:()=>({connect(){},start(){starts.push(tick);}})};
    audio.samples.set('shot',{});
    // Other sounds are irrelevant here; preserve the real limiter and source start for shot.
    const play=audio.play.bind(audio);audio.play=(cue,...args)=>{if(cue==='shot')play(cue,...args);};
    if(overlap) {r.onPresentation('threeStrike.finisher',p);live.transport.advance(4/60);}
    cast('m1');
    for(;tick<15;tick++){
      audio.ctx.currentTime=1+tick/60;stepRaid(r,dt,input);
      for(const e of r.events) if(e.name==='shot'){fired.push(tick);if(!live.claimed.has(e))audio.play(e.name);}
      r.events.length=0;live.draw({build(){}},{render(){}},r,input,dt,1,audio,{hitStop:true});
    }
    assert.deepEqual(fired,[0,4,8]);assert.deepEqual(starts,fired);
  }
});

test('a resolved Blade M1 dispatches its slash cue no later than the damage frame', () => {
  const {r, p, live} = room('blade');
  const target = r.spawnEnemy('dummy', p.x + 2, p.z);
  const aim = {mx:0, mz:0, aimX:target.x, aimZ:target.z, aimPick:target.id};
  const damage = [], slash = [];
  r.events.length = 0;
  for (let frame = 0; frame < 12; frame++) {
    stepRaid(r, dt, {...aim, m1:frame === 0});
    for (const e of r.events.splice(0)) {
      if (e.t === 'dmg' && e.x === target.x && e.z === target.z) damage.push(frame);
      if (e.t === 'sfx' && e.name === 'slash') assert.ok(live.claimed.has(e));
    }
    live.draw({build(){}}, {render(){}}, r, aim, dt, 1, {
      play(cue) { if (cue === 'slash') slash.push(frame); }
    });
  }
  assert.deepEqual(damage, [0]);
  assert.equal(slash.length, 1);
  assert.ok(slash[0] <= damage[0], `slash frame ${slash[0]}, damage frame ${damage[0]}`);
});

test('Blade hit and whiff share the cast body and slash voice; only a hit marks the target and dispatches contact, and neither owns the lens',()=>{
  for(const hit of [false,true]){
    const {r,p,live}=room('blade'),target=r.spawnEnemy('dummy',p.x+2.2,p.z+(hit?0:9));
    const aim={mx:0,mz:0,aimX:p.x+2.2,aimZ:p.z,aimPick:hit?target.id:0};
    p.crit=0;r.events.length=0;
    const voices=[],castBody=[];let targetFlash=0;
    for(let f=0;f<60;f++){
      stepRaid(r,dt,{...aim,m1:f===0});targetFlash=Math.max(targetFlash,target.hitFlash);
      for(const e of r.events.splice(0))if(e.t==='sfx' && !live.claimed.has(e))voices.push(e.name);
      live.draw({build(){}},{render(){}},r,aim,dt,1,{play:cue=>voices.push(cue)});
      for(const {score,state} of live.transport.casts){
        assert.equal(score.id,'threeStrike');
        if(state.phase==='Impact')castBody.push([score.body,state.channels.body]);
        for(const ch of ['radial','color','distortion','vignette','blur','zoom','negativeLines','shake'])assert.equal(state.channels[ch],undefined,ch);
      }
    }
    assert.deepEqual(castBody,[['shear',.83]]);assert.equal(targetFlash>0,hit);
    assert.deepEqual(voices.filter(v=>v==='slash' || v==='contact').sort(),hit?['contact','slash']:['slash']);
  }
});
