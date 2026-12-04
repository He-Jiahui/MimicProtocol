import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { castSkill, tickBarrage } from '../src/sim/skills.js';
import { tickBlade } from '../src/sim/blade.js';
import { slam, startBoss } from '../src/sim/boss.js';
import { generateWorld } from '../src/sim/world.js';
import { Scene } from '../src/render/scene.js';
import { FX } from '../src/render/field-events.js';
import { Hud } from '../src/ui/hud.js';
import { LiveScores } from '../src/ui/live-scores.js';
import { threatSound } from '../src/ui/threat-sound.js';
import { scores } from '../src/vfx/library.js';

const map=generateWorld(192,{annex:true}); map.fillRect(45,60,159,139,0);
const dt=1/60, input={mx:1,mz:0,aimX:106,aimZ:100}, quiet={play(){}}, renderer={render(){}};
function room(classId) {
  const raid=new Raid({world:map,mode:'sandbox',classId}), p=raid.player, live=new LiveScores();
  Object.assign(p,{x:100,z:100,face:0,crit:0}); map.place(p); live.bind(raid);
  return {raid,p,live,cast:slot=>castSkill(raid,slot,input),draw:()=>live.draw({build(){}},renderer,raid,input,dt,1,quiet)};
}

test('the live rail and Shearwake rank the confirmed blow; a whiff still draws its body and sounds once',()=>{
  for(const [actor,slot,id,rank] of [['rifleman','m2','piercingLine',2],['blade','r','shearwake',3]]) for(const hit of [true,false]) {
    const {raid,p,live,cast}=room(actor), body=raid.spawnEnemy('dummy',p.x+2,p.z+(hit?0:12));
    const hp=body.hp; raid.events.length=0;
    // Even a fresh unrelated mark in the raid queue is not proof about this cast.
    raid.emit({t:'hitmark',id:999,crit:true,type:'skill',source:'Unrelated'}); cast(slot);
    assert.equal(body.hp<hp,hit,id); const [c]=live.transport.casts;
    assert.equal(c.score.id,id); assert.equal(c.score.rank,rank); assert.equal(c.rank,hit?rank:0);
    const cues=[]; let bodies=0, owned=0;
    for(let f=0;f<20;f++) {
      live.draw({build(){}},renderer,raid,input,dt,1,{play:v=>cues.push(v)});
      if(c.state.channels.body>0)bodies++; if(live.transport.focus===c && c.state.channels.shake>0)owned++;
      if(!hit) assert.notEqual(live.transport.focus,c,id+' cannot borrow the lens on a miss');
    }
    assert.ok(bodies>0,id); assert.equal(owned>0,hit,id);
    assert.equal(cues.filter(v=>v===c.score.sound).length,1,id);
  }
});

test('a paid sentry placement and a live infection are confirmed outcomes without a damage number',()=>{
  const sentry=room('summoner'); sentry.p.reserve=100; const gun=sentry.cast('m2');
  assert.ok(sentry.raid.summons.includes(gun)); assert.equal(sentry.live.transport.casts[0].rank,2);
  const toxic=room('toxic'); assert.equal(toxic.cast('r'),false); assert.equal(toxic.live.transport.casts.length,0);
  const host=toxic.raid.spawnEnemy('dummy',input.aimX,input.aimZ); assert.ok(toxic.cast('r'));
  assert.ok(host.st.plagueT>0); assert.equal(toxic.live.transport.casts[0].rank,3);
});

test('starting a roll earns no rank until the simulation moves the operator',()=>{
  const {p,raid,live,cast,draw}=room('rifleman'); cast('s'); const [roll]=live.transport.casts;
  const start=p.x; draw(); assert.equal(p.x,start); assert.equal(roll.rank,0); assert.equal(live.transport.focus,null);
  stepRaid(raid,dt,input); draw(); assert.ok(p.x>start); assert.equal(roll.rank,2);
});

// Exercise the two mutually exclusive HUD consumers: projected icon or bearing arrow.
function warningHud(t,raid,scene) {
  const previous=globalThis.window; globalThis.window={devicePixelRatio:1};
  t.after(()=>{if(previous===undefined)delete globalThis.window;else globalThis.window=previous;});
  const signals={naturalWidth:512}, hud=Object.assign(Object.create(Hud.prototype),{signals,nums:[],arcs:[],scr:[],
    overlay:{width:800,height:600,clientWidth:800,clientHeight:600}}); hud.resetHitMark();
  const e=raid.boss.e;
  for(const on of [true,false]) {
    const calls=[];
    hud.ctx=new Proxy({}, {get:(target,k)=>target[k]??((...args)=>{calls.push([k,target.fillStyle,...args]);})});
    scene.toScreen=(x,y,z,w,h,out)=>{out[0]=400;out[1]=200;return on && x===e.x && z===e.z;};
    hud.drawOverlay(raid,scene,dt,{ndcX:0,ndcY:0});
    if(on) assert.ok(calls.some(([op,,img])=>op==='drawImage' && img===signals),'projected warning icon');
    else assert.ok(calls.some(([op,col])=>op==='fill' && col==='#ffffff'),'white threat bearing');
  }
}

test('a real Matron slam preview keeps its cone, bearing, icon and charge voice over a fading R without owning the lens',t=>{
  const {raid,p,live}=room('rifleman'); startBoss(raid,'works',{x:100,z:100,r:12,hx:12,hz:12});
  live.transport.clear(); raid.events.length=0; slam(raid,raid.boss);
  const e=raid.boss.e, area=raid.areas.find(a=>a.kind==='tele' && a.encounter===raid.boss);
  area.t=area.life-dt; e.windupT=dt; const sound=raid.events.find(ev=>ev.name==='charge');
  assert.ok(sound && !live.claimed.has(sound)); assert.equal(threatSound(sound,p,{ex:0,ez:0,tx:1,tz:0}).label,'Incoming charge');
  const gpu={globals:new Float32Array(8192),post:new Float32Array(16),opts:{},height:600,canvas:{clientWidth:800,clientHeight:600},render(){}};
  const scene=new Scene(gpu); scene.bindRaid(raid); const tells=[];
  const sprite=scene.sprite.bind(scene); scene.sprite=(...args)=>{if(args[7]===FX.tell)tells.push(args); return sprite(...args);};
  const r=scores.barrage; live.transport.start(r,{actor:p,x:p.x,z:p.z},r.wind,r.phases.Dissipation[0]+3);
  live.draw(scene,gpu,raid,input,dt,4/3,quiet);
  const warning=scene.scoreView.casts.find(c=>c.score.id==='matron.slam');
  assert.ok(warning && warning.state.channels.rumble>0); assert.equal(warning.state.channels.shake??0,0);
  assert.ok(tells.some(a=>a[0]===area.x && a[2]===area.z && a[3]===area.r && a[10]===area.angle && a[11]===area.half),'actual floor cone');
  warningHud(t,raid,scene);
  const focus=scene.scoreView.focus; assert.equal(focus.score.id,'barrage'); assert.ok(focus.state.channels.shake/7>.05);
  assert.equal(warning.score.rank,3);
  live.transport.clear(); live.draw(scene,gpu,raid,input,dt,4/3,quiet);
  assert.equal(scene.scoreView.focus,null,'a lone zero-lens warning has no lens owner');
});

test('a nonzero preview uses the same rank protection and release threshold as a committed cast',()=>{
  // No shipped hostile wind-up has optics on this tip. Inject a sampled warning
  // state to distinguish priority arbitration from simply forbidding every preview.
  const {raid,p,live}=room('rifleman'), scene={build(){}}, r=scores.barrage;
  for(const [warningId,start,shake,winner] of [
    ['walker.slash',r.phases.Dissipation[0]+2,.1,'barrage'],
    ['walker.slash',r.phases.Dissipation[0]+10,.1,'walker.slash'],
    ['matron.transition',r.wind-1,.36,'matron.transition'],
    ['matron.transition',r.wind-1,.34,'barrage'],
  ]) {
    live.transport.clear(); live.transport.start(r,{actor:p,x:p.x,z:p.z},r.wind,start);
    const score=scores[warningId], warning={score,rank:score.rank,anchor:{actor:{},x:p.x,z:p.z},
      state:{phase:'Anticipation',channels:{rumble:1,shake}}};
    live.windups=()=>[warning]; live.draw(scene,renderer,raid,input,dt,1,quiet);
    assert.equal(scene.scoreView.focus?.score.id,winner,`${warningId} shake=${shake} over R at ${start+1}`);
  }
});

test('Barrage earns its rank when its first round actually lands, never for a volley into empty ground',()=>{
  for(const hit of [false,true]) {
    const {raid,p,cast,live,draw}=room('rifleman');
    if(hit)raid.spawnEnemy('dummy',106,100); cast('r'); const [c]=live.transport.casts;
    assert.equal(c.rank,0); tickBarrage(raid,p,dt); assert.ok(raid.projectiles.length); assert.equal(c.rank,0);
    raid.updateProjectiles(.15); draw();
    assert.equal(raid.events.some(e=>e.t==='hitmark' && e.source==='Suppressive Barrage'),hit);
    assert.equal(c.rank,hit?3:0);
  }
});

test('the authored fuse can miss; a paid Offset Break ranks only the detonation that hit',()=>{
  for(const hit of [true,false]) {
    const {raid,p,live,cast,draw}=room('surveyor'), target=raid.spawnEnemy('dummy',106,100);
    target.st.offsetMark=true; p.readerMarks=[target]; cast('m2'); const fuse=raid.areas.find(a=>a.kind==='readerFuse');
    assert.ok(fuse); assert.deepEqual(live.transport.casts,[]);
    if(!hit)target.z+=15; raid.updateAreas(fuse.life+.001); draw();
    assert.equal(raid.events.some(e=>e.t==='hitmark' && e.source==='Offset Break'),hit);
    assert.equal(live.transport.casts[0].rank,hit?2:0);
  }
});

test('Seam Thrust and Latchcut use the real damage receipt, on opposite sides of the release callback',()=>{
  for(const [actor,slot,source,rank] of [['seamwright','m1','Seam Thrust',1],['blade','m2','Latchcut',2]]) for(const immune of [false,true]) {
    const {raid,p,live,cast,draw}=room(actor), target=raid.spawnEnemy('dummy',actor==='blade'?104:102,100);
    target.hp=target.maxHp=1000; target.invuln=immune; p.momentum=20; cast(slot);
    if(p.chain){raid.time=p.chain.due+.00001; tickBlade(raid,p);}
    draw(); const [c]=live.transport.casts;
    assert.ok(c,source+' still has its cast body'); assert.equal(raid.events.some(e=>e.t==='hitmark' && e.source===source),!immune);
    assert.equal(c.rank,immune?0:rank,source); if(c.score.local) assert.equal(live.transport.focus,null);
  }
});

test('overlapping copies and separate casts of the same skill receive only their own confirmed contact',()=>{
  const {p,raid,live,cast,draw}=room('rifleman'), target=raid.spawnEnemy('dummy',106,100); target.hp=target.maxHp=1000;
  cast('r'); const first=p.channel.origin; cast('r'); const second=p.channel.origin;
  castSkill(raid,'r',input,first); const instances=live.transport.casts; assert.equal(instances.length,3);
  const ranks=()=>instances.map(c=>c.rank); assert.deepEqual(ranks(),[0,0,0]);
  const receipt=(origin,copy)=>{raid.playerHit(target,5,'ballistic',{source:'Suppressive Barrage',origin,copy});draw();};
  receipt(first,true); assert.deepEqual(ranks(),[0,0,3]);
  receipt(second,false); assert.deepEqual(ranks(),[0,3,3]);
  receipt(first,false); assert.deepEqual(ranks(),[3,3,3]);
});

test('rebinding releases the original event emitter and passes each unchanged raid event through exactly once',()=>{
  const {raid:a}=room('rifleman'), {raid:b}=room('blade');
  const original=Raid.prototype.emit,seen=[];
  // A pre-existing event consumer must keep both its receiver and return convention.
  const sink=function(e){seen.push(this); original.call(this,e); return e;}; a.emit=b.emit=sink;
  const live=new LiveScores(); live.bind(a); live.bind(a);
  const first=Object.freeze({t:'hitmark',source:'Shearwake',type:'skill',id:3});
  const send=(r,e)=>{const before=r.events.length;assert.equal(r.emit(e),e);assert.equal(r.events.length,before+1);assert.equal(r.events.at(-1),e);};
  send(a,first); live.bind(b); assert.equal(a.emit,sink); send(a,first); send(b,first);
  live.bind(a); assert.equal(b.emit,sink); assert.deepEqual(seen,[a,a,b]);
});

test('Toxic Spit keeps its quiet local intake at 120 Hz even though its M1 cannot own the lens',()=>{
  const {raid,live,cast}=room('toxic');cast('m1');const levels=[];
  const ctx={state:'running',currentTime:1,createOscillator:()=>({frequency:{setTargetAtTime(){}},connect(){},start(){},stop(){}}),
    createGain:()=>({gain:{setTargetAtTime:v=>levels.push(v)},connect(){}})};
  const draw=seconds=>live.draw({build(){}},renderer,raid,input,seconds,1,{ctx,play(){}});
  // The first render has a partial frame since the press. The next 120 Hz
  // callback samples authored frame 3.25, inside the local intake [3,5).
  draw(.15/60); draw(1/120); const [c]=live.transport.casts;
  assert.ok(c.state.channels.rumble>0); assert.equal(live.transport.focus,null);
  assert.ok(levels.some(v=>v>0),'local audio is independent of lens ownership');
});

test('a confirmed elite body raises an ordinary M1 queue rank while its local lens stays closed',()=>{
  const {raid,live,cast,draw}=room('blade'), body=raid.spawnEnemy('walker',102,100);
  body.elite=['armored'];body.hp=body.maxHp=10000;cast('m1');draw();
  assert.ok(raid.events.some(e=>e.t==='hitmark' && e.id===body.id && !e.kill && !e.crit));
  assert.equal(live.transport.casts[0].rank,2);assert.equal(live.transport.focus,null);
});

test('an existing summon cannot confirm another press from its physical presence alone',()=>{
  const {raid,p,live,cast}=room('summoner');p.reserve=100;const gun=cast('m2');
  assert.equal(live.transport.casts[0].rank,2);
  raid.onPresentation('deploySentry',p,gun);assert.equal(live.transport.casts.at(-1).rank,0);
});
