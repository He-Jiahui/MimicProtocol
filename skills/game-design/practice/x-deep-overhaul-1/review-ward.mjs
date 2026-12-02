// Independent inverses: partial evidence after a misdirection and a reload between gate presses.
// Uses an in-memory storage adapter. No browser profile or save file is touched.
import assert from 'node:assert/strict';
import { generateDistrict } from '../../../../src/sim/world.js';
import { Raid } from '../../../../src/sim/raid.js';
import { CHAPTER_SEED, CHAPTER_WARD, recordChapter } from '../../../../src/sim/chapter-track.js';
import { chapterStreetSites } from '../../../../src/sim/chapter-streets.js';
import { makeChapter } from '../../../../src/sim/chapter.js';
import { newProfile, loadProfile, saveProfile } from '../../../../src/sim/profile.js';
import { fieldLessonHTML } from '../../../../src/ui/mode-panels.js';
import { SCAN_RANGE } from '../../../../src/sim/data.js';

function session(step) {
  let profile = newProfile(); recordChapter(profile, step, {});
  const memory = new Map();
  const store = { getItem: k => memory.get(k), setItem: (k,v) => memory.set(k,v), removeItem: k => memory.delete(k) };
  function enter() {
    const world = generateDistrict(CHAPTER_SEED, 0, CHAPTER_WARD);
    const script = makeChapter(profile, (n, facts) => { recordChapter(profile, n, facts); saveProfile(store, profile); });
    return new Raid({ world, seed: 9876, mode: 'chapter', script });
  }
  return { first: enter(), reload() { profile = loadProfile(store); return enter(); } };
}
function place(r, q) { Object.assign(r.player, {x:q.x, z:q.z}); r.world.place(r.player); r.script.update(r,0); }
function scan(r) { r.player.cd.scan=0; r.doScan(); }
const press = r => r.updateInteract(.1, {interactPressed:true});
const trial = session(4); let r = trial.first;
const sites = chapterStreetSites(r.world), [wrong,...remaining] = sites.evacuation.filter(s => s.mimic);
place(r,wrong.at); press(r);
let fringe;
for (let dx=-40; dx<=40 && !fringe; dx++) for (let dz=-40; dz<=40 && !fringe; dz++) {
  const x = sites.queue.x+dx, z = sites.queue.z+dz;
  if (r.world.circleFree(x,z,.5) && r.world.floorAt(x,z)===0 &&
      remaining.filter(e => Math.hypot(e.at.x-x,e.at.z-z)<=SCAN_RANGE).length===1) fringe = {x,z};
}
assert.ok(fringe); place(r,fringe); scan(r);
function checkPartial() {
  assert.deepEqual(r.chapter.ctx.facts.wrong,[wrong.id]);
  assert.equal(r.chapter.ctx.facts.ruledOut.length,1); assert.match(fieldLessonHTML(r), /Scan the crowd first/);
}
checkPartial(); r=trial.reload(); checkPartial(); place(r,fringe); scan(r); checkPartial(); place(r,sites.queue); scan(r);
r=trial.reload(); assert.equal(r.chapter.ctx.facts.ruledOut.length,2); assert.match(fieldLessonHTML(r),/Give directions/);

const gate = session(8); r=gate.first;
for (const id of [2,1,0]) { place(r,r.nest.sites[id]); scan(r); }
const open = () => r.world.isFree(r.world.boss.gate.x,r.world.boss.gate.z);
assert.equal(open(),false); place(r,r.nest.threshold); press(r); assert.equal(open(),false);
r=gate.reload(); place(r,r.nest.threshold); press(r); assert.equal(open(),false); press(r);
assert.equal(open(),true); assert.equal(r.chapter.ctx.step,9);
console.log('Partial rescue classification survived reload and repeat; the physical gate needed two fresh presses.');
