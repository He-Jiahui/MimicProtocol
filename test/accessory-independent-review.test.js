import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { grant, flushAccessories, updateAccessories, event, damageTaken } from '../src/sim/accessory-combat.js';

const world=generateWorld(195,{annex:true});
function fixture(s,e,adv=null) {
  const r=new Raid({world,seed:13,mode:'sandbox',classId:'blade'}), p=r.player;
  r.world.fillRect(62,80,135,120,0); r.world.setFloor(62,80,135,120,0);
  Object.assign(p,{x:82,z:100,face:0});r.world.place(p);
  r.giveItem(s,true,adv?4:1);r.giveItem(e,true,adv?4:1);
  const row=p.pairs[0];row.adv=adv;
  const body=(d=6)=>{const target=r.spawnEnemy('dummy',p.x+d,p.z);target.hp=target.maxHp=10000;return target;};
  const fire=(c={})=>{row.tokens=1000;grant(r,0,row.cost ?? 100,c);flushAccessories(r);};
  updateAccessories(r,0);
  return {r,p,row,fire,body};
}
test('cast targeting: a grenade travels to the living target six metres downrange',()=>{
  const {r,p,fire,body}=fixture('trigger_cam','frag_lobber');const e=body();
  fire({type:'cast',point:{x:p.x,z:p.z,fy:r.bodyY(p)},angle:0});
  r.time=.46;updateAccessories(r,.46);assert.ok(e.hp<10000,'grenade must land on the enemy, outside self splash range');
});
test('Open Interval distinguishes an M1 lunge from an S crossing over the same body',()=>{
  const {r,p,body}=fixture('slip_coil','plate_cutter','open_interval');const e=body(1);
  r.acc.gateUntil=3;const c={angle:0,start:{x:p.x,z:p.z},distance:2,first:true};
  event(r,'surge',{...c,origin:{slot:'m1',kind:'skill'}});assert.equal(damageTaken(r,e),1);
  event(r,'surge',{...c,origin:{slot:'s',kind:'skill'}});assert.equal(damageTaken(r,e),1.06);
});
test('temporary effector shield cannot borrow a longer native shield lifetime',()=>{
  const {r,p,fire}=fixture('trigger_cam','ward_cell');r.grantShield(10,30,40);fire();
  assert.ok(p.shield>10);r.time=6;updateAccessories(r,6);assert.equal(p.shield,10);
});
test('a native shield applied while disengaged supersedes the last effector tag',()=>{
  const {r,p,fire,body}=fixture('quiet_ear','ward_cell','shatter_veil');const e=body(2);
  fire();r.time=4;updateAccessories(r,4);r.grantShield(10,30,50);
  r.damagePlayer(p.shield+1,e.x,e.z,{src:e,hitKind:'direct'});assert.equal(e.hp,10000);
});
test('a stored burn cannot tick an unloaded tower resident while it is in a dormant list',()=>{
  const {r,fire,body}=fixture('bore_tap','burn_thread');const e=body();
  fire({target:e,point:e});assert.ok(r.acc.objects.some(o=>o.owner===e));
  // shiftStorey puts the old resident aside alive, retaining its old floor height.
  r.enemies.splice(r.enemies.indexOf(e),1);
  r.time=.5;updateAccessories(r,.5);assert.equal(e.hp,10000);
});
test('a 289-fire volley emits six proc cues, no ordinary skill impacts, and the full damage receipt',()=>{
  const {r,row,body}=fixture('trigger_cam','needle_driver');const e=body();row.tokens=2890;
  const start=r.events.length;grant(r,0,2890,{target:e});flushAccessories(r);
  const events=r.events.slice(start);assert.equal(events.filter(ev=>ev.t==='itemFire').length,6);
  assert.equal(events.filter(ev=>ev.t==='hit'||ev.t==='hitmark').length,0);
  assert.equal(events.filter(ev=>ev.t==='dmg' && ev.itemPair===0 && ev.targetId===e.id).length,6);
  assert.ok(Math.abs((10000-e.hp)-289*6*(r.scaleAt('walker',r.player.x,r.player.z).hpMul/.78)**.8)<1e-5);
});
