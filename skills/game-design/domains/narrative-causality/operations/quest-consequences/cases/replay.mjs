// Run from this checkout with `node <path-to-this-file>`. No profile or game files are written.
import assert from 'node:assert/strict';
import { Raid, stepRaid } from '../../../../../../../src/sim/raid.js';
import { generateDistrict } from '../../../../../../../src/sim/world.js';
import { makeChapter } from '../../../../../../../src/sim/chapter.js';
import { BEATS, CHAPTER_SEED, CHAPTER_WARD, SEGMENTS, recordChapter } from '../../../../../../../src/sim/chapter-track.js';
import { chapterStreetSites } from '../../../../../../../src/sim/chapter-streets.js';
import { updateInteraction } from '../../../../../../../src/sim/interact.js';
import { newProfile, loadProfile, saveProfile } from '../../../../../../../src/sim/profile.js';
import { rideLift } from '../../../../../../../src/sim/stacks.js';
import { routeTargets } from '../../../../../../../src/sim/route.js';
import { questSummary } from '../../../../../../../src/ui/map-quests.js';
import { t } from '../../../../../../../src/i18n/index.js';

const memory = () => {
  const records = new Map();
  return {getItem: k => records.get(k), setItem: (k,v) => records.set(k,v), removeItem: k => records.delete(k)};
};
const enter = (profile, checkpoint) => new Raid({world: generateDistrict(CHAPTER_SEED, 0, CHAPTER_WARD),
  seed: 4, mode: 'chapter', script: makeChapter(profile, checkpoint)});
const place = (r, p) => { Object.assign(r.player, {x:p.x, z:p.z}); r.world.place(r.player); r.script.update(r,0); };
function use(r) {
  updateInteraction(r, 0.1, {interactPressed:true});
  for (let i=0;i<36;i++) { updateInteraction(r,0.1,{}); r.script.update(r,0.1); }
}
function carriers(lane) {
  const storage = memory(); let p=newProfile();
  const checkpoint=(n,f)=>{recordChapter(p,n,f); saveProfile(storage,p);};
  let r=enter(p,checkpoint), sites=chapterStreetSites(r.world);
  const advanceAt = q => { place(r,q); use(r); };
  for (let i=0;i<3;i++) advanceAt(r.script.target);
  advanceAt(sites.sockets[lane]); p=loadProfile(storage);
  r=enter(p,checkpoint); sites=chapterStreetSites(r.world);
  assert.equal(r.script.ctx.facts.carrier,lane);
  for (let i=0;i<2;i++) advanceAt(r.script.target);
  const scan = at => { place(r,at); r.player.cd.scan=0; r.doScan(); };
  for (const knot of sites.knots) scan(knot);
  scan(sites.queue);
  for (let i=0;i<10;i++) advanceAt(r.script.frame.offers[0]);
  assert.equal(r.script.ctx.step,5);
  const goal=r.script.target;
  place(r,sites.drops[lane==='well'?'arcade':'well']);
  assert.notEqual(r.findInteract()?.key,'ch1:claim-handset');
  place(r,goal);
  assert.equal(r.findInteract()?.key,'ch1:claim-handset');
  const kinds=routeTargets(r).map(q=>q.kind);
  assert.deepEqual(kinds,['training']);
  assert.equal(questSummary(r,false).contracts,'');
  const out={lane,cell:[Math.floor(goal.x),Math.floor(goal.z)],seconds:Math.ceil(r.script.ctx.facts.dropWindow.remaining), kinds};
  use(r); assert.equal(r.script.ctx.step,6); assert.equal(r.script.ctx.facts.supply,lane);
  out.roof=t(r.script.frame.line); return out;
}
function density() {
  const r=enter({chapter:{step:6,facts:{supply:'well'}}}); r.noLethal=true;
  const tower=r.world.towers.find(o=>o.name==='Bobbin Court');
  place(r,tower.layers[0].anchor); const plate=r.script.frame.target; place(r,plate); assert.ok(rideLift(r,plate));
  let lastPulse=0,lastTask=r.script.ctx.step; const events=[];
  for(let i=0;i<960;i++) {
    if ([191,335,479].includes(i)) r.enemies.filter(e=>e.group==='chapterRoof'&&!e.dead).forEach(e=>r.killEnemy(e));
    stepRaid(r,1/24);
    const c=r.script.ctx;
    if(c.step===6 && c.local.pulse>lastPulse) {lastPulse=c.local.pulse; events.push([i,'wave '+lastPulse]);}
    if(c.step!==lastTask){events.push([i,'T'+c.step]);lastTask=c.step;}
  }
  const windows=[events.filter(([i])=>i<480).length,events.filter(([i])=>i>=480).length];
  assert.deepEqual(windows,[4,0]); assert.equal(r.enemies.filter(e=>!e.dead&&r.isHostile(e)).length,0); assert.ok(!r.over);
  return {events,windowSeconds:20,counts:windows,perMinute:windows.map(n=>n*3)};
}
const segments=SEGMENTS.map(s=>({length:s.beats.length,verbs:new Set(s.beats.map(b=>b[1])).size,pressure:s.beats.map(b=>b[3])}));
assert.equal(BEATS.length,9); assert.ok(segments.every(s=>s.length>=3 && s.length<=7 && s.verbs>=3));
const routes=['well','arcade'].map(carriers); assert.notDeepEqual(routes[0].cell,routes[1].cell);
console.log(JSON.stringify({segments,routes,density:density()},null,2));
