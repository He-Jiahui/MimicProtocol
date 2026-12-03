import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid } from '../src/sim/raid.js';
import { t } from '../src/i18n/index.js';
import { generateWorld } from '../src/sim/world.js';
import { PIECES, SENSORS, EFFECTORS, ADVANCED, FIRST_SENSORS, pairCost, sensorScale, effectorScale } from '../src/sim/accessory-data.js';
import { givePiece, swapPieces, bagDiscard, discardDraft, stipend, openDraft, station, cacheTerms, baseOffers } from '../src/sim/accessory-draft.js';
import { grant, flushAccessories } from '../src/sim/accessory-combat.js';
import { castSkill } from '../src/sim/skills.js';
import { EQUIPMENT_PASSIVES, GEAR_AFFIX_IDS } from '../src/sim/data.js';
import { gearStats, affixRange, rollGear } from '../src/sim/loot.js';
import { Rng } from '../src/core/rng.js';
import { PracticeSession, restorePracticePairs } from '../src/sim/practice.js';
const world = generateWorld(192, { annex: true });
world.fillRect(45, 60, 159, 139, 0);
function room(classId = 'rifleman') {
  const r = new Raid({ world, mode: 'sandbox', classId, seed: 7 }),
    p = r.player;
  Object.assign(p, { x: 100, z: 100, face: 0 });
  r.world.place(p);
  const dummy = (x = 102, z = 100) => {
    const e = r.spawnEnemy('dummy', x, z);
    e.hp = e.maxHp = 10000;
    return e;
  };
  return { r, p, dummy };
}
const pick = (r, id) => {
  const i = r.choice.ids.indexOf(id);
  assert.ok(i >= 0, id);
  r.pickChoice(i);
};
const give = (r, id, n = 4) => {
  assert.equal(r.giveItem(id, true, n), true);
  r.player.crit = 0;
};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} vs ${b}`);
const aim=e=>({aimX:e.x,aimZ:e.z,mx:0,mz:0});
test('FIFO resolves after the open pick; exactly 11 level drafts at level 12 and 59 at cap', () => {
  const { r, p } = room();
  r.mode = 'raid';
  const cap = Array.from({ length: 59 }, (_, i) => Math.round(12 + 10 * (i + 1) + 0.8 * (i + 1) ** 2));
  const heals = [];
  r.heal = (n, label) => heals.push(label);
  r.offerChoice('Curse', ['first'], () => {
    give(r, 'quiet_ear');
    give(r, 'ward_cell');
  });
  r.addXp(cap.slice(0, 11).reduce((a, b) => a + b));
  r.draft('Case', 3, 3, 2);
  assert.equal(p.level, 12);
  assert.equal(r.choice.title, 'Curse');
  assert.equal(heals.length, 11);
  r.pickChoice(0);
  assert.ok(r.choice.ids.includes('shatter_veil'));
  pick(r, 'shatter_veil');
  for (let i = 3; i <= 12; i++) {
    assert.equal(r.choice.draft.level, i);
    r.pickChoice(0);
  }
  assert.equal(r.choice.title, 'Case');
  r.pickChoice(0);
  r.addXp(1e9);
  let n = 11;
  while (r.choice) {
    n++;
    r.pickChoice(0);
  }
  assert.equal(n, 59);
  assert.equal(p.level, 60);
  assert.equal(heals.length, 59);
  r.draft('Case');
  r.draft('Next');
  r.finish('dead');
  assert.deepEqual([r.choice, r.rewards.length], [null, 0]);
});
test('stipends cannot multiply a paid refund; a healthy narrow cache pays no stipend', () => {
  const { r, p } = room();
  give(r, 'salvage_loop', 20);
  p.credits = 25;
  // Zero-width exercises the defensive exhaustion settlement; a real full grid still offers upgrades.
  assert.equal(cacheTerms(100, 25, 0).canBuy, false);
  assert.equal(cacheTerms(24, 25, 2).canBuy, false);
  assert.equal(cacheTerms(100, 25, 1).label.values.refund, 25);
  assert.equal(cacheTerms(100, 86, 1).label.values.refund, 60);
  p.credits -= 25;
  openDraft(r, { width: 0, floor: 0, q: 1, price: 25 });
  assert.equal(r.choice, null);
  assert.equal(p.credits, 25);
  assert.equal(stipend({ level: 2 }), 25);
  assert.equal(stipend({}), 60);
  r.draft('Supply Cache', 2, 0, 1, { price: 25 });
  assert.ok(!r.choice.ids.includes('stipend'));
});
test('physical Case captures quality and charges Titan once; ordinary elite keeps its separate loot', () => {
  const { r, p } = room();
  r.mode = 'raid';
  r.rLoot.chance = () => true;
  const enemy = (flags = {}) => Object.assign(r.spawnEnemy('walker', 103, 100, { state: 'hunt', elite: ['armored'] }), flags);
  r.killEnemy(enemy());
  assert.equal(r.pickups.filter((k) => k.kind === 'case').length, 0);
  assert.ok(r.pickups.some((k) => k.kind === 'gear'));
  assert.ok(r.pickups.some((k) => k.kind === 'sample'));
  r.killEnemy(enemy({ wanted: true, wasDisguised: true }));
  assert.deepEqual(
    r.pickups.filter((k) => k.kind === 'case').map((k) => k.floor),
    [1],
  );
  const titan = r.spawnEnemy('titan', 105, 100);
  r.killEnemy(titan);
  const prize = r.pickups.find((k) => k.titan);
  const q = prize.q;
  give(r, 'salvage_loop', 50);
  r.updatePickups(0.6);
  assert.equal(prize.x, 105);
  assert.equal(r.traces.size, 0);
  p.x = 105;
  r.updatePickups(0.1);
  assert.equal(r.pressT, 75);
  assert.equal(r.choice.draft.q, q);
  assert.equal(r.choice.draft.floor, 3);
  r.pickChoice(0);
  r.updatePickups(0.5);
  assert.equal(r.pressT, 75);
});
test('reach geometry uses post-tree dimensions once and leaves automatic and first-target ranges alone', () => {
  const keys = {
    rifleman: ['burstRadius', 'halfArc'],
    blade: ['range', 'radius'],
    summoner: ['range', 'openingRadius'],
    toxic: ['radius', 'hopRange'],
    seamwright: ['radius', null],
    surveyor: ['radius', 'pulseRadius'],
  };
  for (const [cls, dims] of Object.entries(keys)) {
    const { r } = room(cls),
      base = r.skillBuild.slots;
    r.setGear({...r.gear,reach_collar:15});
    for (const [i, s] of ['m2', 'r'].entries()) {
      const a = base[s].params,
        b = r.skillBuild.slots[s].params;
      for (const k of Object.keys(a)) if (typeof a[k] === 'number') near(b[k], k === dims[i] ? 1.15 * a[k] : a[k]);
    }
  }
  const { r, dummy } = room('surveyor');
  r.setGear({...r.gear,reach_collar:15});
  const dead = dummy();
  dead.st.offsetMark = true;
  r.killEnemy(dead);
  assert.equal(r.areas.find((a) => a.kind === 'readerFuse').r, 5);
  const e = dummy();
  r.player.readerMarks = [e];
  e.st.offsetMark = true;
  castSkill(r, 'm2', aim(e));
  near(r.areas.at(-1).r, 5.75);
});

test('first draw always offers a class-appropriate sensor and a damage effector as one level-one pair',()=>{
  for(const cls of Object.keys(FIRST_SENSORS)) {
    const {r,p}=room(cls); r.mode='raid'; r.time=1500;
    r.draft('First',3,3,2); const d=r.choice.draft;
    assert.equal(new Set(d.offers.map(o=>o.id)).size,3);
    for(const o of d.offers){assert.ok(FIRST_SENSORS[cls].includes(o.id));assert.equal(EFFECTORS[o.effector].kind,'damage');}
    const o=d.offers[1];d.rowById[o.id]=4;pick(r,o.id);
    assert.deepEqual([p.pairs[4].s,p.pairs[4].e],[{id:o.id,n:1},{id:o.effector,n:1}]);assert.equal(p.itemCount,2);
  }
});
test('closed case grade and separate catch-up change the preview and actual gain by the same amount',()=>{
  for(const [floor,label,gain] of [[0,'Standard',1],[1,'Enhanced',1],[3,'Prototype',2]]) {
    for(const [mode,bonus] of [['raid',1],['chapter',0],['prologue',0]]) {
      const {r,p}=room();r.mode=mode;give(r,'needle_driver',1);r.time=1800;
      r.rLoot.weighted=weights=>weights.findIndex(n=>n>0);
      if(mode==='raid'){const crate=r.dropCase(p,floor,1,'quality');r.updatePickups(.4);assert.ok(!r.pickups.includes(crate));}
      else r.draft('Scripted choice',2,floor,1,{scripted:true});
      const {id}=r.choice.draft.offers[0],from=p.items[id]||0;
      assert.equal(t(r.choice.cards[id].tag),`${label} · Lv ${from} → ${from+gain+bonus}`);
      pick(r,id);assert.equal(p.items[id],from+gain+bonus);
    }
  }
});
test('same-side duplicates grow at six, discard refreshes one side, and bag discard is once per draw',()=>{
  const {r,p}=room();const ids=Object.keys(SENSORS).slice(0,6);ids.forEach(id=>give(r,id));
  assert.ok(!r.giveItem('dose_latch'));give(r,ids[0],3);assert.equal(p.items[ids[0]],7);
  give(r,'needle_driver');r.draft('Supply Cache',2,1,1);const original=r.choice.draft.offers.find(o=>EFFECTORS[o.id]);
  assert.ok(discardDraft(r,ids[1]));assert.ok(r.choice.draft.offers.includes(original));
  assert.ok(!r.choice.ids.includes(ids[1]));assert.ok(!discardDraft(r,ids[2]));pick(r,original.id);
  give(r,ids[1]);assert.ok(bagDiscard(r,ids[1]));assert.ok(!bagDiscard(r,ids[2]));
  assert.ok(effectorScale(20)>effectorScale(10) && sensorScale(20)>sensorScale(10));
});
test('reserving Compactor Assemble spends a real card, displaces the other half and locks every route',()=>{
  const {r,p}=room();givePiece(r,'bore_tap',true,4,1);givePiece(r,'burn_thread',true,4,3);givePiece(r,'needle_driver',true,2,1);
  const site={kind:'compactor',state:'known',uses:0};station(r,site);pick(r,'kiln_shell');pick(r,'keep');assert.equal(site.uses,0);
  station(r,site);pick(r,'kiln_shell');pick(r,'confirm');assert.equal(site.uses,1);assert.equal(r.choice,null);
  assert.deepEqual(p.links,[]);assert.equal(p.pairs[3].e.id,'burn_thread');
  const before=p.items;r.draft('Actual reward',3,3,1);assert.equal(r.choice.ids.length,3);assert.equal(r.choice.draft.offers.length,2);pick(r,'kiln_shell');assert.equal(r.choice,null);
  assert.deepEqual(p.items,before);assert.deepEqual(p.links,['kiln_shell']);assert.equal(p.pairs[3].e.id,'needle_driver');
  assert.equal(p.pairs[1].lockUntil-r.time,8);assert.equal(p.pairs[3].lockUntil-r.time,8);
  for(const col of ['s','e'])assert.equal(swapPieces(r,col,1,0),false);
  assert.equal(swapPieces(r,'e',3,1),false);
  station(r,{kind:'reprinter',state:'known'});assert.deepEqual(r.choice.ids,['needle_driver','keep']);pick(r,'keep');
  give(r,'burn_thread',1);assert.equal(p.pairs[1].e.n,5);r.removeItem('burn_thread');assert.deepEqual(p.items,{needle_driver:2});
});
test('restoring practice copies only ordered pieces and validated links; stale inventories cannot load',()=>{
  const session=new PracticeSession();const r=session.build(world);givePiece(r,'scan_comb',true,4,3);givePiece(r,'frost_vent',true,4,3);
  session.openChest(r);pick(r,'cold_bus');Object.assign(r.player.pairs[3],{meter:15,tokens:29,lastFires:4,lockUntil:999});
  const p=session.build(world).player;assert.deepEqual(p.links,['cold_bus']);assert.equal(p.pairs[3].s.id,'scan_comb');
  assert.deepEqual([p.pairs[3].meter,p.pairs[3].tokens,p.pairs[3].lastFires,p.pairs[3].lockUntil],[0,0,0,0]);
  const blank=new PracticeSession().build(world);assert.equal(restorePracticePairs(blank,{items:{cadence_spring:4},links:[]}),false);
  const invalid=structuredClone(session.savedPairs);invalid.order[0][0]='hardlight_weave';invalid.items.hardlight_weave=4;
  assert.equal(restorePracticePairs(blank,invalid),false);assert.deepEqual(blank.player.items,{});
});
test('one cut: the legacy pool cannot enter a draft, a physical case, a station recipe or an unversioned save',()=>{
  const {r,p}=room();const old='hair_trigger spike_gloves plating coolant salvage_eye piercer magnet static_coil arc_lead venom_sac overwatch hardlight frag_rounds orbit_blades arc_emitter nova_core anticoagulant hive_core mimic_heart ghost_signal thermite split_filament follow_charge aftershock_lattice return_draw scoring_bit meridian_pulse thermite_thread reach_collar impact_reserve hardlight_weave thorn_mesh slip_ward stride_capacitor plate_reserve stride_oils ablative_film rime_plate second_skin quiet_suture echo_step salvage_hem ghost_veil'.split(' ');
  assert.deepEqual([Object.keys(SENSORS).length,Object.keys(EFFECTORS).length,Object.keys(ADVANCED).length],[20,22,12]);
  for(const id of old)assert.ok(!PIECES[id] && !r.giveItem(id));
  for(const u of Object.values(ADVANCED)){assert.ok(SENSORS[u.sensor]);assert.ok(EFFECTORS[u.effector]);}
  for(let i=0;i<100;i++)for(const o of baseOffers(r,{q:2,floor:0},['sensor','effector']))assert.ok(!old.includes(o.id));
  assert.ok(!('accessoryRows' in p));
});
test('the five fixed-range gear fittings roll, equip and affect real raid stats, without consuming a pair',()=>{
  const ranges={reach_collar:[5,15],impact_reserve:[3,10],plate_reserve:[5,14],stride_oils:[2,7],ablative_film:[2,7]};
  const rng=new Rng(487),seen=new Set();for(let i=0;i<500;i++)for(const a of rollGear(rng,{rarity:3}).affixes)seen.add(a.k);
  for(const [id,bounds] of Object.entries(ranges)){
    assert.ok(EQUIPMENT_PASSIVES[id] && seen.has(id) && GEAR_AFFIX_IDS.includes(id));
    for(const ilvl of [10,42,80])assert.deepEqual(affixRange(id,ilvl),bounds);
  }
  const {r,p}=room(), base=gearStats({});r.setGear(base);const hp=p.maxHp,speed=p.speed,dr=p.dr,pool=r.damagePool('skill'),radius=r.skillBuild.slots.m2.params.burstRadius;
  const g=gearStats({waist:{slot:'waist',rarity:1,ilvl:10,affixes:Object.entries(ranges).map(([k,[,v]])=>({k,v}))}});
  r.setGear(g);assert.equal(p.maxHp,Math.round(hp*1.14));near(p.speed,speed*1.07);near(p.dr,dr+.07);
  near(r.damagePool('skill'),pool+.10);near(r.skillBuild.slots.m2.params.burstRadius,radius*1.15);assert.equal(p.itemCount,0);
});

test('a wounded gear refit cannot heal by repeatedly removing and re-equipping Plate Reserve',()=>{
  const {r,p}=room(); const base={...r.gear},plate={...base,plate_reserve:14};p.hp=Math.round(p.maxHp*.45);const before=p.hp;
  for(let i=0;i<5;i++){r.setGear(plate);r.setGear(base);}assert.equal(p.hp,before);
});
test('ordinary chapter, prologue and range rewards cannot mint a device draw; scripted pieces remain legal',()=>{
  for(const mode of ['chapter','prologue','range']){
    const {r,p}=room();r.mode=mode;r.dropCase(p,3,1,'ambient');r.draft('Ambient cache');
    station(r,{kind:'compactor',state:'known'});assert.equal(r.choice,null);assert.equal(r.pickups.filter(k=>k.kind==='case').length,0);
    assert.ok(r.giveItem('trigger_cam'));assert.deepEqual(p.items,{trigger_cam:1});
  }
});
test('free acquisition preserves stock charge; a combat swap instead empties both rows for eight simulation seconds',()=>{
  const {r,p}=room();r.giveItem('shock_lance',true,1,2);Object.assign(p.pairs[2],{tokens:21,meter:65});
  r.giveItem('bore_tap',true,1,2);assert.deepEqual([p.pairs[2].meter,p.pairs[2].tokens,p.pairs[2].cost,p.pairs[2].percent],[65,21,120,54]);
  r.giveItem('trigger_cam',true,1,0);Object.assign(p.pairs[0],{meter:7,tokens:50});const start=r.time;
  assert.ok(swapPieces(r,'s',0,2));r.offerChoice('Paused',['keep'],()=>{});for(let i=0;i<900;i++)r.step(1/60);
  assert.equal(r.time,start);assert.deepEqual([0,2].map(i=>[p.pairs[i].meter,p.pairs[i].tokens,p.pairs[i].lockUntil]),[[0,0,start+8],[0,0,start+8]]);
  pick(r,'keep');for(let i=0;i<79;i++)r.step(.1);assert.ok([0,2].every(i=>p.pairs[i].tokens===0));
  for(let i=0;i<2;i++)r.step(.1);assert.ok([0,2].every(i=>p.pairs[i].tokens>0));
});

test('Drag Hook pulls along the contact line from rest, caps at its anchor, and cancels on transfer to a tether', () => {
  for (const slices of [[0.06, 0.18], [0.06, 0.04, 0.08, 0.06]]) {
    const { r, dummy } = room();
    give(r, 'drag_hook');
    const anchor = dummy(101), body = r.spawnEnemy('walker', 105, 100, { state: 'static' });
    const nearBody = r.spawnEnemy('walker', 101, 100.5, { state: 'static' });
    const caught = r.spawnEnemy('walker', 101, 103, { state: 'static' });
    const row=r.player.pairs[0];row.tokens=row.cost;grant(r,0,row.cost,{target:anchor});flushAccessories(r);
    assert.ok(caught.contactMotions?.length);
    near(body.x, 105); near(nearBody.z, 100.5);
    caught.readerTether = {};
    r.updateEnemies(slices[0]);
    near(body.x, 104.5); near(body.z, 100); near(nearBody.z, 100.4375);
    for (const dt of slices.slice(1)) r.updateEnemies(dt);
    near(body.x, 101); near(nearBody.z, 100); near(caught.z, 103);
    r.updateEnemies(0.4);
    near(body.x, 101); near(nearBody.z, 100); near(caught.z, 103);
  }
});

test('Cage Current spends its outward impulse on the enemy clock and leaves no late motion', () => {
  const { r, p } = room();
  const attacker = r.spawnEnemy('dummy',110,100), body = r.spawnEnemy('walker',102,100,{state:'static'});
  give(r,'arc_splitter'); give(r,'strike_plate');
  Object.assign(p.pairs[0],{adv:'cage_current',tokens:10000});
  grant(r,0,pairCost(p.pairs[0]),{attacker}); flushAccessories(r);
  near(body.x,102); r.updateEnemies(.12); near(body.x,105);
  r.updateEnemies(.12); near(body.x,106); r.updateEnemies(.5); near(body.x,106);
});
