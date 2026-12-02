import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid } from '../src/sim/raid.js';
import { makeChapter } from '../src/sim/chapter.js';
import { generateDistrict } from '../src/sim/world.js';
import { findRoute } from '../src/sim/route.js';
import { chapterStreetSites, streetFrame } from '../src/sim/chapter-streets.js';
import { t } from '../src/i18n/index.js';

function run(step=1, facts={}) {
  const world=generateDistrict(1,0,{itinerary:{first:'city'}});
  const raid=new Raid({world,seed:1,mode:'chapter'});
  const ctx={step,facts:structuredClone(facts),local:{},save(){},advance(){this.step++; this.local={};}};
  const walk=p=>Object.assign(raid.player,{x:p.x,z:p.z});
  return {raid, ctx, walk, sites:chapterStreetSites(world), frame:(dt=0)=>streetFrame(raid,ctx,dt)};
}
function operate(a,o) {
  a.walk(o); const fresh=a.frame().offers.find(q=>q.key===o.key);
  assert.ok(fresh); fresh.act();
}

test('read three separate records, choose a forecast supply carrier, and find the same installation after resuming',()=>{
  const a=run();
  const first=a.frame().offers[0]; operate(a,first); first.act(); assert.deepEqual(a.ctx.facts.intel,['well']);
  for(let i=0;i<2;i++) operate(a,a.frame().offers[0]);
  assert.equal(a.ctx.step,2);
  const choice=a.frame(); assert.equal(choice.offers.length,2);
  for(const word of ['15','two scouts','lift','no scouts','stairs']) assert.ok(t(choice.line).includes(word),word);
  for(const lane of ['well','arcade']) {
    const b=run(2,a.ctx.facts); const [well,arcade]=b.frame().offers;
    const o=lane==='well'?well:arcade; operate(b,o); (lane==='well'?arcade:well).act();
    assert.equal(b.ctx.facts.carrier,lane,'a stale alternate socket cannot change the carrier');
    const c=run(2,b.ctx.facts);
    assert.equal(c.frame().offers.length,1); assert.equal(c.frame().props.filter(q=>q.kind==='beacon' && q.active).length,1);
    operate(c,c.frame().offers[0]); operate(c,c.frame().offers[0]);
    assert.equal(c.ctx.step,3); assert.equal(c.frame().props.filter(q=>q.kind==='beacon' && q.active).length,3);
    const dist=(u,v)=>Math.hypot(u.x-v.x,u.z-v.z);
    assert.ok(dist(c.sites.relay1,c.sites.relay2)>90); assert.ok(dist(c.sites.sockets[lane],c.sites.relay1)>90);
  }
});

test('a pulse must reach five different hidden bodies; directing or misdirecting is identity-specific across a resume',()=>{
  let a=run(3,{carrier:'well',beacons:['carrier','relay1','relay2']});
  a.frame().scan(); assert.deepEqual(a.ctx.facts.traced,[],'input at insertion cannot read remote actors');
  a.walk(a.sites.knots[0]); a.frame().scan(); a.frame().scan();
  assert.equal(a.ctx.facts.traced.length,2); const seen=a.ctx.facts.traced.slice();
  assert.ok(a.raid.enemies.filter(e=>seen.includes(e.chapterContact)).every(e=>e.scanned && e.noDrop && e.state==='revealing'));
  a=run(3,a.ctx.facts); a.walk(a.sites.knots[0]); a.frame().scan(); assert.deepEqual(a.ctx.facts.traced,seen);
  for(const knot of a.sites.knots.slice(1)) {a.walk(knot);a.frame().scan();}
  assert.equal(a.ctx.step,4); assert.equal(new Set(a.ctx.facts.traced).size,5);
  a.walk(a.sites.queue); const mixed=a.frame(); assert.equal(mixed.offers.length,13);
  assert.equal(new Set(mixed.offers.map(o=>t(o.label))).size,1,'the prompt cannot identify a Mimic');
  const wrong=mixed.offers.find(o=>o.key==='ch1:resident-1'); operate(a,wrong);wrong.act();
  assert.deepEqual(a.ctx.facts.wrong,['resident-1']); assert.equal(a.ctx.facts.directed.length,0);
  const fresh=run(4,a.ctx.facts); fresh.walk(fresh.sites.queue);
  assert.ok(!fresh.frame().offers.some(o=>o.key===wrong.key)); fresh.frame().scan();
  const genuine=fresh.frame().offers; assert.equal(genuine.length,10);
  for(const o of genuine) operate(fresh,o);
  assert.equal(fresh.ctx.step,5); assert.equal(new Set(fresh.ctx.facts.directed).size,10);
  assert.ok(fresh.raid.enemies.some(e=>e.chapterWalk?.length),'at least one resident is actually walking home');
});

test('both carriers rejoin at the crate with different playable costs; expiry retries without pay and an in-time claim survives the deadline',()=>{
  const outcomes=[];
  for(const lane of ['well','arcade']) {
    const a=run(5,{carrier:lane,directed:Array.from({length:10},(_,i)=>`sent-${i}`)});
    a.walk(a.sites.queue); const first=a.frame(), route=findRoute(a.raid,a.raid.player.x,a.raid.player.z,first.target);
    assert.equal(route.ok,true); assert.ok(route.length>150 && route.length<250);
    const extra=lane==='well'?15:0;
    assert.equal(a.ctx.facts.dropWindow.remaining,Math.min(120,Math.max(60,route.length/4.2+25))+extra);
    a.walk(first.target); a.frame(); const guards=a.raid.enemies.filter(e=>e.noDrop).length;
    assert.equal(guards,lane==='well'?2:0); outcomes.push(first.target);
    a.frame(a.ctx.facts.dropWindow.remaining+1); assert.equal(a.ctx.facts.intercepts,1); assert.equal(a.frame().offers.length,0);
    first.offers[0].act(); assert.equal(a.ctx.step,5);
    a.frame(20); const next=a.frame(); const o=next.offers[0]; a.raid.interactKey=o.key;
    a.frame(a.ctx.facts.dropWindow.remaining+1); assert.equal(a.ctx.facts.intercepts,1,'a claim begun in reach owns its three seconds');
    operate(a,o); assert.equal(a.ctx.step,6); assert.equal(a.ctx.facts.supply,lane);
    assert.deepEqual([a.raid.player.credits,a.raid.player.itemCount,a.raid.kills],[0,0,0]);
  }
  assert.notDeepEqual(outcomes[0],outcomes[1]);
});

// Use the actual interaction selector, cooldown, stay-in-reach progress and
// save callbacks. Operators are positioned at real sites, not walked by hand.
function live(step, facts) {
  let saved;
  const chapter = makeChapter({ chapter: { step, facts } }, (s, f) => { saved = { step: s, facts: structuredClone(f) }; });
  const world = generateDistrict(1, 0, { itinerary: { first: 'city' } });
  const raid = new Raid({ world, mode: 'chapter', seed: 1, script: chapter });
  const walk = at => { Object.assign(raid.player, { x: at.x, z: at.z }); raid.world.place(raid.player); chapter.update(raid, 0); };
  const tick = (dt, pressed = false) => { raid.updateInteract(dt, { interactPressed: pressed }); chapter.update(raid, dt); };
  return { chapter, raid, walk, tick, sites: chapterStreetSites(raid.world), saved: () => saved };
}

test('actual Use must stay at the chosen street site; leaving the crate during a last-second attempt exposes the running clock', () => {
  const survey = live(1, {});
  survey.walk(survey.chapter.target); survey.tick(0.5, true);
  assert.equal(survey.raid.interactT, 0.5);
  survey.walk(survey.sites.posts.arcade); survey.tick(0.6);
  assert.equal(survey.raid.interactKey, null); assert.deepEqual(survey.chapter.ctx.facts.intel, []);
  survey.walk(survey.sites.posts.well); survey.tick(0.1, true); survey.tick(1.9);
  assert.deepEqual(survey.saved().facts.intel, ['well']);
  const resumed = live(survey.saved().step, survey.saved().facts);
  assert.match(t(resumed.chapter.frame.line), /Vane Arcade/);

  const a = live(5, { carrier: 'arcade', dropWindow: { remaining: 0.2, retry: 0 } });
  a.walk(a.sites.drops.well); assert.notEqual(a.raid.findInteract()?.key, 'ch1:claim-handset');
  a.walk(a.sites.drops.arcade); a.tick(0.1, true); a.tick(0.5);
  assert.equal(a.chapter.ctx.facts.dropWindow.remaining, 0.2);
  a.walk(a.sites.drops.well); a.tick(0.25); assert.equal(a.chapter.ctx.facts.intercepts, 1);
  assert.equal(a.saved().facts.dropWindow.retry, 20);
  const retry = live(a.saved().step, a.saved().facts); retry.walk(retry.sites.drops.arcade);
  retry.tick(5); assert.equal(retry.saved().facts.dropWindow.retry, 15);
  assert.notEqual(retry.raid.findInteract()?.key, 'ch1:claim-handset');
  retry.tick(15); retry.tick(0); retry.tick(0.1, true); retry.tick(2.9);
  assert.equal(retry.chapter.ctx.step, 6); assert.equal(retry.saved().facts.supply, 'arcade');
});

test('a pre-emptive shot cannot count as a trace or stall the real pulse; repeated scans do not farm actors', () => {
  const a = live(3, { carrier: 'well', beacons: ['carrier', 'relay1', 'relay2'] });
  a.walk(a.sites.knots[0]);
  const first = a.raid.enemies.find(e => e.chapterContact === 'trace-0-0');
  a.raid.reveal(first, true);
  const another = a.raid.enemies.find(e => e.chapterContact === 'trace-0-1');
  a.raid.killEnemy(another); a.chapter.update(a.raid, 0);
  assert.equal(a.raid.kills, 0); assert.deepEqual(a.chapter.ctx.facts.traced, []);
  assert.ok(a.raid.doScan()); assert.equal(a.raid.doScan(), false, 'standard scan cooldown is active');
  assert.ok(!a.chapter.ctx.facts.traced.includes('trace-0-0'));
  const size = a.raid.enemies.length;
  for (let i = 0; i < 25; i++) a.chapter.update(a.raid, 0.1);
  assert.equal(a.raid.enemies.length, size);
  for (const knot of a.sites.knots.slice(1)) { a.walk(knot); a.raid.player.cd.scan = 0; a.raid.doScan(); }
  assert.equal(a.chapter.ctx.step, 4); assert.equal(a.chapter.ctx.facts.traced.length, 5);
});

test('equal 20-second windows at the tram stop: a pulse only becomes a consequential demand after the net is online', () => {
  const measured = [2, 3].map(step => {
    const facts = { intel: ['well', 'arcade', 'exchange'], carrier: 'well', beacons: step === 2 ? ['carrier'] : ['carrier', 'relay1', 'relay2'] };
    const a = live(step, facts); a.walk(a.sites.knots[0]);
    a.raid.events.length = 0;
    for (let i = 0; i < 200; i++) {
      a.raid.step(0.1, { mx: 0, mz: 0, aimX: a.raid.player.x, aimZ: a.raid.player.z + 5, scan: i === 0 || i === 160 });
    }
    assert.ok(Math.abs(a.raid.time - 20) < 1e-6);
    // Do not double count readout and reveal: these are the two channels of
    // the same identity change. The second pulse adds no new identity here.
    return [a.chapter.ctx.facts.traced?.length || 0, a.raid.events.filter(e => e.t === 'reveal').length];
  });
  assert.deepEqual(measured, [[0, 0], [2, 2]]);
});
