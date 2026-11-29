import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDistrict } from '../src/sim/world.js';
import { Raid } from '../src/sim/raid.js';
import { updateComms } from '../src/sim/comms.js';
import { EVENT_COL, activeEvents } from '../src/sim/events.js';
import { commTarget, routeTargets, setRoute, updateRoute } from '../src/sim/route.js';
import { knownSites } from '../src/ui/map-sites.js';
import { markerStyle } from '../src/ui/map-symbols.js';
import { siteTimers } from '../src/ui/site-timers.js';
import { t } from '../src/i18n/index.js';

const world = generateDistrict(2);
const fresh = (seed, mode = 'raid') => new Raid({ world, seed, mode });
function place(r, q) { r.player.x = q.x; r.player.z = q.z; r.world.place(r.player); }
function leave(r) { place(r, r.world.blocks.flatMap(b => b.ped).find(q => r.world.zoneAt(q.x, q.z) === 1)); }
const pins = r => knownSites(r).filter(s => s.kind === 'comm');
const clock = (r, id) => siteTimers(r, 'comm', id);
const tick = (r, interact = false) => r.step(0.25, { mx: 0, mz: 0, aimX: r.player.x, aimZ: r.player.z - 1, interact });
function start(r) {
  leave(r);
  updateComms(r, 0);
  const wait = r.comms.wait;
  assert.ok(wait >= 30 && wait <= 60);
  updateComms(r, wait - 0.25);
  assert.equal(r.comms.active, null);
  tick(r);
  assert.ok(r.comms.active);
  return r.comms.active;
}
function nextCall(r, old) {
  const wait = r.comms.wait;
  assert.ok(wait >= 45 && wait <= 90);
  updateComms(r, wait - 0.25);
  assert.equal(r.comms.active, null);
  tick(r);
  assert.ok(r.comms.active && r.comms.active.id !== old.id);
}

test('burst comms only run on deployment; time at insertion never pays down the first delay', () => {
  for (const mode of ['hub', 'tutorial', 'sandbox']) {
    const r = fresh(1, mode);
    leave(r); updateComms(r, 600);
    assert.equal(commTarget(r), null); assert.deepEqual(pins(r), []);
  }
  const delays = new Set();
  for (const seed of [1, 2, 3]) {
    const r = fresh(seed);
    updateComms(r, 600);
    assert.equal(r.comms.active, null);
    leave(r); updateComms(r, 0);
    assert.ok(r.comms.wait >= 30 && r.comms.wait <= 60);
    delays.add(r.comms.wait);
  }
  assert.ok(delays.size > 1, 'calls do not use a fixed interval');
});

test('an unanswered confirm keeps the channel until timeout, without fines, traffic or cargo changes', () => {
  const r = fresh(1);
  r.comms.rng.chance = () => false; // Request a confirm regardless of how many pavement samples the district offers.
  const m = start(r), target = commTarget(r);
  assert.equal(m.duration, 75); assert.equal(m.steps.length, 1);
  place(r, target); tick(r, true);
  assert.ok(r.prompt.progress > 0 && r.prompt.progress < 1);
  leave(r); tick(r);
  assert.equal(r.comms.active, m, 'breaking a hold does not release the channel');
  updateComms(r, m.left - 0.25);
  assert.deepEqual(pins(r), [target]); assert.equal(clock(r, m.id)[0].seconds, 1);
  r.player.credits = 87; r.player.inv.push({ uid: 'salvage', kind: 'loot', value: 40 });
  const stakes = () => structuredClone([r.player.credits, r.civKills, r.pressT, r.player.cd.scan, r.player.trafficT,
    r.player.inv, r.player.items, r.player.pockets, r.traces, r.jobs.xp, r.evts.done]);
  const before = stakes();
  updateComms(r, 0.25);
  assert.deepEqual(stakes(), before);
  assert.match(t(r.events.at(-1).text), /timed out.*no penalty/i);
  assert.equal(r.comms.guide, null); assert.deepEqual(pins(r), []); assert.deepEqual(clock(r, m.id), []);
  nextCall(r, m);
});

test('packet pickup immediately guides the handoff beside the independently followed extract', () => {
  const r = fresh(2);
  const exit = setRoute(r, routeTargets(r).find(s => s.kind === 'extract'));
  const m = start(r), [pickup, delivery] = m.steps;
  assert.equal(m.duration, 90); assert.equal(m.steps.length, 2);
  assert.ok(Math.hypot(pickup.x - r.player.x, pickup.z - r.player.z) > 60, 'the first pin is outside event reveal range');
  const { shape, color } = markerStyle(r, pickup);
  assert.equal(shape, 'comm'); assert.equal(color, '#ff5ad6'); assert.notEqual(color, '#4ff2d8');
  assert.ok(Object.values(EVENT_COL).every(rgb => parseInt(color.slice(1), 16) !== rgb.reduce((v, c) => (v << 8) + Math.round(c * 255), 0)));
  const inventory = structuredClone(r.player.inv);
  for (const target of [pickup, delivery]) {
    assert.deepEqual(pins(r), [target]); assert.ok(!routeTargets(r).some(s => s.kind === 'comm'));
    assert.equal(r.comms.guide.result.target, target); assert.ok(r.comms.guide.result.ok);
    assert.equal(r.route.target.key, exit.key);
    assert.ok(r.world.zoneAt(target.x, target.z) > 0 && r.world.blocks[r.world.blockIndex(target.x, target.z)].ped.some(q => q.x === target.x && q.z === target.z));
    if (target === pickup) { place(r, delivery); assert.notEqual(r.findInteract()?.type, 'comm', 'the second site cannot answer early'); }
    place(r, target); tick(r);   // let go of E: each site takes its own press
    for (let i = 0; i < 4; i++) tick(r, true);
    if (target === pickup) {
      assert.equal(commTarget(r), delivery);
      assert.ok(r.events.some(e => e.t === 'toast' && /packet recovered.*hand it off/i.test(t(e.text))));
      assert.equal(clock(r, m.id)[0].seconds, 89, 'the handoff inherits the original deadline');
    }
  }
  assert.deepEqual(pins(r), []); assert.deepEqual(clock(r, m.id), []); assert.equal(r.comms.guide, null);
  assert.equal(r.route.target.key, exit.key); assert.deepEqual(r.player.inv, inventory);
  assert.ok(r.events.some(e => /burst complete/.test(t(e.text))));
  nextCall(r, m);
});

test('locating a key leaves the followed extract and active burst guide in place', () => {
  const r = fresh(2), exit = setRoute(r, routeTargets(r).find(s => s.kind === 'extract'));
  start(r);
  const burst = commTarget(r), c = world.containers.find(c => c.key >= 0);
  r.doors[c.key].lead = true;
  place(r, world.blocks[c.block].ped[0]);
  assert.equal(r.doScan(), true);
  updateRoute(r, 0);
  const lead = knownSites(r).find(s => s.key === `lead:${c.key}`);
  assert.deepEqual([lead.x, lead.z], [c.x, c.z]);
  assert.equal(r.route.target.key, exit.key);
  assert.equal(commTarget(r), burst);
  assert.equal(r.comms.guide.result.target, burst);
});

test('leaving an unfinished burst across a one-way passage reserves its remaining airtime', () => {
  const r = fresh(2), m = start(r);
  place(r, r.world.passage); r.gateCleared = true; r.crossPassage();
  assert.equal(r.districtStep, 1);
  updateRoute(r, 0);
  assert.deepEqual(pins(r), []); assert.equal(r.comms.guide, null);
  place(r, m.steps[0]); assert.notEqual(r.findInteract()?.type, 'comm');
  leave(r); updateComms(r, m.left - 0.25);
  assert.equal(r.comms.active, m); assert.equal(clock(r, m.id)[0].seconds, 1);
  updateComms(r, 0.25); nextCall(r, m);
});

test('a confirm completes with Use even when both event slots are occupied', () => {
  const r = fresh(1);
  r.comms.rng.chance = () => false;
  for (const e of r.evts.list.slice(0, 2)) e.state = 'active';
  assert.equal(activeEvents(r), 2);
  leave(r); updateComms(r, 0); updateComms(r, r.comms.wait);
  const m = r.comms.active;
  assert.equal(m.steps.length, 1); assert.equal(activeEvents(r), 2);
  place(r, commTarget(r)); r.updateInteract(1, { interact: true });
  assert.equal(r.comms.active, null); assert.equal(activeEvents(r), 2);
  assert.equal(r.evts.done, 0); assert.equal(r.jobs.xp, 0); assert.equal(r.jobs.cleared, false);
});
