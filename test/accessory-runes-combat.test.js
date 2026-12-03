import test from 'node:test';
import assert from 'node:assert/strict';
import { Rng } from '../src/core/rng.js';
import { ADVANCED, EFFECTORS, emptyPair, pairCost } from '../src/sim/accessory-data.js';
import { combatState, stepContacts, grant, event, flushAccessories, updateAccessories, resetPair, leaveFootCombat, buff, damageTaken, outgoing, slowFactor, stunned, mitigation } from '../src/sim/accessory-combat.js';
import { advanceEffects } from '../src/sim/accessory-effects.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
function room(seed=7){
  const r={mode:'raid',time:10,acc:combatState(),rCombat:new Rng(seed),enemies:[],events:[],hits:[],
    player:{x:0,z:0,fy:0,r:.5,face:0,pairs:Array.from({length:6},emptyPair),hp:50,maxHp:100,dr:0,shield:0,cd:{m1:0,m2:2,s:4,r:8}},
    isTarget:e=>!e.dead&&!e.untargetable&&['hunt','static','boss'].includes(e.state),isHostile:e=>e.state==='hunt',humanLooking:e=>e.state==='civ',
    sameLevel:(a,b)=>Math.abs((a.fy||0)-(b.fy||0))<=1.5,world:{hasLos:()=>true},aimHeightOf:e=>(e.fy||0)+1,bodyY:e=>e.fy||0,inReachY:(e,y)=>Math.abs((e.fy||0)-y)<=2.5,
    emit(e){this.events.push(e);},scaleAt:()=>({hpMul:.78,dmgMul:.72}),stepEnemy(e,x,z){e.x+=x;e.z+=z;return true;},
    heal(n,_name,origin){const p=this.player,b=p.hp;p.hp=Math.min(p.maxHp,b+n);event(this,'heal',{amount:p.hp-b,origin});},
    grantShield(n,_t,cap,origin){const p=this.player,b=p.shield;p.shield=Math.max(b,Math.min(cap,b+n));event(this,'shield',{amount:p.shield-b,origin});},
    playerHit(e,n,_type,o){assert.equal(o.noCrit,true);assert.equal(o.noProc,true);assert.equal(o.origin.kind,'item');assert.ok(this.isTarget(e));e.hp-=n;this.hits.push({e,n,o});if(e.hp<=0)e.dead=true;event(this,'skillDamage',{target:e,origin:o.origin,amount:n,legal:true});},
  };r.acc.gateUntil=40;return r;
}
function body(r,x=2,z=0,fields={}){const e={id:r.enemies.length,kind:'walker',hp:100000,r:.45,state:'hunt',x,z,fy:0,...fields};r.enemies.push(e);return e;}
function bind(r,i,s,e,n=1,adv=null){const row=r.player.pairs[i];Object.assign(row,emptyPair(),{s:s&&{id:s,n},e:e&&{id:e,n},adv,tokens:1e5});return row;}
function fire(r,i,c={},count=1){const cost=pairCost(r.player.pairs[i]);grant(r,i,cost*count,c);flushAccessories(r);}
const healOrigin={kind:'skill',slot:'m1'};
const total=r=>r.hits.reduce((a,b)=>a+b.n,0);
function waitEffects(r,time,dt=1/30){for(let j=0;j<Math.ceil(time/dt);j++){r.time+=dt;advanceEffects(r,dt,()=>{});}}

test('a 30-minute deluge spends no more than neutral cap × elapsed seconds, from empty buckets',()=>{
 const r=room(),row=bind(r,0,'bore_tap','crit_lattice');row.tokens=0;r.time=0;
 let spent=0;for(let t=1;t<=1800;t++){r.time=t;updateAccessories(r,1);grant(r,0,1e9);flushAccessories(r);spent+=row.lastFireAt===r.time?row.lastFires*40:0;assert.ok(row.meter>=0&&row.tokens>=0);}
 close(spent+row.meter,60*1800);
});
test('neutral L4 trigger grants exactly 30; a 35-point grant leaves five; 289 fires retain all damage in six draws',()=>{
 const r=room(),row=bind(r,0,'trigger_cam','needle_driver',4),t=body(r);
 event(r,'cast',{slot:'m1'});flushAccessories(r);close(row.meter,0);assert.equal(row.lastFires,3);
 r.time++;grant(r,0,35,{target:t});flushAccessories(r);close(row.meter,5);assert.equal(row.percent,50);
 resetPair(r,0,0);row.e.n=1;row.tokens=2890;r.time++;r.hits=[];r.events=[];grant(r,0,1000,{target:t});grant(r,0,1890,{target:t});flushAccessories(r);
 assert.equal(row.lastFires,289);close(row.meter,0);assert.equal(r.events.length,6);close(total(r),289*6);assert.equal(r.events[5].count,284);
});
test('only one receiving bucket pays for item heal, shield or kill; own pair and damage sensors never collect',()=>{
 for(const [id,watch] of [['mend_draw','mend_gauge'],['ward_cell','ward_meter'],['needle_driver','kill_tally']]){
  const r=room(),t=body(r,2,0,{hp:1});bind(r,0,watch,id);const dest=bind(r,1,watch,'stall_pin');dest.tokens=3;bind(r,2,watch,'ward_cell');bind(r,3,'bore_tap','ward_cell');
  fire(r,0,{target:t});const got=Math.min(3,pairCost(r.player.pairs[0])*.2);close(dest.meter,got);close(dest.tokens,3-got);for(const i of [0,2,3])close(r.player.pairs[i].meter,0);
 }
 const r=room();const a=bind(r,0,'ward_meter','mend_draw'),b=bind(r,1,'mend_gauge','ward_cell');a.meter=49;b.meter=59;
 grant(r,0,1);flushAccessories(r);close(a.meter,12);close(b.meter,9);assert.equal(a.lastFires+b.lastFires,2);
});
test('scan caps at eight valid bodies, never identifies a civilian, and does not charge damage taps',()=>{
 const r=room(),scan=bind(r,0,'scan_comb','stall_pin'),tap=bind(r,1,'bore_tap','stall_pin');r.acc.gateUntil=-1;
 const targets=[body(r,3,0,{state:'civ'}),body(r,3,0,{fy:4}),...Array.from({length:11},()=>body(r))];event(r,'scan',{targets,point:r.player});
 assert.equal(r.hits.length,8);close(total(r),240);assert.equal(scan.lastFires,5);close(scan.meter,90);close(tap.meter,0);assert.ok(r.hits.every(h=>h.e!==targets[0]&&h.e!==targets[1]));
});
test('a wall, floor boundary or target losing legal status defeats delayed and immediate damage',()=>{
 for(const id of Object.keys(EFFECTORS).filter(k=>EFFECTORS[k].kind==='damage')){
  const r=room(),t=body(r,3),hidden=body(r,1,0,{state:'civ'}),above=body(r,2,0,{fy:5});r.world.hasLos=(_x,_z,x)=>x<2.9;bind(r,0,'trigger_cam',id);fire(r,0,{target:t,point:t});waitEffects(r,6);
  assert.ok(!r.hits.some(h=>[t,hidden,above].includes(h.e)),id);
 }
 for(const id of ['frag_lobber','burn_thread','seeker_rack']){
  const r=room(),t=body(r,3);bind(r,0,'trigger_cam',id);fire(r,0,{target:t,point:t});t.state='civ';waitEffects(r,5);close(total(r),0);
 }
});
test('fallback bearing and equal-distance target decisions replay from an isolated named raid stream',()=>{
 const sample=()=>{const r=room(16);bind(r,0,'breech_relay','shock_lance');fire(r,0);body(r,4,1);body(r,4,-1);fire(r,0);return r.events.map(({x,z,dx,dz})=>[x,z,dx,dz]);};
 assert.deepEqual(sample(),sample());assert.ok(sample()[0][0]!==sample()[1][0]);
});
test('trickle, casts and elapsed sensors use simulation time; empty street and vehicle cannot farm charge',()=>{
 const r=room(),row=bind(r,0,'apex_switch','needle_driver');row.tokens=0;r.acc.gateUntil=-1;const e=body(r,10,0,{state:'static',kind:'dummy'});
 r.time=20;updateAccessories(r,10);event(r,'cast',{slot:'r'});close(row.meter,0);assert.equal(row.lastFires,0);
 resetPair(r,0,8);e.state='hunt';r.time=27.5;updateAccessories(r,.5);event(r,'cast',{slot:'r'});close(row.tokens,0);r.time=28;updateAccessories(r,.5);close(row.tokens,0);
 r.time=28.1;updateAccessories(r,.1);assert.ok(row.tokens>0&&row.tokens<7);event(r,'cast',{slot:'r'});assert.ok(row.meter<7);leaveFootCombat(r);r.driving={};close(row.tokens,0);close(row.meter,0);r.time+=10;updateAccessories(r,10);close(row.tokens,0);
});
test('crowd, copy and elite multipliers apply only to the original slot, including a lethal last hit',()=>{
 const r=room(),row=bind(r,0,'bore_tap','shock_lance'),other=bind(r,1,'charge_tap','shock_lance');
 for(let j=0;j<4;j++)event(r,'skillDamage',{origin:healOrigin,source:'Burst Rifle',copy:true,target:body(r,2,0,{dead:true,elite:['armored']}),legal:true});
 close(row.meter,18*.35*(1+.5+.25)*.4*1.5);close(other.meter,0);
});
test('each offensive effector delivers positive original budget inside the 200% crowd bound',()=>{
 for(const [id,spec] of Object.entries(EFFECTORS).filter(([,s])=>s.kind==='damage')){
  const r=room(),t=body(r,2.5,0);for(let j=0;j<8;j++)body(r,2+j*.4,j%2*.15);
  bind(r,0,'trigger_cam',id);fire(r,0,{target:t,point:t});waitEffects(r,6);
  assert.ok(total(r)>0,id);assert.ok(total(r)<=2*spec.cost*.6+1e-6,id+': '+total(r));
 }
});
test('controls use their actual percentages, durations and movable predicate; row reset drops live status',()=>{
 const r=room(),t=body(r,2,0),boss=body(r,3,0,{kind:'titan'});
 bind(r,0,'trigger_cam','plate_cutter');fire(r,0,{target:t},5);close(damageTaken(r,t),1.18);resetPair(r,0,0);close(damageTaken(r,t),1);
 bind(r,0,'trigger_cam','weak_signal');fire(r,0,{target:t});close(outgoing(r,t),.88);r.time+=4.1;close(outgoing(r,t),1);
 bind(r,0,'trigger_cam','frost_vent');fire(r,0,{target:t,point:t});close(slowFactor(r,t),.65);
 bind(r,0,'trigger_cam','stall_pin');fire(r,0,{target:t});assert.ok(stunned(r,t));r.time+=.7;fire(r,0,{target:t});assert.equal(stunned(r,t),false);fire(r,0,{target:boss});close(slowFactor(r,boss),.8);
 const b=body(r,4,0);bind(r,0,'trigger_cam','drag_hook');fire(r,0,{target:t,point:t});close(b.x,4);stepContacts(r,b,.24);close(b.x,2);close(boss.x,3);
});
test('self equipment observes burst heal/shield/refund limits, buffs expire, and thorns pay attackers only',()=>{
 const r=room(),p=r.player,t=body(r);bind(r,0,'trigger_cam','mend_draw');fire(r,0,{},60);close(p.hp,56);
 bind(r,0,'trigger_cam','ward_cell');fire(r,0,{},60);close(p.shield,40);resetPair(r,0,0);close(p.shield,0);
 for(const [id,n,ttl] of [['crit_lattice',.08,4],['cadence_spring',.10,4],['cloak_film',.25,1.5]]){
  bind(r,0,'trigger_cam',id);fire(r,0);close(buff(r,id),n);if(id==='cloak_film')close(mitigation(r),.25);r.time+=ttl+.01;close(buff(r,id),0);
 }
 bind(r,0,'trigger_cam','coolant_spine');fire(r,0,{},10);close(p.cd.r,7);bind(r,0,'trigger_cam','thorn_shell');fire(r,0);close(total(r),0);event(r,'hit',{attacker:t,amount:1});close(total(r),70*.6*.35);
});
test('ten-fire saturation, 24 live objects, and swap cancellation have independent consequences',()=>{
 const r=room(),row=bind(r,0,'bore_tap','burn_thread'),t=body(r);
 fire(r,0,{target:t},15);assert.ok(row.saturated);close(r.acc.objects[0].remaining,10*40*.6*1.3);
 for(let j=0;j<24;j++){const e=body(r,3,j*.1);fire(r,0,{target:e});}assert.equal(r.acc.objects.length,24);assert.ok(total(r)>0);
 resetPair(r,0);assert.equal(r.acc.objects.length,0);assert.equal(row.saturated,false);
});

function advanced(r,k){const a=ADVANCED[k];return bind(r,0,a.sensor,a.effector,4,k);}
test('Cage Current ends in a legal knockback; Cold Bus vents every scanned site; Shatter Veil releases only a tagged shield',()=>{
 {const r=room(),attacker=body(r,6),near=body(r,1),titan=body(r,2,0,{kind:'titan'});advanced(r,'cage_current');fire(r,0,{attacker});close(near.x,1);stepContacts(r,near,.24);close(near.x,5);close(titan.x,2);assert.equal(r.hits[0].e,attacker);}
 {const r=room(),a=body(r,2),b=body(r,10),near=body(r,11);advanced(r,'cold_bus');fire(r,0,{type:'scan',targets:[a,b]});close(slowFactor(r,near),.65);}
 {const r=room();body(r,4);advanced(r,'shatter_veil');fire(r,0);event(r,'shieldBreak');assert.ok(total(r)>0);const before=total(r);event(r,'shieldBreak');close(total(r),before);}
});
test('Tow Line follows walking direction, Residual Grid reserves field damage, and Banked Pulse widens after a large heal',()=>{
 {const r=room(),t=body(r,2);advanced(r,'tow_line');fire(r,0,{type:'walk',target:t,point:t,angle:Math.PI/2});close(t.z,0);stepContacts(r,t,.24);close(t.z,4);}
 {const r=room(),t=body(r,3);advanced(r,'residual_grid');fire(r,0,{target:t,point:t});waitEffects(r,.5);const first=total(r);assert.ok(first>0);assert.equal(r.acc.objects[0].kind,'field');waitEffects(r,2.2);assert.ok(total(r)>first);assert.ok(total(r)<=2*60*.6*2.1);}
 {const r=room();body(r,7);advanced(r,'banked_pulse');fire(r,0,{type:'heal',amount:4});assert.equal(r.hits.length,1);}
});
test('Open Interval breaks each crossed body once; Second Cycle refunds other cooldowns once per true R press',()=>{
 {const r=room(),a=body(r,1),b=body(r,2),away=body(r,0,3);advanced(r,'open_interval');r.player.x=3;
  const c={distance:3,angle:0,start:{x:0,z:0},origin:{kind:'skill',slot:'s'}};event(r,'surge',{...c,first:true});event(r,'surge',c);
  close(damageTaken(r,a),1.06);close(damageTaken(r,b),1.06);close(damageTaken(r,away),1);}
 {const r=room();advanced(r,'second_cycle');const cd=r.player.cd;event(r,'cast',{slot:'r'});close(cd.s,3);close(cd.m2,1.5);event(r,'cast',{slot:'r',copy:true});close(cd.s,3);flushAccessories(r);close(cd.r,7);}
});
test('Kiln Shell transfers the unspent burn; Clear Band reads stillness at fire time and loses its reach after movement',()=>{
 {const r=room(),t=body(r,2),next=body(r,4);advanced(r,'kiln_shell');fire(r,0,{target:t});t.dead=true;waitEffects(r,.4);assert.equal(r.acc.objects[0].owner,next);assert.ok(r.hits.some(h=>h.e===next));}
 {const r=room(),t=body(r,21);advanced(r,'clear_band');r.acc.still=3;fire(r,0,{target:t});assert.ok(total(r)>0);r.hits=[];r.player.moving=true;r.time+=2.01;updateAccessories(r,2.01);r.acc.pending=[];fire(r,0,{target:t});close(total(r),0);}
});
test('Orrery reaches forward before returning and Last Call doubles a single low-health heal per eight seconds',()=>{
 {const r=room();body(r,5);advanced(r,'orrery');fire(r,0,{type:'surge',angle:0});waitEffects(r,.7);assert.ok(total(r)>0);const once=total(r);waitEffects(r,1.5);close(total(r),once);}
 {const r=room(),p=r.player;p.hp=10;advanced(r,'last_call');fire(r,0);close(p.hp,14.2);r.time+=1.1;fire(r,0);close(p.hp,16.3);r.time+=7;fire(r,0);close(p.hp,20.5);}
});
test('range uses target level and counter strength, and extreme zone heat cannot exceed F 8 or G 4',()=>{
 const r=room(),t=body(r);r.mode='range';r.practice={setup:{level:4,strength:2}};bind(r,0,'trigger_cam','needle_driver');fire(r,0,{target:t});close(total(r),6*4**.8);
 r.mode='raid';r.scaleAt=()=>({hpMul:1e9,dmgMul:1e9});r.hits=[];fire(r,0,{target:t});close(total(r),48);bind(r,0,'trigger_cam','mend_draw');fire(r,0);close(r.player.hp,54);
});
