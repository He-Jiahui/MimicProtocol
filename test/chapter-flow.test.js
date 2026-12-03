import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid, stepRaid } from '../src/sim/raid.js';
import { watchEncounters, fileEncounters } from '../src/sim/bestiary.js';
import { generateDistrict } from '../src/sim/world.js';
import { makeChapter } from '../src/sim/chapter.js';
import { BEATS, SEGMENTS, CHAPTER_WARD, CHAPTER_SEED, chooseChapterMode, chapterMode, recordChapter } from '../src/sim/chapter-track.js';
import { chapterStreetSites } from '../src/sim/chapter-streets.js';
import { newProfile, applyRaidResult, loadProfile, saveProfile, settleAbandoned } from '../src/sim/profile.js';
import { mapQuestHTML, questSummary } from '../src/ui/map-quests.js';
import { routeTargets } from '../src/sim/route.js';
import { lineAlive } from '../src/ui/speakers.js';

const world = generateDistrict(CHAPTER_SEED, 0, CHAPTER_WARD);
const ward = p => new Raid({ world, mode: 'chapter', deployId: 'chapter-run', script: makeChapter(p, (...args) => recordChapter(p, ...args)) });
const memory = () => { const m = new Map(); return { getItem: k => m.get(k), setItem: (k,v) => m.set(k,v), removeItem: k => m.delete(k) }; };
const tick = r => stepRaid(r, 1/60);
// Relocate across long street legs and resolve damage directly. Interactions,
// scanners, timers, routing, persistence and settlement use the live game paths.
const position = (r, q) => { Object.assign(r.player, { x:q.x, z:q.z }); r.world.place(r.player); r.script.update(r, 0); };
function use(r, offer) {
  position(r, offer); const live = r.findInteract(); assert.equal(live?.key, offer.key);
  stepRaid(r, 1/60, { interactPressed:true });
  if (live.mode === 'confirm') stepRaid(r, 1/60, { interactPressed:true });
  else for (let i=0; i<Math.ceil(live.need*60)+1; i++) tick(r);
}

test('the uninterrupted ward pays no numeric reward, including at the return to the lift', () => {
  const p = newProfile(), r = ward(p), script = r.chapter, sites = chapterStreetSites(r.world);
  watchEncounters(r, p, false);
  const start = structuredClone(p.classes), checkpoints = new Set();
  const check = step => {
    assert.equal(script.ctx.step, step); checkpoints.add(step); assert.equal(r.over, false);
    assert.equal(r.quiet, true); assert.equal(r.approach, undefined); assert.equal(r.mainline, null);
    assert.doesNotMatch(mapQuestHTML(r), /Lair gate and fittings|Field jobs|Burst comm|Supply Drop/);
    assert.equal(routeTargets(r).length, script.frame.target ? 1 : 0);
    if (step <= 9) assert.match(questSummary(r).objective, new RegExp(BEATS[step-1].title));
  };
  check(1); assert.ok(chooseChapterMode(p, 'explore').ok, 'no street record is needed to leave the investigation');
  assert.ok(chooseChapterMode(p, 'mainline').ok);
  const oldOrder = r.events.find(e=>e.text===BEATS[0].order);
  for (let i=0;i<3;i++) use(r,script.frame.offers[0]);
  check(2); assert.equal(lineAlive(oldOrder,e=>e.valid()),false); assert.ok(p.tutorial.districtBriefed);
  for (let i=0;i<3;i++) use(r,script.frame.offers[0]);
  check(3); for (const knot of sites.knots) { position(r,knot); r.player.cd.scan=0; r.doScan(); }
  check(4); position(r,sites.queue); r.player.cd.scan=0; r.doScan();
  for (let i=0;i<10;i++) use(r,script.frame.offers[0]);
  check(5); use(r,script.frame.offers[0]); check(6);
  const tower=r.world.towers.find(t=>t.name==='Bobbin Court'); position(r,tower.layers[0].anchor);
  position(r,script.frame.target); const ride=r.findInteract(); assert.equal(ride.poi.toStorey,20); r.completeInteract(ride); tick(r);
  for(let i=0;i<3;i++) { r.enemies.filter(e=>e.group==='chapterRoof' && !e.dead).forEach(e=>r.killEnemy(e)); tick(r); }
  check(7); position(r,script.frame.target); r.completeInteract(r.findInteract()); tick(r);
  position(r,script.frame.target); r.enemies.filter(e=>e.group==='chapterBrood').forEach(e=>r.killEnemy(e)); tick(r);
  check(8); for(const s of r.nest.sites) { position(r,s); r.player.cd.scan=0; r.doScan(); }
  use(r,script.frame.offers[0]); check(9); position(r,r.nest.gate); r.killEnemy(r.boss.e); tick(r);
  check(10); assert.deepEqual([...checkpoints],Array.from({length:10},(_,i)=>i+1));
  assert.equal(p.chapter.facts.matron,true); assert.equal(chapterMode(p),'explore');
  fileEncounters(r, r.events, p, () => {});
  assert.deepEqual(new Set(p.bestiary), new Set(['mite', 'walker']));
  r.finish('extracted'); applyRaidResult(p,r.result); applyRaidResult(p,r.result);
  assert.deepEqual([p.stats.raids,p.stats.extractions,p.stats.bossKills,p.cash,p.samples,p.cores,p.tierUnlocked,p.stash.length],[1,0,0,300,2,0,1,0]);
  assert.deepEqual(p.classes,start); assert.equal(p.lastDebrief.operatorXp.gain,0); assert.deepEqual(p.mainline.proven,[]);
});

test('each segment fits three to seven distinct verbs and has a peak followed by a lower demand or the quiet close', () => {
  for (const {beats} of SEGMENTS) {
    assert.ok(beats.length>=3 && beats.length<=7); assert.equal(new Set(beats.map(b=>b[1])).size,beats.length);
    const pressure=beats.map(b=>b[3]); assert.ok(Math.max(...pressure)>Math.min(...pressure));
    const peak=BEATS.findIndex(b=>b.title===beats[pressure.indexOf(Math.max(...pressure))][0]);
    assert.ok((BEATS[peak+1]?.pressure ?? 0)<BEATS[peak].pressure);
  }
});

test('old receipts survive mode switching; interrupted evidence, cash fines and collected containers settle only once', () => {
  const p=newProfile(), storage=memory(); p.cash=12; p.mainline={beat:4,mode:'explore',met:['static'],proven:['cursed']}; p.tutorial.districtBriefed=true;
  assert.ok(chooseChapterMode(p,'mainline').ok); assert.equal(chapterMode(p),'mainline'); const legacy=structuredClone(p.mainline);
  recordChapter(p,4,{traced:['a','b','c','d','e'],wrong:['resident-1'],carrier:'arcade'});
  const r=ward(p), c=world.containers.find(c=>c.zone>0); r.completeInteract({type:'container',c,st:r.cont[c.id]});
  const drawer = structuredClone(r.cont[c.id].items); if (drawer?.length) {
    const taken=r.take(r.cont[c.id].items,null,r.cont[c.id].items[0]); assert.ok(taken);
  }
  const floor = r.pickups.find(k => k.floorKey);
  assert.ok(floor); assert.equal(r.take([floor.item], floor), 1);
  r.finish('dead'); let d=applyRaidResult(p,r.result); assert.deepEqual([d.assessed,d.collected,p.cash],[30,12,0]);
  saveProfile(storage,p); const q=loadProfile(storage); assert.deepEqual(q.mainline,legacy); assert.ok(chooseChapterMode(q,'explore').ok);
  assert.equal(chapterMode(q),'explore'); assert.ok(chooseChapterMode(q,'mainline').ok);
  const again=ward(q); assert.equal(again.chapter.ctx.step,4); assert.deepEqual(again.chapter.ctx.facts.wrong,['resident-1']);
  assert.ok(again.cont[c.id].opened); assert.deepEqual(again.cont[c.id].items,r.cont[c.id].items ?? []);
  assert.ok(!again.pickups.some(k => k.floorKey === floor.floorKey), 'the taken original floor find is not replaced');
  again.deployId='return'; again.finish('extracted'); d=applyRaidResult(q,again.result); assert.equal(d.assessed,0);
});


test('closing the tab cannot erase a recorded evacuation fine or charge it twice', () => {
  const p = newProfile(); p.cash = 18;
  recordChapter(p, 4, { wrong: ['resident-1', 'resident-1', 'resident-6'] });
  assert.deepEqual(settleAbandoned(p), [{ assessed: 60, collected: 18 }]);
  assert.equal(p.cash, 0); p.cash = 150;
  assert.deepEqual(settleAbandoned(p), []); assert.equal(p.cash, 150); assert.equal(p.cashOwed, 0);
});
