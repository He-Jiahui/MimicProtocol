import test from 'node:test';
import assert from 'node:assert/strict';
import { Raid } from '../src/sim/raid.js';
import { generateDistrict } from '../src/sim/world.js';
import { findRoute, routeTargets } from '../src/sim/route.js';
import { makeChapter } from '../src/sim/chapter.js';
import { CHAPTER_SEED, CHAPTER_WARD, recordChapter } from '../src/sim/chapter-track.js';
import { chapterStreetSites } from '../src/sim/chapter-streets.js';
import { newProfile, saveProfile, loadProfile } from '../src/sim/profile.js';
import { t } from '../src/i18n/index.js';
import { chapterCard, chapterField } from '../src/ui/chapter-card.js';

const world = generateDistrict(CHAPTER_SEED, 0, CHAPTER_WARD), sites = chapterStreetSites(world);
const place = (r, at) => { Object.assign(r.player, { x: at.x, z: at.z }); r.world.place(r.player); r.script.update(r, 0); };
function use(r, at, key) {
  place(r, at); assert.equal(r.findInteract()?.key, `ch1:${key}`);
  r.updateInteract(0.1, { interactPressed: true }); r.updateInteract(3, {}); r.script.update(r, 0);
}
const measured = (r, a, b) => {
  const route = findRoute(r, a.x, a.z, { ...b, reach: 2.8 }); assert.ok(route.ok); return route.length;
};

test('the first street record changes the wiring walk and first contact after reload, independently of the supply socket', ctx => {
  const walks = {};
  for (const lead of ['well', 'arcade']) for (const carrier of ['well', 'arcade']) {
    const other = lead === 'well' ? 'arcade' : 'well', first = lead === 'well' ? 'relay1' : 'relay2';
    const last = first === 'relay1' ? 'relay2' : 'relay1', count = lead === 'well' ? 2 : 4;
    let p = newProfile(); const m = new Map(), store = { setItem: (k,v) => m.set(k,v), getItem: k => m.get(k), removeItem: k => m.delete(k) };
    const enter = () => new Raid({ world, mode: 'chapter', seed: 1, script: makeChapter(p, (s, f) => { recordChapter(p, s, f); saveProfile(store, p); }) });
    let r = enter(); const forecast = r.events.find(e => e.kind === 'moment');
    assert.match(chapterCard(r.chapter).html, /shorter wiring.*scattered.*longer run.*packed/i);
    assert.match(chapterField(r.chapter), /Well west.*Arcade east/);
    place(r, sites.posts.exchange); assert.notEqual(r.findInteract()?.key, 'ch1:intel-exchange');
    use(r, sites.posts[lead], `intel-${lead}`); assert.equal(forecast.valid(), false);
    // Abandon after choosing; an old radio order must not offer to choose again.
    p = loadProfile(store); r = enter(); assert.deepEqual(r.chapter.ctx.facts.intel, [lead]);
    assert.match(t(r.events.find(e => e.kind === 'moment').text), /is the lead/);
    place(r, sites.posts[lead]); assert.notEqual(r.findInteract()?.key, `ch1:intel-${lead}`);
    use(r, sites.posts[other], `intel-${other}`); use(r, sites.posts.exchange, 'intel-exchange');
    assert.equal(r.chapter.ctx.step, 2); assert.equal(r.chapter.frame.offers.length, 2);
    use(r, sites.sockets[carrier], `carrier-${carrier}`); p = loadProfile(store); r = enter();
    assert.equal(r.chapter.ctx.facts.carrier, carrier); assert.equal(routeTargets(r).length, 1);
    assert.equal(r.chapter.frame.offers[0].key, `ch1:${first}`);
    place(r, sites[last]); assert.notEqual(r.findInteract()?.key, `ch1:${last}`);
    walks[lead + carrier] = measured(r, sites.sockets[carrier], sites[first]) + measured(r, sites[first], sites[last]);
    use(r, sites[first], first); p = loadProfile(store); r = enter(); use(r, sites[last], last);
    assert.equal(r.chapter.ctx.step, 3); assert.equal(routeTargets(r).length, 1);
    const stop = sites.knots[lead === 'well' ? 0 : 2];
    assert.deepEqual([r.chapter.target.x, r.chapter.target.z], [stop.x, stop.z]);
    place(r, stop); assert.ok(r.doScan()); assert.equal(r.chapter.ctx.facts.traced.length, count);
    assert.equal(r.enemies.filter(e => e.chapterContact && e.state === 'revealing').length, count);
    assert.equal(r.doScan(), false); assert.equal(r.chapter.ctx.facts.traced.length, count);
    assert.deepEqual([r.player.credits, r.player.itemCount, r.kills], [0, 0, 0]);
  }
  ctx.diagnostic(`Wiring walk in metres (lead + carrier): ${JSON.stringify(Object.fromEntries(Object.entries(walks).map(([k,v]) => [k, +v.toFixed(1)])))}`);
  for (const carrier of ['well','arcade']) assert.ok(walks['arcade' + carrier] - walks['well' + carrier] > 50,
    'the first record must change the walk on both independent carriers');
});

test('the suggested packed stop is optional; scanning an outer stop first retires the old lead', () => {
  const p = {chapter: {step: 3, facts: {intel: ['arcade', 'well', 'exchange'], carrier: 'well', beacons: ['carrier','relay2','relay1']}}};
  const r = new Raid({ world, mode: 'chapter', script: makeChapter(p) });
  assert.match(t(r.chapter.frame.line), /packed group/); place(r, sites.knots[0]); assert.ok(r.doScan());
  assert.equal(r.chapter.ctx.facts.traced.length, 2); assert.doesNotMatch(t(r.chapter.frame.line), /packed group/);
});
