import { contactMotion } from '../src/sim/contact-motion.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../src/sim/world.js';
import { Raid } from '../src/sim/raid.js';
import { applyImpulse } from '../src/sim/planar-motion.js';
import { castSkill } from '../src/sim/skills.js';
import { compileSkills } from '../src/sim/skill-build.js';
import { activeWing, aircraft, dropReady, grenadePreview, sentrySite, signalLinks } from '../src/sim/switchyard.js';
import { gearStats } from '../src/sim/loot.js';
import { Hud } from '../src/ui/hud.js';
import { setLanguage } from '../src/i18n/index.js';
import { CLASS_RESOURCE, SUMMON_SHOTS } from '../src/sim/skill-data.js';

const world = generateWorld(192,{annex:true});
world.fillRect(45,60,159,139,0);
const dt = 1/60;
function room(classId='summoner',options={}) {
  const r = new Raid({world,classId,mode:'sandbox',...options}), p = r.player;
  p.x=100; p.z=100; p.crit=0; r.world.place(p);
  const aim=(x=100,z=100,buttons={})=>({mx:0,mz:0,aimX:x,aimZ:z,...buttons});
  const cast=(slot,x,z)=>castSkill(r,slot,aim(x,z));
  const run=(frames,input=aim())=>{ for (let i=0;i<frames;i++) r.step(dt,input); };
  const dummy=(x,z=100)=>{const e=r.spawnEnemy('dummy',x,z); e.hp=e.maxHp=1000; return e;};
  return {r,p,aim,cast,run,dummy};
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} vs ${b}`);
const SH=SUMMON_SHOTS.sentry, R=CLASS_RESOURCE.summoner;
// Bombs a grenade designated and paid for; the wing's own free drops are marked free.
const paid=(r)=>(r.bombs||[]).filter(b=>!b.free);
// Hold the wing's free bombing where a test measures exact damage from designated drops.
const hold=(r)=>{ r.wing.nextFree=Infinity; };

test('Reserve pays for the resolved walking path plus live time, excluding Hop, wall push and relocation',()=>{
  const {r,p,run,aim,cast}=room(); assert.deepEqual([p.reserve,p.radio],[80,0]);
  p.reserve=0; p.speed=3;
  run(300,aim(100,100,{mx:1})); run(300,aim(100,100,{mx:-1}));
  near(p.x,100); near(p.reserve,33); near(p.radio,0);
  p.face=0; cast('s',110,100); run(15); near(p.x,104); near(p.reserve,33+0.375);
  r.world.fillRect(105,97,106,103,1); run(120,aim(110,100,{mx:1}));
  near(p.reserve,33.375+3+0.6*(p.x-104));
  const bank=p.reserve; run(60,aim(110,100,{mx:1})); near(p.reserve,bank+1.5);
  p.x=90; run(1); near(p.reserve,bank+1.5+1.5/60); p.reserve=100; run(1); near(p.reserve,100);
});

test('Radio continuously mixes spatial signals, ignoring walls and retaining the bank after post loss',()=>{
  const {r,p,cast,run}=room(); cast('m2',112,100); cast('m2',106,100);
  assert.equal(p.radio,0); p.x=94; r.world.fillRect(101,97,102,104,1);
  assert.deepEqual(signalLinks(r),[2.25,1.5]); run(60); near(p.radio,3);
  p.x=110; assert.deepEqual(signalLinks(r),[3,3]); run(60); near(p.radio,7.5);
  p.x=142; assert.deepEqual(signalLinks(r),[]); run(60); near(p.radio,7.5);
  p.x=112; r.summons[0].fy=18; near(signalLinks(r)[1],1.5);
  for (const g of [...r.summons]) r.damagePost(g,g.hp); run(60); near(p.radio,7.5);
});

test('direct footprint rebuild precedes filling a slot; off-site replacement retires the oldest, atomically',()=>{
  const {r,p,aim,cast}=room(); const a=cast('m2',105,100); a.hp=3; a.t=1;
  const prev=sentrySite(r,aim(106.5,100)); assert.equal(prev.outgoing,a);
  const b=cast('m2',106.5,100); assert.deepEqual([r.summons.length,b.x,b.hp,b.t,p.reserve],[1,105,SH.hp,42,0]);
  const snapshot=()=>[...r.summons.map(g=>g.id),p.reserve,p.cd.m2];
  const unchanged=snapshot(); assert.equal(cast('m2',102,100),false); assert.deepEqual(snapshot(),unchanged);
  p.reserve=100; cast('m2',96,100); p.cd.m2=0; const before=snapshot();
  assert.equal(cast('m2',113,100),false); r.world.fillRect(100,102,103,103,1);
  assert.equal(cast('m2',101,104),false); assert.deepEqual(snapshot(),before);
  assert.equal(sentrySite(r,aim(94,100)).outgoing,b); const c=cast('m2',94,100);
  assert.ok(!r.summons.includes(b)); assert.deepEqual([r.summons[0].x,c.x,p.reserve],[96,94,20]);
  p.reserve=100; const rebuilt=cast('m2',95.2,100); assert.equal(rebuilt.x,96,'nearest occupied footprint');
  assert.equal(sentrySite(r,aim(103,100)).outgoing,c,'rebuilding makes that site newest');
});

test('a funded opening requires visible occupied ground and pays exactly once, even for a group',()=>{
  const {r,p,dummy,cast}=room(); p.radio=30; p.reserve=0;
  assert.equal(cast('r',108,100),false); const high=dummy(108); high.ay=4;
  const civ=r.spawnEnemy('walker',109,100,{state:'civ',isMimic:false});
  assert.equal(cast('r',108,100),false); const a=dummy(108), b=dummy(110); a.st.markT=5;
  r.world.fillRect(104,98,105,102,1); assert.equal(cast('r',108,100),false); r.world.fillRect(104,98,105,102,0);
  r.world.fillRect(109,99,110,102,1); p.radio=29; assert.equal(cast('r',108,100),false);
  assert.deepEqual([p.radio,p.reserve,p.cd.r,r.wing],[29,0,0,undefined]);
  p.radio=30; cast('r',108,100); assert.deepEqual([p.radio,p.reserve,p.cd.r,r.payoffs.bomb],[0,12,26,1]);
  assert.deepEqual([1000-a.hp,1000-b.hp,1000-high.hp,civ.hp,a.st.markT],[84,0,0,civ.maxHp,5]);
  p.x=80; const wing=r.wing; assert.equal(wing.k.count,5);
  for (let i=0;i<wing.k.count;i++) { const q=aircraft(wing,i,3); near(Math.hypot(q.x-wing.x,q.z-wing.z),16); }
  p.radio=80; assert.equal(cast('r',108,100),false); near(p.radio,80);
});

test('grenades never queue a dry ring or spend across sorties; empty ground can buy the last drop',()=>{
  const {r,p,cast,run,dummy}=room(); const a=dummy(104); p.radio=50; p.reserve=10;
  cast('m1',101,105); cast('r',104,100); run(120);
  assert.ok(r.wing.drops>=2,'the wing has bombed on its own'); assert.equal(r.payoffs.bomb,1); near(p.radio,20);
  cast('m1',100,110); run(26); assert.equal(r.payoffs.bomb,2); near(p.radio,0);
  near(p.reserve,10+24+146*dt*1.5); assert.equal(paid(r).length,1); near(paid(r)[0].end-paid(r)[0].start,0.55);
  hold(r); r.bombs=paid(r); const lead=dummy(100,110); run(50); near(1000-lead.hp,56);
  run(90); cast('m1',104,100); run(26); assert.equal(r.payoffs.bomb,2); assert.ok(a.st.markT>0);
  const post=cast('m2',100,100); assert.ok(post); p.radio=19.9; run(12);
  assert.ok(p.radio>=20); assert.equal(r.payoffs.bomb,2,'a stale ring cannot spend newly earned Radio');
  cast('m1',101,109); run(26); assert.equal(r.payoffs.bomb,3);
});

test('air intercept and out-of-area ground do not buy passes; a released bomb survives wing expiry',()=>{
  const {r,p,dummy,cast,run}=room(); dummy(101); p.radio=80; cast('r',101,100); hold(r); run(122);
  const fly=dummy(100,94); fly.ay=3; cast('m1',100,88); run(26);
  assert.ok(fly.hp<1000 && fly.st.markT>0); assert.equal(r.payoffs.bomb,1);
  p.x=128; cast('m1',144,100); run(26); assert.equal(r.payoffs.bomb,1);
  run(335); cast('m1',118,100); run(26); assert.equal(r.payoffs.bomb,2);
  const target=dummy(118); run(6); assert.equal(activeWing(r),null); assert.equal(paid(r).length,1);
  run(44); near(target.hp,944); assert.equal(r.bombs.length,0);
});

test('a clean landing refreshes gun speed and cues only newly released drops; no dodge payout fills Radio',()=>{
  for (const [tree,boost] of [[{},false],[{partingSignal:1},true]]) {
    const {r,p,cast,run,dummy}=room('summoner',{tree}); const gun=cast('m2',93,100);
    p.radio=80; dummy(103); cast('r',103,100); run(122); p.face=0; cast('s',110,100);
    const bank=p.radio; r.damagePlayer(10,104,100); near(p.cd.s,3); near(p.radio,bank);
    run(15); near(p.x,104); assert.equal(gun.buffT>0,boost);
    assert.ok(r.wing.cueUntil>r.time); cast('m1',104,107); run(26);
    near(paid(r)[0].end-paid(r)[0].start,0.3); assert.equal(r.summons.length,1);
  }
});

test('two live guns can fund four precisely timed follow-ups from one full Radio bank',()=>{
  const {r,p,dummy,cast,aim,run}=room(); const opening=dummy(102); cast('m2',98,100); cast('m2',102,100);
  p.radio=80; cast('r',102,100); opening.dead=true; // Measure passive links without on-hit Radio.
  for (let frame=1;frame<=480;frame++) {
    run(1,aim(100,108,{m1:frame % 120 === 95}));
    if (frame % 120 === 0) assert.equal(r.wing.passes,1+frame/120);
  }
  near(p.radio,6); near(p.reserve,5*12+8*1.5);
  assert.equal(dropReady(r,100,108,r.wing),false);
  run(61); assert.ok(!activeWing(r));
});

test('Flight can release seven funded follow-ups on 1.2 s beats; the opening counts toward the eight-pass limit',()=>{
  const {r,p,dummy,cast,aim,run}=room(); dummy(102); p.radio=30; cast('r',102,100);
  // Isolate the flight schedule. Ordinary Radio income is covered by the full-bank test above.
  for (let pass=2;pass<=8;pass++) {
    p.radio=20;
    run(46);
    assert.equal(grenadePreview(r,aim(100,108)).paid,false,'this grenade would land before the beat');
    run(1,aim(100,108,{m1:true})); run(25);
    assert.equal(r.wing.passes,pass); near(p.radio,0);
  }
  near(r.time,8.4);
  // Hold price, time and target eligible so only the pass limit can reject another drop.
  p.radio=20; r.wing.last=r.time-1.2;
  assert.equal(dropReady(r,100,108,r.wing),false);
});

test('held grenades can spend the last 20 on empty ground; the aim ring accounts for an airborne interception',()=>{
  const {r,p,dummy,cast,aim,run}=room(); dummy(104); p.radio=50; cast('r',104,100); run(110);
  const held=aim(100,88,{m1:true}); assert.ok(grenadePreview(r,held).paid);
  const air=dummy(100,94); air.ay=3; assert.equal(grenadePreview(r,held).paid,false);
  run(34,held); assert.ok(air.st.markT>0); near(p.radio,20); air.dead=true;
  run(60,held); near(p.radio,0); assert.equal(r.payoffs.bomb,2);
  assert.equal(grenadePreview(r,held).paid,false);
});

test('once called, the wing bombs random walkable ground in its area for free: no Radio, refund, payoff or paid pass',()=>{
  const {r,p,dummy,cast,run}=room(); dummy(104); p.radio=30; p.reserve=0;
  cast('r',104,100); const wing=r.wing, k=wing.k;
  assert.deepEqual([p.radio,p.reserve,r.payoffs.bomb,wing.passes],[0,12,1,1]);
  assert.ok(k.freeBeat!==k.beat,'a cadence of its own, apart from the paid 1.2 s beat');
  const drops=[];
  for (let f=0;f<10*60;f++) { run(1); for (const b of r.bombs||[]) if (b.free && !drops.includes(b)) drops.push(b); }
  assert.equal(activeWing(r),null); assert.equal((r.bombs||[]).length,0);
  assert.equal(drops.length,Math.ceil(k.duration/k.freeBeat)-1,'one drop a beat while the wing is up');
  drops.forEach((b,i)=>{
    near(b.start,(i+1)*k.freeBeat); near(b.end-b.start,k.fall);
    assert.ok(Math.hypot(b.x-wing.x,b.z-wing.z)<=k.area+1e-9 && r.world.cell(b.x,b.z)===0);
    assert.deepEqual([b.k.damage,b.k.radius],[k.freeDamage,k.freeRadius]);
  });
  assert.ok(new Set(drops.map(b=>`${b.x},${b.z}`)).size===drops.length,'scattered, not one spot');
  assert.ok(drops.some(b=>Math.hypot(b.x-wing.x,b.z-wing.z)>k.openingRadius),'across the large area, not only the opening');
  near(p.radio,0); near(p.reserve,12+600*dt*R.passive); assert.deepEqual([r.payoffs.bomb,wing.passes],[1,1]);
  // A free drop lands like any bomb: here the scatter is pinned to the wing's centre.
  const s=room(); const e=s.dummy(104); s.p.radio=30; s.cast('r',104,100); const after=e.hp;
  s.r.rCombat={range:(a)=>a,chance:()=>false}; s.run(Math.round(60*(s.r.wing.k.freeBeat+s.r.wing.k.fall))+2);
  near(after-e.hp,s.r.wing.k.freeDamage); near(s.p.radio,0); assert.equal(s.r.payoffs.bomb,1);
});

test('Switchyard Flight reaches 40 m for both scattered and designated bombs',()=>{
  const {r,p,dummy,cast,aim,run}=room(); dummy(100); p.radio=50; cast('r',100,100);
  // Pin the first free drop just inside the east edge.
  r.rCombat.range=(min,max)=>min===0 && max===1 ? 0.99**2 : min;
  run(46); const free=r.bombs.find(b=>b.free); near(free.x,139.6); near(free.z,100);
  hold(r); const atEdge=dummy(free.x,free.z); run(35); near(atEdge.hp,968);
  p.x=130;
  assert.equal(grenadePreview(r,aim(140.01,100)).paid,false);
  assert.equal(grenadePreview(r,aim(140,100)).paid,true);
  cast('m1',140,100); run(26); assert.equal(paid(r).length,1); near(paid(r)[0].x,140); near(p.radio,0);
});

test('only a grenade that designates a site spends Radio; the wing keeps bombing for free around it',()=>{
  const {r,p,dummy,cast,run}=room(); dummy(104); p.radio=50; p.reserve=0; cast('r',104,100);
  run(80); near(p.radio,20); assert.ok(r.wing.drops>0);
  cast('m1',100,108); run(26); near(p.radio,0); assert.deepEqual([r.payoffs.bomb,r.wing.passes],[2,2]);
  near(p.reserve,12+12+106*dt*R.passive);
  run(60); cast('m1',100,108); run(26); near(p.radio,0); assert.deepEqual([r.payoffs.bomb,r.wing.passes],[2,2],'no Radio, no pass');
  p.radio=20; p.x=80; run(60); cast('m1',60,100); run(26); near(p.radio,20); assert.equal(r.payoffs.bomb,2,'outside the area buys nothing');
  assert.ok(r.wing.drops>=5,'free drops kept falling all the while');
});

test('a sentry sweeps every body in its fan once a cycle: none behind, beside, beyond range, shadowed or human-looking',()=>{
  const {r,p,cast,dummy}=room(); assert.ok(SH.hp>120 && SH.shotInterval<0.26);
  const gun=cast('m2',103,100); near(gun.lane,0); near(gun.hp,SH.hp);
  const fan=[dummy(110,100),dummy(110,105),dummy(110,95)], shadowed=dummy(113,100);
  const beside=dummy(104,106), rear=dummy(98,100), far=dummy(120,100);
  const civ=r.spawnEnemy('walker',109,102,{state:'civ',isMimic:false});
  r.events.length=0; r.updateSummons(0.31);
  assert.deepEqual(fan.map(e=>1000-e.hp),[14,14,14]);
  assert.deepEqual([shadowed,beside,rear,far].map(e=>1000-e.hp),[0,0,0,0]); assert.equal(civ.hp,civ.maxHp);
  const tracers=r.events.filter(e=>e.t==='tracer');
  assert.equal(tracers.length,SH.pellets,'a dense spray, not one round');
  assert.deepEqual(tracers.filter(e=>e.target).map(e=>e.target).sort(),fan.map(e=>e.id).sort());
  for (const tr of tracers) assert.ok(Math.abs(Math.atan2(tr.z2-gun.z,tr.x2-gun.x))<=SH.halfArc+1e-9,'every round inside the fan');
  near(p.radio,R.sweepRadio);
  r.updateSummons(SH.shotInterval-0.01); assert.deepEqual(fan.map(e=>1000-e.hp),[14,14,14]);
  r.updateSummons(0.011); assert.deepEqual(fan.map(e=>1000-e.hp),[28,28,28]); near(p.radio,2*R.sweepRadio);
});

test('a sentry turns across the angle seam for the larger group, then tracks the new majority',()=>{
  const {r,p,cast,dummy}=room(); const gun=cast('m2',103,100);
  const front=dummy(109), rear=[dummy(95,94),dummy(95,106)];
  // The two rear bearings span more than a half-arc: aiming at either enemy would miss the other.
  for (let i=0;i<4;i++) dummy(114,98+i); // a larger group behind a wall cannot draw the gun
  r.world.fillRect(111,96,112,105,1);
  for (let i=0;i<3;i++) r.spawnEnemy('walker',110,99+i,{state:'civ',isMimic:true});
  r.updateSummons(0.31);
  near(Math.cos(gun.face),-1); near(gun.face,gun.lane); near(front.hp,1000);
  assert.deepEqual(rear.map(e=>e.hp),[986,986]); near(p.radio,R.sweepRadio);
  const tracers=r.events.filter(e=>e.t==='tracer'); assert.equal(tracers.length,SH.pellets);
  for (const tr of tracers) assert.ok(tr.x2<gun.x,'all rounds follow the turned barrel');
  rear[0].dead=true; r.updateSummons(SH.shotInterval);
  near(front.hp,1000); near(rear[1].hp,972); // equally large groups: stay on the nearer bearing to turn to
  const extra=dummy(109,103); r.updateSummons(SH.shotInterval);
  assert.deepEqual([front.hp,extra.hp,rear[1].hp],[986,986,972]); near(gun.face,Math.atan2(3,6)/2);
});

test('an idle sentry holds its facing and gains no Radio; a hit caps the bank',()=>{
  const {r,p,cast,dummy}=room(); const gun=cast('m2',100,105);
  dummy(100,125); r.updateSummons(0.31);
  near(p.radio,0); near(gun.face,Math.PI/2); assert.ok(!r.events.some(e=>e.t==='tracer'));
  const e=dummy(100,98); p.radio=R.radioMax-R.sweepRadio/2; r.updateSummons(0.2);
  near(gun.face,-Math.PI/2); assert.ok(e.hp<1000); near(p.radio,R.radioMax);
});

test('shot attention prefers the closer reachable firing post and never redirects a committed strike',()=>{
  const {r,p,cast,run,aim}=room(); const g=cast('m2',105,100), h=cast('m2',108,100);
  const e=r.spawnEnemy('walker',105.5,100,{state:'hunt'}); e.role='rusher'; e.atkCd=0; e.speed=0;
  g.fired=h.fired=r.time; run(1); assert.equal(e.postTarget,g); assert.ok(e.windupT>0);
  r.damagePost(g,g.hp); p.x=g.x; const hp=p.hp; run(36,aim()); near(p.hp,hp); near(h.hp,SH.hp);
  h.fired=r.time; e.operatorLos=true; e.x=100; p.x=101; assert.equal(r.choosePost(e,1),null);
  e.operatorLos=false; assert.equal(r.choosePost(e,1),h); r.time+=2.01; assert.equal(r.choosePost(e,1),null);
  r.addArea({kind:'fire',owner:'enemy',x:h.x,z:h.z,r:1,dps:32,life:1}); r.updateAreas(0.25); near(h.hp,SH.hp-8);
  const bank=p.reserve; r.enemyBlast(h.x,h.z,1,0.1,SH.hp-7); r.updateAreas(0.11); assert.ok(!r.summons.includes(h)); near(p.reserve,bank);
});

test('full Reserve echoes damage without extra hardware or Radio, and ordinary gear hooks cannot fund a wing',()=>{
  const {r,p,cast,dummy,run}=room('summoner',{gear:{...gearStats(null),aspects:['primed','twinned','siphoning']}});
  assert.deepEqual([p.reserve,p.radio],[100,0]); const e=dummy(104); const g=r.castM2({aimX:102,aimZ:100}); assert.ok(g);
  r.updateSummons(0.31); near(e.hp,1000-14*1.4); assert.equal(r.summons.length,1);
  near(p.radio,R.sweepRadio); // the sweep's own hit; the echo restores nothing more
  r.consume(e); r.killEnemy(e); r.fillResource(); near(p.radio,R.sweepRadio); assert.equal(r.payoffs.bomb,undefined);
  r.summons[0].t=dt; run(2); assert.equal(r.summons.length,0);
});

// Flat test camera: x and z map to the full bezel, centered on the room's start.
const latchView = (radius=32) => [1/radius,0,0,0, 0,0,0,0, 0,1/radius,0,0, -100/radius,-100/radius,0,1];

test('Three-Strike integrates a 9 N s step over 70 ms without a dodge cue or protection', () => {
  const {p,cast,run,r}=room('blade'); p.face=0; cast('m1');
  const step=p.dash; near(step.px,9); near(step.pz,0); near(p.x,100);
  assert.equal(p.iframes,0); assert.ok(!r.events.some(ev => ev.name==='dash'));
  applyImpulse(step,0,2); run(5);
  near(p.x,100.63); near(p.z,100.14); assert.deepEqual([p.dash,step.t,step.px,step.pz],[null,0,0,0]);
});

test('Latchcut integrates its committed approach, preserves a side shove, and pays only at actual reach', () => {
  for (const drift of [1,4]) {
    const {p,aim,run,dummy}=room('blade'), e=dummy(103); e.face=0; p.momentum=20;
    run(1,aim(e.x,e.z,{m2:true,vp:latchView()}));
    const c=p.chain, foot=e.x+e.r+p.r+0.12;
    near(c.flight.px,(foot-p.x)/0.2); near(c.flight.pz,0); near(p.x,100);
    run(6); near(p.x,(100+foot)/2);
    p.shove=[contactMotion(0,1,0.576)]; e.z+=drift;
    run(6); near(p.x,foot); near(p.z,100.38);
    assert.equal(c.landings,drift===1 ? 1 : 0); near(e.hp,drift===1 ? 971 : 1000); near(p.momentum,drift===1 ? 0 : 20);
  }
});

test('a lost Latchcut cue stops at its last legal step without a return warp or payment', () => {
  for (const cancel of ['target dies','wall closes']) {
    const {r,p,aim,run,dummy}=room('blade'), e=dummy(110); e.face=0; p.momentum=20;
    run(1,aim(e.x,e.z,{m2:true,vp:latchView()})); run(6);
    const at=p.x; assert.ok(at>100 && at<110);
    if (cancel==='target dies') e.dead=true; else r.world.fillRect(107,98,108,103,1);
    run(7); near(p.x,at); near(p.momentum,20); near(e.hp,1000); assert.equal(p.chain,null);
  }
});

test('Latchcut starts on the first press for a hostile off the ray but inside the fan',()=>{
  const {p,dummy,aim,run}=room('blade'); p.momentum=20;
  const e=dummy(103,101.5); assert.ok(e.z-100 > e.r);
  run(1,aim(110,100,{m2:true})); assert.equal(p.chain?.target,e); near(p.momentum,20);
});

test('Latchcut chains through one fresh hostile per full 20 starting momentum, then two more for free',()=>{
  for (const [momentum,cap] of [[19,0],[20,3],[39,3],[40,4],[59,4],[60,5],[79,5],[80,6],[99,6],[100,7]]) {
    const {p,dummy,aim,run}=room('blade'); p.momentum=momentum;
    // Each foothold brings the next body into reach. The third starts beyond the first foothold's 4 m.
    const bodies=Array.from({length:8},(_,i)=>dummy(103+3.5*i));
    for (const e of bodies) e.face=0;
    const held=aim(bodies[0].x,100,{m2:true,vp:latchView()});
    let bank=momentum;
    run(1,held);
    for (let i=0;i<cap;i++) {
      assert.equal(p.chain?.target?.id,bodies[i].id,`landing ${i+1} at ${momentum} momentum`);
      run(12,held); near(1000-bodies[i].hp,24+0.25*bank);
      if (i<cap-2) bank-=20;
      near(p.momentum,bank);
      if (i+1<cap) run(1,held);
    }
    assert.ok(!p.chain); near(bodies[cap].hp,1000); near(p.momentum,bank);
  }
});

test('Latchcut reaches the cursor target in one cue, then chains only within 4 m of the landing',()=>{
  const {p,dummy,aim,run}=room('blade'); p.momentum=40;
  const edge=dummy(103,101.8), target=dummy(120), next=dummy(118), outside=dummy(125.2);
  target.face=0; outside.st.exposedT=4;
  const foot=target.x+target.r+p.r+0.12;
  run(1,aim(120,100,{m2:true,vp:latchView()})); assert.equal(p.chain?.target,target);
  run(6); near(p.x,(100+foot)/2); near(target.hp,1000); near(p.momentum,40);
  run(6); near(p.x,foot); near(p.z,100); near(target.hp,1000-(24+0.25*40)); near(p.momentum,20);
  assert.ok(outside.x-foot>4); run(1); assert.equal(p.chain?.target,next);
  run(12); near(next.hp,1000-(24+0.25*20)); near(outside.hp,1000); near(edge.hp,1000); near(p.momentum,0);
});

test('Latchcut requires a distant body inside both screen edges and in front of the camera',()=>{
  const {r,p,aim,dummy}=room('blade'); p.momentum=20; const e=dummy(120);
  const cast=vp=>castSkill(r,'m2',aim(e.x,e.z,{vp}));
  const edge=latchView(20), above=[...edge], behind=[...edge]; above[13]+=1.01; behind[15]=-1;
  for (const vp of [undefined,latchView(19),above,behind]) {
    assert.equal(cast(vp),false); assert.ok(!p.chain); near(p.momentum,20);
  }
  cast(edge); assert.equal(p.chain?.target,e,'the bezel itself is in range');
});

test('Latchcut ignores a disguised body, a blocked hostile and a hostile outside the fan',()=>{
  const {r,p,aim,dummy}=room('blade'); p.momentum=20;
  const cast=()=>castSkill(r,'m2',aim(120,100,{vp:latchView()}));
  r.spawnEnemy('walker',120,100,{state:'civ',isMimic:true}); dummy(110,108);
  dummy(119,101); r.world.fillRect(114,99,115,103,1);
  assert.equal(cast(),false); near(p.momentum,20);
  const open=dummy(117,94); cast(); assert.equal(p.chain?.target,open);
});

test('Latchcut skips a visible body when the approach to its footholds clips cover',()=>{
  const {r,p,aim,dummy}=room('blade'); p.momentum=20;
  const blocked=dummy(120,100.2); blocked.face=-Math.PI/2;
  r.world.fillRect(110,96,111,100,1);
  assert.ok(r.seesBody(p.x,p.z,r.bodyY(p)+1,blocked));
  const cast=()=>castSkill(r,'m2',aim(blocked.x,blocked.z,{vp:latchView()}));
  assert.equal(cast(),false); near(p.momentum,20);
  const open=dummy(116,104); cast(); assert.equal(p.chain?.target,open);
});

test('Latchcut breaks cursor-distance ties by ray distance, then by operator distance',()=>{
  const {r,p,aim,dummy}=room('blade'); p.momentum=20;
  dummy(120,105); dummy(125); const nearRay=dummy(115);
  castSkill(r,'m2',aim(120,100,{vp:latchView()})); assert.equal(p.chain?.target,nearRay);
});

test('Latchcut snapshots the leap count, reads live momentum, permits revisits and requires a new press',()=>{
  const {r,p,dummy,aim,run}=room('blade'); const e=dummy(103); p.momentum=40;
  const held=aim(e.x,e.z,{m2:true}); run(1,held); assert.equal(p.momentum,40);
  r.addMomentum(23); run(12,held); near(1000-e.hp,24+0.25*63); near(p.momentum,43);
  const first=[p.x,p.z]; run(13,held); assert.notDeepEqual([p.x,p.z],first); near(p.momentum,23);
  run(26,held); near(1000-e.hp,4*24+0.25*(63+43+23+23)); near(p.momentum,23); assert.equal(p.chain,null);
  run(20,held); assert.equal(p.chain,null); near(p.momentum,23);
  run(1); run(1,held); assert.equal(p.chain?.target,e); run(12,held); near(p.momentum,3);
});

test('Latchcut charges only a successful landing, even if momentum decays during the first cue',()=>{
  const {r,p,dummy,aim,run}=room('blade'); p.momentum=20;
  const gone=dummy(102), lost=dummy(104), last=dummy(106);
  const held=aim(gone.x,gone.z,{m2:true}); run(1,held);
  gone.dead=true; run(1,held); assert.equal(p.chain,null); near(p.momentum,20);
  const first=dummy(102); first.face=0; run(1); run(1,held); const chain=p.chain;
  p.momT=r.time-2; run(12,held);
  assert.equal(chain.landings,1); near(p.momentum,0); near(1000-first.hp,24+0.25*(20-25*12*dt));
  run(1,held); assert.equal(chain.target,lost); lost.dead=true; run(1,held);
  assert.equal(chain.landings,1); assert.equal(chain.left,2); near(p.momentum,0);
  run(1,held); assert.equal(chain.target,last); run(25,held);
  assert.equal(chain.landings,3); assert.equal(p.chain,null); near(lost.hp,1000);
});

test('Shearwake reaches a dummy 4.5 m away but misses one 7 m away',()=>{
  const {r,p,cast,dummy}=room('blade');
  assert.equal(r.skillBuild.slots.r.params.radius,5.6);
  const inner=dummy(p.x-2,p.z), expanded=dummy(p.x-4.5,p.z), outside=dummy(p.x-7,p.z);
  cast('r');
  assert.ok(inner.hp < inner.maxHp, 'the inner target still takes pulse damage');
  assert.ok(expanded.hp < expanded.maxHp, 'the pulse reaches beyond the old radius');
  assert.equal(outside.hp,outside.maxHp, 'the outer target stays unharmed');
});

test('Shearwake has ten beats, one income per hit pulse, independent Red Fray ticks, M1 and paid landing pulses',()=>{
  const {r,p,cast,dummy,run,aim}=room('blade'); const a=dummy(102), b=dummy(100,102); cast('r');
  assert.equal(r.skillBuild.slots.r.params.radius,5.6); assert.equal(p.cd.r,22); assert.equal(p.momentum,8);
  run(300); near(p.momentum,80); near(1000-a.hp,10*12+10*4); near(b.hp,a.hp);
  run(90); near(1000-a.hp,10*12+13*4); assert.equal(a.st.fray,null);
  const s=room('blade'); const e=s.dummy(102); s.p.momentum=32; s.cast('r'); near(s.p.momentum,40);
  s.run(1,s.aim(e.x,e.z,{m2:true})); s.run(12); near(s.p.momentum,28); near(1000-e.hp,12+34+12);
  s.run(13); near(s.p.momentum,16); near(1000-e.hp,12+34+12+31+12);
  s.run(26); assert.equal(s.p.chain,null); near(s.p.momentum,24); // One timed pulse, none from the free landings.
  s.run(1,s.aim(e.x,e.z,{m1:true})); assert.ok(s.p.cd.m1>0 && s.p.storm);
});

test('Toxic: rupturing or losing the initial host forfeits doses, not infection; late hosts keep six seconds',()=>{
  for (const dies of [false,true]) {
    const {r,p,dummy,run,cast}=room('toxic'); const a=dummy(102), b=dummy(108), c=dummy(116);
    a.st.venom=3; a.st.venomT=6; cast('r',a.x,a.z); assert.equal(p.cd.r,20);
    if (dies) a.dead=true; else { cast('m2',a.x,a.z); run(25); assert.equal(a.st.venom,0); }
    run(dies?76:51); assert.equal(b.st.venom,0); assert.equal(c.st.venom,0);
    assert.ok(b.st.plagueT>4 && c.st.plagueT>b.st.plagueT); run(300); assert.ok(c.st.plagueT>0);
  }
});

test('modified ultimate clocks preserve ten seconds for every kit and eight seconds without a wing',()=>{
  for (const id of ['rifleman','blade','toxic','summoner','seamwright','surveyor']) {
    const k=compileSkills(id,{gear:{cdr:100,aspects:['overclocked']},items:{coolant_spine:1e12}}).slots.r.params;
    const base=compileSkills(id).slots.r.params.cd;
    const expected=Math.max(id==='summoner'?17:10,base/(2+1/.85-1));
    near(k.cd,expected); // A stored Coolant Spine never lowers the equipped cooldown floor.
  }
});

test('HUD shows both named meters, price notches and one stroke per contributing gun in both languages',()=>{
  const {r,p,cast,dummy}=room(), out={}; const hud={set:(id,key,v)=>{out[id]=v;}};
  const paint=()=>{Hud.prototype.updateResource.call(hud,r,dt); return out.ultPips;};
  assert.match(paint(),/Reserve Power/); assert.match(paint(),/Radio/); assert.match(paint(),/--price:37.5%/);
  cast('m2',104,100); cast('m2',100,106); assert.equal(paint().match(/class="linkStroke"/g).length,2);
  dummy(104); p.radio=30; cast('r',104,100); assert.match(paint(),/--price:25%/);
  try { setLanguage('zh-CN'); assert.doesNotMatch(paint(),/Reserve Power|Radio/); } finally { setLanguage('en'); }
});

test('a full Blade chain lands seven times on one survivor; Twinned repeats only the damage',()=>{
  const {r,p,dummy,aim,run}=room('blade',{gear:{...gearStats(null),aspects:['twinned']}}), e=dummy(103);
  p.momentum=100; const held=aim(e.x,e.z,{m2:true}); run(1,held); const c=p.chain;
  run(5,held); assert.ok(p.x>100 && p.x<e.x+1.2); assert.equal(p.iframes,0); assert.equal(p.momentum,100);
  run(110,held); assert.equal(c.landings,7); assert.equal(p.momentum,0); assert.equal(p.chain,null);
  near(1000-e.hp,(49+44+39+34+29+24+24)*1.4); const end=[p.x,p.z]; run(10,held); assert.deepEqual([p.x,p.z],end);
});

test('after the aimed Blade target, Exposed steers toward an unvisited body; Lunge leaves unpaid leaps banked',()=>{
  const {p,dummy,aim,run}=room('blade'); const first=dummy(102), fresh=dummy(103,102), other=dummy(103,99);
  fresh.st.exposedT=4; p.momentum=80; run(1,aim(first.x,first.z,{m2:true})); run(13);
  assert.ok(first.hp<1000); assert.equal(p.chain.target,fresh); assert.equal(other.hp,1000);
  run(1,aim(100,90,{dodge:true})); run(13,aim(100,90));
  assert.equal(p.chain,null); assert.ok(p.dash.vz < 0, 'the escape follows the cursor, not the last slash'); assert.equal(p.momentum,40); assert.equal(fresh.st.exposedT,0);
});

test('six-cell Painting Barrage gives up the final sweep, and the last cell can buy a Line without postponing the free one',()=>{
  const tree={lingeringFire:1,quickLoad:2,broadAperture:1,longRail:1,paintingBarrage:1};
  const {r,p,dummy,aim,run}=room('rifleman',{tree}); const body=dummy(105), side=dummy(105,103);
  p.cells=6; run(249,aim(105,100,{ult:true})); assert.equal(side.st.supp,0); assert.ok(body.st.supp>0);
  p.cells=1; const fire=aim(105,100,{m2:true}); run(1,fire); const free=p.cd.m2;
  run(1); run(1,fire); assert.equal(p.cells,0); near(p.cd.m2,free-2*dt); assert.equal(p.cellShots,1);
});

test('loading an old Posted Watch preset preserves its new routing in the active tree and saved Barracks slot', async()=>{
  const P=await import('../src/sim/profile.js'), {xpForLevel}=await import('../src/sim/progress.js');
  const p=P.newProfile(); p.stats.extractions=2; p.classes.summoner.xp=xpForLevel(10);
  const old={secondPrint:1,wideLane:1,post:1,benchTest:1}; p.classes.summoner.tree=old; p.loadouts=[{classId:'summoner',tree:old}];
  const loaded=P.loadProfile({getItem:()=>JSON.stringify(p)}), adopted={pinInk:1,forwardSwap:1,partingSignal:1};
  assert.deepEqual(loaded.classes.summoner.tree,adopted); assert.deepEqual(loaded.loadouts[0].tree,adopted);
  assert.ok(P.useLoadout(loaded,0).ok); assert.equal(loaded.stats.extractions,p.stats.extractions);
});

test('a Husk can hit a live post; nearby hostile shots and floor hazards share the same destructible HP',()=>{
  const {r,p,cast,run}=room(); const gun=cast('m2',106,100); gun.fired=r.time;
  const e=r.spawnEnemy('walker',106.7,100,{state:'hunt'}); e.dmg=9; e.atkCd=0; e.hp=e.maxHp=1e5; e.speed=0; e.role='rusher';
  run(60); assert.equal(gun.hp,SH.hp-9); near(p.hp,p.maxHp);
  r.projectiles.push({owner:'enemy',kind:'spit',x:105,z:100,y:1,vx:10,vz:0,r:0.4,life:1,dmg:9});
  r.updateProjectiles(0.1); assert.equal(gun.hp,SH.hp-18); e.dead=true;
  const bank=p.radio; gun.t=dt/2; run(1); near(p.radio,bank+1.5*dt); assert.equal(r.summons.length,0);
  run(10); near(p.radio,bank+1.5*dt);
});
