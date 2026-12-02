import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../src/sim/world.js';
import { PracticeSession, RANGE_DEFAULTS } from '../src/sim/practice.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { CLASS_IDS } from '../src/sim/data.js';
import { applyRaidResult, newProfile } from '../src/sim/profile.js';
import { questSummary } from '../src/ui/map-quests.js';
const yard=generateWorld(7,{annex:true});
const pose=r=>r.practice.targets.map(e=>[e.x,e.z,e.hp,e.face]);

test('range refresh repeats the setup for every live class without leaking bonuses to the next outing',()=>{
  for(const classId of CLASS_IDS) {
    const session=new PracticeSession(), r=session.build(yard,{...RANGE_DEFAULTS,classId,count:4,level:3,moving:true,counter:true,strength:3});
    const comparison=new Raid({world:yard,classId,mode:'sandbox'});
    assert.deepEqual(r.skillBuild,comparison.skillBuild); assert.equal(r.lender,null); assert.deepEqual(r.contracts,[]);
    const group=pose(r); assert.equal(group.length,4); assert.equal(group[0][2],240);
    const hud=questSummary(r); assert.equal(hud.title,'Practice range'); assert.match(hud.objective,/Moving · Counterattacking · Mortal · Strength 3/);
    assert.match(hud.contracts,/Menu: setup \/ refresh/);
    const chest=r.findInteract(); assert.ok(chest.ok); assert.equal(chest.type,'practiceChest');
    for(let i=0;i<2;i++) { r.completeInteract(chest); r.pickChoice(0); }
    assert.equal(r.player.itemCount,2); const items={...r.player.items};
    for(let i=0;i<130;i++) stepRaid(r,1/60); assert.notDeepEqual(pose(r),group);
    assert.ok(r.areas.some(a=>a.kind==='tele'),'counterattack can be dodged');
    r.damagePlayer(1e5,r.player.x,r.player.z); assert.ok(r.over && !r.result,'death never creates a settlement');
    const fresh=session.build(yard); assert.equal(fresh.player.hp,fresh.player.maxHp);
    assert.deepEqual(fresh.player.items,items); assert.equal(fresh.player.classId,classId); assert.deepEqual(pose(fresh),group);
    assert.deepEqual(comparison.player.items,{}); assert.deepEqual(new PracticeSession().build(yard).player.items,{});
    const p=newProfile(), before=structuredClone(p); applyRaidResult(p,{mode:'range',outcome:'extracted',inv:[{value:9999}]}); assert.deepEqual(p,before);
  }
});

test('range target mortality, movement, response and automatic refresh are independent switches',()=>{
  const s=new PracticeSession(); let r=s.build(yard,{...RANGE_DEFAULTS,count:2,mortal:false});
  const [a,b]=s.targets, start=pose(r); r.killEnemy(a); r.killEnemy(b); assert.ok(s.targets.every(e=>!e.dead));
  for(let i=0;i<240;i++) stepRaid(r,1/60);
  assert.deepEqual(pose(r).map(p=>p.slice(0,3)),start.map(p=>p.slice(0,3))); assert.deepEqual(r.areas,[]);
  r=s.build(yard,{...s.setup,mortal:true}); s.targets.forEach(e=>r.killEnemy(e)); stepRaid(r,1/60);
  assert.ok(s.targets.every(e=>e.dead),'manual stays clear');
  r=s.build(yard,{...s.setup,refresh:'auto'}); s.targets.forEach(e=>r.killEnemy(e)); stepRaid(r,1/60);
  assert.equal(s.targets.length,2); assert.ok(s.targets.every(e=>!e.dead));
});

test('a lethal practice hit runs live on-kill bonuses without dropping cargo',()=>{
  const session=new PracticeSession(), r=session.build(yard), e=session.targets[0];
  r.giveItem('scoring_bit'); e.st.plagueT=1;e.st.plagueParams=r.skillBuild.slots.r.params; r.killEnemy(e);
  assert.ok(r.areas.some(a=>a.kind==='cloud')); assert.ok(e.dead); assert.deepEqual(r.pickups,[]); assert.deepEqual(r.player.inv,[]);
});

test('practice prepares a legal pair without reducing high levels, and refuses to displace a full row',()=>{
  const s=new PracticeSession(),r=s.build(yard),p=r.player;
  const pick=id=>r.pickChoice(r.choice.ids.indexOf(id));
  r.giveItem('meridian_pulse',true,9);s.openChest(r);pick('pair');pick('cold_bus');
  assert.equal(p.items.meridian_pulse,9);assert.equal(p.items.rime_plate,4);assert.deepEqual(p.links,[]);assert.ok(p.ready.includes('cold_bus'));
  for(const id of ['split_filament','drag_hook','reach_collar','follow_charge','return_draw'])r.giveItem(id);
  s.openChest(r);pick('pair');assert.ok(!r.choice.ids.includes('residual_grid'));pick('keep');assert.equal(p.itemCount,7);
  s.openChest(r);pick('reset');
  assert.deepEqual(r.choice.ids,['keep','confirm'],'a fresh activation of the initially focused card must be safe');
  r.pickChoice(0);assert.equal(p.itemCount,7);
  s.openChest(r);pick('reset');pick('confirm');assert.deepEqual(p.items,{});
});


test('the practice chest only offers preparation when at least one half can actually gain a rank', () => {
  const s = new PracticeSession(), r = s.build(yard), p = r.player;
  const prepare = k => {
    s.openChest(r); r.pickChoice(r.choice.ids.indexOf('pair'));
    assert.ok(r.choice.ids.includes(k)); r.pickChoice(r.choice.ids.indexOf(k));
  };
  prepare('cold_bus');
  s.openChest(r);
  assert.ok(r.choice.ids.includes('cold_bus'), 'the live link remains available');
  r.pickChoice(r.choice.ids.indexOf('pair'));
  assert.ok(!r.choice.ids.includes('cold_bus'), 'two rank-4 halves cannot be prepared again');
  r.pickChoice(r.choice.ids.indexOf('keep'));
  const six = ['cold_bus', 'cage_current', 'shatter_veil', 'tow_line', 'banked_pulse', 'open_interval'];
  for (const k of six.slice(1)) prepare(k);
  assert.equal(p.itemCount, 12); s.openChest(r);
  assert.ok(!r.choice.ids.includes('pair'), 'full rows do not lead to an empty preparation submenu');
  for (const k of six) assert.ok(r.choice.ids.includes(k));
  r.pickChoice(r.choice.ids.indexOf('cold_bus'));
  assert.ok(p.links.includes('cold_bus'));
  assert.equal(p.items.meridian_pulse, 4);
});
