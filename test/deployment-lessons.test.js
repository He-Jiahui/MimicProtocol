import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDistrict, generateWorld } from '../src/sim/world.js';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { makeTutorial } from '../src/sim/tutorial.js';
import { applyRaidResult, newProfile, sellItem } from '../src/sim/profile.js';
import { exitInfo, JOB } from '../src/sim/jobs.js';
import { questSummary } from '../src/ui/map-quests.js';
import { markerStyle } from '../src/ui/map-symbols.js';
import { Hud } from '../src/ui/hud.js';
import { t } from '../src/i18n/index.js';

const district = generateDistrict(1,0), annex = generateWorld(1,{annex:true});
const at = (r,q) => Object.assign(r.player,{x:q.x,z:q.z});
const lesson = (stage, checkpoint) => new Raid({world:annex,mode:'tutorial',script:makeTutorial({stage,checkpoint})});

test('the first approach requires an actual street read, then offers a second coat and the cleared gate', () => {
  const r = new Raid({world:district,firstDeployment:true,orders:[{id:'job1',type:'survey',sector:0,left:2}]});
  const a = r.approach;
  assert.equal(questSummary(r).title,'First deployment'); assert.equal(r.route.target.key,'training:contact');
  at(r,a.terminal); assert.notEqual(r.findInteract()?.type,'terminal');
  at(r,a.at); stepRaid(r,1/60); assert.equal(a.step,'contact'); assert.equal(r.comms.wait,null);
  assert.deepEqual(r.ops.list,[]); assert.equal(exitInfo(r,r.world.extractions[0]).open,false);
  assert.ok(r.doScan()); stepRaid(r,1/60);
  assert.equal(a.step,'terminal'); assert.equal(r.route.target.id,a.terminal.id);
  const second = r.enemies.find(e => e !== a.contact && e.state==='disguised'); assert.ok(second && !second.scanned);
  at(r,a.terminal); r.player.cd.scan=0; r.doScan(); assert.equal(second.scanned,true);
  r.completeInteract(r.findInteract()); assert.equal(r.approach,null); assert.equal(r.ops.list[0].id,'job1');
  assert.equal(r.route.target.id,r.world.extractions[0].id); assert.ok(exitInfo(r,r.world.pois[r.route.target.id]).open);
  assert.match(t(r.events.find(e=>e.key==='handoff').text), /Shelter Gate.*leave, or stay and explore/);
  stepRaid(r,1/60); assert.ok(r.comms.wait>0);
});

test('clearance and train service are independent of distance and map pigment',()=>{
  const r = new Raid({world:district}), rail=r.world.extractions[2]; r.poi[rail.id].known=true;
  at(r,rail); r.time=JOB.RAIL_CYCLE-1;
  assert.ok(exitInfo(r,rail).timetable); assert.equal(r.nearestExtraction(true),null);
  const style=()=>markerStyle(r,{kind:'extract',id:rail.id}).shape;
  assert.equal(style(),'closedExit'); r.unlockExtraction(); assert.equal(style(),'extract'); assert.equal(r.nearestExtraction(true),rail);
  assert.match(t(exitInfo(r,rail).cond),/Clearance granted · Train at the platform/);
  r.time=0; assert.equal(style(),'closedExit'); assert.equal(r.nearestExtraction(true),r.world.extractions[0]);
});

test('a burst of Relay traffic cannot evict or shorten the scan lesson; resolved directions expire',()=>{
  const r=new Raid({world:district}), h=Object.assign(Object.create(Hud.prototype),{raid:r,relayQ:[],radioNotes:[],relayT:7});
  h.handleEvents([...r.events.filter(e=>e.t==='relay'),...Array.from({length:5},()=>({t:'relay',text:'chatter'}))]);
  assert.match(t(h.relayQ[0].text),/pulse traces disguises/); assert.equal(h.relayT,7);
  const lock=h.radioNotes.find(e=>e.key==='clearance'); assert.ok(h.radioValid(lock)); r.unlockExtraction(); assert.ok(!h.radioValid(lock));
  assert.ok(h.radioValid(h.radioNotes.find(e=>e.key==='lesson')));
});

test('Annex checkpoints restore the next exercise and its packed supplies; revealed and escaped coats are not kills',()=>{
  const checkpoints=[]; const r=lesson(1,i=>checkpoints.push(i)), A=r.world.annexData;
  for (const c of A.containers) r.openContainer(c,r.cont[c.id]);
  r.script.update(r,.1); assert.equal(r.script.stage,1); assert.match(t(r.script.objective().progress),/0\/3 packed/);
  for (const c of A.containers) r.take(r.cont[c.id].items);
  r.script.update(r,.1); assert.deepEqual(checkpoints,[2]);
  for (const i of [2,3,4,5,6,7]) {
    const next=lesson(i,()=>assert.fail('resuming must not advance the checkpoint'));
    assert.equal(next.script.stage,i); assert.equal(next.player.inv.length,3); assert.equal(next.script.blockExtract,i!==7);
    assert.ok(next.world.annexData.containers.every(c=>next.cont[c.id].opened));
  }
  const m=lesson(5), s=m.script; at(m,s.mimics[0]); m.doScan();
  for(const e of s.mimics) m.reveal(e); s.update(m,.1); assert.equal(s.stage,5); assert.equal(s.n,0);
  for(const e of s.mimics.slice(0,2)) m.killEnemy(e);
  Object.assign(s.mimics[2],{escaped:true,dead:true}); s.update(m,.1);
  assert.equal(s.n,2); assert.ok(!s.mimics[2].dead); m.killEnemy(s.mimics[2]); s.update(m,.1); assert.equal(s.stage,6);
  const cells=lesson(4); cells.player.cd.r=20; cells.script.update(cells,.1); assert.equal(cells.script.stage,4);
});

test('a sold Annex case does not become replenishable by replay even during the unfinished hub checklist',()=>{
  const r=lesson(7), p=newProfile(); r.finish('extracted'); applyRaidResult(p,r.result);
  p.stash.filter(it=>it.kind==='loot').forEach(it=>sellItem(p,it.uid));
  for (const done of [false,true]) {
    p.tutorial.done=done; p.lastDebrief={mode:'raid',outcome:'dead'}; const before=structuredClone(p);
    applyRaidResult(p,r.result); assert.deepEqual(p,before);
  }
});

test('the first hack links only disclosed exits and its quest row can restore the guide', async () => {
  const { knownSites, visibleLinks } = await import('../src/ui/map-sites.js');
  const { mapQuestHTML } = await import('../src/ui/map-quests.js');
  const r = new Raid({ world: district, firstDeployment: true }), a = r.approach;
  at(r,a.at); r.doScan(); stepRaid(r,1/60);
  const sites = knownSites(r), key = `terminal:${a.terminal.id}`;
  assert.ok(mapQuestHTML(r).includes(`data-site="${key}"`));
  assert.deepEqual(visibleLinks(r,sites).filter(([s,,label]) => s.key === key && label === 'Hack for clearance').map(([,e]) => e.id),
    district.extractions.filter(q => q && r.poi[q.id].known).map(q => q.id));
  assert.ok(sites.some(s => s.kind === 'extract'));
});
