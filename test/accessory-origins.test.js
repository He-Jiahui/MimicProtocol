import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { castSkill } from '../src/sim/skills.js';
import { SENSORS } from '../src/sim/accessory-data.js';

const world=generateWorld(192,{annex:true});
function room(classId,tree={}) {
  const r=new Raid({world,seed:13,mode:'sandbox',classId,tree}), p=r.player;
  r.world.fillRect(62,80,135,120,0); r.world.setFloor(62,80,135,120,0);
  Object.assign(p,{x:82,z:100,face:0,crit:0}); r.world.place(p);
  const aim=at=>({aimX:at.x,aimZ:at.z,mx:1,mz:0});
  const target=(x=2,z=0)=>{const e=r.spawnEnemy('dummy',p.x+x,p.z+z);e.hp=e.maxHp=100000;return e;};
  const events=[],emit=r.runeEvent.bind(r);
  r.runeEvent=(type,c)=>{events.push({type,...c});return emit(type,c);};
  const cast=(slot,at=p)=>{assert.notEqual(castSkill(r,slot,aim(at)),false,`${classId} ${slot}`);return r.lastSkillOrigin;};
  const run=(seconds,at=p)=>{for(let i=0;i<Math.ceil(seconds*60);i++)r.step(1/60,{...aim(at),mx:0});};
  const hit=(source,origin)=>{const a=events.filter(x=>x.type==='skillDamage'&&x.source===source);assert.ok(a.some(x=>x.origin===origin),`${classId} ${source} wanted ${origin?.slot}#${origin?.castId}, got ${a.map(x=>x.origin?.slot+'#'+x.origin?.castId)}`);};
  return {r,p,cast,target,run,events,hit,aim};
}

test('Rifleman timers, rounds, Suppression and discharge keep their paid press; a copy is not a new cast',()=>{
  const {r,p,cast,target,run,events,hit,aim}=room('rifleman');
  const a=target(3), b=target(5);const m1=cast('m1',a);const s=cast('s',a);p.dash=null;
  run(.4,a);hit('Burst Rifle',m1);
  a.st.supp=3;r.asp.add('twinned');r.fillResource();r.castM2(aim(a));const m2=r.lastSkillOrigin;
  run(.4,a);hit('Piercing Line',m2);hit('Suppression burst',m2);
  assert.ok(events.some(x=>x.type==='skillDamage'&&x.source==='Piercing Line'&&x.origin===m2&&x.copy));
  assert.equal(events.filter(x=>x.type==='cast'&&x.slot==='m2').length,1);
  const ult=cast('r',a);run(.6,b);hit('Suppressive Barrage',ult);
  assert.equal(events.find(x=>x.type==='cast'&&x.origin===s).slot,'s');
  const line=room('rifleman',{lingeringFire:1,broadAperture:1,lineDischarge:1});const host=line.target(3);line.target(5);host.st.supp=2;
  const beam=line.cast('m2',host);line.hit('Line Discharge',beam);
});

test('Blade cuts, dash, landing, delayed echo and refreshed Red Fray return to their own cast',()=>{
  const {r,p,cast,target,run,events,hit}=room('blade');const a=target(2);
  const m1=cast('m1',a);hit('Three-Strike Combo',m1);p.dash=null;
  const s=cast('s',a);r.movePlayer(.03,{mx:0,mz:0},0);p.dash=null;hit('Lunge Dash',s);
  const ult=cast('r',a);p.momentum=100;r.asp.add('twinned');const m2=cast('m2',a);
  run(1.2,a);hit('Latchcut',m2);hit('Shearwake',ult);hit('Red Fray',ult);
  assert.ok(events.some(x=>x.source==='Latchcut'&&x.origin===m2&&x.copy));
});

test('Summoner sentry and scheduled wing bombs retain their owner after independent grenade casts',()=>{
  const {r,p,cast,target,run,events,hit}=room('summoner');const a=target(5);
  const m2=cast('m2',{x:p.x+1,z:p.z});const wing=(p.radio=100,cast('r',a));
  run(1.5,a);const m1=cast('m1',a);run(1.6,a);
  hit('Deploy Sentry',m2);hit('Marker Grenade',m1);hit('Switchyard Flight',wing);
  assert.ok(events.filter(x=>x.source==='Switchyard Flight'&&x.origin===wing).length>=2,'opening and later bomb');
  cast('s',a);
});

test('Toxic Venom changes owners on reapplication; cloud rupture, infection and death cloud preserve origin',()=>{
  const {r,p,cast,target,run,hit}=room('toxic');const a=target(2),b=target(2.8);
  const m1=cast('m1',a);run(.4,a);hit('Toxic Spit',m1);hit('Venom',m1);
  const m2=cast('m2',a);run(1,a);hit('Wither Cloud',m2);hit('Venom rupture',m2);
  const slide=cast('s',a);r.movePlayer(r.skillBuild.slots.s.params.duration,{mx:0,mz:0},0);
  const pool=r.areas.find(x=>x.kind==='pool');assert.equal(pool.origin,slide);
  for(let i=0;i<r.skillBuild.slots.s.params.ticksPerStack;i++)pool.onTick(a);
  r.dotT=0;r.updateDots(.25);hit('Venom',slide);
  const ult=cast('r',b);r.dotT=0;r.updateDots(.25);hit('Plague Burst',ult);
  r.killEnemy(b);r.updateAreas(.25);hit('Plague death cloud',ult);
});

test('Seamwright repeated blasts, traveling sparks and both deliveries from Pattern Double have separate origins',()=>{
  const {r,p,cast,target,run,events,hit}=room('seamwright');const a=target(2);
  const m1=cast('m1',a);hit('Seam Thrust',m1);r.fillResource();
  const m2=cast('m2',a);const alt=cast('m2',{x:a.x+2,z:a.z});
  const ult=cast('r',a);const other=cast('m1',a);run(4.5,a);
  hit('Fuse Tack',m2);hit('Fuse Tack',alt);hit('Fuse Tack link',m2);
  assert.ok(events.filter(x=>x.source==='Fuse Tack'&&x.origin===m2).length>1,'repeat blast');
  hit('Pattern Double thrust',ult);hit('Pattern Double trap',ult);hit('Seam Thrust',other);cast('s',a);
});

test('Surveyor mark, explicit M2, tether burns and stake pulses with the Offset Break meter label do not cross slots',()=>{
  const {r,p,cast,target,run,events,hit}=room('surveyor');const a=target(3),b=target(4);
  const m1=cast('m1',a);run(.4,a);hit('Tracer Index',m1);
  const m2=cast('m2',a);p.deathMarks=2;const ult=cast('r',a);run(4,a);
  hit('Offset Break',m2);hit('Datum Stake burn',ult);hit('Stake pulse',ult);
  const second=cast('m1',a);run(.4,a);r.killEnemy(a);run(.7,b);
  const death=events.find(x=>x.source==='Offset Break'&&x.origin.castId===second.castId);
  assert.equal(death?.origin.slot,'m2');cast('s',b);
});

test('Melee interaction is a fresh M1 press; raw allied or vehicle damage has no skill or kill origin',()=>{
  const {r,events,target,hit}=room('surveyor');const a=target();
  r.completeInteract({type:'strike',st:a});const press=events.find(x=>x.type==='cast');
  assert.equal(press.slot,'m1');hit('Melee strike',press.origin);
  r.damageEnemy(a,2e5,{ram:true,playerSource:'Bumper'});
  assert.equal(events.filter(x=>x.type==='kill').length,0);
});

test('All classes have a real cast sensor for each kit slot, including nondamaging S; refusals are silent',()=>{
  for(const [slot,id] of Object.entries({m1:'trigger_cam',m2:'breech_relay',s:'slip_coil',r:'apex_switch'}))assert.equal(SENSORS[id].slot,slot);
  const {r,aim,events,p}=room('seamwright');p.charges=0;assert.equal(castSkill(r,'m2',aim(p)),false);assert.equal(events.length,0);
});

test('passive follow-ups inherit the triggering hit, and a Twinned delayed trap is still a copy',()=>{
  const rifle=room('rifleman');const a=rifle.target(2);rifle.target(3);rifle.r.asp.add('rending');a.st.supp=1;
  const m2=rifle.cast('m2',a);rifle.hit('Rending',m2);
  rifle.r.latent.add('hollow_heart');a.hp=1;rifle.r.rCombat.chance=chance=>chance===.25;
  rifle.r.completeInteract({type:'strike',st:a});const melee=rifle.events.find(x=>x.type==='cast'&&x.origin.behavior==='meleeStrike');
  rifle.hit('Hollow Heart',melee.origin);
  const seam=room('seamwright');const e=seam.target(2);seam.r.asp.add('twinned');seam.r.fillResource();
  assert.ok(seam.r.castM2(seam.aim(e)));const origin=seam.r.lastSkillOrigin;seam.cast('m1',e);seam.run(1.6,e);
  assert.ok(seam.events.some(x=>x.source==='Fuse Tack'&&x.origin===origin&&x.copy));
  assert.equal(seam.events.filter(x=>x.type==='cast'&&x.slot==='m2').length,1);
});

test('guard sensors distinguish landed hits, lost health, actual recovery and shields',()=>{
  const {r,p,events,target}=room('toxic'),e=target();r.grantShield(20,10,20);
  r.damagePlayer(10,e.x,e.z,{src:e,hitKind:'direct'});
  assert.equal(events.filter(x=>x.type==='hit').length,1);assert.equal(events.filter(x=>x.type==='hpLost').length,0);
  const before=p.hp;r.damagePlayer(30,e.x,e.z,{src:e,hitKind:'direct'});
  const loss=events.find(x=>x.type==='hpLost');assert.equal(loss.amount,before-p.hp);assert.equal(loss.attacker,e);
  r.heal(1e5,'Level up');r.heal(1e5,'Overheal');assert.equal(events.filter(x=>x.type==='heal').length,0);
  r.drain(3,'Venom');r.heal(1e5,'Field Dressing');assert.equal(events.find(x=>x.type==='heal').amount,3);
  assert.equal(events.filter(x=>x.type==='shield').length,1);
});
